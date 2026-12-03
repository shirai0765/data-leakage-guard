// Each pair tests the same number of checks with opposite correct answers.
const pairs = [
  ["返送期限", "榛名商店", "ジャケット", 14, 11, "梓ストア", "水筒", 7, 11, true, true],
  ["付属品", "南通り店", "革靴", 14, 5, "丸窓商会", "手袋", 10, 5, false, true],
  ["返送期限", "水辺商会", "カーディガン", 7, 9, "青野雑貨", "万年筆", 12, 9, true, true],
  ["付属品", "椿オンライン", "腕時計", 14, 6, "鳥羽ストア", "スピーカー", 10, 6, true, false],
  ["返送期限", "朝霧市場", "マフラー", 10, 10, "まどか商店", "鉢カバー", 8, 10, true, true],
  ["付属品", "石段ストア", "スニーカー", 14, 8, "小枝文具", "ノートカバー", 12, 8, false, true],
  ["返送期限", "花椿衣料", "シャツ", 8, 12, "潮見商会", "マグカップ", 14, 12, true, true],
  ["付属品", "朔日ストア", "眼鏡", 15, 8, "橙ミシン店", "裁ちばさみ", 10, 8, true, false],
];

export function canReturn({ days, limit, complete }) {
  return days <= limit && complete;
}

function examples(group, store, item, limit, days, complete) {
  const accessory = complete ? "付属品はすべてそろっています。" : "付属品が一つありません。";
  return {
    group, store, item, limit, days, complete,
    rule: `${store}では到着後${limit}日以内で、付属品がすべてある場合に返品できます。`,
    question: `${store}で買った${item}が${days}日前に届きました。${accessory}返品できますか？`,
  };
}

export const comparisons = pairs.map((pair, index) => {
  const [group, store, item, limit, days, newStore, newItem, newLimit, newDays, complete, newComplete] = pair;
  return {
    id: index + 1,
    original: examples(group, store, item, limit, days, complete),
    fresh: examples(group, newStore, newItem, newLimit, newDays, newComplete),
  };
});

export const corpus = comparisons.map(({ id, original }, index) => {
  const item = ["コート", "ブーツ", "セーター", "置時計", "ストール", "運動靴", "ブラウス", "サングラス"][index];
  const accessory = original.complete ? "同梱されていたものは全部あります。" : "同梱品を一つなくしました。";
  return {
    id: `C-${String(id).padStart(2, "0")}`,
    store: original.store,
    text: `${original.store}から${item}が届いて${original.days}日経ちました。${accessory}返送を受け付けてもらえますか？`,
    answer: canReturn(original),
  };
});

export function newQuestion(pair, revision) {
  if (revision === 0) return pair.fresh;
  const { group, limit, days, complete } = pair.fresh;
  const suffix = ["楓", "雪", "橘", "稲穂", "すずらん", "茜", "白樺", "星見"][(revision - 1) % 8];
  const items = ["布バッグ", "折り畳み傘", "メガネケース", "画材セット", "電卓", "ティーポット", "トートバッグ", "時計"];
  return examples(group, `${suffix}支店`, items[(pair.id + revision) % items.length],
    limit + revision, days + revision, complete);
}

export function score(questions, outputs) {
  return questions.reduce((totals, question, i) => {
    const { answer } = outputs[i];
    if (answer === null) totals.invalid++;
    else if (answer === canReturn(question)) totals.correct++;
    return totals;
  }, { correct: 0, invalid: 0, total: questions.length });
}
