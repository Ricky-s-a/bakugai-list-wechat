// edit.js（#69 編集シートの差分保存）の単体テスト
const { test } = require('node:test');
const assert = require('node:assert/strict');
const edit = require('../miniprogram/utils/edit.js');

const ORIGINAL = {
  name: '眼药水', quantity: 5, purchasedQuantity: 2, memo: '清凉型',
  recipient: '', requestedPrice: 100, purchasedPrice: null, photo: 'cloud://a.jpg'
};

test('何も変えなければ空のパッチになる', () => {
  assert.deepEqual(edit.buildEditPatch(ORIGINAL, Object.assign({}, ORIGINAL)), {});
});

test('変えたフィールドだけがパッチに入る（購入済み数を上書きしない）', () => {
  const edited = Object.assign({}, ORIGINAL, { name: '眼药水（大）', purchasedPrice: 90 });
  assert.deepEqual(edit.buildEditPatch(ORIGINAL, edited),
    { name: '眼药水（大）', purchasedPrice: 90 });
});

test('購入済み数を変えたら purchased フラグが追随する', () => {
  const edited = Object.assign({}, ORIGINAL, { purchasedQuantity: 5 });
  assert.deepEqual(edit.buildEditPatch(ORIGINAL, edited),
    { purchasedQuantity: 5, purchased: true });
});

test('依頼数を変えたら purchased フラグが追随する', () => {
  const edited = Object.assign({}, ORIGINAL, { quantity: 2 });
  assert.deepEqual(edit.buildEditPatch(ORIGINAL, edited),
    { quantity: 2, purchased: true });
});

test('写真を外したら photo の空文字がパッチに入る', () => {
  const edited = Object.assign({}, ORIGINAL, { photo: '' });
  assert.deepEqual(edit.buildEditPatch(ORIGINAL, edited), { photo: '' });
});
