const outcomes = ["可", "不可"];

function requiredText(value, key, limit = 1000) {
  if (typeof value !== "string" || !value.trim() || value.length > limit) {
    throw new Error(`${key}は1〜${limit}文字で入力してください。`);
  }
  return value.trim();
}

function list(value, key, max) {
  if (!Array.isArray(value) || value.length === 0 || value.length > max) {
    throw new Error(`${key}は1〜${max}件の配列にしてください。`);
  }
  return value;
}

function validateQuestion(question, key) {
  if (!outcomes.includes(question?.expected)) throw new Error(`${key}の正解は「可」か「不可」です。`);
  if (!outcomes.includes(question.answer) && question.answer !== null) {
    throw new Error(`${key}のモデル回答は「可」「不可」、または null です。`);
  }
  return {
    text: requiredText(question.text, `${key}の問題文`),
    policy: requiredText(question.policy, `${key}の返品規約`),
    expected: question.expected, answer: question.answer,
  };
}

export function readInputs({ corpus, evaluation } = {}) {
  return {
    model: requiredText(evaluation?.model, "モデル名", 100),
    corpus: list(corpus, "学習例", 500).map((entry, i) => ({
      id: requiredText(entry?.id, `学習例${i + 1}のID`, 100),
      text: requiredText(entry?.text, `学習例${i + 1}の文章`),
    })),
    cases: list(evaluation.cases, "評価の問題ペア", 32).map((pair, i) => ({
      id: String(i + 1),
      skill: requiredText(pair?.skill, `ペア${i + 1}で測る能力`, 100),
      usual: validateQuestion(pair.usual, `ペア${i + 1}の既存問題`),
      fresh: validateQuestion(pair.fresh, `ペア${i + 1}の初見問題`),
    })),
  };
}

export function describeRun(cases) {
  return cases.reduce((run, pair) => {
    const usual = pair.usual.answer === pair.usual.expected;
    const fresh = pair.fresh.answer === pair.fresh.expected;
    run.usual += Number(usual);
    run.fresh += Number(fresh);
    run.freshOnlyWrong += Number(usual && !fresh);
    run.usualOnlyWrong += Number(!usual && fresh);
    run.unanswered += Number(pair.usual.answer === null) + Number(pair.fresh.answer === null);
    return run;
  }, { total: cases.length, usual: 0, fresh: 0, freshOnlyWrong: 0, usualOnlyWrong: 0, unanswered: 0 });
}

export function mostSimilar(vector, entries) {
  return entries.reduce((top, entry) => {
    const similarity = vector.reduce((sum, value, i) => sum + value * entry.vector[i], 0);
    if (top && top.similarity >= similarity) return top;
    return { id: entry.id, text: entry.text, similarity };
  }, null);
}
