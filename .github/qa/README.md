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

## Releases

Review the diff and test results before merging. GitHub Pages publishes from
`main` independently of QA. Verify the affected pages after deployment.

If QA fails on a push by the repository owner, the workflow opens one issue
per run. Warnings alone do not open issues. Reproduce failures locally for details.
