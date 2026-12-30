import csv
import io
from pathlib import Path
import sys
import unittest

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "space/regression"))
from climate import fit_weekly

SAMPLE = (ROOT / "assets/data/climate-sample.csv").read_bytes()
DATA = list(csv.DictReader(io.StringIO(SAMPLE.decode("utf-8-sig"))))


class WeeklyRegression(unittest.TestCase):
    def test_same_week(self):
        old = fit_weekly(SAMPLE, None)
        self.assertEqual(old, fit_weekly(SAMPLE, None, lags="0,0,0,0"))
        self.assertEqual(old["rows"], 104)
        self.assertAlmostEqual(old["terms"][-1]["estimate"], -.0678090128)
        self.assertEqual(old["csv"].splitlines()[0], ",".join([*DATA[0], "fitted_cases", "residual"]))

    def test_mixed_lags(self):
        fit = fit_weekly(SAMPLE, ["rainfall", "temperature"], lags="3,1")
        self.assertEqual(fit["rows"], 101)
        self.assertEqual(fit["series"][0]["week"], "2024-W04")
        values = list(csv.DictReader(io.StringIO(fit["csv"])))
        for i, row in enumerate(values):
            self.assertEqual(float(row["rainfall_lag_3w"]), float(DATA[i]["rainfall"]))
            self.assertEqual(float(row["temperature_lag_1w"]), float(DATA[i + 2]["temperature"]))
            self.assertEqual(int(row["cases"]), int(DATA[i + 3]["cases"]))
            self.assertEqual(fit["series"][i]["rainfall"], float(DATA[i]["rainfall"]))
        x = [[1, float(a["rainfall"]), float(b["temperature"])] for a, b in zip(DATA[:-3], DATA[2:-1])]
        y = [int(row["cases"]) for row in DATA[3:]]
        np.testing.assert_allclose([v["estimate"] for v in fit["terms"]], np.linalg.lstsq(x, y, rcond=None)[0])

    def test_lag_limits(self):
        for raw in ["", "-1", "13", "1.5", "1,2"]:
            with self.assertRaises(ValueError):
                fit_weekly(SAMPLE, ["rainfall"], lags=raw)
        with self.assertRaisesRegex(ValueError, "15 weeks"):
            fit_weekly(b"\n".join(SAMPLE.splitlines()[:15]), ["humidity"], lags="12")
        self.assertEqual(fit_weekly(SAMPLE, ["humidity"], lags="12")["rows"], 92)


if __name__ == "__main__":
    unittest.main()
