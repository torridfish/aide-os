import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { priceResult } from "@/lib/live/price";

export function PriceCard({ state, output }: { state: string; output?: unknown }) {
  const result = priceResult.safeParse(output);
  if (state === "output-error") return <p role="status">無法取得成交價。</p>;
  if (state !== "output-available") return <p role="status">正在查詢成交價…</p>;
  if (!result.success) return <p role="status">報價格式無法辨識。</p>;
  const data = result.data;
  return (
    <Card className="my-2" aria-label="成交價">
      <CardHeader>
        <CardDescription>{data.demo ? "模擬資料" : "臺灣證券交易所"} · {data.symbol}</CardDescription>
        {data.ok ? <>
          <CardTitle>{data.name}</CardTitle>
          <p className="text-2xl tabular-nums">{data.price.toLocaleString("zh-TW", { maximumFractionDigits: 6 })} TWD / 交易單位</p>
          <CardDescription>{data.asOf ? <time dateTime={data.asOf}>{data.asOf.replace("T", " ")}</time> : "來源未提供成交時間"}</CardDescription>
        </> : <CardTitle>無法取得成交價</CardTitle>}
      </CardHeader>
    </Card>
  );
}
