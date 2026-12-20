// 呼び出し元の openid を返す。依頼者の自動記録と
// 家族グループのメンバー判定（#5）に使う。
//
// 新規云函数（photoUrls / compressPhotos）がこの環境で起動失敗
// （-504002）するため、動作しているこの関数に action 分岐で
// 相乗りさせている（#94）。
// - action: "photoUrls" … 写真の一時URL発行（#85）
// - action: "compressPhotos" … 既存写真の一括圧縮（#92）
const cloud = require("wx-server-sdk");

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

async function photoUrls(event) {
  const fileList = (event && event.fileList) || [];
  const valid = fileList.filter(
    id => typeof id === "string" && id.startsWith("cloud://")
  );
  if (!valid.length) return { urls: {} };
  const res = await cloud.getTempFileURL({ fileList: valid });
  const urls = {};
  (res.fileList || []).forEach(f => {
    if (f.tempFileURL) urls[f.fileID] = f.tempFileURL;
  });
  return { urls };
}

async function compressPhotos() {
  // jimp は圧縮時だけ読み込む（読み込み失敗で openid 取得を壊さない）
  const Jimp = require("jimp");
  const db = cloud.database();
  const MAX_WIDTH = 1280;
  const QUALITY = 70;
  const res = await db.collection("items")
    .where({ photo: db.RegExp({ regexp: "^cloud://", options: "i" }) })
    .limit(100)
    .get();
  const results = [];
  for (const item of res.data) {
    try {
      const download = await cloud.downloadFile({ fileID: item.photo });
      const original = download.fileContent;
      const image = await Jimp.read(original);
      if (image.bitmap.width > MAX_WIDTH) {
        image.resize(MAX_WIDTH, Jimp.AUTO);
      }
      image.quality(QUALITY);
      const compressed = await image.getBufferAsync(Jimp.MIME_JPEG);
      if (compressed.length >= original.length) {
        results.push({ id: item._id, skipped: true, before: original.length, after: compressed.length });
        continue;
      }
      const cloudPath = "photos/" + Date.now() + "-" +
        Math.random().toString(36).slice(2, 8) + ".jpg";
      const upload = await cloud.uploadFile({ cloudPath, fileContent: compressed });
      await db.collection("items").doc(item._id).update({
        data: { photo: upload.fileID, updatedAt: Date.now() }
      });
      await cloud.deleteFile({ fileList: [item.photo] }).catch(() => {});
      results.push({ id: item._id, skipped: false, before: original.length, after: compressed.length });
    } catch (err) {
      results.push({ id: item._id, error: String(err && err.message || err) });
    }
  }
  return { count: results.length, results };
}

exports.main = async event => {
  if (event && event.action === "photoUrls") return photoUrls(event);
  if (event && event.action === "compressPhotos") return compressPhotos();
  const wxContext = cloud.getWXContext();
  return { openid: wxContext.OPENID };
};
