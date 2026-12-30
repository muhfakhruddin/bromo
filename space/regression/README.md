---
title: BROMO Regression Demo
sdk: gradio
sdk_version: 6.23.1
python_version: "3.12"
app_file: app.py
---

# BROMO Regression Demo

Supply synthetic UTF-8 CSV with the columns `x,y` and 3 to 1,000 rows
(128 KiB maximum). The demo fits a straight line and returns coefficients,
fitted values and residuals. Do not submit personal or unpublished data.

| Request | Response |
| --- | --- |
| `GET /health` | JSON service status |
| `POST /api/v1/regression` with `Content-Type: text/csv` | JSON with `rows`, `slope`, `intercept` and `csv` |

The [BROMO Space](https://huggingface.co/spaces/azharhf/bromo-regression)
serves FastAPI and Gradio together. The website posts CSV to FastAPI over
HTTPS and uses CPU for small inputs. The Gradio form on the Space runs the
same least-squares fit with PyTorch on [ZeroGPU](https://huggingface.co/docs/hub/spaces-zerogpu).
Local previews use CPU for both paths.

For a local test, install the requirements into a virtual environment. In
PowerShell, set `$env:BROMO_BIND = '127.0.0.1'` and
`$env:BROMO_LOCAL_PREVIEW = '1'`, then run `python app.py`. In a separate
terminal at the BROMO repository root, run
`python -m http.server 8371 --bind 127.0.0.1`. Open
[Regression Demo](http://127.0.0.1:8371/products/regression-demo.html).
The sample yields a slope of 2 and an intercept of 1.

To update the Space, deploy only this directory at its root. Check
`https://azharhf-bromo-regression.hf.space/health` and verify the downloaded
CSV using the GitHub Pages origin. The API rejects browser uploads from
unlisted origins. It is public and does not authenticate callers.
