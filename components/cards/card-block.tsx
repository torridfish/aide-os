"use client";

import { Component, memo, type ComponentType, type ReactNode } from "react";
import { resolveCard } from "@/lib/cards/resolve";
import type { CardName } from "@/lib/cards/schemas";
import type { Segment } from "@/lib/aide-os/split-blocks";
import {
  CrashedCard,
  GenericSkeleton,
  InvalidJsonCard,
  InvalidPropsCard,
  UnknownCard,
  UnterminatedCard,
} from "./fallback-cards";
import { cardRegistry } from "./registry";

type CardSegment = Extract<Segment, { kind: "card" }>;

class CardErrorBoundary extends Component<{ name: string; children: ReactNode }, { error: string | null }> {
  state = { error: null as string | null };
  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
  render() {
    if (this.state.error) return <CrashedCard name={this.props.name} error={this.state.error} />;
    return this.props.children;
  }
}

function CardBlockInner({ segment }: { segment: CardSegment }) {
  const r = resolveCard(segment);
  switch (r.type) {
    case "pending": {
      if (r.known) {
        const Skel = cardRegistry[r.name as CardName].Skeleton;
        return <Skel />;
      }
      return <GenericSkeleton name={r.name} />;
    }
    case "ok": {
      // Props are the zod *output*: unknown keys already stripped.
      const Comp = cardRegistry[r.name].Component as ComponentType<{ props: unknown }>;
      return (
        <CardErrorBoundary name={r.name}>
          <Comp props={r.props} />
        </CardErrorBoundary>
      );
    }
    case "unknown":
      return <UnknownCard name={r.name} data={r.data} />;
    case "invalid-json":
      return <InvalidJsonCard name={r.name} raw={r.raw} error={r.error} />;
    case "invalid-props":
      return <InvalidPropsCard name={r.name} data={r.data} issues={r.issues} />;
    case "unterminated":
      return <UnterminatedCard name={r.name} raw={r.raw} />;
  }
}

/**
 * While streaming, the body changes every token but the skeleton doesn't, so
 * skip re-renders until the status flips.
 */
export const CardBlock = memo(CardBlockInner, (a, b) =>
  a.segment.status === "streaming" && b.segment.status === "streaming"
    ? a.segment.name === b.segment.name
    : a.segment.status === b.segment.status && a.segment.name === b.segment.name && a.segment.body === b.segment.body,
);
