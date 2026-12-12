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

module.exports = { suggest };
