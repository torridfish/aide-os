import { useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { priceResult } from "@/lib/live/price";
import { cn } from "@/lib/utils";

const quoteTimeFormat = new Intl.DateTimeFormat("zh-TW", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Asia/Taipei",
});
const relativeFormat = new Intl.RelativeTimeFormat("zh-TW");
const tradeFormat = new Intl.NumberFormat("zh-TW", { maximumFractionDigits: 6 });
const changeFormat = new Intl.NumberFormat("zh-TW", {
  signDisplay: "exceptZero", minimumFractionDigits: 2, maximumFractionDigits: 6,
});
const percentFormat = new Intl.NumberFormat("zh-TW", {
  style: "percent", signDisplay: "exceptZero", minimumFractionDigits: 2, maximumFractionDigits: 2,
});
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function QuoteTime({ asOf }: { asOf: string }) {
  const [now, setNow] = useState<number | null>(null);
  const timestamp = Date.parse(asOf);
  const absolute = quoteTimeFormat.format(timestamp);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), MINUTE);
    return () => clearInterval(timer);
  }, []);

  const age = now === null ? -1 : now - timestamp;
  const relative = age < 0 ? null
    : age >= 365 * DAY ? relativeFormat.format(-Math.floor(age / (365 * DAY)), "year")
    : age >= 30 * DAY ? relativeFormat.format(-Math.floor(age / (30 * DAY)), "month")
    : age >= DAY ? relativeFormat.format(-Math.floor(age / DAY), "day")
    : age >= HOUR ? relativeFormat.format(-Math.floor(age / HOUR), "hour")
    : age >= MINUTE ? relativeFormat.format(-Math.floor(age / MINUTE), "minute")
    : "剛剛";

  return (
    <>
      更新於{" "}
      <time dateTime={asOf} title={absolute} className="font-medium tabular-nums text-foreground/80">
        {relative ?? absolute}
      </time>
      {age >= 7 * DAY && <span> · {absolute}</span>}
    </>
  );
}

function PriceErrorCard({
  symbol, message, hint, onRetry,
}: { symbol?: string; message: string; hint: string; onRetry?: () => void }) {
  return (
    <Card
      data-card="price"
      aria-label="成交價"
      className="w-full max-w-md border-[var(--error-border)] bg-[var(--error-bg)]"
    >
      <CardHeader>
        <p className="eyebrow flex items-center gap-1.5 text-muted-foreground">
          <Icon name="alert" className="size-4 text-[var(--error-ink)]" />
          <span>{symbol ? `股價 · ${symbol}` : "股價"}</span>
        </p>
        <CardTitle className="text-xl text-[var(--error-ink)]">{message}</CardTitle>
      </CardHeader>
      <CardContent className="border-t border-[var(--error-border)]/70 pt-3">
        <div className="flex flex-wrap items-center gap-3">
          <p role="status" className="text-sm leading-relaxed text-foreground/80">
            {hint}
          </p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="shrink-0 rounded-lg border border-[var(--error-border)] bg-white min-h-10 px-3.5 py-2 text-sm font-semibold text-[var(--error-ink)] transition hover:bg-white/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              再試一次
            </button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export function PriceCard({ state, output, onRetry }: { state: string; output?: unknown; onRetry?: () => void }) {
  const result = priceResult.safeParse(output);
  if (state === "output-error") {
    return <PriceErrorCard message="無法取得成交價" hint="查詢服務暫時沒有回應，請稍後再試。" onRetry={onRetry} />;
  }
  if (state !== "output-available") {
    return (
      <Card data-card="price" aria-busy className="w-full max-w-md" aria-label="成交價">
        <CardHeader>
          <p className="eyebrow flex items-center gap-1.5">
            <Icon name="trending" className="size-4 text-primary" />
            <span role="status">正在查詢成交價…</span>
          </p>
          <Skeleton className="h-6 w-28" />
        </CardHeader>
        <CardContent className="space-y-2.5 border-t border-border/70 pt-4">
          <Skeleton className="h-11 w-44" />
          <Skeleton className="h-4 w-32" />
        </CardContent>
      </Card>
    );
  }
  if (!result.success) {
    return <PriceErrorCard message="報價格式無法辨識" hint="回傳資料不完整，請稍後重新查詢。" onRetry={onRetry} />;
  }
  const data = result.data;
  if (!data.ok) {
    return (
      <PriceErrorCard
        symbol={data.symbol}
        message="無法取得成交價"
        hint="找不到最新成交資料，請確認股票代號或稍後再試。"
        onRetry={onRetry}
      />
    );
  }
  const change = data.previousClose === undefined ? null : data.price - data.previousClose;
  const changePercent = data.previousClose === undefined ? null : (data.price - data.previousClose) / data.previousClose;
  return (
    <Card data-card="price" className="w-full max-w-md" aria-label="成交價">
      <CardHeader>
        <p className="eyebrow flex items-center gap-1.5">
          <Icon name="trending" className="size-4 text-primary" />
          <span>股價 · {data.symbol}</span>
        </p>
        <CardTitle className="text-xl">{data.name}</CardTitle>
        <CardAction>
          <Badge variant="secondary" className="px-2.5 py-1 text-xs font-medium">
            {data.demo ? "模擬資料" : "證交所"}
          </Badge>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-2.5 border-t border-border/70 pt-4">
        <p className="flex items-baseline leading-none">
          <span className="text-5xl font-semibold tabular-nums tracking-tight text-foreground">
            {tradeFormat.format(data.price)}
          </span>
          <span className="ml-1.5 text-sm font-medium text-muted-foreground">TWD / 股</span>
        </p>
        {change !== null && changePercent !== null && (
          <p className={cn(
            "text-sm font-semibold tabular-nums",
            change > 0 ? "text-[var(--price-up)]" : change < 0 ? "text-[var(--price-down)]" : "text-muted-foreground",
          )}>
            <span className="sr-only">較前一交易日收盤價：</span>
            {change === 0 ? "持平" : change > 0 ? "上漲" : "下跌"}{" "}
            {changeFormat.format(change)} ({percentFormat.format(changePercent)})
          </p>
        )}
        <CardDescription className="text-[13px]">
          {data.asOf ? <QuoteTime asOf={data.asOf} /> : "來源未提供成交時間"}
        </CardDescription>
      </CardContent>
    </Card>
  );
}
