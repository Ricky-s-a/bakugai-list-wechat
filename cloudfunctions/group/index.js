// 家族グループ（#5）。参加申請（誰でも可） → 管理者承認 → メンバー。
//
// members コレクションの権限は「仅创建者可读写」のため、他人の申請の
// 閲覧・承認・削除はクライアントから直接できない。すべてこの云函数を
// 経由し、管理者チェックはサーバ側で行う。
//
// actions:
//   me      自分のメンバー記録と、承認済みメンバーがいるかを返す
//   apply   参加申請（表示名は本人が入力）。最初の参加者は管理者として自動承認
//   list    メンバー一覧（承認済みメンバーのみ）
//   approve 申請を承認（管理者のみ）
//   reject  申請を却下（管理者のみ）
//   remove  メンバーを削除（管理者のみ。自分と管理者は削除不可）
//
// メンバー記録: { groupId, openid, displayName, role, status,
//                 appliedAt, approvedAt, updatedAt }
const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

const MAX_NAME_LENGTH = 20;

function normalizeDisplayName(name) {
  return String(name == null ? '' : name).trim().slice(0, MAX_NAME_LENGTH);
}

async function allMembers(groupId) {
  const res = await db.collection('members').where({ groupId }).limit(100).get();
  return res.data;
}

function mineOf(members, openid) {
  return members.find(m => m.openid === openid || m._openid === openid) || null;
}

function isApprovedAdmin(member) {
  return Boolean(member && member.status === 'approved' && member.role === 'admin');
}

// クライアントへ返す形（openid は自分の分だけ含める）
function publicMember(member, selfOpenid) {
  if (!member) return null;
  const out = {
    _id: member._id,
    displayName: member.displayName,
    role: member.role,
    status: member.status,
    appliedAt: member.appliedAt || null
  };
  if (selfOpenid && (member.openid === selfOpenid || member._openid === selfOpenid)) {
    out.openid = selfOpenid;
    out.isSelf = true;
  }
  return out;
}

exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext();
  // login関数が再デプロイ後に起動失敗するため相乗り（#94）
  if (event.action === 'openid') return { openid: OPENID };
  if (event.action === 'photoUrls') {
    const valid = (event.fileList || []).filter(id => typeof id === 'string' && id.startsWith('cloud://'));
    if (!valid.length) return { urls: {} };
    const res = await cloud.getTempFileURL({ fileList: valid });
    const urls = {};
    (res.fileList || []).forEach(f => { if (f.tempFileURL) urls[f.fileID] = f.tempFileURL; });
    return { urls };
  }
  const groupId = event.groupId || 'family';
  const action = event.action;
  const now = Date.now();
  const members = await allMembers(groupId);
  const me = mineOf(members, OPENID);
  const hasApproved = members.some(m => m.status === 'approved');

  if (action === 'me') {
    return { ok: true, member: publicMember(me, OPENID), hasMembers: hasApproved };
  }

  if (action === 'apply') {
    const displayName = normalizeDisplayName(event.displayName);
    if (!displayName) return { ok: false, error: 'NAME_REQUIRED' };
    if (me && me.status === 'approved') {
      return { ok: true, member: publicMember(me, OPENID), hasMembers: true };
    }
    if (me && me.status === 'pending') {
      // 申請中に表示名だけ直せる
      await db.collection('members').doc(me._id)
        .update({ data: { displayName, updatedAt: now } });
      return {
        ok: true, hasMembers: hasApproved,
        member: publicMember(Object.assign({}, me, { displayName }), OPENID)
      };
    }
    // 最初の参加者は管理者として自動承認（ブートストラップ）
    const bootstrap = !hasApproved;
    const data = {
      groupId,
      openid: OPENID,
      displayName,
      role: bootstrap ? 'admin' : 'member',
      status: bootstrap ? 'approved' : 'pending',
      appliedAt: now,
      approvedAt: bootstrap ? now : null,
      updatedAt: now
    };
    if (me) {
      // 却下された人の再申請
      await db.collection('members').doc(me._id).update({ data });
      return { ok: true, hasMembers: hasApproved, member: publicMember(Object.assign({ _id: me._id }, data), OPENID) };
    }
    const added = await db.collection('members').add({ data });
    return { ok: true, hasMembers: hasApproved || bootstrap, member: publicMember(Object.assign({ _id: added._id }, data), OPENID) };
  }

  if (action === 'list') {
    if (!me || me.status !== 'approved') return { ok: false, error: 'NOT_MEMBER' };
    return { ok: true, members: members.map(m => publicMember(m, OPENID)) };
  }

  if (action === 'approve' || action === 'reject' || action === 'remove') {
    if (!isApprovedAdmin(me)) return { ok: false, error: 'NOT_ADMIN' };
    const target = members.find(m => m._id === event.memberId);
    if (!target) return { ok: false, error: 'NOT_FOUND' };
    if (action === 'approve') {
      if (target.status !== 'pending') return { ok: false, error: 'NOT_PENDING' };
      await db.collection('members').doc(target._id).update({
        data: { status: 'approved', approvedAt: now, updatedAt: now }
      });
    } else if (action === 'reject') {
      if (target.status !== 'pending') return { ok: false, error: 'NOT_PENDING' };
      await db.collection('members').doc(target._id).update({
        data: { status: 'rejected', updatedAt: now }
      });
    } else {
      // 自分自身と管理者は削除できない（管理者不在を防ぐ）
      if (target.openid === OPENID || target._openid === OPENID) {
        return { ok: false, error: 'CANNOT_REMOVE_SELF' };
      }
      if (target.role === 'admin') return { ok: false, error: 'CANNOT_REMOVE_ADMIN' };
      await db.collection('members').doc(target._id).remove();
    }
    const after = await allMembers(groupId);
    return { ok: true, members: after.map(m => publicMember(m, OPENID)) };
  }

  return { ok: false, error: 'UNKNOWN_ACTION' };
};
