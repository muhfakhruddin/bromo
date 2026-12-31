import base64
import csv
import io
import math
import os
from functools import partial
from pathlib import Path
from statistics import fmean

if os.getenv("SPACE_ID"):
    import spaces
    import torch

import anyio
import numpy as np
import plotly.graph_objects as go
import gradio as gr
import uvicorn
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware

from climate import HEADER, MAX_BYTES, MAX_ROWS, VARIABLES, fit_weekly, parse_weekly
from study import MAX_SIZE, fit_study, parse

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


app = FastAPI(title="BROMO Research Models", version="1.0.0", docs_url=None, redoc_url=None)
origins = [PUBLIC_SITE]
if os.environ.get("BROMO_LOCAL_PREVIEW") == "1":
    origins.extend(["http://127.0.0.1:8371", "http://127.0.0.1:18371"])
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["GET", "POST"],
                   allow_headers=["Content-Type"])


@app.get("/health")
def health():
    return {"status": "ok", "model": "weekly-climate-regression"}


admission = anyio.CapacityLimiter(24)
compute = anyio.CapacityLimiter(2)


async def calculate(function, *args, **kwargs):
    try:
        admission.acquire_nowait()
    except anyio.WouldBlock:
        raise HTTPException(429, "The analysis queue is full. Try again shortly.",
                            headers={"Retry-After": "5"}) from None
    try:
        job = partial(function, *args, **kwargs)
        return await anyio.to_thread.run_sync(job, limiter=compute)
    finally:
        admission.release()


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
        return await calculate(fit_csv, await read_csv(request))
    except ValueError as error:
        raise HTTPException(422, str(error)) from error


@app.post("/api/v1/climate")
async def run_climate(request: Request, predictors: str | None = None,
                      lags: str | None = None, horizon: int = 0):
    try:
        selected = predictors.split(",") if predictors is not None else None
        return await calculate(fit_weekly, await read_csv(request), selected, lags=lags, horizon=horizon)
    except ValueError as error:
        raise HTTPException(422, str(error)) from error


@app.post("/api/v2/climate")
async def target_climate(request: Request, lags: str, predictors: str | None = None, horizon: int = 0):
    try:
        selected = predictors.split(",") if predictors is not None else None
        result = await calculate(fit_weekly, await read_csv(request), selected, lags=lags, horizon=horizon, target_week=True)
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


def fit_preview(text, selected, lag=1):
    try:
        lags = ",".join(str(int(lag)) for _ in selected)
        return fit_weekly(text.encode("utf-8"), selected, solve, lags=lags, target_week=True)
    except ValueError as error:
        raise gr.Error(str(error)) from error


def preview(text, selected, lag=1):
    return tables(fit_preview(text, selected, lag))


def tables(result):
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


def chart_figure(series, residual=False):
    lines = [("residual", "Residual", "#cc812f")] if residual else [
        ("cases", "Observed", "#17847e"), ("fitted", "Fitted", "#c54745")]
    figure = go.Figure()
    for key, label, color in lines:
        if key in series[0]:
            figure.add_scatter(x=[row["week"] for row in series], y=[row[key] for row in series],
                               name=label, mode="lines", line=dict(color=color, width=2),
                               hovertemplate="%{y:.2f}<extra>" + label + "</extra>")
    figure.update_layout(template="none", height=340, margin=dict(t=10, r=22, b=55, l=60),
                         xaxis=dict(type="category", nticks=5, tickangle=-35, showgrid=False),
                         yaxis=dict(title="Cases", gridcolor="rgba(130,130,130,.21)", zeroline=True),
                         legend=dict(orientation="h", y=1.14), hovermode="x unified",
                         paper_bgcolor="rgba(0,0,0,0)", plot_bgcolor="rgba(0,0,0,0)",
                         font=dict(color="#818181", size=11))
    return figure


def load_upload(blob):
    if not blob:
        return ""
    if len(blob) > MAX_BYTES:
        raise gr.Error("Choose a CSV up to 128 KiB.")
    try:
        return blob.decode("utf-8-sig")
    except UnicodeError:
        raise gr.Error("Choose a UTF-8 CSV.") from None


def dashboard(text, selected, lag):
    result = fit_preview(text, selected, lag)
    _, terms, rows = tables(result)
    cards = [("Aligned weeks", result["rows"]), ("R²", f'{result["metrics"]["r2"]:.3f}'),
             ("RMSE", f'{result["metrics"]["rmse"]:.2f}'), ("MAE", f'{result["metrics"]["mae"]:.2f}')]
    metrics = '<div class="metric-strip">' + ''.join(
        f'<div><small>{name}</small><strong>{value}</strong></div>' for name, value in cards) + '</div>'
    note = f'**{result["series"][0]["week"]} – {result["series"][-1]["week"]}** · Lag {int(lag)} · Historical fit'
    encoded = base64.b64encode(result["csv"].encode()).decode()
    link = (f'<a download="bromo-weekly.csv" href="data:text/csv;base64,{encoded}">'
            'Download weekly results (CSV) ↓</a>')
    return metrics, note, chart_figure(result["series"]), chart_figure(result["series"], True), terms, rows, link



@app.post("/api/v1/intermittent")
async def study_endpoint(request: Request, method: str, lag: int = 1):
    payload = await read_csv(request)
    if len(payload) > MAX_SIZE:
        raise HTTPException(413, "Use a CSV up to 12 KB.")
    try:
        return await calculate(fit_study, payload, method, lag)
    except ValueError as error:
        raise HTTPException(422, str(error)) from error


def study_dashboard(text, method, lag):
    try:
        payload = text.encode("utf-8")
        result = fit_study(payload, method, int(lag))
        data = parse(payload)
    except ValueError as error:
        raise gr.Error(str(error)) from error
    figure = go.Figure()
    figure.add_bar(x=data[:, 0].tolist(), y=data[:, 1].tolist(), name="Observed", marker_color="#21827a")
    figure.add_scatter(x=[result["target"]], y=[result["predicted"]], name=method,
                       mode="markers", marker=dict(color="#b33b43", size=12, symbol="diamond"))
    figure.update_layout(template="none", height=330, margin=dict(t=20, l=54, r=20, b=45),
                         xaxis_title="Study week", yaxis_title="Cases", hovermode="x unified",
                         paper_bgcolor="rgba(0,0,0,0)", plot_bgcolor="rgba(0,0,0,0)",
                         legend=dict(orientation="h", y=1.14), font=dict(color="#818181"))
    if method == "BIIM":
        detail = f'SVC decision score {result["score"]:.4f} · Threshold 0'
    else:
        source = "Median duration" if result["fallback"] else "Random forest"
        detail = f'{source} · Current run {result["age"]} · Estimated length {result["duration"]}'
    summary = f'### {method} · Week {result["target"]} · {result["predicted"]} cases\n\n{detail}'
    stream = io.StringIO()
    writer = csv.DictWriter(stream, fieldnames=list(result))
    writer.writeheader()
    writer.writerow(result)
    encoded = base64.b64encode(stream.getvalue().encode()).decode()
    link = (f'<a download="bromo-{method}.csv" href="data:text/csv;base64,{encoded}">'
            'Download estimate (CSV) ↓</a>')
    return summary, figure, link


def study_tab():
    gr.Markdown("### Intermittent time series\n"
                "Fit a fresh model to one area. Paste aggregate weekly values only. "
                "Use no personal or confidential data. This is a one-step research demo.")
    with gr.Row():
        with gr.Column(scale=4, min_width=275):
            method = gr.Radio(["BIIM", "RLSIM"], value="BIIM", label="Method")
            lag = gr.Slider(1, 8, value=1, step=1, label="Climate lag in weeks")
            sample = Path(__file__).with_name("study-sample.csv").read_text(encoding="utf-8")
            series = gr.Textbox(value=sample, lines=7, label="Weekly CSV · paste or edit")
            gr.Markdown("24–256 weeks · humidity in % · total rainfall in mm. Keep zeros. "
                        "Include repeated runs of zero and positive counts.")
            fit = gr.Button("Fit and estimate", variant="primary", elem_id="study-fit")
            reset = gr.Button("Restore sample")
        with gr.Column(scale=7, min_width=275):
            summary = gr.Markdown("BIIM classifies occurrence directly. RLSIM estimates how long "
                                  "a run of zero or positive weeks lasts. Both fit a small LSTM for positive counts.")
            graph = gr.Plot(show_label=False)
            export = gr.HTML()
            gr.Markdown("[Open the regional workspace for file upload and comparison]"
                        "(https://muhfakhruddin.github.io/bromo/products/dengue/intermittent.html#workspace)")
    outputs = [summary, graph, export]
    run = fit.click(study_dashboard, [series, method, lag], outputs, api_visibility="private",
                    concurrency_id="regression", concurrency_limit=2)
    gr.on([series.change, method.change, lag.change],
          lambda: ("Fit the model to update the estimate.", None, ""), outputs=outputs,
          queue=False, cancels=[run], api_visibility="private")
    reset.click(lambda: sample, outputs=series, api_visibility="private")


style = """
#climate-hero {border-top:4px solid #a63634;padding:22px 4px 16px}
#climate-hero small,.metric-strip small {letter-spacing:.1em;font-weight:650;text-transform:uppercase;font-size:12px}
#climate-hero small {color:#a63634}
.dark #climate-hero small {color:#f5b4a9}
#climate-hero h1 {font:500 clamp(32px,4vw,52px)/1.1 Georgia,serif;letter-spacing:-.035em;margin:10px 0}
#climate-hero p {max-width:76ch;line-height:1.55}
.metric-strip {display:grid;grid-template-columns:repeat(4,1fr);gap:1px;border-block:1px solid var(--border-color-primary)}
.metric-strip div {padding:14px 10px}
.metric-strip strong {display:block;font-size:26px;font-weight:550;font-variant-numeric:tabular-nums}
#fit-button,#study-fit {background:#86191d;color:white;border:none;min-height:46px}
#fit-button:hover,#study-fit:hover {background:#671219}
@media(max-width:640px){.metric-strip {grid-template-columns:repeat(2,1fr)}}
"""
sample_text = sample_path.read_text(encoding="utf-8")
weeks, raw_rows, *_ = parse_weekly(sample_text.encode(), None)
initial = chart_figure([{"week": week, "cases": row[-1]} for week, row in zip(weeks, raw_rows)])
theme = gr.themes.Base(primary_hue="red", secondary_hue="teal", neutral_hue="stone",
                       font=["system-ui", "sans-serif"], font_mono=["Consolas", "monospace"])
with gr.Blocks(analytics_enabled=False, title="BROMO Research Models", delete_cache=(600, 600)) as landing:
    gr.HTML("""<header id="climate-hero"><small>BROMO &nbsp; / &nbsp; Temporal modeling</small>
        <h1>Research models</h1>
        <p>Explore weekly dengue data. Use non-sensitive aggregates only.
        Inputs are processed on this server.</p></header>""")
    with gr.Tab("Climate regression"):
        gr.Markdown("Compare weekly observations with a lagged linear regression. Use synthetic files only.")
        with gr.Row():
            with gr.Column(scale=4, min_width=275):
                gr.Markdown("### Model setup")
                with gr.Accordion("Upload or edit weekly CSV", open=False):
                    upload = gr.File(label="Upload synthetic data", file_types=[".csv"], type="binary")
                    sample = gr.Textbox(label="Review or paste CSV", lines=5, max_lines=8, value=sample_text)
                    reset = gr.Button("Restore sample", size="sm")
                    gr.Markdown("Use consecutive ISO weeks. Temperature in °C, rainfall in mm, "
                                "humidity in % and sunshine in hours per day. Up to 128 KiB.")
                predictors = gr.CheckboxGroup([(key.title(), key) for key in VARIABLES], value=list(VARIABLES),
                                               label="Climate predictors")
                lag = gr.Slider(1, 16, value=1, step=1, label="Lag in weeks",
                                info="Shared across selected predictors, counted back from each case week.")
                submit = gr.Button("Run regression", variant="primary", elem_id="fit-button")
                gr.Markdown("[Explore individual lags and forecasting ↗]"
                            "(https://muhfakhruddin.github.io/bromo/products/regression-demo.html)")
            with gr.Column(scale=8, min_width=300):
                metrics = gr.HTML()
                overview = gr.Markdown("**Sample** · Run the model to compare observed and fitted counts.")
                with gr.Tab("Weekly trend"):
                    chart = gr.Plot(initial, show_label=False)
                with gr.Tab("Residuals"):
                    residual = gr.Plot(show_label=False)
                with gr.Tab("Coefficients"):
                    terms = gr.Dataframe(headers=["Term", "Estimate", "SE", "p", "Lower 95%", "Upper 95%"],
                                         interactive=False, label="Ordinary least squares")
                    gr.Markdown("Classical intervals assume independent normal errors with constant variance.")
                with gr.Tab("Weekly results"):
                    results = gr.Dataframe(headers=[*HEADER, "fitted_cases", "residual"], interactive=False,
                                           label="Selected inputs are lagged. Unselected inputs retain case-week values.",
                                           buttons=[])
                download = gr.HTML()
                gr.Markdown("Historical fit only. Serial dependence and seasonality are not modeled.")
        inputs = [sample, predictors, lag]
        outputs = [metrics, overview, chart, residual, terms, results, download]
        upload.upload(lambda: "", outputs=sample, queue=False, api_visibility="private").then(
            load_upload, upload, sample, api_visibility="private")
        upload.clear(lambda: "", outputs=sample, api_visibility="private")
        reset.click(lambda: (None, sample_text), outputs=[upload, sample], api_visibility="private")
        run = submit.click(dashboard, inputs, outputs, api_visibility="private",
                           concurrency_id="regression", concurrency_limit=2)
        gr.on([sample.change, predictors.change, lag.change],
              lambda: ("", "Inputs changed. Run the model to update results.", None, None, None, None, ""),
              outputs=outputs, cancels=[run], queue=False, api_visibility="private")
        gr.Button(visible=False).click(preview, inputs, [overview, terms, results], api_name="climate",
                                       concurrency_id="regression", concurrency_limit=2)
    with gr.Tab("BIIM & RLSIM"):
        study_tab()
landing.queue(max_size=24, default_concurrency_limit=2)
app = gr.mount_gradio_app(app, landing, path="/", enable_monitoring=False, ssr_mode=False,
                          css=style, theme=theme, max_file_size=MAX_BYTES)

if __name__ == "__main__":
    port = int(os.getenv("GRADIO_SERVER_PORT", "7860"))
    uvicorn.run(app, host=os.getenv("BROMO_BIND", "0.0.0.0"), port=port)
