// 追加日・最終更新日の表示（#88）。
// createdAt / updatedAt はミリ秒。同じ日なら1つだけ表示する。
function formatDay(ts) {
  if (!ts) return "";
  const d = new Date(ts);
  if (isNaN(d.getTime())) return "";
  return (d.getMonth() + 1) + "/" + d.getDate();
}

function dateLabel(item) {
  const created = formatDay(item && item.createdAt);
  const updated = formatDay(item && item.updatedAt);
  if (!created && !updated) return "";
  if (!created || created === updated) return "添加 " + (created || updated);
  return "添加 " + created + " · 更新 " + updated;
}

module.exports = { formatDay, dateLabel };
