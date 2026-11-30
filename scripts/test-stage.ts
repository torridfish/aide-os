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
  assert.deepEqual(selectStage([], false), { summary: "", card: undefined });
  assert.deepEqual(selectStage([message("u1", "user", "My private question")], false), {
    summary: "",
    card: undefined,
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
  assert.equal(stage.summary, "It is 3pm.");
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
  assert.deepEqual(getStageStatus({ phase: "listening" }, false), {
    tone: "listening", label: "Listening", detail: "Speak naturally. I’m listening.",
  });
  assert.deepEqual(getStageStatus({ phase: "thinking" }, false), {
    tone: "waiting", label: "Thinking", detail: "Waiting for a reply…",
  });
  assert.deepEqual(getStageStatus({ phase: "speaking" }, false), {
    tone: "speaking", label: "Speaking", detail: "Reading the reply aloud…",
  });
  assert.deepEqual(getStageStatus({ phase: "idle" }, false, new Error("Upstream unavailable")), {
    tone: "error", label: "Something went wrong", detail: "Upstream unavailable",
  });
});

test("an unavailable voice browser is not an error state", () => {
  assert.deepEqual(getStageStatus({ phase: "idle" }, false, undefined, "This browser does not support voice chat."), {
    tone: "idle", label: "Voice unavailable", detail: "This browser does not support voice chat.",
  });
});
