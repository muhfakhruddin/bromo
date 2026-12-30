---
title: BROMO Regression Demo
sdk: gradio
sdk_version: 6.23.1
python_version: "3.12"
app_file: app.py
---

# BROMO Regression Demo

This Space fits simple linear regression on CPU. Supply synthetic UTF-8 CSV
with the columns `x,y`. It returns coefficients and a CSV of fitted values
and residuals. The demo does not estimate disease incidence or store files.

| Request | Response |
| --- | --- |
| `GET /health` | JSON service status |
| `POST /api/v1/regression` with `Content-Type: text/csv` | JSON with `rows`, `slope`, `intercept` and `csv` |

Run this directory as a standalone Space. The Gradio SDK is required for
[ZeroGPU](https://huggingface.co/docs/hub/spaces-zerogpu). FastAPI serves the
endpoint alongside the mounted Gradio landing page. This calculation does
not request a GPU. Local compatibility does not establish hosted compatibility.

For a local test, install the requirements into a virtual environment. In
PowerShell, set `$env:BROMO_BIND = '127.0.0.1'` and
`$env:BROMO_LOCAL_PREVIEW = '1'`, then run `python app.py`. In a separate
terminal at the BROMO repository root, run
`python -m http.server 8371 --bind 127.0.0.1`. Open
[Regression Demo](http://127.0.0.1:8371/products/regression-demo.html).
The sample yields a slope of 2 and an intercept of 1.

Once the BROMO Space is available, verify `/health`, CORS and CSV processing
on its HTTPS origin. Set the demo form's `data-api` to that origin and add
the same origin to the page's `connect-src` and the matching QA expectation.
Check the GitHub Pages candidate and its downloaded CSV before publication.
