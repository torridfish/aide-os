"use client";

import { CalendarCard } from "@/components/cards/calendar-card";
import { CardBlock } from "@/components/cards/card-block";
import { PriceCard } from "@/components/cards/price-card";
import type { StageContent, StageTone } from "@/lib/stage";
import { cn } from "@/lib/utils";

const SUGGESTIONS = [
  { label: "東京天氣", prompt: "東京現在天氣如何？" },
  { label: "台積電股價", prompt: "台積電 2330 現在多少錢？" },
  { label: "今天行程", prompt: "今天有什麼行程？" },
  { label: "待辦清單", prompt: "我現在有什麼待辦？" },
];

export const statusColors: Record<StageTone, string> = {
  idle: "bg-[var(--status-idle)]",
  listening: "bg-[var(--status-listening)]",
  waiting: "bg-[var(--status-waiting)]",
  speaking: "bg-[var(--status-speaking)]",
  error: "bg-[var(--status-error)]",
};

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
  onPrompt,
  onRetry,
}: {
  content: StageContent;
  busy: boolean;
  tone?: StageTone;
  dimmed?: boolean;
  onPrompt?: (text: string) => void;
  onRetry?: () => void;
}) {
  const { card, liveCard, summary } = content;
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
      aria-label="Assistant stage"
      data-testid="voice-stage"
      className={cn(
        "relative flex min-h-0 flex-1 overflow-hidden transition-opacity duration-200",
        dimmed && "opacity-35",
      )}
    >
      <div
        data-testid="voice-stage-scroll"
        className="relative flex h-full w-full flex-col items-center overflow-y-auto px-4 py-3 sm:px-6 lg:px-10 [mask-image:linear-gradient(to_bottom,black_calc(100%-2.5rem),transparent)]"
      >
        {primaryCard ? (
          <div className="stage-grid stage-content-wrap relative">
            <div data-testid="stage-primary-card" className="mx-auto w-full max-w-md">
              {primaryCard}
            </div>
            <div className="mx-auto w-full max-w-md sm:max-w-none">
              <div className="mb-2.5 flex items-center gap-2">
                <p className="eyebrow">
                  <span className={cn(isSpeaking && "text-[var(--status-speaking)]")}>
                    {cardPending ? "正在生成卡片" : isSpeaking ? "朗讀中" : "摘要"}
                  </span>
                </p>
                {isSpeaking && <VoiceWave colorClass="bg-[var(--status-speaking)]" />}
                {cardPending && (
                  <span className="inline-block size-2 animate-pulse rounded-full bg-[var(--status-waiting)]" aria-hidden />
                )}
              </div>
              {summary ? (
                <p
                  className={cn(
                    "whitespace-pre-line text-pretty text-base font-normal leading-relaxed text-foreground sm:text-lg",
                    cardPending && "opacity-75",
                  )}
                >
                  {summary}
                </p>
              ) : busy ? (
                <div aria-label="正在準備摘要" className="space-y-2.5 py-1">
                  <div className="h-4 w-full animate-pulse rounded-full bg-[var(--surface-skeleton)]" />
                  <div className="h-4 w-4/5 animate-pulse rounded-full bg-[var(--surface-skeleton)]" />
                </div>
              ) : (
                <p className="text-base leading-relaxed text-muted-foreground">最新卡片已完成。</p>
              )}
            </div>
          </div>
        ) : summary ? (
          <div className="stage-content-wrap relative max-w-2xl text-center">
            <div className="mb-3 inline-flex items-center justify-center gap-2">
              <p className="eyebrow">{isSpeaking ? "朗讀中" : "摘要"}</p>
              {isSpeaking && <VoiceWave colorClass="bg-[var(--status-speaking)]" />}
            </div>
            <p
              className={cn(
                "whitespace-pre-line text-pretty text-xl font-normal leading-relaxed text-foreground sm:text-2xl",
                summary.length > 90 && "text-left",
              )}
            >
              {summary}
            </p>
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
              {isListening ? "我在聽…" : "需要我做什麼？"}
            </h1>
            <p className="mt-2.5 max-w-md text-balance text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
              {isListening
                ? "直接說出來就好：天氣、股價或今天的行程都可以問。"
                : "可以問天氣、股價、行程或待辦。對話不會留在畫面上。"}
            </p>
            {onPrompt && (
              <div className="mt-6 grid w-full max-w-xs grid-cols-2 gap-2 sm:max-w-md sm:grid-cols-4">
                {SUGGESTIONS.map(({ label, prompt }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => onPrompt(prompt)}
                    className="rounded-xl border border-border bg-white/85 px-3 py-2 text-xs font-medium text-foreground/85 transition hover:border-primary/40 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-[13px]"
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
