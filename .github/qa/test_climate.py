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


class TargetForecast(unittest.TestCase):
    def test_target_dates_and_inputs(self):
        fit = fit_weekly(SAMPLE, ["rainfall", "temperature"], lags="3,16", horizon=3, target_week=True)
        self.assertEqual(fit["rows"], 88)
        x = np.array([[1, float(DATA[i-3]["rainfall"]), float(DATA[i-16]["temperature"])]
                      for i in range(16, len(DATA))])
        y = np.array([int(r["cases"]) for r in DATA[16:]])
        beta = np.linalg.lstsq(x, y, rcond=None)[0]
        for h, row in enumerate(fit["forecast"], 1):
            self.assertEqual(row["week"], f"2026-W0{h}")
            self.assertEqual(row["source_weeks"], {"rainfall": DATA[h-4]["week"],
                                                   "temperature": DATA[h-17]["week"]})
            new = np.array([1, float(DATA[h-4]["rainfall"]), float(DATA[h-17]["temperature"])])
            self.assertAlmostEqual(row["estimate"], new @ beta)
            self.assertEqual(row["rows"], 88)
            self.assertLess(row["lower"], row["estimate"])
            self.assertGreater(row["upper"], row["estimate"])

    def test_no_future_climate(self):
        for raw in [None, "0", "17", "1,2", "-1"]:
            with self.assertRaises(ValueError):
                fit_weekly(SAMPLE, ["humidity"], lags=raw, target_week=True)
        with self.assertRaisesRegex(ValueError, "future climate"):
            fit_weekly(SAMPLE, ["rainfall", "humidity"], lags="8,3", horizon=4, target_week=True)


class DirectForecast(unittest.TestCase):
    def test_horizon_alignment(self):
        output = fit_weekly(SAMPLE, ["rainfall", "humidity"], lags="3,0", horizon=12)
        self.assertEqual(len(output["forecast"]), 12)
        self.assertEqual(fit_weekly(SAMPLE, None)["forecast"], [])
        for h, row in enumerate(output["forecast"], 1):
            self.assertEqual(row["week"], f"2026-W{h:02d}")
            self.assertEqual(row["rows"], 101 - h)
            x = np.array([[1, float(DATA[i-3]["rainfall"]), float(DATA[i]["humidity"])]
                          for i in range(3, 104-h)])
            y = np.array([int(d["cases"]) for d in DATA[3+h:]])
            coef = np.linalg.lstsq(x, y, rcond=None)[0]
            new = np.array([1, float(DATA[-4]["rainfall"]), float(DATA[-1]["humidity"])])
            np.testing.assert_allclose(list(row["coefficients"].values()), coef)
            self.assertAlmostEqual(row["estimate"], new @ coef)
            self.assertLess(row["lower"], row["estimate"])
            self.assertGreater(row["upper"], row["estimate"])

    def test_calendar_and_perfect_fit(self):
        payload = ("week,temperature,rainfall,humidity,cases\n" +
                   "".join(f"2020-W{week},{week},,,{week * 2}\n" for week in range(46, 53)))
        rows = fit_weekly(payload.encode(), ["temperature"], horizon=2)["forecast"]
        self.assertEqual([r["week"] for r in rows], ["2020-W53", "2021-W01"])
        self.assertAlmostEqual(rows[1]["estimate"], 108)
        self.assertIsNone(rows[1]["lower"])
        self.assertIsNone(rows[1]["upper"])

    def test_horizon_limits(self):
        for h in [-1, 13, 1.5, True]:
            with self.assertRaises(ValueError):
                fit_weekly(SAMPLE, None, horizon=h)
        with self.assertRaisesRegex(ValueError, "13 weeks"):
            fit_weekly(b"\n".join(SAMPLE.splitlines()[:13]), None, lags="3,1,0,2", horizon=4)


if __name__ == "__main__":
    unittest.main()
