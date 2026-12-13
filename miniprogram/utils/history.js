// 過去の記入履歴からの入力サポート（#16）の純粋ロジック。
// 同じ方向の過去項目（購入済み含む）から、入力中の文字列に合う候補を返す。

function suggest(items, direction, query, limit) {
  const q = (query || '').trim().toLowerCase();
  if (!q) return [];
  const max = limit || 5;
  const seen = new Set();
  const out = [];
  // 新しい順に見る（createdAt がなければ配列の後ろを新しいとみなす）
  const sorted = items.slice().sort(
    (a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  for (const item of sorted) {
    if (item.direction !== direction) continue;
    const name = item.name || '';
    if (!name.toLowerCase().includes(q)) continue;
    if (name.toLowerCase() === q) continue;
    if (seen.has(name)) continue;
    seen.add(name);
    out.push({
      name,
      memo: item.memo || '',
      requestedPrice: item.requestedPrice == null ? null : item.requestedPrice
    });
    if (out.length >= max) break;
  }
  return out;
}

// 入力画面のドロップリスト（#38）の選択肢を作る。
// 常用清单を先に、続けて過去の記入履歴（新しい順・重複なし）を並べる。
// 常用清单にある商品が履歴にもあれば、最新のメモを引き継ぐ。
function pickerOptions(items, direction, defaultItems) {
  const sorted = (items || []).slice().sort(
    (a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const latestByName = new Map();
  for (const item of sorted) {
    if (item.direction !== direction) continue;
    const name = item.name || '';
    if (!name || latestByName.has(name)) continue;
    latestByName.set(name, {
      name,
      memo: item.memo || '',
      requestedPrice: item.requestedPrice == null ? null : item.requestedPrice
    });
  }
  const options = [];
  const seen = new Set();
  for (const name of defaultItems || []) {
    if (!name || seen.has(name)) continue;
    seen.add(name);
    const fromHistory = latestByName.get(name);
    options.push({
      name,
      memo: fromHistory ? fromHistory.memo : '',
      source: 'default',
      label: '常用 · ' + name
    });
  }
  for (const entry of latestByName.values()) {
    if (seen.has(entry.name)) continue;
    seen.add(entry.name);
    options.push({
      name: entry.name,
      memo: entry.memo,
      source: 'history',
      label: '以前买过 · ' + entry.name
    });
  }
  return options;
}

module.exports = { suggest, pickerOptions };
