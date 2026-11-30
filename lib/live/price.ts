import { z } from "zod";

export const symbolSchema = z.string().regex(/^\d{4,6}$/);
const quote = z.object({
  symbol: symbolSchema, name: z.string().min(1).max(100), price: z.number().positive(),
  currency: z.literal("TWD"), asOf: z.iso.datetime({ offset: true }).nullable(),
  previousClose: z.number().positive().optional(),
});
export const priceResult = z.discriminatedUnion("ok", [
  quote.extend({ ok: z.literal(true), demo: z.boolean() }),
  z.object({ ok: z.literal(false), symbol: symbolSchema, demo: z.boolean() }),
]);

const feed = z.object({ msgArray: z.array(z.object({
  c: symbolSchema, n: z.string(), z: z.string(), d: z.string().optional(), t: z.string().optional(),
  y: z.unknown().optional(),
})) });

export function hasSuccessfulPrice(parts: readonly { type: string; state?: string; output?: unknown }[]): boolean {
  return parts.some((part) => part.type === "tool-getPrice" && part.state === "output-available" && priceResult.safeParse(part.output).data?.ok === true);
}

const decimal = /^\d+(\.\d+)?$/;

export function parseQuote(symbol: string, body: unknown) {
  const row = feed.parse(body).msgArray.find((item) => item.c === symbol);
  if (!row || !decimal.test(row.z)) throw new Error("No last trade for this symbol");
  const date = row.d?.replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3");
  const time = z.iso.datetime({ offset: true }).safeParse(`${date}T${row.t}+08:00`);
  const previousClose = typeof row.y === "string" && decimal.test(row.y) ? Number(row.y) : 0;
  return quote.parse({
    symbol,
    name: row.n,
    price: Number(row.z),
    currency: "TWD",
    asOf: time.success ? time.data : null,
    ...(previousClose > 0 && Number.isFinite(previousClose) ? { previousClose } : {}),
  });
}
