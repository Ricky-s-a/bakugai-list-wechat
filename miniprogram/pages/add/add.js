// 入力画面（#36）。名称・購入予定数・写真・備考を記入してsubmitでリストへ反映する。
// 常用清单と履歴候補もこの画面で出す。
const store = require('../../utils/store.js');
const defaults = require('../../utils/defaults.js');
const history = require('../../utils/history.js');

Page({
  data: {
    direction: 'jp2cn',
    name: '',
    quantity: '1',
    memo: '',
    photo: '',
    defaultItems: [],
    suggestions: [],
    items: []
  },

  onLoad(options) {
    const direction = options.direction === 'cn2jp' ? 'cn2jp' : 'jp2cn';
    this.setData({ direction, defaultItems: defaults.defaultsFor(direction) });
    this.unsubscribe = store.subscribeItems(
      items => this.setData({ items }),
      () => {});
  },

  onUnload() {
    if (this.unsubscribe) this.unsubscribe();
  },

  onNameInput(e) {
    const value = e.detail.value;
    this.setData({
      name: value,
      suggestions: history.suggest(this.data.items, this.data.direction, value)
    });
  },
  onQuantityInput(e) { this.setData({ quantity: e.detail.value }); },
  onMemoInput(e) { this.setData({ memo: e.detail.value }); },

  // 常用清单から名前を入れる（#17）
  pickDefault(e) {
    this.setData({ name: e.currentTarget.dataset.name, suggestions: [] });
  },

  // 履歴候補から名前と備考を入れる（#16）
  pickSuggestion(e) {
    const s = this.data.suggestions[e.currentTarget.dataset.index];
    if (s) this.setData({ name: s.name, memo: s.memo || '', suggestions: [] });
  },

  choosePhoto() {
    wx.chooseMedia({
      count: 1, mediaType: ['image'], sourceType: ['album', 'camera'],
      success: res => this.setData({ photo: res.tempFiles[0].tempFilePath })
    });
  },

  previewPhoto() {
    if (this.data.photo) {
      wx.previewImage({ urls: [this.data.photo], current: this.data.photo });
    }
  },

  submit() {
    const name = this.data.name.trim();
    if (!name) {
      wx.showToast({ title: '请输入商品名', icon: 'none' });
      return;
    }
    const quantity = parseInt(this.data.quantity, 10) || 1;
    const memo = this.data.memo.trim();
    // TODO(#5): requester 改为当前成员的显示名
    const add = photoValue => {
      store.addItem({
        direction: this.data.direction, name, quantity, memo,
        requester: '我', requestedPrice: null, purchasedPrice: null,
        purchased: false, purchasedQuantity: 0, photo: photoValue || ''
      });
      wx.navigateBack();
    };
    if (this.data.photo) {
      store.uploadPhoto(this.data.photo).then(add)
        .catch(() => wx.showToast({ title: '照片上传失败', icon: 'none' }));
    } else {
      add('');
    }
  }
});
