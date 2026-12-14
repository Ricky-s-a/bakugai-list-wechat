// 家族グループ（#5）のメンバー判定ロジックと、cloudfunctions/group への呼び出し。
//
// メンバー記録（members コレクション、cloudfunction が作成・更新する）:
//   { groupId, openid, displayName, role: 'admin'|'member',
//     status: 'pending'|'approved'|'rejected', appliedAt, approvedAt, updatedAt }
// members の権限は「仅创建者可读写」のため、他人の申請の閲覧・承認は
// クライアントから直接できず、必ず cloudfunctions/group 経由にする。
// サーバ側でも同じ判定（管理者チェック等）を行う。ここは画面表示と
// ローカルモード用の判定で、最終的な権限判定はサーバが担う。
const config = require('../config.js');

const STATUS = { PENDING: 'pending', APPROVED: 'approved', REJECTED: 'rejected' };
const MAX_NAME_LENGTH = 20;

// 表示名を整える。前後の空白を除き、長すぎる場合は切り詰める
function normalizeDisplayName(name) {
  return String(name == null ? '' : name).trim().slice(0, MAX_NAME_LENGTH);
}

function isValidDisplayName(name) {
  return normalizeDisplayName(name).length > 0;
}

// リストを見られるのは承認済みメンバーだけ
function canViewList(member) {
  return Boolean(member && member.status === STATUS.APPROVED);
}

function isAdmin(member) {
  return canViewList(member) && member.role === 'admin';
}

// 参加申請の扱いを決める（サーバ側 apply と同じ規則）。
// members: 既存メンバー記録の一覧、openid: 申請者、invited: 招待カード経由か
// 戻り値: { action: 'bootstrap'|'pending'|'already-approved'|'already-pending'|'invite-required' }
function decideApply(members, openid, invited) {
  const list = Array.isArray(members) ? members : [];
  const mine = list.find(m => m && (m.openid === openid || m._openid === openid));
  if (mine && mine.status === STATUS.APPROVED) return { action: 'already-approved' };
  if (mine && mine.status === STATUS.PENDING) return { action: 'already-pending' };
  const hasApproved = list.some(m => m && m.status === STATUS.APPROVED);
  // 最初の参加者は管理者として自動承認（ブートストラップ）
  if (!hasApproved) return { action: 'bootstrap' };
  // 却下された人の再申請も含め、招待カード経由でなければ申請できない
  if (!invited) return { action: 'invite-required' };
  return { action: 'pending' };
}

// 管理者が対象メンバーに対して行える操作
function adminActionsFor(me, target) {
  if (!isAdmin(me) || !target) return [];
  const actions = [];
  if (target.status === STATUS.PENDING) actions.push('approve', 'reject');
  // 自分自身と管理者は削除できない（グループが管理者不在になるため）
  const isSelf = target.isSelf || (target.openid && me.openid && target.openid === me.openid);
  if (!isSelf && target.role !== 'admin') actions.push('remove');
  return actions;
}

// メンバー一覧の表示順: 管理者 → 承認済み → 申請中 → 却下、それぞれ申請順
function sortMembers(members) {
  const rank = m => (m.role === 'admin' ? 0
    : m.status === STATUS.APPROVED ? 1
    : m.status === STATUS.PENDING ? 2 : 3);
  return (Array.isArray(members) ? members.slice() : [])
    .sort((a, b) => rank(a) - rank(b) || (a.appliedAt || 0) - (b.appliedAt || 0));
}

function pendingCount(members) {
  return (Array.isArray(members) ? members : [])
    .filter(m => m && m.status === STATUS.PENDING).length;
}

// ---- クライアント側の呼び出し ----

function isCloud() {
  return Boolean(config.cloudEnvId && typeof wx !== 'undefined' && wx.cloud);
}

// ローカルモード（wxなし／クラウド未設定）は従来どおり即利用可・管理者扱い
const LOCAL_MEMBER = {
  displayName: '我', role: 'admin', status: STATUS.APPROVED, local: true
};

let cachedMember = null;

function callGroup(action, data) {
  if (!isCloud()) {
    return Promise.resolve({ ok: true, local: true, member: LOCAL_MEMBER, members: [LOCAL_MEMBER] });
  }
  return wx.cloud.callFunction({
    name: 'group',
    data: Object.assign({ action, groupId: config.groupId }, data || {})
  }).then(res => res.result || { ok: false, error: 'NO_RESULT' });
}

// 自分のメンバー状態を取得する。戻り値: { ok, member|null, hasMembers }
function fetchMe() {
  return callGroup('me').then(res => {
    if (res && res.ok) cachedMember = res.member || null;
    return res;
  });
}

function apply(displayName, invited) {
  return callGroup('apply', { displayName: normalizeDisplayName(displayName), invited: Boolean(invited) })
    .then(res => {
      if (res && res.ok) cachedMember = res.member || cachedMember;
      return res;
    });
}

function fetchMembers() {
  return callGroup('list');
}

function approve(memberId) { return callGroup('approve', { memberId }); }
function reject(memberId) { return callGroup('reject', { memberId }); }
function remove(memberId) { return callGroup('remove', { memberId }); }

// 現在のメンバー表示名（依頼者の自動記録に使う）。
// 未取得なら fetchMe してから返す。ローカルモードは「我」。
function currentDisplayName() {
  if (!isCloud()) return Promise.resolve(LOCAL_MEMBER.displayName);
  if (cachedMember && cachedMember.displayName) {
    return Promise.resolve(cachedMember.displayName);
  }
  return fetchMe()
    .then(res => (res && res.member && res.member.displayName) || '我')
    .catch(() => '我');
}

module.exports = {
  STATUS, MAX_NAME_LENGTH, LOCAL_MEMBER,
  normalizeDisplayName, isValidDisplayName, canViewList, isAdmin,
  decideApply, adminActionsFor, sortMembers, pendingCount,
  isCloud, fetchMe, apply, fetchMembers, approve, reject, remove,
  currentDisplayName
};
