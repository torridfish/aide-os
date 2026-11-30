import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { WeatherProps } from "@/lib/cards/schemas";

const CONDITION: Record<NonNullable<WeatherProps["condition"]>, { icon: string; label: string }> = {
  sunny: { icon: "☀️", label: "Sunny" },
  "partly-cloudy": { icon: "⛅", label: "Partly cloudy" },
  cloudy: { icon: "☁️", label: "Cloudy" },
  rain: { icon: "🌧️", label: "Rain" },
  storm: { icon: "⛈️", label: "Storm" },
  snow: { icon: "❄️", label: "Snow" },
  fog: { icon: "🌫️", label: "Fog" },
  wind: { icon: "💨", label: "Windy" },
};

const fmt = (n: number) => `${Math.round(n)}°`;

export function WeatherCard({ props }: { props: WeatherProps }) {
  const cond = props.condition ? CONDITION[props.condition] : undefined;
  return (
    <Card data-card="weather" className="w-full max-w-sm gap-4 py-5">
      <CardHeader className="px-5">
        <CardDescription>Weather</CardDescription>
        <CardTitle className="text-lg">{props.city}</CardTitle>
      </CardHeader>
      <CardContent className="flex items-end justify-between gap-4 px-5">
        <div className="flex items-baseline gap-1">
          <span className="text-5xl font-semibold tabular-nums tracking-tight">{fmt(props.temp)}</span>
          <span className="text-muted-foreground text-lg">{props.unit}</span>
        </div>
        <div className="flex flex-col items-end gap-2 text-sm">
          {cond && (
            <span className="flex items-center gap-1.5" aria-label={cond.label}>
              <span aria-hidden>{cond.icon}</span>
              {cond.label}
            </span>
          )}
          {(props.high !== undefined || props.low !== undefined) && (
            <span className="text-muted-foreground tabular-nums">
              {props.high !== undefined && <>H {fmt(props.high)}</>}
              {props.high !== undefined && props.low !== undefined && " · "}
              {props.low !== undefined && <>L {fmt(props.low)}</>}
            </span>
          )}
          {props.rain !== undefined && (
            <Badge variant="secondary" className="tabular-nums">
              🌂 {Math.round(props.rain * 100)}% rain
            </Badge>
          )}
        </div>
      </CardContent>
      {props.updated && <p className="text-muted-foreground px-5 text-xs">{props.updated}</p>}
    </Card>
  );
}

export function WeatherSkeleton() {
  return (
    <Card data-card-skeleton="weather" aria-busy className="w-full max-w-sm gap-4 py-5">
      <CardHeader className="px-5">
        <Skeleton className="h-3 w-16" />
        <Skeleton className="h-5 w-28" />
      </CardHeader>
      <CardContent className="flex items-end justify-between px-5">
        <Skeleton className="h-12 w-24" />
        <div className="flex flex-col items-end gap-2">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-24" />
        </div>
      </CardContent>
    </Card>
  );
}
