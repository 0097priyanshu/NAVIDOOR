"""
NAVIDOOR OCR Preprocessor
Handles image quality checks, fast empty-frame text-presence gating,
blur detection, CLAHE contrast enhancement, glare suppression,
and lightweight OpenCV perspective deskewing for mobile camera frames.
"""

import cv2
import numpy as np
from PIL import Image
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
        image_bytes = base64.b64decode(raw_b64)
        pil_img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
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
    new_w = int(w * scale)
    new_h = int(h * scale)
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


def preprocess_frame(image_payload, mode="glance"):
    """
    Full preprocessing pipeline.
    mode: 'glance' (fast for live scan) or 'deep' (full enhancement + deskew)
    Returns:
        processed_bgr, quality_dict, scale, has_text
    """
    img_bgr = decode_image_payload(image_payload)

    # 1. Quality & blur check
    quality = check_blur(img_bgr, threshold=40.0 if mode == "glance" else 55.0)

    # 2. Fast empty-wall / uniform surface gate
    has_text = has_text_like_edges(img_bgr)
    if not has_text:
        return img_bgr, quality, 1.0, False

    # 3. Resize to production mobile/CPU dimensions (640px for fast glance, 1440px for deep)
    max_dim = 640 if mode == "glance" else 1440
    processed, scale = resize_for_inference(img_bgr, max_dim=max_dim)

    # 4. Deep enhancements & lightweight deskew
    if mode == "deep":
        processed = suppress_glare(processed)
        processed = enhance_contrast(processed)
        processed, skew_angle = deskew_image(processed)
        quality["skew_angle_deg"] = skew_angle

    return processed, quality, scale, True
