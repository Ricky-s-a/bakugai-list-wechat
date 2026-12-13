// history.js（#16 履歴サポート）の単体テスト
const { test } = require('node:test');
const assert = require('node:assert/strict');
const history = require('../miniprogram/utils/history.js');

const items = [
  { direction: 'jp2cn', name: 'DHC Q10', memo: '', requestedPrice: 2000, createdAt: 1 },
  { direction: 'jp2cn', name: 'DHC 狗狗Q10', memo: '狗狗用', requestedPrice: null, createdAt: 2 },
  { direction: 'jp2cn', name: 'DHC Q10', memo: '新包装', requestedPrice: 2100, createdAt: 3 },
  { direction: 'cn2jp', name: 'DHC 茶叶', memo: '', requestedPrice: null, createdAt: 4 },
  { direction: 'jp2cn', name: '眼药水', memo: '清凉型', requestedPrice: 800, createdAt: 5 }
];

test('入力に合う過去項目が候補に出る', () => {
  const out = history.suggest(items, 'jp2cn', 'DHC');
  assert.deepEqual(out.map(o => o.name), ['DHC Q10', 'DHC 狗狗Q10']);
});

test('同じ商品名は最新の1件だけ（メモ・価格も最新）', () => {
  const out = history.suggest(items, 'jp2cn', 'Q10');
  const q10 = out.find(o => o.name === 'DHC Q10');
  assert.equal(q10.memo, '新包装');
  assert.equal(q10.requestedPrice, 2100);
});

test('方向が違う項目は出ない', () => {
  const out = history.suggest(items, 'jp2cn', '茶叶');
  assert.deepEqual(out, []);
});

test('空入力・完全一致では候補を出さない', () => {
  assert.deepEqual(history.suggest(items, 'jp2cn', ''), []);
  assert.deepEqual(history.suggest(items, 'jp2cn', '眼药水'), []);
});

test('ドロップリストは常用清单が先、履歴が後で重複しない（#38）', () => {
  const out = history.pickerOptions(items, 'jp2cn', ['DHC Q10', '膏药贴40片装']);
  assert.deepEqual(out.map(o => o.label), [
    '常用 · DHC Q10',
    '常用 · 膏药贴40片装',
    '以前买过 · 眼药水',
    '以前买过 · DHC 狗狗Q10'
  ]);
  // 常用清单にある商品は履歴の最新メモを引き継ぐ
  assert.equal(out[0].memo, '新包装');
  assert.equal(out[2].memo, '清凉型');
});

test('ドロップリストに他方向の履歴は入らない（#38）', () => {
  const out = history.pickerOptions(items, 'cn2jp', []);
  assert.deepEqual(out.map(o => o.name), ['DHC 茶叶']);
});
