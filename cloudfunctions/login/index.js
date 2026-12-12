// 呼び出し元の openid を返す。依頼者の自動記録と
// 家族グループのメンバー判定（#5）に使う。
const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

exports.main = async () => {
  const wxContext = cloud.getWXContext();
  return { openid: wxContext.OPENID };
};
