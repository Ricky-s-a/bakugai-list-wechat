// swipe.js（左スワイプ削除の判定）の単体テスト
const { test } = require('node:test');
const assert = require('node:assert/strict');
const swipe = require('../miniprogram/utils/swipe.js');

const W = 80; // 削除ボタン幅(px)相当

test('ずれは 0〜-ボタン幅 の範囲に収まる', () => {
  assert.equal(swipe.clampX(20, W), 0);
  assert.equal(swipe.clampX(-200, W), -W);
  assert.equal(swipe.clampX(-30, W), -30);
});

test('縦移動が大きいときは縦スクロール扱い', () => {
  assert.equal(swipe.directionOf(5, 40), 'vertical');
  assert.equal(swipe.directionOf(-40, 5), 'horizontal');
  assert.equal(swipe.directionOf(3, 3), 'undecided');
});

test('半分以上左へ引いたら開く、足りなければ閉じる', () => {
  assert.equal(swipe.decideOpen({ dx: -50, dy: 0, baseX: 0, width: W, durationMs: 800 }), true);
  assert.equal(swipe.decideOpen({ dx: -20, dy: 0, baseX: 0, width: W, durationMs: 800 }), false);
});

test('速い左フリックは移動量が少なくても開く', () => {
  assert.equal(swipe.decideOpen({ dx: -35, dy: 2, baseX: 0, width: W, durationMs: 120 }), true);
});

test('開いた状態から右フリックで閉じる', () => {
  assert.equal(swipe.decideOpen({ dx: 35, dy: 0, baseX: -W, width: W, durationMs: 120 }), false);
  // ゆっくり少し戻しただけなら開いたまま
  assert.equal(swipe.decideOpen({ dx: 20, dy: 0, baseX: -W, width: W, durationMs: 800 }), true);
});

test('縦スクロールでは開閉しない', () => {
  assert.equal(swipe.decideOpen({ dx: -15, dy: 60, baseX: 0, width: W, durationMs: 200 }), null);
});
