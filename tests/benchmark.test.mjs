import { test } from "node:test";
import assert from "node:assert/strict";
import { canReturn, comparisons, corpus, newQuestion, score } from "../benchmark/cases.mjs";
import recorded from "../benchmark/recorded.mjs";
import { readWorkspace, summarize } from "../benchmark/workspace.mjs";

test("the two sets are balanced, and each replacement reverses the expected answer", () => {
  for (const pair of comparisons) assert.notEqual(canReturn(pair.original), canReturn(pair.fresh));
  assert.equal(comparisons.filter(pair => canReturn(pair.original)).length, comparisons.length / 2);
  assert.equal(canReturn({ days: 14, limit: 14, complete: true }), true);
  assert.equal(canReturn({ days: 14, limit: 14, complete: false }), false);
});

test("new questions preserve the decision checks and use an unseen store", () => {
  for (const pair of comparisons) {
    for (let revision = 1; revision <= 8; revision++) {
      const question = newQuestion(pair, revision);
      assert.equal(question.days - question.limit, pair.fresh.days - pair.fresh.limit);
      assert.equal(canReturn(question), canReturn(pair.fresh));
      assert.ok(!corpus.some(entry => entry.store === question.store));
      assert.ok(question.rule.includes(question.store));
    }
  }
});

test("the displayed totals and cases agree with the recorded model answers", () => {
  assert.deepEqual(recorded.cases.map(entry => entry.id), comparisons.map(pair => pair.id));
  for (const key of ["original", "fresh"]) {
    assert.deepEqual(recorded.summary[key],
      score(comparisons.map(pair => pair[key]), recorded.cases.map(item => item[key])));
  }
});

test("an imported model's answers are scored against the supplied answer key", () => {
  const original = { question: "返送できますか？", rule: "10日以内", expected: "eligible", prediction: "ineligible" };
  const fresh = { ...original, prediction: "invalid" };
  const data = { model: "Example model", corpus: [{ id: "C01", text: "10日以内なら返送できます。" }],
    pairs: [{ original, fresh }] };
  const workspace = readWorkspace(data);
  const [pair] = workspace.comparisons;
  const results = [{ original: pair.original.output, fresh: pair.fresh.output }];
  assert.deepEqual(summarize(workspace.comparisons, results, "original"), { correct: 0, invalid: 0, total: 1 });
  assert.deepEqual(summarize(workspace.comparisons, results, "fresh"), { correct: 0, invalid: 1, total: 1 });
  assert.throws(() => readWorkspace({ ...data, pairs: [{ original: { ...original, expected: "invalid" }, fresh }] }),
    /needs a valid answer/);
});
