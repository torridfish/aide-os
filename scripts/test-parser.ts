/**
 * Unit checks for the block splitter + card resolver, including the two
 * spec-mandated fallback paths (unknown card type, invalid JSON).
 * Runs on plain Node (type stripping): `node scripts/test-parser.ts`.
 */
import assert from "node:assert/strict";
import { splitBlocks } from "../lib/aide-os/split-blocks.ts";
import { resolveCard } from "../lib/cards/resolve.ts";
import { cardSpecs } from "../lib/cards/schemas.ts";
import { buildSystemPrompt } from "../lib/cards/prompt.ts";

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`  ok  ${name}`);
}
const cards = (text: string, final = true) =>
  splitBlocks(text, { final }).filter((s) => s.kind === "card");
const resolve1 = (text: string) => {
  const c = cards(text)[0];
  assert.ok(c && c.kind === "card", "expected a card segment");
  return resolveCard(c);
};

console.log("parser:");

test("prose + valid weather card", () => {
  const segs = splitBlocks('Hi\n\n```card:weather\n{"city":"Tokyo","temp":18}\n```\nBye', { final: true });
  assert.deepEqual(segs.map((s) => s.kind), ["markdown", "card", "markdown"]);
  const r = resolve1('```card:weather\n{"city":"Tokyo","temp":18}\n```');
  assert.equal(r.type, "ok");
  if (r.type === "ok") assert.deepEqual(r.props, { city: "Tokyo", temp: 18, unit: "C" });
});

test("FALLBACK unknown card type → generic card with JSON (not dropped)", () => {
  const r = resolve1('```card:stocks\n{"ticker":"NVDA","price":1}\n```');
  assert.equal(r.type, "unknown");
  if (r.type === "unknown") assert.deepEqual(r.data, { ticker: "NVDA", price: 1 });
});

test("FALLBACK invalid JSON → raw text + error", () => {
  const raw = '{"city": "Tokyo", temp: 18,}';
  const r = resolve1("```card:weather\n" + raw + "\n```");
  assert.equal(r.type, "invalid-json");
  if (r.type === "invalid-json") {
    assert.equal(r.raw, raw);
    assert.ok(r.error.length > 0);
  }
});

test("FALLBACK invalid JSON in unknown card → still invalid-json", () => {
  assert.equal(resolve1("```card:nope\nnot json\n```").type, "invalid-json");
});

test("known card, schema violation → invalid-props (props never passed through)", () => {
  const r = resolve1('```card:weather\n{"city":"Tokyo","temp":"hot"}\n```');
  assert.equal(r.type, "invalid-props");
});

test("extra props are stripped by zod", () => {
  const r = resolve1('```card:weather\n{"city":"Tokyo","temp":18,"onclick":"alert(1)","style":{}}\n```');
  assert.equal(r.type, "ok");
  if (r.type === "ok") assert.ok(!("onclick" in (r.props as object)) && !("style" in (r.props as object)));
});

test("prototype keys never resolve as registry entries", () => {
  assert.equal(resolve1('```card:constructor\n{}\n```').type, "unknown");
  assert.equal(resolve1('```card:__proto__\n{}\n```').type, "unknown");
});

test("streaming: open card fence → pending skeleton", () => {
  const c = cards('Hi\n```card:weather\n{"city":"To', false);
  assert.equal(c.length, 1);
  assert.equal(resolveCard(c[0] as never).type, "pending");
});

test("streaming: closing fence without trailing newline stays pending", () => {
  const c = cards('```card:weather\n{"city":"Tokyo","temp":18}\n```', false);
  assert.equal(c[0].kind === "card" && c[0].status, "streaming");
});

test("streaming: closing fence line complete → hydrates", () => {
  const c = cards('```card:weather\n{"city":"Tokyo","temp":18}\n```\n', false);
  assert.equal(resolveCard(c[0] as never).type, "ok");
});

test("streaming: half-typed fence opener is held back (no code-block flash)", () => {
  const segs = splitBlocks("Hello\n``", { final: false });
  assert.deepEqual(segs, [{ kind: "markdown", text: "Hello" }]);
  assert.deepEqual(splitBlocks("Hello\n```car", { final: false }), [{ kind: "markdown", text: "Hello" }]);
});

test("stream ends without closing fence → unterminated", () => {
  assert.equal(resolve1('```card:weather\n{"city":"Tokyo"').type, "unterminated");
});

test("card syntax inside a normal code fence is left as code", () => {
  const segs = splitBlocks("````md\n```card:weather\n{}\n```\n````", { final: true });
  assert.deepEqual(segs.map((s) => s.kind), ["markdown"]);
});

test("tilde fences and case-insensitive card prefix", () => {
  const r = resolve1('~~~Card:List\n{"items":["a"]}\n~~~');
  assert.equal(r.type, "ok");
});

test("the model can answer without a card and each new card example validates", () => {
  assert.match(buildSystemPrompt(), /A complete reply can contain no cards/);
  assert.equal(cards("一加一等於二。").length, 0);
  for (const name of ["candles", "recipe", "explainer"] as const) {
    const result = resolve1(`\`\`\`card:${name}\n${JSON.stringify(cardSpecs[name].example)}\n\`\`\``);
    assert.equal(result.type, "ok");
  }
});

test("candlestick samples must be ordered and have a valid high-low range", () => {
  const sample = cardSpecs.candles.example;
  for (const candles of [
    [...sample.candles].reverse(),
    [{ ...sample.candles[0], high: 90 }, sample.candles[1]],
    [{ ...sample.candles[0], low: 106 }, sample.candles[1]],
  ]) {
    assert.equal(resolve1(`\`\`\`card:candles\n${JSON.stringify({ ...sample, candles })}\n\`\`\``).type, "invalid-props");
  }
});

test("candlestick data requires an allowed source label", () => {
  const { title, candles } = cardSpecs.candles.example;
  for (const source of [undefined, "exchange"]) {
    assert.equal(resolve1(`\`\`\`card:candles\n${JSON.stringify({ title, candles, source })}\n\`\`\``).type, "invalid-props");
  }
  assert.equal(resolve1(`\`\`\`card:candles\n${JSON.stringify({ title, candles, source: "user" })}\n\`\`\``).type, "ok");
});

console.log(`parser: ${passed} passed`);
