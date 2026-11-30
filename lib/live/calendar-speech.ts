import { calendarResult } from "./calendar.ts";

export function formatTaipei(iso: string, date = false) {
  return new Intl.DateTimeFormat("zh-TW", date ? { dateStyle: "long", timeZone: "Asia/Taipei" }
    : { timeStyle: "short", timeZone: "Asia/Taipei" }).format(new Date(iso));
}

export function formatEventTime(iso: string, includeDate: boolean) {
  if (includeDate) return `${new Intl.DateTimeFormat("zh-TW", { month: "long", day: "numeric", timeZone: "Asia/Taipei" }).format(new Date(iso))} ${formatTaipei(iso)}`;
  return formatTaipei(iso);
}

export function eventTimeLabel(event: { allDay: boolean; start: string; end: string }, startDate: string, days: number) {
  const date = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(new Date(iso));
  const show = (iso: string) => days > 1 || date(iso) !== startDate;
  if (event.allDay) {
    const last = formatTaipei(new Date(Date.parse(event.end) - 86_400_000).toISOString(), true);
    if ((show(event.start) || last !== formatTaipei(event.start, true)) && last !== formatTaipei(event.start, true)) return `${formatTaipei(event.start, true)}到${last}整日`;
    return show(event.start) ? `${formatTaipei(event.start, true)}整日` : "整日";
  }
  return `${formatEventTime(event.start, show(event.start))}到${formatEventTime(event.end, show(event.end))}`;
}

export function spokenCalendar(output: unknown): string | null {
  const parsed = calendarResult.safeParse(output);
  if (!parsed.success) return null;
  const result = parsed.data;
  if (!result.ok) return "無法讀取行事曆，請稍後再試。";
  const prefix = `${result.demo ? "模擬資料：" : ""}${formatTaipei(`${result.startDate}T00:00:00+08:00`, true)}${result.days > 1 ? `起 ${result.days} 天` : ""}`;
  if (!result.events.length) return `${prefix}沒有行程。`;
  return `${prefix}有 ${result.events.length} 個行程。` + result.events.map((event) =>
    `${event.summary}，${eventTimeLabel(event, result.startDate, result.days)}`).join("；") + "。";
}
