import type { Chat } from "@ai-sdk/react";
import type { ToolUIPart, UIMessage } from "ai";
import { spokenPrice } from "../live/speech.ts";
import { spokenText } from "./spoken-text.ts";

export async function sendVoiceMessage(chat: Chat<UIMessage>, text: string): Promise<string> {
  await chat.sendMessage({ text });
  if (chat.error) throw chat.error;
  const answer = chat.messages.at(-1);
  if (answer?.role !== "assistant") throw new Error("Missing assistant reply");
  const quotes = answer.parts.filter((part): part is ToolUIPart => part.type === "tool-getPrice");
  if (quotes.length) return quotes.flatMap((part) => {
    const spoken = part.state === "output-available" ? spokenPrice(part.output) : "無法取得成交價，請稍後再試。";
    return spoken ? [spoken] : [];
  }).join("\n");
  return answer.parts.flatMap((part) => part.type === "text" ? [spokenText(part.text)] : []).join("\n").trim();
}
