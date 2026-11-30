import assert from "node:assert/strict";
import { taskResult } from "../lib/live/tasks.ts";
import { taskTools } from "../lib/live/tasks-tools.ts";

const result = taskResult.parse(await taskTools("hermes", true)!.getTasks.execute!({}, { toolCallId: "live-tasks", messages: [] }));
console.log(JSON.stringify({ mode: "real-outline-checklist", result }, null, 2));
assert.ok(result.ok, "Outline task read failed; inspect the server error above");
assert.ok(result.tasks.length > 0);
