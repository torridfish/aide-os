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

const pricePoint = z.number().min(0.000001).max(1e9);
const candleSchema = z.object({
  date: z.iso.date(),
  open: pricePoint,
  high: pricePoint,
  low: pricePoint,
  close: pricePoint,
}).refine(({ open, high, low, close }) => high >= Math.max(open, close) && low <= Math.min(open, close), {
  message: "High and low must contain the open and close prices",
});

export const candlesSchema = z.object({
  title: z.string().trim().min(1).max(80),
  source: z.enum(["user", "illustrative"]),
  candles: z.array(candleSchema).min(2).max(40).refine(
    (candles) => candles.every((candle, index) => index === 0 || candle.date > candles[index - 1].date),
    { message: "Candle dates must be distinct and in ascending order" },
  ),
});
export type CandlesProps = z.output<typeof candlesSchema>;

export const recipeSchema = z.object({
  title: z.string().trim().min(1).max(80),
  servings: z.number().int().min(1).max(24),
  minutes: z.number().int().min(1).max(2880),
  ingredients: z.array(z.object({
    name: z.string().trim().min(1).max(60),
    amount: z.string().trim().min(1).max(40),
  })).min(1).max(16),
  steps: z.array(z.string().trim().min(1).max(240)).min(1).max(12),
});
export type RecipeProps = z.output<typeof recipeSchema>;

export const explainerSchema = z.object({
  title: z.string().trim().min(1).max(80),
  steps: z.array(z.object({
    title: z.string().trim().min(1).max(60),
    detail: z.string().trim().min(1).max(240),
    example: z.string().trim().max(120).optional(),
  })).min(2).max(8),
});
export type ExplainerProps = z.output<typeof explainerSchema>;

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
  candles: {
    schema: candlesSchema,
    description: "An illustrative candlestick chart. Fields: title, source (\"user\" or \"illustrative\"), candles (2 to 40 {date: ISO day, open, high, low, close} objects, oldest first). Use source \"user\" only for values supplied by the user. Use source \"illustrative\" for sample values in an explicitly hypothetical example. For an actual historical price request, explain if data is unavailable. Never invent historical market figures or infer them from a current price.",
    example: {
      title: "Candlestick example",
      source: "illustrative",
      candles: [
        { date: "2025-01-02", open: 100, high: 107, low: 98, close: 105 },
        { date: "2025-01-03", open: 105, high: 109, low: 101, close: 103 },
      ],
    },
  },
  recipe: {
    schema: recipeSchema,
    description: "A recipe that needs measured ingredients and cooking steps. Fields: title, servings (integer), minutes (integer), ingredients (array of {name, amount}), steps (ordered array of plain text strings).",
    example: {
      title: "Scallion eggs", servings: 2, minutes: 10,
      ingredients: [{ name: "Eggs", amount: "3" }, { name: "Scallion", amount: "1 stalk" }],
      steps: ["Beat the eggs with the chopped scallion.", "Cook over medium heat until set."],
    },
  },
  explainer: {
    schema: explainerSchema,
    description: "A worked example for a scientific or technical concept. Fields: title, steps (2 to 8 {title, detail, example?} objects). Use plain text for explanations and show calculations as literal expressions.",
    example: {
      title: "Modular arithmetic",
      steps: [
        { title: "Divide", detail: "Divide 17 by 5 and take the whole-number quotient.", example: "17 = 3 × 5 + 2" },
        { title: "Keep the remainder", detail: "The remainder is the result of the modulo operation.", example: "17 mod 5 = 2" },
      ],
    },
  },
} satisfies Record<string, CardSpec>;

export type CardName = keyof typeof cardSpecs;

export function isCardName(name: string): name is CardName {
  // Own-property check: "constructor" / "__proto__" must never resolve.
  return Object.prototype.hasOwnProperty.call(cardSpecs, name);
}
