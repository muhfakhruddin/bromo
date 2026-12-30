import csv
import io
import math
import os
from pathlib import Path
from statistics import fmean

if os.getenv("SPACE_ID"):
    import spaces
    import torch

import numpy as np
import gradio as gr
import uvicorn
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware

from climate import HEADER, MAX_BYTES, MAX_ROWS, VARIABLES, fit_weekly
PUBLIC_SITE = "https://muhfakhruddin.github.io"


def load_points(payload: bytes):
    try:
        source = io.StringIO(payload.decode("utf-8-sig"), newline="")
        rows = csv.reader(source, strict=True)
        header = next(rows, [])
        if [name.strip().lower() for name in header] != ["x", "y"]:
            raise ValueError("Use a CSV with two columns named x and y, in that order.")
        points = []
        for row in rows:
            if not row:
                continue
            if len(points) == MAX_ROWS:
                raise ValueError(f"Use at most {MAX_ROWS} data rows.")
            try:
                x, y = map(float, row)
                if not all(math.isfinite(v) and abs(v) <= 1e12 for v in (x, y)):
                    raise ValueError()
            except ValueError as error:
                raise ValueError(f"CSV line {rows.line_num} needs two finite numbers between -1e12 and 1e12.") from error
            points.append((x, y))
    except (UnicodeDecodeError, csv.Error) as error:
        raise ValueError("Use a valid UTF-8 CSV file with comma-separated values.") from error
    if len(points) < 3:
        raise ValueError("Provide at least 3 data rows.")
    if all(x == points[0][0] for x, _ in points):
        raise ValueError("The x column needs distinct values with a measurable spread.")
    return points


def coefficients(points):
    mean_x = fmean(x for x, _ in points)
    mean_y = fmean(y for _, y in points)
    variance = math.fsum((x - mean_x) ** 2 for x, _ in points)
    if not variance:
        raise ValueError("The x column needs distinct values with a measurable spread.")
    slope = math.fsum((x - mean_x) * (y - mean_y) for x, y in points) / variance
    return mean_x, mean_y, slope


def fit_csv(payload: bytes, solve=coefficients):
    points = load_points(payload)
    mean_x, mean_y, slope = solve(points)
    intercept = mean_y - slope * mean_x
    if not math.isfinite(slope) or not math.isfinite(intercept):
        raise ValueError("The input produced coefficients outside the numeric range.")
    output = io.StringIO(newline="")
    writer = csv.writer(output)
    writer.writerow(["x", "y", "fitted_y", "residual"])
    for x, y in points:
        fitted = mean_y + slope * (x - mean_x)
        residual = y - fitted
        if not math.isfinite(fitted) or not math.isfinite(residual):
            raise ValueError("The input produced fitted values outside the numeric range.")
        writer.writerow([x, y, fitted, residual])
    return {"rows": len(points), "slope": slope, "intercept": intercept, "csv": output.getvalue()}


app = FastAPI(title="BROMO Climate Regression", version="1.0.0", docs_url=None, redoc_url=None)
origins = [PUBLIC_SITE]
if os.environ.get("BROMO_LOCAL_PREVIEW") == "1":
    origins.append("http://127.0.0.1:8371")
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["GET", "POST"],
                   allow_headers=["Content-Type"])


@app.get("/health")
def health():
    return {"status": "ok", "model": "weekly-climate-regression"}


async def read_csv(request: Request):
    origin = request.headers.get("origin")
    if origin is not None and origin not in origins:
        raise HTTPException(403, "This origin is not allowed.")
    if request.headers.get("content-type", "").split(";", 1)[0].strip().lower() != "text/csv":
        raise HTTPException(415, "Submit the file as text/csv.")
    payload = bytearray()
    async for chunk in request.stream():
        if len(payload) + len(chunk) > MAX_BYTES:
            raise HTTPException(413, "The file exceeds 128 KiB.")
        payload.extend(chunk)
    return bytes(payload)


@app.post("/api/v1/regression")
async def run_regression(request: Request):
    try:
        return fit_csv(await read_csv(request))
    except ValueError as error:
        raise HTTPException(422, str(error)) from error


@app.post("/api/v1/climate")
async def run_climate(request: Request, predictors: str | None = None,
                      lags: str | None = None, horizon: int = 0):
    try:
        selected = predictors.split(",") if predictors is not None else None
        return fit_weekly(await read_csv(request), selected, lags=lags, horizon=horizon)
    except ValueError as error:
        raise HTTPException(422, str(error)) from error


@app.post("/api/v2/climate")
async def target_climate(request: Request, lags: str, predictors: str | None = None, horizon: int = 0):
    try:
        selected = predictors.split(",") if predictors is not None else None
        result = fit_weekly(await read_csv(request), selected, lags=lags, horizon=horizon, target_week=True)
        return {**result, "lag_reference": "target_week"}
    except ValueError as error:
        raise HTTPException(422, str(error)) from error


solve = np.linalg.pinv
if os.getenv("SPACE_ID"):
    @spaces.GPU(duration=15)
    def solve_gpu(matrix):
        design = torch.tensor(matrix, dtype=torch.float64, device="cuda")
        return torch.linalg.pinv(design).cpu().tolist()

    def solve(design):
        return np.asarray(solve_gpu(design.tolist()))


def preview(text, selected, lag=1):
    try:
        lags = ",".join(str(int(lag)) for _ in selected)
        result = fit_weekly(text.encode("utf-8"), selected, solve, lags=lags, target_week=True)
    except ValueError as error:
        raise gr.Error(str(error)) from error
    scores = result["metrics"]
    overview = (f"**{result['rows']} weeks** · R² {scores['r2']:.3f} · "
                f"Adjusted R² {scores['adjusted']:.3f} · RMSE {scores['rmse']:.2f} · MAE {scores['mae']:.2f}")
    terms = [[v if isinstance(v, str) or v is None else round(v, 6) for v in term.values()]
             for term in result["terms"]]
    rows = list(csv.reader(io.StringIO(result["csv"])))
    if len(rows[0]) == len(HEADER) + 1:
        for row in rows[1:]:
            row.insert(HEADER.index("sunshine"), "")
    return overview, terms, rows[1:]


sample_path = Path(__file__).with_name("climate-sample.csv")
if not sample_path.exists():
    sample_path = Path(__file__).resolve().parents[2] / "assets/data/climate-sample.csv"

with gr.Blocks(analytics_enabled=False, title="BROMO · Dengue & Climate") as landing:
    gr.Markdown(
        "# Dengue & Climate Regression\n"
        "Explore weekly associations with temperature (°C), rainfall (mm), humidity (%) and "
        "sunshine (mean hours per day over each week). For older files without sunshine, deselect it. "
        "**Synthetic data only.** This exercise fits historical values and does not forecast cases."
    )
    sample = gr.Textbox(label="Weekly CSV", lines=6, max_lines=9, value=sample_path.read_text())
    predictors = gr.CheckboxGroup(list(VARIABLES), value=list(VARIABLES), label="Climate predictors")
    lag = gr.Dropdown(choices=list(range(1, 17)), value=1, label="Weeks before each case week for selected predictors")
    submit = gr.Button("Run regression", variant="primary")
    overview = gr.Markdown()
    terms = gr.Dataframe(headers=["Term", "Estimate", "SE", "p", "Lower 95%", "Upper 95%"],
                         interactive=False, label="Ordinary least squares")
    gr.Markdown("Classical intervals and p-values assume independent errors with constant variance. "
                "Seasonality and serial correlation are not modeled. Unavailable statistics are blank.")
    results = gr.Dataframe(headers=[*HEADER, "fitted_cases", "residual"], interactive=False,
                           label="Case weeks with lagged inputs for selected predictors", buttons=["download"])
    submit.click(preview, [sample, predictors, lag], [overview, terms, results], api_name="climate")


app = gr.mount_gradio_app(app, landing, path="/", enable_monitoring=False, ssr_mode=False)

if __name__ == "__main__":
    port = int(os.getenv("GRADIO_SERVER_PORT", "7860"))
    uvicorn.run(app, host=os.getenv("BROMO_BIND", "0.0.0.0"), port=port)
