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

The Gradio form runs the least-squares fit on ZeroGPU. The website uses the CPU
endpoint `POST /api/v1/climate?predictors=temperature,rainfall,humidity,sunshine` with
`Content-Type: text/csv`. Select a subset by changing the comma-separated list.
The JSON response includes the weekly series, fitted values, residuals, coefficients,
classical standard errors, two-sided p-values, 95% confidence intervals and fit
metrics. The `csv` field holds the weekly download. The original two-column
`POST /api/v1/regression` and `GET /health` remain available.

The fit includes an intercept and needs at least two more weeks than predictors.
Perfect fits omit inferential statistics. Classical inference assumes independent
normal errors with constant variance. Counts may yield negative fitted values.
The website accepts optional lags in predictor order, for example
`?predictors=temperature,rainfall&lags=0,2`. Each integer from 0 to 12
counts weeks back from t. The fit skips the first max(lags) rows. The
scatter plot and weekly CSV use aligned values. Shifted CSV columns carry
a suffix such as rainfall_lag_2w. Unselected columns retain the original
values at t. Omitting lags preserves the same-week fit used by Gradio.
## Direct weekly projections

Append `&horizon=4` to request weeks 1 through 4. The default is zero
(historical fit only). The maximum horizon is 12. Each step h fits a
separate least-squares regression of cases at t+h on climate at t−lag.
For N weeks and longest lag L, the training set has N−L−h pairs. It must
contain at least two more pairs than predictors. Each projection uses
climate at the final observed week minus each selected lag. No future
climate observations or predicted counts enter the inputs.

Each forecast item contains the target ISO week, horizon, training row count,
estimate, coefficients and pointwise 95% prediction limits (null for exact
fits). The classical intervals assume independent Gaussian errors of constant
variance. The demo does not adjust for seasonality or serial dependence.
Historical fit scores are in-sample. Forecast accuracy has not been evaluated.
The Gradio preview remains a same-week fit.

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
