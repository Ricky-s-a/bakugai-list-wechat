// 既存写真の一括圧縮（#92）。
// items の photo（cloud:// fileID）を読み直し、幅1280px・品質70の
// JPEGへ変換して差し替える。圧縮後が元より大きい場合は差し替えない。
// 実行は手動（云函数テスト or 小程序から呼ぶ）。冪等: 圧縮済みは
// サイズが小さく、再実行しても差し替えは起きにくい。
const cloud = require("wx-server-sdk");
const Jimp = require("jimp");

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

const MAX_WIDTH = 1280;
const QUALITY = 70;

async function compressOne(item) {
  const fileID = item.photo;
  const download = await cloud.downloadFile({ fileID });
  const original = download.fileContent;
  const image = await Jimp.read(original);
  if (image.bitmap.width > MAX_WIDTH) {
    image.resize(MAX_WIDTH, Jimp.AUTO);
  }
  image.quality(QUALITY);
  const compressed = await image.getBufferAsync(Jimp.MIME_JPEG);
  if (compressed.length >= original.length) {
    return { id: item._id, skipped: true, before: original.length, after: compressed.length };
  }
  const cloudPath = "photos/" + Date.now() + "-" +
    Math.random().toString(36).slice(2, 8) + ".jpg";
  const upload = await cloud.uploadFile({ cloudPath, fileContent: compressed });
  await db.collection("items").doc(item._id).update({
    data: { photo: upload.fileID, updatedAt: Date.now() }
  });
  await cloud.deleteFile({ fileList: [fileID] }).catch(() => {});
  return { id: item._id, skipped: false, before: original.length, after: compressed.length };
}

exports.main = async () => {
  const res = await db.collection("items")
    .where({ photo: db.RegExp({ regexp: "^cloud://", options: "i" }) })
    .limit(100)
    .get();
  const results = [];
  for (const item of res.data) {
    try {
      results.push(await compressOne(item));
    } catch (err) {
      results.push({ id: item._id, error: String(err && err.message || err) });
    }
  }
  return { count: results.length, results };
};
