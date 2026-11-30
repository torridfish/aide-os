/**
 * Component registry: `card:<name>` → { zod schema, component, skeleton }.
 * Only names present here ever render as components.
 */
import type { ComponentType } from "react";
import type { z } from "zod";
import { cardSpecs, type CardName } from "@/lib/cards/schemas";
import { ListCard, ListSkeleton } from "./list-card";
import { WeatherCard, WeatherSkeleton } from "./weather-card";

export interface CardDefinition<S extends z.ZodType> {
  schema: S;
  Component: ComponentType<{ props: z.output<S> }>;
  Skeleton: ComponentType;
}

function defineCard<S extends z.ZodType>(def: CardDefinition<S>) {
  return def;
}

export const cardRegistry = {
  weather: defineCard({ schema: cardSpecs.weather.schema, Component: WeatherCard, Skeleton: WeatherSkeleton }),
  list: defineCard({ schema: cardSpecs.list.schema, Component: ListCard, Skeleton: ListSkeleton }),
} satisfies Record<CardName, CardDefinition<z.ZodType>>;
