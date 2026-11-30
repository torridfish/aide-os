import { tool } from "ai";
import { calendarInput, parseCalendar } from "./calendar.ts";
import { runHermesModule } from "./hermes.ts";

export function calendarTools(mode: string | undefined) {
  if (mode !== "hermes" && mode !== "demo") return undefined;
  const demo = mode === "demo";
  return { getCalendar: tool({
    description: "Read Google Calendar events for a Taipei date range. Omit startDate for today. days is 1 to 7.",
    inputSchema: calendarInput,
    execute: async ({ startDate, days }, { abortSignal }) => {
      const date = startDate ?? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(new Date());
      try {
        const data = demo ? [{ id: "demo-event", summary: "研究會議", start: "2025-01-02T09:00:00+08:00", end: "2025-01-02T10:00:00+08:00" }]
          : await runHermesModule("md2ui_hermes.calendar", [date, String(days)], abortSignal);
        // Never return a fixture for a different requested day.
        if (demo && (date !== "2025-01-02" || days !== 1)) throw new Error("Demo calendar only supports 2025-01-02");
        return { ok: true as const, demo, ...parseCalendar(date, days, data) };
      } catch (error) {
        if (abortSignal?.aborted) throw error;
        console.error("[calendar] Hermes lookup failed:", error instanceof Error ? error.message : error);
        return { ok: false as const, demo };
      }
    },
  }) };
}
