const test = require("node:test");
const assert = require("node:assert");
const { formatDay, dateLabel } = require("../miniprogram/utils/dates.js");

test("formatDay は M/D 形式", () => {
  assert.strictEqual(formatDay(new Date(2026, 11, 20).getTime()), "12/20");
  assert.strictEqual(formatDay(null), "");
  assert.strictEqual(formatDay("x"), "");
});

test("dateLabel は同じ日なら1つだけ", () => {
  const t = new Date(2026, 11, 20, 10).getTime();
  assert.strictEqual(dateLabel({ createdAt: t, updatedAt: t + 3600000 }), "添加 12/20");
});

test("dateLabel は違う日なら両方", () => {
  const a = new Date(2026, 11, 18).getTime();
  const b = new Date(2026, 11, 20).getTime();
  assert.strictEqual(dateLabel({ createdAt: a, updatedAt: b }), "添加 12/18 · 更新 12/20");
  assert.strictEqual(dateLabel({}), "");
});
