// 新しい依頼の通知（#10）。
// 依頼品が追加されたときに呼ばれ、依頼者以外で通知に同意している人へ
// 订阅消息を送る。送信には受信者側の事前同意（一次性订阅の额度）が必要。
// 申請・承認・メンバー管理はないため、members には依存せず、
// subscriptions の同意記録だけから送信先を決める。
//
// 前提:
// - 公众平台 → 功能 → 订阅消息 でテンプレートを申請し、
//   miniprogram/config.js の subscribeTemplateId に設定する
//   テンプレート「待办事项提醒」: 物品名称(thing1)・事项数目(number1)
// - コレクション subscriptions に同意記録が入っている
//   { _openid, templateId, remainingQuota, acceptedAt }
const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext();
  const { templateId, itemName, quantity } = event;
  if (!templateId) return { ok: false, error: 'NO_TEMPLATE' };

  // 同意記録のある人（依頼者本人を除く）へ、1人1通だけ送る。
  // 同じ人の同意が複数あれば、古いものから使う。
  const subs = await db.collection('subscriptions')
    .where({ templateId, remainingQuota: _.gt(0) })
    .orderBy('acceptedAt', 'asc')
    .limit(100)
    .get();
  const quotaByOpenid = new Map();
  for (const sub of subs.data) {
    const openid = sub._openid;
    if (!openid || openid === OPENID || quotaByOpenid.has(openid)) continue;
    quotaByOpenid.set(openid, sub);
  }

  const results = [];
  for (const [openid, quota] of quotaByOpenid) {
    try {
      await cloud.openapi.subscribeMessage.send({
        touser: openid,
        templateId,
        page: 'pages/index/index',
        data: {
          thing1: { value: (itemName || '').slice(0, 20) },
          number1: { value: String(quantity || 1) }
        }
      });
      await db.collection('subscriptions').doc(quota._id)
        .update({ data: { remainingQuota: _.inc(-1) } });
      results.push({ openid, ok: true });
    } catch (e) {
      results.push({ openid, ok: false, error: String(e && e.errCode || e) });
    }
  }
  return { ok: true, results };
};
