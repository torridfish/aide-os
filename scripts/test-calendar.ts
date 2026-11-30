import assert from "node:assert/strict";
import test from "node:test";
import { calendarResult, parseCalendar } from "../lib/live/calendar.ts";
import { calendarTools, liveDataPrompt } from "../lib/live/calendar-tools.ts";
import { eventTimeLabel, spokenCalendar } from "../lib/live/calendar-speech.ts";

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

test("multi-calendar events are deduplicated and sorted", () => {
  const later = { ...raw[0], start: "2025-01-03T09:00:00+08:00", end: "2025-01-03T10:00:00+08:00" };
  const result = parseCalendar("2025-01-02", 2, [later, raw[0], later]);
  assert.deepEqual(result.events.map((e) => e.start), [raw[0].start, later.start]);
});

test("spanning and overnight events speak their own dates", () => {
  const label = (event: Parameters<typeof eventTimeLabel>[0]) => eventTimeLabel(event, "2025-01-03", 1);
  assert.equal(label({ allDay: false, start: "2025-01-01T09:00:00+08:00", end: "2025-01-05T17:00:00+08:00" }), "1月1日 上午9:00到1月5日 下午5:00");
  assert.equal(label({ allDay: true, start: "2025-01-01", end: "2025-01-06" }), "2025年1月1日到2025年1月5日整日");
  assert.match(label({ allDay: false, start: "2025-01-03T23:00:00+08:00", end: "2025-01-04T01:00:00+08:00" }), /凌晨1:00$/);
  assert.equal(label({ allDay: false, start: "2025-01-03T10:00:00+08:00", end: "2025-01-03T11:00:00+08:00" }), "上午10:00到上午11:00");
  assert.equal(eventTimeLabel({ allDay: true, start: "2025-01-03", end: "2025-01-05" }, "2025-01-03", 1), "2025年1月3日到2025年1月4日整日");
});

test("multi-day speech states the range and each event date", () => {
  const data = parseCalendar("2025-01-02", 3, [{ ...raw[0], start: "2025-01-03T09:00:00+08:00", end: "2025-01-03T10:00:00+08:00" }]);
  const spoken = spokenCalendar({ ...data, ok: true, demo: false }) ?? "";
  assert.match(spoken, /2025年1月2日起 3 天/);
  assert.match(spoken, /1月3日/);
});

test("prompt anchors relative dates in the current Taipei day", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-11-30T16:30:00Z") });
  assert.match(liveDataPrompt("base"), /Current Asia\/Taipei date: 2026-12-01/);
});

test("calendar speech uses checked event count, names and source times", () => {
  const result = { ...parseCalendar("2025-01-02", 1, raw), ok: true as const, demo: true };
  assert.equal(spokenCalendar(result), "模擬資料：2025年1月2日有 1 個行程。研究會議，上午9:00到上午10:00。");
  assert.match(spokenCalendar({ ok: false, demo: false }) ?? "", /無法讀取行事曆/);
});
