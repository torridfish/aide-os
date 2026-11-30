import assert from "node:assert/strict";
import test from "node:test";
import { parseQuote } from "../lib/live/price.ts";

const row = { c: "2330", n: "台積電", z: "123.4500", d: "20261127", t: "13:30:00" };
test("quote uses the requested instrument, last trade and exchange time", () => {
  assert.deepEqual(parseQuote("2330", { msgArray: [row] }), {
    symbol: "2330", name: "台積電", price: 123.45, currency: "TWD", asOf: "2026-11-27T13:30:00+08:00",
  });
});
test("missing or mismatched trades never substitute yesterday's close", () => {
  for (const change of [{ c: "0050" }, { z: "-", y: "90" }, { z: "" }, { z: "Infinity" }]) {
    assert.throws(() => parseQuote("2330", { msgArray: [{ ...row, ...change }] }));
  }
  assert.equal(parseQuote("2330", { msgArray: [{ ...row, t: undefined }] }).asOf, null);
});
