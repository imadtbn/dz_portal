# Sitemap generation and validation

The sitemap generator and validator share one HTML parser dependency: `beautifulsoup4`.

## Requirements

- Python 3.10 or newer
- Dependencies from the repository root `requirements.txt`

## Reproducible local run

From the repository root, create/activate a virtual environment if desired, then run:

```bash
python -m pip install -r requirements.txt
python scripts/validate_indexing_files.py
python scripts/rebuild_indexing_files.py
python scripts/validate_indexing_files.py
```

The first validation checks the committed `sitemap.xml` before regeneration. The generator then rebuilds the sitemap from canonical, indexable HTML pages and published SNTF trip records. The final validation checks the generated sitemap, URL uniqueness, canonical coverage, query URL policy, robots directives, and video metadata.

On systems where `python` points to Python 2 or is unavailable, use `python3` in all commands. The Node compatibility entry point `node generate-sitemap.js` also requires Python 3 and the installed requirements.

## Continuous integration

The lightweight `Indexing validation` workflow runs the same dependency installation and validation sequence for pull requests, pushes to `main`, and manual dispatch. It does not run browser tests or modify the repository remotely; generation occurs only in the runner's temporary checkout.
