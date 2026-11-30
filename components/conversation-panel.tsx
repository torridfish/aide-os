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
  times: number[];
  busy: boolean;
  submitted: boolean;
  error?: Error;
  bottomRef: RefObject<HTMLDivElement | null>;
  onClose: () => void;
}

const dayLabel = (epoch: number) =>
  new Intl.DateTimeFormat("zh-TW", { month: "long", day: "numeric", weekday: "short" }).format(new Date(epoch));

const timeLabel = (epoch: number) =>
  new Intl.DateTimeFormat("zh-TW", { hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(epoch));

export function ConversationPanel({
  messages, times, busy, submitted, error, bottomRef, onClose,
}: ConversationPanelProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.show();
    return () => dialog.close();
  }, []);

  return (
    <>
      <div
        aria-hidden
        onClick={onClose}
        className="fixed inset-0 z-10 bg-[#15221d]/20"
      />
      <dialog
        ref={dialogRef}
        id="conversation-history"
        aria-label="對話紀錄"
        className="panel-dialog absolute right-0 top-full bottom-auto left-auto z-20 mt-2 mb-0 flex flex-col overflow-hidden rounded-2xl border border-border bg-[var(--surface-elevated)] p-0 text-foreground shadow-[0_24px_60px_rgba(20,34,29,0.18)]"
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
        <header className="sticky top-0 z-10 flex min-h-12 shrink-0 items-center justify-between border-b border-border bg-[var(--surface-elevated)] px-4 py-2">
          <h2 className="text-[15px] font-semibold tracking-tight text-foreground">對話紀錄</h2>
          <button
            type="button"
            aria-label="關閉對話"
            onClick={onClose}
            className="flex size-8 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <Icon name="close" className="size-4" />
          </button>
        </header>

        <section
          aria-label="訊息"
          className="relative flex flex-1 flex-col space-y-3.5 overflow-y-auto px-4 pt-4 pb-4 [mask-image:linear-gradient(to_bottom,transparent_0,black_24px,black_calc(100%-6px),transparent_100%)] [&_[data-slot=card]]:gap-3 [&_[data-slot=card]]:py-3.5 [&_[data-slot=card]]:shadow-none [&_[data-slot=card-content]]:px-4 [&_[data-slot=card-header]]:px-4"
          aria-live="polite"
        >
          {messages.length === 0 && (
            <div className="my-auto flex flex-col items-center px-4 text-center">
              <p className="text-[15px] font-semibold text-foreground">尚無訊息</p>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                開始語音對話後，訊息會出現在這裡。
              </p>
            </div>
          )}
          {messages.map((message, messageIndex) => {
            const isLast = messageIndex === messages.length - 1;
            const hasLive = message.role === "assistant" && message.parts.some((part) => ["tool-getPrice", "tool-getCalendar"].includes(part.type));
            const at = times[messageIndex];
            const dayChanged = at !== undefined && (messageIndex === 0 || dayLabel(times[messageIndex - 1]) !== dayLabel(at));
            return (
              <div key={message.id} className="space-y-1.5">
                {dayChanged && (
                  <p className="pt-1 text-center text-[11px] font-medium tabular-nums text-muted-foreground">
                    {dayLabel(at)}
                  </p>
                )}
              <div className={cn("flex", message.role === "user" && "justify-end")}>
                <div className={cn(
                  message.role === "user"
                    ? "max-w-[85%] rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-primary-foreground"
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
                    <p className="mt-1.5 text-xs text-muted-foreground">成交價已顯示於上方。</p>
                  )}
                </div>
              </div>
                {at !== undefined && (
                  <p
                    className={cn(
                      "text-[11px] tabular-nums text-muted-foreground",
                      message.role === "user" ? "text-right" : "text-left",
                    )}
                  >
                    <time dateTime={new Date(at).toISOString()}>{timeLabel(at)}</time>
                  </p>
                )}
              </div>
            );
          })}
          {submitted && <p className="animate-pulse text-sm text-muted-foreground">思考中…</p>}
          {error && <p role="alert" className="text-sm font-medium text-[var(--error-ink)]">{error.message}</p>}
          <div ref={bottomRef} />
        </section>
      </dialog>
    </>
  );
}
