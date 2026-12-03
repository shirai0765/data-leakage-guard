import { pipeline, env } from "@huggingface/transformers";
import { mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { canReturn, comparisons, corpus, score } from "./cases.mjs";
import { summarize } from "./workspace.mjs";

export const embeddingName = "Xenova/multilingual-e5-small";
export const evaluatorName = "onnx-community/Qwen2.5-1.5B-Instruct";
env.cacheDir = join(homedir(), ".cache", "data-leakage-guard");
env.allowLocalModels = false;
await mkdir(env.cacheDir, { recursive: true });

let extractorPromise;
let modelPromise;
let corpusVectorsPromise;

function extractor() {
  extractorPromise ??= pipeline("feature-extraction", embeddingName, { dtype: "q8" })
    .catch(error => { extractorPromise = undefined; throw error; });
  return extractorPromise;
}

function evaluator() {
  modelPromise ??= pipeline("text-generation", evaluatorName, { dtype: "q4" })
    .catch(error => { modelPromise = undefined; throw error; });
  return modelPromise;
}

export async function answer(question) {
  const generate = await evaluator();
  const messages = [
    { role: "system", content: "返品規約を判定する。返品できる場合は A、返品できない場合は B の英字1文字だけで答えてください。" },
    { role: "user", content: `規約：${question.rule}\n質問：${question.question}\nA. 返品できる\nB. 返品できない\n回答は A または B。` },
  ];
  const result = await generate(messages, { max_new_tokens: 5, do_sample: false, return_full_text: false });
  const generated = result[0].generated_text;
  const text = String(Array.isArray(generated) ? generated.at(-1).content : generated).trim();
  const choice = text.normalize("NFKC").match(/^([AB])(?=$|[^a-zA-Z])/i)?.[1]?.toUpperCase();
  return { answer: choice ? choice === "A" : null, text, expected: canReturn(question) };
}

function embedTexts(embed, texts) {
  return embed(texts, { pooling: "mean", normalize: true }).then(tensor => tensor.tolist());
}

function nearest(query, candidates) {
  let best;
  for (let i = 0; i < candidates.length; i++) {
    const similarity = query.reduce((total, value, j) => total + value * candidates[i][j], 0);
    if (!best || similarity > best.similarity) best = { index: i, similarity };
  }
  return best;
}

async function corpusVectors(embed) {
  corpusVectorsPromise ??= embedTexts(embed, corpus.map(entry => `passage: ${entry.text}`))
    .catch(error => { corpusVectorsPromise = undefined; throw error; });
  return corpusVectorsPromise;
}

export async function matchQuestion(question) {
  const embed = await extractor();
  const candidates = await corpusVectors(embed);
  const [query] = await embedTexts(embed, [`query: ${question.question}`]);
  return nearest(query, candidates);
}

export async function reviewWorkspace(workspace) {
  const embed = await extractor();
  const candidates = [];
  for (let i = 0; i < workspace.corpus.length; i += 16) {
    const batch = workspace.corpus.slice(i, i + 16);
    candidates.push(...await embedTexts(embed, batch.map(example => `passage: ${example.text}`)));
  }
  const cases = [];
  for (const pair of workspace.comparisons) {
    const [original, fresh] = await embedTexts(embed,
      [`query: ${pair.original.question}`, `query: ${pair.fresh.question}`]);
    cases.push({
      id: pair.id,
      original: pair.original.output,
      fresh: pair.fresh.output,
      originalMatch: nearest(original, candidates),
      freshMatch: nearest(fresh, candidates),
    });
  }
  return {
    evaluator: workspace.model,
    cases,
    summary: {
      original: summarize(workspace.comparisons, cases, "original"),
      fresh: summarize(workspace.comparisons, cases, "fresh"),
    },
  };
}

export async function record(onProgress = () => {}) {
  const embed = await extractor();
  const candidates = await corpusVectors(embed);
  const vectors = await embedTexts(embed,
    comparisons.flatMap(({ original, fresh }) => [`query: ${original.question}`, `query: ${fresh.question}`]));

  const cases = [];
  for (const [i, pair] of comparisons.entries()) {
    const offset = i * 2;
    cases.push({
      id: pair.id,
      original: await answer(pair.original),
      fresh: await answer(pair.fresh),
      originalMatch: nearest(vectors[offset], candidates),
      freshMatch: nearest(vectors[offset + 1], candidates),
    });
    onProgress(i + 1, comparisons.length);
  }
  return {
    evaluator: evaluatorName,
    embedding: embeddingName,
    cases,
    summary: {
      original: score(comparisons.map(pair => pair.original), cases.map(item => item.original)),
      fresh: score(comparisons.map(pair => pair.fresh), cases.map(item => item.fresh)),
    },
  };
}
