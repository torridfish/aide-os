/**
 * Pure resolution of a split card segment into a render decision. Every
 * failure mode maps to an explicit fallback; nothing is silently dropped and
 * nothing throws.
 */
import type { Segment } from "../aide-os/split-blocks.ts";
import { cardSpecs, isCardName, type CardName } from "./schemas.ts";

type CardSegment = Extract<Segment, { kind: "card" }>;

export type ResolvedCard =
  | { type: "pending"; name: string; known: boolean }
  | { type: "ok"; name: CardName; props: unknown }
  /** Valid JSON, but `card:<name>` is not in the registry. */
  | { type: "unknown"; name: string; data: unknown }
  /** Body is not parseable JSON. */
  | { type: "invalid-json"; name: string; raw: string; error: string }
  /** Known card, JSON parsed, but props fail the zod schema. */
  | { type: "invalid-props"; name: string; data: unknown; issues: string[] }
  /** Stream ended before the closing fence. */
  | { type: "unterminated"; name: string; raw: string };

export function resolveCard(seg: CardSegment): ResolvedCard {
  const known = isCardName(seg.name);
  if (seg.status === "streaming") return { type: "pending", name: seg.name, known };
  if (seg.status === "unterminated") return { type: "unterminated", name: seg.name, raw: seg.body };

  let data: unknown;
  try {
    data = JSON.parse(seg.body);
  } catch (e) {
    return {
      type: "invalid-json",
      name: seg.name,
      raw: seg.body,
      error: e instanceof Error ? e.message : String(e),
    };
  }

  if (!known) return { type: "unknown", name: seg.name, data };

  const name = seg.name as CardName;
  const parsed = cardSpecs[name].schema.safeParse(data);
  if (!parsed.success) {
    return {
      type: "invalid-props",
      name,
      data,
      issues: parsed.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`),
    };
  }
  return { type: "ok", name, props: parsed.data };
}
