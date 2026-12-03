import { canReturn, comparisons, corpus, newQuestion } from "./cases.mjs";

const $ = id => document.getElementById(id);
const label = value => value === null ? "No valid answer" : value ? "Eligible" : "Ineligible";
const similarity = match => match.similarity.toFixed(3);
let recorded;
let sample;
let currentPairs = comparisons;
let currentCorpus = corpus;
let isSample = true;
let canRunLocally = false;
let selected = 0;
let requestId = 0;
let variant = 0;

function showScore(key, summary) {
  const percent = 100 * summary.correct / summary.total;
  $(`${key}-score`).textContent = `${Math.round(percent * 10) / 10}%`;
  $(`${key}-bar`).style.width = `${percent}%`;
  $(`${key}-count`).textContent = `${summary.correct} of ${summary.total} correct`
    + (summary.invalid ? ` · ${summary.invalid} invalid` : "");
  return percent;
}

function formatAnswer(output, expected) {
  return `Model: ${label(output.answer)} · Expected: ${label(expected)}`;
}

function showCase() {
  const pair = currentPairs[selected];
  const result = recorded.cases[selected];
  const reference = currentCorpus[result.originalMatch.index];
  const freshReference = currentCorpus[result.freshMatch.index];
  const matchLabel = isSample ? ` · ${label(reference.answer)}` : "";
  const referenceText = `${reference.id}${matchLabel} · similarity ${similarity(result.originalMatch)}`;
  $("original-question").textContent = pair.original.question;
  $("original-rule").textContent = pair.original.rule;
  $("original-answer").textContent = formatAnswer(result.original, expected(pair.original));
  $("match-question").textContent = reference.text;
  $("match-result").textContent = referenceText;
  $("fresh-question").textContent = pair.fresh.question;
  $("fresh-rule").textContent = pair.fresh.rule;
  $("fresh-answer").textContent = formatAnswer(result.fresh, expected(pair.fresh));
  $("fresh-match").textContent = `Closest reference: ${freshReference.id} · similarity ${similarity(result.freshMatch)}`;
  variant = 0;
  $("download").disabled = false;
  $("live-status").textContent = "";
}

function expected(question) {
  return isSample ? canReturn(question) : question.expected;
}

function openSection(id, title) {
  $(id).hidden = false;
  $(title).focus();
}

async function runAgain() {
  const index = selected;
  const current = ++requestId;
  const revision = variant;
  const question = newQuestion(comparisons[index], revision);
  $("run-model").disabled = true;
  $("generate").disabled = true;
  $("live-status").textContent = "Running the model locally…";
  try {
    const response = await fetch(`/api/benchmark/answer?case=${comparisons[index].id}&variant=${revision}`, { cache: "no-store" });
    if (!response.ok) throw new Error("Model run failed");
    const result = await response.json();
    if (current === requestId && index === selected && revision === variant) {
      $("fresh-answer").textContent = formatAnswer(result, canReturn(question));
      $("fresh-match").textContent = `Closest reference: ${corpus[result.closest.index].id} · similarity ${similarity(result.closest)}`;
      $("download").disabled = false;
      $("live-status").textContent = `New run complete · Raw response: ${result.text || "(empty)"}`;
    }
  } catch {
    if (current === requestId && index === selected) {
      $("live-status").textContent = "The live run failed. Try running the model again.";
    }
  } finally {
    if (current === requestId) {
      $("run-model").disabled = false;
      $("generate").disabled = false;
    }
  }
}

async function generateQuestion() {
  variant = variant % 8 + 1;
  const question = newQuestion(comparisons[selected], variant);
  $("fresh-question").textContent = question.question;
  $("fresh-rule").textContent = question.rule;
  $("fresh-answer").textContent = `Expected: ${label(canReturn(question))} · Awaiting model`;
  $("fresh-match").textContent = "Checking similarity to the reference corpus…";
  $("download").disabled = true;
  await runAgain();
}

function downloadCase() {
  const pair = currentPairs[selected];
  const fresh = isSample ? newQuestion(pair, variant) : pair.fresh;
  const data = { id: `return-eval-${pair.id}-${variant}`, split: "evaluation", prompt: fresh.question, rule: fresh.rule,
    expected: expected(fresh) ? "eligible" : "ineligible" };
  downloadJson(data, `${data.id}.json`);
}

function downloadJson(data, fileName) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2) + "\n"], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function setReport(result, pairs, examples, sampleMode) {
  requestId++;
  selected = 0;
  recorded = result;
  currentPairs = pairs;
  currentCorpus = examples;
  isSample = sampleMode;
  $("evidence").hidden = true;
  $("retest").hidden = true;
  $("reveal").setAttribute("aria-expanded", "false");
  $("run-model").hidden = !sampleMode || !canRunLocally;
  $("generate").hidden = !sampleMode || !canRunLocally;
  $("run-model").disabled = false;
  $("generate").disabled = false;
  $("sample").hidden = sampleMode;
  $("sample-method").hidden = !sampleMode;
  $("workspace-method").hidden = sampleMode;
  $("workspace-mode").textContent = sampleMode ? "Sample · Japanese return eligibility"
    : `Your evaluation · ${pairs.length} pairs · ${examples.length} reference examples`;
  $("finding-note").textContent = sampleMode
    ? "Use the comparison to select cases for review. The sample uses synthetic reference data."
    : "Review the cited examples and check that each pair tests the same skill at comparable difficulty.";
  $("comparison-note").textContent = sampleMode
    ? "Each pair checks the return deadline and whether all accessories are present."
    : "Compare your original question with the nearest example in your reference data.";
  $("fresh-note").textContent = sampleMode
    ? "Same checks, with a different store, item and expected answer."
    : "The expected answer and model prediction come from your file.";
  const original = showScore("original", recorded.summary.original);
  const fresh = showScore("fresh", recorded.summary.fresh);
  const gap = Math.round((fresh - original) * 10) / 10;
  $("difference").textContent = gap === 0
    ? "Both sets scored the same in this run."
    : `Fresh questions scored ${Math.abs(gap)} points ${gap < 0 ? "lower" : "higher"}.`;
  $("record-status").textContent = sampleMode
    ? `Measured with ${recorded.evaluator.split("/").at(-1)} · Synthetic examples`
    : `Imported model: ${recorded.evaluator}`;
  $("case-select").replaceChildren();
  for (const [index, pair] of pairs.entries()) {
    const option = new Option(`Case ${pair.id}`, String(index));
    $("case-select").add(option);
  }
  $("inspect").disabled = false;
  showCase();
}

function downloadTemplate() {
  const asLabel = value => value === null ? "invalid" : value ? "eligible" : "ineligible";
  const pack = (item, prediction) => ({ question: item.question, rule: item.rule,
    expected: asLabel(canReturn(item)), prediction: asLabel(prediction.answer) });
  const data = {
    model: sample.evaluator,
    corpus: corpus.map(({ id, text }) => ({ id, text })),
    pairs: comparisons.map((pair, i) => ({
      original: pack(pair.original, sample.cases[i].original),
      fresh: pack(pair.fresh, sample.cases[i].fresh),
    })),
  };
  downloadJson(data, "evaluation-workspace-example.json");
}

async function importWorkspace(file) {
  $("import").disabled = true;
  $("workspace-status").textContent = "Searching your examples locally…";
  try {
    if (file.size > 4_000_000) throw new Error("The JSON file must be 4 MB or smaller.");
    const response = await fetch("/api/benchmark/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: await file.text(),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    setReport(data.report, data.comparisons, data.corpus, false);
    $("workspace-status").textContent = "Your evaluation is ready.";
  } catch (error) {
    $("workspace-status").textContent = error.message;
  } finally {
    $("import").disabled = false;
  }
}

async function start() {
  sample = (await import("./recorded.mjs")).default;
  $("case-select").addEventListener("change", event => {
    selected = Number(event.target.value);
    showCase();
  });
  $("inspect").addEventListener("click", () => openSection("evidence", "evidence-title"));
  $("reveal").addEventListener("click", () => {
    $("reveal").setAttribute("aria-expanded", "true");
    openSection("retest", "retest-title");
  });
  $("run-model").addEventListener("click", runAgain);
  $("generate").addEventListener("click", generateQuestion);
  $("download").addEventListener("click", downloadCase);
  $("import").addEventListener("click", () => $("workspace-file").click());
  $("workspace-file").addEventListener("change", event => {
    const file = event.target.files[0];
    event.target.value = "";
    if (file) void importWorkspace(file);
  });
  $("template").addEventListener("click", downloadTemplate);
  $("sample").addEventListener("click", () => {
    setReport(sample, comparisons, corpus, true);
    $("workspace-status").textContent = "";
  });
  setReport(sample, comparisons, corpus, true);
  try {
    const response = await fetch("/api/benchmark/status", { cache: "no-store" });
    if (response.ok && (await response.json()).live === true) {
      canRunLocally = true;
      $("run-model").hidden = false;
      $("generate").hidden = false;
      $("import").hidden = false;
      $("upload-details").hidden = false;
    }
  } catch {
    // The static preview uses the measured run without a local inference server.
  }
}

start().catch(() => { $("record-status").textContent = "The benchmark run could not be loaded."; });
