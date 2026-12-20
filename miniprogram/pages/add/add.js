// 入力画面（#36）。名称・購入予定数・写真・備考を記入してsubmitでリストへ反映する。
// 商品名はドロップリスト（常用清单＋履歴）から選ぶか、自由入力する（#38）。
const store = require('../../utils/store.js');
const defaults = require('../../utils/defaults.js');
const history = require('../../utils/history.js');

Page({
  data: {
    direction: 'jp2cn',
    name: '',
    quantity: '1',
    memo: '',
    requestedPrice: '',
    recipient: '',
    photo: '',
    defaultItems: [],
    pickerOptions: [],
    items: [],
    submitting: false
  },

  onLoad(options) {
    const direction = options.direction === 'cn2jp' ? 'cn2jp' : 'jp2cn';
    const defaultItems = defaults.defaultsFor(direction);
    this.setData({
      direction,
      defaultItems,
      pickerOptions: history.pickerOptions([], direction, defaultItems)
    });
    this.unsubscribe = store.subscribeItems(
      items => this.setData({
        items,
        pickerOptions: history.pickerOptions(items, direction, defaultItems)
      }),
      () => {});
  },

  onUnload() {
    if (this.unsubscribe) this.unsubscribe();
  },

  onNameInput(e) { this.setData({ name: e.detail.value }); },
  onQuantityInput(e) { this.setData({ quantity: e.detail.value }); },
  onMemoInput(e) { this.setData({ memo: e.detail.value }); },
  onRequestedPriceInput(e) { this.setData({ requestedPrice: e.detail.value }); },
  onRecipientInput(e) { this.setData({ recipient: e.detail.value }); },
  cancel() { wx.navigateBack(); },

  // ドロップリストから商品名を選ぶ（#38）。履歴にメモがあれば引き継ぐ。
  onPickName(e) {
    const option = this.data.pickerOptions[Number(e.detail.value)];
    if (!option) return;
    const data = { name: option.name };
    if (option.memo) data.memo = option.memo;
    this.setData(data);
  },

  choosePhoto() {
    wx.chooseMedia({
      count: 1, mediaType: ['image'], sizeType: ['compressed'], sourceType: ['album', 'camera'],
      success: res => this.setData({ photo: res.tempFiles[0].tempFilePath })
    });
  },

  // 選択した写真を外す（#8）。submit 時は photo なしで保存される
  removePhoto() { this.setData({ photo: '' }); },

  previewPhoto() {
    if (this.data.photo) {
      wx.previewImage({ urls: [this.data.photo], current: this.data.photo });
    }
  },

  submit() {
    if (this.data.submitting) return; // 連打による重複登録を防ぐ（#70）
    const name = this.data.name.trim();
    if (!name) {
      wx.showToast({ title: '请输入商品名', icon: 'none' });
      return;
    }
    const quantity = parseInt(this.data.quantity, 10) || 1;
    const memo = this.data.memo.trim();
    const price = parseFloat(this.data.requestedPrice);
    const requestedPrice = isNaN(price) || price < 0 ? null : price;
    const recipient = this.data.recipient.trim();
    this.setData({ submitting: true });
    // 名前入力は強制しないため、依頼者は「我」で記録する
    // 保存完了を待ってから戻る。失敗したら画面に残って再試行できる（#70）
    const upload = this.data.photo
      ? store.uploadPhoto(this.data.photo)
      : Promise.resolve('');
    upload
      .then(photoValue => store.addItem({
        direction: this.data.direction, name, quantity, memo,
        requester: '我', requestedPrice, purchasedPrice: null, recipient,
        purchased: false, purchasedQuantity: 0, photo: photoValue || ''
      }))
      .then(() => wx.navigateBack())
      .catch(() => {
        this.setData({ submitting: false });
        wx.showToast({ title: '保存失败，请重试', icon: 'none' });
      });
  }
});
