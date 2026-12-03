import { pipeline, env } from "@huggingface/transformers";
import { homedir } from "node:os";
import { join } from "node:path";
import { mostSimilar, describeRun } from "./analysis.mjs";

env.cacheDir = join(homedir(), ".cache", "data-leakage-guard");
env.allowLocalModels = false;
const qwen = "onnx-community/Qwen2.5-1.5B-Instruct";
const e5 = "Xenova/multilingual-e5-small";
let textModel;
let embeddingModel;

async function vectors(texts, prefix) {
  embeddingModel ??= pipeline("feature-extraction", e5, { dtype: "q8" }).catch(error => {
    embeddingModel = undefined;
    throw error;
  });
  const embed = await embeddingModel;
  return (await embed(texts.map(text => `${prefix}: ${text}`), { pooling: "mean", normalize: true })).tolist();
}

export async function buildReference(corpus) {
  const entries = [];
  for (let offset = 0; offset < corpus.length; offset += 12) {
    const batch = corpus.slice(offset, offset + 12);
    const encoded = await vectors(batch.map(entry => entry.text), "passage");
    entries.push(...batch.map((entry, i) => ({ ...entry, vector: encoded[i] })));
  }
  return entries;
}

export async function runQuestion(question, reference, usePrediction) {
  const [query] = await vectors([question.text], "query");
  const closest = mostSimilar(query, reference);
  if (usePrediction) return { ...question, closest };
  textModel ??= pipeline("text-generation", qwen, { dtype: "q4" }).catch(error => {
    textModel = undefined;
    throw error;
  });
  const generate = await textModel;
  const messages = [
    { role: "system", content: "返品の期限と付属品の両方を照合します。両方の条件を満たす場合だけ返品可です。A は返品可、B は返品不可。英字一文字で答えてください。" },
    { role: "user", content: "規約：到着後9日以内、付属品完備。質問：到着から11日、付属品完備。返品可能？" },
    { role: "assistant", content: "B" },
    { role: "user", content: "規約：到着後16日以内、付属品完備。質問：到着から7日、付属品完備。返品可能？" },
    { role: "assistant", content: "A" },
    { role: "user", content: `規約：${question.policy}\n質問：${question.text}\n回答は A または B。` },
  ];
  const [generated] = await generate(messages, { do_sample: false, max_new_tokens: 4, return_full_text: false });
  const content = generated.generated_text;
  const raw = (Array.isArray(content) ? content.at(-1).content : String(content)).trim();
  const choice = raw.normalize("NFKC").match(/^([AB])(?=$|[^a-z])/i)?.[1]?.toUpperCase();
  const answer = choice === "A" ? "可" : choice === "B" ? "不可" : null;
  return { ...question, closest, raw, answer };
}

export async function makeReport({ cases, corpus, model }, usePrediction, onPair = () => {}) {
  const reference = await buildReference(corpus);
  const results = [];
  for (const pair of cases) {
    const usual = await runQuestion(pair.usual, reference, usePrediction);
    const fresh = await runQuestion(pair.fresh, reference, usePrediction);
    results.push({ id: pair.id, skill: pair.skill, usual, fresh });
    onPair(pair.id);
  }
  return { model: usePrediction ? model : qwen.split("/").at(-1), cases: results, summary: describeRun(results) };
}
