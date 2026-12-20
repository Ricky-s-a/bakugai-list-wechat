// 写真の一時URLを発行する（#85）。
// 云存储の権限が「仅创建者可读写」のため、アップした本人以外は
// fileID を直接表示できない。全員可読への変更は有料プランのため、
// サーバー側（権限設定の影響を受けない）で一時URLに変換して返す。
const cloud = require("wx-server-sdk");

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

exports.main = async event => {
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
};
