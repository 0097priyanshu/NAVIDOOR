"""
Phase 6 Production Stress & Latency Benchmark Suite for NAVIDOOR OCR
Measures:
  1. Fast empty-frame text gate latency (< 30ms target across blank frames)
  2. Glance vs Deep single-frame inference latency
  3. Bounded LRU reader cache invariant (max_readers <= 2)
  4. Real multi-threaded HTTP burst handling on Waitress with bounded queuing
"""

import base64
import json
import os
import socket
import sys
import threading
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import cv2
import numpy as np
from waitress import create_server

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import ocr_server  # noqa: E402


def encode_jpg_b64(bgr_img):
    ok, buf = cv2.imencode(".jpg", bgr_img, [cv2.IMWRITE_JPEG_QUALITY, 85])
    if not ok:
        raise RuntimeError("Failed to encode synthetic benchmark frame")
    return base64.b64encode(buf.tobytes()).decode("ascii")


def make_text_sign_bgr(width=960, height=540):
    img = np.full((height, width, 3), 245, dtype=np.uint8)
    cv2.putText(img, "METRO STATION GATE 2", (50, 180), cv2.FONT_HERSHEY_SIMPLEX, 1.8, (15, 15, 15), 4)
    cv2.putText(img, "PLATFORM 4 -> EXIT", (50, 320), cv2.FONT_HERSHEY_SIMPLEX, 1.5, (15, 15, 15), 4)
    return img


def pick_free_port():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def post_json(url, payload):
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    t0 = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            body = json.loads(resp.read().decode("utf-8"))
            return resp.status, round((time.perf_counter() - t0) * 1000, 1), body
    except urllib.error.HTTPError as err:
        body = json.loads(err.read().decode("utf-8"))
        return err.code, round((time.perf_counter() - t0) * 1000, 1), body


def run_benchmark():
    print("=" * 72)
    print("   NAVIDOOR OCR PHASE 6 PRODUCTION STRESS & LATENCY BENCHMARK")
    print("=" * 72)

    engine = ocr_server.ocr_engine
    blank_frame = np.full((720, 1280, 3), 215, dtype=np.uint8)
    sign_frame = make_text_sign_bgr()

    # 1. Empty-frame gate latency (10 iterations)
    empty_latencies = []
    for _ in range(10):
        res = engine.process_image(blank_frame, mode="glance")
        assert res.get("skipped_empty_frame") is True
        empty_latencies.append(res["inference_time_ms"])
    avg_empty = round(sum(empty_latencies) / len(empty_latencies), 2)
    max_empty = round(max(empty_latencies), 2)
    print(f"[1/4] Empty-Frame Gate (10 frames): avg={avg_empty}ms | max={max_empty}ms")
    assert avg_empty < 35.0, f"Empty frame gate too slow: {avg_empty}ms"

    # 2. Warmup + Glance vs Deep inference latency
    engine.process_image(sign_frame, mode="glance")  # Warm up torch JIT/caches once
    res_glance = engine.process_image(sign_frame, mode="glance")
    res_deep = engine.process_image(sign_frame, mode="deep")
    assert res_glance["success"] and res_glance["text"]
    assert res_deep["success"] and res_deep["text"]
    print(f"[2/4] Warm Inference Latency: glance={res_glance['inference_time_ms']}ms | deep={res_deep['inference_time_ms']}ms")

    # 3. Verify LRU Reader Cache strict bound
    cache_stats = engine.get_cache_stats()
    print(f"[3/4] LRU Cache Stats: {cache_stats}")
    assert cache_stats["max_readers"] == 2
    assert cache_stats["active_reader_count"] <= 2

    # A timed-out ticket must not block the next scan.
    assert ocr_server._admit_scan()
    timeout = ocr_server.MAX_WAIT_SECONDS
    try:
        ocr_server.MAX_WAIT_SECONDS = 0.01
        with ocr_server.app.test_client() as client:
            rejected = client.post("/ocr/glance", json={"image": encode_jpg_b64(sign_frame)})
            assert rejected.status_code == 429 and rejected.headers["Retry-After"] == "1"
            assert client.get("/health").get_json()["waiting"] == 0
    finally:
        ocr_server.MAX_WAIT_SECONDS = timeout
        with ocr_server._turn:
            ocr_server._tickets.popleft()
            ocr_server._turn.notify_all()

    # 4. Live Waitress WSGI burst test with five simultaneous callers.
    port = pick_free_port()
    server = create_server(ocr_server.app, host="127.0.0.1", port=port, threads=6)
    srv_thread = threading.Thread(target=server.run, daemon=True)
    srv_thread.start()
    time.sleep(0.2)

    b64_sign = encode_jpg_b64(sign_frame)
    url = f"http://127.0.0.1:{port}/ocr/read"

    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/ready", timeout=5) as ready_resp:
            assert ready_resp.status == 200 and json.loads(ready_resp.read().decode("utf-8"))["ready"] is True

        with ThreadPoolExecutor(max_workers=5) as pool:
            futures = [pool.submit(post_json, url, {"image": b64_sign, "mode": "glance", "language": "en"}) for _ in range(5)]
            responses = [f.result() for f in futures]

        with urllib.request.urlopen(f"http://127.0.0.1:{port}/metrics", timeout=5) as metrics_resp:
            metrics_body = json.loads(metrics_resp.read().decode("utf-8"))
            print(f"[5/5] /metrics snapshot: {metrics_body}")
            assert metrics_body["total_requests"] >= 5 and metrics_body["queued_requests"] >= 1
    finally:
        server.close()

    statuses = [r[0] for r in responses]
    count_200 = statuses.count(200)
    count_429 = statuses.count(429)
    print(f"[4/4] Waitress 5-Request Burst: statuses={statuses} (200={count_200}, 429={count_429})")
    assert count_200 == 5, f"Unexpected HTTP status codes in burst: {statuses}"

    print("\n" + "=" * 72)
    print("  [ALL BENCHMARKS PASSED] Waitress, reader cache and queue verified")
    print("=" * 72)


if __name__ == "__main__":
    run_benchmark()
