"""
NAVIDOOR OCR Engine
Coordinates fast pre-OCR gating, image preprocessing, multilingual text recognition,
spatial sorting, numeral normalization, and semantic category classification.
"""

import gc
import os
import sys
import threading
import time
import warnings
from collections import OrderedDict
from pathlib import Path
import cv2
import numpy as np
import torch
import easyocr

# Suppress noisy CPU-only PyTorch warnings cleanly in production logs
warnings.filterwarnings(
    "ignore",
    message=r".*torch\.quantize_per_tensor.*",
    category=UserWarning,
)
warnings.filterwarnings(
    "ignore",
    message=r".*'pin_memory' argument is set as true.*",
    category=UserWarning,
)
warnings.filterwarnings(
    "ignore",
    message=r".*overflow encountered in scalar add.*",
    category=RuntimeWarning,
)

# Ensure UTF-8 on Windows
if sys.platform == "win32":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass

from .preprocessor import decode_image_payload, has_separate_rows, preprocess_frame, trim_flat_margins
from .spatial_sorter import sort_reading_order
from .english_reader import build_reader, read_english
from .category_classifier import classify_text_category, normalize_mixed_numerals

MODELS_DIR = Path(__file__).resolve().parent.parent / "models"
DEFAULT_LANGUAGES = ("en", "hi")

# App languages mapped to EasyOCR script pairs.
# All Indic models in EasyOCR pair cleanly with English ('en').
# Languages marked native=False (gu, pa, ml) are not shipped in EasyOCR 1.7.x;
# they fall back to ("en", "hi") for detection while preserving voice translation downstream.
APP_LANGUAGE_MAP = {
    "en": {"ocr_langs": ("en", "hi"), "native": True, "reason": None},
    "hi": {"ocr_langs": ("en", "hi"), "native": True, "reason": None},
    "mr": {"ocr_langs": ("en", "hi"), "native": True, "reason": None},
    "ta": {"ocr_langs": ("en", "ta"), "native": True, "reason": None},
    "te": {"ocr_langs": ("en", "te"), "native": True, "reason": None},
    "kn": {"ocr_langs": ("en", "kn"), "native": True, "reason": None},
    "bn": {"ocr_langs": ("en", "bn"), "native": True, "reason": None},
    "gu": {
        "ocr_langs": DEFAULT_LANGUAGES,
        "native": False,
        "reason": "EasyOCR lacks native Gujarati script weights; using English/Devanagari OCR with Gujarati speech translation.",
    },
    "pa": {
        "ocr_langs": DEFAULT_LANGUAGES,
        "native": False,
        "reason": "EasyOCR lacks native Gurmukhi/Punjabi script weights; using English/Devanagari OCR with Punjabi speech translation.",
    },
    "ml": {
        "ocr_langs": DEFAULT_LANGUAGES,
        "native": False,
        "reason": "EasyOCR lacks native Malayalam script weights; using English/Devanagari OCR with Malayalam speech translation.",
    },
}


def resolve_ocr_languages(language="en"):
    """Normalizes app language code (e.g. 'hi-IN', 'ta') into canonical EasyOCR language pair."""
    normalized = (language or "en").strip().lower().split("-")[0].split("_")[0] or "en"
    spec = APP_LANGUAGE_MAP.get(normalized)
    if spec is None:
        return {
            "requested": normalized,
            "ocr_languages": DEFAULT_LANGUAGES,
            "native_script_supported": False,
            "fallback_reason": f"Language '{normalized}' uses default English/Devanagari OCR.",
        }
    return {
        "requested": normalized,
        "ocr_languages": spec["ocr_langs"],
        "native_script_supported": spec["native"],
        "fallback_reason": spec["reason"],
    }


class OCREngine:
    def __init__(self, languages=None, gpu=False, max_readers=2, allow_download=None):
        """
        Initializes EasyOCR Engine with a memory-bounded LRU cache of active readers.
        Default languages: English ('en') and Hindi/Marathi ('hi')
        """
        self.default_languages = tuple(languages or DEFAULT_LANGUAGES)
        self.languages = list(self.default_languages)
        self.gpu = gpu
        self.max_readers = max(1, int(max_readers))
        if allow_download is None:
            self.allow_download = os.environ.get("OCR_ALLOW_DOWNLOAD", "true").lower() != "false"
        else:
            self.allow_download = bool(allow_download)

        self.models_dir = str(MODELS_DIR)
        self.torch_threads = max(1, int(os.environ.get("OCR_TORCH_THREADS", min(6, os.cpu_count() or 4))))
        self.cpu_backend = "torch"
        try:
            torch.set_num_threads(max(1, self.torch_threads))
        except Exception:
            pass

        self._cache_lock = threading.Lock()
        self._reader_cache = OrderedDict()
        self._eviction_count = 0
        self.is_ready = False
        self.reader = self._get_or_load_reader_locked(self.default_languages)
        self.english_reader = None
        if os.getenv("OCR_ENGLISH_READER", "rapidocr") != "easyocr":
            try:
                self.english_reader = build_reader(self.torch_threads)
            except Exception as exc:
                print(f"[OCR] English reader unavailable, using EasyOCR: {exc}")
        if os.environ.get("OCR_WARMUP_ON_START", "true").lower() != "false":
            self.warmup()
        self.is_ready = True

    def warmup(self):
        """Runs a tiny synthetic forward pass to warm up PyTorch kernels before serving traffic."""
        try:
            t0 = time.perf_counter()
            dummy = np.full((96, 224, 3), 240, dtype=np.uint8)
            cv2.putText(dummy, "EXIT", (15, 70), cv2.FONT_HERSHEY_SIMPLEX, 2, (0, 0, 0), 3)
            with torch.inference_mode():
                self.reader.readtext(dummy, paragraph=False, detail=0, batch_size=1, canvas_size=224, decoder="greedy")
            if self.english_reader is not None:
                try:
                    read_english(self.english_reader, dummy)
                except Exception as exc:
                    self.english_reader = None
                    print(f"[OCR] English warmup failed, using EasyOCR: {exc}")
            elapsed = round((time.perf_counter() - t0) * 1000, 1)
            print(f"[WARMUP] OCR runtime warmed up in {elapsed}ms (torch_threads={self.torch_threads}).")
        except Exception as err:
            raise RuntimeError("OCR warmup failed") from err

    def _create_easyocr_reader(self, lang_tuple):
        lang_list = list(lang_tuple)
        try:
            print(f"[*] Initializing EasyOCR Engine with languages: {lang_list}")
            print(f"[*] Model storage directory: {self.models_dir}")
            reader = easyocr.Reader(
                lang_list,
                gpu=self.gpu,
                model_storage_directory=self.models_dir,
                user_network_directory=self.models_dir,
                download_enabled=False,
                verbose=False,
            )
            print("[OK] OCREngine initialized successfully.")
            return reader
        except Exception as e:
            if not self.allow_download:
                raise RuntimeError(f"Local EasyOCR model unavailable for {lang_list}: {e}") from e
            print(f"[!] Warning: Error initializing EasyOCR Reader with local models: {e}")
            print("[!] Fallback to download-enabled reader...")
            return easyocr.Reader(
                lang_list,
                gpu=self.gpu,
                model_storage_directory=self.models_dir,
                user_network_directory=self.models_dir,
                download_enabled=True,
                verbose=False,
            )

    def _get_or_load_reader_locked(self, lang_tuple):
        key = tuple(lang_tuple)
        if key in self._reader_cache:
            self._reader_cache.move_to_end(key)
            return self._reader_cache[key]

        new_reader = self._create_easyocr_reader(key)
        if key == self.default_languages and not self.gpu:
            self.cpu_backend = "torch"
            if os.getenv("OCR_CPU_BACKEND", "auto") != "torch":
                try:
                    from .cpu_inference import accelerate
                    accelerate(new_reader, min(6, self.torch_threads))
                    self.cpu_backend = "openvino"
                except Exception as exc:
                    if os.getenv("OCR_CPU_BACKEND") == "openvino":
                        raise
                    print(f"[OCR] Using PyTorch CPU fallback: {exc}")

        while len(self._reader_cache) >= self.max_readers:
            # self.reader holds the default model for readiness and fallback.
            # Evicting its cache entry would keep an uncounted model alive.
            if self.max_readers > 1 and next(iter(self._reader_cache)) == self.default_languages:
                self._reader_cache.move_to_end(self.default_languages)
            evicted_key, evicted_reader = self._reader_cache.popitem(last=False)
            self._eviction_count += 1
            print(f"[LRU] Evicted EasyOCR reader {list(evicted_key)} to cap RAM (max_readers={self.max_readers}).")
            del evicted_reader
            gc.collect()

        self._reader_cache[key] = new_reader
        self._reader_cache.move_to_end(key)
        if key == self.default_languages:
            self.reader = new_reader
        return new_reader

    def get_reader_for_language(self, language="en"):
        """
        Returns (reader, language_info) using the bounded LRU cache.
        Falls back cleanly to the default reader if a requested script cannot be loaded.
        """
        lang_info = resolve_ocr_languages(language)
        target_key = lang_info["ocr_languages"]

        with self._cache_lock:
            try:
                reader = self._get_or_load_reader_locked(target_key)
                return reader, {
                    "requested": lang_info["requested"],
                    "ocr_languages": list(target_key),
                    "native_script_supported": lang_info["native_script_supported"],
                    "fallback_used": not lang_info["native_script_supported"],
                    "fallback_reason": lang_info["fallback_reason"],
                }
            except Exception as load_err:
                print(f"[!] Language '{lang_info['requested']}' reader load failed ({load_err}); using default {list(self.default_languages)}.")
                fallback_reader = self._get_or_load_reader_locked(self.default_languages)
                return fallback_reader, {
                    "requested": lang_info["requested"],
                    "ocr_languages": list(self.default_languages),
                    "native_script_supported": False,
                    "fallback_used": True,
                    "fallback_reason": f"Script model for '{lang_info['requested']}' unavailable locally/offline; fell back to default reader.",
                }

    def get_cache_stats(self):
        with self._cache_lock:
            return {
                "max_readers": self.max_readers,
                "active_reader_count": len(self._reader_cache),
                "loaded_language_pairs": [list(k) for k in self._reader_cache.keys()],
                "eviction_count": self._eviction_count,
                "torch_threads": self.torch_threads,
                "default_backend": self.cpu_backend,
                "english_reader": "rapidocr" if self.english_reader is not None else "easyocr",
                "ready": self.is_ready,
            }

    def process_image(self, image_payload, mode="glance", category_hint=None, language="en"):
        """Retry the whole frame once if a candidate sign was actually background."""
        start_time = time.perf_counter()
        image = decode_image_payload(image_payload)
        result = self._read_image(image, mode, category_hint, language, start_time, allow_crop=True)
        if not result["text"] and "source_region" in result["quality"]:
            return self._read_image(image, mode, category_hint, language, start_time, allow_crop=False)
        return result

    def _recognize(self, reader, processed_bgr, quality, mode, language):
        if language == "en" and self.english_reader is not None:
            try:
                results = read_english(self.english_reader, processed_bgr)
                quality["reader"] = "rapidocr"
                return results
            except Exception as exc:
                print(f"[OCR] English inference failed, retrying with EasyOCR ({type(exc).__name__})")

        quality["reader"] = "easyocr"
        enlarged_rows = ("source_region" in quality and not quality["contrast_stretched"]
                         and has_separate_rows(processed_bgr))
        region, left, top = trim_flat_margins(
            processed_bgr, deskewed=bool(quality["skew_angle_deg"]), enlarged_rows=enlarged_rows,
        )
        is_glance = mode != "deep" or "source_region" in quality
        width_ths = 1.0
        if quality["contrast_stretched"]:
            width_ths = 0.2
        elif "source_region" in quality:
            width_ths = 0.6 if enlarged_rows else 0.2
        with torch.inference_mode():
            raw_results = reader.readtext(
                region[:, :, ::-1], paragraph=False, detail=1, batch_size=8,
                canvas_size=960 if is_glance else 1440, width_ths=width_ths,
                mag_ratio=1.0, decoder="greedy" if is_glance else "beamsearch",
            )
        if left or top:
            return [(np.asarray(box) + [left, top], text, score)
                    for box, text, score in raw_results]
        return raw_results

    def _read_image(self, image, mode, category_hint, language, start_time, *, allow_crop):
        lang_preview = resolve_ocr_languages(language)

        # 1. Preprocess + fast empty-frame gate
        processed_bgr, quality, _, has_text = preprocess_frame(image, mode=mode, allow_crop=allow_crop)

        if not has_text:
            return {
                "success": True,
                "text": "",
                "lines": [],
                "category": category_hint or "none",
                "skipped_empty_frame": True,
                "quality": quality,
                "spoken_summary": "",
                "language_info": {
                    "requested": lang_preview["requested"],
                    "ocr_languages": list(lang_preview["ocr_languages"]),
                    "native_script_supported": lang_preview["native_script_supported"],
                    "fallback_used": not lang_preview["native_script_supported"],
                    "fallback_reason": lang_preview["fallback_reason"],
                },
                "inference_time_ms": round((time.perf_counter() - start_time) * 1000, 1),
            }

        # Sparse text can have low global variance even when perfectly readable.
        # Offer focus guidance only if recognition actually fails.
        reader, language_info = self.get_reader_for_language(language)
        h, w = processed_bgr.shape[:2]

        raw_results = self._recognize(reader, processed_bgr, quality, mode, lang_preview["requested"])

        # 3. Spatial Sorting into natural reading order
        sorted_lines, full_text = sort_reading_order(raw_results, img_width=w, img_height=h)

        # Sort in deskewed coordinates, then map highlights back to the camera.
        angle = quality["skew_angle_deg"]
        if angle and sorted_lines:
            inverse = cv2.getRotationMatrix2D((w / 2, h / 2), -angle, 1.0)
            for line in sorted_lines:
                x1, y1, x2, y2 = line["normalized_bbox"]
                corners = np.array([[x1, y1], [x1, y2], [x2, y1], [x2, y2]]) * [w, h]
                original = cv2.transform(corners[None], inverse)[0] / [w, h]
                bounds = np.concatenate((original.min(axis=0), original.max(axis=0)))
                line["normalized_bbox"] = np.clip(bounds, 0, 1).round(4).tolist()

        if "source_region" in quality:
            left, top, right, bottom = quality["source_region"]
            for line in sorted_lines:
                x1, y1, x2, y2 = line["normalized_bbox"]
                line["normalized_bbox"] = [
                    left + x1 * (right - left), top + y1 * (bottom - top),
                    left + x2 * (right - left), top + y2 * (bottom - top),
                ]

        inference_time_ms = round((time.perf_counter() - start_time) * 1000, 1)

        if not full_text:
            return {
                "success": True,
                "text": "",
                "lines": [],
                "category": category_hint or "none",
                "quality": quality,
                "spoken_summary": (quality["user_guidance"] if quality["is_blurry"]
                                   else "No text detected in front of camera."),
                "language_info": language_info,
                "inference_time_ms": inference_time_ms,
            }

        # 4. Semantic Classification, Numeral Normalization & Entity Extraction
        cat_info = classify_text_category(full_text, sorted_lines, category_hint=category_hint)
        clean_full_text = cat_info.get("normalized_text", full_text)
        for line_item in sorted_lines:
            line_item["text"] = normalize_mixed_numerals(line_item["text"])
            if "line_text" in line_item:
                line_item["line_text"] = normalize_mixed_numerals(line_item["line_text"])

        return {
            "success": True,
            "text": clean_full_text,
            "lines": sorted_lines,
            "line_count": len(sorted_lines),
            "category": cat_info["category"],
            "category_confidence": cat_info["category_confidence"],
            "entities": cat_info["entities"],
            "spoken_summary": cat_info["spoken_summary"],
            "quality": quality,
            "language_info": language_info,
            "inference_time_ms": inference_time_ms,
        }
