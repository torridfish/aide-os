import type { UIMessage } from "ai";
import { z } from "zod";
import { splitBlocks } from "../aide-os/split-blocks.ts";

/**
 * Conversations the browser keeps for the history panel.
 *
 * The store is deliberately small and local-only: it survives reloads and new
 * conversations, and it never leaves the device. Every read validates the
 * parsed value, so a truncated or hand-edited entry cannot reach the renderer.
 */
export const HISTORY_STORAGE_KEY = "aide-os:history:v1";
/** Past conversations kept outside the active one. */
export const HISTORY_LIMIT = 24;
const TITLE_LENGTH = 22;
const PREVIEW_LENGTH = 44;

export interface StoredMessage {
  message: UIMessage;
  at: number;
}

export interface StoredConversation {
  id: string;
  startedAt: number;
  updatedAt: number;
  messages: StoredMessage[];
}

export interface ConversationHistory {
  activeId: string;
  conversations: StoredConversation[];
}

export interface HistoryStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const partSchema = z.looseObject({ type: z.string().min(1) });
const messageSchema = z.looseObject({
  id: z.string().min(1),
  role: z.enum(["user", "assistant"]),
  parts: z.array(partSchema),
});
const entrySchema = z.object({ at: z.number().finite(), message: messageSchema });
const conversationSchema = z.object({
  id: z.string().min(1),
  startedAt: z.number().finite(),
  updatedAt: z.number().finite(),
  messages: z.array(z.unknown()),
});
const historySchema = z.object({
  activeId: z.string().min(1).optional(),
  // Conversations are validated one at a time, so one broken record does not
  // take the rest of the saved history with it.
  conversations: z.array(z.unknown()),
});

/** A text part must carry a string, or the renderer would print `undefined`. */
function rendersSafely(message: z.infer<typeof messageSchema>): boolean {
  return message.parts.every((part) => part.type !== "text" || typeof part.text === "string");
}

export function newConversationId(): string {
  const crypto = globalThis.crypto;
  if (crypto && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function emptyConversation(now: number): StoredConversation {
  return { id: newConversationId(), startedAt: now, updatedAt: now, messages: [] };
}

export function emptyHistory(now: number): ConversationHistory {
  const conversation = emptyConversation(now);
  return { activeId: conversation.id, conversations: [conversation] };
}

function messageText(message: UIMessage): string {
  return message.parts.flatMap((part) => (part.type === "text" ? [part.text] : [])).join(" ");
}

/** Prose only: a preview should not leak raw card fences. */
function proseText(message: UIMessage): string {
  return splitBlocks(messageText(message), { final: true })
    .flatMap((segment) => (segment.kind === "markdown" ? [segment.text] : []))
    .join(" ");
}

function clip(text: string, limit: number): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > limit ? `${flat.slice(0, limit).trimEnd()}…` : flat;
}

/** The first thing the user said, which is the most useful list label. */
export function conversationTitle(conversation: StoredConversation): string {
  const first = conversation.messages.find((entry) => entry.message.role === "user");
  const text = first ? proseText(first.message) : "";
  return clip(text, TITLE_LENGTH) || "新的對話";
}

/** The last thing either side said, so a list row hints at what it holds. */
export function conversationPreview(conversation: StoredConversation): string {
  const last = conversation.messages.at(-1);
  if (!last) return "";
  const text = proseText(last.message);
  if (text.trim()) return clip(text, PREVIEW_LENGTH);
  const hasCard = last.message.parts.some((part) => part.type.startsWith("tool-"));
  return hasCard ? "已顯示卡片" : "";
}

function byUpdatedDesc(a: StoredConversation, b: StoredConversation): number {
  return b.updatedAt - a.updatedAt || b.startedAt - a.startedAt;
}

/** Keep the active conversation plus the newest past ones, and drop empty drafts. */
export function pruneConversations(history: ConversationHistory): ConversationHistory {
  const active = history.conversations.find((conversation) => conversation.id === history.activeId);
  const past = history.conversations
    .filter((conversation) => conversation.id !== history.activeId && conversation.messages.length > 0)
    .sort(byUpdatedDesc)
    .slice(0, HISTORY_LIMIT);
  return {
    activeId: history.activeId,
    conversations: active ? [active, ...past] : past,
  };
}

export function pastConversations(history: ConversationHistory): StoredConversation[] {
  return history.conversations
    .filter((conversation) => conversation.id !== history.activeId && conversation.messages.length > 0)
    .sort(byUpdatedDesc);
}

/** Copy the live chat messages into the active conversation and save the result. */
export function mergeActiveMessages(
  history: ConversationHistory,
  messages: StoredMessage[],
  now: number,
): ConversationHistory {
  const active = history.conversations.find((conversation) => conversation.id === history.activeId);
  const next: StoredConversation = active
    ? { ...active, updatedAt: messages.at(-1)?.at ?? active.updatedAt, messages }
    : { id: history.activeId, startedAt: now, updatedAt: now, messages };
  const others = history.conversations.filter((conversation) => conversation.id !== history.activeId);
  return pruneConversations({ activeId: history.activeId, conversations: [next, ...others] });
}

/** Make an existing conversation current. Its messages become the live chat. */
export function selectConversation(history: ConversationHistory, id: string, now: number): ConversationHistory {
  const target = history.conversations.find((conversation) => conversation.id === id)
    ?? { id, startedAt: now, updatedAt: now, messages: [] };
  const others = history.conversations.filter((conversation) => conversation.id !== id);
  return pruneConversations({ activeId: id, conversations: [target, ...others] });
}

/** Start an empty conversation and keep everything already saved, incl. the one being left. */
export function startConversation(history: ConversationHistory, now: number): ConversationHistory {
  const conversation = emptyConversation(now);
  const kept = history.conversations.filter((entry) => entry.messages.length > 0);
  return pruneConversations({ activeId: conversation.id, conversations: [conversation, ...kept] });
}

function reviveConversation(raw: unknown): StoredConversation | undefined {
  const parsed = conversationSchema.safeParse(raw);
  if (!parsed.success) return undefined;
  const conversation = parsed.data;
  const messages = conversation.messages.flatMap((entry) => {
    const message = entrySchema.safeParse(entry);
    if (!message.success || !rendersSafely(message.data.message)) return [];
    return [{ at: message.data.at, message: message.data.message as unknown as UIMessage }];
  });
  return {
    id: conversation.id,
    startedAt: conversation.startedAt,
    updatedAt: messages.at(-1)?.at ?? conversation.updatedAt,
    messages,
  };
}

function revive(raw: z.infer<typeof historySchema>): ConversationHistory {
  const conversations = raw.conversations.flatMap((entry) => reviveConversation(entry) ?? []);
  const activeId = conversations.some((conversation) => conversation.id === raw.activeId)
    ? raw.activeId!
    : (conversations[0]?.id ?? "");
  return { activeId, conversations };
}

/**
 * Keep the conversations another tab saved while this tab writes its own.
 * The tab that is writing always owns its active conversation.
 */
export function mergeWithStored(local: ConversationHistory, stored: ConversationHistory): ConversationHistory {
  const byId = new Map<string, StoredConversation>();
  for (const conversation of stored.conversations) byId.set(conversation.id, conversation);
  for (const conversation of local.conversations) {
    const existing = byId.get(conversation.id);
    const mine = conversation.id === local.activeId;
    if (!existing || mine || conversation.updatedAt >= existing.updatedAt) byId.set(conversation.id, conversation);
  }
  return pruneConversations({ activeId: local.activeId, conversations: [...byId.values()] });
}

export function parseHistory(value: unknown): ConversationHistory | undefined {
  const parsed = historySchema.safeParse(value);
  if (!parsed.success) return undefined;
  const history = revive(parsed.data);
  if (history.conversations.length === 0) return undefined;
  return pruneConversations(history);
}

export function loadHistory(storage: HistoryStorage | undefined, now: number): ConversationHistory {
  if (!storage) return emptyHistory(now);
  try {
    const raw = storage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return emptyHistory(now);
    return parseHistory(JSON.parse(raw)) ?? emptyHistory(now);
  } catch {
    return emptyHistory(now);
  }
}

export function saveHistory(storage: HistoryStorage | undefined, history: ConversationHistory): boolean {
  if (!storage) return false;
  try {
    storage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    return true;
  } catch {
    // Storage can be full, private, or blocked. The conversation keeps working in memory.
    return false;
  }
}
