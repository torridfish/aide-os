import assert from "node:assert/strict";
import test from "node:test";
import { hasSuccessfulPrice, parseQuote } from "../lib/live/price.ts";
import { priceTools } from "../lib/live/tools.ts";
import { spokenPrice } from "../lib/live/speech.ts";

const row = { c: "2330", n: "台積電", z: "123.4500", y: "121.0000", d: "20261127", t: "13:30:00" };
test("quote uses the requested instrument, last trade and exchange time", () => {
  assert.deepEqual(parseQuote("2330", { msgArray: [row] }), {
    symbol: "2330", name: "台積電", price: 123.45, previousClose: 121, currency: "TWD", asOf: "2026-11-27T13:30:00+08:00",
  });
});
test("missing or mismatched trades never substitute yesterday's close", () => {
  for (const change of [{ c: "0050" }, { z: "-", y: "90" }, { z: "" }, { z: "Infinity" }]) {
    assert.throws(() => parseQuote("2330", { msgArray: [{ ...row, ...change }] }));
  }
  assert.equal(parseQuote("2330", { msgArray: [{ ...row, t: undefined }] }).asOf, null);
});

test("a missing or invalid previous close leaves the last trade usable", () => {
  for (const y of [undefined, null, "-", "0", "Infinity", 121]) {
    const quote = parseQuote("2330", { msgArray: [{ ...row, y }] });
    assert.equal(quote.price, 123.45);
    assert.equal(quote.previousClose, undefined);
  }
});

test("demo never supplies a different instrument and live errors are logged", async (t) => {
  const error = t.mock.method(console, "error", () => {});
  const tool = priceTools("demo")!.getPrice;
  assert.deepEqual(await tool.execute!({ symbol: "0050" }, { toolCallId: "t", messages: [] }), { ok: false, symbol: "0050", demo: true });
  process.env.AIDE_OS_HERMES_BIN = "/bin/false";
  error.mock.resetCalls();
  const live = priceTools("hermes")!.getPrice;
  assert.deepEqual(await live.execute!({ symbol: "2330" }, { toolCallId: "t", messages: [] }), { ok: false, symbol: "2330", demo: false });
  assert.equal(error.mock.callCount(), 1);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(async () => {
    await live.execute!({ symbol: "2330" }, { toolCallId: "t", messages: [], abortSignal: controller.signal });
  });
  delete process.env.AIDE_OS_HERMES_BIN;
});

test("confirmation requires an available, valid and successful quote", () => {
  const output = { ok: true, demo: false, symbol: "2330", name: "台積電", price: 2280, currency: "TWD", asOf: null };
  const part = { type: "tool-getPrice", state: "output-available", output };
  assert.equal(hasSuccessfulPrice([part]), true);
  assert.equal(hasSuccessfulPrice([{ ...part, state: "input-available" }]), false);
  assert.equal(hasSuccessfulPrice([{ ...part, output: { ...output, ok: false } }]), false);
  assert.equal(hasSuccessfulPrice([{ ...part, output: { wrong: true } }]), false);
});

test("voice summary uses the checked result, source time and demo label", () => {
  const output = { ok: true as const, demo: true, symbol: "2330", name: "台積電", price: 123.45, currency: "TWD" as const, asOf: "2025-01-02T13:30:00+08:00" };
  assert.equal(spokenPrice(output), "模擬資料：台積電，代號 2330，成交價 123.45 新台幣，每股，成交時間 2025年1月2日 下午1:30。");
  assert.equal(spokenPrice({ ...output, demo: false }), "台積電，代號 2330，成交價 123.45 新台幣，每股，成交時間 2025年1月2日 下午1:30。");
  assert.equal(spokenPrice({ ok: false, demo: true, symbol: "2330" }), "無法取得 2330 的成交價，請稍後再試。");
});
