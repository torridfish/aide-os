import { spokenText } from "../voice/spoken-text.ts";
import { taskResult } from "./tasks.ts";

export function spokenTasks(output: unknown): string | null {
  const parsed = taskResult.safeParse(output);
  if (!parsed.success) return null;
  const result = parsed.data;
  if (!result.ok) return "無法讀取待辦，請稍後再試。";
  const prefix = `${result.demo ? "模擬資料：" : ""}${result.source}，${result.updated ? `更新於 ${result.updated}，` : ""}`;
  if (!result.tasks.length) return `${prefix}目前沒有待辦。`;
  const pending = result.tasks.filter((item) => !item.done);
  const doneCount = result.tasks.length - pending.length;
  if (!pending.length) return `${prefix}共有 ${result.tasks.length} 項待辦，已全部完成。`;
  const countSummary = `共有 ${result.tasks.length} 項待辦，${pending.length} 項未完成${doneCount ? `、${doneCount} 項已完成` : ""}。`;
  const items = pending.map((item) => spokenText(item.text).replace(/\n+/g, " ").trim() || item.text).join("；");
  return `${prefix}${countSummary}未完成：${items}。`;
}
