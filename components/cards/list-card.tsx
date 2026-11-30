import { Icon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { ListProps } from "@/lib/cards/schemas";
import { cn } from "@/lib/utils";

export function ListCard({ props }: { props: ListProps }) {
  const items = props.items.map((it) => (typeof it === "string" ? { text: it } : it));
  const hasChecks = items.some((it) => "done" in it && it.done !== undefined);
  const doneCount = hasChecks ? items.filter((it) => "done" in it && it.done).length : 0;
  const Tag = props.ordered ? "ol" : "ul";
  return (
    <Card data-card="list" className="w-full max-w-md">
      <CardHeader>
        <p className="eyebrow flex items-center gap-1.5">
          <Icon name="list" className="size-3.5 text-primary" />
          <span>{hasChecks ? "Checklist" : "List"}</span>
        </p>
        {props.title && <CardTitle className="text-xl">{props.title}</CardTitle>}
        {hasChecks && items.length > 0 && (
          <CardAction>
            <Badge variant="secondary" className="px-2.5 py-1 text-xs font-medium tabular-nums">
              {doneCount}/{items.length} ready
            </Badge>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="border-t border-border/70 pt-4">
        <Tag className={cn("space-y-3 text-[15px] leading-snug", props.ordered && !hasChecks && "list-decimal pl-5")}>
          {items.map((it, i) => {
            const done = "done" in it ? it.done : undefined;
            return (
              <li key={i} className={cn(hasChecks && "flex items-start gap-3")}>
                {hasChecks && (
                  <span
                    role="img"
                    aria-label={done ? "done" : "not done"}
                    className={cn(
                      "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border-[1.5px] transition-colors",
                      done
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-[#7d8f85] bg-white",
                    )}
                  >
                    {done && <Icon name="check" className="size-3.5 stroke-[2.5]" />}
                  </span>
                )}
                <div className="min-w-0">
                  <span className={cn(done ? "text-muted-foreground line-through decoration-muted-foreground/50" : "font-medium text-foreground")}>
                    {it.text}
                  </span>
                  {"note" in it && it.note && <p className="mt-0.5 text-xs text-muted-foreground">{it.note}</p>}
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
    <Card data-card-skeleton="list" aria-busy className="w-full max-w-md">
      <CardHeader>
        <Skeleton className="h-3.5 w-20" />
        <Skeleton className="h-6 w-36" />
      </CardHeader>
      <CardContent className="space-y-3 border-t border-border/70 pt-4">
        <Skeleton className="h-5 w-4/5" />
        <Skeleton className="h-5 w-3/5" />
        <Skeleton className="h-5 w-2/3" />
      </CardContent>
    </Card>
  );
}
