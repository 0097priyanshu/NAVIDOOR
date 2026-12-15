"""Run against local services. Fast glance avoids persistence and socket broadcasts."""
import base64
import io
import json
import os
import time
from urllib.request import Request, urlopen

from PIL import Image, ImageDraw, ImageFont


def check(url, payload=None):
    start = time.monotonic()
    body = json.dumps(payload).encode() if payload else None
    request = Request(url, body, {"Content-Type": "application/json"})
    with urlopen(request, timeout=30) as response:
        result = json.load(response)
    print(url, round(time.monotonic() - start, 2), "s", result.get("text", ""))
    return result


def frame(text, size=72):
    image = Image.new("RGB", (640, 240), "white")
    try:
        font = ImageFont.truetype("arial.ttf", size)
    except OSError:
        font = ImageFont.truetype("DejaVuSans.ttf", size)
    ImageDraw.Draw(image).multiline_text((80, 65), text, font=font, fill="black", spacing=0)
    buffer = io.BytesIO()
    image.save(buffer, "JPEG", quality=80)
    return {"image": base64.b64encode(buffer.getvalue()).decode(), "mode": "glance",
            "language": "en", "fastGlance": True, "generateAudio": False}


if __name__ == "__main__":
    ocr = os.getenv("OCR_SERVICE_URL", "http://127.0.0.1:5004")
    backend = os.getenv("OCR_TEST_BACKEND", "http://127.0.0.1:5001")
    assert check(ocr + "/ready")["ready"]
    endpoints = [ocr + "/ocr/read"]
    if backend:
        assert check(backend + "/api/ocr/health")["online"]
        endpoints.append(backend + "/api/ocr/analyze")
    for endpoint in endpoints:
        result = check(endpoint, frame("EXIT 204"))
        assert result["success"] and "204" in result["text"] and "EXIT" in result["text"].upper(), result
        blank = check(endpoint, frame(""))
        assert blank["success"] and not blank["text"].strip(), blank

    # Tight rows used to be rotated and then merged in reverse reading order.
    wrapped = "Please take the next train\nto reach the city center."
    for mode in ("glance", "deep"):
        result = check(endpoints[-1], {**frame(wrapped, 24), "mode": mode})
        assert result["text"].casefold().rstrip(".") == wrapped.casefold().rstrip("."), result
