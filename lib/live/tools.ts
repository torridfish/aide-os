import { tool } from "ai";
import { z } from "zod";
import { parseQuote, symbolSchema } from "./price.ts";
import { runHermesModule } from "./hermes.ts";

export function priceTools(mode: string | undefined) {
  if (mode !== "hermes" && mode !== "demo") return undefined;
  const demo = mode === "demo";
  return { getPrice: tool({
    description: "Look up a TWSE-listed stock or ETF's last traded price per share in TWD (e.g. TSMC 2330, ETF 0050).",
    inputSchema: z.object({ symbol: symbolSchema }),
    execute: async ({ symbol }, { abortSignal }) => {
      try {
        const data = demo ? { msgArray: [{ c: "2330", n: "台積電", z: "123.45", y: "121.00", d: "20250102", t: "13:30:00" }] }
          : await runHermesModule("aide_os_hermes.price", [symbol], abortSignal);
        return { ok: true as const, demo, ...parseQuote(symbol, data) };
      } catch (error) {
        if (abortSignal?.aborted) throw error;
        console.error("[price] Hermes lookup failed:", error instanceof Error ? error.message : error);
        return { ok: false as const, symbol, demo };
      }
    },
  }) };
}
