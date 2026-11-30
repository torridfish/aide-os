import assert from "node:assert/strict";
import test from "node:test";
import { calendarResult, parseCalendar } from "../lib/live/calendar.ts";
import { calendarTools } from "../lib/live/calendar-tools.ts";
import { spokenCalendar } from "../lib/live/calendar-speech.ts";

const raw = [{ id: "e1", summary: "研究會議", start: "2025-01-02T09:00:00+08:00", end: "2025-01-02T10:00:00+08:00" }];
test("calendar keeps source event times and normalizes all-day dates", () => {
  assert.deepEqual(parseCalendar("2025-01-02", 1, raw).events[0], { ...raw[0], allDay: false });
  const allDay = parseCalendar("2025-01-02", 1, [{ ...raw[0], start: "2025-01-02", end: "2025-01-03" }]).events[0];
  assert.equal(allDay.start, "2025-01-02T00:00:00+08:00");
  assert.equal(allDay.allDay, true);
});
test("demo cannot return events for a different date", async (t) => {
  t.mock.method(console, "error", () => {});
  const execute = calendarTools("demo")!.getCalendar.execute!;
  const good = calendarResult.parse(await execute({ startDate: "2025-01-02", days: 1 }, { toolCallId: "c", messages: [] }));
  assert.equal(good.ok, true);
  assert.deepEqual(await execute({ startDate: "2025-01-03", days: 1 }, { toolCallId: "c", messages: [] }), { ok: false, demo: true });
});

test("calendar speech uses checked event count, names and source times", () => {
  const result = { ...parseCalendar("2025-01-02", 1, raw), ok: true as const, demo: true };
  assert.equal(spokenCalendar(result), "模擬資料：2025年1月2日有 1 個行程。研究會議，上午9:00到上午10:00。");
  assert.match(spokenCalendar({ ok: false, demo: false }) ?? "", /無法讀取行事曆/);
});
