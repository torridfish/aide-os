import { Icon, type IconName } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { WeatherProps } from "@/lib/cards/schemas";

const CONDITION: Record<NonNullable<WeatherProps["condition"]>, { icon: IconName; label: string }> = {
  sunny: { icon: "weather-sunny", label: "Sunny" },
  "partly-cloudy": { icon: "weather-partly-cloudy", label: "Partly cloudy" },
  cloudy: { icon: "weather-cloudy", label: "Cloudy" },
  rain: { icon: "weather-rain", label: "Rain" },
  storm: { icon: "weather-storm", label: "Storm" },
  snow: { icon: "weather-snow", label: "Snow" },
  fog: { icon: "weather-fog", label: "Fog" },
  wind: { icon: "weather-wind", label: "Windy" },
};

const fmt = (n: number) => `${Math.round(n)}°`;

export function WeatherCard({ props }: { props: WeatherProps }) {
  const cond = props.condition ? CONDITION[props.condition] : undefined;
  return (
    <Card data-card="weather" className="w-full max-w-md">
      <CardHeader>
        <p className="eyebrow flex items-center gap-1.5">
          <Icon name={cond?.icon ?? "weather-partly-cloudy"} className="size-3.5 text-primary" />
          <span>Weather</span>
        </p>
        <CardTitle className="text-xl">{props.city}</CardTitle>
        {cond && (
          <CardAction>
            <div
              aria-label={cond.label}
              className="flex items-center gap-2 rounded-xl bg-secondary px-3 py-2 text-secondary-foreground"
            >
              <Icon name={cond.icon} className="size-5 text-primary" />
              <span className="text-xs font-medium">{cond.label}</span>
            </div>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="flex items-end justify-between gap-4 border-t border-border/70 pt-4">
        <div className="flex items-start">
          <span className="text-5xl font-semibold tabular-nums leading-none tracking-tight text-foreground">
            {Math.round(props.temp)}
          </span>
          <span className="ml-0.5 pt-0.5 text-xl font-medium leading-none text-muted-foreground">
            °{props.unit}
          </span>
        </div>
        <div className="flex flex-col items-end gap-2">
          {(props.high !== undefined || props.low !== undefined) && (
            <span className="text-sm font-medium tabular-nums text-muted-foreground">
              {props.high !== undefined && <>H {fmt(props.high)}</>}
              {props.high !== undefined && props.low !== undefined && " · "}
              {props.low !== undefined && <>L {fmt(props.low)}</>}
            </span>
          )}
          {props.rain !== undefined && (
            <Badge variant="secondary" className="gap-1.5 px-2.5 py-1 text-xs font-medium tabular-nums">
              <Icon name="droplet" className="size-3.5 text-primary" />
              {Math.round(props.rain * 100)}% rain
            </Badge>
          )}
        </div>
      </CardContent>
      {props.updated && <p className="px-6 text-xs text-muted-foreground">{props.updated}</p>}
    </Card>
  );
}

export function WeatherSkeleton() {
  return (
    <Card data-card-skeleton="weather" aria-busy className="w-full max-w-md">
      <CardHeader>
        <Skeleton className="h-3.5 w-20" />
        <Skeleton className="h-6 w-32" />
        <CardAction>
          <Skeleton className="h-9 w-28 rounded-xl" />
        </CardAction>
      </CardHeader>
      <CardContent className="flex items-end justify-between border-t border-border/70 pt-4">
        <Skeleton className="h-12 w-24" />
        <div className="flex flex-col items-end gap-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-6 w-20 rounded-full" />
        </div>
      </CardContent>
    </Card>
  );
}
