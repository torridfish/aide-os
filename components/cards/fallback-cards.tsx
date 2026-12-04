/**
 * Deliberate fallback paths required by the spec's Security rules. All model
 * text is rendered as React text children (auto-escaped) inside <pre>; no
 * HTML injection is possible.
 */
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

function Raw({ children }: { children: string }) {
  return (
    <pre className="bg-muted max-h-72 overflow-auto rounded-md p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap break-words">
      {children}
    </pre>
  );
}

function Shell({
  name,
  badge,
  variant,
  kind,
  children,
}: {
  name: string;
  badge: string;
  variant: "secondary" | "destructive" | "outline";
  kind: string;
  children: React.ReactNode;
}) {
  return (
    <Card data-card-fallback={kind} className="w-full max-w-md gap-3 py-4">
      <CardHeader className="flex flex-row items-center justify-between gap-2 px-4">
        <CardTitle className="font-mono text-sm">card:{name || "?"}</CardTitle>
        <Badge variant={variant}>{badge}</Badge>
      </CardHeader>
      <CardContent className="space-y-2 px-4">{children}</CardContent>
    </Card>
  );
}

/** Unknown `card:*` type with valid JSON: show the data, never drop it. */
export function UnknownCard({ name, data }: { name: string; data: unknown }) {
  return (
    <Shell name={name} kind="unknown" badge="unknown card" variant="outline">
      <Raw>{JSON.stringify(data, null, 2)}</Raw>
    </Shell>
  );
}

/** Body is not JSON: raw text + error badge. */
export function InvalidJsonCard({ name, raw, error }: { name: string; raw: string; error: string }) {
  return (
    <Shell name={name} kind="invalid-json" badge="invalid JSON" variant="destructive">
      <p className="text-[var(--error-ink)] text-xs">{error}</p>
      <Raw>{raw}</Raw>
    </Shell>
  );
}

/** Known card whose props fail the zod schema: never pass them through. */
export function InvalidPropsCard({ name, data, issues }: { name: string; data: unknown; issues: string[] }) {
  return (
    <Shell name={name} kind="invalid-props" badge="invalid props" variant="destructive">
      <ul className="text-[var(--error-ink)] list-disc pl-4 text-xs">
        {issues.slice(0, 6).map((issue, i) => (
          <li key={i}>{issue}</li>
        ))}
      </ul>
      <Raw>{JSON.stringify(data, null, 2)}</Raw>
    </Shell>
  );
}

/** Stream ended before the closing fence. */
export function UnterminatedCard({ name, raw }: { name: string; raw: string }) {
  return (
    <Shell name={name} kind="unterminated" badge="incomplete block" variant="destructive">
      <Raw>{raw || "(empty)"}</Raw>
    </Shell>
  );
}

/** Component threw while rendering validated props. */
export function CrashedCard({ name, error }: { name: string; error: string }) {
  return (
    <Shell name={name} kind="crashed" badge="render error" variant="destructive">
      <p className="text-[var(--error-ink)] text-xs">{error}</p>
    </Shell>
  );
}

/** Skeleton for card types without their own (unknown names while streaming). */
export function GenericSkeleton({ name }: { name: string }) {
  return (
    <Card data-card-skeleton={name || "generic"} aria-busy className="w-full max-w-md gap-3 py-4">
      <CardHeader className="px-4">
        <Skeleton className="h-4 w-24" />
      </CardHeader>
      <CardContent className="space-y-2 px-4">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
      </CardContent>
    </Card>
  );
}
