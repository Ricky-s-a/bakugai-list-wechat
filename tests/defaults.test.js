// defaults.js（#17 デフォルトリスト）の単体テスト
const { test } = require('node:test');
const assert = require('node:assert/strict');
const defaults = require('../miniprogram/utils/defaults.js');

test('日本→中国のデフォルトリストが入っている', () => {
  const list = defaults.defaultsFor('jp2cn');
  assert.ok(list.includes('DHC Q10'));
  assert.ok(list.includes('膏药贴40片装'));
});

test('未知の方向は空リスト', () => {
  assert.deepEqual(defaults.defaultsFor('xx'), []);
});

test('返り値を変更しても元データに影響しない', () => {
  const list = defaults.defaultsFor('jp2cn');
  list.push('変更');
  assert.equal(defaults.defaultsFor('jp2cn').includes('変更'), false);
});
