import unittest
from unittest.mock import patch

from PIL import Image

from yolo.core.scene_analyzer import SceneAnalyzer


class SceneAnalyzerImageStatsTests(unittest.TestCase):
    def test_pil_image_statistics_do_not_materialize_a_numpy_frame(self):
        image = Image.new("RGB", (640, 480), (80, 80, 80))
        try:
            with patch("yolo.core.scene_analyzer.np.array", side_effect=AssertionError):
                result = SceneAnalyzer().analyze_clearance([], 640, 480, image)
        finally:
            image.close()

        metrics = result["scene_metrics"]
        self.assertEqual(metrics["mean_brightness"], 80.0)
        self.assertEqual(metrics["contrast_std"], 0.0)
        self.assertEqual(result["path_state"], "PATH_OBSTRUCTED")


if __name__ == "__main__":
    unittest.main()
