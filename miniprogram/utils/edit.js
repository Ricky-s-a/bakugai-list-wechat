// 編集シートの差分保存（#69）の純粋ロジック。
// シートを開いている間に他者が変えたフィールドを、開いた時点の
// 古い値で上書きしないよう、ユーザーが実際に変えたフィールドだけを返す。
// original / edited はどちらも保存形式に正規化済みの値
// （数量は数値、価格は数値または null、文字列は trim 済み）で渡す。

const EDIT_FIELDS = [
  'name', 'quantity', 'purchasedQuantity', 'memo', 'recipient',
  'requestedPrice', 'purchasedPrice', 'photo'
];

function buildEditPatch(original, edited) {
  const patch = {};
  EDIT_FIELDS.forEach(field => {
    if (edited[field] !== original[field]) patch[field] = edited[field];
  });
  // purchased フラグは数量か購入済み数が変わったときだけ追随させる。
  // どちらも変えていないなら、他者の変更で決まった状態を上書きしない。
  if ('quantity' in patch || 'purchasedQuantity' in patch) {
    patch.purchased = edited.purchasedQuantity >= edited.quantity;
  }
  return patch;
}

module.exports = { EDIT_FIELDS, buildEditPatch };
