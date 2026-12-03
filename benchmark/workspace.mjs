const labels = new Map([["eligible", true], ["ineligible", false], ["invalid", null]]);

function readText(value, name, maximum) {
  if (typeof value !== "string" || !value.trim() || value.length > maximum) {
    throw new Error(`${name} must contain 1–${maximum} characters.`);
  }
  return value.trim();
}

function readLabel(value, name) {
  if (!labels.has(value)) throw new Error(`${name} must be eligible, ineligible or invalid.`);
  return labels.get(value);
}

function readQuestion(input, name) {
  const expected = readLabel(input?.expected, `${name}.expected`);
  if (expected === null) throw new Error(`${name}.expected needs a valid answer.`);
  return {
    question: readText(input?.question, `${name}.question`, 1000),
    rule: readText(input?.rule, `${name}.rule`, 1000),
    expected,
    output: { answer: readLabel(input?.prediction, `${name}.prediction`) },
  };
}

export function readWorkspace(input) {
  const model = readText(input?.model, "model", 100);
  if (!Array.isArray(input?.corpus) || input.corpus.length < 1 || input.corpus.length > 500) {
    throw new Error("corpus must contain 1–500 learning examples.");
  }
  if (!Array.isArray(input.pairs) || input.pairs.length < 1 || input.pairs.length > 32) {
    throw new Error("pairs must contain 1–32 matched question pairs.");
  }
  const corpus = input.corpus.map((example, index) => ({
    id: readText(example?.id, `corpus[${index}].id`, 100),
    text: readText(example?.text, `corpus[${index}].text`, 1000),
  }));
  return {
    model, corpus,
    comparisons: input.pairs.map((pair, index) => ({
      id: index + 1,
      original: readQuestion(pair?.original, `pairs[${index}].original`),
      fresh: readQuestion(pair?.fresh, `pairs[${index}].fresh`),
    })),
  };
}

export function summarize(comparisons, results, key) {
  return results.reduce((total, result, index) => {
    const predicted = result[key].answer;
    if (predicted === null) total.invalid++;
    else if (predicted === comparisons[index][key].expected) total.correct++;
    return total;
  }, { correct: 0, invalid: 0, total: results.length });
}
