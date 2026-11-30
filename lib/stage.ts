import type { UIMessage } from "ai";
import { splitBlocks, type Segment } from "./md2ui/split-blocks.ts";
import { spokenText } from "./voice/spoken-text.ts";
import type { VoiceState } from "./voice/loop.ts";

export type StageTone = "idle" | "listening" | "waiting" | "speaking" | "error";

export function getStageStatus(voice: VoiceState, busy: boolean, error?: Error, unavailable?: string) {
  if (unavailable) {
    return { tone: "idle" as const, label: "Voice unavailable", detail: unavailable };
  }
  const notice = error?.message ?? voice.notice;
  if (notice) return { tone: "error" as const, label: "Something went wrong", detail: notice };
  if (voice.phase === "speaking") {
    return { tone: "speaking" as const, label: "Speaking", detail: "Reading the reply aloud…" };
  }
  if (voice.phase === "thinking" || busy) {
    return { tone: "waiting" as const, label: "Thinking", detail: "Waiting for a reply…" };
  }
  if (voice.phase === "listening" || voice.phase === "starting" || voice.phase === "restarting") {
    const detail = voice.phase === "listening" ? "Speak naturally. I’m listening."
      : voice.phase === "starting" ? "Starting the microphone…" : "Preparing to listen…";
    return { tone: "listening" as const, label: "Listening", detail };
  }
  return { tone: "idle" as const, label: "Ready", detail: "Tap the microphone or type to begin." };
}

export type StageCard = Extract<Segment, { kind: "card" }>;
export interface StageContent {
  summary: string;
  card: StageCard | undefined;
}

function assistantText(message: UIMessage): string {
  return message.parts.flatMap((part) => part.type === "text" ? [part.text] : []).join("\n");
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
 * When that reply contains a card, the summary is the prose that introduced
 * that card, so the stage never pairs a card with unrelated text.
 */
export function selectStage(messages: UIMessage[], busy: boolean): StageContent {
  let latestAssistant = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === "assistant") {
      latestAssistant = i;
      break;
    }
  }
  if (latestAssistant === -1) return { summary: "", card: undefined };

  const text = assistantText(messages[latestAssistant]);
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

  return { summary: summarize(summarySource), card };
}
