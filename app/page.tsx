"use client";

import { useChat } from "@ai-sdk/react";
import { useEffect, useRef, useState } from "react";
import { MessageContent } from "@/components/message-content";
import { cn } from "@/lib/utils";

export default function ChatPage() {
  const { messages, sendMessage, status, stop, error } = useChat();
  const [input, setInput] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const busy = status === "submitted" || status === "streaming";

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    sendMessage({ text });
    setInput("");
  };

  return (
    <main className="mx-auto flex h-dvh max-w-2xl flex-col">
      <header className="border-b px-4 py-3">
        <h1 className="font-semibold tracking-tight">md2ui</h1>
      </header>

      <section className="flex-1 space-y-6 overflow-y-auto px-4 py-6" aria-live="polite">
        {messages.length === 0 && (
          <p className="text-muted-foreground text-sm">Ask about the weather, or for a checklist.</p>
        )}
        {messages.map((m, mi) => {
          const isLast = mi === messages.length - 1;
          return (
            <div key={m.id} className={cn("flex", m.role === "user" && "justify-end")}>
              <div
                className={cn(
                  m.role === "user" ? "bg-primary text-primary-foreground max-w-[85%] rounded-2xl px-4 py-2" : "w-full",
                )}
              >
                {m.parts.map((part, pi) =>
                  part.type === "text" ? (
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
                  ) : null,
                )}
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
          className="bg-background focus-visible:ring-ring/50 flex-1 rounded-md border px-3 py-2 text-sm outline-none focus-visible:ring-[3px]"
          aria-label="Message"
        />
        {busy ? (
          <button type="button" onClick={stop} className="rounded-md border px-4 text-sm">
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
