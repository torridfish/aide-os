"use client";

import { Chat, useChat } from "@ai-sdk/react";
import type { UIMessage } from "ai";
import { useEffect, useRef, useState } from "react";
import { CalendarCard } from "@/components/cards/calendar-card";
import { hasSuccessfulPrice } from "@/lib/live/price";
import { PriceCard } from "@/components/cards/price-card";
import { MessageContent } from "@/components/message-content";
import { cn } from "@/lib/utils";
import { createVoiceLoop, type VoiceState } from "@/lib/voice/loop";
import { sendVoiceMessage } from "@/lib/voice/chat";

const voiceLabels = {
  idle: "Voice off",
  starting: "Starting microphone…",
  listening: "Listening…",
  thinking: "Waiting for reply…",
  speaking: "Reading reply aloud…",
  restarting: "Preparing to listen…",
};

export default function ChatPage() {
  const [chat] = useState(() => new Chat<UIMessage>({}));
  const { messages, sendMessage, status, stop, error } = useChat({ chat });
  const [voice, setVoice] = useState<VoiceState>({ phase: "idle" });
  const [loop, setLoop] = useState<ReturnType<typeof createVoiceLoop> | null>(null);
  const [input, setInput] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const busy = status === "submitted" || status === "streaming";
  const voiceActive = voice.phase !== "idle";

  useEffect(() => {
    const session = createVoiceLoop(window, (text) => sendVoiceMessage(chat, text), setVoice);
    setLoop(session);
    const leavePage = () => session.stop();
    window.addEventListener("pagehide", leavePage);
    return () => {
      window.removeEventListener("pagehide", leavePage);
      session.stop();
    };
  }, [chat]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  const stopConversation = () => {
    loop?.stop();
    if (busy) void stop();
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    loop?.stop();
    void sendMessage({ text });
    setInput("");
  };

  return (
    <main className="mx-auto flex h-dvh max-w-2xl flex-col">
      <header className="flex items-center justify-between gap-3 border-b px-4 py-3">
        <div>
          <h1 className="font-semibold tracking-tight">md2ui</h1>
          <p role="status" className="text-muted-foreground text-sm">
            {loop?.unavailable ? `${loop.unavailable} You can type a message.` : voice.notice ?? voiceLabels[voice.phase]}
          </p>
        </div>
        <button
          type="button"
          className="min-h-11 shrink-0 rounded-md border px-3 text-sm disabled:opacity-50"
          disabled={!loop || !!loop.unavailable || (!voiceActive && busy)}
          onClick={voiceActive ? stopConversation : () => loop?.start()}
        >
          {voiceActive ? "Stop voice" : "Start voice"}
        </button>
      </header>

      <section className="flex-1 space-y-6 overflow-y-auto px-4 py-6" aria-live="polite">
        {messages.length === 0 && (
          <p className="text-muted-foreground text-sm">Ask about the weather, or for a checklist.</p>
        )}
        {messages.map((m, mi) => {
          const isLast = mi === messages.length - 1;
          // A price turn is grounded in its tool result; model-authored numbers stay off screen.
          const hasPrice = m.role === "assistant" && m.parts.some((part) => ["tool-getPrice", "tool-getCalendar"].includes(part.type));
          return (
            <div key={m.id} className={cn("flex", m.role === "user" && "justify-end")}>
              <div
                className={cn(
                  m.role === "user" ? "bg-primary text-primary-foreground max-w-[85%] rounded-2xl px-4 py-2" : "w-full",
                )}
              >
                {m.parts.map((part, pi) =>
                  part.type === "text" && !hasPrice ? (
                    m.role === "user" ? (
                      <p key={pi} className="whitespace-pre-wrap">
                        {part.text}
                      </p>
                    ) : (
                      <MessageContent
                        key={pi}
                        text={part.text}
                        final={part.state === "done" || !(isLast && busy)}
                      />
                    )
                  ) : part.type === "tool-getPrice" && m.role === "assistant" ? (
                    <PriceCard key={pi} state={part.state} output={part.output} />
                  ) : part.type === "tool-getCalendar" && m.role === "assistant" ? (
                    <CalendarCard key={pi} state={part.state} output={part.output} />
                  ) : null,
                )}
                {hasSuccessfulPrice(m.parts) && <p className="text-muted-foreground text-sm">成交價已顯示於上方。</p>}
              </div>
            </div>
          );
        })}
        {status === "submitted" && <p className="text-muted-foreground animate-pulse text-sm">…</p>}
        {error && <p className="text-destructive text-sm">Error: {error.message}</p>}
        <div ref={bottomRef} />
      </section>

      <form onSubmit={onSubmit} className="flex gap-2 border-t p-3">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Message md2ui"
          className="bg-background focus-visible:ring-ring/50 min-w-0 flex-1 rounded-md border px-3 py-2 text-sm outline-none focus-visible:ring-[3px]"
          aria-label="Message"
        />
        {busy ? (
          <button type="button" onClick={stopConversation} className="rounded-md border px-4 text-sm">
            Stop
          </button>
        ) : (
          <button
            type="submit"
            disabled={!input.trim()}
            className="bg-primary text-primary-foreground rounded-md px-4 text-sm disabled:opacity-50"
          >
            Send
          </button>
        )}
      </form>
    </main>
  );
}
