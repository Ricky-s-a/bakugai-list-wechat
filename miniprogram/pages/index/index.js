// 清单页。数据经 utils/store.js 读写：
// 未配置云开发环境时用本地示例，配置后（#2, #3）自动切换为云数据库实时同步。
const store = require('../../utils/store.js');
const progress = require('../../utils/progress.js');
const config = require('../../config.js');
const group = require('../../utils/group.js');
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
    visibleItems: [],
    purchasedItems: [],
    notifyEnabled: Boolean(config.subscribeTemplateId),
    editing: null,
    // 家族グループ（#5）: loading / apply / inviteOnly / pending / approved
    groupState: 'loading',
    invited: false,
    myName: '',
    applyName: '',
    isAdmin: false,
    members: [],
    pendingCount: 0,
    showMembers: false
  },

  onLoad(options) {
    // 招待カード経由かどうか（#5）
    this.setData({ invited: Boolean(options && options.invite) });
    this.checkMembership();
  },

  onShow() {
    // 申請中は承認されたか再確認する
    if (this.data.groupState === 'pending') this.checkMembership();
  },

  // メンバー状態を確認し、承認済みのときだけリストを購読する（承認前は不可視）
  checkMembership() {
    group.fetchMe().then(res => {
      if (!res || !res.ok) {
        this.setData({ groupState: 'apply' });
        return;
      }
      const me = res.member;
      if (group.canViewList(me)) {
        this.setData({
          groupState: 'approved',
          myName: me.displayName || '',
          isAdmin: group.isAdmin(me)
        });
        this.subscribe();
        this.loadMembers();
      } else if (me && me.status === 'pending') {
        this.setData({ groupState: 'pending', myName: me.displayName || '' });
      } else if (!res.hasMembers || this.data.invited || (me && me.status === 'rejected')) {
        // 最初の参加者（管理者になる）・招待経由・却下後の再申請は申請フォームを出す
        this.setData({
          groupState: 'apply',
          applyName: (me && me.displayName) || this.data.applyName
        });
      } else {
        this.setData({ groupState: 'inviteOnly' });
      }
    }).catch(() => {
      wx.showToast({ title: '加载失败，请重试', icon: 'none' });
      this.setData({ groupState: 'apply' });
    });
  },

  subscribe() {
    if (this.unsubscribe) return;
    this.unsubscribe = store.subscribeItems(
      items => this.setData({ items }, () => this.refresh()),
      () => wx.showToast({ title: '加载失败，请重试', icon: 'none' }));
  },

  onApplyNameInput(e) { this.setData({ applyName: e.detail.value }); },

  submitApply() {
    const name = group.normalizeDisplayName(this.data.applyName);
    if (!name) {
      wx.showToast({ title: '请输入你的名字', icon: 'none' });
      return;
    }
    group.apply(name, this.data.invited).then(res => {
      if (!res || !res.ok) {
        wx.showToast({
          title: res && res.error === 'INVITE_REQUIRED' ? '请通过邀请卡片加入' : '申请失败，请重试',
          icon: 'none'
        });
        return;
      }
      if (group.canViewList(res.member)) {
        wx.showToast({ title: '欢迎加入', icon: 'success' });
      } else {
        wx.showToast({ title: '已提交申请', icon: 'success' });
      }
      this.checkMembership();
    }).catch(() => wx.showToast({ title: '申请失败，请重试', icon: 'none' }));
  },

  // 招待カード（#5）。家族のチャットへ共有する
  onShareAppMessage() {
    return {
      title: '邀请你加入爆买清单，一起列购物清单',
      path: '/pages/index/index?invite=1'
    };
  },

  loadMembers() {
    group.fetchMembers().then(res => {
      if (!res || !res.ok) return;
      const members = group.sortMembers(res.members).map(m => Object.assign({}, m, {
        statusLabel: m.role === 'admin' ? '管理员'
          : m.status === 'approved' ? '成员'
          : m.status === 'pending' ? '待批准' : '已拒绝',
        actions: group.adminActionsFor(
          { role: this.data.isAdmin ? 'admin' : 'member', status: 'approved' }, m)
      }));
      this.setData({ members, pendingCount: group.pendingCount(res.members) });
    }).catch(() => {});
  },

  openMembers() {
    this.setData({ showMembers: true });
    this.loadMembers();
  },

  closeMembers() { this.setData({ showMembers: false }); },

  memberAction(e) {
    const action = e.currentTarget.dataset.action;
    const id = e.currentTarget.dataset.id;
    const run = () => {
      const fn = action === 'approve' ? group.approve
        : action === 'reject' ? group.reject : group.remove;
      fn(id).then(res => {
        if (!res || !res.ok) {
          wx.showToast({ title: '操作失败，请重试', icon: 'none' });
          return;
        }
        wx.showToast({ title: '已处理', icon: 'success' });
        this.loadMembers();
      }).catch(() => wx.showToast({ title: '操作失败，请重试', icon: 'none' }));
    };
    if (action === 'remove') {
      wx.showModal({
        title: '移除这位成员？',
        content: e.currentTarget.dataset.name || '',
        confirmText: '移除',
        confirmColor: '#e64340',
        success: res => { if (res.confirm) run(); }
      });
    } else {
      run();
    }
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
    this.setData({ direction }, () => this.refresh());
  },

  // 追加ボタンから入力画面へ（#35）。方向を引き継ぐ
  goAdd() {
    wx.navigateTo({ url: '/pages/add/add?direction=' + this.data.direction });
  },

  // 購入済み数を増減する（#15）。全部買えたら已购买へ移る
  stepPurchased(e) {
    const id = e.currentTarget.dataset.id;
    const delta = parseInt(e.currentTarget.dataset.delta, 10) || 0;
    const item = this.data.items.find(i => i._id === id);
    if (item) store.updateItem(id, progress.applyDelta(item, delta));
  },

  // 購入希望数を増減する（#34）。購入済み数は保持される
  stepQuantity(e) {
    const id = e.currentTarget.dataset.id;
    const delta = parseInt(e.currentTarget.dataset.delta, 10) || 0;
    const item = this.data.items.find(i => i._id === id);
    if (item) store.updateItem(id, progress.applyQuantity(item, item.quantity + delta));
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
      count: 1, mediaType: ['image'], sourceType: ['album', 'camera'],
      success: res => {
        this.setData({
          'editing.photo': res.tempFiles[0].tempFilePath,
          'editing.photoChanged': true
        });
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
    const bought = Math.max(parseInt(ed.purchasedQuantity, 10) || 0, 0);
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
