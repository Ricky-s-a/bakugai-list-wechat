// 爆买清单
// 云开发は正式な AppID と環境 ID が用意できてから有効化する。
// テスト号（游客模式）では wx.cloud が使えないため、ここでは初期化しない。
App({
  globalData: {
    // TODO(#3): 云开发の環境 ID を設定して wx.cloud.init を有効化する
    cloudEnvId: ''
  },
  onLaunch() {
    if (this.globalData.cloudEnvId && wx.cloud) {
      wx.cloud.init({ env: this.globalData.cloudEnvId, traceUser: true });
    }
  }
});
