import assert from "node:assert/strict";
import test from "node:test";
import type { UIMessage } from "ai";
import {
  HISTORY_LIMIT,
  HISTORY_STORAGE_KEY,
  conversationPreview,
  conversationTitle,
  emptyHistory,
  loadHistory,
  mergeActiveMessages,
  mergeWithStored,
  parseHistory,
  pastConversations,
  saveHistory,
  selectConversation,
  startConversation,
  type HistoryStorage,
} from "../lib/history/store.ts";

function message(id: string, role: "user" | "assistant", text: string): UIMessage {
  return { id, role, parts: [{ type: "text", text }] } as UIMessage;
}

function memoryStorage(initial?: string) {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set(HISTORY_STORAGE_KEY, initial);
  const storage: HistoryStorage & { data: Map<string, string> } = {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
  return storage;
}

const turn = (id: string, text = "東京天氣如何？", base = 1_700_000_000_000) => [
  { message: message(`u-${id}`, "user", text), at: base },
  { message: message(`a-${id}`, "assistant", "東京現在多雲時晴。"), at: base + 1_000 },
];

test("a first visit starts one empty active conversation", () => {
  const history = loadHistory(memoryStorage(), 1_700_000_000_000);
  assert.equal(history.conversations.length, 1);
  assert.equal(history.conversations[0].id, history.activeId);
  assert.deepEqual(pastConversations(history), []);
});

test("a stored conversation round-trips with its message times", () => {
  const storage = memoryStorage();
  const history = loadHistory(storage, 1_700_000_000_000);
  saveHistory(storage, mergeActiveMessages(history, turn("a"), 1_700_000_500_000));

  const reloaded = loadHistory(storage, 1_700_000_900_000);
  const active = reloaded.conversations.find((conversation) => conversation.id === reloaded.activeId);
  assert.equal(active?.messages.length, 2);
  assert.equal(active?.messages[0].message.id, "u-a");
  assert.equal(active?.messages[0].at, 1_700_000_000_000);
  assert.equal(active?.updatedAt, 1_700_000_001_000, "the stamp is the last message time, not the save time");
});

test("a corrupted or unknown entry is ignored instead of reaching the renderer", () => {
  assert.deepEqual(parseHistory({ activeId: "x", conversations: "nope" }), undefined);
  assert.deepEqual(parseHistory({ conversations: [] }), undefined);
  assert.deepEqual(parseHistory({ activeId: "x", conversations: [] }), undefined);
  assert.deepEqual(parseHistory({ activeId: "x", conversations: [{ id: "x" }] }), undefined);
  assert.equal(loadHistory(memoryStorage("{not json"), 1).conversations.length, 1);
  assert.equal(loadHistory(memoryStorage(JSON.stringify({ activeId: 1 })), 1).conversations.length, 1);
  const unknownField = parseHistory({
    activeId: "x",
    conversations: [{
      id: "x",
      startedAt: 1,
      updatedAt: 2,
      messages: [{ at: 3, message: { id: "m", role: "user", parts: [{ type: "text", text: "hi", extra: true }] } }],
    }],
  });
  assert.equal(unknownField?.conversations[0].messages[0].message.parts.length, 1);
});

test("blocked storage keeps the conversation working in memory", () => {
  const storage: HistoryStorage = {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("quota");
    },
  };
  assert.equal(loadHistory(storage, 5).conversations.length, 1);
  assert.equal(saveHistory(storage, emptyHistory(5)), false);
  assert.equal(saveHistory(undefined, emptyHistory(5)), false);
});

test("the past list excludes the active conversation and sorts newest first", () => {
  let history = loadHistory(memoryStorage(), 1_000);
  history = mergeActiveMessages(history, turn("old", "舊的", 1_700_000_000_000), 2_000);
  history = startConversation(history, 3_000);
  history = mergeActiveMessages(history, turn("new", "新的", 1_700_100_000_000), 4_000);
  history = startConversation(history, 5_000);

  const past = pastConversations(history);
  assert.deepEqual(past.map((conversation) => conversation.id.length > 0), [true, true]);
  assert.ok(past[0].updatedAt > past[1].updatedAt, "newest conversation first");
  assert.ok(!past.some((conversation) => conversation.id === history.activeId), "the live conversation stays out of the list");
  assert.equal(pastConversations(history).length, 2, "empty drafts are not listed");
});

test("starting a new conversation keeps the one being left", () => {
  let history = loadHistory(memoryStorage(), 1_000);
  history = mergeActiveMessages(history, turn("left"), 2_000);
  const leftId = history.activeId;
  history = startConversation(history, 3_000);

  assert.notEqual(history.activeId, leftId);
  assert.equal(pastConversations(history).length, 1);
  assert.equal(pastConversations(history)[0].id, leftId);
  assert.equal(pastConversations(history)[0].messages.length, 2);
});

test("selecting a saved conversation makes it current and keeps the other one", () => {
  let history = loadHistory(memoryStorage(), 1_000);
  history = mergeActiveMessages(history, turn("first"), 2_000);
  const firstId = history.activeId;
  history = startConversation(history, 3_000);
  history = mergeActiveMessages(history, turn("second"), 3_500);
  const secondId = history.activeId;

  const selected = selectConversation(history, firstId, 4_000);
  assert.equal(selected.activeId, firstId);
  const active = selected.conversations.find((conversation) => conversation.id === firstId);
  assert.equal(active?.messages.length, 2);
  assert.deepEqual(pastConversations(selected).map((conversation) => conversation.id), [secondId]);
  assert.equal(
    selected.conversations.find((conversation) => conversation.id === secondId)?.messages.length,
    2,
    "the conversation being left keeps its messages",
  );
});

test("old conversations are dropped once the limit is reached", () => {
  let history = loadHistory(memoryStorage(), 0);
  for (let i = 0; i < HISTORY_LIMIT + 5; i++) {
    history = mergeActiveMessages(history, turn(`n${i}`), i + 1);
    history = startConversation(history, i + 1);
  }
  assert.equal(pastConversations(history).length, HISTORY_LIMIT);
  assert.ok(!pastConversations(history).some((conversation) => conversation.messages[0].message.id === "u-n0"));
});

test("a row is labelled by the first question and previewed with prose only", () => {
  const history = mergeActiveMessages(loadHistory(memoryStorage(), 1_000), [
    { message: message("u1", "user", "  東京天氣如何？ "), at: 1_000 },
    {
      message: {
        id: "a1",
        role: "assistant",
        parts: [{ type: "text", text: ["多雲時晴。", "```card:weather", '{"city":"東京"}', "```"].join("\n") }],
      } as UIMessage,
      at: 2_000,
    },
  ], 2_000);
  const conversation = history.conversations[0];
  assert.equal(conversationTitle(conversation), "東京天氣如何？");
  assert.equal(conversationPreview(conversation), "多雲時晴。");
  assert.equal(conversationTitle({ ...conversation, messages: [] }), "新的對話");
  assert.equal(
    conversationTitle({ ...conversation, messages: [{ message: message("u2", "user", "一".repeat(40)), at: 1 }] }),
    `${"一".repeat(22)}…`,
  );
});

test("a reload or a switch does not move the conversation's stamp", () => {
  const storage = memoryStorage();
  let history = loadHistory(storage, 1_000);
  history = mergeActiveMessages(history, turn("kept"), 2_000);
  saveHistory(storage, history);
  const leftId = history.activeId;

  // A later visit loads the store, leaves the conversation, and comes back.
  history = loadHistory(storage, 90_000);
  history = startConversation(history, 90_000);
  history = selectConversation(history, leftId, 90_000);
  const kept = history.conversations.find((conversation) => conversation.id === leftId);
  assert.equal(kept?.updatedAt, 1_700_000_001_000, "the list stamp stays at the last message time");

  const reselected = parseHistory(JSON.parse(storage.getItem(HISTORY_STORAGE_KEY)!));
  assert.equal(
    reselected?.conversations.find((conversation) => conversation.id === leftId)?.updatedAt,
    1_700_000_001_000,
  );
});

test("a malformed message is dropped without losing the readable ones", () => {
  const history = parseHistory({
    activeId: "second",
    conversations: [{
      id: "first",
      startedAt: 1,
      updatedAt: 9,
      messages: [
        { at: 1, message: { id: "u1", role: "user", parts: [{ type: "text", text: "保留這一句" }] } },
        { at: 2, message: { id: "a1", role: "assistant", parts: [{ type: "text", text: 42 }] } },
        { at: 3, message: { id: "a2", role: "assistant", parts: [{ type: "text" }] } },
        { at: 4, message: { id: "a3", role: "assistant", parts: [{ type: "tool-getPrice", state: "output-available" }] } },
        { at: "soon", message: { id: "u2", role: "user", parts: [] } },
      ],
    }, {
      id: "second",
      startedAt: 5,
      updatedAt: 5,
      messages: [],
    }],
  });
  const first = history?.conversations.find((conversation) => conversation.id === "first");
  assert.deepEqual(first?.messages.map((entry) => entry.message.id), ["u1", "a3"]);
  assert.equal(first?.updatedAt, 4, "the stamp follows the last surviving message");
});

test("a conversation saved by another tab survives the next write", () => {
  const storage = memoryStorage();
  let mine = loadHistory(storage, 1_000);
  mine = mergeActiveMessages(mine, turn("mine", "我的問題", 1_700_000_000_000), 1_700_000_001_000);

  // Another tab wrote its own conversation after this tab loaded.
  let other = loadHistory(storage, 1_000);
  other = mergeActiveMessages(other, turn("other", "另一個分頁", 1_700_200_000_000), 1_700_200_001_000);

  const merged = mergeWithStored(mine, other);
  const titles = merged.conversations.map(conversationTitle).sort();
  assert.deepEqual(titles, ["我的問題", "另一個分頁"].sort());
  assert.equal(merged.activeId, mine.activeId, "the writing tab keeps its own conversation");
  assert.equal(
    merged.conversations.find((conversation) => conversation.id === mine.activeId)?.messages.length,
    2,
  );
});

test("one broken conversation record does not wipe the saved history", () => {
  const history = parseHistory({
    activeId: "gone",
    conversations: [
      { id: "broken", startedAt: 1 },
      "not a conversation",
      {
        id: "kept",
        startedAt: 10,
        updatedAt: 12,
        messages: [{ at: 11, message: { id: "u1", role: "user", parts: [{ type: "text", text: "還在" }] } }],
      },
    ],
  });
  assert.equal(history?.conversations.length, 1);
  assert.equal(history?.activeId, "kept", "a missing active id falls back to a readable conversation");
  assert.equal(history?.conversations[0].messages[0].message.id, "u1");
});
