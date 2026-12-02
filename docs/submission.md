# Devpost submission draft — Data Leakage Guard

## Project title

Data Leakage Guard

## Tagline

An explainable browser tool that tells legitimate repeated observations apart from train/test data contamination.

## Demo and code

- Public demo: https://htmlpreview.github.io/?https://github.com/shirai0765/data-leakage-guard/blob/gh-pages/index.html
- Source code: https://github.com/shirai0765/data-leakage-guard

## Short description

Data Leakage Guard checks whether a train/test split is independent enough to trust. Users upload train and test CSV files or run built-in scenarios. The app detects copied rows, near-duplicate measurements, repeated entities, timeline violations, and possible target-proxy columns. Instead of treating every repeated customer as leakage, it explains when recurrence may be legitimate temporal repetition and when it is evaluation contamination.

## Inspiration

Machine-learning students often learn accuracy metrics before they learn how easily those metrics can be inflated by data leakage. Many simple leakage checks only ask whether the same ID appears in train and test. That is too strict: a customer may legitimately appear again after a prediction cutoff. The opposite mistake is also common: copied or nearly copied measurements slip into both sides and make a weak model look strong.

I wanted to build a small educational tool that makes this hidden evaluation problem visible, inspectable, and fixable.

## What it does

The app compares train and test CSV files entirely in the browser and produces an integrity report with:

- exact copied-row detection;
- all-feature collision detection;
- nearest train/test row pairs with interpretable similarity evidence;
- entity overlap analysis for customers, users, patients, accounts, or other groups;
- timeline checks that distinguish ordered repetition from interleaved or reversed entity histories;
- target-proxy screening using simple association measures;
- an overall heuristic integrity score;
- concrete recommendations for rebuilding or documenting the split.

Five sample scenarios are built in: copied rows, entity overlap, legitimate repetition, timeline violation, and a mostly clean split. These scenarios let a judge test the core distinction immediately without preparing data.

## How I built it

The prototype is a dependency-free static web app built with HTML, CSS, and vanilla JavaScript. CSV parsing, normalization, row-similarity comparison, entity grouping, timestamp analysis, target-association screening, scoring, and report rendering all run client-side.

The analyzer is covered by scenario-level regression tests executed through QuickJS. GitHub Actions runs the tests. The public demo is rendered from the public repository through htmlpreview.github.io, so no server or account setup is required.

## Technical implementation highlights

- quoted CSV parsing in the browser;
- deterministic sample scenario generation;
- normalized comparison for numeric, categorical, datetime, and missing values;
- train/test nearest-pair inspection rather than aggregate-only reporting;
- entity timeline classification as ordered, interleaved, or reversed;
- simple target-association screening using Pearson correlation, correlation ratio, and Cramér's V-style categorical association;
- no backend and no dataset upload, which keeps private data on the user's machine.

## Challenges

The hardest design problem was avoiding a false binary. Repeated entities are not automatically leakage, but they are also not automatically safe. The prototype needed to expose evidence — especially timestamps and nearest row pairs — instead of hiding behind a single score.

A second challenge was making the demo understandable quickly. I used built-in examples and plain-language explanations so a judge can see the distinction without reading a long paper or uploading sensitive data.

## Accomplishments

- Built a working public demo in a short time.
- Implemented multiple complementary leakage signals rather than only exact ID overlap.
- Created a sample scenario where repeated entities are correctly interpreted as legitimate temporal repetition.
- Added regression tests for contaminated, legitimate, reversed, and clean scenarios.
- Kept analysis private and reproducible by running everything client-side.

## What I learned

Evaluation design is part of model quality. A high validation score means little when the split policy is unclear. I also learned that explainability matters even before model training: users need to see which rows and timelines caused a warning.

## Social impact statement

Better leakage detection helps students and small teams avoid overconfident models. That matters in education, healthcare, finance, hiring, and civic technology, where false confidence can affect real people. The tool encourages transparent evaluation practices and gives learners a concrete way to inspect data independence.

## What is next

- Add chunked processing for larger CSV files.
- Support parquet through a browser-compatible parser.
- Add embedding-assisted semantic near-duplicate detection for text columns.
- Export a reproducible audit report as JSON/PDF.
- Let users define custom split policies, such as group-only, time-only, or hybrid rules.

## Screenshot plan

Include screenshots of:

1. the landing page and sample selector;
2. the high-risk copied-row report;
3. the legitimate-repetition report showing time-separated entities;
4. the suspicious row-pair evidence table.

## Optional demo video script (about 90 seconds)

1. **0:00–0:10 — problem:** “A model can look accurate because test rows secretly copy or overlap the training data. The difficult part is that not every repeated customer is leakage.”
2. **0:10–0:25 — product tour:** Open the public demo. Show the privacy note, sample-scenario buttons, and the integrity-score preview.
3. **0:25–0:45 — contamination example:** Run “Copied rows”. Show the low score, copied-row count, near-duplicate evidence, suspicious row-pair examples, and recommendations.
4. **0:45–1:05 — legitimate repetition:** Run “Legitimate repetition”. Show that repeated customers are not automatically called contamination because their train events end before the test events.
5. **1:05–1:20 — timeline violation:** Run “Timeline violation”. Show reversed/interleaved entity histories and explain why a random row split is unsafe for time-dependent behavior.
6. **1:20–1:30 — close:** “Data Leakage Guard runs entirely in the browser, so private CSVs stay local. It turns split validation into visible evidence rather than a pass/fail mystery.”

The Devpost rules do not require a video, but this script is ready if one is added.
