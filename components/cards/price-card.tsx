import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { priceResult } from "@/lib/live/price";

export function PriceCard({ state, output }: { state: string; output?: unknown }) {
  const result = priceResult.safeParse(output);
  if (state === "output-error") {
    return (
      <Card data-card="price" className="w-full max-w-md py-4" aria-label="成交價">
        <CardHeader><p role="status">無法取得成交價。</p></CardHeader>
      </Card>
    );
  }
  if (state !== "output-available") {
    return (
      <Card data-card="price" className="w-full max-w-md py-4" aria-label="成交價">
        <CardHeader><p role="status">正在查詢成交價…</p></CardHeader>
      </Card>
    );
  }
  if (!result.success) {
    return (
      <Card data-card="price" className="w-full max-w-md py-4" aria-label="成交價">
        <CardHeader><p role="status">報價格式無法辨識。</p></CardHeader>
      </Card>
    );
  }
  const data = result.data;
  return (
    <Card data-card="price" className="w-full max-w-md py-4" aria-label="成交價">
      <CardHeader>
        <CardDescription>{data.demo ? "模擬資料" : "臺灣證券交易所"} · {data.symbol}</CardDescription>
        {data.ok ? <>
          <CardTitle>{data.name}</CardTitle>
          <p className="text-2xl tabular-nums">{data.price.toLocaleString("zh-TW", { maximumFractionDigits: 6 })} TWD / 股</p>
          <CardDescription>{data.asOf ? <time dateTime={data.asOf}>{data.asOf.replace("T", " ")}</time> : "來源未提供成交時間"}</CardDescription>
        </> : <CardTitle>無法取得成交價</CardTitle>}
      </CardHeader>
    </Card>
  );
}
