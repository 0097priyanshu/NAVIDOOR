"""
NAVIDOOR Lightweight Fog Detector (MobileNetV3-Small)
Classifies camera frames as foggy/hazy vs. clear at a bounded frame cadence
to keep CPU usage minimal.
"""

import os
from typing import Any, Dict, Union
import numpy as np


class FogDetector:
    def __init__(
        self,
        models_dir: str = None,
        model_filename: str = "mobilenet_v3_small_fog.pth",
        confidence_threshold: float = 0.85,
        check_interval_frames: int = 5,
    ):
        if models_dir is None:
            models_dir = os.path.join(os.path.dirname(os.path.dirname(__file__)), "models")
        self.model_path = os.path.join(models_dir, model_filename)
        self.confidence_threshold = confidence_threshold
        self.check_interval_frames = max(1, check_interval_frames)

        self.model = None
        self.transform = None
        self._init_attempted = False
        self._frame_counter = 0
        self._consecutive_fog_hits = 0
        self._last_result: Dict[str, Any] = {"fog_detected": False, "confidence": 0.0}

    def _ensure_model(self) -> bool:
        """Lazy-load MobileNetV3-Small only when a hazy candidate frame is seen."""
        if self._init_attempted:
            return self.model is not None
        self._init_attempted = True

        if os.environ.get("DISABLE_FOG_DETECTOR", "").lower() in ("1", "true", "yes"):
            return False
        if not os.path.exists(self.model_path):
            return False

        try:
            import torch
            import torch.nn as nn
            from torchvision import models, transforms

            model = models.mobilenet_v3_small(weights=None)
            model.classifier[3] = nn.Linear(model.classifier[3].in_features, 2)
            state = torch.load(self.model_path, map_location="cpu", weights_only=True)
            model.load_state_dict(state)
            model.eval()

            self.model = model
            self.transform = transforms.Compose([
                transforms.Resize((224, 224)),
                transforms.ToTensor(),
                transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
            ])
            print(f"[FOG DIAG] MobileNetV3-Small fog classifier loaded: {self.model_path}")
        except Exception as e:
            print(f"[FOG DIAG] Fog classifier unavailable ({e}).")
            self.model = None
        return self.model is not None

    @property
    def is_loaded(self) -> bool:
        return self.model is not None

    def _looks_hazy(self, image_input: Union[np.ndarray, Any]) -> bool:
        """Fast <0.5ms pre-check: real fog lifts dark-channel floor while washing out contrast & saturation."""
        try:
            from PIL import Image

            rgb = (
                np.asarray(image_input.convert("RGB"))
                if isinstance(image_input, Image.Image)
                else np.asarray(image_input)
            )
            if rgb.ndim != 3 or rgb.size == 0:
                return False

            small = rgb[::4, ::4].astype(np.float32)
            mean_brightness = float(small.mean())
            contrast_std = float(small.std())
            min_channel = small.min(axis=2)
            max_channel = small.max(axis=2)
            saturation_span = float((max_channel - min_channel).mean())
            # In real fog, even dark regions are lifted by white airlight (high dark-channel floor)
            dark_channel_p10 = float(np.percentile(min_channel, 10))

            return (
                mean_brightness >= 85.0
                and dark_channel_p10 >= 55.0
                and saturation_span < 35.0
                and contrast_std < 45.0
            )
        except Exception:
            return False

    def detect_fog(self, image_input: Union[np.ndarray, Any]) -> Dict[str, Any]:
        """Run MobileNetV3-Small only when the fast haze pre-gate triggers (every Nth frame)."""
        if not os.path.exists(self.model_path):
            return {"fog_detected": False, "confidence": 0.0}

        self._frame_counter += 1
        if self._frame_counter % self.check_interval_frames != 1:
            return self._last_result

        if not self._looks_hazy(image_input):
            self._consecutive_fog_hits = 0
            self._last_result = {"fog_detected": False, "confidence": 0.0}
            return self._last_result

        if not self._ensure_model():
            return {"fog_detected": False, "confidence": 0.0}

        try:
            import torch
            from PIL import Image

            pil_img = (
                image_input.convert("RGB")
                if isinstance(image_input, Image.Image)
                else Image.fromarray(image_input).convert("RGB")
            )
            tensor = self.transform(pil_img).unsqueeze(0)
            with torch.inference_mode():
                probs = torch.softmax(self.model(tensor), dim=1)[0]
                fog_prob = round(float(probs[1].item()), 3)

            if fog_prob >= self.confidence_threshold:
                self._consecutive_fog_hits += 1
            else:
                self._consecutive_fog_hits = 0

            fog_detected = self._consecutive_fog_hits >= 2
            self._last_result = {"fog_detected": fog_detected, "confidence": fog_prob}
            if fog_detected:
                print(f"[FOG DIAG] Fog detected ahead (prob={fog_prob:.2f})")
        except Exception as e:
            print(f"[FOG DIAG] Fog check warning: {e}")

        return self._last_result
