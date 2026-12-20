// 写真圧縮の設定（#90）。リスト表示とプレビューには長辺1280pxで十分。
const MAX_EDGE = 1280;
const QUALITY = 70;

// wx.compressImage の引数を組み立てる。
// compressedWidth は幅指定のため、縦長写真では高さが上限を超えうるが
// 品質70と合わせて容量は十分下がる。失敗時は呼び出し側で元画像を使う。
function compressOptions(src) {
  return { src, quality: QUALITY, compressedWidth: MAX_EDGE };
}

module.exports = { MAX_EDGE, QUALITY, compressOptions };
