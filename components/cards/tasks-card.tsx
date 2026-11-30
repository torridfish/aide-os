import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { taskResult } from "@/lib/live/tasks";

export function TasksCard({ state, output }: { state: string; output?: unknown }) {
  const result = taskResult.safeParse(output);
  if (state === "output-error") return <p role="status">無法讀取待辦。</p>;
  if (state !== "output-available") return <p role="status">正在讀取待辦…</p>;
  if (!result.success) return <p role="status">待辦格式無法辨識。</p>;
  const data = result.data;
  const pendingCount = data.ok ? data.tasks.filter((item) => !item.done).length : 0;
  return (
    <Card className="my-2 gap-3" aria-label="待辦">
      <CardHeader>
        <CardDescription>
          {data.demo ? "模擬資料" : "Outline"}
          {data.ok && data.updated ? ` · 更新於 ${data.updated}` : ""}
        </CardDescription>
        <CardTitle>{data.ok ? data.source : "無法讀取待辦"}</CardTitle>
        {data.ok && data.location && <CardDescription>{data.location}</CardDescription>}
        {data.ok && data.tasks.length > 0 && (
          <CardDescription>{pendingCount} 項未完成 / 共 {data.tasks.length} 項</CardDescription>
        )}
      </CardHeader>
      {data.ok && (
        <CardContent>
          {data.tasks.length ? (
            <ul className="space-y-2 text-sm">
              {data.tasks.map((item, index) => (
                <li key={`${index}-${item.text}`} className="flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={item.done}
                    readOnly
                    disabled
                    aria-label={item.text}
                    className="accent-primary mt-0.5 size-4 shrink-0"
                  />
                  <span className={item.done ? "text-muted-foreground line-through" : ""}>{item.text}</span>
                </li>
              ))}
            </ul>
          ) : (
            <CardDescription>目前沒有待辦</CardDescription>
          )}
        </CardContent>
      )}
    </Card>
  );
}
