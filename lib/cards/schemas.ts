/**
 * Card schemas: the *only* props the model can influence. Server-safe (no
 * React) so the route handler can build the system prompt from the same
 * source of truth the renderer validates against.
 *
 * z.object() strips unknown keys, so extra model-provided fields never reach
 * a component.
 */
import { z } from "zod";

export const weatherSchema = z.object({
  city: z.string().trim().min(1).max(80),
  temp: z.number().finite(),
  unit: z.enum(["C", "F"]).default("C"),
  condition: z
    .enum(["sunny", "partly-cloudy", "cloudy", "rain", "storm", "snow", "fog", "wind"])
    .optional(),
  high: z.number().finite().optional(),
  low: z.number().finite().optional(),
  /** Chance of rain, 0..1. */
  rain: z.number().min(0).max(1).optional(),
  /** Free-form freshness label, e.g. "updated 10:30". */
  updated: z.string().max(40).optional(),
});
export type WeatherProps = z.output<typeof weatherSchema>;

const listItemSchema = z.union([
  z.string().trim().min(1).max(300),
  z.object({
    text: z.string().trim().min(1).max(300),
    done: z.boolean().optional(),
    note: z.string().max(200).optional(),
  }),
]);

export const listSchema = z.object({
  title: z.string().trim().max(120).optional(),
  ordered: z.boolean().default(false),
  items: z.array(listItemSchema).min(1).max(50),
});
export type ListProps = z.output<typeof listSchema>;

export interface CardSpec {
  schema: z.ZodType;
  /** One line for the system prompt. */
  description: string;
  /** Example JSON body for the system prompt. */
  example: unknown;
}

export const cardSpecs = {
  weather: {
    schema: weatherSchema,
    description:
      'Current weather for one place. Fields: city, temp, unit ("C"|"F"), condition (sunny|partly-cloudy|cloudy|rain|storm|snow|fog|wind), high, low, rain (0..1 chance), updated.',
    example: { city: "Tokyo", temp: 18, high: 22, low: 14, rain: 0.1, condition: "partly-cloudy" },
  },
  list: {
    schema: listSchema,
    description:
      "A short titled list or checklist. Fields: title, ordered (bool), items (strings or {text, done, note}).",
    example: { title: "Today", items: [{ text: "Buy milk", done: true }, "Call mom"] },
  },
} satisfies Record<string, CardSpec>;

export type CardName = keyof typeof cardSpecs;

export function isCardName(name: string): name is CardName {
  // Own-property check: "constructor" / "__proto__" must never resolve.
  return Object.prototype.hasOwnProperty.call(cardSpecs, name);
}
