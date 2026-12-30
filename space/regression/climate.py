import csv
import io
import re
from datetime import date, timedelta

import numpy as np
from scipy.stats import t

VARIABLES = ("temperature", "rainfall", "humidity", "sunshine")
HEADER = ("week", *VARIABLES, "cases")
LEGACY_HEADER = ("week", "temperature", "rainfall", "humidity", "cases")
LIMITS = {
    "temperature": (-100, 70), "rainfall": (0, 10000), "humidity": (0, 100),
    "sunshine": (0, 24), "cases": (0, 1_000_000_000),
}
MAX_ROWS = 1000
MAX_BYTES = 128 * 1024


def parse_weekly(payload, selected):
    if len(payload) > MAX_BYTES:
        raise ValueError("The file exceeds 128 KiB.")
    try:
        reader = csv.reader(io.StringIO(payload.decode("utf-8-sig"), newline=""), strict=True)
        header = tuple(v.strip().lower() for v in next(reader, []))
        if header not in (HEADER, LEGACY_HEADER):
            raise ValueError("Use the header " + ",".join(HEADER) + ".")
        if selected is None:
            selected = list(header[1:-1])
        if not selected or len(set(selected)) != len(selected) or not set(selected) <= set(VARIABLES):
            raise ValueError("Select one to four distinct climate variables.")
        if header == LEGACY_HEADER and "sunshine" in selected:
            raise ValueError("This file has no sunshine column. Uncheck Sunshine or use the new CSV template.")
        weeks, values = [], []
        missing = 0
        previous = None
        for row in reader:
            if not row:
                continue
            if len(weeks) >= MAX_ROWS:
                raise ValueError("Use at most 1,000 weeks.")
            if len(row) != len(header):
                raise ValueError(f"Line {reader.line_num} must have {len(header)} columns.")
            week = row[0].strip()
            try:
                if not re.fullmatch(r"[0-9]{4}-W[0-9]{2}", week):
                    raise ValueError()
                monday = date.fromisocalendar(int(week[:4]), int(week[6:]), 1)
            except ValueError:
                raise ValueError(f"Use a valid ISO week such as 2024-W01 on line {reader.line_num}.") from None
            if previous and (monday - previous).days != 7:
                raise ValueError(f"Check {week}. Weeks must be consecutive, unique and in ascending order.")
            previous = monday
            numbers = []
            for name, cell in zip(header[1:], row[1:]):
                bounds = LIMITS[name]
                cell = cell.strip()
                if not cell and name in VARIABLES and name not in selected:
                    missing += 1
                    numbers.append(None)
                    continue
                if not re.fullmatch(r"[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)", cell):
                    raise ValueError(f"Missing or invalid {name} in {week}. Use decimal points.")
                value = float(cell)
                if not bounds[0] <= value <= bounds[1] or (name == "cases" and not value.is_integer()):
                    raise ValueError(f"Check {name} in {week}. Range {bounds[0]} to {bounds[1]}. Cases must be whole numbers.")
                numbers.append(value)
            weeks.append(week)
            values.append(numbers)
    except (UnicodeDecodeError, csv.Error):
        raise ValueError("Use a valid UTF-8 CSV with comma-separated fields.") from None
    if len(weeks) < len(selected) + 2:
        raise ValueError(f"Provide at least {len(selected) + 2} weeks for this model.")
    return weeks, values, missing, header, selected


def target_lags(raw, selected):
    parts = raw.split(",") if raw else []
    if len(parts) != len(selected) or any(not re.fullmatch(r"[1-9]|1[0-6]", v) for v in parts):
        raise ValueError("Choose one lag from 1 to 16 weeks per selected predictor.")
    return dict(zip(selected, map(int, parts)))


def climate_lags(raw, selected):
    if raw is None:
        return dict.fromkeys(selected, 0)
    parts = raw.split(",")
    if len(parts) != len(selected) or any(not re.fullmatch(r"[0-9]|1[0-2]", v) for v in parts):
        raise ValueError("Choose one lag from 0 to 12 weeks per selected predictor.")
    return dict(zip(selected, map(int, parts)))


def fit_weekly(payload, selected, solver=np.linalg.pinv, *, lags=None, horizon=0, target_week=False):
    weeks, rows, missing, header, selected = parse_weekly(payload, selected)
    lags = target_lags(lags, selected) if target_week else climate_lags(lags, selected)
    source_weeks, source_rows = weeks, rows
    start = max(lags.values())
    if type(horizon) is not int or not 0 <= horizon <= 12:
        raise ValueError("Choose a forecast horizon from 0 to 12 weeks.")
    if target_week and horizon > min(lags.values()):
        raise ValueError("The horizon exceeds the shortest lag and would require future climate values.")
    minimum = start + len(selected) + 2 + (0 if target_week else horizon)
    if len(rows) < minimum:
        raise ValueError(f"Provide at least {minimum} weeks or reduce the lag or horizon.")
    weeks = weeks[start:]
    rows = [[rows[i - lags.get(key, 0)][j] for j, key in enumerate(header[1:-1])] + [rows[i][-1]]
            for i in range(start, len(rows))]
    n = len(rows)
    x = np.array([[row[VARIABLES.index(key)] for key in selected] for row in rows])
    y = np.array([row[-1] for row in rows])
    design = np.column_stack((np.ones(n), x))
    beta, inverse, fit, residual = least_squares(design, y, solver)

    df = n - len(beta)
    sse = residual @ residual
    r2 = 1 - sse / np.sum((y - y.mean()) ** 2)
    se = np.sqrt(np.sum(inverse ** 2, axis=1) * sse / df)
    critical = t.ppf(.975, df)
    exact = np.linalg.norm(residual) <= 1e-12 * np.linalg.norm(y)
    if target_week:
        forecast = project_targets(source_weeks, source_rows, lags, horizon, beta, inverse,
                                   None if exact else critical * np.sqrt(sse / df))
    else:
        forecast = direct_forecast(weeks[-1], design, y, selected, horizon)
    terms = []
    for name, estimate, error in zip(("intercept", *selected), beta, se):
        valid = not exact and error > 0
        terms.append(dict(term=name, estimate=float(estimate), se=float(error) if valid else None,
                          p=float(2 * t.sf(abs(estimate / error), df)) if valid else None,
                          lower=float(estimate - critical * error) if valid else None,
                          upper=float(estimate + critical * error) if valid else None))
    metrics = dict(r2=float(r2), adjusted=float(1 - (1 - r2) * (n - 1) / df),
                   rmse=float(np.sqrt(sse / n)), mae=float(np.abs(residual).mean()))
    output = io.StringIO(newline="")
    writer = csv.writer(output)
    columns = [f"{key}_lag_{lags[key]}w" if lags.get(key) else key for key in header]
    writer.writerow([*columns, "fitted_cases", "residual"])
    series = []
    for week, row, fitted, delta in zip(weeks, rows, fit, residual):
        row[-1] = int(row[-1])
        writer.writerow([week, *row, fitted, delta])
        series.append(dict(zip(header, [week, *row]), fitted=float(fitted), residual=float(delta)))
    return dict(rows=n, missing=missing, predictors=selected, terms=terms, metrics=metrics,
                series=series, lags=lags, csv=output.getvalue(), forecast=forecast)


def least_squares(design, target, solver):
    if np.ptp(target) == 0:
        raise ValueError("Cases must vary across weeks.")
    if np.linalg.cond(design) > 1e9:
        raise ValueError("The predictors are constant or too closely related. Change your selection.")
    inverse = solver(design)
    beta = inverse @ target
    fitted = design @ beta
    return beta, inverse, fitted, target - fitted


def project_targets(weeks, rows, lags, horizon, beta, inverse, scale):
    origin = date.fromisocalendar(int(weeks[-1][:4]), int(weeks[-1][6:]), 1)
    forecasts = []
    for h in range(1, horizon + 1):
        try:
            year, week, _ = (origin + timedelta(weeks=h)).isocalendar()
        except OverflowError:
            raise ValueError("Forecast weeks exceed the supported calendar.") from None
        # The lag is relative to the target week, even across an ISO year boundary.
        source = {k: len(rows) - 1 + h - lag for k, lag in lags.items()}
        x = np.array([1, *[rows[i][VARIABLES.index(k)] for k, i in source.items()]])
        estimate = float(x @ beta)
        lower = upper = None
        if scale is not None:
            margin = float(scale * np.sqrt(1 + np.sum((x @ inverse) ** 2)))
            lower, upper = estimate - margin, estimate + margin
        forecasts.append(dict(week=f"{year:04d}-W{week:02d}", horizon=h, rows=inverse.shape[1],
                              estimate=estimate, lower=lower, upper=upper,
                              source_weeks={k: weeks[i] for k, i in source.items()},
                              coefficients=dict(zip(("intercept", *lags), beta.tolist()))))
    return forecasts


def direct_forecast(origin, design, y, selected, horizon):
    monday = date.fromisocalendar(int(origin[:4]), int(origin[6:]), 1)
    forecast = []
    for h in range(1, horizon + 1):
        try:
            year, week, _ = (monday + timedelta(weeks=h)).isocalendar()
        except OverflowError:
            raise ValueError("Forecast weeks exceed the supported calendar.") from None
        # Pair climate known at each origin t with observed cases at t + h.
        target = y[h:]
        try:
            beta, inverse, _, residual = least_squares(design[:-h], target, np.linalg.pinv)
        except ValueError as error:
            raise ValueError(f"Forecast at week +{h}. {error}") from error
        x = design[-1]
        estimate = float(x @ beta)
        df = len(target) - len(beta)
        lower = upper = None
        if np.linalg.norm(residual) > 1e-12 * np.linalg.norm(target):
            variance = (residual @ residual) / df
            leverage = np.sum((x @ inverse) ** 2)
            margin = float(t.ppf(.975, df) * np.sqrt(variance * (1 + leverage)))
            lower, upper = estimate - margin, estimate + margin
        forecast.append(dict(week=f"{year:04d}-W{week:02d}", horizon=h, rows=len(target),
                             estimate=estimate, lower=lower, upper=upper,
                             coefficients=dict(zip(("intercept", *selected), beta.tolist()))))
    return forecast
