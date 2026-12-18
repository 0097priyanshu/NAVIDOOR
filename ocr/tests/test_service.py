"""Run a private copy of the real OCR server with local models."""
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import time
import unittest
from concurrent.futures import ThreadPoolExecutor
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from smoke_live import frame


class ServiceTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        cls.url = f"http://127.0.0.1:{port}"
        server = Path(__file__).resolve().parents[1] / "ocr_server.py"
        process = subprocess.Popen(
            [sys.executable, str(server)],
            env=dict(os.environ, OCR_HOST="127.0.0.1", OCR_PORT=str(port)),
        )
        cls.addClassCleanup(process.wait, timeout=15)
        cls.addClassCleanup(process.terminate)
        deadline = time.monotonic() + 120
        while time.monotonic() < deadline and process.poll() is None:
            try:
                if cls.request("/ready")[0] == 200:
                    return
            except URLError:
                pass
            time.sleep(0.3)
        raise RuntimeError("Private OCR server failed to become ready")

    @classmethod
    def request(cls, path, payload=None):
        body = None if payload is None else json.dumps(payload).encode()
        req = Request(cls.url + path, body, {"Content-Type": "application/json"})
        try:
            response = urlopen(req, timeout=30)
        except HTTPError as error:
            response = error
        with response:
            return response.status, json.load(response)

    def test_invalid_input(self):
        for path in ("/ocr/read", "/ocr/glance", "/ocr/deep"):
            for payload in (42, ["image"], {}, {"image": "***"},
                            {"image": frame("EXIT")["image"], "category_hint": ["bus"]}):
                with self.subTest(path=path, payload=payload):
                    status, result = self.request(path, payload)
                    self.assertEqual(status, 400)
                    self.assertFalse(result["success"])
        self.assertEqual(self.request("/ocr/read", {"image": "A" * 8388609})[0], 413)
        metrics = self.request("/metrics")[1]
        self.assertEqual(metrics["invalid_images"], 3)
        self.assertEqual(metrics["error_count"], 0)

    def test_busy_and_recovery(self):
        payload = frame("EXIT 204")
        before = self.request("/metrics")[1]
        with ThreadPoolExecutor(max_workers=7) as pool:
            scans = [pool.submit(self.request, "/ocr/deep", payload) for _ in range(7)]
            results = [scan.result() for scan in scans]
        self.assertEqual(sorted(status for status, _ in results), [200] * 5 + [429] * 2)
        for status, result in results:
            if status == 429:
                self.assertTrue(result["busy"])
            else:
                self.assertIn("204", result["text"])
        self.assertEqual(self.request("/health")[1]["waiting"], 0)
        for _ in range(3):
            start = time.monotonic()
            status, result = self.request("/ocr/glance", payload)
            print("Glance round trip (ms)", round(1000 * (time.monotonic() - start)))
            self.assertEqual(status, 200)
            self.assertIn("EXIT", result["text"].upper())
        after = self.request("/metrics")[1]
        self.assertEqual(after["busy_429_rejects"] - before["busy_429_rejects"], 2)
        self.assertEqual(after["queued_requests"] - before["queued_requests"], 4)
        self.assertEqual(after["completed_requests"] - before["completed_requests"], 8)
        self.assertTrue(self.request("/ready")[1]["ready"])


if __name__ == "__main__":
    unittest.main()
