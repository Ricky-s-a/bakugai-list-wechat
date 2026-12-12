// 清单页。数据经 utils/store.js 读写：
// 未配置云开发环境时用本地示例，配置后（#2, #3）自动切换为云数据库实时同步。
const store = require('../../utils/store.js');
const progress = require('../../utils/progress.js');
const defaults = require('../../utils/defaults.js');
const history = require('../../utils/history.js');
const config = require('../../config.js');
const DIRECTIONS = {
  jp2cn: { label: '日本 → 中国', currency: '円' },
  cn2jp: { label: '中国 → 日本', currency: '元' }
};

function parsePrice(value) {
  const n = parseFloat(value);
  return isNaN(n) || n < 0 ? null : n;
}

Page({
  data: {
    directions: DIRECTIONS,
    direction: 'jp2cn',
    items: [],
    visibleItems: [],
    purchasedItems: [],
    newName: '',
    defaultItems: defaults.defaultsFor('jp2cn'),
    suggestions: [],
    pendingPhoto: '',
    inputFocused: false,
    notifyEnabled: Boolean(config.subscribeTemplateId),
    newQuantity: '1',
    editing: null
  },

  onLoad() {
    this.unsubscribe = store.subscribeItems(
      items => this.setData({ items }, () => this.refresh()),
      () => wx.showToast({ title: '加载失败，请重试', icon: 'none' }));
  },

  onUnload() {
    if (this.unsubscribe) this.unsubscribe();
  },

  refresh() {
    const items = this.data.items
      .filter(i => i.direction === this.data.direction)
      .map(i => Object.assign({}, i, { purchasedQuantity: progress.purchasedOf(i) }));
    this.setData({
      visibleItems: items.filter(i => !progress.isComplete(i)),
      purchasedItems: items.filter(i => progress.isComplete(i))
    });
  },

  switchDirection(e) {
    const direction = e.currentTarget.dataset.direction;
    this.setData(
      { direction, defaultItems: defaults.defaultsFor(direction) },
      () => this.refresh());
  },

  // デフォルトリストから選んで追加する（#17）。数量は後から編集できる
  addDefault(e) {
    const name = e.currentTarget.dataset.name;
    // TODO(#5): requester 改为当前成员的显示名
    store.addItem({
      direction: this.data.direction, name, quantity: 1,
      memo: '', requester: '我', requestedPrice: null, purchasedPrice: null,
      purchased: false, purchasedQuantity: 0
    });
    wx.showToast({ title: '已添加', icon: 'success' });
  },

  togglePurchased(e) {
    const id = e.currentTarget.dataset.id;
    const item = this.data.items.find(i => i._id === id);
    if (item) store.updateItem(id, progress.toggleAll(item));
  },

  // 購入済み数を増減する（#15）。全部買えたら已购买へ移る
  stepPurchased(e) {
    const id = e.currentTarget.dataset.id;
    const delta = parseInt(e.currentTarget.dataset.delta, 10) || 0;
    const item = this.data.items.find(i => i._id === id);
    if (item) store.updateItem(id, progress.applyDelta(item, delta));
  },

  onNameFocus() { this.setData({ inputFocused: true }); },
  onNameBlur() {
    // チップのタップを先に処理させるため少し遅らせて隠す
    setTimeout(() => this.setData({ inputFocused: false }), 200);
  },

  onNameInput(e) {
    const value = e.detail.value;
    this.setData({
      newName: value,
      suggestions: history.suggest(this.data.items, this.data.direction, value)
    });
  },

  // 履歴の候補を選んで追加する（#16）。メモと依頼価格も引き継ぐ
  addSuggestion(e) {
    const s = this.data.suggestions[e.currentTarget.dataset.index];
    if (!s) return;
    // TODO(#5): requester 改为当前成员的显示名
    store.addItem({
      direction: this.data.direction, name: s.name,
      quantity: parseInt(this.data.newQuantity, 10) || 1,
      memo: s.memo, requester: '我', requestedPrice: s.requestedPrice,
      purchasedPrice: null, purchased: false, purchasedQuantity: 0
    });
    this.setData({ newName: '', newQuantity: '1', suggestions: [] });
    wx.showToast({ title: '已添加', icon: 'success' });
  },
  onQuantityInput(e) { this.setData({ newQuantity: e.detail.value }); },

  addItem() {
    const name = this.data.newName.trim();
    if (!name) {
      wx.showToast({ title: '请输入商品名', icon: 'none' });
      return;
    }
    const quantity = parseInt(this.data.newQuantity, 10) || 1;
    const photo = this.data.pendingPhoto;
    // TODO(#5): requester 改为当前成员的显示名
    const add = photoValue => store.addItem({
      direction: this.data.direction, name, quantity,
      memo: '', requester: '我', requestedPrice: null, purchasedPrice: null,
      purchased: false, purchasedQuantity: 0, photo: photoValue || ''
    });
    if (photo) {
      store.uploadPhoto(photo).then(add)
        .catch(() => wx.showToast({ title: '照片上传失败', icon: 'none' }));
    } else {
      add('');
    }
    this.setData({ newName: '', newQuantity: '1', suggestions: [], pendingPhoto: '' });
  },

  // 通知の同意を取る（#10）。一次性订阅は同意1回で1通送れる。
  // 「总是保持以上选择」を選んでもらえると次回から無操作で同意が積み上がる
  requestNotify() {
    wx.requestSubscribeMessage({
      tmplIds: [config.subscribeTemplateId],
      success: res => {
        if (res[config.subscribeTemplateId] !== 'accept') return;
        wx.cloud.database().collection('subscriptions').add({
          data: {
            templateId: config.subscribeTemplateId,
            remainingQuota: 1,
            acceptedAt: Date.now()
          }
        }).then(() => wx.showToast({ title: '通知已开启', icon: 'success' }));
      }
    });
  },

  // 写真を選ぶ（#8）。撮影・アルバム両対応
  choosePhoto(e) {
    const target = e.currentTarget.dataset.target;
    wx.chooseMedia({
      count: 1, mediaType: ['image'], sourceType: ['album', 'camera'],
      success: res => {
        const path = res.tempFiles[0].tempFilePath;
        if (target === 'edit') {
          this.setData({ 'editing.photo': path, 'editing.photoChanged': true });
        } else {
          this.setData({ pendingPhoto: path });
        }
      }
    });
  },

  previewPhoto(e) {
    const url = e.currentTarget.dataset.url;
    if (url) wx.previewImage({ urls: [url], current: url });
  },

  // 点击条目打开编辑面板：名称、数量、备注、请求价格、购买价格都可修改（#6, #7 的 UI 部分）
  openEdit(e) {
    const item = this.data.items.find(i => i._id === e.currentTarget.dataset.id);
    if (!item) return;
    this.setData({
      editing: {
        id: item._id,
        name: item.name,
        quantity: String(item.quantity),
        purchasedQuantity: String(progress.purchasedOf(item)),
        memo: item.memo || '',
        requestedPrice: item.requestedPrice == null ? '' : String(item.requestedPrice),
        purchasedPrice: item.purchasedPrice == null ? '' : String(item.purchasedPrice),
        requester: item.requester,
        photo: item.photo || '',
        photoChanged: false,
        recipient: item.recipient || ''
      }
    });
  },

  onEditInput(e) {
    const field = e.currentTarget.dataset.field;
    this.setData({ ['editing.' + field]: e.detail.value });
  },

  // 編集パネル内のタップがマスク（閉じる）に伝わらないようにする
  noop() {},

  closeEdit() {
    this.setData({ editing: null });
  },

  saveEdit() {
    const ed = this.data.editing;
    if (!ed) return;
    const name = ed.name.trim();
    if (!name) {
      wx.showToast({ title: '请输入商品名', icon: 'none' });
      return;
    }
    const item = this.data.items.find(i => i._id === ed.id) || {};
    const qtyFields = progress.applyQuantity(item, ed.quantity);
    const bought = Math.min(
      Math.max(parseInt(ed.purchasedQuantity, 10) || 0, 0), qtyFields.quantity);
    const save = photoValue => store.updateItem(ed.id, {
      photo: photoValue,
      name,
      quantity: qtyFields.quantity,
      purchasedQuantity: bought,
      purchased: bought >= qtyFields.quantity,
      memo: ed.memo.trim(),
      recipient: ed.recipient.trim(),
      requestedPrice: parsePrice(ed.requestedPrice),
      purchasedPrice: parsePrice(ed.purchasedPrice)
    });
    if (ed.photoChanged && ed.photo) {
      store.uploadPhoto(ed.photo).then(save)
        .catch(() => wx.showToast({ title: '照片上传失败', icon: 'none' }));
    } else {
      save(ed.photo || '');
    }
    this.setData({ editing: null });
  },

  deleteItem() {
    const ed = this.data.editing;
    if (!ed) return;
    wx.showModal({
      title: '删除这一项？',
      content: ed.name,
      confirmText: '删除',
      confirmColor: '#e64340',
      success: res => {
        if (!res.confirm) return;
        store.removeItem(ed.id);
        this.setData({ editing: null });
      }
    });
  }
});
