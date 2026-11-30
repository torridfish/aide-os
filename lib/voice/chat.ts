import type { Chat } from "@ai-sdk/react";
import type { ToolUIPart, UIMessage } from "ai";
import { spokenCalendar } from "../live/calendar-speech.ts";
import { spokenPrice } from "../live/speech.ts";
import { spokenText } from "./spoken-text.ts";

export async function sendVoiceMessage(chat: Chat<UIMessage>, text: string): Promise<string> {
  await chat.sendMessage({ text });
  if (chat.error) throw chat.error;
  const answer = chat.messages.at(-1);
  if (answer?.role !== "assistant") throw new Error("Missing assistant reply");
  const quotes = answer.parts.filter((part): part is ToolUIPart => ["tool-getPrice", "tool-getCalendar"].includes(part.type));
  if (quotes.length) return quotes.flatMap((part) => {
    const spoken = part.state === "output-available" ? (part.type === "tool-getPrice" ? spokenPrice(part.output) : spokenCalendar(part.output)) : null;
    return [spoken ?? "無法取得即時資料，請稍後再試。"];
  }).join("\n");
  return answer.parts.flatMap((part) => part.type === "text" ? [spokenText(part.text)] : []).join("\n").trim();
}
