// utils/group.js の家族グループ判定（#5）の単体テスト。
// 実行: npm test（Node.js 標準テストランナー、追加パッケージ不要）
const { test } = require('node:test');
const assert = require('node:assert/strict');
const group = require('../miniprogram/utils/group.js');

const admin = { openid: 'a', displayName: '妈妈', role: 'admin', status: 'approved', appliedAt: 1 };
const member = { openid: 'b', displayName: '爸爸', role: 'member', status: 'approved', appliedAt: 2 };
const pending = { openid: 'c', displayName: '姐姐', role: 'member', status: 'pending', appliedAt: 3 };
const rejected = { openid: 'd', displayName: '弟弟', role: 'member', status: 'rejected', appliedAt: 4 };

test('表示名は前後の空白を除き、空は無効', () => {
  assert.equal(group.normalizeDisplayName('  妈妈 '), '妈妈');
  assert.equal(group.isValidDisplayName('妈妈'), true);
  assert.equal(group.isValidDisplayName('   '), false);
  assert.equal(group.isValidDisplayName(''), false);
  assert.equal(group.normalizeDisplayName('あ'.repeat(30)).length, group.MAX_NAME_LENGTH);
});

test('リストを見られるのは承認済みメンバーだけ', () => {
  assert.equal(group.canViewList(admin), true);
  assert.equal(group.canViewList(member), true);
  assert.equal(group.canViewList(pending), false);
  assert.equal(group.canViewList(rejected), false);
  assert.equal(group.canViewList(null), false);
});

test('管理者は承認済みの admin だけ', () => {
  assert.equal(group.isAdmin(admin), true);
  assert.equal(group.isAdmin(member), false);
  assert.equal(group.isAdmin({ role: 'admin', status: 'pending' }), false);
});

test('最初の参加者はブートストラップで管理者になる', () => {
  assert.equal(group.decideApply([], 'x', false).action, 'bootstrap');
  // 申請中しかいなければ、まだ承認済みがいないのでブートストラップ
  assert.equal(group.decideApply([pending], 'x', false).action, 'bootstrap');
});

test('招待カード経由でなければ申請できない', () => {
  assert.equal(group.decideApply([admin], 'x', false).action, 'invite-required');
  assert.equal(group.decideApply([admin], 'x', true).action, 'pending');
});

test('承認済み・申請中の再申請はそのまま返す', () => {
  assert.equal(group.decideApply([admin, member], 'b', false).action, 'already-approved');
  assert.equal(group.decideApply([admin, pending], 'c', false).action, 'already-pending');
});

test('却下された人は招待経由で再申請できる', () => {
  assert.equal(group.decideApply([admin, rejected], 'd', true).action, 'pending');
  assert.equal(group.decideApply([admin, rejected], 'd', false).action, 'invite-required');
});

test('管理者の操作: 申請中は承認/却下/削除、承認済みは削除のみ', () => {
  assert.deepEqual(group.adminActionsFor(admin, pending), ['approve', 'reject', 'remove']);
  assert.deepEqual(group.adminActionsFor(admin, member), ['remove']);
  assert.deepEqual(group.adminActionsFor(admin, rejected), ['remove']);
});

test('自分自身と管理者は削除できない、非管理者は操作できない', () => {
  assert.deepEqual(group.adminActionsFor(admin, admin), []);
  const otherAdmin = { openid: 'z', role: 'admin', status: 'approved' };
  assert.deepEqual(group.adminActionsFor(admin, otherAdmin), []);
  assert.deepEqual(group.adminActionsFor(member, pending), []);
  assert.deepEqual(group.adminActionsFor(null, pending), []);
});

test('メンバー一覧は管理者→承認済み→申請中→却下の順', () => {
  const sorted = group.sortMembers([rejected, pending, member, admin]);
  assert.deepEqual(sorted.map(m => m.openid), ['a', 'b', 'c', 'd']);
  assert.equal(group.pendingCount([admin, pending, rejected]), 1);
});

test('ローカルモードでは即利用可・管理者扱いで表示名は「我」', async () => {
  // Node 環境には wx がないためローカルモード
  assert.equal(group.isCloud(), false);
  const me = await group.fetchMe();
  assert.equal(me.ok, true);
  assert.equal(group.canViewList(me.member), true);
  assert.equal(group.isAdmin(me.member), true);
  assert.equal(await group.currentDisplayName(), '我');
});
