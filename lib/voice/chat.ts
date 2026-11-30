import type { Chat } from "@ai-sdk/react";
import type { UIMessage } from "ai";
import { spokenText } from "./spoken-text.ts";

export async function sendVoiceMessage(chat: Chat<UIMessage>, text: string): Promise<string> {
  await chat.sendMessage({ text });
  if (chat.error) throw chat.error;
  const answer = chat.messages.at(-1);
  if (answer?.role !== "assistant") throw new Error("Missing assistant reply");
  return answer.parts.flatMap((part) => part.type === "text" ? [spokenText(part.text)] : []).join("\n").trim();
}
