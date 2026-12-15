"""Distant sign regression using small glyphs on a 1920x1080 frame."""
import base64
import io
import json
import os
from urllib.request import Request, urlopen

from PIL import Image, ImageDraw, ImageFont


def sign(size, label, scene):
    image = Image.new("RGB", (1920, 1080), "#cedbe2")
    draw = ImageDraw.Draw(image)
    if scene:
        draw.rectangle((0, 620, 1920, 1080), fill="#86867e")
        draw.rectangle((160, 120, 450, 620), fill="#666666")
        draw.rectangle((1460, 230, 1800, 620), fill="#a08d78")
        draw.rectangle((1020, 430, 1030, 780), fill="#424542")
    draw.rectangle((880, 370, 1170, 438), fill="#154537")
    try:
        font = ImageFont.truetype("arialbd.ttf", size)
    except OSError:
        font = ImageFont.truetype("DejaVuSans-Bold.ttf", size)
    draw.text((1025, 404), label, fill="white", font=font, anchor="mm")
    data = io.BytesIO()
    image.save(data, "JPEG", quality=70)
    return base64.b64encode(data.getvalue()).decode()


def run():
    url = os.getenv("OCR_SERVICE_URL", "http://127.0.0.1:5004")
    cases = [(16, "NORTH EXIT", False), (20, "PUNE ROAD", True), (24, "GATE 204", True),
             (14, "BUS STOP", True), (18, "CENTRAL PARK", True)]
    for size, label, scene in cases:
        for mode in ("glance", "deep"):
            body = json.dumps(dict(image=sign(size, label, scene), mode=mode)).encode()
            req = Request(url + "/ocr/read", body, {"Content-Type": "application/json"})
            with urlopen(req, timeout=45) as response:
                result = json.load(response)
            print(size, mode, result["inference_time_ms"], repr(result["text"]), flush=True)
            assert result["success"] and " ".join(result["text"].upper().split()) == label, result
            assert result["lines"]
            for line in result["lines"]:
                x1, y1, x2, y2 = line["normalized_bbox"]
                assert 0.45 < (x1 + x2) / 2 < 0.62 and 0.33 < (y1 + y2) / 2 < 0.41, line


if __name__ == "__main__":
    run()
