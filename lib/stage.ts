import type { UIMessage } from "ai";
import { splitBlocks, type Segment } from "./aide-os/split-blocks.ts";
import { spokenCalendar } from "./live/calendar-speech.ts";
import { spokenPrice } from "./live/speech.ts";
import { spokenText } from "./voice/spoken-text.ts";
import type { VoiceState } from "./voice/loop.ts";

export type StageTone = "idle" | "listening" | "waiting" | "speaking" | "error";

export function getStageStatus(
  voice: VoiceState,
  busy: boolean,
  error?: Error,
  unavailable?: string,
  hasContent = false,
) {
  const notice = error?.message ?? voice.notice;
  if (notice) return { tone: "error" as const, label: "Something went wrong", detail: notice };
  if (voice.phase === "speaking") {
    return { tone: "speaking" as const, label: "Speaking", detail: "Reading the reply aloud…" };
  }
  if (voice.phase === "thinking" || busy) {
    if (hasContent && voice.phase !== "thinking") {
      return { tone: "waiting" as const, label: "Updating", detail: "Loading details…" };
    }
    return { tone: "waiting" as const, label: "Thinking", detail: "Waiting for a reply…" };
  }
  if (voice.phase === "listening" || voice.phase === "starting" || voice.phase === "restarting") {
    const detail = voice.phase === "listening" ? "Speak naturally. I’m listening."
      : voice.phase === "starting" ? "Starting the microphone…" : "Preparing to listen…";
    return { tone: "listening" as const, label: "Listening", detail };
  }
  if (unavailable) {
    return { tone: "error" as const, label: "Voice unavailable", detail: unavailable };
  }
  return { tone: "idle" as const, label: "Ready", detail: "Tap the microphone or type to begin." };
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

function liveSummary(card: LiveStageCard): string {
  if (card.state === "output-available") {
    const spoken = card.type === "price" ? spokenPrice(card.output) : spokenCalendar(card.output);
    return spoken ?? "無法取得即時資料，請稍後再試。";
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
