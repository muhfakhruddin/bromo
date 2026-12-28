# BROMO

**Biomathematical Research on Modeling & Optimization**

BROMO brings together mathematical models, computational research, and publications on biological systems and their interactions with the environment.

[Visit BROMO](https://muhfakhruddin.github.io/bromo/) · [Research team](https://muhfakhruddin.github.io/bromo/about.html#team) · [Contact](https://muhfakhruddin.github.io/bromo/about.html#research-contact)

## Explore the site

| Section | Contents |
| --- | --- |
| [Research Products](https://muhfakhruddin.github.io/bromo/products.html) | Modeling approaches for dengue and pneumonia |
| [Vector-Web](https://muhfakhruddin.github.io/bromo/vector-web.html) | An interactive map and filters for demonstration reports |
| [Publications](https://muhfakhruddin.github.io/bromo/publications.html) | Studies and their connections to research products |
| [About](https://muhfakhruddin.github.io/bromo/about.html) | Research focus, collaborators, and support |

Vector-Web uses sample data. The map does not report current surveillance findings.

## Local preview

The site uses static HTML, CSS, and JavaScript. From the repository root, start a local server with Python 3.

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Open [localhost:8000](http://localhost:8000/). Edit the top-level HTML files for the main pages, `products/` for individual models, and `assets/` for shared styles, scripts, and images.

## Website checks

GitHub Actions runs [website checks](https://github.com/muhfakhruddin/bromo/actions/workflows/website.yml) on pushes and pull requests. See the [QA guide](.github/qa/README.md) for local setup and release checks.

Keep changes focused and describe how to verify them. The checks cover website behavior. Scientific changes require separate review.
