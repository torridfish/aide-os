"use client";

import { useIconStyle } from "@/components/icon-style-provider";
import { ICON_STYLES, resolveIconStyle } from "@/lib/icon-style";

export function IconSettings() {
  const { iconStyle, setIconStyle } = useIconStyle();

  return (
    <div className="absolute right-full top-1/2 mr-2 -translate-y-1/2">
      <select
        id="icon-style"
        aria-label="圖示樣式"
        value={iconStyle}
        onChange={(event) => setIconStyle(resolveIconStyle(event.target.value))}
        className="h-11 max-w-[4.75rem] rounded-lg border border-border bg-card px-2 text-xs text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {ICON_STYLES.map((style) => (
          <option key={style} value={style}>{style === "line" ? "線條" : "粗線"}</option>
        ))}
      </select>
    </div>
  );
}
