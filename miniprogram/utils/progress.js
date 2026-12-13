// 数量の進捗管理（#15）の純粋ロジック。
// quantity: 依頼数 / purchasedQuantity: 購入済み数。
// purchased フラグは「全部購入できたか」と同期させる。

function clampQuantity(n) {
  const v = parseInt(n, 10);
  return isNaN(v) || v < 1 ? 1 : v;
}

function purchasedOf(item) {
  const q = clampQuantity(item.quantity);
  const p = parseInt(item.purchasedQuantity, 10);
  if (!isNaN(p)) return Math.min(Math.max(p, 0), q);
  // 旧データ（purchasedQuantity なし）は purchased フラグから推定
  return item.purchased ? q : 0;
}

function isComplete(item) {
  return purchasedOf(item) >= clampQuantity(item.quantity);
}

// 購入済み数を delta だけ増減した更新フィールドを返す
function applyDelta(item, delta) {
  const q = clampQuantity(item.quantity);
  const p = Math.min(Math.max(purchasedOf(item) + delta, 0), q);
  return { purchasedQuantity: p, purchased: p >= q };
}

// 依頼数を変更したときの更新フィールド。
// 購入済み数は減らさない。依頼数は購入済み数より小さくできない。
function applyQuantity(item, newQuantity) {
  const p = purchasedOf(item);
  const q = Math.max(clampQuantity(newQuantity), p);
  return { quantity: q, purchasedQuantity: p, purchased: p >= q };
}

// 全部購入済み / 未購入の切り替え
function toggleAll(item) {
  const q = clampQuantity(item.quantity);
  return isComplete(item)
    ? { purchasedQuantity: 0, purchased: false }
    : { purchasedQuantity: q, purchased: true };
}

module.exports = { clampQuantity, purchasedOf, isComplete, applyDelta, applyQuantity, toggleAll };
