"""Local batched detection and recognition for English camera frames."""
from pathlib import Path

import numpy as np


def build_reader(threads):
    import rapidocr

    # Pin local files explicitly so a camera request never initiates a download.
    models = Path(rapidocr.__file__).parent / "models"
    det = models / "PP-OCRv6_det_small.onnx"
    rec = models / "PP-OCRv6_rec_small.onnx"
    if not det.is_file() or not rec.is_file():
        raise FileNotFoundError("Missing bundled PP-OCRv6 models")
    return rapidocr.RapidOCR(params={
        "Det.model_path": str(det),
        "Rec.model_path": str(rec),
        "Det.limit_type": "max",
        "Det.limit_side_len": 832,
        "Global.use_cls": False,
        "Global.log_level": "error",
        "EngineConfig.onnxruntime.intra_op_num_threads": min(4, threads),
        "EngineConfig.onnxruntime.inter_op_num_threads": 1,
        "EngineConfig.onnxruntime.enable_cpu_mem_arena": True,
    })


def read_english(reader, image):
    result = reader(np.ascontiguousarray(image))
    if result.boxes is None:
        return []
    lines = []
    for box, text, score in zip(result.boxes, result.txts, result.scores):
        text = text.strip()
        # Suppress guesses from texture or blurred handwriting. Do not
        # autocorrect numbers or manufacture missing characters.
        if score < 0.75 or not any(c.isalnum() for c in text):
            continue
        if len(text) <= 2 and score < 0.93:
            continue
        lines.append((box, text, float(score)))
    return _remove_margin_noise(lines)


def _remove_margin_noise(lines):
    """Discard isolated letter-like corners around blocks of prose."""
    rows = [np.asarray(box) for box, text, _ in lines if len(text.split()) >= 3]
    if len(rows) < 4:
        return lines
    top = min(box[:, 1].min() for box in rows)
    bottom = max(box[:, 1].max() for box in rows)
    left = min(box[:, 0].min() for box in rows)
    right = max(box[:, 0].max() for box in rows)
    height = np.median([np.ptp(box[:, 1]) for box in rows])

    def is_noise(box, text, _):
        # Keep numbers, standalone signs, list labels and inline initials.
        if len(text) != 1 or not text.isalpha():
            return False
        x, y = np.mean(box, axis=0)
        return ((y < top - height or y > bottom + height)
                and (x < left or x > right))

    return [line for line in lines if not is_noise(*line)]
