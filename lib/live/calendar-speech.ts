import { calendarResult } from "./calendar.ts";

export function formatTaipei(iso: string, date = false) {
  return new Intl.DateTimeFormat("zh-TW", date ? { dateStyle: "long", timeZone: "Asia/Taipei" }
    : { timeStyle: "short", timeZone: "Asia/Taipei" }).format(new Date(iso));
}

export function spokenCalendar(output: unknown): string | null {
  const parsed = calendarResult.safeParse(output);
  if (!parsed.success) return null;
  const result = parsed.data;
  if (!result.ok) return "無法讀取行事曆，請稍後再試。";
  const prefix = `${result.demo ? "模擬資料：" : ""}${formatTaipei(`${result.startDate}T00:00:00+08:00`, true)}`;
  if (!result.events.length) return `${prefix}沒有行程。`;
  return `${prefix}有 ${result.events.length} 個行程。` + result.events.map((event) =>
    `${event.summary}，${event.allDay ? "整日" : `${formatTaipei(event.start)}到${formatTaipei(event.end)}`}`).join("；") + "。";
}
