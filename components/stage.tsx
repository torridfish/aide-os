"use client";

import { CalendarCard } from "@/components/cards/calendar-card";
import { CardBlock } from "@/components/cards/card-block";
import { PriceCard } from "@/components/cards/price-card";
import type { StageContent } from "@/lib/stage";
import { cn } from "@/lib/utils";

export function Stage({
  content,
  busy,
  showMicrophoneHint,
  leaveRoomForMicrophone,
  onRetry,
}: {
  content: StageContent;
  busy: boolean;
  showMicrophoneHint: boolean;
  leaveRoomForMicrophone: boolean;
  onRetry?: () => void;
}) {
  const { card, liveCard, summary } = content;
  const hasReply = Boolean(card || liveCard || summary);

  const cardPending =
    (card && card.status === "streaming") ||
    (liveCard && liveCard.state !== "output-available" && liveCard.state !== "output-error");
  const primaryCard = liveCard
    ? liveCard.type === "price"
      ? <PriceCard state={liveCard.state} output={liveCard.output} onRetry={onRetry} />
      : <CalendarCard state={liveCard.state} output={liveCard.output} onRetry={onRetry} />
    : card
      ? <CardBlock segment={card} />
      : null;

  return (
    <section aria-label="助理舞台" data-testid="voice-stage" className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div
        data-testid="voice-stage-scroll"
        className={cn(
          "stage-scroll relative flex min-h-0 w-full flex-1 flex-col items-center overflow-y-auto px-4 py-3 sm:px-6 lg:px-10",
          leaveRoomForMicrophone && "stage-scroll-microphone",
        )}
      >
        {hasReply ? (
          <div className="my-auto flex w-full shrink-0 justify-center">
            {primaryCard ? (
              <div className={cn("relative w-full", (summary || cardPending) && "stage-grid")}>
                <div data-testid="stage-primary-card" className="mx-auto w-full max-w-md">
                  {primaryCard}
                </div>
                {(summary || cardPending) && (
                  <div className="stage-summary mx-auto w-full max-w-md sm:max-w-none">
                    <div className="mb-2.5 flex min-h-4 items-center gap-2.5">
                      {cardPending && (
                        <span className="size-2 shrink-0 rounded-full bg-[var(--status-waiting)] motion-safe:animate-pulse" aria-hidden />
                      )}
                      <p className="eyebrow">{cardPending ? "正在生成卡片" : "摘要"}</p>
                    </div>
                    {summary ? (
                      <p className={cn(
                        "whitespace-pre-line text-pretty text-base font-normal leading-relaxed text-foreground [overflow-wrap:anywhere] sm:text-lg",
                        cardPending && "opacity-75",
                      )}>
                        {summary}
                      </p>
                    ) : busy && (
                      <div aria-label="正在準備摘要" className="space-y-2.5 py-1">
                        <div className="h-4 w-full animate-pulse rounded-full bg-[var(--surface-skeleton)]" />
                        <div className="h-4 w-4/5 animate-pulse rounded-full bg-[var(--surface-skeleton)]" />
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="relative w-full max-w-2xl text-left">
                <p className="eyebrow mb-3">摘要</p>
                <p className="whitespace-pre-line text-pretty text-xl font-normal leading-relaxed text-foreground [overflow-wrap:anywhere] sm:text-2xl">
                  {summary}
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="relative my-auto flex max-w-xl flex-col items-center px-3 text-center">
            <div className="relative mb-5 grid size-16 place-items-center rounded-full border border-primary/30 sm:size-[4.5rem]" aria-hidden>
              <span className="absolute inset-2 rounded-full bg-secondary shadow-[0_10px_28px_rgba(34,92,75,0.14)]" />
              <span className="relative size-7 rounded-full bg-primary shadow-[0_0_0_5px_rgba(255,255,255,0.72)]" />
            </div>
            <h1 className="text-balance text-[1.75rem] font-semibold leading-tight tracking-[-0.03em] text-foreground sm:text-[2.25rem]">
              需要我做什麼？
            </h1>
            {showMicrophoneHint && (
              <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
                點麥克風開口提問。
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
