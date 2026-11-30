"use client";

import type { UIMessage } from "ai";
import { useEffect, useRef, type RefObject } from "react";
import { CalendarCard } from "@/components/cards/calendar-card";
import { PriceCard } from "@/components/cards/price-card";
import { Icon } from "@/components/icons";
import { MessageContent } from "@/components/message-content";
import { hasSuccessfulPrice } from "@/lib/live/price";
import { cn } from "@/lib/utils";

interface ConversationPanelProps {
  messages: UIMessage[];
  busy: boolean;
  submitted: boolean;
  error?: Error;
  input: string;
  mode: "history" | "keyboard";
  bottomRef: RefObject<HTMLDivElement | null>;
  onInput: (value: string) => void;
  onSubmit: (event: React.FormEvent) => void;
  onStop: () => void;
  onClose: () => void;
}

export function ConversationPanel({
  messages, busy, submitted, error, input, mode, bottomRef, onInput, onSubmit, onStop, onClose,
}: ConversationPanelProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.show();
    return () => dialog.close();
  }, []);

  useEffect(() => {
    if (mode === "keyboard") inputRef.current?.focus();
  }, [mode]);

  const title = mode === "keyboard" ? "Ask Aide OS" : "History";
  const label = mode === "keyboard" ? "Message Aide OS" : "Conversation history";

  return (
    <dialog
      ref={dialogRef}
      aria-label={label}
      className="fixed top-16 right-0 bottom-24 z-10 m-0 ml-auto flex h-[calc(100dvh-10rem)] max-h-[calc(100dvh-10rem)] w-full max-w-md flex-col overflow-hidden rounded-l-2xl border-y border-l border-[#dfe4df] bg-[#f8f9f6] p-0 text-[#25332e] shadow-2xl"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <header className="flex min-h-10 items-center justify-between border-b border-[#dfe4df] px-4 py-1.5">
        <div className="flex items-baseline gap-2.5">
          <h2 className="text-sm font-medium tracking-tight">{title}</h2>
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#7a847e]">Your conversation</p>
        </div>
        <button
          type="button"
          aria-label="Close conversation"
          onClick={onClose}
          className="flex size-8 items-center justify-center rounded-full text-[#66726b] transition hover:bg-[#e9ede8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#317c66]"
        >
          <Icon name="close" className="size-4" />
        </button>
      </header>

      <section aria-label="Messages" className="flex flex-1 flex-col space-y-3 overflow-y-auto px-4 py-2.5" aria-live="polite">
        {messages.length === 0 && (
          <div className="my-auto flex flex-col items-center text-center">
            <p className="font-medium">No messages yet</p>
            <p className="mt-2 text-sm leading-relaxed text-[#758079]">Type below to start a conversation.</p>
          </div>
        )}
        {messages.map((message, messageIndex) => {
          const isLast = messageIndex === messages.length - 1;
          const hasLive = message.role === "assistant" && message.parts.some((part) => ["tool-getPrice", "tool-getCalendar"].includes(part.type));
          return (
            <div key={message.id} className={cn("flex", message.role === "user" && "justify-end")}>
              <div className={cn(
                message.role === "user"
                  ? "max-w-[85%] rounded-2xl rounded-br-md bg-[#285f4f] px-4 py-2.5 text-white"
                  : "w-full",
              )}>
                {message.parts.map((part, partIndex) =>
                  part.type === "text" && !hasLive ? (
                    message.role === "user" ? (
                      <p key={partIndex} className="whitespace-pre-wrap text-sm leading-relaxed">{part.text}</p>
                    ) : (
                      <MessageContent
                        key={partIndex}
                        text={part.text}
                        final={part.state === "done" || !(isLast && busy)}
                      />
                    )
                  ) : part.type === "tool-getPrice" && message.role === "assistant" ? (
                    <PriceCard key={partIndex} state={part.state} output={part.output} />
                  ) : part.type === "tool-getCalendar" && message.role === "assistant" ? (
                    <CalendarCard key={partIndex} state={part.state} output={part.output} />
                  ) : null,
                )}
                {message.role === "assistant" && hasSuccessfulPrice(message.parts) && (
                  <p className="text-sm text-[#758079]">成交價已顯示於上方。</p>
                )}
              </div>
            </div>
          );
        })}
        {submitted && <p className="animate-pulse text-sm text-[#758079]">Thinking…</p>}
        {error && <p role="alert" className="text-sm text-[#a54440]">Error: {error.message}</p>}
        <div ref={bottomRef} />
      </section>

      <form onSubmit={onSubmit} className="border-t border-[#dfe4df] bg-white/70 p-2">
        <div className="flex items-center gap-2 rounded-2xl border border-[#d6ded8] bg-white p-1 shadow-sm focus-within:border-[#76a18f] focus-within:ring-2 focus-within:ring-[#dbe9e1]">
          <input
            ref={inputRef}
            value={input}
            onChange={(event) => onInput(event.target.value)}
            placeholder="Ask Aide OS anything"
            className="min-h-8 min-w-0 flex-1 bg-transparent px-2 text-sm outline-none placeholder:text-[#8a948e]"
            aria-label="Message"
          />
          {busy ? (
            <button
              type="button"
              onClick={onStop}
              aria-label="Stop reply"
              className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-[#e9ede8] text-[#35443d] transition hover:bg-[#dce3dd]"
            >
              <Icon name="stop" className="size-4" />
            </button>
          ) : (
            <button
              type="submit"
              aria-label="Send message"
              disabled={!input.trim()}
              className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-[#285f4f] text-white transition hover:bg-[#204e41] disabled:opacity-30"
            >
              <Icon name="send" className="size-4" />
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}
