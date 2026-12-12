// デフォルトの買うものリスト（#17）。方向ごとの定番品。
// 家族で編集可能にする場合は云数据库のコレクションへ移す。
const DEFAULT_ITEMS = {
  jp2cn: [
    'DHC Q10',
    'DHC 狗狗Q10',
    '嘉娜宝酵素洗面奶',
    '膏药贴40片装'
  ],
  cn2jp: []
};

function defaultsFor(direction) {
  return (DEFAULT_ITEMS[direction] || []).slice();
}

module.exports = { DEFAULT_ITEMS, defaultsFor };
