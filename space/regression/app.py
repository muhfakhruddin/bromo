import csv
import io
import math
import os
from statistics import fmean

if os.getenv("SPACE_ID"):
    import spaces
    import torch

import gradio as gr
import uvicorn
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware

MAX_BYTES = 128 * 1024
MAX_ROWS = 1000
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


app = FastAPI(title="BROMO Regression Demo", version="1.0.0", docs_url=None, redoc_url=None)
origins = [PUBLIC_SITE]
if os.environ.get("BROMO_LOCAL_PREVIEW") == "1":
    origins.append("http://127.0.0.1:8371")
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["GET", "POST"],
                   allow_headers=["Content-Type"])


@app.get("/health")
def health():
    return {"status": "ok", "model": "simple-linear-regression"}


@app.post("/api/v1/regression")
async def run_regression(request: Request):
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
    try:
        return fit_csv(bytes(payload))
    except ValueError as error:
        raise HTTPException(422, str(error)) from error


preview_solver = coefficients
if os.getenv("SPACE_ID"):
    @spaces.GPU(duration=10)
    def gpu_coefficients(points):
        x, y = torch.tensor(points, dtype=torch.float64, device="cuda").T
        mx, my = x.mean(), y.mean()
        centered = x - mx
        variance = centered.dot(centered)
        if not variance.item():
            raise ValueError("The x column needs distinct values with a measurable spread.")
        return mx.item(), my.item(), (centered.dot(y - my) / variance).item()

    preview_solver = gpu_coefficients


def preview(text):
    data = text.encode("utf-8")
    if len(data) > MAX_BYTES:
        raise gr.Error("The file exceeds 128 KiB.")
    try:
        return fit_csv(data, preview_solver)
    except ValueError as error:
        raise gr.Error(str(error)) from error


with gr.Blocks(analytics_enabled=False) as landing:
    gr.Markdown(
        "# BROMO Regression Demo\n"
        "Fit a straight line to synthetic data only. Do not enter personal or unpublished data. "
        "Use 3 to 1,000 rows with numeric x and y values."
    )
    sample = gr.Textbox(label="CSV", lines=6, value="x,y\n1,3\n2,5\n3,7\n4,9")
    submit = gr.Button("Run regression", variant="primary")
    submit.click(preview, sample, gr.JSON(label="Regression results"), api_name="regression")

app = gr.mount_gradio_app(app, landing, path="/", enable_monitoring=False, ssr_mode=False)

if __name__ == "__main__":
    port = int(os.getenv("GRADIO_SERVER_PORT", "7860"))
    uvicorn.run(app, host=os.getenv("BROMO_BIND", "0.0.0.0"), port=port)
