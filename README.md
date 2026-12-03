# Data Leakage Guard

Review a Japanese model's return-eligibility benchmark by comparing questions with similar reference examples to paired fresh questions. Inspect the original question, its closest example, the model prediction and the expected answer in one report.

## Run the demo

Run `npm ci` and `npm run demo`, then open `http://127.0.0.1:8787/`. The sample starts with a recorded Qwen run over eight synthetic pairs. You can generate a fresh variant, grade a new Qwen answer and save the case as evaluation JSON. The first live run downloads the ONNX models to the local cache.

Select **Review my evaluation** to import a JSON file with 1–500 reference examples and 1–32 question pairs. **Evaluation file format** includes a downloadable example. Provide predictions from the same model for both sets. The app computes the scores and searches for the closest reference examples locally. Imported questions and answers are processed in memory.

A static host can serve `index.html` with the sample report. Live inference and workspace import require the local Node server.

## Verification

Run `npm test` for variant generation, the score calculations and workspace validation. Run `npm run benchmark:record` to reproduce the example scores.

The sample corpus is synthetic. A similarity score or accuracy gap signals a case for review. It does not establish what an external model was trained on.
