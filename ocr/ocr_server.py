"""
NAVIDOOR OCR Reading Assistant Server
Runs on port 5004, accepting camera frames via REST payloads,
performing preprocessing, text detection, multilingual recognition,
spatial sorting, and domain entity classification.
"""

import os
import sys
import threading
import warnings
from flask import Flask, request, jsonify
from flask_cors import CORS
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
from core.ocr_engine import OCREngine

app = Flask(__name__)
CORS(app)

PORT = int(os.environ.get("OCR_PORT", 5004))
MAX_BASE64_LENGTH = 8 * 1024 * 1024  # ~6MB binary image ceiling

# Single-flight lock prevents concurrent PyTorch CPU threads from exhausting memory
_inference_lock = threading.Lock()

# Initialize OCR Engine with memory-bounded LRU reader cache (max 2 active readers)
ocr_engine = OCREngine(languages=["en", "hi"], gpu=False, max_readers=2)


def _run_ocr_locked(image_payload, mode="glance", category_hint=None, language="en"):
    """
    Executes OCR under a non-blocking single-flight lock so burst requests
    fail fast with HTTP 429 instead of saturating CPU/RAM.
    """
    if isinstance(image_payload, str) and len(image_payload) > MAX_BASE64_LENGTH:
        return jsonify({"success": False, "error": "Image payload exceeds 8MB limit."}), 413

    if not _inference_lock.acquire(blocking=False):
        return jsonify({
            "success": False,
            "busy": True,
            "error": "OCR engine busy processing previous frame.",
        }), 429

    try:
        result = ocr_engine.process_image(
            image_payload,
            mode=mode,
            category_hint=category_hint,
            language=language,
        )
        return jsonify(result), 200
    finally:
        _inference_lock.release()


@app.route("/health", methods=["GET"])
def health_check():
    return jsonify({
        "status": "online",
        "service": "NAVIDOOR OCR Reading Assistant",
        "port": PORT,
        "engine": "EasyOCR (CRAFT + Multilingual Recognition)",
        "models_loaded": ocr_engine.reader is not None,
        "busy": _inference_lock.locked(),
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
    })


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
            if not data or "image" not in data:
                return jsonify({"success": False, "error": "Missing 'image' field in JSON"}), 400
            image_payload = data["image"]
            mode = data.get("mode", "glance")
            category_hint = data.get("category_hint", None)
            language = data.get("language", "en")

        elif request.files:
            file_key = "image" if "image" in request.files else ("file" if "file" in request.files else None)
            if not file_key:
                return jsonify({"success": False, "error": "No image file uploaded"}), 400

            uploaded_file = request.files[file_key]
            mode = request.form.get("mode", "glance")
            category_hint = request.form.get("category_hint", None)
            language = request.form.get("language", "en")

            pil_img = Image.open(uploaded_file.stream).convert("RGB")
            image_payload = np.array(pil_img)[:, :, ::-1]

        else:
            return jsonify({
                "success": False,
                "error": "Unsupported media type. Send JSON with base64 image or multipart/form-data.",
            }), 415

        return _run_ocr_locked(image_payload, mode=mode, category_hint=category_hint, language=language)

    except Exception as e:
        import traceback
        traceback.print_exc()
        return jsonify({"success": False, "error": str(e)}), 500


@app.route("/ocr/glance", methods=["POST"])
def glance_read():
    """Fast low-latency endpoint for live viewfinder scanning."""
    try:
        data = request.get_json() or {}
        image_payload = data.get("image")
        category_hint = data.get("category_hint")
        language = data.get("language", "en")
        if not image_payload:
            return jsonify({"success": False, "error": "Missing image"}), 400
        return _run_ocr_locked(image_payload, mode="glance", category_hint=category_hint, language=language)
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


@app.route("/ocr/deep", methods=["POST"])
def deep_read():
    """High-definition endpoint for dense documents, medicine prescriptions, and menus."""
    try:
        data = request.get_json() or {}
        image_payload = data.get("image")
        category_hint = data.get("category_hint")
        language = data.get("language", "en")
        if not image_payload:
            return jsonify({"success": False, "error": "Missing image"}), 400
        return _run_ocr_locked(image_payload, mode="deep", category_hint=category_hint, language=language)
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


if __name__ == "__main__":
    print(f"[*] Starting NAVIDOOR OCR Reading Server on http://0.0.0.0:{PORT}")
    try:
        from waitress import serve
        print(f"[*] Serving via Waitress production WSGI (threads=4) on http://0.0.0.0:{PORT}")
        serve(app, host="0.0.0.0", port=PORT, threads=4)
    except ImportError:
        print("[!] waitress not installed; falling back to Flask dev server.")
        app.run(host="0.0.0.0", port=PORT, debug=False, threaded=True)
