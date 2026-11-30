"use client";

import { useIconStyle } from "@/components/icon-style-provider";
import { resolveIconStyle } from "@/lib/icon-style";

export function IconSettings() {
  const { iconStyle, setIconStyle } = useIconStyle();

  return (
    <>
      <label htmlFor="icon-style" className="sr-only">圖示樣式</label>
      <select
        id="icon-style"
        aria-label="圖示樣式"
        value={iconStyle}
        onChange={(event) => setIconStyle(resolveIconStyle(event.target.value))}
        className="h-9 max-w-[4.75rem] rounded-lg border border-border bg-card px-2 text-xs text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <option value="line">線條</option>
        <option value="bold">粗線</option>
      </select>
    </>
  );
}
