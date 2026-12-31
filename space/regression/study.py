"""One-step teaching models fitted only to the submitted weekly series."""
import csv
import io
import re
import threading

import numpy as np
import torch
from sklearn.ensemble import RandomForestRegressor
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC
from torch import nn

HEADER = ["study_week", "cases", "humidity_pct", "rainfall_mm"]
STEPS = 4
MAX_SIZE = 12000
init_lock = threading.Lock()
torch.set_num_threads(1)


def parse(payload):
    if not payload or len(payload) > MAX_SIZE:
        raise ValueError("Choose a CSV of up to 12,000 bytes.")
    try:
        rows = list(csv.reader(io.StringIO(payload.decode("utf-8-sig").strip()), strict=True))
    except (csv.Error, UnicodeError):
        raise ValueError("Use a comma-separated UTF-8 file.") from None
    if not rows or rows[0] != HEADER or not 24 <= len(rows) - 1 <= 256:
        raise ValueError("Match the template and supply 24 to 256 consecutive weeks.")
    data = []
    for i, row in enumerate(rows[1:], 1):
        if (len(row) != 4 or not re.fullmatch(r"[1-9][0-9]{0,5}", row[0])
                or any(not re.fullmatch(r"[0-9]+(?:\.[0-9]+)?", v) for v in row[1:])):
            raise ValueError(f"Check row {i}. Fill every field with a number.")
        week, cases, rh, rain = map(float, row)
        if data and week != data[-1][0] + 1:
            raise ValueError("Keep all weeks in ascending order, including weeks with zero cases.")
        if week >= 999999 or not cases.is_integer() or cases > 1e7 or rh > 100 or rain > 1e7 or rain in (8888, 9999):
            raise ValueError(f"Check units and counts in row {i}.")
        data.append((week, cases, rh, rain))
    return np.asarray(data)


def features(data, lag):
    # Include the next predictor row, never a placeholder for its unknown target.
    climate = data[:len(data) - lag + 1, 2:]
    return np.column_stack((data[lag - 1:, 1], climate)), data[lag:, 1]


def train_cpu(lstm, head, inputs, output):
    # Adam on CPU tensors only. The optimizer wrapper probes CUDA on ZeroGPU.
    params = [*lstm.parameters(), *head.parameters()]
    first = [torch.zeros_like(p) for p in params]
    second = [torch.zeros_like(p) for p in params]
    for step in range(1, 33):
        prediction = head(lstm(inputs)[0][:, -1])[:, 0]
        loss = nn.functional.mse_loss(prediction, output)
        grads = torch.autograd.grad(loss, params)
        with torch.no_grad():
            for p, grad, m, v in zip(params, grads, first, second):
                m.lerp_(grad, 1 - 0.9)
                v.mul_(0.999).addcmul_(grad, grad, value=1 - 0.999)
                denom = (v.sqrt() / (1 - 0.999 ** step) ** 0.5).add_(1e-8)
                p.addcdiv_(m, denom, value=-0.03 / (1 - 0.9 ** step))


def positive_count(x, y):
    scaled = StandardScaler().fit(x[:-1]).transform(x)
    windows = np.lib.stride_tricks.sliding_window_view(
        scaled, STEPS, axis=0).transpose(0, 2, 1)
    observed = y[STEPS - 1:]
    pos = observed > 0
    if pos.sum() < 4 or (~pos).sum() < 4:
        raise ValueError("Include at least four zero and four positive weeks after the lag and warm-up.")
    inputs = torch.tensor(windows[:-1][pos], dtype=torch.float32)
    labels = np.log1p(observed[pos])
    center, scale = labels.mean(), max(labels.std(), 1e-6)
    output = torch.tensor((labels - center) / scale, dtype=torch.float32)
    with init_lock, torch.random.fork_rng(devices=[]):
        torch.random.default_generator.manual_seed(42)
        lstm = nn.LSTM(x.shape[1], 8, batch_first=True)
        head = nn.Linear(8, 1)
    train_cpu(lstm, head, inputs, output)
    with torch.no_grad():
        last = torch.tensor(windows[-1:], dtype=torch.float32)
        raw = head(lstm(last)[0][:, -1]).item() * scale + center
    if not np.isfinite(raw) or raw > 30:
        raise ValueError("Unstable magnitude fit. Check the series.")
    return max(1, int(np.floor(np.expm1(raw) + 0.5)))


def duration_gate(x, y):
    states = y > 0
    starts = np.r_[0, np.flatnonzero(states[1:] != states[:-1]) + 1]
    current = bool(states[-1])
    age = len(y) - int(starts[-1])
    runs = [(a, b) for a, b in zip(starts, starts[1:]) if states[a] == current]
    if not runs:
        raise ValueError("Include a completed run of the current state.")
    lengths = [b - a for a, b in runs]
    fallback = len(runs) < 5
    if fallback:
        duration = np.median(lengths)
    else:
        summaries = [np.median(x[a:b], axis=0) for a, b in runs]
        blocks = [np.concatenate(summaries[i-3:i]) for i in range(3, len(runs) + 1)]
        model = RandomForestRegressor(n_estimators=32, random_state=42, n_jobs=1)
        model.fit(blocks[:-1], lengths[3:])
        duration = model.predict(blocks[-1:])[0]
    duration = max(1, int(np.floor(duration + 0.5)))
    return dict(gate=int(current if age < duration else not current), age=age,
                duration=duration, fallback=fallback)


def fit_study(payload, method, lag=1):
    if method not in ("BIIM", "RLSIM") or not 1 <= lag <= 8:
        raise ValueError("Choose BIIM or RLSIM and a climate lag of 1–8 weeks.")
    data = parse(payload)
    x, y = features(data, lag)
    if not np.any(y > 0) or not np.any(y == 0):
        raise ValueError("Include both zero and positive case counts.")
    if method == "BIIM":
        scaler = StandardScaler().fit(x[:-1])
        classifier = SVC(class_weight="balanced")
        classifier.fit(scaler.transform(x[:-1]), y > 0)
        score = float(classifier.decision_function(scaler.transform(x[-1:]))[0])
        state = dict(gate=int(score >= 0), score=score, threshold=0)
    else:
        state = duration_gate(x, y)
    magnitude = positive_count(x, y)
    return dict(method=method, target=int(data[-1, 0]) + 1, rows=len(data), lag=lag, steps=STEPS,
                magnitude=magnitude, predicted=magnitude * state["gate"], **state)
