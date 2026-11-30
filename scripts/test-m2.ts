import assert from "node:assert/strict";
import test from "node:test";
import { createVoiceLoop, type Recognition, type VoiceState, type VoiceWindow } from "../lib/voice/loop.ts";
import { Chat } from "@ai-sdk/react";
import type { UIMessage, UIMessageChunk } from "ai";
import { sendVoiceMessage } from "../lib/voice/chat.ts";
import { spokenText } from "../lib/voice/spoken-text.ts";

test("speak prose and link labels, skipping code and all card bodies", () => {
  const reply = [
    "# **Tokyo** today", "~~~~CARD:weather", '{"city":"Tokyo"}', "~~~~",
    "See [the forecast](https://example.com).", "```js", "console.log(1)", "```",
    "~~~card:unknown", "broken JSON in an unfinished card",
  ].join("\n");
  assert.equal(spokenText(reply), "Tokyo today\nSee the forecast.");
  assert.equal(spokenText("```card:list\n{}\n```"), "");
});

test("the chat stream keeps the card and returns completed prose for playback", async () => {
  const card = "\n```card:list\n{\"items\":[]}\n```";
  const chat = new Chat<UIMessage>({ transport: {
    reconnectToStream: async () => null,
    sendMessages: async () => new ReadableStream<UIMessageChunk>({ start(controller) {
      controller.enqueue({ type: "text-start", id: "p" });
      for (const delta of ["**Sunny**.", card]) controller.enqueue({ type: "text-delta", id: "p", delta });
      controller.enqueue({ type: "text-end", id: "p" });
      controller.close();
    } }),
  } });
  assert.equal(await sendVoiceMessage(chat, "Forecast?"), "Sunny.");
  assert.deepEqual(chat.messages.map((m) => m.role), ["user", "assistant"]);
  const part = chat.messages[1].parts[0];
  assert.equal(part.type === "text" && part.text, "**Sunny**." + card);
});

test("voice reads the price tool output instead of contradictory model prose", async () => {
  const output = { ok: true, demo: true, symbol: "2330", name: "台積電", price: 123.45, currency: "TWD", asOf: "2025-01-02T13:30:00+08:00" };
  const chat = new Chat<UIMessage>({ transport: {
    reconnectToStream: async () => null,
    sendMessages: async () => new ReadableStream<UIMessageChunk>({ start(controller) {
      controller.enqueue({ type: "tool-input-available", toolCallId: "p", toolName: "getPrice", input: { symbol: "2330" } });
      controller.enqueue({ type: "tool-output-available", toolCallId: "p", output });
      controller.enqueue({ type: "text-start", id: "p" });
      controller.enqueue({ type: "text-delta", id: "p", delta: "The price is 999. No demo label." });
      controller.enqueue({ type: "text-end", id: "p" });
      controller.close();
    } }),
  } });
  assert.equal(await sendVoiceMessage(chat, "Price?"), "模擬資料：台積電，代號 2330，成交價 123.45 新台幣，每交易單位，成交時間 2025-01-02T13:30:00+08:00。");
});

function fixture(overrides: Partial<VoiceWindow> = {}) {
  const mics: Mic[] = [];
  class Mic implements Recognition {
    lang = "";
    continuous = true;
    interimResults = true;
    aborted = false;
    onstart: Recognition["onstart"] = null;
    onresult: Recognition["onresult"] = null;
    onend: Recognition["onend"] = null;
    onerror: Recognition["onerror"] = null;
    start() { mics.push(this); this.onstart?.(); }
    abort() { this.aborted = true; this.onend?.(); }
    result(text: string, isFinal = true) {
      this.onresult?.({ results: [{ isFinal, 0: { transcript: text } }] });
    }
  }
  class Utterance {
    text: string;
    constructor(text: string) { this.text = text; }
    onend?: () => void;
    onerror?: () => void;
  }
  const audio: Utterance[] = [];
  let cancelled = false;
  const win = {
    isSecureContext: true, navigator: { language: "zh-TW" }, webkitSpeechRecognition: Mic,
    SpeechSynthesisUtterance: Utterance,
    speechSynthesis: { speak: (u: Utterance) => audio.push(u), cancel: () => { cancelled = true; } },
  };
  const sent: string[] = [];
  const states: VoiceState[] = [];
  let respond!: (text: string) => void;
  let fail!: () => void;
  const loop = createVoiceLoop({ ...win, ...overrides } as unknown as VoiceWindow, async (text) => {
    sent.push(text);
    return new Promise<string>((resolve, reject) => { respond = resolve; fail = reject; });
  }, (state) => states.push(state));
  return { loop, win, mics, audio, sent, states, cancelled: () => cancelled,
    async reply(text: string) { respond(text); await new Promise(setImmediate); },
    async reject() { fail(); await new Promise(setImmediate); },
  };
}

test("one tap sends a final once, speaks with the mic closed, then listens again", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { loop, mics, audio, sent, states, reply } = fixture();
  loop.start();
  loop.start();
  assert.equal(mics.length, 1);
  const [mic] = mics;
  assert.equal(mic.lang, "zh-TW");
  mic.result("draft", false);
  mic.result("Weather?");
  mic.result("Weather?");
  mic.onend?.();
  mic.onend?.();
  assert.deepEqual(sent, ["Weather?"]);
  await reply("Sunny.");
  assert.deepEqual(audio.map((u) => u.text), ["Sunny."]);
  mic.result("Sunny.");
  mic.onend?.();
  t.mock.timers.tick(2000);
  assert.equal(mics.length, 1);
  assert.equal(sent.length, 1);
  audio[0].onend?.();
  t.mock.timers.tick(2000);
  assert.equal(mics.length, 2);
  assert.deepEqual(states.map((s) => s.phase), ["starting", "listening", "thinking", "speaking", "restarting", "starting", "listening"]);
  loop.stop();
});

test("long replies use short utterances and keep listening paused through the last one", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { loop, mics, audio, reply } = fixture();
  loop.start();
  mics[0].result("read");
  mics[0].onend?.();
  const sentence = "今天會下雨。";
  const long = sentence.repeat(800);
  await reply(long);
  for (let i = 0; i < audio.length; i++) {
    assert.ok(audio[i].text.length <= 240);
    assert.equal(mics.length, 1);
    audio[i].onend?.();
  }
  assert.equal(audio.map((u) => u.text).join(""), long);
  t.mock.timers.tick(2000);
  assert.equal(mics.length, 2);
  loop.stop();
});

test("silence and a card-only reply rearm without inventing speech", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { loop, mics, audio, sent, reply } = fixture();
  loop.start();
  mics[0].onerror?.({ error: "no-speech" });
  mics[0].onend?.();
  t.mock.timers.tick(2000);
  assert.equal(sent.length, 0);
  mics[1].result("List?");
  mics[1].onend?.();
  await reply(spokenText("```card:list\n{}\n```"));
  t.mock.timers.tick(2000);
  assert.equal(mics.length, 3);
  assert.equal(audio.length, 0);
  loop.stop();
});

test("stop invalidates late recognition, chat, speech and scheduled restarts", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { loop, mics, audio, sent, states, reply, cancelled } = fixture();
  loop.start();
  loop.stop();
  assert.equal(mics[0].aborted, true);
  mics[0].result("late");
  mics[0].onend?.();
  assert.deepEqual(sent, []);
  loop.start();
  mics[1].result("first");
  mics[1].onend?.();
  loop.stop();
  loop.start();
  await reply("stale reply");
  assert.equal(audio.length, 0);
  mics[2].result("second");
  mics[2].onend?.();
  await reply("answer");
  loop.stop();
  assert.equal(cancelled(), true);
  audio[0].onend?.();
  t.mock.timers.tick(2000);
  assert.equal(mics.length, 3);
  loop.start();
  mics[3].onend?.();
  loop.stop();
  t.mock.timers.tick(2000);
  assert.equal(mics.length, 4);
  assert.equal(states.at(-1)?.phase, "idle");
});

test("denied microphone permission ends capture without retry", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { loop, mics, states } = fixture();
  loop.start();
  mics[0].onerror?.({ error: "not-allowed" });
  mics[0].onend?.();
  t.mock.timers.tick(2000);
  assert.equal(mics.length, 1);
  assert.equal(states.at(-1)?.phase, "idle");
  assert.match(states.at(-1)?.notice ?? "", /permission denied.*type/i);
});

test("unsupported browser and insecure context explain why voice is unavailable", () => {
  for (const missing of [{ webkitSpeechRecognition: undefined }, { speechSynthesis: undefined },
    { SpeechSynthesisUtterance: undefined }, { isSecureContext: false }]) {
    const { loop, mics, states } = fixture(missing);
    assert.ok(loop.unavailable);
    loop.start();
    assert.equal(mics.length, 0);
    assert.equal(states.at(-1)?.phase, "idle");
  }
});

test("request and playback failures return to text chat", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { loop, mics, audio, states, reject, reply } = fixture();
  loop.start();
  mics[0].result("hi");
  mics[0].onend?.();
  await reject();
  assert.equal(states.at(-1)?.phase, "idle");
  loop.start();
  mics[1].result("hi");
  mics[1].onend?.();
  await reply("Hello");
  audio[0].onerror?.();
  audio[0].onend?.();
  t.mock.timers.tick(2000);
  assert.equal(mics.length, 2);
  assert.equal(states.at(-1)?.phase, "idle");
});
