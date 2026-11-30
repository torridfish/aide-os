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

test("a new answer keeps the last card until its replacement starts streaming", () => {
  const messages = [message("a1", "assistant", weather), message("u2", "user", "What should I bring?")];
  assert.equal(selectStage(messages, true).card?.name, "weather");

  messages.push(message("a2", "assistant", "Bring a light layer.", false));
  const proseOnly = selectStage(messages, true);
  assert.equal(proseOnly.summary, "Bring a light layer.");
  assert.equal(proseOnly.card?.name, "weather");

  messages[2] = message("a2", "assistant", list, false);
  const replacement = selectStage(messages, true);
  assert.equal(replacement.card?.name, "list");
  assert.equal(replacement.card?.status, "streaming");
  assert.equal(replacement.summary, "Bring a light layer.");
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
