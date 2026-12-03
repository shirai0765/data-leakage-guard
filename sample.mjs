const shops = ["青葉商店", "旭マーケット", "桜ストア", "水辺商会", "若葉ショップ", "朝霧商店"];
const newShops = ["すみれ商店", "小川店", "野ばら雑貨", "麦の木商会", "光彩堂", "実りストア"];
const items = ["水筒", "手帳", "マグカップ", "時計", "折り畳み傘", "手袋"];
const newItems = ["急須", "ペンケース", "財布", "ジャケット", "トートバッグ", "万年筆"];

function makeQuestion(shop, item, days, deadline, accessories) {
  return {
    text: `${shop}で買った${item}が${days}日前に届きました。付属品は${accessories ? "すべてそろっています" : "一つ足りません"}。返品できますか？`,
    policy: `${shop}の返品規約では、到着から${deadline}日以内で、付属品がすべてある場合に返品できます。`,
    expected: days <= deadline && accessories ? "可" : "不可",
    days, deadline, accessories,
  };
}

export const samplePairs = shops.map((shop, i) => {
  const standard = i < 4;
  const allowed = i % 2 === 0;
  const days = 8 + i;
  return {
    id: String(i + 1),
    skill: standard ? "期限の判定" : "付属品の判定",
    usual: makeQuestion(shop, items[i], days, days + (standard && !allowed ? -2 : 2), standard || allowed),
    fresh: makeQuestion(newShops[i], newItems[i], days + 2,
      days + 2 + (standard && allowed ? -2 : 2), standard || !allowed),
  };
});

export const sampleCorpus = samplePairs.map(({ id, usual }, i) => ({
  id: `参照例 ${id}`,
  text: `${shops[i]}から${newItems[i]}を受け取って${usual.days}日経っています。${usual.accessories ? "同梱物は全部あります" : "同梱物を一つ紛失しました"}。返送を受け付けてもらえますか？ 回答は返品${usual.expected}です。`,
}));

export function sampleVariant(pair, variant) {
  if (variant === 0) return pair.fresh;
  const stores = ["楓百貨店", "森川商会", "三日月ストア", "ともしび市場", "茜ショップ", "木立物産"];
  const i = (Number(pair.id) + variant) % stores.length;
  return makeQuestion(stores[i], newItems[(i + variant) % newItems.length],
    pair.fresh.days + variant, pair.fresh.deadline + variant, pair.fresh.accessories);
}
