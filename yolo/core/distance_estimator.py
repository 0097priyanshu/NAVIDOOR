"""
NAVIDOOR Distance Estimator & Collision Risk Classifier
Calculates real-time distance in meters using Depth Anything V2 (when objects are detected)
with calibrated pinhole bounding-box fallback.
"""

import os
import threading
import time
from typing import Dict, Any, List, Tuple
import numpy as np
from .indian_labels import OBJECT_REAL_HEIGHTS_METERS

DEFAULT_DEPTH_MODEL_ID = os.environ.get(
    "DEPTH_ANYTHING_MODEL",
    "depth-anything/Depth-Anything-V2-Metric-Indoor-Small-hf"
)


def classify_risk_level(distance_meters: float) -> str:
    """Classify collision risk for blind / visually impaired navigation."""
    if distance_meters <= 1.2:
        return "CRITICAL"
    if distance_meters <= 2.5:
        return "WARNING"
    if distance_meters <= 5.0:
        return "INFO"
    return "FAR"


class DistanceEstimator:
    def __init__(self, focal_length_px: float = 650.0):
        """
        :param focal_length_px: Estimated focal length in pixels for standard smartphone camera
                               at 640x480 resolution (approx. 500-750px).
        """
        self.focal_length_px = focal_length_px
        self.depth_processor = None
        self.depth_model = None
        self.depth_ready = False
        self._depth_init_attempted = False
        self._torch = None
        self._last_depth_time = 0.0
        self._depth_min_interval_s = 2.0
        self._cached_depth_map = None
        self._cached_depth_time = 0.0
        self._depth_running = False
        self._depth_lock = threading.Lock()

    def _ensure_depth_model(self) -> bool:
        """Lazy-load Depth Anything V2 on first detected frame; falls back cleanly if unavailable."""
        if self._depth_init_attempted:
            return self.depth_ready
        self._depth_init_attempted = True

        if os.environ.get("DISABLE_DEPTH_ANYTHING", "").lower() in ("1", "true", "yes"):
            print("[DepthAnything] Disabled via DISABLE_DEPTH_ANYTHING; using pinhole fallback.")
            return False

        try:
            import torch
            from transformers import AutoImageProcessor, AutoModelForDepthEstimation

            print(f"[DepthAnything] Loading {DEFAULT_DEPTH_MODEL_ID}...")
            self._torch = torch
            try:
                self.depth_processor = AutoImageProcessor.from_pretrained(DEFAULT_DEPTH_MODEL_ID, local_files_only=True)
                self.depth_model = AutoModelForDepthEstimation.from_pretrained(DEFAULT_DEPTH_MODEL_ID, local_files_only=True)
            except Exception:
                self.depth_processor = AutoImageProcessor.from_pretrained(DEFAULT_DEPTH_MODEL_ID)
                self.depth_model = AutoModelForDepthEstimation.from_pretrained(DEFAULT_DEPTH_MODEL_ID)
            self.depth_model.eval()
            self.depth_ready = True
            print("[DepthAnything] Model ready (CPU).")
        except Exception as e:
            print(f"[DepthAnything] Unavailable ({e}); using pinhole DistanceEstimator fallback.")
            self.depth_ready = False

        return self.depth_ready

    def _run_depth_background(self, infer_img: Any) -> None:
        try:
            if not self._ensure_depth_model():
                return
            inputs = self.depth_processor(images=infer_img, return_tensors="pt")
            with self._torch.inference_mode():
                outputs = self.depth_model(**inputs)
                depth_map = outputs.predicted_depth.squeeze().cpu().numpy()

            if depth_map.ndim == 2 and depth_map.size > 0:
                with self._depth_lock:
                    self._cached_depth_map = depth_map
                    self._cached_depth_time = time.time()
        except Exception as e:
            print(f"[DepthAnything] Background inference warning: {e}")
        finally:
            self._depth_running = False

    def refine_detections_with_depth(
        self,
        image_input: Any,
        detections: List[Dict[str, Any]],
        frame_width: int,
        frame_height: int
    ) -> None:
        """
        Non-blocking Depth Anything V2 refinement:
        - Immediately applies the latest cached depth map (if fresh) in <0.5ms.
        - Triggers a background thread every 2s to refresh depth without blocking /detect.
        """
        if not detections:
            return
        if os.environ.get("DISABLE_DEPTH_ANYTHING", "").lower() in ("1", "true", "yes"):
            return

        now = time.time()
        if not self._depth_running and (now - self._last_depth_time >= self._depth_min_interval_s):
            try:
                from PIL import Image

                if isinstance(image_input, Image.Image):
                    infer_img = image_input.convert("RGB")
                elif isinstance(image_input, np.ndarray):
                    infer_img = Image.fromarray(image_input).convert("RGB")
                else:
                    infer_img = None

                if infer_img is not None:
                    infer_img.thumbnail((224, 224), Image.Resampling.BILINEAR)
                    self._last_depth_time = now
                    self._depth_running = True
                    threading.Thread(
                        target=self._run_depth_background,
                        args=(infer_img,),
                        daemon=True
                    ).start()
            except Exception as e:
                self._depth_running = False
                print(f"[DepthAnything] Schedule warning: {e}")

        with self._depth_lock:
            depth_map = self._cached_depth_map
            cache_age = now - self._cached_depth_time

        if depth_map is None or cache_age > 3.5:
            return

        try:
            dh, dw = depth_map.shape
            scale_x = dw / float(max(1, frame_width))
            scale_y = dh / float(max(1, frame_height))

            for det in detections:
                bbox = det.get("bbox")
                if not bbox or len(bbox) != 4:
                    continue
                x1, y1, x2, y2 = bbox
                bw = max(1.0, x2 - x1)
                bh = max(1.0, y2 - y1)

                # Sample the inner 60% of the bounding box to avoid background edge bleed
                ix1 = max(0, min(dw - 1, int((x1 + bw * 0.2) * scale_x)))
                iy1 = max(0, min(dh - 1, int((y1 + bh * 0.2) * scale_y)))
                ix2 = max(ix1 + 1, min(dw, int((x2 - bw * 0.2) * scale_x)))
                iy2 = max(iy1 + 1, min(dh, int((y2 - bh * 0.2) * scale_y)))

                patch = depth_map[iy1:iy2, ix1:ix2]
                if patch.size == 0:
                    continue

                median_depth = float(np.median(patch))
                if not np.isfinite(median_depth) or median_depth <= 0:
                    continue

                distance_meters = round(max(0.3, min(50.0, median_depth)), 1)
                det["distance_meters"] = distance_meters
                det["risk_level"] = classify_risk_level(distance_meters)
                det["distance_source"] = "depth_anything_v2"
        except Exception as e:
            print(f"[DepthAnything] Cache apply warning: {e}")

    def estimate_distance(
        self,
        class_name: str,
        bbox: Tuple[float, float, float, float],
        frame_width: int,
        frame_height: int
    ) -> Dict[str, Any]:
        """
        Estimate distance to the detected object.
        bbox: (x1, y1, x2, y2) in pixels
        """
        x1, y1, x2, y2 = bbox
        box_height = max(1.0, y2 - y1)

        real_height = OBJECT_REAL_HEIGHTS_METERS.get(class_name, 1.0)

        # Scale focal length dynamically if frame size differs from 640 standard
        effective_focal = self.focal_length_px * (frame_height / 480.0)

        # Pinhole distance formula: D = (real_height * focal_length) / box_height
        raw_distance = (real_height * effective_focal) / box_height

        # Ground plane perspective adjustment (only for floor hazards / walking obstacles near feet)
        GROUND_HAZARDS = {'pothole', 'crosswalk', 'manhole', 'water_puddle', 'stairs', 'upstair', 'downstair', 'person', 'dog', 'cow', 'cat', 'pole'}
        bottom_ratio = y2 / float(frame_height)
        if bottom_ratio > 0.85 and class_name.lower() in GROUND_HAZARDS:
            # Near feet of the user
            raw_distance = min(raw_distance, (1.0 - bottom_ratio) * 6.0 + 0.6)

        # Clamp distance between 0.3m and 50.0m
        distance_meters = round(max(0.3, min(50.0, raw_distance)), 1)
        risk_level = classify_risk_level(distance_meters)

        return {
            "distance_meters": distance_meters,
            "risk_level": risk_level,
            "real_height_used": real_height,
        }
