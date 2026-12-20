// データ層。cloudEnvId が設定されていれば云开发のデータベースを使い、
// 未設定ならローカルのサンプルデータで動く。画面側はこの API だけを見る。
//
// コレクション: items
//   { groupId, direction: 'jp2cn'|'cn2jp', name, quantity, memo,
//     requester, requestedPrice, purchasedPrice, purchased, purchasedQuantity, photo, recipient,
//     createdAt, updatedAt }
// 申請・承認はなく、体験版を開ける家族がそのまま読み書きする。
const config = require('../config.js');
const photoUtil = require('./photo.js');

const SAMPLE_ITEMS = [
  {
    _id: 'sample-1', groupId: config.groupId, direction: 'jp2cn',
    name: '示例：眼药水', quantity: 2, memo: '清凉型', requester: '妈妈',
    requestedPrice: 800, purchasedPrice: null, purchased: false, purchasedQuantity: 1
  },
  {
    _id: 'sample-2', groupId: config.groupId, direction: 'jp2cn',
    name: '示例：巧克力', quantity: 5, memo: '', requester: '爸爸',
    requestedPrice: 300, purchasedPrice: 278, purchased: true, purchasedQuantity: 5
  },
  {
    _id: 'sample-3', groupId: config.groupId, direction: 'cn2jp',
    name: '示例：茶叶', quantity: 1, memo: '龙井', requester: '我',
    requestedPrice: 200, purchasedPrice: null, purchased: false, purchasedQuantity: 0
  }
];

let localItems = SAMPLE_ITEMS.slice();
let localListeners = [];

function isCloud() {
  return Boolean(config.cloudEnvId && typeof wx !== 'undefined' && wx.cloud);
}

function notifyLocal() {
  localListeners.forEach(cb => cb(localItems.slice()));
}

// watch が切れたときの再接続待ち時間。連続失敗で伸ばし、上限で止める（#73）
function reconnectDelay(retry) {
  return Math.min(1000 * Math.pow(2, retry), 30000);
}

// 項目一覧を購読する。クラウド時は watch でリアルタイムに届く。
// watch が切れたら間隔を空けて自動で購読し直す（#73）。
// 戻り値は購読解除関数。解除後は再接続しない。
function subscribeItems(onChange, onError) {
  if (isCloud()) {
    const db = wx.cloud.database();
    let watcher = null;
    let timer = null;
    let retry = 0;
    let closed = false;
    const start = () => {
      if (closed) return;
      watcher = db.collection('items')
        .where({ groupId: config.groupId })
        .orderBy('createdAt', 'asc')
        .watch({
          onChange: snapshot => { retry = 0; onChange(snapshot.docs); },
          onError: err => {
            if (closed) return;
            if (onError) onError(err);
            timer = setTimeout(start, reconnectDelay(retry));
            retry += 1;
          }
        });
    };
    start();
    return () => {
      closed = true;
      if (timer) clearTimeout(timer);
      if (watcher) { try { watcher.close(); } catch (e) { /* 切断済みなら無視 */ } }
    };
  }
  localListeners.push(onChange);
  onChange(localItems.slice());
  return () => {
    localListeners = localListeners.filter(cb => cb !== onChange);
  };
}

function addItem(item) {
  const data = Object.assign({}, item, {
    groupId: config.groupId,
    createdAt: Date.now(),
    updatedAt: Date.now()
  });
  if (isCloud()) {
    return wx.cloud.database().collection('items').add({ data })
      .then(res => {
        if (config.subscribeTemplateId) {
          wx.cloud.callFunction({
            name: 'notify',
            data: {
              templateId: config.subscribeTemplateId,
              itemName: data.name,
              requesterName: data.requester
            }
          }).catch(() => {});
        }
        return res;
      });
  }
  localItems = localItems.concat(
    Object.assign({ _id: 'local-' + Date.now() }, data));
  notifyLocal();
  return Promise.resolve();
}

function updateItem(id, fields) {
  const data = Object.assign({}, fields, { updatedAt: Date.now() });
  if (isCloud()) {
    return wx.cloud.database().collection('items').doc(id).update({ data });
  }
  localItems = localItems.map(i =>
    i._id === id ? Object.assign({}, i, data) : i);
  notifyLocal();
  return Promise.resolve();
}

// 数値フィールドを相対更新する（#69）。
// 手元の値に増減した結果を保存すると、2人が同時に操作したときに
// 片方の更新が古い値で上書きされて消える。クラウド時は
// db.command.inc(delta) で「delta だけ増減せよ」と送り、サーバー側で
// 順に適用させる。fields は一緒に送る絶対値フィールド
// （purchased フラグなど。増減対象フィールド自体は含めない）。
// ローカル時は現在値に delta を足し、下限（購入済み数0・依頼数1）で止める。
const INCREMENT_MIN = { purchasedQuantity: 0, quantity: 1 };

function incrementItem(id, field, delta, fields) {
  const extra = fields || {};
  if (isCloud()) {
    const db = wx.cloud.database();
    const data = Object.assign({}, extra, {
      [field]: db.command.inc(delta),
      updatedAt: Date.now()
    });
    return db.collection('items').doc(id).update({ data });
  }
  localItems = localItems.map(i => {
    if (i._id !== id) return i;
    const min = INCREMENT_MIN[field] || 0;
    const value = Math.max((parseInt(i[field], 10) || 0) + delta, min);
    return Object.assign({}, i, extra, { [field]: value, updatedAt: Date.now() });
  });
  notifyLocal();
  return Promise.resolve();
}

function removeItem(id) {
  if (isCloud()) {
    return wx.cloud.database().collection('items').doc(id).remove();
  }
  localItems = localItems.filter(i => i._id !== id);
  notifyLocal();
  return Promise.resolve();
}

// 自分の openid を取得する。
// クラウド未設定時は null。
function getOpenId() {
  if (!isCloud()) return Promise.resolve(null);
  return wx.cloud.callFunction({ name: 'group', data: { action: 'openid' } })
    .then(res => res.result && res.result.openid);
}

// 写真をアップロードして保存先を返す（#8）。
// クラウド時は云存储の fileID、ローカル時は一時パスをそのまま返す
// （一時パスは再起動で消える。実保存は云开发有効化後）。
function compressPhoto(tempPath) {
  if (typeof wx === "undefined" || !wx.compressImage) {
    return Promise.resolve(tempPath);
  }
  return wx.compressImage(photoUtil.compressOptions(tempPath))
    .then(res => res.tempFilePath || tempPath)
    .catch(() => tempPath);
}

function uploadPhoto(tempPath) {
  if (!isCloud()) return Promise.resolve(tempPath);
  return compressPhoto(tempPath).then(compressedPath => uploadCompressed(compressedPath));
}

function uploadCompressed(tempPath) {
  const ext = (tempPath.match(/\.(\w+)$/) || [])[1] || 'jpg';
  const cloudPath = 'photos/' + Date.now() + '-' +
    Math.random().toString(36).slice(2, 8) + '.' + ext;
  return wx.cloud.uploadFile({ cloudPath, filePath: tempPath })
    .then(res => res.fileID);
}

// 写真 fileID を表示用の一時URLに変換する（#85）。
// 云存储が作成者のみ読み書き可のため、他人の写真は fileID のままでは
// 表示できない。login 云函数（action: photoUrls）経由で一時URLをもらう（#94）。
// 戻り値は { fileID: tempFileURL }。失敗時は空（fileID 表示にフォールバック）。
function resolvePhotoUrls(fileIDs) {
  const valid = (fileIDs || []).filter(
    id => typeof id === "string" && id.startsWith("cloud://")
  );
  if (!isCloud() || !valid.length) return Promise.resolve({});
  return wx.cloud.callFunction({ name: "group", data: { action: "photoUrls", fileList: valid } })
    .then(res => (res.result && res.result.urls) || {})
    .catch(() => ({}));
}

module.exports = {
  isCloud, subscribeItems, addItem, updateItem, incrementItem, removeItem, getOpenId,
  uploadPhoto, resolvePhotoUrls, reconnectDelay
};
