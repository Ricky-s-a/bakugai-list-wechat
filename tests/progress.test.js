// progress.js（#15 進捗管理）の単体テスト
const { test } = require('node:test');
const assert = require('node:assert/strict');
const progress = require('../miniprogram/utils/progress.js');

test('一部購入: 20個中10個', () => {
  const item = { quantity: 20, purchasedQuantity: 0, purchased: false };
  const fields = progress.applyDelta(item, 10);
  assert.deepEqual(fields, { purchasedQuantity: 10, purchased: false });
});

test('全部購入できたら purchased になる', () => {
  const item = { quantity: 20, purchasedQuantity: 19, purchased: false };
  assert.deepEqual(progress.applyDelta(item, 1),
    { purchasedQuantity: 20, purchased: true });
});

test('購入済み数は依頼数を超えられる・0未満にはならない', () => {
  const item = { quantity: 5, purchasedQuantity: 5, purchased: true };
  assert.equal(progress.applyDelta(item, 3).purchasedQuantity, 8);
  assert.equal(progress.applyDelta(item, -99).purchasedQuantity, 0);
});

test('依頼数を追加しても購入済み数は保持される', () => {
  const item = { quantity: 10, purchasedQuantity: 10, purchased: true };
  assert.deepEqual(progress.applyQuantity(item, 20),
    { quantity: 20, purchasedQuantity: 10, purchased: false });
});

test('依頼数は購入済み数より小さくでき、購入済み数は減らない', () => {
  const item = { quantity: 20, purchasedQuantity: 15, purchased: false };
  assert.deepEqual(progress.applyQuantity(item, 10),
    { quantity: 10, purchasedQuantity: 15, purchased: true });
  assert.equal(progress.purchasedOf({ quantity: 10, purchasedQuantity: 15 }), 15);
});

test('旧データ（purchasedQuantityなし）は purchased から推定', () => {
  assert.equal(progress.purchasedOf({ quantity: 3, purchased: true }), 3);
  assert.equal(progress.purchasedOf({ quantity: 3, purchased: false }), 0);
});

test('toggleAll で全部購入済みと未購入を切り替える', () => {
  assert.deepEqual(progress.toggleAll({ quantity: 4, purchasedQuantity: 1 }),
    { purchasedQuantity: 4, purchased: true });
  assert.deepEqual(progress.toggleAll({ quantity: 4, purchasedQuantity: 4, purchased: true }),
    { purchasedQuantity: 0, purchased: false });
});
