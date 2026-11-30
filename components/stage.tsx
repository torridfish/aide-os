"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CalendarCard } from "@/components/cards/calendar-card";
import { CardBlock } from "@/components/cards/card-block";
import { PriceCard } from "@/components/cards/price-card";
import type { StageContent, StageTone } from "@/lib/stage";
import { cn } from "@/lib/utils";

function VoiceWave({ colorClass = "bg-white" }: { colorClass?: string }) {
  return (
    <span className="inline-flex h-4 items-center gap-[3px]" aria-hidden>
      <span className={cn("aide-wave-bar h-2.5 w-[2.5px] rounded-full", colorClass)} />
      <span className={cn("aide-wave-bar h-4 w-[2.5px] rounded-full [animation-delay:150ms]", colorClass)} />
      <span className={cn("aide-wave-bar h-3 w-[2.5px] rounded-full [animation-delay:300ms]", colorClass)} />
    </span>
  );
}

export function Stage({
  content,
  busy,
  tone = "idle",
  dimmed = false,
  showMicrophoneHint = true,
  onRetry,
}: {
  content: StageContent;
  busy: boolean;
  tone?: StageTone;
  dimmed?: boolean;
  showMicrophoneHint?: boolean;
  onRetry?: () => void;
}) {
  const stageRef = useRef<HTMLElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const replyRef = useRef<HTMLDivElement>(null);
  const replyRegionId = useId();
  const [overflows, setOverflows] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const { card, liveCard, summary } = content;
  const hasReply = Boolean(card || liveCard || summary);

  useEffect(() => {
    const stage = stageRef.current;
    const reply = replyRef.current;
    if (!hasReply || !stage || !reply) return;

    const measure = () => setOverflows(reply.scrollHeight > stage.clientHeight);
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    observer.observe(reply);
    measure();
    return () => observer.disconnect();
  }, [hasReply]);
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

  const isListening = tone === "listening";
  const isSpeaking = tone === "speaking";

  return (
    <section
      ref={stageRef}
      aria-label="助理舞台"
      data-testid="voice-stage"
      className={cn(
        "relative flex min-h-0 flex-1 flex-col overflow-hidden transition-opacity duration-200",
        dimmed && "opacity-35",
      )}
    >
      <div
        id={replyRegionId}
        ref={scrollRef}
        data-testid="voice-stage-scroll"
        className={cn(
          "relative flex min-h-0 w-full flex-1 flex-col items-center px-4 py-3 sm:px-6 lg:px-10",
          hasReply && overflows && !expanded
            ? "overflow-hidden [mask-image:linear-gradient(to_bottom,black_calc(100%-1rem),transparent)]"
            : "overflow-y-auto",
        )}
      >
        {hasReply ? (
          <div ref={replyRef} className="my-auto flex w-full shrink-0 justify-center">
            {primaryCard ? (
              <div className={cn("relative w-full", (summary || cardPending) && "stage-grid")}>
                <div data-testid="stage-primary-card" className="mx-auto w-full max-w-md">
                  {primaryCard}
                </div>
                {(summary || cardPending) && (
                  <div className="stage-summary mx-auto w-full max-w-md sm:max-w-none">
                    <div className="mb-2.5 flex min-h-4 items-center gap-2.5">
                      {cardPending && (
                        <span className="size-2 shrink-0 animate-pulse rounded-full bg-[var(--status-waiting)]" aria-hidden />
                      )}
                      <p className={cn("eyebrow", isSpeaking && "text-[var(--status-speaking)]")}>
                        {cardPending ? "正在生成卡片" : isSpeaking ? "朗讀中" : "摘要"}
                      </p>
                      {isSpeaking && <VoiceWave colorClass="bg-[var(--status-speaking)]" />}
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
                <div className="mb-3 inline-flex items-center gap-2">
                  <p className="eyebrow">{isSpeaking ? "朗讀中" : "摘要"}</p>
                  {isSpeaking && <VoiceWave colorClass="bg-[var(--status-speaking)]" />}
                </div>
                <p className="whitespace-pre-line text-pretty text-xl font-normal leading-relaxed text-foreground [overflow-wrap:anywhere] sm:text-2xl">
                  {summary}
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="relative my-auto flex max-w-xl flex-col items-center px-3 text-center">
            <div className="relative mb-5 flex size-16 items-center justify-center sm:size-[4.5rem]" aria-hidden>
              <div
                className={cn(
                  "absolute inset-0 rounded-full border",
                  isListening
                    ? "aide-orb-ring-active border-[var(--status-listening)]/60"
                    : "aide-orb-ring border-primary/35",
                )}
              />
              <div
                className={cn(
                  "absolute inset-2 rounded-full transition-colors duration-200",
                  isListening
                    ? "bg-[#cfe7dd] shadow-[0_12px_32px_rgba(31,122,97,0.22)]"
                    : "bg-secondary shadow-[0_10px_28px_rgba(34,92,75,0.14)]",
                )}
              />
              <div
                className={cn(
                  "relative flex items-center justify-center rounded-full shadow-[0_0_0_5px_rgba(255,255,255,0.72)] transition-all duration-200",
                  isListening ? "size-9 bg-[var(--status-listening)]" : "size-7 bg-primary",
                )}
              >
                {isListening && <VoiceWave colorClass="bg-white" />}
              </div>
            </div>
            <p className={cn("eyebrow mb-2", isListening && "text-[var(--status-listening)]")}>
              {isListening ? "正在聆聽" : "常駐助理"}
            </p>
            <h1 className="text-balance text-[1.75rem] font-semibold leading-tight tracking-[-0.03em] text-foreground sm:text-[2.25rem]">
              {isListening ? "我在聽…" : busy ? "正在準備回覆…" : "需要我做什麼？"}
            </h1>
            {!busy && showMicrophoneHint && (
              <p className="mt-2.5 max-w-md text-balance text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
                {isListening
                  ? "直接說出來就好，可以問天氣、股價或行程。"
                  : "點麥克風開口提問。"}
              </p>
            )}
          </div>
        )}
      </div>
      {hasReply && overflows && (
        <button
          type="button"
          aria-controls={replyRegionId}
          aria-expanded={expanded}
          onClick={() => {
            if (expanded && scrollRef.current) scrollRef.current.scrollTop = 0;
            setExpanded(!expanded);
          }}
          className="min-h-11 shrink-0 self-center rounded-lg px-3 text-sm font-semibold text-primary hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-ring"
        >
          {expanded ? "收合回覆" : "展開回覆"}
        </button>
      )}
    </section>
  );
}
