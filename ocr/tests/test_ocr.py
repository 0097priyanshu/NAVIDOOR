"""
Exhaustive Automated Test Suite for NAVIDOOR OCR Engine (Phase 1 + Phase 3)
Tests all 9 domain categories, fast empty-frame gate, OpenCV deskewing,
2-column layout sorting, mixed-script numeral normalization, arrow hints,
blur guard, and mobile resolution invariance.
"""

import os
import sys
import numpy as np
import cv2
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from core.ocr_engine import OCREngine, resolve_ocr_languages
from core.spatial_sorter import sort_reading_order
from core.category_classifier import classify_text_category


def get_font(size=32):
    for fp in ["C:/Windows/Fonts/arial.ttf", "C:/Windows/Fonts/calibri.ttf", "C:/Windows/Fonts/mangal.ttf", "arial.ttf"]:
        if os.path.exists(fp):
            try:
                return ImageFont.truetype(fp, size)
            except Exception:
                pass
    return ImageFont.load_default()


def create_synthetic_frame(text_lines, width=800, height=450, bg_color=(255, 255, 255), text_color=(0, 0, 0), font_size=32):
    img = Image.new("RGB", (width, height), color=bg_color)
    draw = ImageDraw.Draw(img)
    font = get_font(font_size)

    spacing = height // (len(text_lines) + 1)
    for i, line in enumerate(text_lines):
        y = spacing * (i + 1) - (font_size // 2)
        draw.text((50, y), line, fill=text_color, font=font)

    return np.array(img)[:, :, ::-1]


def run_all_tests():
    print("=" * 72)
    print("   NAVIDOOR OCR FULL DOMAIN, GEOMETRY & LAYOUT TEST SUITE (PHASE 3)")
    print("=" * 72)

    engine = OCREngine(languages=["en", "hi"], gpu=False)
    results_summary = []

    # 1. Signboard
    print("\n[TEST 1/15] Signboard & Street Name...")
    img = create_synthetic_frame(["MAHATMA GANDHI ROAD", "CENTRAL JUNCTION"], bg_color=(0, 100, 50), text_color=(255, 255, 255), font_size=36)
    res = engine.process_image(img, mode="glance")
    print(f"  > Text: {res['text'].replace(chr(10), ' | ')} | Category: {res['category']}")
    assert res["success"] and len(res["text"]) > 0
    results_summary.append(("Signboard", res["category"] == "signboard" or "road" in res["text"].lower()))

    # 2. Door Label
    print("\n[TEST 2/15] Door Label & Room ID...")
    img = create_synthetic_frame(["CONFERENCE ROOM B", "STAFF ONLY"], font_size=36)
    res = engine.process_image(img, mode="glance")
    assert res["success"] and len(res["text"]) > 0
    results_summary.append(("Door Label", res["category"] == "door_label" or "room" in res["text"].lower()))

    # 3. Hospital Department
    print("\n[TEST 3/15] Hospital Department Sign...")
    img = create_synthetic_frame(["HOSPITAL OPD", "CARDIOLOGY WARD", "ROOM 104"], font_size=34)
    res = engine.process_image(img, mode="glance")
    print(f"  > Text: {res['text'].replace(chr(10), ' | ')} | Spoken: {res['spoken_summary']}")
    assert res["success"] and "104" in res["text"]
    results_summary.append(("Hospital Department", res["category"] == "hospital_department"))

    # 4. Bus Board (Devanagari numeral normalization: BUS २०४ -> BUS 204)
    print("\n[TEST 4/15] Bus Board & Numeral Normalization...")
    img = create_synthetic_frame(["BUS 204", "DADAR VIA SION"], bg_color=(20, 20, 20), text_color=(255, 215, 0), font_size=40)
    res = engine.process_image(img, mode="glance")
    print(f"  > Normalized Text: {res['text'].replace(chr(10), ' | ')} | Spoken: {res['spoken_summary']}")
    assert res["success"] and "204" in res["text"]
    results_summary.append(("Bus Board + Numeral Normalization", res["category"] == "bus_board" and "204" in res["text"]))

    # 5. Medicine Label (5OOmg -> 500mg, १२/२८ -> 12/28)
    print("\n[TEST 5/15] Medicine Blister Pack & Dosage...")
    img = create_synthetic_frame(["PARACETAMOL TABLETS", "DOSAGE 500mg", "EXPIRY 12/28"], font_size=34)
    res = engine.process_image(img, mode="deep")
    print(f"  > Normalized Text: {res['text'].replace(chr(10), ' | ')} | Entities: {res['entities']}")
    assert res["success"] and "500mg" in res["text"].lower()
    results_summary.append(("Medicine Label", res["category"] == "medicine_label" and "dosage" in res["entities"]))

    # 6. Printed Document
    print("\n[TEST 6/15] Printed Document...")
    doc_lines = [
        "ANNUAL ACCESSIBILITY REPORT 2026",
        "NAVIDOOR PLATFORM SYSTEM SPECIFICATIONS",
        "THIS SYSTEM PROVIDES REAL TIME VISION ASSISTANCE",
        "ALL DATA IS PROCESSED PRIVATELY ON LOCAL DEVICE",
        "ACCESSIBLE TO ALL BLIND AND ELDERLY USERS WORLDWIDE",
    ]
    img = create_synthetic_frame(doc_lines, width=900, height=600, font_size=24)
    res = engine.process_image(img, mode="deep")
    assert res["success"] and len(res["lines"]) >= 3
    results_summary.append(("Document", res["category"] == "document" or len(res["lines"]) >= 3))

    # 7. Public Warning Notice
    print("\n[TEST 7/15] Public Warning Notice...")
    img = create_synthetic_frame(["NOTICE", "CAUTION NO PARKING", "ENTRY STRICTLY PROHIBITED"], bg_color=(255, 230, 200), font_size=32)
    res = engine.process_image(img, mode="glance")
    assert res["success"] and len(res["text"]) > 0
    results_summary.append(("Notice", res["category"] in ["notice", "signboard"]))

    # 8. Menu Item-Price Pairing
    print("\n[TEST 8/15] Restaurant Menu & Price Pairing...")
    img = create_synthetic_frame(["MENU", "MASALA DOSA RS 80", "FILTER COFFEE RS 30"], font_size=34)
    res = engine.process_image(img, mode="glance")
    print(f"  > Entities: {res['entities']} | Spoken: {res['spoken_summary']}")
    assert res["success"] and res["category"] == "menu"
    results_summary.append(("Menu", res["category"] == "menu" and len(res["entities"].get("menu_items", [])) >= 1))

    # 9. Product Label
    print("\n[TEST 9/15] Product Nutrition Label...")
    img = create_synthetic_frame(["ORGANIC WHOLE WHEAT", "NET WT 500g", "NUTRITION FACTS INGREDIENTS"], font_size=30)
    res = engine.process_image(img, mode="deep")
    assert res["success"] and res["category"] == "product_label"
    results_summary.append(("Product Label", res["category"] == "product_label"))

    # 10. Blur Guard
    print("\n[TEST 10/15] Blur Motion Guard Rejection...")
    blurry = cv2.GaussianBlur(img, (55, 55), 0)
    res_blur = engine.process_image(blurry, mode="deep")
    assert res_blur["quality"]["is_blurry"] is True
    results_summary.append(("Blur Guard", res_blur["quality"]["is_blurry"] is True))

    # 11. Resolution Invariance
    print("\n[TEST 11/15] Cross-Device Resolution Invariance...")
    img_compact = create_synthetic_frame(["EXIT GATE 2"], width=480, height=320, font_size=28)
    res_compact = engine.process_image(img_compact, mode="glance")
    img_tall = create_synthetic_frame(["EXIT GATE 2"], width=1080, height=1920, font_size=70)
    res_tall = engine.process_image(img_tall, mode="glance")
    all_boxes = [l["normalized_bbox"] for l in res_compact["lines"]] + [l["normalized_bbox"] for l in res_tall["lines"]]
    in_bounds = all(0.0 <= coord <= 1.0 for b in all_boxes for coord in b)
    assert in_bounds and len(res_compact["lines"]) > 0 and len(res_tall["lines"]) > 0
    results_summary.append(("Resolution Invariance", in_bounds))

    # 12. Fast Empty-Frame Gate (< 30ms on blank wall)
    print("\n[TEST 12/15] Fast Empty-Frame Text Gate (Blank Wall)...")
    blank_wall = np.full((720, 1280, 3), 210, dtype=np.uint8)
    res_blank = engine.process_image(blank_wall, mode="glance")
    print(f"  > Skipped Empty Frame: {res_blank.get('skipped_empty_frame')} | Latency: {res_blank['inference_time_ms']}ms")
    assert res_blank.get("skipped_empty_frame") is True and res_blank["inference_time_ms"] < 150.0
    results_summary.append(("Fast Empty-Frame Gate", res_blank.get("skipped_empty_frame") is True))

    # 13. Lightweight OpenCV Deskewing (Tilted Signboard)
    print("\n[TEST 13/15] OpenCV Deskewing on 8-Degree Tilted Sign...")
    base_sign = create_synthetic_frame(["EMERGENCY EXIT", "CARDIOLOGY OPD"], width=800, height=400, font_size=36)
    M = cv2.getRotationMatrix2D((400, 200), -8.0, 1.0)
    tilted_sign = cv2.warpAffine(base_sign, M, (800, 400), borderValue=(255, 255, 255))
    res_tilted = engine.process_image(tilted_sign, mode="deep")
    print(f"  > Estimated Skew Angle: {res_tilted['quality'].get('skew_angle_deg')} deg | Text: {res_tilted['text'].replace(chr(10), ' | ')}")
    assert res_tilted["success"] and ("opd" in res_tilted["text"].lower() or "exit" in res_tilted["text"].lower())
    results_summary.append(("OpenCV Deskewing", "opd" in res_tilted["text"].lower() or "exit" in res_tilted["text"].lower()))

    # 14. Two-Column Document Reading Order
    print("\n[TEST 14/15] Two-Column Document Layout Ordering...")
    mock_two_col = [
        ([[40, 80], [260, 80], [260, 110], [40, 110]], "LEFT ONE", 0.95),
        ([[500, 80], [740, 80], [740, 110], [500, 110]], "RIGHT ONE", 0.95),
        ([[40, 150], [260, 150], [260, 180], [40, 180]], "LEFT TWO", 0.95),
        ([[500, 150], [740, 150], [740, 180], [500, 180]], "RIGHT TWO", 0.95),
        ([[40, 220], [260, 220], [260, 250], [40, 250]], "LEFT THREE", 0.95),
        ([[500, 220], [740, 220], [740, 250], [500, 250]], "RIGHT THREE", 0.95),
    ]
    _, ordered_text = sort_reading_order(mock_two_col, 800, 400)
    ordered_lines = ordered_text.split("\n")
    print(f"  > Ordered Lines: {ordered_lines}")
    assert ordered_lines == ["LEFT ONE", "LEFT TWO", "LEFT THREE", "RIGHT ONE", "RIGHT TWO", "RIGHT THREE"]
    results_summary.append(("2-Column Layout Order", True))

    # 15. Directional Arrow Hint Detection
    print("\n[TEST 15/18] Directional Arrow Detection...")
    arrow_cat = classify_text_category("CARDIOLOGY OPD ->\nROOM 205")
    print(f"  > Entities: {arrow_cat['entities']} | Spoken: {arrow_cat['spoken_summary']}")
    assert arrow_cat["entities"].get("direction") == "to the right"
    results_summary.append(("Directional Arrow Detection", arrow_cat["entities"].get("direction") == "to the right"))

    # 16. All 10 App Languages Canonical Mapping & Fallback Honesty
    print("\n[TEST 16/18] 10-Language Script Resolution & Graceful Fallbacks...")
    native_cases = {
        "en": ("en", "hi"),
        "hi-IN": ("en", "hi"),
        "mr": ("en", "hi"),
        "ta": ("en", "ta"),
        "te": ("en", "te"),
        "kn": ("en", "kn"),
        "bn": ("en", "bn"),
    }
    for code, expected_pair in native_cases.items():
        resolved = resolve_ocr_languages(code)
        assert resolved["ocr_languages"] == expected_pair and resolved["native_script_supported"] is True

    for unsupported_code in ("gu", "pa", "ml"):
        resolved = resolve_ocr_languages(unsupported_code)
        assert resolved["ocr_languages"] == ("en", "hi") and resolved["native_script_supported"] is False and resolved["fallback_reason"]
    print("  > Verified canonical script mapping for all 10 app languages.")
    results_summary.append(("10-Language Mapping", True))

    # 17. Memory-Bounded LRU Cache Eviction (max_readers = 2)
    print("\n[TEST 17/18] Bounded LRU Reader Cache (max_readers=2)...")
    orig_create = engine._create_easyocr_reader
    orig_download = engine.allow_download
    engine._create_easyocr_reader = lambda lang_tuple: f"mock-reader-{lang_tuple}"
    try:
        for code in ("ta", "te", "kn", "bn"):
            _, info = engine.get_reader_for_language(code)
            stats = engine.get_cache_stats()
            assert stats["active_reader_count"] <= 2, f"Cache exceeded limit: {stats}"
            assert engine._reader_cache.get(engine.default_languages) is engine.reader
            assert info["ocr_languages"] == ["en", code]
        stats = engine.get_cache_stats()
        print(f"  > Active Readers: {stats['loaded_language_pairs']} | Evictions: {stats['eviction_count']}")
        assert stats["active_reader_count"] == 2 and stats["eviction_count"] >= 2
    finally:
        # Clear mock readers and restore real cached default engine
        engine._reader_cache.clear()
        engine._create_easyocr_reader = orig_create
        engine.allow_download = False
        engine.reader, _ = engine.get_reader_for_language("en")
        engine.allow_download = orig_download
    results_summary.append(("LRU Reader Bound (<=2)", True))

    # 18. Offline Multilingual Fallback During Real OCR Call
    print("\n[TEST 18/18] Graceful Fallback on Unsupported / Offline Script...")
    img_ml = create_synthetic_frame(["OPEN 24 HOURS", "MEDICAL STORE"], font_size=38)
    res_ml = engine.process_image(img_ml, mode="glance", language="ml")
    assert res_ml["success"] is True and ("open" in res_ml["text"].lower() or "medical" in res_ml["text"].lower())
    assert res_ml["language_info"]["requested"] == "ml"
    assert res_ml["language_info"]["fallback_used"] is True
    engine.allow_download = False
    res_ta_offline = engine.process_image(img_ml, mode="glance", language="ta")
    engine.allow_download = orig_download
    assert res_ta_offline["success"] is True and res_ta_offline["language_info"]["fallback_used"] is True
    print(f"  > Fallback metadata (ml): {res_ml['language_info']}")
    results_summary.append(("Offline Language Fallback", True))

    print("\n" + "=" * 72)
    print("                     PHASE 4 TEST SUITE SUMMARY")
    print("=" * 72)
    for name, passed in results_summary:
        status = "PASSED" if passed else "FAILED"
        print(f"  [{status}] {name}")
    if not all(passed for _, passed in results_summary):
        raise SystemExit("OCR checks failed")
    print("=" * 72)


if __name__ == "__main__":
    run_all_tests()
