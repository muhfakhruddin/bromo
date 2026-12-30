---
title: BROMO Climate Regression
sdk: gradio
sdk_version: 6.23.1
python_version: "3.12"
app_file: app.py
---

# Dengue & Climate Regression

Fit weekly case counts to one or more weekly climate predictors. This public
demo accepts synthetic data only. Do not submit private or unpublished records.

Use a comma-separated UTF-8 file, up to 128 KiB and 1,000 consecutive ISO weeks.
The header is `week,temperature,rainfall,humidity,sunshine,cases`. Use weekly mean
temperature (°C), total rainfall (mm), mean relative humidity (%), mean daily
sunshine duration (hours/day, 0 to 24) and integer case counts. Divide the week's
total sunshine hours by seven. Only unselected climate columns may be blank.
Use decimal points. The previous five-column format is supported when sunshine
is not selected. Without a predictor list the API uses all predictors in the header.
The sample covers 2024-W01 through 2025-W52 and contains no surveillance data.

## Interface

The Gradio preview fits a shared lag for the selected predictors on ZeroGPU.
The [website](https://muhfakhruddin.github.io/bromo/products/regression-demo.html)
screens individual lags in the browser and sends the CSV to the CPU endpoint
only when the model is run.

For example, send a CSV with `Content-Type: text/csv` to
`POST /api/v2/climate?predictors=temperature,rainfall&lags=6,4&horizon=4`.
Specify one lag per predictor in the same order, from 1 to 16 weeks.
Omit the horizon for a historical fit only.

## Lag analysis and projections

For case week t and lag k, the matching climate week is t−k. The website
compares Spearman correlations on common target weeks within the chosen
calibration period. Equal observations share average ranks. The highest
eligible absolute correlation is suggested, with ties going to the shorter
lag. This exploratory screen does not measure forecast accuracy.

The regression uses the full history after dropping the first max(lags)
weeks and needs at least two more pairs than predictors. It includes an
intercept. Weekly CSV columns such as rainfall_lag_4w contain aligned inputs.
Unselected columns retain their values at t.

For h weeks after the last observation T, the fitted model uses climate
at T+h−k for each predictor. The horizon cannot exceed the shortest lag
or 12 weeks. Each projection includes source weeks, target week, coefficients,
training pair count, estimate and pointwise 95% prediction limits.
Classical inference assumes independent Gaussian errors of constant variance.
Exact fits omit inferential statistics. Estimates and limits can be negative.
Seasonality and serial dependence are not modeled. Fit scores are in-sample.

Older clients can still use `/api/v1/climate` with its original forecast-origin
convention. The two-column endpoint and health check are unchanged.

## Development

Install requirements in a Python 3.12 virtual environment. From the BROMO root,
serve the website with `python -m http.server 8371 --bind 127.0.0.1`. In another
PowerShell session set `$env:BROMO_BIND='127.0.0.1'` and
`$env:BROMO_LOCAL_PREVIEW='1'`, then run `python space/regression/app.py`.
Open [the local demo](http://127.0.0.1:8371/products/regression-demo.html).
Local execution uses CPU.

Deploy app.py, climate.py, requirements.txt, README.md and
`assets/data/climate-sample.csv` at the root of the Gradio Space.
Check the live endpoint with the optional browser test in the website QA guide.
The public API checks browser origins but does not authenticate callers.
