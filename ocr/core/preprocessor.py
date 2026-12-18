"""
NAVIDOOR OCR Preprocessor
Handles image quality checks, fast empty-frame text-presence gating,
blur detection, CLAHE contrast enhancement, glare suppression,
and lightweight OpenCV perspective deskewing for mobile camera frames.
"""

import cv2
import numpy as np
from PIL import Image, ImageOps
import io
import base64


def decode_image_payload(image_payload):
    """
    Decodes base64 string or numpy array into BGR OpenCV image.
    """
    if isinstance(image_payload, np.ndarray):
        return image_payload

    if isinstance(image_payload, str):
        raw_b64 = image_payload
        if "," in raw_b64:
            raw_b64 = raw_b64.split(",")[1]
        image_bytes = base64.b64decode(raw_b64, validate=True)
        with Image.open(io.BytesIO(image_bytes)) as image:
            if image.width * image.height > 25000000:
                raise ValueError("Image dimensions too large")
            pil_img = ImageOps.exif_transpose(image).convert("RGB")
        return np.array(pil_img)[:, :, ::-1]

    raise ValueError("Unsupported image payload format. Expected base64 string or numpy ndarray.")


def check_blur(image_bgr, threshold=50.0):
    """
    Calculates Laplacian variance to detect motion or focus blur.
    """
    gray = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)
    variance = float(cv2.Laplacian(gray, cv2.CV_64F).var())

    is_blurry = variance < threshold
    guidance = (
        "Image is blurry. Please hold your phone steady and try again."
        if is_blurry
        else "Image sharpness is clear."
    )

    return {
        "is_blurry": is_blurry,
        "score": round(variance, 2),
        "user_guidance": guidance,
    }


def has_text_like_edges(image_bgr):
    """
    Ultra-fast (< 10ms) pre-OCR gate on a 320px thumbnail.
    Rejects blank walls, uniform ceilings, or dark pockets before running heavy EasyOCR.
    """
    h, w = image_bgr.shape[:2]
    scale = 320.0 / float(max(h, w, 1))
    if scale < 1.0:
        thumb = cv2.resize(
            image_bgr,
            (max(1, int(w * scale)), max(1, int(h * scale))),
            interpolation=cv2.INTER_AREA,
        )
    else:
        thumb = image_bgr

    gray = cv2.cvtColor(thumb, cv2.COLOR_BGR2GRAY)
    std_dev = float(np.std(gray))
    if std_dev < 4.5:
        return False

    # Horizontal gradient picks up character strokes cheaply
    grad_x = cv2.Sobel(gray, cv2.CV_16S, 1, 0, ksize=3)
    abs_grad = cv2.convertScaleAbs(grad_x)
    strong_edges = int(np.count_nonzero(abs_grad > 28))
    edge_ratio = strong_edges / float(gray.size)

    return strong_edges >= 25 and edge_ratio >= 0.0008


def resize_for_inference(image_bgr, max_dim=1280):
    """
    Resizes image maintaining aspect ratio so mobile CPU inference remains bounded.
    """
    h, w = image_bgr.shape[:2]
    if max(h, w) <= max_dim:
        return image_bgr, 1.0

    scale = max_dim / float(max(h, w))
    new_w = max(1, int(w * scale))
    new_h = max(1, int(h * scale))
    resized = cv2.resize(image_bgr, (new_w, new_h), interpolation=cv2.INTER_AREA)
    return resized, scale


def enhance_contrast(image_bgr):
    """
    Applies CLAHE on L channel in LAB color space for dim corridors and shadowed labels.
    """
    lab = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2LAB)
    l, a, b = cv2.split(lab)

    clahe = cv2.createCLAHE(clipLimit=2.5, tileGridSize=(8, 8))
    l_enhanced = clahe.apply(l)

    lab_merged = cv2.merge((l_enhanced, a, b))
    return cv2.cvtColor(lab_merged, cv2.COLOR_LAB2BGR)


def suppress_glare(image_bgr):
    """
    Detects specular reflections (metallic blister packs / glossy signs) and softens glare spots.
    """
    gray = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)
    _, glare_mask = cv2.threshold(gray, 240, 255, cv2.THRESH_BINARY)

    glare_pct = (cv2.countNonZero(glare_mask) / float(gray.size)) * 100.0
    if 0.1 < glare_pct < 15.0:
        kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
        dilated_mask = cv2.dilate(glare_mask, kernel, iterations=1)
        return cv2.inpaint(image_bgr, dilated_mask, 3, cv2.INPAINT_TELEA)

    return image_bgr


def deskew_image(image_bgr, max_angle=15.0):
    """
    Lightweight OpenCV skew estimator using Hough line median angle clamped to +-15 deg.
    Corrects tilted pages and angled signboards in < 12ms without deep neural models.
    """
    h, w = image_bgr.shape[:2]
    scale = 480.0 / float(max(h, w, 1))
    small = (
        cv2.resize(image_bgr, (max(1, int(w * scale)), max(1, int(h * scale))))
        if scale < 1.0
        else image_bgr
    )

    gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
    # Connect characters horizontally into line bands
    blur = cv2.GaussianBlur(gray, (3, 3), 0)
    edges = cv2.Canny(blur, 50, 150)
    kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (15, 2))
    dilated = cv2.dilate(edges, kernel, iterations=1)

    lines = cv2.HoughLinesP(
        dilated,
        rho=1,
        theta=np.pi / 180.0,
        threshold=45,
        minLineLength=max(30, small.shape[1] // 8),
        maxLineGap=12,
    )

    if lines is None or len(lines) == 0:
        return image_bgr, 0.0

    angles = []
    for line in np.reshape(lines, (-1, 4)):
        x1, y1, x2, y2 = line
        dx = float(x2 - x1)
        dy = float(y2 - y1)
        if abs(dx) < 1e-3:
            continue
        angle = float(np.degrees(np.arctan2(dy, dx)))
        if -max_angle <= angle <= max_angle:
            angles.append(angle)

    if len(angles) < 2:
        return image_bgr, 0.0

    median_angle = float(np.median(angles))
    if abs(median_angle) < 1.5:
        return image_bgr, 0.0

    # Short lines can produce diagonal Hough segments even on a level page.
    # Only rotate if the edge pixels become more concentrated in horizontal rows.
    ys, xs = np.nonzero(edges)
    radians = np.radians(median_angle)
    projected = np.rint(ys * np.cos(radians) - xs * np.sin(radians)).astype(int)
    before = np.bincount(ys).astype(float)
    after = np.bincount(projected - projected.min()).astype(float)
    if after @ after < 1.08 * (before @ before):
        return image_bgr, 0.0

    center = (w / 2.0, h / 2.0)
    rot_mat = cv2.getRotationMatrix2D(center, median_angle, 1.0)
    rotated = cv2.warpAffine(
        image_bgr,
        rot_mat,
        (w, h),
        flags=cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_REPLICATE,
    )
    return rotated, round(median_angle, 2)


def stretch_faint_text(image):
    """Stretch only narrow luminance ranges. Avoid amplifying nearly flat noise."""
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    histogram = np.bincount(gray.ravel(), minlength=256).cumsum()
    lo, hi = np.searchsorted(histogram, gray.size * np.array([0.001, 0.999]))
    span = int(hi - lo)
    if not 12 <= span < 100:
        return image
    values = (np.arange(256) - lo) * min(8.0, 220.0 / span) + 16
    return cv2.LUT(image, np.clip(values, 0, 255).astype(np.uint8))


def trim_flat_margins(image, *, deskewed=False, enlarged_rows=False):
    """Return the content crop and origin for mapping OCR boxes back."""
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    edges = cv2.Canny(gray, 12, 32)
    if deskewed:
        # Rotating white paper can leave a faint perimeter seam that forces
        # CRAFT to scan the entire background. Keep all strong edges and
        # interior strokes, including faint print on the rest of the page.
        border = int(min(gray.shape) * 0.04)
        strong = cv2.Canny(gray, 60, 150)
        if border and cv2.countNonZero(strong):
            seam = (gray >= 225) & (strong == 0)
            seam[border:-border, border:-border] = False
            edges[seam] = 0
    x, y, w, h = cv2.boundingRect(edges)
    if not w or not h:
        return image, 0, 0
    # CRAFT rounds both dimensions up to multiples of 32. Trim only the
    # empty context on separated lines, keeping every glyph at full scale.
    pad = 24 if enlarged_rows else 32
    if deskewed and h >= 72 and has_separate_rows(image[y:y + h, x:x + w]):
        pad = 16
    if h <= 96 and w >= 3 * h:
        # Preserve context for tightly spaced rows. A single large line
        # has multiple glyphs spanning most of the edge band.
        contours, _ = cv2.findContours(edges[y:y + h, x:x + w], cv2.RETR_EXTERNAL,
                                       cv2.CHAIN_APPROX_SIMPLE)
        if sum(cv2.boundingRect(c)[3] >= 0.7 * h for c in contours) >= 3:
            pad = 14
    left, top = max(0, x - pad), max(0, y - pad)
    return image[top:y + h + pad, left:x + w + pad], left, top


def has_separate_rows(image):
    """Find separated bands of print in an enlarged, high-contrast crop."""
    edges = cv2.Canny(cv2.cvtColor(image, cv2.COLOR_BGR2GRAY), 60, 150)
    rows = np.flatnonzero(edges.any(axis=1))
    bands = np.split(rows, np.flatnonzero(np.diff(rows) > 8) + 1)
    return sum(len(band) >= 12 for band in bands) >= 2


def distant_text_region(image):
    """Look for a compact group of small characters before downsampling."""
    h, w = image.shape[:2]
    longest = max(h, w)
    if longest < 800:
        return None
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    low, high, _, _ = cv2.minMaxLoc(gray)
    if high - low < 20:
        return None
    # Connected stroke edges work for both light and dark text. Discard
    # borders, poles and other shapes too large to be individual letters.
    edges = cv2.Canny(gray, 60, 150)
    count, _, stats, _ = cv2.connectedComponentsWithStats(edges, connectivity=8)
    if count < 5 or count > 12000:
        return None
    x, y, widths, heights, areas = stats[1:].T
    glyphs = ((heights >= 6) & (heights <= longest * 0.055) &
              (widths >= 2) & (widths <= heights * 2.5) & (areas >= heights))
    if not 4 <= glyphs.sum() <= 80:
        return None
    # Avoid cropping a page or mixed-size signage down to a single word.
    height = float(np.median(heights[glyphs]))
    if height > longest * 0.013 or np.any(heights[glyphs] > height * 2.8):
        return None
    x1, y1 = int(x[glyphs].min()), int(y[glyphs].min())
    x2, y2 = int((x + widths)[glyphs].max()), int((y + heights)[glyphs].max())
    if x2 - x1 > w * 0.45 or y2 - y1 > min(h * 0.25, height * 8):
        return None
    # Require a row of at least four similarly sized components.
    centers = (y + heights / 2)[glyphs & (heights >= height * 0.65)]
    if not any(np.count_nonzero(abs(centers - cy) < height * 0.6) >= 4 for cy in centers):
        return None
    pad = int(3 * height)
    return max(0, x1 - pad), max(0, y1 - pad), min(w, x2 + pad), min(h, y2 + pad)


def preprocess_frame(image_payload, mode="glance", *, allow_crop=True):
    """Bound work first so blur scores are comparable across camera resolutions."""
    original = decode_image_payload(image_payload)
    region = None
    if allow_crop:
        image, source_scale = resize_for_inference(original, 1920)
        h, w = image.shape[:2]
        region = distant_text_region(image)
    if region:
        x1, y1, x2, y2 = region
        image = image[y1:y2, x1:x2]
        scale = min(3.0, 960 / max(image.shape[:2]))
        processed = cv2.resize(image, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)
        scale *= source_scale
    else:
        processed, scale = resize_for_inference(original, 960 if mode == "glance" else 1440)
    enhanced = stretch_faint_text(processed)
    quality = check_blur(enhanced, threshold=40.0 if mode == "glance" else 55.0)
    quality["contrast_stretched"] = enhanced is not processed
    if region:
        quality["source_region"] = [x1 / w, y1 / h, x2 / w, y2 / h]
    processed = enhanced
    if not has_text_like_edges(processed):
        return processed, quality, scale, False

    # Bright characters are indistinguishable from glare by intensity alone.
    if mode == "deep" and not region:
        processed = enhance_contrast(processed)
    processed, angle = deskew_image(processed)
    quality["skew_angle_deg"] = angle
    return processed, quality, scale, True
