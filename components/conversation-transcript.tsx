"use client";

import { CalendarCard } from "@/components/cards/calendar-card";
import { PriceCard } from "@/components/cards/price-card";
import { MessageContent } from "@/components/message-content";
import type { StoredMessage } from "@/lib/history/store";
import { hasSuccessfulPrice } from "@/lib/live/price";
import { cn } from "@/lib/utils";

const monthDay = new Intl.DateTimeFormat("zh-TW", { month: "long", day: "numeric" });
const weekday = new Intl.DateTimeFormat("zh-TW", { weekday: "short" });
const clockTime = new Intl.DateTimeFormat("zh-TW", { hour: "2-digit", minute: "2-digit", hour12: false });

/** "11月30日 週一", with a space so the date and the weekday read apart. */
export const dayLabel = (epoch: number) => {
  const date = new Date(epoch);
  return `${monthDay.format(date)} ${weekday.format(date)}`;
};

/** Same rule as the list stamp: today is 今天, any other day is the date. */
export const dayHeading = (epoch: number, now: number) =>
  new Date(now).toDateString() === new Date(epoch).toDateString() ? "今天" : dayLabel(epoch);

export const timeLabel = (epoch: number) => clockTime.format(new Date(epoch));

/**
 * One saved conversation, oldest first. Every message names its speaker and
 * carries the time it arrived, because a saved transcript has no live stage to
 * show which side said what.
 */
export function ConversationTranscript({ messages, now }: { messages: StoredMessage[]; now: number }) {
  return (
    <ol aria-label="訊息" className="flex flex-col gap-3.5 short-landscape:gap-2.5">
      {messages.map(({ message, at }, index) => {
        const previous = messages[index - 1];
        const dayChanged = index === 0 || dayLabel(previous.at) !== dayLabel(at);
        const mine = message.role === "user";
        const hasLive = message.parts.some((part) => part.type === "tool-getPrice" || part.type === "tool-getCalendar");
        return (
          <li key={message.id} className="flex flex-col gap-1.5 short-landscape:gap-1">
            {dayChanged && (
              <p className="pt-1 text-center text-xs font-medium tabular-nums text-muted-foreground">
                {dayHeading(at, now)}
              </p>
            )}
            {mine ? (
              <div className="flex flex-col items-end gap-1">
                <p className="text-xs font-semibold tracking-wide text-muted-foreground">
                  你 ·{" "}
                  <time dateTime={new Date(at).toISOString()} className="font-normal tabular-nums">{timeLabel(at)}</time>
                </p>
                <div className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-primary-foreground">
                  {message.parts.map((part, partIndex) =>
                    part.type === "text" ? (
                      <p key={partIndex} className="whitespace-pre-wrap text-sm leading-relaxed">{part.text}</p>
                    ) : null,
                  )}
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-1">
                {/* The reply's time sits with its speaker, not after a tall card stack. */}
                <p className="text-xs font-semibold tracking-wide text-muted-foreground">
                  Aide OS ·{" "}
                  <time dateTime={new Date(at).toISOString()} className="font-normal tabular-nums">{timeLabel(at)}</time>
                </p>
                <div className="flex w-full flex-col gap-3">
                  {message.parts.map((part, partIndex) =>
                    part.type === "text" && !hasLive ? (
                      <MessageContent key={partIndex} text={part.text} final />
                    ) : part.type === "tool-getPrice" ? (
                      <PriceCard key={partIndex} state={part.state} output={part.output} />
                    ) : part.type === "tool-getCalendar" ? (
                      <CalendarCard key={partIndex} state={part.state} output={part.output} />
                    ) : null,
                  )}
                  {hasSuccessfulPrice(message.parts) && (
                    <p className="text-xs text-muted-foreground">成交價已顯示於上方。</p>
                  )}
                </div>
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
