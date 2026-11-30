import { z } from "zod";

export const task = z.object({
  text: z.string().trim().min(1).max(500),
  done: z.boolean(),
});

const taskPayload = z.object({
  source: z.string().trim().min(1).max(200),
  location: z.string().trim().min(1).max(200).optional(),
  updated: z.string().trim().min(1).max(40).optional(),
  tasks: z.array(task).max(200),
});

export const taskResult = z.discriminatedUnion("ok", [
  taskPayload.extend({ ok: z.literal(true), demo: z.boolean() }),
  z.object({ ok: z.literal(false), demo: z.boolean() }),
]);

const rawTaskFeed = z.object({
  source: z.string().trim().min(1).max(200),
  location: z.string().trim().max(200).nullable().optional(),
  updated: z.string().trim().max(40).nullable().optional(),
  markdown: z.string(),
});

export function parseTasks(raw: unknown) {
  const { source, location, updated, markdown } = rawTaskFeed.parse(raw);
  const items: z.infer<typeof task>[] = [];
  let fence: { char: string; len: number } | null = null;
  for (const line of markdown.split(/\r?\n/)) {
    const trimmed = line.trim();
    const fenceMatch = /^(`{3,}|~{3,})/.exec(trimmed);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      if (!fence) {
        fence = { char: marker[0], len: marker.length };
      } else if (marker[0] === fence.char && marker.length >= fence.len && trimmed === marker) {
        fence = null;
      }
      continue;
    }
    if (fence) continue;
    const match = /^[-*+]\s+\[( |x|X)\]\s+(.*)$/.exec(trimmed);
    if (!match) continue;
    const text = match[2].trim();
    if (!text) continue;
    items.push(task.parse({ done: match[1].toLowerCase() === "x", text }));
  }
  const cleanLocation = location?.trim() || undefined;
  const cleanUpdated = updated?.trim() || undefined;
  return taskPayload.parse({
    source,
    ...(cleanLocation ? { location: cleanLocation } : {}),
    ...(cleanUpdated ? { updated: cleanUpdated } : {}),
    tasks: items,
  });
}
