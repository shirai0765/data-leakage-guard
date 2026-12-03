const byId = id => document.getElementById(id);
const say = (id, value) => { byId(id).textContent = value; };
let sample;
let report;
let isSample = true;
let live = false;
let currentIndex = 0;
let revision = 0;
let currentFresh;
let session = 0;

async function receive(url, options) {
  const response = await fetch(url, options);
  if (!response.headers.get("content-type")?.includes("application/json")) throw new Error("結果を読み込めませんでした。");
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "操作に失敗しました。");
  return result;
}

function setScore(id, correct, total) {
  const percent = 100 * correct / total;
  say(`${id}-pct`, `${Math.round(percent * 10) / 10}%`);
  say(`${id}-count`, `${total}問中 ${correct}問正解`);
  byId(`${id}-meter`).style.width = `${percent}%`;
  return percent;
}

function answers(id, result) {
  say(id, `モデルの回答 ${result.answer ?? "判定不能"}　／　正解 ${result.expected}`);
  byId(id).dataset.incorrect = String(result.answer !== result.expected);
}

function matchMeta(match) {
  return `${match.id}　／　文章の類似度 ${match.similarity.toFixed(3)}`;
}

function renderFresh(result) {
  currentFresh = result;
  say("fresh-question", result.text);
  say("fresh-policy", result.policy);
  answers("fresh-answer", result);
  say("fresh-reference-text", result.closest.text);
  say("fresh-reference-meta", matchMeta(result.closest));
}

function renderPair() {
  const pair = report.cases[currentIndex];
  revision = 0;
  say("inference-status", "");
  say("skill", `測る力：${pair.skill}`);
  say("usual-question", pair.usual.text);
  say("usual-policy", pair.usual.policy);
  answers("usual-answer", pair.usual);
  say("reference-text", pair.usual.closest.text);
  say("reference-meta", matchMeta(pair.usual.closest));
  renderFresh(pair.fresh);
}

function showReport(data, sampleMode) {
  session++;
  report = data;
  isSample = sampleMode;
  byId("summary").hidden = false;
  byId("cases").hidden = true;
  byId("fresh").hidden = true;
  byId("reveal").setAttribute("aria-expanded", "false");
  byId("generate").hidden = !live || !sampleMode;
  byId("generate").disabled = false;
  byId("export").disabled = false;
  say("source", `${data.model}　／　${sampleMode ? "合成データによる実測" : "読み込んだ回答の集計"}`);
  say("fresh-caption", sampleMode
    ? "返品期限と付属品を確認する能力を、別の条件で測ります。"
    : "入力された初見問題の回答と正解を表示します。");
  const stats = data.summary;
  const usual = setScore("usual", stats.usual, stats.total);
  const fresh = setScore("fresh", stats.fresh, stats.total);
  const gap = Math.round((fresh - usual) * 10) / 10;
  const overall = gap === 0 ? "全体の正答率は同じです。" : `初見の正答率は ${Math.abs(gap)}ポイント${gap < 0 ? "低い" : "高い"}結果でした。`;
  const invalid = stats.unanswered ? ` 判定不能の回答は${stats.unanswered}件です。` : "";
  say("delta", `${overall} 初見の問題だけで誤答したペアは${stats.freshOnlyWrong}件です。${invalid}`);
  const select = byId("case-list");
  select.replaceChildren(...data.cases.map((item, index) => new Option(
    `問題 ${item.id}・${item.skill}${item.usual.answer === item.usual.expected && item.fresh.answer !== item.fresh.expected ? "（初見のみ誤答）" : ""}`,
    String(index))));
  const example = data.cases.findIndex(pair => pair.usual.answer === pair.usual.expected && pair.fresh.answer !== pair.fresh.expected);
  currentIndex = Math.max(0, example);
  select.value = String(currentIndex);
  renderPair();
  byId("inspect").disabled = false;
}

function switchMode(own) {
  session++;
  byId("use-own").setAttribute("aria-pressed", String(own));
  byId("use-sample").setAttribute("aria-pressed", String(!own));
  byId("input-form").hidden = !own;
  if (!own && sample) showReport(sample, true);
  if (own) {
    for (const id of ["summary", "cases", "fresh"]) byId(id).hidden = true;
    say("input-status", "");
  }
}

function show(id, heading) {
  byId(id).hidden = false;
  byId(heading).focus();
}

function saveJson(data, filename) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2) + "\n"], { type: "application/json" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 750);
}

byId("use-sample").addEventListener("click", () => switchMode(false));
byId("use-own").addEventListener("click", () => switchMode(true));
byId("inspect").addEventListener("click", () => show("cases", "cases-title"));
byId("reveal").addEventListener("click", () => {
  byId("reveal").setAttribute("aria-expanded", "true");
  show("fresh", "fresh-title");
});
byId("case-list").addEventListener("change", event => {
  session++;
  currentIndex = Number(event.target.value);
  byId("generate").disabled = false;
  byId("export").disabled = false;
  renderPair();
});
byId("input-form").addEventListener("submit", async event => {
  event.preventDefault();
  const request = ++session;
  const corpusFile = byId("corpus-file").files[0];
  const evaluationFile = byId("eval-file").files[0];
  if (!corpusFile || !evaluationFile) return;
  byId("analyze").disabled = true;
  say("input-status", "類似する学習例をこのPCで検索しています…");
  try {
    if (corpusFile.size + evaluationFile.size > 4_000_000) throw new Error("ファイルの合計は4 MB以内にしてください。");
    let corpus, evaluation;
    try {
      corpus = JSON.parse(await corpusFile.text());
      evaluation = JSON.parse(await evaluationFile.text());
    } catch {
      throw new Error("JSONの形式を確認してください。");
    }
    const result = await receive("/api/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ corpus, evaluation }),
    });
    if (request === session) {
      showReport(result, false);
      say("input-status", "比較結果を表示しました。");
    }
  } catch (error) {
    if (request === session) say("input-status", error.message);
  } finally {
    byId("analyze").disabled = false;
  }
});
byId("generate").addEventListener("click", async () => {
  if (!isSample) return;
  const request = ++session;
  const pair = report.cases[currentIndex];
  const next = revision % 12 + 1;
  byId("generate").disabled = true;
  byId("export").disabled = true;
  say("inference-status", "新問を作り、モデルに回答させています…");
  try {
    const result = await receive(`/api/question?case=${pair.id}&revision=${next}`);
    if (request === session) {
      revision = next;
      renderFresh(result);
      say("inference-status", "新問の生成・学習例の検索・採点が完了しました。");
    }
  } catch (error) {
    if (request === session) say("inference-status", error.message);
  } finally {
    if (request === session) {
      byId("generate").disabled = false;
      byId("export").disabled = false;
    }
  }
});
byId("export").addEventListener("click", () => {
  const { text, policy, expected } = currentFresh;
  const id = report.cases[currentIndex].id;
  saveJson({ purpose: "評価用", text, policy, expected }, `evaluation-${id}-${revision}.json`);
});
byId("corpus-template").addEventListener("click", async () => {
  const button = byId("corpus-template");
  button.disabled = true;
  try {
    const corpus = await receive("/api/sample-corpus");
    saveJson(corpus, "sample-corpus.json");
    say("input-status", "学習例のJSONを保存しました。");
  } catch (error) {
    say("input-status", error.message);
  } finally {
    button.disabled = false;
  }
});
byId("eval-template").addEventListener("click", () => {
  if (!sample) return;
  const short = ({ text, policy, expected, answer }) => ({ text, policy, expected, answer });
  const cases = sample.cases.map(({ skill, usual, fresh }) => ({ skill, usual: short(usual), fresh: short(fresh) }));
  saveJson({ model: sample.model, cases }, "sample-evaluation.json");
  say("input-status", "評価結果のJSONを保存しました。");
});

try {
  sample = await receive("./sample-report.json");
  try {
    live = (await receive("/api/status")).live;
  } catch {
    // 静的な配布版にはモデルを実行するサーバーがない。
  }
  byId("use-own").hidden = !live;
  showReport(sample, true);
} catch (error) {
  say("source", error.message);
}
