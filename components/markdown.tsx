"use client";

import { memo } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { isAllowedImageSrc } from "@/lib/aide-os/security";
import { cn } from "@/lib/utils";

const components: Components = {
  table: ({ children }) => <div className="overflow-x-auto"><table>{children}</table></div>,
  // Remote images only from an explicit allowlist (empty by default).
  img: ({ src, alt }) =>
    isAllowedImageSrc(src) ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt={alt ?? ""} loading="lazy" referrerPolicy="no-referrer" className="max-w-full rounded-md" />
    ) : (
      <span className="text-muted-foreground rounded border border-dashed px-1.5 py-0.5 text-xs" title="image blocked">
        [image blocked{alt ? `: ${alt}` : ""}]
      </span>
    ),
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow">
      {children}
    </a>
  ),
};

/**
 * Markdown with raw HTML disabled: `skipHtml` drops HTML nodes entirely and
 * no rehype-raw plugin is loaded. react-markdown's default urlTransform
 * neutralises javascript:/data: links.
 */
export const Markdown = memo(function Markdown({ text, className }: { text: string; className?: string }) {
  return (
    <div className={cn("md text-[15px] leading-relaxed", className)}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml components={components}>
        {text}
      </ReactMarkdown>
    </div>
  );
});
