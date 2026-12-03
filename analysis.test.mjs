import { test } from "node:test";
import assert from "node:assert/strict";
import { describeRun, readInputs, mostSimilar } from "./analysis.mjs";
import { samplePairs, sampleVariant } from "./sample.mjs";

test("全体の正答率が同じでも、初見だけの誤答を数える", () => {
  const result = describeRun([
    { usual: { expected: "可", answer: "可" }, fresh: { expected: "不可", answer: "可" } },
    { usual: { expected: "不可", answer: null }, fresh: { expected: "可", answer: "可" } },
  ]);
  assert.deepEqual(result, { total: 2, usual: 1, fresh: 1, freshOnlyWrong: 1, usualOnlyWrong: 1, unanswered: 1 });
});

test("サンプルは正解が偏らず、新問でも判定条件を保つ", () => {
  assert.equal(samplePairs.filter(pair => pair.usual.expected === "可").length, samplePairs.length / 2);
  assert.equal(samplePairs.filter(pair => pair.fresh.expected === "可").length, samplePairs.length / 2);
  for (const pair of samplePairs) {
    assert.notEqual(pair.usual.expected, pair.fresh.expected);
    for (let revision = 1; revision <= 12; revision++) {
      const variant = sampleVariant(pair, revision);
      assert.equal(variant.expected, pair.fresh.expected);
      assert.equal(variant.deadline - variant.days, pair.fresh.deadline - pair.fresh.days);
      assert.equal(variant.accessories, pair.fresh.accessories);
      assert.notEqual(variant.text, pair.fresh.text);
    }
  }
});

test("自分の評価を読み込むときに正解と未回答を区別する", () => {
  const question = { text: "返品できますか？", policy: "返品期限は14日です。", expected: "可", answer: null };
  const input = { corpus: [{ id: "1", text: "返品期限の例" }], evaluation: {
    model: "テストモデル", cases: [{ skill: "返品期限", usual: question, fresh: question }] } };
  assert.equal(readInputs(input).cases[0].usual.answer, null);
  assert.throws(() => readInputs({ ...input, corpus: [] }), /学習例/);
  assert.throws(() => readInputs({ ...input, evaluation: { ...input.evaluation,
    cases: [{ skill: "返品期限", usual: { ...question, expected: null }, fresh: question }] } }), /正解/);
});

test("入力に最も近い学習例を返す", () => {
  const entries = [{ id: "遠い", text: "説明", vector: [0, 1] }, { id: "近い", text: "根拠", vector: [1, 0] }];
  assert.deepEqual(mostSimilar([1, 0], entries), { id: "近い", text: "根拠", similarity: 1 });
});
