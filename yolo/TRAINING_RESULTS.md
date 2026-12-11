# NAVIDOOR — Unified YOLOv11 & Fog Classifier Training Results

> Reference metrics for research paper drafting and model evaluation.

---

## 1. Unified Custom Navigation Model (`yolo11n_custom.pt`)

### Training Environment & Hyperparameters
- **Base Architecture:** YOLOv11n (`yolo11n.pt`, fused summary: 101 layers, 2,600,696 parameters, 6.5 GFLOPs)
- **Framework:** Ultralytics `8.4.230` (Python `3.13.16`, PyTorch `2.14.1+cu130`)
- **Hardware:** NVIDIA Tesla T4 GPU (`14,913 MiB` VRAM)
- **Dataset:** `yolo_unified_light` — 837 images total (`670` train / `167` val, `506` validation instances across `16` classes)
- **Input Size:** `416 × 416`
- **Epochs:** `60` (completed in `0.153 hours` / ~9.2 minutes)
- **Batch Size:** `16`
- **Optimizer:** `AdamW` (`lr=0.0005`, `momentum=0.9`, AMP enabled)
- **Augmentations:** Ultralytics default (`mosaic=1.0` closing at epoch 50, `fliplr=0.5`, `hsv`, `scale=0.5`, `erasing=0.4`, Albumentations blur/CLAHE)
- **Exported Weights Size:** `5.5 MB` (`best.pt` → `yolo/models/yolo11n_custom.pt`)

---

### Overall Validation Metrics (`best.pt`)
- **Precision (`P`):** `0.659`
- **Recall (`R`):** `0.648`
- **mAP@50:** `0.675`
- **mAP@50-95:** `0.423`
- **T4 GPU Inference Speed:** `0.4 ms` preprocess, `11.1 ms` inference, `3.5 ms` postprocess per image

---

### Per-Class Validation Breakdown

| Class | Val Images | Instances | Precision (`P`) | Recall (`R`) | mAP@50 | mAP@50-95 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **All Classes** | **167** | **506** | **0.659** | **0.648** | **0.675** | **0.423** |
| `upstair` | 8 | 8 | 0.666 | 0.500 | 0.565 | 0.201 |
| `downstair` | 11 | 11 | 0.787 | 0.674 | 0.684 | 0.299 |
| `pothole` | 8 | 13 | 0.469 | 0.342 | 0.376 | 0.231 |
| `crosswalk` | 12 | 12 | 0.781 | 0.833 | 0.949 | 0.612 |
| `elevator` | 13 | 15 | 0.724 | 0.867 | 0.851 | 0.739 |
| `door` | 15 | 18 | 0.396 | 0.556 | 0.538 | 0.301 |
| `ramp` | 13 | 13 | 0.678 | 0.538 | 0.621 | 0.459 |
| `escalator` | 6 | 6 | 0.480 | 1.000 | 0.916 | 0.536 |
| `window` | 13 | 13 | 0.951 | 1.000 | 1.000 | 0.882 |
| `pole` | 13 | 20 | 0.359 | 0.449 | 0.391 | 0.263 |
| `footpath` | 14 | 14 | 0.585 | 0.704 | 0.668 | 0.360 |
| `construction_area` | 10 | 14 | 0.775 | 0.492 | 0.709 | 0.330 |
| `water_puddle` | 15 | 24 | 0.871 | 0.563 | 0.621 | 0.322 |
| `manhole` | 11 | 13 | 0.762 | 0.495 | 0.583 | 0.441 |
| `road_divider` | 10 | 15 | 0.772 | 0.906 | 0.929 | 0.625 |
| `wall` | 14 | 297 | 0.483 | 0.448 | 0.402 | 0.162 |

---

### Selected Epoch Progression Highlights

| Epoch | Box Loss | Cls Loss | DFL Loss | Precision | Recall | mAP@50 | mAP@50-95 |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| 1 | 1.890 | 4.513 | 1.714 | 0.390 | 0.131 | 0.131 | 0.084 |
| 10 | 1.600 | 1.685 | 1.422 | 0.603 | 0.407 | 0.466 | 0.278 |
| 25 | 1.349 | 1.255 | 1.295 | 0.586 | 0.587 | 0.601 | 0.381 |
| 44 | 1.176 | 0.992 | 1.187 | 0.659 | 0.636 | 0.671 | 0.401 |
| 47 | 1.140 | 0.906 | 1.164 | 0.656 | 0.645 | 0.674 | 0.423 |
| 50 | 1.102 | 0.893 | 1.154 | 0.722 | 0.649 | 0.676 | 0.410 |
| 60 | 1.091 | 0.763 | 1.132 | 0.683 | 0.662 | 0.658 | 0.393 |

---

## 2. Dataset Design & Class Taxonomy (From `TODO_CUSTOM_DATASET.md`)

To keep the edge/laptop pipeline lightweight while maximizing accessibility coverage, detection responsibilities are split across two models plus software-level modules:

1. **Primary Pretrained Detector (`yolo11n.pt`, 80 COCO Classes):**
   * Retains general dynamic/indoor obstacles without retraining (`person`, `car`, `bus`, `truck`, `bicycle`, `motorcycle`, `traffic light`, `stop sign`, `chair`, `couch`, `bench`, `dining table`, `backpack`, `suitcase`, `dog`, `cow`, `cat`, etc.).
2. **Unified Custom Accessibility Detector (`yolo11n_custom.pt`, 16 Classes):**
   * Consolidates 4 previously separate specialized models (`upstair`, `downstair`, `pothole`, `crosswalk`, `elevator`) and adds 11 new navigation/hazard classes (`door`, `ramp`, `escalator`, `window`, `pole`, `footpath`, `construction_area`, `water_puddle`, `manhole`, `road_divider`, `wall`) into a single 5.5 MB checkpoint (`837` images total: `670` train / `167` val).
   * General `street_sign` text reading is delegated to the dedicated OCR Reading Assistant (Module 5) rather than YOLO bounding boxes.
3. **Code-Level Perception & Navigation Modules (Non-YOLO):**
   * **Metric Distance Estimation:** Depth Anything V2 Metric Indoor Small (`yolo/core/distance_estimator.py`) triggered only on non-empty detections, with calibrated pinhole fallback.
   * **Low-Light Enhancement:** Adaptive Gamma Correction + OpenCV LAB CLAHE (`yolo/core/detector.py`) triggered only when `mean_brightness` is in `[10, 85)`.
   * **Corridor & Wall/Door Analysis:** Left/Center/Right spatial clearance and flat-surface contrast check (`yolo/core/scene_analyzer.py`).
   * **Multilingual Voice Navigation:** Prioritized TTS cues with temporal tracking & deduplication (`frontend/src/services/continuousVisionManager.ts`).

---

## 3. Fog Visibility Classifier (`mobilenet_v3_small_fog.pth`)

- **Base Architecture:** `MobileNetV3-Small` (ImageNet pretrained, binary classification head: `clear` vs. `hazy/foggy`)
- **Dataset:** Lightweight RESIDE-SOTS subset (`50` hazy + `50` clear images across indoor and outdoor scenes; `80` train / `20` val)
- **Hardware:** Laptop CPU, `8` epochs (`AdamW`, `lr=0.001`, input `224 × 224`)
- **Training Progression:** Loss decreased from `0.8316` (Epoch 1) → `0.0591` (Epoch 8); best validation accuracy **`0.650`**
- **Deployment Optimization:** Gated by a `< 0.5 ms` dark-channel/brightness/contrast/saturation pre-check (`_looks_hazy`: `mean_brightness >= 85`, `dark_channel_p10 >= 55`, `saturation_span < 35`, `contrast_std < 45`) and executed every 5th frame (`confidence_threshold=0.85`, 2 consecutive hits required) so it consumes `0 MB` RAM and `0 ms` inference during clear scenes.

---

## 4. Runtime Optimization, Accuracy & UX Engineering Log

### A. Resource & Lifecycle Management
- **On-Demand Microservice Switching (`backend/index.js`, `yoloClientService.js`, `ocrClientService.js`, `CameraViewCanvas.tsx`):**
  - Mode-driven lifecycle via `POST /api/services/mode` (`1.5s` stop debounce): runs **only YOLO** in `assist`/`navigate`/`transport`, **only OCR** in `read`/`medicine`, and **terminates both** during non-vision screens or modals.
  - CPU thread capping (`OMP_NUM_THREADS=2`, `MKL_NUM_THREADS=2`) prevents PyTorch from saturating all laptop CPU cores and hanging the OS.
- **Model Consolidation (`yolo/core/detector.py`):**
  - Replaced 4 separate specialized `.pt` models with a single 5.5 MB `yolo11n_custom.pt` alongside `yolo11n.pt` (2 models total instead of 5).
  - Startup warmup (`_warmup_models`) eliminates the initial ~13.3s cold-start delay on the first frame.

### B. Latency & Frame Pipeline Speedups
- **Fast JPEG Decoding (`yolo/yolo_server.py`):** `pil_img.draft("RGB", (640, 640))` before `.convert("RGB")` decodes 12.5 MP (`3072×4080`) phone JPEGs directly at reduced DCT resolution in C, paired with `BILINEAR` downscaling and `quality: 0.25, exif: false, skipProcessing: true` on mobile capture (`continuousVisionManager.ts`).
- **Non-Blocking Depth Anything V2 (`yolo/core/distance_estimator.py`):**
  - Uses `local_files_only=True` cache loading to avoid Hugging Face network stalls.
  - Runs ViT-Small (`224×224` input) asynchronously in a background daemon thread every `2.0s` (`_run_depth_background`), applying the latest cached depth map in `< 0.5 ms` without blocking `POST /detect`.
- **Single-Frame High-Confidence Confirmation (`continuousVisionManager.ts`):** Detections with `confidence >= 0.45` confirm on Frame 1, with global vision speech cooldown reduced to `2000 ms`.

### C. Precision, Focus & Accessibility Refinements
- **Confidence & Overlap Tuning (`yolo/yolo_server.py`, `yolo/core/detector.py`):**
  - Primary COCO threshold raised to `0.50`; unified custom model set to `0.45` with per-class gates (`wall >= 0.75`, `elevator >= 0.75`) and `_resolve_door_elevator_conflicts()` preferring `door` on overlapping boxes (`IoU >= 0.35`).
- **Center-Focus Prioritization & Edge Filtering (`detector.py`, `continuousVisionManager.ts`):**
  - Filters out small clipped border fragments (`touches_edge && in_outer_border && area_ratio < 0.12 && conf < 0.75`).
  - `sortByFocusAndRisk()` prioritizes centered, well-framed objects over peripheral corners and limits the HUD overlay to the single primary target.
- **Natural Speech & TTS Lock Recovery (`continuousVisionManager.ts`, `guidance_generator.py`):**
  - Removed `"Caution"` prefix from normal obstacles; reserved caution/stop alerts for close-up walls/doors (`is_flat_surface` or critical `door`/`wall`), and announced unidentified forward obstructions as `"Obstacle directly ahead."`.
  - Added `SpeechQueueManager` auto-recovery and safety fallback timer so vision speech never deadlocks after voice-assistant `stopVoice()` interrupts.
