"""Measure complete page recognition, including missed lines and changed digits."""
import base64
from difflib import SequenceMatcher
import io
import json
import os
import sys
import time
from urllib.request import Request, urlopen

from PIL import Image, ImageDraw, ImageFont


PAGE = """Visitor information
The main entrance opens at nine.
Take the lift to the second floor.
Report to the desk in Room 204.
Keep your ticket until you leave.
The library is beside the stairs.
Please return all books by Friday.
Use the east gate after six.
The last train leaves at 18:45.
For assistance call 12345."""


def page():
    image = Image.new("RGB", (880, 1100), "white")
    draw = ImageDraw.Draw(image)
    for idx, line in enumerate(PAGE.splitlines()):
        size = 44 if idx == 0 else 36
        try:
            font = ImageFont.truetype("arial.ttf", size)
        except OSError:
            font = ImageFont.truetype("DejaVuSans.ttf", size)
        draw.text((65, 90 + idx * 80), line, font=font, fill="#222222")
    return image


if __name__ == "__main__":
    buf = io.BytesIO()
    page().save(buf, "JPEG", quality=78)
    url = os.getenv("OCR_SERVICE_URL", "http://127.0.0.1:5004")
    for mode in ("glance", "deep"):
        payload = dict(image=base64.b64encode(buf.getvalue()).decode(), mode=mode, language="en")
        req = Request(url + "/ocr/read", json.dumps(payload).encode(), {"Content-Type": "application/json"})
        start = time.monotonic()
        with urlopen(req, timeout=90) as response:
            result = json.load(response)
        actual = result["text"]
        print(mode, round(time.monotonic() - start, 2), "seconds", result["inference_time_ms"],
              "ms inference", round(SequenceMatcher(None, PAGE.split(), actual.split()).ratio(), 3),
              repr(actual), flush=True)
        if "--strict" in sys.argv:
            assert result["success"] and actual.split() == PAGE.split(), actual
            assert result["quality"]["reader"] == "rapidocr"
            assert len(actual.splitlines()) == len(PAGE.splitlines())
