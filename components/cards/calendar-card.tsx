import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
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
      <CardTitle>{data.ok ? data.startDate : "無法讀取行事曆"}</CardTitle>
      {data.ok && (data.events.length ? <ul className="space-y-2">
        {data.events.map((event) => <li key={event.id}>
          <p>{event.summary}</p>
          <CardDescription>{event.allDay ? "整日" : <><time dateTime={event.start}>{new Intl.DateTimeFormat("zh-TW", { timeStyle: "short", timeZone: "Asia/Taipei" }).format(new Date(event.start))}</time>–{new Intl.DateTimeFormat("zh-TW", { timeStyle: "short", timeZone: "Asia/Taipei" }).format(new Date(event.end))}</>}</CardDescription>
        </li>)}
      </ul> : <CardDescription>此期間沒有行程</CardDescription>)}
    </CardHeader>
  </Card>;
}
