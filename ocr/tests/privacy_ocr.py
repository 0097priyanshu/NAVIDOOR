"""Check local OCR request boundaries without sending any personal data."""
import json
import os
from urllib.error import HTTPError
from urllib.request import Request, urlopen


def expect(path, expected, data=None, content_type="application/json"):
    request = Request(os.getenv("OCR_TEST_BACKEND", "http://127.0.0.1:5001") + path, data,
                      {"Content-Type": content_type} if data else {})
    try:
        response = urlopen(request, timeout=15)
    except HTTPError as error:
        response = error
    with response:
        assert response.status == expected, (path, expected, response.status)
        assert response.headers["Cache-Control"] == "no-store"
        assert json.load(response)["success"] is False


if __name__ == "__main__":
    expect("/api/history?phone=0000000000", 410)
    for url in ("/api/ocr/glance", "/api/ocr/analyze"):
        expect(url, 415, b"abc", "text/plain")
        expect(url, 400, b"{")
        expect(url, 400, b'{"image":123}')
        expect(url, 400, b'{"image":"***"}')
        expect(url, 400, b'{"image":"YWJj","mode":"invalid"}')
        expect(url, 400, b'{"image":"YWJj"}')
        expect(url, 413, b'{"image":"' + b"A" * (8 * 1024 * 1024 + 4) + b'"}')
    print("History, no-store, malformed input and size checks passed")
