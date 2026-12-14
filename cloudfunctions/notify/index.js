// 新しい依頼の通知（#10）。
// 依頼品が追加されたときに呼ばれ、依頼者以外の家族メンバーへ
// 订阅消息を送る。送信には受信者側の事前同意（一次性订阅の额度）が必要。
//
// 前提（AppID取得後）:
// - 公众平台 → 功能 → 订阅消息 でテンプレートを申請し、
//   miniprogram/config.js の subscribeTemplateId に設定する
// - コレクション subscriptions に同意記録が入っている
//   { _openid, templateId, remainingQuota, acceptedAt }
// - コレクション members に家族メンバーの openid が入っている（#5）
const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext();
  const { templateId, itemName, requesterName } = event;
  if (!templateId) return { ok: false, error: 'NO_TEMPLATE' };

  const members = await db.collection('members').get();
  const targets = members.data
    // 承認済みメンバーだけ（status のない旧記録は承認済みとして扱う。#5）
    .filter(m => !m.status || m.status === 'approved')
    .map(m => m.openid || m._openid)
    .filter(openid => openid && openid !== OPENID);

  const results = [];
  for (const openid of targets) {
    const quota = await db.collection('subscriptions')
      .where({ _openid: openid, templateId, remainingQuota: _.gt(0) })
      .orderBy('acceptedAt', 'asc')
      .limit(1)
      .get();
    if (quota.data.length === 0) {
      results.push({ openid, ok: false, error: 'NO_QUOTA' });
      continue;
    }
    try {
      await cloud.openapi.subscribeMessage.send({
        touser: openid,
        templateId,
        page: 'pages/index/index',
        data: {
          thing1: { value: (itemName || '').slice(0, 20) },
          thing2: { value: (requesterName || '').slice(0, 20) }
        }
      });
      await db.collection('subscriptions').doc(quota.data[0]._id)
        .update({ data: { remainingQuota: _.inc(-1) } });
      results.push({ openid, ok: true });
    } catch (e) {
      results.push({ openid, ok: false, error: String(e && e.errCode || e) });
    }
  }
  return { ok: true, results };
};
