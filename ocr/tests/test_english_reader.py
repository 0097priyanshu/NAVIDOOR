"""Confidence and layout checks that do not load the neural networks."""
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from core.english_reader import read_english


def box(x, y, w=12):
    return np.array([[x, y], [x+w, y], [x+w, y+14], [x, y+14]])


def read(rows):
    boxes, texts, scores = zip(*rows)
    result = SimpleNamespace(boxes=boxes, txts=texts, scores=scores)
    return [text for _, text, _ in read_english(lambda _: result, np.zeros((1, 1)))]


class EnglishReaderTest(unittest.TestCase):
    def test_margins(self):
        rows = [(box(100, y, 350), "Complete line of text", .98) for y in (80, 110, 140, 170)]
        lines = read(rows + [(box(10, 10), "L", .99), (box(10, 80), "A", .99),
                             (box(500, 260), "7", .99), (box(190, 20), "B", .99)])
        self.assertEqual(lines, ["Complete line of text"] * 4 + ["A", "7", "B"])

    def test_signs_and_uncertain_fragments(self):
        self.assertEqual(read([(box(5, 5), "L", .99)]), ["L"])
        self.assertEqual(read([(box(5, 5), "GATE 205", .99), (box(20, 60), "9", .65),
                               (box(30, 60), "noise", .41)]), ["GATE 205"])


if __name__ == "__main__":
    unittest.main()
