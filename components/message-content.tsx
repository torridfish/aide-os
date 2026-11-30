"use client";

import { useMemo } from "react";
import { splitBlocks } from "@/lib/aide-os/split-blocks";
import { CardBlock } from "./cards/card-block";
import { Markdown } from "./markdown";

export function MessageContent({ text, final }: { text: string; final: boolean }) {
  const segments = useMemo(() => splitBlocks(text, { final }), [text, final]);
  return (
    <div className="flex flex-col gap-3">
      {segments.map((seg, i) =>
        seg.kind === "markdown" ? <Markdown key={i} text={seg.text} /> : <CardBlock key={i} segment={seg} />,
      )}
    </div>
  );
}
