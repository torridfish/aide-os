import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { Chat } from "@ai-sdk/react";
import type { UIMessage, UIMessageChunk } from "ai";
import { liveDataPrompt } from "../lib/live/calendar-tools.ts";
import { parseTasks, taskResult } from "../lib/live/tasks.ts";
import { spokenTasks } from "../lib/live/tasks-speech.ts";
import { taskTools } from "../lib/live/tasks-tools.ts";
import { sendVoiceMessage } from "../lib/voice/chat.ts";

const markdown = [
  "## 待辦",
  "- [ ] 重生 random CoT baseline",
  "* [x] 補 noise / mean 實驗",
  "  - [X] swap_latent 收數字",
  "+ [ ] 檢查 [文件](https://example.com)",
  "- [ ]    ",
  "```markdown",
  "- [ ] code block example should be ignored",
  "```",
  "- 一般文字",
].join("\n");

test("tasks keep source, location, update date, order and completion state while ignoring code fences", () => {
  assert.deepEqual(parseTasks({ source: "會議記錄", location: "research › lrm › 2026-11-28", updated: "2026-11-28", markdown }), {
    source: "會議記錄",
    location: "research › lrm › 2026-11-28",
    updated: "2026-11-28",
    tasks: [
      { text: "重生 random CoT baseline", done: false },
      { text: "補 noise / mean 實驗", done: true },
      { text: "swap_latent 收數字", done: true },
      { text: "檢查 [文件](https://example.com)", done: false },
    ],
  });
});

test("empty, overlong and oversized checklists fail closed or stay honest", () => {
  assert.deepEqual(parseTasks({ source: "會議記錄", updated: "2026-11-28", markdown: "## 待辦\n- 沒有 checklist" }).tasks, []);
  assert.throws(() => parseTasks({ source: "會議記錄", updated: "2026-11-28", markdown: "- [ ] " + "x".repeat(501) }));
  const tooMany = Array.from({ length: 201 }, (_, i) => `- [ ] item ${i}`).join("\n");
  assert.throws(() => parseTasks({ source: "會議記錄", updated: "2026-11-28", markdown: tooMany }));
});

test("taskTools stays disabled by default until opted in, sets demo=true, and honors failure switch", async () => {
  delete process.env.AIDE_OS_ENABLE_TASKS;
  assert.equal(taskTools(undefined), undefined);
  assert.equal(taskTools("demo"), undefined);
  assert.equal(taskTools("hermes"), undefined);
  assert.doesNotMatch(liveDataPrompt("base"), /getTasks/);
  assert.match(liveDataPrompt("base", { tasks: true }), /getTasks/);

  const tools = taskTools("demo", true);
  assert.ok(tools);
  const ok = taskResult.parse(await tools.getTasks.execute!({}, { toolCallId: "t1", messages: [] }));
  assert.equal(ok.ok, true);
  assert.equal(ok.demo, true);
  assert.ok(ok.tasks.length >= 2);
  process.env.AIDE_OS_TASKS_DEMO_FAIL = "1";
  try {
    const failed = taskResult.parse(await tools.getTasks.execute!({}, { toolCallId: "t2", messages: [] }));
    assert.deepEqual(failed, { ok: false, demo: true });
  } finally {
    delete process.env.AIDE_OS_TASKS_DEMO_FAIL;
  }
});

test("spokenTasks summarizes checked results, omits missing dates, strips link URLs, and handles empty/all-done/failure", () => {
  const mixed = spokenTasks({
    ok: true,
    demo: true,
    source: "會議記錄",
    updated: "2025-01-02",
    tasks: [
      { text: "檢查 [報告](https://example.com)", done: false },
      { text: "完成對照", done: true },
    ],
  });
  assert.equal(mixed, "模擬資料：會議記錄，更新於 2025-01-02，共有 2 項待辦，1 項未完成、1 項已完成。未完成：檢查 報告。");
  assert.equal(
    spokenTasks({ ok: true, demo: false, source: "會議記錄", tasks: [{ text: "A", done: false }] }),
    "會議記錄，共有 1 項待辦，1 項未完成。未完成：A。",
  );
  assert.equal(
    spokenTasks({ ok: true, demo: false, source: "會議記錄", updated: "2026-11-28", tasks: [{ text: "A", done: true }] }),
    "會議記錄，更新於 2026-11-28，共有 1 項待辦，已全部完成。",
  );
  assert.equal(
    spokenTasks({ ok: true, demo: false, source: "會議記錄", updated: "2026-11-28", tasks: [] }),
    "會議記錄，更新於 2026-11-28，目前沒有待辦。",
  );
  assert.equal(spokenTasks({ ok: false, demo: false }), "無法讀取待辦，請稍後再試。");
  assert.equal(spokenTasks({ unexpected: true }), null);
});

test("voice reads validated getTasks output instead of contradictory model prose", async () => {
  const output = {
    ok: true,
    demo: true,
    source: "會議記錄",
    updated: "2025-01-02",
    tasks: [
      { text: "重生 random CoT baseline", done: false },
      { text: "補 noise / mean 實驗", done: true },
    ],
  };
  const chat = new Chat<UIMessage>({
    transport: {
      reconnectToStream: async () => null,
      sendMessages: async () => new ReadableStream<UIMessageChunk>({
        start(controller) {
          controller.enqueue({ type: "tool-input-available", toolCallId: "t", toolName: "getTasks", input: {} });
          controller.enqueue({ type: "tool-output-available", toolCallId: "t", output });
          controller.enqueue({ type: "text-start", id: "t" });
          controller.enqueue({ type: "text-delta", id: "t", delta: "你完全沒有待辦事項。" });
          controller.enqueue({ type: "text-end", id: "t" });
          controller.close();
        },
      }),
    },
  });
  assert.equal(
    await sendVoiceMessage(chat, "我有什麼待辦？"),
    "模擬資料：會議記錄，更新於 2025-01-02，共有 2 項待辦，1 項未完成、1 項已完成。未完成：重生 random CoT baseline。",
  );
});

test("aide_os_hermes.tasks parses headers, paginates, supports direct document ID and rejects write tools", () => {
  const script = `
import json
import aide_os_hermes.tasks as t

calls = []
def fake_call(name, args):
    calls.append((name, args))
    if name == "outline-personal__search_documents":
        assert args["sort"] == "updated"
        return "2 documents match.\\n\\n[doc1] 會議記錄\\n  in: research › lrm › 2026-11-28 | updated 2026-11-28 | rev 3\\n"
    if args.get("offset") is None:
        return "[doc1] 會議記錄\\nin: research › lrm › 2026-11-28 | rev 3 | updated 2026-11-28 by User\\nContinue with offset=3.\\n---\\n- [ ] page1"
    return "[doc1] 會議記錄\\nin: research › lrm › 2026-11-28 | rev 3 | updated 2026-11-28 by User\\n---\\n- [x] page2"

out = t.fetch_tasks(None, call=fake_call)
assert out["source"] == "會議記錄"
assert out["location"] == "research › lrm › 2026-11-28"
assert out["updated"] == "2026-11-28"
assert "- [ ] page1" in out["markdown"] and "- [x] page2" in out["markdown"]
assert len(calls) == 3

direct_calls = []
def fake_direct(name, args):
    direct_calls.append((name, args))
    return "[pin9] 週會\\nin: team | rev 1 | updated 2026-11-29 by User\\n---\\n- [ ] direct"
pinned = t.fetch_tasks("pin9", call=fake_direct)
assert pinned["source"] == "週會" and pinned["updated"] == "2026-11-29"
assert direct_calls == [("outline-personal__read_document", {"document": "pin9"})]

try:
    t._call("outline-personal__edit_document", {})
    raise AssertionError("write tool must be rejected")
except ValueError:
    pass

try:
    t.fetch_tasks("loop", call=lambda n, a: "[loop] X\\nin: a | updated 2026-11-29\\nContinue with offset=2.\\n---\\n- [ ] x")
    raise AssertionError("infinite pagination must fail")
except RuntimeError:
    pass

no_date = t.fetch_tasks("nodate", call=lambda n, a: "[nodate] 筆記\\nin: team | rev 1\\n---\\n- [ ] item")
assert no_date["updated"] is None

import os
os.environ["AIDE_OS_MAGPIE_HUB"] = "https://example.com/mcp"
try:
    t._hub_url()
    raise AssertionError("remote hub must be rejected")
except ValueError:
    pass
finally:
    os.environ.pop("AIDE_OS_MAGPIE_HUB", None)

print("OK")
`;
  const result = execFileSync("python3", ["-c", script], { encoding: "utf-8" });
  assert.equal(result.trim(), "OK");
});
