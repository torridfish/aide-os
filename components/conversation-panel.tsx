"use client";

import type { UIMessage } from "ai";
import { useEffect, useRef, type RefObject } from "react";
import { Icon } from "@/components/icons";
import { MessageContent } from "@/components/message-content";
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

  const title = mode === "keyboard" ? "Ask md2ui" : "History";
  const label = mode === "keyboard" ? "Message md2ui" : "Conversation history";

  return (
    <dialog
      ref={dialogRef}
      aria-label={label}
      className="fixed top-0 right-0 bottom-24 z-10 m-0 ml-auto flex h-[calc(100dvh-6rem)] max-h-[calc(100dvh-6rem)] w-full max-w-md flex-col overflow-hidden bg-[#f8f9f6] p-0 text-[#25332e] shadow-2xl"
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
      <header className="flex min-h-20 items-center justify-between border-b border-[#dfe4df] px-5">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#7a847e]">Your conversation</p>
          <h2 className="mt-1 text-xl font-medium tracking-tight">{title}</h2>
        </div>
        <button
          type="button"
          aria-label="Close conversation"
          onClick={onClose}
          className="flex size-11 items-center justify-center rounded-full text-[#66726b] transition hover:bg-[#e9ede8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#317c66]"
        >
          <Icon name="close" className="size-5" />
        </button>
      </header>

      <section aria-label="Messages" className="flex-1 space-y-6 overflow-y-auto px-5 py-6" aria-live="polite">
        {messages.length === 0 && (
          <div className="flex h-full min-h-48 flex-col items-center justify-center text-center">
            <p className="font-medium">No messages yet</p>
            <p className="mt-2 text-sm leading-relaxed text-[#758079]">Type below to start a conversation.</p>
          </div>
        )}
        {messages.map((message, messageIndex) => {
          const isLast = messageIndex === messages.length - 1;
          return (
            <div key={message.id} className={cn("flex", message.role === "user" && "justify-end")}>
              <div className={cn(
                message.role === "user"
                  ? "max-w-[85%] rounded-2xl rounded-br-md bg-[#285f4f] px-4 py-2.5 text-white"
                  : "w-full",
              )}>
                {message.parts.map((part, partIndex) =>
                  part.type === "text" ? (
                    message.role === "user" ? (
                      <p key={partIndex} className="whitespace-pre-wrap text-sm leading-relaxed">{part.text}</p>
                    ) : (
                      <MessageContent
                        key={partIndex}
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
        {submitted && <p className="animate-pulse text-sm text-[#758079]">Thinking…</p>}
        {error && <p role="alert" className="text-sm text-[#a54440]">Error: {error.message}</p>}
        <div ref={bottomRef} />
      </section>

      <form onSubmit={onSubmit} className="border-t border-[#dfe4df] bg-white/70 p-4">
        <div className="flex items-center gap-2 rounded-2xl border border-[#d6ded8] bg-white p-2 shadow-sm focus-within:border-[#76a18f] focus-within:ring-2 focus-within:ring-[#dbe9e1]">
          <input
            ref={inputRef}
            value={input}
            onChange={(event) => onInput(event.target.value)}
            placeholder="Ask md2ui anything"
            className="min-h-10 min-w-0 flex-1 bg-transparent px-2 text-[15px] outline-none placeholder:text-[#8a948e]"
            aria-label="Message"
          />
          {busy ? (
            <button
              type="button"
              onClick={onStop}
              aria-label="Stop reply"
              className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#e9ede8] text-[#35443d] transition hover:bg-[#dce3dd]"
            >
              <Icon name="stop" className="size-4" />
            </button>
          ) : (
            <button
              type="submit"
              aria-label="Send message"
              disabled={!input.trim()}
              className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#285f4f] text-white transition hover:bg-[#204e41] disabled:opacity-30"
            >
              <Icon name="send" className="size-4" />
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}
