import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { CandlesProps } from "@/lib/cards/schemas";

const priceFormat = new Intl.NumberFormat("zh-TW", { maximumFractionDigits: 6 });
const axisFormat = new Intl.NumberFormat("zh-TW", { notation: "compact", maximumSignificantDigits: 5 });
const shortDate = (date: string) => date.slice(5).replace("-", "/");

export function CandlesCard({ props }: { props: CandlesProps }) {
  const { title, source, candles } = props;
  const low = Math.min(...candles.map((candle) => candle.low));
  const high = Math.max(...candles.map((candle) => candle.high));
  const y = (price: number) => high === low ? 67 : 118 - 102 * ((price - low) / (high - low));
  const interval = 270 / candles.length;
  const width = Math.min(16, interval * 0.6);
  const first = candles[0];
  const last = candles[candles.length - 1];

  return (
    <Card data-card="candles" className="w-full max-w-md" aria-label="K 線圖">
      <CardHeader>
        <p className="eyebrow">K 線圖</p>
        <CardTitle className="text-xl">{title}</CardTitle>
        <CardAction><Badge variant="secondary">{source === "user" ? "使用者提供" : "示意資料"}</Badge></CardAction>
      </CardHeader>
      <CardContent className="space-y-2 border-t pt-3">
        <svg viewBox="0 0 344 145" className="block w-full text-muted-foreground" role="img" aria-label={`${first.date} 至 ${last.date}的開高低收圖`}>
          {[...new Set([high, low + (high - low) / 2, low])].map((tick) => (
            <g key={tick}>
              <line x1={4} x2={277} y1={y(tick)} y2={y(tick)} className="stroke-border" />
              <text x={281} y={y(tick) + 3} fontSize={10} className="fill-current">{axisFormat.format(tick)}</text>
            </g>
          ))}
          {candles.map((candle, i) => {
            const x = 4 + (i + 0.5) * interval;
            const color = candle.close > candle.open ? "text-[var(--price-up)]"
              : candle.close < candle.open ? "text-[var(--price-down)]" : "text-muted-foreground";
            return (
              <g key={candle.date} className={color}>
                <line x1={x} x2={x} y1={y(candle.high)} y2={y(candle.low)} stroke="currentColor" strokeWidth={1.3} />
                <rect x={x - width / 2} y={y(Math.max(candle.open, candle.close))} width={width} height={Math.max(1, Math.abs(y(candle.open) - y(candle.close)))} rx={1} fill="currentColor" />
              </g>
            );
          })}
          <text x={4} y={138} fontSize={11} className="fill-current">{shortDate(first.date)}</text>
          <text x={276} y={138} textAnchor="end" fontSize={11} className="fill-current">{shortDate(last.date)}</text>
        </svg>
        <details className="text-xs text-muted-foreground">
          <summary className="w-fit cursor-pointer rounded py-1.5 font-medium text-primary">查看開高低收</summary>
          <table className="w-full text-right tabular-nums">
            <thead><tr>{["日期", "開盤", "最高", "最低", "收盤"].map((heading) => <th key={heading} scope="col" className="py-1">{heading}</th>)}</tr></thead>
            <tbody>
              {candles.map(({ date, open, high, low, close }) => (
                <tr key={date} className="border-t">
                  <td className="py-1">{shortDate(date)}</td>
                  {[open, high, low, close].map((price, index) => <td key={index}>{priceFormat.format(price)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </CardContent>
    </Card>
  );
}
