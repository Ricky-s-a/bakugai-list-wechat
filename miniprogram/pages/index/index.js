// 清单页。数据经 utils/store.js 读写：
// 未配置云开发环境时用本地示例，配置后（#2, #3）自动切换为云数据库实时同步。
const store = require('../../utils/store.js');
const progress = require('../../utils/progress.js');
const editUtil = require('../../utils/edit.js');
const swipeUtil = require('../../utils/swipe.js');
const config = require('../../config.js');
const datesUtil = require('../../utils/dates.js');
const DIRECTIONS = {
  jp2cn: { label: '日本 → 中国', currency: '元' },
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
    photoUrls: {},
    visibleItems: [],
    purchasedItems: [],
    notifyEnabled: Boolean(config.subscribeTemplateId),
    editing: null,
    editSaving: false,
    // 左スワイプ削除: 開いている(またはドラッグ中の)項目とずれ(px)
    swipe: { id: null, x: 0, dragging: false }
  },

  onLoad() {
    // 申請・承認なしで、開いたらすぐリストを表示する
    this.subscribe();
  },

  onShow() {
    // バックグラウンド復帰時など、購読がなければ張り直す（#73）。
    // watch 切断時の再接続自体は store 側で行う。
    if (!this.unsubscribe) this.subscribe();
  },

  subscribe() {
    if (this.unsubscribe) return;
    this.unsubscribe = store.subscribeItems(
      items => {
        this.setData({ items }, () => this.refresh());
        this.resolvePhotos(items);
      },
      () => {
        // 再接続を繰り返す間、トーストを連発しない（#73）
        const now = Date.now();
        if (now - (this._lastWatchErrorAt || 0) < 10000) return;
        this._lastWatchErrorAt = now;
        wx.showToast({ title: '加载失败，正在重试', icon: 'none' });
      });
  },

  onUnload() {
    if (this.unsubscribe) this.unsubscribe();
    this.unsubscribe = null;
  },

  // 他人の写真も表示できるよう fileID を一時URLに変換する（#85）
  resolvePhotos(items) {
    const ids = items.map(i => i.photo).filter(Boolean);
    const missing = ids.filter(id => !this.data.photoUrls[id]);
    if (!missing.length) return;
    store.resolvePhotoUrls(missing).then(urls => {
      if (Object.keys(urls).length) {
        this.setData({ photoUrls: Object.assign({}, this.data.photoUrls, urls) });
      }
    });
  },

  refresh() {
    const items = this.data.items
      .filter(i => i.direction === this.data.direction)
      .map(i => Object.assign({}, i, { purchasedQuantity: progress.purchasedOf(i), dateLabel: datesUtil.dateLabel(i) }));
    this.setData({
      visibleItems: items.filter(i => !progress.isComplete(i)),
      purchasedItems: items.filter(i => progress.isComplete(i))
    });
  },

  switchDirection(e) {
    const direction = e.currentTarget.dataset.direction;
    this.closeSwipe();
    this.setData({ direction }, () => this.refresh());
  },

  // 追加ボタンから入力画面へ（#35）。方向を引き継ぐ
  goAdd() {
    wx.navigateTo({ url: '/pages/add/add?direction=' + this.data.direction });
  },

  // --- 左スワイプで「删除」を出す ---
  deleteWidthPx() {
    if (!this._deleteWidthPx) {
      const w = wx.getSystemInfoSync().windowWidth || 375;
      this._deleteWidthPx = swipeUtil.DELETE_WIDTH_RPX * w / 750;
    }
    return this._deleteWidthPx;
  },

  closeSwipe() {
    if (this.data.swipe.id) this.setData({ swipe: { id: null, x: 0, dragging: false } });
  },

  onSwipeStart(e) {
    const id = e.currentTarget.dataset.id;
    const touch = e.touches[0];
    const open = this.data.swipe.id === id && this.data.swipe.x < 0;
    if (this.data.swipe.id && this.data.swipe.id !== id) this.closeSwipe();
    this._swipeTouch = {
      id, startX: touch.clientX, startY: touch.clientY,
      baseX: open ? -this.deleteWidthPx() : 0,
      startAt: Date.now(), dir: 'undecided'
    };
  },

  onSwipeMove(e) {
    const s = this._swipeTouch;
    if (!s) return;
    const touch = e.touches[0];
    const dx = touch.clientX - s.startX;
    const dy = touch.clientY - s.startY;
    if (s.dir === 'undecided') s.dir = swipeUtil.directionOf(dx, dy);
    if (s.dir !== 'horizontal') return; // 縦スクロールは邪魔しない
    this.setData({ swipe: { id: s.id, x: swipeUtil.clampX(s.baseX + dx, this.deleteWidthPx()), dragging: true } });
  },

  onSwipeEnd(e) {
    const s = this._swipeTouch;
    this._swipeTouch = null;
    if (!s) return;
    const touch = e.changedTouches[0];
    const dx = touch.clientX - s.startX;
    const dy = touch.clientY - s.startY;
    const open = swipeUtil.decideOpen({
      dx, dy, baseX: s.baseX, width: this.deleteWidthPx(), durationMs: Date.now() - s.startAt
    });
    if (open === null) { // 縦スクロール: 開いていたら閉じるだけ
      if (s.baseX < 0) this.closeSwipe();
      return;
    }
    // タップ時の指のわずかなずれで次のタップを潰さないよう、大きく動いたときだけ抑止する
    if (Math.abs(dx) >= 40) this._suppressTapUntil = Date.now() + 250;
    this.setData({
      swipe: open
        ? { id: s.id, x: -this.deleteWidthPx(), dragging: false }
        : { id: null, x: 0, dragging: false }
    });
  },

  // スワイプ直後のタップや、開いた状態でのタップで誤操作しない
  swipeBlocksTap(id) {
    if (Date.now() < (this._suppressTapUntil || 0)) return true;
    if (this.data.swipe.id === id && this.data.swipe.x < 0) { this.closeSwipe(); return true; }
    return false;
  },

  swipeDelete(e) {
    const { id, name } = e.currentTarget.dataset;
    wx.showModal({
      title: '删除这一项？',
      content: name,
      confirmText: '删除',
      confirmColor: '#e64340',
      success: res => {
        this.closeSwipe();
        if (res.confirm) store.removeItem(id);
      }
    });
  },

  // 購入済み数を増減する（#15）。全部買えたら已购买へ移る
  // 先に画面へ反映してからクラウドへ送る（タップ反応を速くする）。
  // 送信は絶対値の上書きではなく inc の相対更新にする（#69）。
  // 2人が同時に押しても両方の増減がサーバー側で順に適用される。
  // purchased フラグは手元の値からの推定で一緒に送るが、表示の
  // 完了判定は purchasedQuantity から導く（progress.isComplete）ため、
  // フラグが一瞬ずれても watch で届く最新値が最終的な正になる。
  applyOptimistic(id, patch, send) {
    const items = this.data.items.map(i => i._id === id ? Object.assign({}, i, patch) : i);
    this.setData({ items }, () => this.refresh());
    send();
  },

  stepPurchased(e) {
    const id = e.currentTarget.dataset.id;
    if (this.swipeBlocksTap(id)) return;
    const delta = parseInt(e.currentTarget.dataset.delta, 10) || 0;
    const item = this.data.items.find(i => i._id === id);
    if (!item) return;
    const patch = progress.applyDelta(item, delta);
    // 下限0で止まる分は送らない。手元が0で − を押しても
    // inc(-1) でサーバー側が負にならないようにする（#69）
    const effective = patch.purchasedQuantity - progress.purchasedOf(item);
    if (!effective) return;
    this.applyOptimistic(id, patch, () => {
      // purchasedQuantity がない旧データは inc だと推定値を失うため絶対値で送る
      if (item.purchasedQuantity == null) store.updateItem(id, patch);
      else store.incrementItem(id, 'purchasedQuantity', effective,
        { purchased: patch.purchased });
    });
  },

  // 購入希望数を増減する（#34）。購入済み数は保持される
  stepQuantity(e) {
    const id = e.currentTarget.dataset.id;
    if (this.swipeBlocksTap(id)) return;
    const delta = parseInt(e.currentTarget.dataset.delta, 10) || 0;
    const item = this.data.items.find(i => i._id === id);
    if (!item) return;
    const patch = progress.applyQuantity(item, item.quantity + delta);
    // 下限1で止まる分は送らない（#69）。購入済み数は送らず、
    // 他者が同時に変えた購入済み数を上書きしない
    const effective = patch.quantity - progress.clampQuantity(item.quantity);
    if (!effective) return;
    this.applyOptimistic(id, patch, () =>
      store.incrementItem(id, 'quantity', effective, { purchased: patch.purchased }));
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

  // 編集パネルで写真を選ぶ（#8）。撮影・アルバム両対応
  choosePhoto() {
    wx.chooseMedia({
      count: 1, mediaType: ['image'], sizeType: ['compressed'], sourceType: ['album', 'camera'],
      success: res => {
        this.setData({
          'editing.photo': res.tempFiles[0].tempFilePath,
          'editing.photoChanged': true
        });
      }
    });
  },

  // 編集パネルで写真を外す（#8）。保存時に photo: '' が保存される。
  // photoChanged は false のままにしてアップロードを走らせない
  // （saveEdit は photoChanged でないとき ed.photo をそのまま保存する）。
  // クラウドストレージ上の実ファイル削除は #76 で別途。
  removePhoto() {
    this.setData({ 'editing.photo': '', 'editing.photoChanged': false });
  },

  previewPhoto(e) {
    const url = e.currentTarget.dataset.url;
    if (url) wx.previewImage({ urls: [url], current: url });
  },

  // 点击条目打开编辑面板：名称、数量、备注、请求价格、购买价格都可修改（#6, #7 的 UI 部分）
  openEdit(e) {
    if (this.swipeBlocksTap(e.currentTarget.dataset.id)) return;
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
        recipient: item.recipient || '',
        // 差分保存（#69）用に、開いた時点の値を保存形式で控える
        original: {
          name: item.name,
          quantity: progress.clampQuantity(item.quantity),
          purchasedQuantity: progress.purchasedOf(item),
          memo: item.memo || '',
          recipient: item.recipient || '',
          requestedPrice: item.requestedPrice == null ? null : item.requestedPrice,
          purchasedPrice: item.purchasedPrice == null ? null : item.purchasedPrice,
          photo: item.photo || ''
        }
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
    if (this.data.editSaving) return; // 連打による二重保存を防ぐ（#70）
    const ed = this.data.editing;
    if (!ed) return;
    const name = ed.name.trim();
    if (!name) {
      wx.showToast({ title: '请输入商品名', icon: 'none' });
      return;
    }
    const item = this.data.items.find(i => i._id === ed.id) || {};
    const qtyFields = progress.applyQuantity(item, ed.quantity);
    const bought = Math.max(parseInt(ed.purchasedQuantity, 10) || 0, 0);
    // 変えたフィールドだけ送る（#69）。シートを開いている間に他者が
    // 変えた購入済み数などを、開いた時点の古い値で上書きしない
    const save = photoValue => {
      const patch = editUtil.buildEditPatch(ed.original, {
        photo: photoValue,
        name,
        quantity: qtyFields.quantity,
        purchasedQuantity: bought,
        memo: ed.memo.trim(),
        recipient: ed.recipient.trim(),
        requestedPrice: parsePrice(ed.requestedPrice),
        purchasedPrice: parsePrice(ed.purchasedPrice)
      });
      if (!Object.keys(patch).length) return Promise.resolve();
      return store.updateItem(ed.id, patch);
    };
    // アップロード・保存の完了を待ってから閉じる。
    // 失敗したらパネルを残し、編集内容を消さない（#70/#71）
    this.setData({ editSaving: true });
    const upload = (ed.photoChanged && ed.photo)
      ? store.uploadPhoto(ed.photo)
      : Promise.resolve(ed.photo || '');
    upload.then(save)
      .then(() => this.setData({ editing: null, editSaving: false }))
      .catch(() => {
        this.setData({ editSaving: false });
        wx.showToast({ title: '保存失败，请重试', icon: 'none' });
      });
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
