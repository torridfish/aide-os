import assert from "node:assert/strict";
import { calendarResult } from "../lib/live/calendar.ts";
import { calendarTools } from "../lib/live/calendar-tools.ts";

// Deliberately unmocked: exercises Hermes terminal_tool and the installed Google wrapper.
const startDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(new Date());
const result = calendarResult.parse(await calendarTools("hermes")!.getCalendar.execute!({ startDate, days: 1 }, { toolCallId: "live-calendar", messages: [] }));
console.log(JSON.stringify({ mode: "real-hermes-google-calendar", result }, null, 2));
assert.ok(result.ok, "Real Google Calendar read failed; see the logged OAuth/API error");
