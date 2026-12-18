"""Exercise a private backend and its auto-spawned OCR worker. Requires psutil."""
from concurrent.futures import ThreadPoolExecutor
import json
import math
import os
from pathlib import Path
import socket
import statistics
import subprocess
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

import psutil
from smoke_live import frame

TESTS = Path(__file__).resolve().parent
ROOT = TESTS.parents[1]


def request(url, payload=None):
    body = json.dumps(payload).encode() if payload else None
    req = Request(url, body, {"Content-Type": "application/json"})
    try:
        response = urlopen(req, timeout=40)
    except HTTPError as error:
        response = error
    with response:
        if response.status == 429:
            assert response.headers.get("Retry-After") == "1"
        return response.status, json.load(response)


def ready(backend, node):
    deadline = time.monotonic() + 120
    while time.monotonic() < deadline and node.poll() is None:
        try:
            health = request(backend + "/api/ocr/health")[1]
            if health.get("online"):
                print("Ready", health["reader_cache"], flush=True)
                return
        except URLError:
            pass
        time.sleep(0.5)
    raise RuntimeError("Backend or OCR failed to start")


def workers(node):
    return [child for child in psutil.Process(node.pid).children()
            if str(ROOT / "ocr" / "ocr_server.py") in child.cmdline()]


def exercise(node, env):
    backend, ocr = env["OCR_TEST_BACKEND"], env["OCR_SERVICE_URL"]
    ready(backend, node)
    worker, = workers(node)
    endpoint = backend + "/api/ocr/analyze"
    for script in ("smoke_live", "privacy_ocr"):
        subprocess.run([sys.executable, str(TESTS / (script + ".py"))], env=env, check=True)
    frames = {"sign": frame("EXIT 204")["image"], "blank": frame("")["image"],
              "changed": frame("EXIT 205")["image"]}
    subprocess.run(["node", "scripts/test-server-ocr.js"], cwd=ROOT / "frontend",
                   input=json.dumps(frames), text=True, env=env, check=True)
    subprocess.run(["node", str(TESTS / "live_read.js")], cwd=ROOT,
                   input=json.dumps(frames), text=True, env=env, check=True)

    samples, memory = [], []
    before = request(ocr + "/metrics")[1]
    assert before["error_count"] == 0, before
    count = max(10, int(os.getenv("OCR_LOAD_SCANS", "60")))
    start = time.monotonic()
    for i in range(count):
        expected = f"EXIT {204 + i % 2}"
        payload = frame(expected, 68 + i % 5)
        tick = time.monotonic()
        status, result = request(endpoint, payload)
        samples.append((time.monotonic() - tick) * 1000)
        assert status == 200 and result["text"].strip().upper() == expected, (i, status, result)
        memory.append(round(worker.memory_info().rss / 1048576))
    p95 = sorted(samples)[math.ceil(count * .95) - 1]
    print("Sequential", count, "elapsed s", round(time.monotonic() - start, 1),
          "mean/p50/p95 ms", round(statistics.mean(samples)), round(statistics.median(samples)),
          round(p95), "under 400 ms", sum(t < 400 for t in samples),
          "RSS first/max/last MiB", memory[0], max(memory), memory[-1], flush=True)
    target = os.getenv("OCR_MAX_P95_MS")

    busy = completed = 0
    with ThreadPoolExecutor(max_workers=5) as pool:
        labels = ["EXIT 204", "EXIT 205", "NORTH EXIT", "GATE 204", "STOP"]
        for _ in range(10):
            responses = list(pool.map(lambda p: request(endpoint, p), [frame(s) for s in labels]))
            for expected, (status, result) in zip(labels, responses):
                if status == 429:
                    assert result["busy"]
                    busy += 1
                else:
                    assert status == 200 and result["text"].upper() == expected, result
                    completed += 1
    metrics = request(ocr + "/metrics")[1]
    print("Burst completed/busy", completed, busy, "metrics", metrics, flush=True)
    assert metrics["busy_429_rejects"] - before["busy_429_rejects"] == busy == 0
    assert completed == 50 and metrics["queued_requests"] > before["queued_requests"]
    assert metrics["completed_requests"] - before["completed_requests"] == count + completed
    assert metrics["error_count"] == before["error_count"]
    assert metrics["p95_inference_ms"] > 0
    worker.terminate()
    worker.wait(10)
    tick = time.monotonic()
    status, result = request(endpoint, frame("EXIT 204"))
    assert status in (200, 503), result
    ready(backend, node)
    replacement, = workers(node)
    assert replacement.pid != worker.pid
    status, result = request(endpoint, frame("EXIT 204"))
    assert status == 200 and result["text"].upper() == "EXIT 204"
    print("Worker restarted and recognized sign in", round(time.monotonic() - tick, 1), "s")
    if target and p95 > float(target):
        raise SystemExit(f"Backend p95 {p95:.1f} ms exceeded {target} ms")


if __name__ == "__main__":
    host = "127.0.0.1"
    with socket.socket() as a, socket.socket() as b:
        a.bind((host, 0))
        b.bind((host, 0))
        api, port = a.getsockname()[1], b.getsockname()[1]
    env = dict(os.environ, PORT=str(api), NAVIDOOR_BIND_HOST=host, OCR_HOST=host,
               OCR_PORT=str(port), OCR_PYTHON_BIN=sys.executable, AUTO_SPAWN_OCR="true",
               OCR_ALLOW_DOWNLOAD="false", OCR_SERVICE_URL=f"http://{host}:{port}",
               OCR_TEST_BACKEND=f"http://{host}:{api}")
    node = subprocess.Popen(["node", "index.js"], cwd=ROOT / "backend", env=env)
    try:
        exercise(node, env)
    finally:
        children = workers(node) if node.poll() is None else []
        node.terminate()
        node.wait(10)
        for child in children:
            if child.is_running():
                child.terminate()
