import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { readInputs } from "./analysis.mjs";
import { sampleCorpus, samplePairs, sampleVariant } from "./sample.mjs";

const port = Number(process.env.BENCHMARK_PORT ?? 8787);
const files = new Map([
  ["/", ["index.html", "text/html"]],
  ["/index.html", ["index.html", "text/html"]],
  ["/style.css", ["style.css", "text/css"]],
  ["/screen.mjs", ["screen.mjs", "text/javascript"]],
  ["/sample-report.json", ["sample-report.json", "application/json"]],
]);
let running = false;
let sampleReference;

function send(response, status, data) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  response.end(JSON.stringify(data));
}

async function payload(request) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > 4_000_000) throw new Error("ファイルの合計は4 MB以内にしてください。");
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new Error("JSONを読み込めませんでした。サンプルの形式を確認してください。");
  }
}

async function exclusive(response, operation) {
  if (running) return send(response, 409, { error: "別の分析を実行中です。少し待ってからお試しください。" });
  running = true;
  try {
    send(response, 200, await operation());
  } catch (error) {
    console.error(error);
    send(response, 503, { error: "モデルの実行に失敗しました。時間をおいて再度お試しください。" });
  } finally {
    running = false;
  }
}

createServer(async (request, response) => {
  const url = new URL(request.url, `http://127.0.0.1:${port}`);
  if (url.pathname === "/api/review" && request.method === "POST") {
    if (request.headers.origin && request.headers.origin !== `http://127.0.0.1:${port}`
      && request.headers.origin !== `http://localhost:${port}`) {
      return send(response, 403, { error: "このPCで開いた画面から実行してください。" });
    }
    if (request.headers["content-type"]?.split(";")[0] !== "application/json") {
      return send(response, 415, { error: "JSON形式で読み込んでください。" });
    }
    let inputs;
    try {
      inputs = readInputs(await payload(request));
    } catch (error) {
      return send(response, 400, { error: error.message });
    }
    return exclusive(response, async () => (await import("./inference.mjs")).makeReport(inputs, true));
  }
  if (request.method !== "GET") return send(response, 405, { error: "利用できない操作です。" });
  if (url.pathname === "/api/status") return send(response, 200, { live: true });
  if (url.pathname === "/api/sample-corpus") return send(response, 200, sampleCorpus);
  if (url.pathname === "/api/question") {
    const pair = samplePairs.find(row => row.id === url.searchParams.get("case"));
    const variant = Number(url.searchParams.get("revision"));
    if (!pair || !Number.isInteger(variant) || variant < 1 || variant > 12) {
      return send(response, 400, { error: "問題の番号を確認してください。" });
    }
    return exclusive(response, async () => {
      const { runQuestion, buildReference } = await import("./inference.mjs");
      sampleReference ??= await buildReference(sampleCorpus);
      return runQuestion(sampleVariant(pair, variant), sampleReference, false);
    });
  }
  const file = files.get(url.pathname);
  if (!file) return send(response, 404, { error: "ページが見つかりません。" });
  try {
    const content = await readFile(new URL(file[0], import.meta.url));
    response.writeHead(200, { "content-type": `${file[1]}; charset=utf-8`, "cache-control": "no-cache" });
    response.end(content);
  } catch {
    return send(response, 404, { error: "ファイルが見つかりません。" });
  }
}).listen(port, "127.0.0.1", () => console.log(`確認用 http://127.0.0.1:${port}/`));
