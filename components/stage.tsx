"use client";

import { CalendarCard } from "@/components/cards/calendar-card";
import { CardBlock } from "@/components/cards/card-block";
import { PriceCard } from "@/components/cards/price-card";
import type { StageContent, StageTone } from "@/lib/stage";

export const statusColors: Record<StageTone, string> = {
  idle: "bg-[#8a938d]",
  listening: "bg-[#258a73]",
  waiting: "bg-[#c38b38]",
  speaking: "bg-[#547ed8]",
  error: "bg-[#c2554f]",
};

export function Stage({ content, busy }: { content: StageContent; busy: boolean }) {
  const { card, liveCard, summary } = content;
  const primaryCard = liveCard
    ? liveCard.type === "price"
      ? <PriceCard state={liveCard.state} output={liveCard.output} />
      : <CalendarCard state={liveCard.state} output={liveCard.output} />
    : card
      ? <CardBlock segment={card} />
      : null;
  return (
    <section
      aria-label="Assistant stage"
      data-testid="voice-stage"
      className="relative flex min-h-0 flex-1 overflow-hidden"
    >
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute left-1/2 top-1/2 size-96 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#dfe9e2]/45 blur-3xl" />
      </div>
      <div
        data-testid="voice-stage-scroll"
        className="relative flex h-full w-full flex-col items-center overflow-y-auto px-4 py-4 sm:px-6 lg:px-10"
      >
        {primaryCard ? (
          <div className="stage-grid relative my-auto">
            <div data-testid="stage-primary-card" className="mx-auto w-full">
              {primaryCard}
            </div>
            <div className="w-full">
              <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.24em] text-[#758079]">In brief</p>
              {summary ? (
                <p className="line-clamp-3 whitespace-pre-line text-balance text-xl font-medium leading-snug tracking-[-0.025em] text-[#25332e] sm:text-2xl">
                  {summary}
                </p>
              ) : busy ? (
                <div aria-label="Preparing summary" className="space-y-3 py-2">
                  <div className="h-5 w-full animate-pulse rounded-full bg-[#dce2dd]" />
                  <div className="h-5 w-4/5 animate-pulse rounded-full bg-[#dce2dd]" />
                </div>
              ) : (
                <p className="text-base leading-relaxed text-[#758079]">Your latest card is ready.</p>
              )}
            </div>
          </div>
        ) : summary ? (
          <div className="relative my-auto max-w-3xl text-center">
            <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.24em] text-[#758079]">In brief</p>
            <p className="line-clamp-3 whitespace-pre-line text-balance text-2xl font-medium leading-snug tracking-[-0.03em] text-[#25332e] sm:text-3xl">
              {summary}
            </p>
          </div>
        ) : (
          <div className="relative my-auto flex max-w-lg flex-col items-center px-2 text-center">
            <div className="relative mb-3 flex size-12 items-center justify-center" aria-hidden>
              <div className="absolute inset-0 animate-ping rounded-full border border-[#aac8b9]/60 [animation-duration:3s]" />
              <div className="absolute inset-1.5 rounded-full bg-[#dfeae3] shadow-[0_10px_30px_rgba(65,107,87,0.14)]" />
              <div className="relative size-5 rounded-full bg-[#317c66] shadow-[0_0_0_5px_rgba(255,255,255,0.55)]" />
            </div>
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#758079]">Your personal assistant</p>
            <h1 className="text-balance text-xl font-medium tracking-[-0.04em] text-[#203029] sm:text-2xl">How can I help?</h1>
            <p className="mt-2 max-w-xs text-pretty text-xs leading-relaxed text-[#69756e]">
              Ask about the weather or request a checklist. Your conversation stays private until you open history.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
