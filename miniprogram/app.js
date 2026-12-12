// 爆买清单
const config = require('./config.js');

App({
  globalData: {
    cloudEnvId: config.cloudEnvId
  },
  onLaunch() {
    // テスト号（游客模式）では wx.cloud が使えないため、
    // 環境 ID が設定されているときだけ初期化する。
    if (config.cloudEnvId && wx.cloud) {
      wx.cloud.init({ env: config.cloudEnvId, traceUser: true });
    }
  }
});
