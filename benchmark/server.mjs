import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { extname } from "node:path";
import { comparisons, newQuestion } from "./cases.mjs";
import { readWorkspace } from "./workspace.mjs";

const root = new URL("../", import.meta.url);
const paths = new Set([
  "/index.html",
  "/benchmark/report.css", "/benchmark/report.mjs", "/benchmark/cases.mjs", "/benchmark/recorded.mjs",
  "/assets/icon-192.png", "/assets/icon-512.png", "/assets/manifest.webmanifest",
]);
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".webmanifest": "application/manifest+json",
};
const port = Number(process.env.DLG_PORT || 8787);
let active = false;

function json(response, status, body) {
  response.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  response.end(JSON.stringify(body));
}

async function jsonBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 4_000_000) throw new Error("The JSON file must be 4 MB or smaller.");
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new Error("The file is not valid JSON.");
  }
}

createServer(async (request, response) => {
  const url = new URL(request.url, `http://127.0.0.1:${port}`);
  if (url.pathname === "/api/benchmark/review" && request.method === "POST") {
    const origin = request.headers.origin;
    if (origin && origin !== `http://127.0.0.1:${port}` && origin !== `http://localhost:${port}`) {
      return json(response, 403, { error: "Use this workspace from the local preview." });
    }
    if (!request.headers["content-type"]?.startsWith("application/json")) {
      return json(response, 415, { error: "A JSON file is required." });
    }
    if (active) return json(response, 409, { error: "A model run is already active." });
    active = true;
    try {
      let workspace;
      try {
        workspace = readWorkspace(await jsonBody(request));
      } catch (error) {
        return json(response, 400, { error: error.message });
      }
      const { reviewWorkspace } = await import("./models.mjs");
      return json(response, 200, { ...workspace, report: await reviewWorkspace(workspace) });
    } catch (error) {
      console.error(error);
      return json(response, 503, { error: "The similarity model could not complete this run." });
    } finally {
      active = false;
    }
  }
  if (request.method !== "GET") return json(response, 405, { error: "Method not allowed" });
  if (url.pathname === "/api/benchmark/status") return json(response, 200, { live: true });
  if (url.pathname === "/api/benchmark/answer") {
    const entry = comparisons.find(item => String(item.id) === url.searchParams.get("case"));
    if (!entry) return json(response, 400, { error: "Unknown sample case" });
    const revision = Number(url.searchParams.get("variant") ?? "0");
    if (!Number.isInteger(revision) || revision < 0 || revision > 8) {
      return json(response, 400, { error: "Unknown question variant" });
    }
    if (active) return json(response, 409, { error: "A model run is already active" });
    active = true;
    try {
      const { answer, matchQuestion } = await import("./models.mjs");
      const question = newQuestion(entry, revision);
      const closest = await matchQuestion(question);
      return json(response, 200, { ...await answer(question), closest, variant: revision });
    } catch (error) {
      console.error(error);
      return json(response, 503, { error: "Model unavailable" });
    } finally {
      active = false;
    }
  }
  const path = url.pathname === "/" || url.pathname === "/benchmark.html" ? "/index.html" : url.pathname;
  if (!paths.has(path)) return json(response, 404, { error: "Page not found" });
  try {
    const body = await readFile(fileURLToPath(new URL(path.slice(1), root)));
    response.writeHead(200, { "content-type": types[extname(path)], "cache-control": "no-cache" });
    response.end(body);
  } catch {
    return json(response, 404, { error: "File not found" });
  }
}).listen(port, "127.0.0.1", () => console.log(`Benchmark demo: http://127.0.0.1:${port}/`));
