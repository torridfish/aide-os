"use client";

import { CardBlock } from "@/components/cards/card-block";
import type { StageContent, StageTone } from "@/lib/stage";
import { cn } from "@/lib/utils";

export const statusColors: Record<StageTone, string> = {
  idle: "bg-[#8a938d]",
  listening: "bg-[#258a73]",
  waiting: "bg-[#c38b38]",
  speaking: "bg-[#547ed8]",
  error: "bg-[#c2554f]",
};

export function Stage({ content, busy }: { content: StageContent; busy: boolean }) {
  const { card, summary } = content;
  return (
    <section
      aria-label="Assistant stage"
      data-testid="voice-stage"
      className="relative flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-5 py-8 sm:px-10 lg:px-16"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/2 size-[32rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#dfe9e2]/45 blur-3xl"
      />
      {card ? (
        <div className="relative grid w-full max-w-5xl items-center gap-10 md:grid-cols-2 md:gap-14 lg:gap-20">
          <div data-testid="stage-primary-card" className="mx-auto w-full max-w-md md:justify-self-end">
            <CardBlock segment={card} />
          </div>
          <div className="mx-auto w-full max-w-md md:mx-0">
            <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.24em] text-[#758079]">In brief</p>
            {summary ? (
              <p className="line-clamp-3 whitespace-pre-line text-balance text-2xl font-medium leading-snug tracking-[-0.025em] text-[#25332e] sm:text-3xl">
                {summary}
              </p>
            ) : busy ? (
              <div aria-label="Preparing summary" className="space-y-3 py-2">
                <div className="h-5 w-full animate-pulse rounded-full bg-[#dce2dd]" />
                <div className="h-5 w-4/5 animate-pulse rounded-full bg-[#dce2dd]" />
              </div>
            ) : (
              <p className="text-lg leading-relaxed text-[#758079]">Your latest card is ready.</p>
            )}
          </div>
        </div>
      ) : summary ? (
        <div className="relative max-w-3xl text-center">
          <p className="mb-5 text-[11px] font-semibold uppercase tracking-[0.24em] text-[#758079]">In brief</p>
          <p className="line-clamp-3 whitespace-pre-line text-balance text-3xl font-medium leading-snug tracking-[-0.03em] text-[#25332e] sm:text-4xl">
            {summary}
          </p>
        </div>
      ) : (
        <div className="relative flex max-w-lg flex-col items-center px-2 text-center">
          <div className="relative mb-7 flex size-20 items-center justify-center" aria-hidden>
            <div className="absolute inset-0 animate-ping rounded-full border border-[#aac8b9]/60 [animation-duration:3s]" />
            <div className="absolute inset-2.5 rounded-full bg-[#dfeae3] shadow-[0_16px_50px_rgba(65,107,87,0.14)]" />
            <div className="relative size-8 rounded-full bg-[#317c66] shadow-[0_0_0_8px_rgba(255,255,255,0.55)]" />
          </div>
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.24em] text-[#758079]">Your personal assistant</p>
          <h1 className="text-balance text-3xl font-medium tracking-[-0.04em] text-[#203029] sm:text-4xl">How can I help?</h1>
          <p className="mt-4 max-w-sm text-pretty text-sm leading-relaxed text-[#69756e] sm:text-base">
            Ask about the weather or request a checklist. Your conversation stays private until you open history.
          </p>
        </div>
      )}
    </section>
  );
}
