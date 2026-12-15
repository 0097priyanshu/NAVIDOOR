"""Compare OCR accuracy on fixed JPEG inputs. Run against a local OCR server."""
import base64
from difflib import SequenceMatcher
import io
import json
import os
import subprocess
import sys
from urllib.request import Request, urlopen

from PIL import Image, ImageDraw, ImageFont, features


def render(lines, size, ink, paper, language):
    if language != "en" and not features.check("raqm"):
        if sys.platform != "win32":
            raise RuntimeError("Indic rendering requires Pillow with RAQM or Windows")
        # GDI+ shapes Devanagari conjuncts on Windows Pillow builds without RAQM.
        script = """
Add-Type -AssemblyName System.Drawing
$b = [Drawing.Bitmap]::new(1280,720)
$g = [Drawing.Graphics]::FromImage($b)
$g.Clear([Drawing.Color]::White)
$f = [Drawing.Font]::new('Nirmala UI',48,[Drawing.GraphicsUnit]::Pixel)
$g.DrawString($env:OCR_SAMPLE,$f,[Drawing.Brushes]::Black,80,180)
$b.Save([Console]::OpenStandardOutput(),[Drawing.Imaging.ImageFormat]::Png)
"""
        data = subprocess.check_output(["powershell", "-NoProfile", "-Command", script],
                                       env={**os.environ, "OCR_SAMPLE": lines})
        return Image.open(io.BytesIO(data)).convert("RGB")
    image = Image.new("RGB", (1280, 720), (paper,) * 3)
    name = "arial.ttf" if language == "en" else "Nirmala.ttc"
    try:
        font = ImageFont.truetype(name, size)
    except OSError:
        font = ImageFont.truetype("DejaVuSans.ttf" if language == "en" else "NotoSansDevanagari-Regular.ttf", size)
    ImageDraw.Draw(image).multiline_text((80, 180), lines, (ink,) * 3, font, spacing=12)
    return image


def cases():
    paragraph = "Please keep the entrance clear\nVisitors must report to reception\nOffice hours are nine to five"
    yield "small", paragraph, 23, 20, 245, "en"
    yield "faint", "PLATFORM 12\nNORTH EXIT", 42, 155, 180, "en"
    yield "reverse", "GATE 204\nMAIN ENTRANCE", 52, 255, 25, "en"
    yield "tilt", paragraph, 32, 20, 245, "en"
    yield "hindi", "\u092e\u0941\u0916\u094d\u092f \u0926\u094d\u0935\u093e\u0930", 48, 0, 255, "hi"
    yield "marathi", "\u092a\u0941\u0922\u0940\u0932 \u0938\u094d\u0925\u093e\u0928\u0915 \u092a\u0941\u0923\u0947", 48, 0, 255, "mr"


def words(text):
    return text.casefold().split()


def run():
    url = os.getenv("OCR_SERVICE_URL", "http://127.0.0.1:5004")
    timings = {"glance": [], "deep": []}
    exact = 0
    for name, expected, size, ink, paper, language in cases():
        image = render(expected, size, ink, paper, language)
        if name == "tilt":
            image = image.rotate(7, resample=Image.Resampling.BICUBIC, fillcolor="white")
        buffer = io.BytesIO()
        image.save(buffer, "JPEG", quality=70)
        for mode in ("glance", "deep"):
            payload = dict(image=base64.b64encode(buffer.getvalue()).decode(), mode=mode, language=language)
            request = Request(url + "/ocr/read", json.dumps(payload).encode(), {"Content-Type": "application/json"})
            with urlopen(request, timeout=60) as response:
                result = json.load(response)
            assert result["success"], result
            actual = result["text"]
            exact += words(actual) == words(expected)
            timings[mode].append(result["inference_time_ms"])
            for item in result["lines"]:
                x1, y1, x2, y2 = item["normalized_bbox"]
                assert 0 <= x1 < x2 <= 1 and 0 <= y1 < y2 <= 1, item
                if name == "tilt":
                    assert 0.15 < (y1 + y2) / 2 < 0.6, item
            score = SequenceMatcher(None, words(expected), words(actual)).ratio()
            print(name, mode, round(score, 3), result["inference_time_ms"], result["quality"]["score"],
                  json.dumps(actual), flush=True)


    count = sum(map(len, timings.values()))
    print(f"Exact word sequences (case and whitespace normalized): {exact}/{count}")
    for mode, times in timings.items():
        print(f"{mode} mean inference: {sum(times) / len(times):.0f} ms")
    if "--strict" in sys.argv and exact != count:
        raise SystemExit("One or more OCR fixtures did not match")


if __name__ == "__main__":
    run()
