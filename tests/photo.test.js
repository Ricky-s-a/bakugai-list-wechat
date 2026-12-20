const test = require("node:test");
const assert = require("node:assert");
const photo = require("../miniprogram/utils/photo.js");

test("圧縮設定は長辺1280・品質70", () => {
  assert.deepStrictEqual(photo.compressOptions("/tmp/a.jpg"), {
    src: "/tmp/a.jpg", quality: 70, compressedWidth: 1280
  });
});
