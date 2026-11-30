import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { formatEventTime, formatTaipei } from "@/lib/live/calendar-speech";
import { calendarResult } from "@/lib/live/calendar";

export function CalendarCard({ state, output }: { state: string; output?: unknown }) {
  const result = calendarResult.safeParse(output);
  if (state === "output-error") return <p role="status">無法讀取行事曆。</p>;
  if (state !== "output-available") return <p role="status">正在讀取行事曆…</p>;
  if (!result.success) return <p role="status">行事曆格式無法辨識。</p>;
  const data = result.data;
  return <Card className="my-2" aria-label="行事曆">
    <CardHeader>
      <CardDescription>{data.demo ? "模擬資料" : "Google 行事曆"}</CardDescription>
      <CardTitle>{data.ok ? `${data.startDate}${data.days > 1 ? ` 起 ${data.days} 天` : ""}` : "無法讀取行事曆"}</CardTitle>
      {data.ok && (data.events.length ? <ul className="space-y-2">
        {data.events.map((event) => <li key={`${event.id}-${event.start}`}>
          <p>{event.summary}</p>
          <CardDescription>{event.allDay ? `${data.days > 1 ? `${formatTaipei(event.start, true)} ` : ""}整日` : <><time dateTime={event.start}>{formatEventTime(event.start, data.days > 1)}</time>–{formatEventTime(event.end, data.days > 1)}</>}</CardDescription>
        </li>)}
      </ul> : <CardDescription>此期間沒有行程</CardDescription>)}
    </CardHeader>
  </Card>;
}
