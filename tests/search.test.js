const { test } = require("node:test");
const assert = require("node:assert/strict");
const { foldText, matchingIds } = require("../src/search");

test("foldText: chữ thường, bỏ dấu tiếng Việt, đ → d", () => {
  assert.equal(foldText("Phở Bò"), "pho bo");
  assert.equal(foldText("PHỞ"), "pho");
  assert.equal(foldText("Đậu Hũ Chiên"), "dau hu chien");
  assert.equal(foldText("Bún chả Hà Nội"), "bun cha ha noi");
  assert.equal(foldText("Pho\u031b\u0309"), "pho"); // dạng NFD (dấu tách rời) cũng gấp được
});

test("matchingIds: chỉ cho phép cột cố định; từ khóa đi qua tham số, % và _ được escape", async () => {
  await assert.rejects(matchingIds("dishes", ["password"], "x"), /không hợp lệ/);
  await assert.rejects(matchingIds("users", ["name"], "x"), /không hợp lệ/);
  let captured;
  const db = { $queryRaw: async (query) => { captured = query; return [{ id: 3 }, { id: 7 }]; } };
  assert.deepEqual(await matchingIds("dishes", ["name", "description"], "50%_PHỞ", db), [3, 7]);
  assert.deepEqual(captured.values, ["%50\\%\\_pho%", "%50\\%\\_pho%"]);
  assert.doesNotMatch(captured.sql, /PHỞ|pho/);
});
