import type { UIMessage } from "ai";
import { splitBlocks, type Segment } from "./aide-os/split-blocks.ts";
import { calendarResult } from "./live/calendar.ts";
import { formatTaipei, spokenCalendar } from "./live/calendar-speech.ts";
import { priceResult } from "./live/price.ts";
import { spokenPrice } from "./live/speech.ts";
import { spokenText } from "./voice/spoken-text.ts";
import type { VoiceState } from "./voice/loop.ts";

export type StageTone = "idle" | "listening" | "waiting" | "speaking" | "error";

export function getStageStatus(
  voice: VoiceState,
  busy: boolean,
  error?: Error,
  unavailable?: string,
  pendingCard = false,
) {
  const notice = error?.message ?? voice.notice;
  if (notice) return { tone: "error" as const, label: "發生錯誤", detail: notice };
  if (voice.phase === "speaking") {
    return { tone: "speaking" as const, label: "朗讀中", detail: "正在朗讀回覆…" };
  }
  if (voice.phase === "thinking" || (busy && pendingCard)) {
    return { tone: "waiting" as const, label: "思考中", detail: "正在準備回覆…" };
  }
  if (voice.phase === "listening" || voice.phase === "starting" || voice.phase === "restarting") {
    const detail = voice.phase === "listening" ? "直接說就好，我在聽。"
      : voice.phase === "starting" ? "正在開啟麥克風…" : "準備繼續聆聽…";
    return { tone: "listening" as const, label: "聆聽中", detail };
  }
  if (unavailable) {
    return { tone: "error" as const, label: "語音不可用", detail: unavailable };
  }
  return { tone: "idle" as const, label: "就緒", detail: "點麥克風或直接打字開始。" };
}

export type StageCard = Extract<Segment, { kind: "card" }>;
export interface LiveStageCard {
  type: "price" | "calendar";
  state: string;
  output?: unknown;
}
export interface StageContent {
  summary: string;
  card: StageCard | undefined;
  liveCard: LiveStageCard | undefined;
}

function assistantText(message: UIMessage): string {
  return message.parts.flatMap((part) => part.type === "text" ? [part.text] : []).join("\n");
}

function liveCardFrom(message: UIMessage): LiveStageCard | undefined {
  for (let i = message.parts.length - 1; i >= 0; i--) {
    const part = message.parts[i];
    if (part.type === "tool-getPrice" || part.type === "tool-getCalendar") {
      return {
        type: part.type === "tool-getPrice" ? "price" : "calendar",
        state: part.state,
        output: part.output,
      };
    }
  }
  return undefined;
}

/**
 * The stage summary for live cards is display copy, not the spoken sentence:
 * repetition of the card ("每股", full dates) read as filler on a kiosk.
 */
function displayPriceSummary(output: unknown): string | null {
  const parsed = priceResult.safeParse(output);
  if (!parsed.success) return null;
  if (!parsed.data.ok) return `查不到 ${parsed.data.symbol} 的成交價。`;
  const quote = parsed.data;
  const price = `${quote.price.toLocaleString("zh-TW")} 元`;
  const when = quote.asOf ? `${formatTaipei(quote.asOf)} 更新` : "來源未提供成交時間";
  return `${quote.name} ${quote.symbol} 成交 ${price}，${when}。`;
}

function displayCalendarSummary(output: unknown): string | null {
  const parsed = calendarResult.safeParse(output);
  if (!parsed.success || !parsed.data.ok) return null;
  const result = parsed.data;
  if (!result.events.length) return "這段期間沒有行程。";
  const first = result.events[0];
  return `${result.events.length} 個行程，最早 ${first.summary} ${formatTaipei(first.start)}。`;
}

function liveSummary(card: LiveStageCard): string {
  if (card.state === "output-available") {
    const summary = card.type === "price"
      ? displayPriceSummary(card.output)
      : displayCalendarSummary(card.output);
    return summary ?? (card.type === "price" ? "查到成交價了。" : "讀到行程了。");
  }
  if (card.state === "output-error") return "無法取得即時資料，請稍後再試。";
  return card.type === "price" ? "正在查詢成交價…" : "正在讀取行事曆…";
}

function isStreaming(messages: UIMessage[], index: number, busy: boolean): boolean {
  const message = messages[index];
  const lastPart = message.parts.at(-1);
  const partDone = lastPart?.type === "text" && lastPart.state === "done";
  return busy && index === messages.length - 1 && !partDone;
}

function summarize(text: string): string {
  return spokenText(text).split("\n").filter(Boolean).slice(0, 3).join("\n");
}

/**
 * Select only public stage content from the latest assistant reply.
 * When that reply contains a live tool result, the stage shows that card and
 * its spoken summary. Otherwise it pairs a markdown card with the prose that
 * introduced it, so the stage never pairs a card with unrelated text.
 */
export function selectStage(messages: UIMessage[], busy: boolean): StageContent {
  let latestAssistant = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === "assistant") {
      latestAssistant = i;
      break;
    }
  }
  if (latestAssistant === -1) return { summary: "", card: undefined, liveCard: undefined };

  const message = messages[latestAssistant];
  const liveCard = liveCardFrom(message);
  if (liveCard) {
    return { summary: liveSummary(liveCard), card: undefined, liveCard };
  }

  const text = assistantText(message);
  const segments = splitBlocks(text, { final: !isStreaming(messages, latestAssistant, busy) });

  let cardIndex = -1;
  for (let i = segments.length - 1; i >= 0; i--) {
    if (segments[i].kind === "card") {
      cardIndex = i;
      break;
    }
  }
  const card = cardIndex >= 0 ? segments[cardIndex] as StageCard : undefined;

  let summarySource = "";
  if (card) {
    for (let i = cardIndex - 1; i >= 0; i--) {
      const segment = segments[i];
      if (segment.kind === "markdown" && segment.text.trim()) {
        summarySource = segment.text;
        break;
      }
    }
  } else {
    summarySource = segments
      .flatMap((segment) => segment.kind === "markdown" ? [segment.text] : [])
      .join("\n");
  }

  return { summary: summarize(summarySource), card, liveCard: undefined };
}
