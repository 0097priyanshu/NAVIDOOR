"""
NAVIDOOR YOLOv11 / YOLOv8 AI Vision Detection Engine
Loads pre-trained YOLO weights, fine-tuned staircase models, fine-tuned pothole models,
fine-tuned crosswalk models, and fine-tuned elevator models, processes camera frames,
estimates distances, and delivers structured bounding boxes and voice accessibility alerts.
"""

import os
import time
from typing import List, Dict, Any, Union
import numpy as np

from .distance_estimator import DistanceEstimator
from .scene_analyzer import SceneAnalyzer
from .guidance_generator import GuidanceGenerator
from .fog_detector import FogDetector

class YOLODetector:
    def __init__(
        self,
        model_name: str = "yolo11n.pt",
        staircase_model_name: str = "yolo11n_staircase.pt",
        pothole_model_name: str = "yolo11n_pothole.pt",
        crosswalk_model_name: str = "yolo11n_crosswalk.pt",
        elevator_model_name: str = "yolo11n_elevator.pt",
        custom_model_name: str = "yolo11n_custom.pt",
        confidence_threshold: float = 0.42,
        models_dir: str = None
    ):
        self.confidence_threshold = confidence_threshold
        self.distance_estimator = DistanceEstimator()
        self.scene_analyzer = SceneAnalyzer()
        self.guidance_generator = GuidanceGenerator()

        if models_dir is None:
            models_dir = os.path.join(os.path.dirname(os.path.dirname(__file__)), "models")
        self.models_dir = models_dir
        os.makedirs(self.models_dir, exist_ok=True)

        self.model_path = os.path.join(self.models_dir, model_name)
        self.custom_model_path = os.path.join(self.models_dir, custom_model_name)
        self.staircase_model_path = os.path.join(self.models_dir, staircase_model_name)
        self.pothole_model_path = os.path.join(self.models_dir, pothole_model_name)
        self.crosswalk_model_path = os.path.join(self.models_dir, crosswalk_model_name)
        self.elevator_model_path = os.path.join(self.models_dir, elevator_model_name)
        
        self.model = None
        self.custom_model = None
        self.staircase_model = None
        self.pothole_model = None
        self.crosswalk_model = None
        self.elevator_model = None
        self.is_ultralytics_loaded = False
        self._gamma_luts: Dict[float, np.ndarray] = {}
        self._clahe = None
        self.fog_detector = FogDetector(models_dir=self.models_dir)
        self._initialize_models(model_name, staircase_model_name, pothole_model_name, crosswalk_model_name, elevator_model_name)

    def _initialize_models(self, model_name: str, staircase_model_name: str, pothole_model_name: str, crosswalk_model_name: str, elevator_model_name: str):
        """Loads primary general model and specialized fine-tuned models."""
        try:
            from ultralytics import YOLO
            target = self.model_path if os.path.exists(self.model_path) else model_name
            self.model = YOLO(target)
            self.is_ultralytics_loaded = True
            print(f"[YOLO DIAG] Primary model loaded successfully: {model_name}")
            print(f"[YOLO DIAG] Total primary classes: {len(self.model.names)}")

            # Prefer unified 16-class custom model when available (replaces 4 separate models)
            if os.path.exists(self.custom_model_path):
                self.custom_model = YOLO(self.custom_model_path)
                print(f"[YOLO DIAG] Unified custom model loaded: {os.path.basename(self.custom_model_path)} (classes: {self.custom_model.names})")
            else:
                # Fallback to legacy individual specialized models
                if os.path.exists(self.staircase_model_path):
                    self.staircase_model = YOLO(self.staircase_model_path)
                    print(f"[YOLO DIAG] Fine-tuned Staircase model loaded: {staircase_model_name} (classes: {self.staircase_model.names})")

                if os.path.exists(self.pothole_model_path):
                    self.pothole_model = YOLO(self.pothole_model_path)
                    print(f"[YOLO DIAG] Fine-tuned Pothole model loaded: {pothole_model_name} (classes: {self.pothole_model.names})")

                if os.path.exists(self.crosswalk_model_path):
                    self.crosswalk_model = YOLO(self.crosswalk_model_path)
                    print(f"[YOLO DIAG] Fine-tuned Crosswalk model loaded: {crosswalk_model_name} (classes: {self.crosswalk_model.names})")

                if os.path.exists(self.elevator_model_path):
                    self.elevator_model = YOLO(self.elevator_model_path)
                    print(f"[YOLO DIAG] Fine-tuned Elevator model loaded: {elevator_model_name} (classes: {self.elevator_model.names})")

            self._warmup_models()

        except Exception as e:
            print(f"[YOLO DIAG] Note: Ultralytics runtime error ({e}).")
            self.is_ultralytics_loaded = False

    def _warmup_models(self):
        """Runs a dummy inference pass at startup so first phone frame doesn't hit cold-start latency."""
        if not self.is_ultralytics_loaded or self.model is None:
            return
        t0 = time.time()
        dummy = np.zeros((240, 320, 3), dtype=np.uint8)
        try:
            self.model(dummy, imgsz=480, conf=self.confidence_threshold, verbose=False)
            if self.custom_model is not None:
                self.custom_model(dummy, imgsz=416, conf=0.45, verbose=False)
            else:
                for m in (self.staircase_model, self.pothole_model, self.crosswalk_model, self.elevator_model):
                    if m is not None:
                        m(dummy, imgsz=320, conf=0.45, verbose=False)
            print(f"[YOLO DIAG] Model warmup completed in {round((time.time() - t0) * 1000, 1)} ms")
        except Exception as e:
            print(f"[YOLO DIAG] Warmup warning: {e}")

    def _resolve_door_elevator_conflicts(self, detections: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """When both 'door' and 'elevator' overlap on the same frame, prefer 'door' unless elevator is strongly confident."""
        doors = [d for d in detections if d.get("class") == "door"]
        elevators = [d for d in detections if d.get("class") == "elevator"]
        if not doors or not elevators:
            return detections

        to_drop = set()
        for idx, det in enumerate(detections):
            if det.get("class") != "elevator":
                continue
            eb = det["bbox"]
            for door in doors:
                db = door["bbox"]
                ix1, iy1 = max(eb[0], db[0]), max(eb[1], db[1])
                ix2, iy2 = min(eb[2], db[2]), min(eb[3], db[3])
                inter = max(0, ix2 - ix1) * max(0, iy2 - iy1)
                if inter <= 0:
                    continue
                area_e = max(1, (eb[2] - eb[0]) * (eb[3] - eb[1]))
                area_d = max(1, (db[2] - db[0]) * (db[3] - db[1]))
                iou = inter / float(area_e + area_d - inter)
                if iou >= 0.35 and det["confidence"] < door["confidence"] + 0.15:
                    to_drop.add(idx)
                    break

        return [d for i, d in enumerate(detections) if i not in to_drop]

    def _extract_boxes(self, results, detections: List[Dict[str, Any]], width: int, height: int, source_tag: str = "primary"):
        for r in results:
            boxes = r.boxes
            if boxes is None or len(boxes) == 0:
                continue

            for box in boxes:
                cls_id = int(box.cls[0].item())
                cls_name = r.names.get(cls_id, f"obj_{cls_id}").lower()
                conf = float(box.conf[0].item())
                coords = box.xyxy[0].tolist()
                x1, y1, x2, y2 = [int(v) for v in coords]

                box_w_ratio = (x2 - x1) / max(1, width)
                box_h_ratio = (y2 - y1) / max(1, height)
                area_ratio = box_w_ratio * box_h_ratio
                if box_w_ratio < 0.03 or box_h_ratio < 0.03 or area_ratio > 0.92:
                    continue

                # Ignore small out-of-focus fragments clipped at the outer edges of the frame
                cx_ratio = ((x1 + x2) * 0.5) / max(1, width)
                cy_ratio = ((y1 + y2) * 0.5) / max(1, height)
                touches_edge = (
                    x1 <= width * 0.015 or y1 <= height * 0.015 or
                    x2 >= width * 0.985 or y2 >= height * 0.985
                )
                in_outer_border = cx_ratio < 0.18 or cx_ratio > 0.82 or cy_ratio < 0.15 or cy_ratio > 0.85
                if touches_edge and in_outer_border and area_ratio < 0.12 and conf < 0.75:
                    continue

                # Custom 'wall' class had high false-positive rate in validation; require strict confidence
                if source_tag == "custom" and cls_name == "wall" and conf < 0.72:
                    continue

                # Balance elevator threshold: high enough to avoid room doors, low enough to catch real elevators
                if source_tag == "custom" and cls_name == "elevator" and conf < 0.75:
                    continue

                norm_bbox = [
                    round(x1 / width, 3),
                    round(y1 / height, 3),
                    round(x2 / width, 3),
                    round(y2 / height, 3)
                ]

                dist_info = self.distance_estimator.estimate_distance(
                    cls_name, (x1, y1, x2, y2), width, height
                )
                zone = self.scene_analyzer.get_zone((x1, y1, x2, y2), width)

                detections.append({
                    "class": cls_name,
                    "class_id": cls_id,
                    "confidence": round(conf, 2),
                    "bbox": [x1, y1, x2, y2],
                    "normalized_bbox": norm_bbox,
                    "distance_meters": dist_info["distance_meters"],
                    "risk_level": dist_info["risk_level"],
                    "zone": zone,
                    "source": source_tag
                })

    def _enhance_low_light(self, image_input: Union[np.ndarray, Any]) -> Union[np.ndarray, Any]:
        """
        Apply adaptive Gamma Correction + OpenCV CLAHE (on LAB L-channel) only when
        lighting is dim (mean brightness 10..85). Normal daylight and pitch-black frames
        bypass enhancement with ~0ms overhead.
        """
        try:
            import cv2
            from PIL import Image

            is_pil = isinstance(image_input, Image.Image)
            rgb = np.asarray(image_input.convert("RGB")) if is_pil else np.asarray(image_input)
            if rgb.ndim != 3 or rgb.size == 0:
                return image_input

            # Subsample for <0.2ms brightness check
            mean_brightness = float(rgb[::4, ::4].mean())
            if mean_brightness >= 85.0 or mean_brightness < 10.0:
                return image_input

            if mean_brightness < 35.0:
                gamma = 0.45
            elif mean_brightness < 60.0:
                gamma = 0.55
            else:
                gamma = 0.70

            if gamma not in self._gamma_luts:
                table = np.array([((i / 255.0) ** gamma) * 255.0 for i in range(256)], dtype=np.uint8)
                self._gamma_luts[gamma] = table

            gamma_rgb = cv2.LUT(rgb, self._gamma_luts[gamma])

            if self._clahe is None:
                self._clahe = cv2.createCLAHE(clipLimit=2.5, tileGridSize=(8, 8))

            lab = cv2.cvtColor(gamma_rgb, cv2.COLOR_RGB2LAB)
            l_ch, a_ch, b_ch = cv2.split(lab)
            l_ch = self._clahe.apply(l_ch)
            enhanced_rgb = cv2.cvtColor(cv2.merge((l_ch, a_ch, b_ch)), cv2.COLOR_LAB2RGB)

            print(f"[LOW-LIGHT] Enhanced frame (brightness={mean_brightness:.1f}, gamma={gamma})")
            return Image.fromarray(enhanced_rgb) if is_pil else enhanced_rgb
        except Exception as e:
            print(f"[LOW-LIGHT] Enhancement skipped: {e}")
            return image_input

    def detect_frame(
        self,
        image_input: Union[np.ndarray, Any],
        language: str = "en"
    ) -> Dict[str, Any]:
        start_time = time.time()
        image_input = self._enhance_low_light(image_input)
        if hasattr(image_input, "shape"):
            height, width = image_input.shape[:2]
        elif hasattr(image_input, "size") and isinstance(image_input.size, tuple):
            width, height = image_input.size
        else:
            width, height = (640, 640)

        detections: List[Dict[str, Any]] = []

        if self.is_ultralytics_loaded and self.model is not None:
            try:
                print(f"[YOLO DIAG] Running primary inference despite lighting; frame={width}x{height} threshold={self.confidence_threshold:.2f}")
                # 1. Primary COCO detector (persons, vehicles, furniture, etc.)
                primary_results = self.model(
                    image_input,
                    imgsz=480,
                    conf=self.confidence_threshold,
                    iou=0.45,
                    verbose=False
                )
                self._extract_boxes(primary_results, detections, width, height, source_tag="primary")
                del primary_results

                # 2. Unified 16-class custom detector (preferred) OR legacy individual models
                if self.custom_model is not None:
                    custom_results = self.custom_model(
                        image_input,
                        imgsz=416,
                        conf=0.45,
                        iou=0.45,
                        verbose=False
                    )
                    self._extract_boxes(custom_results, detections, width, height, source_tag="custom")
                    del custom_results
                    detections = self._resolve_door_elevator_conflicts(detections)
                else:
                    # Legacy individual specialized models
                    if self.staircase_model is not None:
                        stair_results = self.staircase_model(
                            image_input,
                            imgsz=320,
                            conf=0.45,
                            iou=0.45,
                            verbose=False
                        )
                        stair_dets = []
                        self._extract_boxes(stair_results, stair_dets, width, height, source_tag="staircase")
                        del stair_results
                        if stair_dets:
                            detections = [d for d in detections if d["class"] != "stairs"]
                            detections.extend(stair_dets)

                    if self.pothole_model is not None:
                        pothole_results = self.pothole_model(
                            image_input,
                            imgsz=320,
                            conf=0.45,
                            iou=0.45,
                            verbose=False
                        )
                        pothole_dets = []
                        self._extract_boxes(pothole_results, pothole_dets, width, height, source_tag="pothole")
                        del pothole_results
                        if pothole_dets:
                            detections.extend(pothole_dets)

                    if self.crosswalk_model is not None:
                        crosswalk_results = self.crosswalk_model(
                            image_input,
                            imgsz=320,
                            conf=0.45,
                            iou=0.45,
                            verbose=False
                        )
                        crosswalk_dets = []
                        self._extract_boxes(crosswalk_results, crosswalk_dets, width, height, source_tag="crosswalk")
                        del crosswalk_results
                        if crosswalk_dets:
                            detections.extend(crosswalk_dets)

                    if self.elevator_model is not None:
                        elevator_results = self.elevator_model(
                            image_input,
                            imgsz=320,
                            conf=0.68,
                            iou=0.45,
                            verbose=False
                        )
                        elevator_dets = []
                        self._extract_boxes(elevator_results, elevator_dets, width, height, source_tag="elevator")
                        del elevator_results
                        if elevator_dets:
                            detections.extend(elevator_dets)

            except Exception as e:
                print(f"[YOLO Inference Error]: {e}")

        # Refine distance estimates with Depth Anything V2 ONLY when objects are detected
        if detections:
            self.distance_estimator.refine_detections_with_depth(
                image_input, detections, width, height
            )

        # Analyze scene corridors
        safe_path = self.scene_analyzer.analyze_clearance(
            detections, width, height, image_input=image_input
        )

        # Optional MobileNetV3-Small fog classification (every 5th frame)
        fog_info = self.fog_detector.detect_fog(image_input)
        if fog_info.get("fog_detected"):
            metrics = safe_path.setdefault("scene_metrics", {})
            metrics["fog_detected"] = True
            metrics["fog_confidence"] = fog_info.get("confidence", 0.0)
            metrics["visibility_issue"] = "FOG"
            if not detections:
                safe_path["path_state"] = "VISIBILITY_REDUCED"
                safe_path["recommended_direction"] = "CAUTION"
                safe_path["guidance_hint"] = "Fog detected ahead. Visibility is reduced."

        # Generate spoken guidance
        voice_guidance = self.guidance_generator.generate_spoken_guidance(
            detections, safe_path, language=language
        )

        latency_ms = round((time.time() - start_time) * 1000, 1)

        if len(detections) > 0 or safe_path.get("path_state") != "UNKNOWN":
            det_summary = [(d["class"], d["confidence"], f"{d['distance_meters']}m") for d in detections]
            metrics = safe_path.get("scene_metrics", {})
            print(f"[YOLO DIAG] Dets: {det_summary} | State: {safe_path.get('path_state')} | brightness={metrics.get('mean_brightness', 'n/a')} darkThreshold={self.scene_analyzer.min_brightness} | Guidance: '{voice_guidance}'")

        return {
            "success": True,
            "detections": detections,
            "safe_path": safe_path,
            "voice_guidance": voice_guidance,
            "latency_ms": latency_ms,
            "frame_dimensions": {"width": width, "height": height},
            "engine": "ultralytics" if self.is_ultralytics_loaded else "live-yolo"
        }
