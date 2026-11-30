import { tool } from "ai";
import { calendarInput, parseCalendar } from "./calendar.ts";
import { runHermesModule } from "./hermes.ts";

export function taipeiToday(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Taipei" }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function liveDataPrompt(base: string, options: { tasks?: boolean } = {}) {
  const tasksRule = options.tasks ? " For task or todo questions call getTasks." : "";
  return `${base}\nCurrent Asia/Taipei date: ${taipeiToday()}. Resolve relative calendar dates explicitly. For the latest TWSE trade price call getPrice. The tool does not provide historical candles. For calendar questions call getCalendar.${tasksRule} The page and speech render checked tool results directly. Never guess data or emit a live-data block.`;
}

export function calendarTools(mode: string | undefined) {
  if (mode !== "hermes" && mode !== "demo") return undefined;
  const demo = mode === "demo";
  return { getCalendar: tool({
    description: "Read Google Calendar events for a Taipei date range. Omit startDate for today. days is 1 to 7.",
    inputSchema: calendarInput,
    execute: async ({ startDate, days }, { abortSignal }) => {
      const date = startDate ?? taipeiToday();
      try {
        const data = demo ? [
          { id: "demo-event", summary: "研究會議", start: "2025-01-02T09:00:00+08:00", end: "2025-01-02T10:00:00+08:00" },
          ...(days > 1 ? [{ id: "demo-event-2", summary: "次日會議", start: "2025-01-03T11:00:00+08:00", end: "2025-01-03T12:00:00+08:00" }] : []),
        ]
          : await runHermesModule("aide_os_hermes.calendar", [date, String(days)], abortSignal);
        // Never return a fixture for a different requested day.
        if (demo && (date !== "2025-01-02")) throw new Error("Demo calendar only supports 2025-01-02");
        return { ok: true as const, demo, ...parseCalendar(date, days, data) };
      } catch (error) {
        if (abortSignal?.aborted) throw error;
        console.error("[calendar] Hermes lookup failed:", error instanceof Error ? error.message : error);
        return { ok: false as const, demo };
      }
    },
  }) };
}
