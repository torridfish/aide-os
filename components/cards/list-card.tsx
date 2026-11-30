import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { ListProps } from "@/lib/cards/schemas";
import { cn } from "@/lib/utils";

export function ListCard({ props }: { props: ListProps }) {
  const items = props.items.map((it) => (typeof it === "string" ? { text: it } : it));
  const hasChecks = items.some((it) => "done" in it && it.done !== undefined);
  const Tag = props.ordered ? "ol" : "ul";
  return (
    <Card data-card="list" className="w-full max-w-md gap-3 py-5">
      {props.title && (
        <CardHeader className="px-5">
          <CardTitle>{props.title}</CardTitle>
        </CardHeader>
      )}
      <CardContent className="px-5">
        <Tag className={cn("space-y-2 text-sm", props.ordered && !hasChecks && "list-decimal pl-5")}>
          {items.map((it, i) => {
            const done = "done" in it ? it.done : undefined;
            return (
              <li key={i} className={cn(hasChecks && "flex items-start gap-2.5")}>
                {hasChecks && (
                  <span
                    role="img"
                    aria-label={done ? "done" : "not done"}
                    className={cn(
                      "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border text-[10px]",
                      done && "bg-primary text-primary-foreground border-primary",
                    )}
                  >
                    {done ? "✓" : ""}
                  </span>
                )}
                <div>
                  <span className={cn(done && "text-muted-foreground line-through")}>{it.text}</span>
                  {"note" in it && it.note && <p className="text-muted-foreground text-xs">{it.note}</p>}
                </div>
              </li>
            );
          })}
        </Tag>
      </CardContent>
    </Card>
  );
}

export function ListSkeleton() {
  return (
    <Card data-card-skeleton="list" aria-busy className="w-full max-w-md gap-3 py-5">
      <CardHeader className="px-5">
        <Skeleton className="h-5 w-32" />
      </CardHeader>
      <CardContent className="space-y-2.5 px-5">
        <Skeleton className="h-4 w-4/5" />
        <Skeleton className="h-4 w-3/5" />
        <Skeleton className="h-4 w-2/3" />
      </CardContent>
    </Card>
  );
}
