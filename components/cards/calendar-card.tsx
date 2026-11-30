import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { eventTimeLabel } from "@/lib/live/calendar-speech";
import { calendarResult } from "@/lib/live/calendar";

export function CalendarCard({ state, output }: { state: string; output?: unknown }) {
  const result = calendarResult.safeParse(output);
  if (state === "output-error") {
    return (
      <Card data-card="calendar" className="w-full max-w-md py-4" aria-label="行事曆">
        <CardHeader><p role="status">無法讀取行事曆。</p></CardHeader>
      </Card>
    );
  }
  if (state !== "output-available") {
    return (
      <Card data-card="calendar" className="w-full max-w-md py-4" aria-label="行事曆">
        <CardHeader><p role="status">正在讀取行事曆…</p></CardHeader>
      </Card>
    );
  }
  if (!result.success) {
    return (
      <Card data-card="calendar" className="w-full max-w-md py-4" aria-label="行事曆">
        <CardHeader><p role="status">行事曆格式無法辨識。</p></CardHeader>
      </Card>
    );
  }
  const data = result.data;
  return <Card data-card="calendar" className="w-full max-w-md py-4" aria-label="行事曆">
    <CardHeader className="gap-1.5">
      <CardDescription>{data.demo ? "模擬資料" : "Google 行事曆"}</CardDescription>
      <CardTitle>{data.ok ? `${data.startDate}${data.days > 1 ? ` 起 ${data.days} 天` : ""}` : "無法讀取行事曆"}</CardTitle>
      {data.ok && (data.events.length ? <ul className="space-y-1.5">
        {data.events.map((event) => <li key={`${event.id}-${event.start}`}>
          <p>{event.summary}</p>
          <CardDescription><time dateTime={event.start}>{eventTimeLabel(event, data.startDate, data.days)}</time></CardDescription>
        </li>)}
      </ul> : <CardDescription>此期間沒有行程</CardDescription>)}
    </CardHeader>
  </Card>;
}
