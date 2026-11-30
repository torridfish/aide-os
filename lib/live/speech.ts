import { priceResult } from "./price.ts";

export function spokenPrice(output: unknown): string | null {
  const result = priceResult.safeParse(output);
  if (!result.success) return null;
  const quote = result.data;
  if (!quote.ok) return `無法取得 ${quote.symbol} 的成交價，請稍後再試。`;
  return `${quote.demo ? "模擬資料：" : ""}${quote.name}，代號 ${quote.symbol}，成交價 ${quote.price} 新台幣，每股，${quote.asOf ? `成交時間 ${new Intl.DateTimeFormat("zh-TW", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Taipei" }).format(new Date(quote.asOf))}` : "來源未提供成交時間"}。`;
}
