"""
NAVIDOOR Spatial Sorter
Organizes OCR bounding boxes into natural reading order:
- Single-column line clustering (Top-to-Bottom, Left-to-Right)
- Automatic 2-column document detection (reads left column then right column)
- Preserves same-row pairing for restaurant menus (Dish .... Price)
"""

import re
import numpy as np


def polygon_to_bbox(polygon):
    """
    Converts 4-point polygon [[x1, y1], [x2, y2], [x3, y3], [x4, y4]] into [min_x, min_y, max_x, max_y].
    """
    pts = np.array(polygon)
    min_x = float(np.min(pts[:, 0]))
    min_y = float(np.min(pts[:, 1]))
    max_x = float(np.max(pts[:, 0]))
    max_y = float(np.max(pts[:, 1]))
    return [min_x, min_y, max_x, max_y]


def _cluster_into_lines(items):
    """Groups items sharing horizontal row bands and sorts each line left-to-right."""
    if not items:
        return []

    sorted_items = sorted(items, key=lambda it: it["center_y"])
    lines = []
    current_line = [sorted_items[0]]
    current_line_y = sorted_items[0]["center_y"]
    current_line_h = sorted_items[0]["height"]

    for item in sorted_items[1:]:
        y_diff = abs(item["center_y"] - current_line_y)
        # Recognition boxes include padding. A tall box must not pull the
        # following row into this one, especially when the left edges align.
        threshold = min(current_line_h, item["height"]) * 0.45
        x1, _, x2, _ = item["bbox_px"]
        for other in current_line:
            left, _, right, _ = other["bbox_px"]
            overlap = min(right, x2) - max(left, x1)
            if overlap > 0.5 * min(right - left, x2 - x1):
                threshold *= 0.5
                break

        if y_diff <= threshold:
            current_line.append(item)
            current_line_y = sum(x["center_y"] for x in current_line) / len(current_line)
            current_line_h = max(x["height"] for x in current_line)
        else:
            lines.append(current_line)
            current_line = [item]
            current_line_y = item["center_y"]
            current_line_h = item["height"]

    if current_line:
        lines.append(current_line)

    for line in lines:
        line.sort(key=lambda it: it["center_x"])
    return lines


def _looks_like_two_column_document(items, img_width):
    """
    Detects genuine 2-column layouts (e.g., notices/brochures) while avoiding
    splitting tabular menus where right column is mainly prices.
    """
    if len(items) < 6 or img_width <= 0:
        return False, None

    gutter_x = img_width * 0.50
    left_items = [it for it in items if it["bbox_px"][2] <= gutter_x + img_width * 0.04]
    right_items = [it for it in items if it["bbox_px"][0] >= gutter_x - img_width * 0.04]
    spanning = [
        it for it in items
        if it["bbox_px"][0] < gutter_x - img_width * 0.08
        and it["bbox_px"][2] > gutter_x + img_width * 0.08
    ]

    if len(left_items) < 3 or len(right_items) < 3:
        return False, None

    if len(spanning) > max(1, len(items) // 5):
        return False, None

    # If right column is mostly short prices/numbers, treat as menu/table row instead of 2 columns
    price_like = sum(
        1 for it in right_items
        if re.match(r"^(?:₹|rs\.?|inr|\$)?\s*\d+(?:[.,]\d+)?$", it["text"].strip(), re.IGNORECASE)
    )
    if price_like >= len(right_items) * 0.5:
        return False, None

    return True, gutter_x


def sort_reading_order(raw_results, img_width, img_height):
    """
    raw_results: list of tuples from EasyOCR: (bbox_polygon, text, confidence)
    Returns:
        sorted_lines: list of structured line dictionaries
        full_text: concatenated string in natural reading order
    """
    if not raw_results:
        return [], ""

    items = []
    for item in raw_results:
        polygon, text, conf = item
        clean_text = str(text).strip()
        if not clean_text or conf < 0.20:
            continue

        bbox = polygon_to_bbox(polygon)
        min_x, min_y, max_x, max_y = bbox

        center_y = (min_y + max_y) / 2.0
        center_x = (min_x + max_x) / 2.0
        height = max(1.0, max_y - min_y)

        norm_bbox = [
            round(max(0.0, min_x / img_width), 4),
            round(max(0.0, min_y / img_height), 4),
            round(min(1.0, max_x / img_width), 4),
            round(min(1.0, max_y / img_height), 4),
        ]

        items.append({
            "text": clean_text,
            "confidence": round(float(conf), 2),
            "bbox_px": [int(min_x), int(min_y), int(max_x), int(max_y)],
            "normalized_bbox": norm_bbox,
            "center_x": center_x,
            "center_y": center_y,
            "height": height,
        })

    if not items:
        return [], ""

    is_two_col, gutter_x = _looks_like_two_column_document(items, img_width)
    if is_two_col and gutter_x is not None:
        # Keep full-width header lines above columns, then Left column, then Right column
        headers = [it for it in items if it["bbox_px"][0] < gutter_x * 0.7 and it["bbox_px"][2] > gutter_x * 1.2]
        header_ids = {id(it) for it in headers}
        left_col = [it for it in items if id(it) not in header_ids and it["center_x"] <= gutter_x]
        right_col = [it for it in items if id(it) not in header_ids and it["center_x"] > gutter_x]

        lines = _cluster_into_lines(headers) + _cluster_into_lines(left_col) + _cluster_into_lines(right_col)
    else:
        lines = _cluster_into_lines(items)

    flattened_sorted = []
    text_lines = []

    for line in lines:
        line_text = " ".join(it["text"] for it in line)
        text_lines.append(line_text)

        for item in line:
            flattened_sorted.append({
                "text": item["text"],
                "confidence": item["confidence"],
                "normalized_bbox": item["normalized_bbox"],
                "line_text": line_text,
            })

    full_text = "\n".join(text_lines)
    return flattened_sorted, full_text
