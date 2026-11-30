import { tool } from "ai";
import { z } from "zod";
import { parseTasks } from "./tasks.ts";
import { runHermesModule } from "./hermes.ts";

const DEMO_FEED = {
  source: "會議記錄",
  location: "research › lrm › 2025-01-02",
  updated: "2025-01-02",
  markdown: [
    "## 待辦",
    "- [ ] 重生 random CoT baseline",
    "- [x] 補 noise / mean 實驗",
    "- [ ] 確認會議麥克風問題",
  ].join("\n"),
};

export function taskTools(mode: string | undefined, enabled = process.env.AIDE_OS_ENABLE_TASKS === "1") {
  if (!enabled || (mode !== "hermes" && mode !== "demo")) return undefined;
  const demo = mode === "demo";
  return {
    getTasks: tool({
      description: "Read the latest Outline checklist for the user's current tasks. No arguments.",
      inputSchema: z.object({}),
      execute: async (_input, { abortSignal }) => {
        try {
          if (demo && process.env.AIDE_OS_TASKS_DEMO_FAIL === "1") {
            throw new Error("Simulated tasks lookup failure");
          }
          const data = demo ? DEMO_FEED : await runHermesModule("aide_os_hermes.tasks", [], abortSignal);
          return { ok: true as const, demo, ...parseTasks(data) };
        } catch (error) {
          if (abortSignal?.aborted) throw error;
          console.error("[tasks] Hermes lookup failed:", error instanceof Error ? error.message : error);
          return { ok: false as const, demo };
        }
      },
    }),
  };
}
