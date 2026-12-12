// 清单页（UI 雏形）
// 数据目前是本地示例。云开发接入（#3, #5, #6）后改为从云数据库读取并实时同步。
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
    items: [
      {
        id: 'sample-1', direction: 'jp2cn', name: '示例：眼药水', quantity: 2,
        memo: '清凉型', requester: '妈妈', requestedPrice: 800, purchasedPrice: null,
        purchased: false
      },
      {
        id: 'sample-2', direction: 'jp2cn', name: '示例：巧克力', quantity: 5,
        memo: '', requester: '爸爸', requestedPrice: 300, purchasedPrice: 278,
        purchased: true
      },
      {
        id: 'sample-3', direction: 'cn2jp', name: '示例：茶叶', quantity: 1,
        memo: '龙井', requester: '我', requestedPrice: 200, purchasedPrice: null,
        purchased: false
      }
    ],
    visibleItems: [],
    purchasedItems: [],
    newName: '',
    newQuantity: '1',
    editing: null
  },

  onLoad() {
    this.refresh();
  },

  refresh() {
    const items = this.data.items.filter(i => i.direction === this.data.direction);
    this.setData({
      visibleItems: items.filter(i => !i.purchased),
      purchasedItems: items.filter(i => i.purchased)
    });
  },

  switchDirection(e) {
    this.setData({ direction: e.currentTarget.dataset.direction }, () => this.refresh());
  },

  togglePurchased(e) {
    const id = e.currentTarget.dataset.id;
    const items = this.data.items.map(i =>
      i.id === id ? Object.assign({}, i, { purchased: !i.purchased }) : i);
    this.setData({ items }, () => this.refresh());
  },

  onNameInput(e) { this.setData({ newName: e.detail.value }); },
  onQuantityInput(e) { this.setData({ newQuantity: e.detail.value }); },

  addItem() {
    const name = this.data.newName.trim();
    if (!name) {
      wx.showToast({ title: '请输入商品名', icon: 'none' });
      return;
    }
    const quantity = parseInt(this.data.newQuantity, 10) || 1;
    const item = {
      id: 'local-' + Date.now(), direction: this.data.direction, name, quantity,
      memo: '', requester: '我', requestedPrice: null, purchasedPrice: null,
      purchased: false
    };
    this.setData(
      { items: this.data.items.concat(item), newName: '', newQuantity: '1' },
      () => this.refresh());
  },

  // 点击条目打开编辑面板：名称、数量、备注、请求价格、购买价格都可修改（#6, #7 的 UI 部分）
  openEdit(e) {
    const item = this.data.items.find(i => i.id === e.currentTarget.dataset.id);
    if (!item) return;
    this.setData({
      editing: {
        id: item.id,
        name: item.name,
        quantity: String(item.quantity),
        memo: item.memo || '',
        requestedPrice: item.requestedPrice == null ? '' : String(item.requestedPrice),
        purchasedPrice: item.purchasedPrice == null ? '' : String(item.purchasedPrice),
        requester: item.requester
      }
    });
  },

  onEditInput(e) {
    const field = e.currentTarget.dataset.field;
    this.setData({ ['editing.' + field]: e.detail.value });
  },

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
    const items = this.data.items.map(i => i.id === ed.id
      ? Object.assign({}, i, {
          name,
          quantity: parseInt(ed.quantity, 10) || 1,
          memo: ed.memo.trim(),
          requestedPrice: parsePrice(ed.requestedPrice),
          purchasedPrice: parsePrice(ed.purchasedPrice)
        })
      : i);
    this.setData({ items, editing: null }, () => this.refresh());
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
        const items = this.data.items.filter(i => i.id !== ed.id);
        this.setData({ items, editing: null }, () => this.refresh());
      }
    });
  }
});
