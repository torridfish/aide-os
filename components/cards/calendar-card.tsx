import { Icon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { calendarResult } from "@/lib/live/calendar";
import { formatTaipei } from "@/lib/live/calendar-speech";

function taipeiYmd(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(new Date(iso));
}

function taipeiMonthDay(iso: string): string {
  return new Intl.DateTimeFormat("zh-TW", {
    month: "long",
    day: "numeric",
    timeZone: "Asia/Taipei",
  }).format(new Date(iso));
}

function formatRangeTitle(startDate: string, days: number): string {
  const dateLabel = formatTaipei(`${startDate}T00:00:00+08:00`, true);
  return days > 1 ? `${dateLabel} 起 ${days} 天` : dateLabel;
}

function formatCardEventTime(
  event: { allDay: boolean; start: string; end: string },
  startDate: string,
  days: number,
): string {
  const startDay = taipeiYmd(event.start);
  const showStartDate = days > 1 || startDay !== startDate;
  if (event.allDay) {
    const endDate = new Date(Date.parse(event.end) - 86_400_000).toISOString();
    const endDay = taipeiYmd(endDate);
    if (endDay !== startDay) return `${taipeiMonthDay(event.start)}–${taipeiMonthDay(endDate)} · 整日`;
    return showStartDate ? `${taipeiMonthDay(event.start)} · 整日` : "整日";
  }
  const endDay = taipeiYmd(event.end);
  const startTime = formatTaipei(event.start);
  const endTime = formatTaipei(event.end);
  if (startDay === endDay) {
    const prefix = showStartDate ? `${taipeiMonthDay(event.start)} ` : "";
    // "上午9:00–上午10:00" repeats the meridiem; drop it when both ends share it.
    const marker = startTime.slice(0, 2);
    const endShort = endTime.startsWith(marker) && /^(上午|下午|中午|凌晨)$/.test(marker)
      ? endTime.slice(2)
      : endTime;
    return `${prefix}${startTime}–${endShort}`;
  }
  return `${taipeiMonthDay(event.start)} ${startTime} – ${taipeiMonthDay(event.end)} ${endTime}`;
}

function CalendarErrorCard({
  message, hint, onRetry,
}: { message: string; hint: string; onRetry?: () => void }) {
  return (
    <Card
      data-card="calendar"
      aria-label="行事曆"
      className="w-full max-w-md border-[var(--error-border)] bg-[var(--error-bg)]"
    >
      <CardHeader>
        <p className="eyebrow flex items-center gap-1.5 text-muted-foreground">
          <Icon name="alert" className="size-4 text-[var(--error-ink)]" />
          <span>行事曆讀取失敗</span>
        </p>
        <CardTitle className="text-xl text-[var(--error-ink)]">{message}</CardTitle>
      </CardHeader>
      <CardContent className="border-t border-[var(--error-border)]/70 pt-3">
        <div className="flex flex-wrap items-center gap-3">
          <p role="status" className="text-sm leading-relaxed text-foreground/80">
            {hint}
          </p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="shrink-0 rounded-lg border border-[var(--error-border)] bg-white min-h-10 px-3.5 py-2 text-sm font-semibold text-[var(--error-ink)] transition hover:bg-white/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              再試一次
            </button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/** A six-event day must not push the card past the stage; the rest is counted. */
const VISIBLE_EVENTS = 2;

export function CalendarCard({
  state, output, onRetry,
}: { state: string; output?: unknown; onRetry?: () => void }) {
  const result = calendarResult.safeParse(output);
  if (state === "output-error") {
    return <CalendarErrorCard message="無法讀取行事曆" hint="行事曆連線暫時失敗，請稍後再試。" onRetry={onRetry} />;
  }
  if (state !== "output-available") {
    return (
      <Card data-card="calendar" aria-busy className="w-full max-w-md" aria-label="行事曆">
        <CardHeader>
          <p className="eyebrow flex items-center gap-1.5">
            <Icon name="calendar" className="size-4 text-primary" />
            <span role="status">正在讀取行事曆…</span>
          </p>
          <Skeleton className="h-6 w-40" />
        </CardHeader>
        <CardContent className="space-y-3 border-t border-border/70 pt-4">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-4/5" />
        </CardContent>
      </Card>
    );
  }
  if (!result.success) {
    return <CalendarErrorCard message="行事曆格式無法辨識" hint="回傳資料格式異常，請稍後再試。" onRetry={onRetry} />;
  }
  const data = result.data;
  if (!data.ok) {
    return <CalendarErrorCard message="無法讀取行事曆" hint="目前無法取得這段期間的行程，請稍後再試。" onRetry={onRetry} />;
  }
  return (
    <Card data-card="calendar" className="w-full max-w-md" aria-label="行事曆">
      <CardHeader>
        <p className="eyebrow flex items-center gap-1.5">
          <Icon name="calendar" className="size-4 text-primary" />
          <span>行事曆 · {data.events.length} 筆</span>
        </p>
        <CardTitle className="text-xl">{formatRangeTitle(data.startDate, data.days)}</CardTitle>
        <CardAction>
          <Badge variant="secondary" className="px-2.5 py-1 text-xs font-medium">
            {data.demo ? "模擬資料" : "Google"}
          </Badge>
        </CardAction>
      </CardHeader>
      <CardContent className="border-t border-border/70 pt-4">
        {data.events.length ? (
          <ul className="space-y-3">
            {data.events.slice(0, VISIBLE_EVENTS).map((event) => (
              <li
                key={`${event.id}-${event.start}`}
                className="border-l-2 border-primary/70 pl-3"
              >
                <p className="text-[15px] font-medium leading-snug text-foreground">{event.summary}</p>
                <CardDescription className="mt-1 text-[13px] tabular-nums">
                  <time dateTime={event.start}>{formatCardEventTime(event, data.startDate, data.days)}</time>
                </CardDescription>
              </li>
            ))}
            {data.events.length > VISIBLE_EVENTS && (
              <li className="pl-3 text-[13px] font-medium text-muted-foreground">
                還有 {data.events.length - VISIBLE_EVENTS} 個行程
              </li>
            )}
          </ul>
        ) : (
          <CardDescription>此期間沒有行程</CardDescription>
        )}
      </CardContent>
    </Card>
  );
}
