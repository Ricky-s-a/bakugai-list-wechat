// store.js のローカルモード（wx がない環境）の単体テスト。
// 実行: npm test（Node.js 標準テストランナー、追加パッケージ不要）
const { test } = require('node:test');
const assert = require('node:assert/strict');
const store = require('../miniprogram/utils/store.js');

// 購読して最新の一覧を受け取るヘルパー
function collect() {
  const box = { items: null, calls: 0 };
  box.unsubscribe = store.subscribeItems(items => {
    box.items = items;
    box.calls += 1;
  });
  return box;
}

test('wx がない環境ではローカルモードになる', async () => {
  assert.equal(store.isCloud(), false);
  assert.equal(await store.getOpenId(), null);
});

test('購読するとサンプルデータが即座に届く', () => {
  const box = collect();
  assert.ok(Array.isArray(box.items));
  assert.ok(box.items.length >= 3);
  assert.ok(box.items.every(i => i.groupId === 'family'));
  box.unsubscribe();
});

test('項目を追加すると購読者に通知される', async () => {
  const box = collect();
  const before = box.items.length;
  await store.addItem({
    direction: 'jp2cn', name: 'テスト商品A', quantity: 1, memo: '',
    requester: '我', requestedPrice: null, purchasedPrice: null,
    purchased: false
  });
  assert.equal(box.items.length, before + 1);
  const added = box.items.find(i => i.name === 'テスト商品A');
  assert.ok(added);
  assert.ok(added._id);
  assert.equal(added.groupId, 'family');
  box.unsubscribe();
  await store.removeItem(added._id);
});

test('項目を更新できる（価格の後編集・購入済み切り替え）', async () => {
  const box = collect();
  await store.addItem({
    direction: 'cn2jp', name: 'テスト商品B', quantity: 20, memo: '',
    requester: '我', requestedPrice: 100, purchasedPrice: null,
    purchased: false
  });
  const item = box.items.find(i => i.name === 'テスト商品B');
  await store.updateItem(item._id, { purchasedPrice: 90, purchased: true });
  const updated = box.items.find(i => i._id === item._id);
  assert.equal(updated.purchasedPrice, 90);
  assert.equal(updated.purchased, true);
  assert.equal(updated.requestedPrice, 100);
  box.unsubscribe();
  await store.removeItem(item._id);
});

test('項目を削除できる', async () => {
  const box = collect();
  await store.addItem({
    direction: 'jp2cn', name: 'テスト商品C', quantity: 1, memo: '',
    requester: '我', requestedPrice: null, purchasedPrice: null,
    purchased: false
  });
  const item = box.items.find(i => i.name === 'テスト商品C');
  await store.removeItem(item._id);
  assert.equal(box.items.find(i => i._id === item._id), undefined);
  box.unsubscribe();
});

test('購読解除後は通知されない', async () => {
  const box = collect();
  box.unsubscribe();
  const calls = box.calls;
  await store.addItem({
    direction: 'jp2cn', name: 'テスト商品D', quantity: 1, memo: '',
    requester: '我', requestedPrice: null, purchasedPrice: null,
    purchased: false
  });
  assert.equal(box.calls, calls);
  const box2 = collect();
  const item = box2.items.find(i => i.name === 'テスト商品D');
  box2.unsubscribe();
  await store.removeItem(item._id);
});

test('incrementItem は現在値に増減し下限で止まる（#69 ローカル）', async () => {
  const box = collect();
  await store.addItem({
    direction: 'jp2cn', name: 'テスト商品E', quantity: 5, memo: '',
    requester: '我', requestedPrice: null, purchasedPrice: null,
    purchased: false, purchasedQuantity: 2
  });
  const item = box.items.find(i => i.name === 'テスト商品E');
  await store.incrementItem(item._id, 'purchasedQuantity', 1, { purchased: false });
  await store.incrementItem(item._id, 'purchasedQuantity', 1, { purchased: false });
  let updated = box.items.find(i => i._id === item._id);
  assert.equal(updated.purchasedQuantity, 4);
  await store.incrementItem(item._id, 'purchasedQuantity', -99, { purchased: false });
  updated = box.items.find(i => i._id === item._id);
  assert.equal(updated.purchasedQuantity, 0);
  await store.incrementItem(item._id, 'quantity', -99, { purchased: true });
  updated = box.items.find(i => i._id === item._id);
  assert.equal(updated.quantity, 1);
  assert.equal(updated.purchased, true);
  box.unsubscribe();
  await store.removeItem(item._id);
});

test('incrementItem はクラウド時に db.command.inc で送る（#69）', async () => {
  let sent = null;
  global.wx = {
    cloud: {
      database: () => ({
        command: { inc: delta => ({ __inc: delta }) },
        collection: () => ({
          doc: id => ({
            update: ({ data }) => { sent = { id, data }; return Promise.resolve(); }
          })
        })
      })
    }
  };
  try {
    assert.equal(store.isCloud(), true);
    await store.incrementItem('item-1', 'purchasedQuantity', 1, { purchased: true });
    assert.equal(sent.id, 'item-1');
    assert.deepEqual(sent.data.purchasedQuantity, { __inc: 1 });
    assert.equal(sent.data.purchased, true);
    assert.equal(typeof sent.data.updatedAt, 'number');
  } finally {
    delete global.wx;
  }
  assert.equal(store.isCloud(), false);
});

test('watch再接続の待ち時間は倍々に伸びて上限で止まる（#73）', () => {
  assert.equal(store.reconnectDelay(0), 1000);
  assert.equal(store.reconnectDelay(1), 2000);
  assert.equal(store.reconnectDelay(2), 4000);
  assert.equal(store.reconnectDelay(10), 30000);
});
