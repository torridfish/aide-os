import assert from "node:assert/strict";
import test from "node:test";
import type { UIMessage } from "ai";
import { getStageStatus, selectStage } from "../lib/stage.ts";

function message(id: string, role: "user" | "assistant", text: string, done = true): UIMessage {
  return {
    id,
    role,
    parts: [{ type: "text", text, ...(role === "assistant" ? { state: done ? "done" : "streaming" } : {}) }],
  } as UIMessage;
}

const weather = [
  "Tokyo is mild, with a small chance of rain.",
  "```card:weather",
  '{"city":"Tokyo","temp":18,"condition":"partly-cloudy"}',
  "```",
].join("\n");
const list = [
  "Bring a light layer.",
  "```card:list",
  '{"title":"Bring","items":["Light jacket","Umbrella"]}',
  "```",
].join("\n");

test("an empty conversation has a quiet stage without private history", () => {
  assert.deepEqual(selectStage([], false), { summary: "", card: undefined, liveCard: undefined });
  assert.deepEqual(selectStage([message("u1", "user", "My private question")], false), {
    summary: "", card: undefined, liveCard: undefined,
  });
});

test("the stage renders the assistant summary and primary card, not the user bubble", () => {
  const stage = selectStage([
    message("u1", "user", "Weather in Tokyo?"),
    message("a1", "assistant", weather),
  ], false);
  assert.equal(stage.summary, "Tokyo is mild, with a small chance of rain.");
  assert.equal(stage.card?.kind, "card");
  assert.equal(stage.card?.name, "weather");
  assert.equal(stage.card?.status, "closed");
  assert.ok(!stage.summary.includes("private"));
});

test("a reply without a card clears the stale card instead of pairing it with new prose", () => {
  const stage = selectStage([
    message("a1", "assistant", weather),
    message("u2", "user", "What time is it?"),
    message("a2", "assistant", "It is 3pm."),
  ], false);
  assert.equal(stage.markdown, "It is 3pm.");
  assert.equal(stage.card, undefined);
});

test("a later card replaces the earlier one and the summary comes from the same reply", () => {
  const stage = selectStage([
    message("a1", "assistant", weather),
    message("u2", "user", "What should I bring?"),
    message("a2", "assistant", list),
  ], false);
  assert.equal(stage.summary, "Bring a light layer.");
  assert.equal(stage.card?.name, "list");
  assert.equal(stage.card?.status, "closed");
  assert.ok(!stage.summary.includes("Tokyo"));
});

test("a multi-card reply pairs the selected card with its own summary", () => {
  const stage = selectStage([
    message("a1", "assistant", [
      "Tokyo is mild, with a small chance of rain.",
      "```card:weather",
      '{"city":"Tokyo","temp":18,"condition":"partly-cloudy"}',
      "```",
      "Bring a light layer.",
      "```card:list",
      '{"title":"Bring","items":["Light jacket","Umbrella"]}',
      "```",
    ].join("\n")),
  ], false);
  assert.equal(stage.summary, "Bring a light layer.");
  assert.equal(stage.card?.name, "list");
  assert.ok(!stage.summary.includes("Tokyo"));
});

test("a card-only reply keeps the stage card without inventing a summary", () => {
  const cardOnly = "```card:list\n{\"items\":[]}\n```";
  const stage = selectStage([message("a1", "assistant", cardOnly)], false);
  assert.equal(stage.summary, "");
  assert.equal(stage.card?.name, "list");
});

test("spoken summaries contain at most three explicit lines and exclude card bodies", () => {
  const stage = selectStage([
    message("a1", "assistant", [
      "First point.",
      "",
      "Second point.",
      "",
      "Third point.",
      "",
      "Fourth point.",
      "",
      "```card:list",
      '{"items":["not spoken"]}',
      "```",
    ].join("\n")),
  ], false);
  assert.deepEqual(stage.summary.split("\n"), ["First point.", "Second point.", "Third point."]);
  assert.ok(!stage.summary.includes("not spoken"));
});

test("listening, waiting, speaking and errors have distinct stage states", () => {
  assert.deepEqual(getStageStatus({ phase: "listening" }, "ready"), {
    tone: "listening", label: "聆聽中",
  });
  assert.deepEqual(getStageStatus({ phase: "thinking" }, "ready"), {
    tone: "waiting", label: "思考中",
  });
  assert.deepEqual(getStageStatus({ phase: "thinking" }, "streaming"), {
    tone: "waiting", label: "回覆中",
  });
  assert.deepEqual(getStageStatus({ phase: "speaking" }, "ready"), {
    tone: "speaking", label: "朗讀中",
  });
  assert.deepEqual(getStageStatus({ phase: "idle" }, "error", new Error("Upstream unavailable")), {
    tone: "error", label: "發生錯誤", detail: "Upstream unavailable",
  });
});

test("an unavailable voice browser is shown as an error state when idle", () => {
  assert.deepEqual(getStageStatus({ phase: "idle" }, "ready", undefined, "請用 HTTPS 開啟此頁面才能使用麥克風。"), {
    tone: "error", label: "語音不可用", detail: "請用 HTTPS 開啟此頁面才能使用麥克風。",
  });
  assert.deepEqual(getStageStatus({ phase: "idle" }, "submitted", undefined, "請用 HTTPS 開啟此頁面才能使用麥克風。"), {
    tone: "waiting", label: "思考中",
  });
});

test("an error outranks an unavailable voice browser", () => {
  assert.deepEqual(getStageStatus({ phase: "idle" }, "error", new Error("Upstream unavailable"), "此瀏覽器不支援語音對話。"), {
    tone: "error", label: "發生錯誤", detail: "Upstream unavailable",
  });
});

function assistantParts(id: string, parts: unknown[]): UIMessage {
  return { id, role: "assistant", parts } as unknown as UIMessage;
}

test("a price tool result becomes the stage card and its grounded summary", () => {
  const output = { ok: true, demo: true, symbol: "2330", name: "台積電", price: 123.45, currency: "TWD", asOf: "2025-01-02T13:30:00+08:00" };
  const stage = selectStage([
    message("u1", "user", "2330 的成交價？"),
    assistantParts("a1", [
      { type: "tool-getPrice", state: "output-available", output },
      { type: "text", text: "價格是 999，這是即時報價。" },
    ]),
  ], false);
  assert.equal(stage.liveCard?.type, "price");
  assert.equal(stage.liveCard?.state, "output-available");
  assert.equal(stage.card, undefined);
  assert.equal(stage.summary, "台積電 2330 成交 123.45 元。");
  assert.ok(!stage.summary.includes("999"));
});

test("a calendar tool result becomes the stage card and its grounded summary", () => {
  const output = {
    ok: true, demo: true, startDate: "2025-01-02", days: 1,
    events: [{ id: "e1", summary: "研究會議", start: "2025-01-02T09:00:00+08:00", end: "2025-01-02T10:00:00+08:00", allDay: false }],
  };
  const stage = selectStage([
    message("u1", "user", "2025年1月2日有什麼行程？"),
    assistantParts("a1", [
      { type: "tool-getCalendar", state: "output-available", output },
      { type: "text", text: "價格是 999，這是即時報價。" },
    ]),
  ], false);
  assert.equal(stage.liveCard?.type, "calendar");
  assert.equal(stage.liveCard?.state, "output-available");
  assert.equal(stage.card, undefined);
  assert.equal(stage.summary, "1 個行程，最早 研究會議 上午9:00。");
  assert.ok(!stage.summary.includes("999"));
});

test("a live tool failure keeps the fallback stage card without a second explanation", () => {
  const failedPrice = selectStage([
    assistantParts("a1", [{ type: "tool-getPrice", state: "output-available", output: { ok: false, symbol: "0050", demo: true } }]),
  ], false);
  assert.equal(failedPrice.liveCard?.type, "price");
  assert.equal(failedPrice.summary, "");

  const toolError = selectStage([
    assistantParts("a2", [{ type: "tool-getCalendar", state: "output-error" }]),
  ], false);
  assert.equal(toolError.liveCard?.type, "calendar");
  assert.equal(toolError.summary, "");

  const invalidCalendar = selectStage([
    assistantParts("a3", [{ type: "tool-getCalendar", state: "output-available", output: {} }]),
  ], false);
  assert.equal(invalidCalendar.liveCard?.type, "calendar");
  assert.equal(invalidCalendar.summary, "");
});

test("interrupting a reply clears its incomplete card from the stage until the next reply", () => {
  const messages = [assistantParts("a1", [{ type: "tool-getPrice", state: "input-available" }])];
  const pending = selectStage(messages, true);
  assert.equal(pending.liveCard?.type, "price");
  assert.equal(pending.summary, "正在查詢成交價…");
  assert.deepEqual(selectStage(messages, false, "a1"), { summary: "", card: undefined, liveCard: undefined });
  assert.equal(selectStage([...messages, message("a2", "assistant", "收到。")], false, "a1").markdown, "收到。");
});

test("prose without a card preserves Markdown lists, code and tables", () => {
  const markdown = ["文字回覆。", "1. 開啟終端機。\n2. 輸入指令。", "```sh\nls -la\n```", "| 參數 | 用途 |\n| --- | --- |\n| -a | 隱藏檔案 |", "最後一段。"].join("\n\n");
  const stage = selectStage([message("a1", "assistant", markdown)], false);
  assert.equal(stage.markdown, markdown);
  assert.equal(stage.summary, "");
  assert.equal(stage.card, undefined);
});

test("a Markdown reply keeps raw HTML, scripts and remote images out of the stage text", () => {
  const markdown = [
    "安全回覆。",
    '<img src=x onerror="alert(1)">',
    "<script>alert('x')</script>",
    "![remote](https://example.test/tracker.png)",
    "[bad](javascript:alert(1))",
  ].join("\n\n");
  const stage = selectStage([message("a1", "assistant", markdown)], false);
  assert.equal(stage.markdown, markdown);
  assert.equal(stage.card, undefined);
});

test("a text-only reply clears a stale live card", () => {
  const output = { ok: true, demo: true, symbol: "2330", name: "台積電", price: 123.45, currency: "TWD", asOf: null };
  const stage = selectStage([
    assistantParts("a1", [{ type: "tool-getPrice", state: "output-available", output }]),
    message("u2", "user", "謝謝"),
    message("a2", "assistant", "不客氣。"),
  ], false);
  assert.equal(stage.liveCard, undefined);
  assert.equal(stage.card, undefined);
  assert.equal(stage.markdown, "不客氣。");
});
