import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ExplainerProps, RecipeProps } from "@/lib/cards/schemas";

export function RecipeCard({ props }: { props: RecipeProps }) {
  const { title, servings, minutes, ingredients, steps } = props;
  return (
    <Card data-card="recipe" className="w-full max-w-md" aria-label="菜譜">
      <CardHeader>
        <p className="eyebrow">菜譜</p>
        <CardTitle className="text-xl">{title}</CardTitle>
        <CardAction><Badge variant="secondary">{servings} 人份 · {minutes} 分鐘</Badge></CardAction>
      </CardHeader>
      <CardContent className="space-y-4 border-t pt-4 text-sm leading-relaxed [overflow-wrap:anywhere]">
        <section aria-label="食材">
          <p className="eyebrow mb-2">食材</p>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5">
            {ingredients.map(({ name, amount }, index) => (
              <div key={index} className="flex min-w-0 flex-wrap justify-between gap-x-2 border-b border-border/70 pb-1">
                <dt>{name}</dt>
                <dd className="text-muted-foreground">{amount}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section aria-label="做法">
          <p className="eyebrow mb-2">做法</p>
          <ol className="list-decimal space-y-1 pl-5 marker:font-semibold marker:text-primary">
            {steps.map((step, index) => <li key={index}>{step}</li>)}
          </ol>
        </section>
      </CardContent>
    </Card>
  );
}

export function ExplainerCard({ props }: { props: ExplainerProps }) {
  return (
    <Card data-card="explainer" className="w-full max-w-md" aria-label="科普解說">
      <CardHeader>
        <p className="eyebrow">科普解說</p>
        <CardTitle className="text-xl">{props.title}</CardTitle>
      </CardHeader>
      <CardContent className="border-t pt-4 text-sm leading-relaxed [overflow-wrap:anywhere]">
        <ol className="space-y-3">
          {props.steps.map(({ title, detail, example }, index) => (
            <li key={index} className="grid grid-cols-[1.5rem_1fr] gap-2.5">
              <span aria-hidden className="grid size-6 place-items-center rounded-full bg-secondary text-xs font-semibold text-primary">{index + 1}</span>
              <div className="min-w-0 space-y-0.5">
                <p className="font-semibold">{title}</p>
                <p className="text-muted-foreground">{detail}</p>
                {example && <code className="inline-block rounded-md bg-muted px-2 py-1 font-mono text-xs">{example}</code>}
              </div>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}
