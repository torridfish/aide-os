import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { tool } from "ai";
import { z } from "zod";
import { parseQuote, symbolSchema } from "./price.ts";

const run = promisify(execFile);

export function priceTools(mode: string | undefined) {
  if (mode !== "hermes" && mode !== "demo") return undefined;
  const demo = mode === "demo";
  return { getPrice: tool({
    description: "Look up a TWSE-listed stock or ETF's last traded share price in TWD (e.g. TSMC 2330, ETF 0050).",
    inputSchema: z.object({ symbol: symbolSchema }),
    execute: async ({ symbol }, { abortSignal }) => {
      try {
        let data: unknown;
        if (demo) {
          data = { msgArray: [{ c: "2330", n: "台積電", z: "123.45", d: "20250102", t: "13:30:00" }] };
        } else {
          const { stdout } = await run(process.env.MD2UI_HERMES_PYTHON || "python3", [resolve("scripts/hermes-price.py"), symbol], {
            timeout: 25000, maxBuffer: 65536, signal: abortSignal,
          });
          data = JSON.parse(stdout);
        }
        return { ok: true as const, demo, ...parseQuote(symbol, data) };
      } catch (error) {
        if (abortSignal?.aborted) throw error;
        return { ok: false as const, symbol, demo };
      }
    },
  }) };
}
