import type { UIMessage } from "ai";
import { splitBlocks, type Segment } from "./md2ui/split-blocks.ts";
import { spokenText } from "./voice/spoken-text.ts";
import type { VoiceState } from "./voice/loop.ts";

export type StageTone = "idle" | "listening" | "waiting" | "speaking" | "error";

export function getStageStatus(voice: VoiceState, busy: boolean, error?: Error, unavailable?: string) {
  const notice = error?.message ?? voice.notice ?? unavailable;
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

/** Select only public stage content; full user/assistant turns stay in history. */
export function selectStage(messages: UIMessage[], busy: boolean): StageContent {
  let summary = "";
  let card: StageCard | undefined;

  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role !== "assistant") continue;
    const text = assistantText(messages[i]);
    if (!summary && text) {
      summary = spokenText(text).split("\n").filter(Boolean).slice(0, 3).join("\n");
    }
    if (!card) {
      const segments = splitBlocks(text, { final: !isStreaming(messages, i, busy) });
      card = segments.filter((segment): segment is StageCard => segment.kind === "card").at(-1);
    }
    if (summary && card) break;
  }

  return { summary, card };
}
