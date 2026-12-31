import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / "space" / "regression"
sys.path.insert(0, str(ROOT))
from study import features, fit_study, parse, train_cpu

SAMPLE = (ROOT / "study-sample.csv").read_bytes()


class StudyTests(unittest.TestCase):
    def test_cpu_adam_matches_torch(self):
        import copy
        import torch
        from torch import nn

        torch.manual_seed(42)
        x, y = torch.randn(16, 4, 3), torch.randn(16)
        lstm, head = nn.LSTM(3, 8, batch_first=True), nn.Linear(8, 1)
        control, linear = copy.deepcopy(lstm), copy.deepcopy(head)
        optimizer = torch.optim.Adam([*control.parameters(), *linear.parameters()], lr=0.03)
        for _ in range(32):
            optimizer.zero_grad()
            loss = nn.functional.mse_loss(linear(control(x)[0][:, -1])[:, 0], y)
            loss.backward()
            optimizer.step()
        train_cpu(lstm, head, x, y)
        torch.testing.assert_close(head(lstm(x)[0]), linear(control(x)[0]), atol=1e-6, rtol=1e-5)

    def test_lag_alignment(self):
        data = parse(SAMPLE)
        for lag in (1, 3, 8):
            x, y = features(data, lag)
            self.assertEqual(len(x), len(y) + 1)
            self.assertEqual(x[-1, 0], data[-1, 1])
            self.assertEqual(x[-1, 1:].tolist(), data[-lag, 2:].tolist())
            self.assertEqual(y[0], data[lag, 1])
            self.assertEqual(x[0, 0], data[lag - 1, 1])

    def test_one_step(self):
        for method in ("BIIM", "RLSIM"):
            result = fit_study(SAMPLE, method, 2)
            self.assertEqual(result["target"], 33)
            self.assertEqual(result["predicted"], result["gate"] * result["magnitude"])
            self.assertEqual(result, fit_study(SAMPLE, method, 2))
            self.assertNotIn("csv", result)
            self.assertNotIn("history", result)

    def test_rejection(self):
        for payload in [b"", SAMPLE.replace(b"cases", b"name"), SAMPLE.replace(b"\n2,", b"\n3,"),
                        SAMPLE.replace(b",72,", b",101,"), SAMPLE.replace(b",72,", b",,"),
                        SAMPLE.replace(b",72,", b",inf,"), SAMPLE * 40]:
            with self.assertRaises(ValueError):
                parse(payload)
        for method, lag in [("other", 1), ("BIIM", 0), ("RLSIM", 9)]:
            with self.assertRaises(ValueError):
                fit_study(SAMPLE, method, lag)

    def test_short_history(self):
        rows = ["study_week,cases,humidity_pct,rainfall_mm"]
        zero = [f"{i+1},0,70,10" for i in range(32)]
        with self.assertRaises(ValueError):
            fit_study("\n".join(rows + zero).encode(), "BIIM")
        for i in range(8, 16):
            zero[i] = f"{i+1},2,70,10"
        result = fit_study("\n".join(rows + zero).encode(), "RLSIM")
        self.assertTrue(result["fallback"])
        self.assertEqual(result["duration"], 7)
        self.assertEqual(result["age"], 16)


if __name__ == "__main__":
    unittest.main()
