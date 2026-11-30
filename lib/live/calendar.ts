import { z } from "zod";

export const calendarInput = z.object({ startDate: z.iso.date().optional(), days: z.number().int().min(1).max(7).default(1) });
export const calendarEvent = z.object({
  id: z.string().max(200), summary: z.string().trim().min(1).max(500),
  start: z.iso.datetime({ offset: true }), end: z.iso.datetime({ offset: true }), allDay: z.boolean(),
});
export const calendarResult = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), demo: z.boolean(), startDate: z.iso.date(), days: z.number().int().min(1).max(7), events: z.array(calendarEvent).max(500) }),
  z.object({ ok: z.literal(false), demo: z.boolean() }),
]);

export function parseCalendar(startDate: string, days: number, raw: unknown) {
  const events = z.array(z.object({ id: z.string(), summary: z.string(), start: z.string(), end: z.string() })).max(500).parse(raw);
  return { startDate, days, events: [...new Map(events.map((event) => {
    const allDay = /^\d{4}-\d{2}-\d{2}$/.test(event.start);
    const normalized = calendarEvent.parse({ ...event, summary: event.summary.trim() || "無標題", start: allDay ? `${event.start}T00:00:00+08:00` : event.start,
      end: allDay ? `${event.end}T00:00:00+08:00` : event.end, allDay });
    return [`${normalized.id}-${normalized.start}`, normalized] as const;
  })).values()].sort((a, b) => Date.parse(a.start) - Date.parse(b.start)) };
}
