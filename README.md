# Data Leakage Guard

ML Empowerment Build Challenge 4.0 entry: a browser-based prototype that checks whether train and test data are truly independent.

**Public demo:** https://htmlpreview.github.io/?https://github.com/shirai0765/data-leakage-guard/blob/gh-pages/index.html

## What it does

Data Leakage Guard compares a train CSV and a test CSV, then produces an explainable split-integrity report. It is designed around one distinction that naive leakage checks miss:

- **Legitimate repetition:** the same customer, patient, or account can appear again after a time cutoff.
- **Data contamination:** the same measurement, a near-copy, or an overlapping entity timeline appears on both sides and can inflate validation metrics.

The demo includes five built-in scenarios:

1. **Copied rows** — exact rows are present in both files.
2. **Entity overlap** — the same customers recur with overlapping timestamps and near-copy measurements.
3. **Legitimate repetition** — customers recur, but all train observations end before test observations begin.
4. **Timeline violation** — test observations happen before train observations for repeated entities.
5. **Mostly clean** — entities are disjoint and no strong overlap is detected.

Users can also upload their own train/test CSVs. Analysis runs locally in the browser; no file is sent to a server.

## Detection method

The checker combines several evidence types instead of issuing a binary yes/no answer:

- **Exact overlap:** complete rows that appear verbatim across train and test.
- **Feature collisions:** rows whose non-target feature values all match.
- **Near-duplicates:** closest train/test pairs using normalized numeric, categorical, and datetime values.
- **Entity overlap:** repeated people, customers, accounts, or groups using a user-selected entity column.
- **Timeline consistency:** whether repeated entities are ordered, interleaved, or reversed across the split.
- **Target-proxy review:** columns with unusually strong association with the target, which may encode outcome information.

The resulting integrity score is heuristic, not a proof. Its purpose is to make evidence visible and guide a human review before evaluation metrics are trusted.

## Why this matters

A validation set is useful only when it approximates data the model has not seen. If test answers are copied into training, a model can memorize them and appear more accurate than it will be in production. The tool is educational because it shows *why* a split is risky and what policy would make it defensible.

## Run locally

No build step or runtime dependency is required:

```bash
python3 -m http.server 8080
```

Open <http://localhost:8080>.

The app is plain HTML, CSS, and JavaScript, so it can also be deployed as a static site.

## Run tests

The tests exercise the JavaScript analysis engine through QuickJS:

```bash
python3 -m pip install -r requirements-dev.txt
python3 -m unittest tests/test_analysis.py -v
```

## Project structure

```text
index.html                  application markup
styles.css                  visual design and responsive layout
app.js                      CSV parsing, sample data, leakage analysis, rendering
assets/                     icons and web app manifest
docs/submission.md          copy-paste draft for the Devpost submission
tests/test_analysis.py      scenario-level regression tests
.github/workflows/          CI test automation
```

## Limitations

- CSV files are analyzed in memory; very large files are sampled for pair comparison.
- Near-duplicate detection is interpretable heuristic similarity, not a deep embedding model.
- Target-proxy association flags review candidates; high association alone does not prove leakage.
- The correct split policy depends on the product setting. The report explains evidence, but a human still chooses whether repeated entities are valid for the use case.
