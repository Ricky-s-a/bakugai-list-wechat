// 左スワイプで削除ボタンを出すための判定ロジック（純粋関数）。
// dx/dy はタッチ開始からの移動量(px)、baseX は開始時点のずれ(px、開いていれば -width)。

const DELETE_WIDTH_RPX = 160; // 削除ボタンの幅。wxss の .swipe-delete と合わせる
const HORIZONTAL_MIN = 10; // これ未満の横移動はタップとして扱う
const FLICK_MIN_DX = 30; // フリックとみなす最小横移動(px)
const FLICK_MAX_MS = 300; // フリックとみなす最大時間(ms)

function clampX(x, width) {
  return Math.max(-width, Math.min(0, x));
}

// 移動中か縦スクロールか: 'horizontal' | 'vertical' | 'undecided'
function directionOf(dx, dy) {
  if (Math.abs(dx) < HORIZONTAL_MIN && Math.abs(dy) < HORIZONTAL_MIN) return 'undecided';
  return Math.abs(dx) >= Math.abs(dy) ? 'horizontal' : 'vertical';
}

// 指を離したとき開くか閉じるか。縦スクロールなら null（何もしない）
function decideOpen({ dx, dy, baseX, width, durationMs }) {
  if (directionOf(dx, dy) === 'vertical') return null;
  const x = clampX(baseX + dx, width);
  // 速いフリックは移動量が少なくても方向で決める
  if (durationMs <= FLICK_MAX_MS && Math.abs(dx) >= FLICK_MIN_DX) return dx < 0;
  return x < -width / 2;
}

module.exports = { DELETE_WIDTH_RPX, clampX, directionOf, decideOpen };
