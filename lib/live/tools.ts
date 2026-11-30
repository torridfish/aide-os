import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { tool } from "ai";
import { z } from "zod";
import { parseQuote, symbolSchema } from "./price.ts";

const run = promisify(execFile);
// Next.js starts the route with the application root as its working directory.
const ROOT = process.cwd();

export function priceTools(mode: string | undefined) {
  if (mode !== "hermes" && mode !== "demo") return undefined;
  const demo = mode === "demo";
  return { getPrice: tool({
    description: "Look up a TWSE-listed stock or ETF's last traded price per unit in TWD (e.g. TSMC 2330, ETF 0050).",
    inputSchema: z.object({ symbol: symbolSchema }),
    execute: async ({ symbol }, { abortSignal }) => {
      try {
        let data: unknown;
        if (demo) {
          data = { msgArray: [{ c: "2330", n: "台積電", z: "123.45", d: "20250102", t: "13:30:00" }] };
        } else {
          const hermes = process.env.MD2UI_HERMES_BIN || "hermes";
          const resolved = await run(hermes, ["--print-runtime-command", "--module", "scripts.hermes_price", symbol], {
            cwd: ROOT, timeout: 10000, maxBuffer: 65536, signal: abortSignal,
          });
          const [command, ...args] = JSON.parse(resolved.stdout) as string[];
          const bootstrap = args.indexOf("-c");
          if (!command || bootstrap < 0 || typeof args[bootstrap + 1] !== "string") throw new Error("Unexpected Hermes runtime command");
          args[bootstrap + 1] = `import sys; sys.path.insert(0, ${JSON.stringify(ROOT)}); ${args[bootstrap + 1]}`;
          const { stdout } = await run(command, args, { cwd: ROOT, timeout: 25000, maxBuffer: 65536, signal: abortSignal });
          data = JSON.parse(stdout);
        }
        return { ok: true as const, demo, ...parseQuote(symbol, data) };
      } catch (error) {
        if (abortSignal?.aborted) throw error;
        console.error("[price] Hermes lookup failed:", error instanceof Error ? error.message : error);
        return { ok: false as const, symbol, demo };
      }
    },
  }) };
}
