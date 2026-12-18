"""
NAVIDOOR OCR Reading Assistant Server
Runs on port 5004, accepting camera frames via REST payloads,
performing preprocessing, text detection, multilingual recognition,
spatial sorting, and domain entity classification.
"""

import os
import signal
import socket
import sys
import threading
import time
import warnings
from collections import deque
from flask import Flask, request, jsonify
from werkzeug.exceptions import HTTPException
from werkzeug.datastructures import FileStorage
from PIL import Image
import numpy as np

# Suppress EasyOCR internal PyTorch quantized-LSTM deprecation noise
warnings.filterwarnings(
    "ignore",
    message=r".*torch\.quantize_per_tensor.*",
    category=UserWarning,
)

# Ensure Windows terminal prints UTF-8 Devanagari characters cleanly
if sys.platform == "win32":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass

# Add ocr directory to path BEFORE importing core modules
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
PORT = int(os.environ.get("OCR_PORT", 5004))
HOST = os.environ.get("OCR_HOST", "127.0.0.1")

# Reserve the listener before loading PyTorch. Windows permits multiple
# Waitress listeners on one port when SO_REUSEADDR is set before bind.
if __name__ == "__main__":
    listener = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    if sys.platform == "win32":
        listener.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
    else:
        listener.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    try:
        listener.bind((HOST, PORT))
    except OSError as exc:
        listener.close()
        raise SystemExit(f"Cannot reserve OCR port {PORT}: {exc}") from exc

from core.ocr_engine import OCREngine

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 9 * 1024 * 1024

MAX_BASE64_LENGTH = 8 * 1024 * 1024  # ~6MB binary image ceiling

# One inference at a time, four waiting scans and spare threads for probes.
_turn = threading.Condition()
_tickets = deque()
MAX_SCANS = 5
MAX_WAIT_SECONDS = 8
_started_at = time.time()
_shutting_down = False
_wsgi_server = None
_metrics_lock = threading.Lock()
_recent_ms = deque(maxlen=100)
_metrics = {
    "total_requests": 0,
    "completed_requests": 0,
    "empty_frame_skips": 0,
    "busy_429_rejects": 0,
    "queued_requests": 0,
    "max_queue_wait_ms": 0,
    "error_count": 0,
    "invalid_images": 0,
    "total_inference_ms": 0.0,
}

# Initialize OCR Engine with memory-bounded LRU reader cache (max 2 active readers)
ocr_engine = OCREngine(languages=["en", "hi"], gpu=False, max_readers=2)


def _mark_shutting_down(*_args):
    global _shutting_down
    _shutting_down = True
    with _turn:
        _turn.notify_all()
    ocr_engine.is_ready = False
    if _wsgi_server is not None:
        try:
            _wsgi_server.close()
        except Exception:
            pass
    raise KeyboardInterrupt

for _sig in (getattr(signal, "SIGINT", None), getattr(signal, "SIGTERM", None)):
    if _sig is not None:
        try:
            signal.signal(_sig, _mark_shutting_down)
        except Exception:
            pass


def _admit_scan():
    ticket = object()
    with _turn:
        if len(_tickets) >= MAX_SCANS:
            return False
        if _tickets:
            with _metrics_lock:
                _metrics["queued_requests"] += 1
        _tickets.append(ticket)
        ready = _turn.wait_for(lambda: _shutting_down or _tickets[0] is ticket,
                               timeout=MAX_WAIT_SECONDS)
        if not ready or _shutting_down:
            _tickets.remove(ticket)
            _turn.notify_all()
            return False
        return True


def _run_ocr_locked(image_payload, mode="glance", category_hint=None, language="en"):
    with _metrics_lock:
        _metrics["total_requests"] += 1

    if _shutting_down:
        return jsonify({"success": False, "error": "OCR service shutting down."}), 503

    if (mode not in ("glance", "deep") or not isinstance(language, str)
            or (category_hint is not None and not isinstance(category_hint, str))
            or not isinstance(image_payload, (str, FileStorage))):
        return jsonify({"success": False, "error": "Invalid scan parameters"}), 400
    if isinstance(image_payload, str) and len(image_payload) > MAX_BASE64_LENGTH:
        return jsonify({"success": False, "error": "Image payload exceeds 8MB limit."}), 413

    arrival = time.monotonic()
    if not _admit_scan():
        if _shutting_down:
            return jsonify({"success": False, "error": "OCR service shutting down."}), 503
        with _metrics_lock:
            _metrics["busy_429_rejects"] += 1
        return jsonify({
            "success": False,
            "busy": True,
            "error": "OCR engine busy processing previous frame.",
        }), 429, {"Retry-After": "1"}

    try:
        wait_ms = round((time.monotonic() - arrival) * 1000, 1)
        with _metrics_lock:
            _metrics["max_queue_wait_ms"] = max(wait_ms, _metrics["max_queue_wait_ms"])
        # Keep queued uploads compressed until the worker owns the scan.
        if isinstance(image_payload, FileStorage):
            with Image.open(image_payload.stream) as image:
                if image.width * image.height > 25000000:
                    raise ValueError("Image dimensions too large")
                image_payload = np.array(image.convert("RGB"))[:, :, ::-1]
        result = ocr_engine.process_image(
            image_payload,
            mode=mode,
            category_hint=category_hint,
            language=language,
        )
        with _metrics_lock:
            _metrics["completed_requests"] += 1
            if result.get("skipped_empty_frame"):
                _metrics["empty_frame_skips"] += 1
            _metrics["total_inference_ms"] += float(result.get("inference_time_ms") or 0.0)
            if not result.get("skipped_empty_frame"):
                _recent_ms.append(result["inference_time_ms"])
        return jsonify(result), 200
    except (ValueError, OSError, Image.DecompressionBombError):
        with _metrics_lock:
            _metrics["invalid_images"] += 1
        raise
    except Exception:
        with _metrics_lock:
            _metrics["error_count"] += 1
        raise
    finally:
        with _turn:
            _tickets.popleft()
            _turn.notify_all()


@app.route("/health", methods=["GET"])
def health_check():
    status_code = 503 if (_shutting_down or not ocr_engine.is_ready) else 200
    return jsonify({
        "status": "online" if not _shutting_down else "draining",
        "ready": bool(ocr_engine.is_ready and not _shutting_down),
        "service": "NAVIDOOR OCR Reading Assistant",
        "port": PORT,
        "engine": "RapidOCR + EasyOCR" if ocr_engine.english_reader is not None else "EasyOCR",
        "models_loaded": ocr_engine.reader is not None,
        "busy": bool(_tickets),
        "waiting": max(0, len(_tickets) - 1),
        "uptime_sec": round(time.time() - _started_at, 1),
        "supported_languages": ["en", "hi", "mr", "ta", "te", "kn", "bn", "gu", "pa", "ml"],
        "native_ocr_languages": ["en", "hi", "mr", "ta", "te", "kn", "bn"],
        "fallback_ocr_languages": ["gu", "pa", "ml"],
        "reader_cache": ocr_engine.get_cache_stats(),
        "supported_categories": [
            "signboards",
            "door_labels",
            "hospital_departments",
            "bus_boards",
            "medicine_labels",
            "documents",
            "notices",
            "menus",
            "product_labels",
        ],
    }), status_code


@app.route("/ready", methods=["GET"])
def readiness_check():
    if _shutting_down or not ocr_engine.is_ready or ocr_engine.reader is None:
        return jsonify({"ready": False, "status": "not_ready"}), 503
    return jsonify({"ready": True, "status": "ready"}), 200


@app.route("/metrics", methods=["GET"])
def metrics_endpoint():
    with _metrics_lock:
        snapshot = dict(_metrics)
        times = sorted(_recent_ms)
    snapshot["recent_scans"] = len(times)
    snapshot["p95_inference_ms"] = times[(95 * len(times) - 1) // 100] if times else None
    completed = max(1, snapshot["completed_requests"])
    snapshot["avg_inference_ms"] = round(snapshot["total_inference_ms"] / completed, 1) if snapshot["completed_requests"] else 0.0
    snapshot["uptime_sec"] = round(time.time() - _started_at, 1)
    snapshot["reader_cache"] = ocr_engine.get_cache_stats()
    return jsonify(snapshot), 200


@app.route("/ocr/read", methods=["POST"])
def read_text():
    """
    Main endpoint for OCR reading.
    Accepts:
      - JSON: { "image": "base64_string", "mode": "glance" | "deep", "category_hint": "...", "language": "en" }
      - Multipart Form: image file under key 'image' or 'file'
    """
    try:
        mode = "glance"
        category_hint = None
        language = "en"
        image_payload = None

        if request.is_json:
            data = request.get_json()
            if not isinstance(data, dict) or "image" not in data:
                return jsonify({"success": False, "error": "Missing 'image' field in JSON"}), 400
            image_payload = data["image"]
            mode = data.get("mode", "glance")
            category_hint = data.get("category_hint", None)
            language = data.get("language", "en")

        elif request.files:
            file_key = "image" if "image" in request.files else ("file" if "file" in request.files else None)
            if not file_key:
                return jsonify({"success": False, "error": "No image file uploaded"}), 400

            image_payload = request.files[file_key]
            mode = request.form.get("mode", "glance")
            category_hint = request.form.get("category_hint", None)
            language = request.form.get("language", "en")

        else:
            return jsonify({
                "success": False,
                "error": "Unsupported media type. Send JSON with base64 image or multipart/form-data.",
            }), 415

        return _run_ocr_locked(image_payload, mode=mode, category_hint=category_hint, language=language)

    except HTTPException as exc:
        return jsonify({"success": False, "error": exc.name}), exc.code
    except (ValueError, OSError, Image.DecompressionBombError):
        return jsonify({"success": False, "error": "Invalid image"}), 400
    except Exception:
        return jsonify({"success": False, "error": "Scan failed"}), 500


@app.route("/ocr/glance", methods=["POST"])
def glance_read():
    """Fast low-latency endpoint for live viewfinder scanning."""
    try:
        data = request.get_json()
        if not isinstance(data, dict):
            return jsonify({"success": False, "error": "Expected JSON object"}), 400
        image_payload = data.get("image")
        category_hint = data.get("category_hint")
        language = data.get("language", "en")
        if not image_payload:
            return jsonify({"success": False, "error": "Missing image"}), 400
        return _run_ocr_locked(image_payload, mode="glance", category_hint=category_hint, language=language)
    except HTTPException as exc:
        return jsonify({"success": False, "error": exc.name}), exc.code
    except (ValueError, OSError, Image.DecompressionBombError):
        return jsonify({"success": False, "error": "Invalid image"}), 400
    except Exception:
        return jsonify({"success": False, "error": "Scan failed"}), 500


@app.route("/ocr/deep", methods=["POST"])
def deep_read():
    """High-definition endpoint for dense documents, medicine prescriptions, and menus."""
    try:
        data = request.get_json()
        if not isinstance(data, dict):
            return jsonify({"success": False, "error": "Expected JSON object"}), 400
        image_payload = data.get("image")
        category_hint = data.get("category_hint")
        language = data.get("language", "en")
        if not image_payload:
            return jsonify({"success": False, "error": "Missing image"}), 400
        return _run_ocr_locked(image_payload, mode="deep", category_hint=category_hint, language=language)
    except HTTPException as exc:
        return jsonify({"success": False, "error": exc.name}), exc.code
    except (ValueError, OSError, Image.DecompressionBombError):
        return jsonify({"success": False, "error": "Invalid image"}), 400
    except Exception:
        return jsonify({"success": False, "error": "Scan failed"}), 500


if __name__ == "__main__":
    print(f"[*] Starting NAVIDOOR OCR Production Server on http://{HOST}:{PORT}")
    try:
        from waitress import create_server
        print(f"[*] Serving via Waitress WSGI (threads=8, connection_limit=64) on http://{HOST}:{PORT}")
        _wsgi_server = create_server(
            app,
            sockets=[listener],
            threads=8,
            connection_limit=64,
            channel_timeout=60,
            max_request_body_size=9 * 1024 * 1024,
        )
        try:
            _wsgi_server.run()
        except (KeyboardInterrupt, SystemExit):
            pass
    except ImportError:
        listener.close()
        print("[!] waitress not installed; falling back to Flask dev server.")
        app.run(host=HOST, port=PORT, debug=False, threaded=True)
