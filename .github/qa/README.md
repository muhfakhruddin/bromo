# Website QA

GitHub Actions checks each push and pull request in Chrome. It tests navigation,
internal links, page layout, accessibility, and the Vector-Web demo.

## Local checks

Use Node.js 22, Git, and Chrome. Run from the repository root.

```sh
cd .github/qa
npm ci --ignore-scripts --no-fund --no-audit
npm test
```

The tests use tracked HTML files and assets from the working tree. External
requests are blocked. Leaflet loads locally. Check live map tiles and external
links separately.

The regression check uses an offline response by default. To test the live
BROMO Space, set `BROMO_TEST_SPACE=1` for the test process. Chrome loads the
local candidate under the GitHub Pages origin and sends only the fixed
104-week synthetic CSV to the Space. The check covers chart controls,
coefficient estimates and both weekly and summary CSV downloads.

## Releases

Review the diff and test results before merging. GitHub Pages publishes from
`main` independently of QA. Verify the affected pages after deployment.

If QA fails on a push by the repository owner, the workflow opens one issue
per run. Warnings alone do not open issues. Reproduce failures locally for details.
