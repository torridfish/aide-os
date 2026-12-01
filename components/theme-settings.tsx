"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Icon } from "@/components/icons";
import {
  applyTheme,
  DEFAULT_THEME_ID,
  readTheme,
  THEME_PRESETS,
  THEME_STORAGE_KEY,
  type ThemeId,
} from "@/lib/theme";

const PANEL_ID = "stage-theme-settings";

export function ThemeSettings() {
  const [theme, setTheme] = useState<ThemeId>(DEFAULT_THEME_ID);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const selectedRef = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const savedTheme = readTheme();
    applyTheme(savedTheme);
    setTheme(savedTheme);
  }, []);

  useLayoutEffect(() => {
    if (open) selectedRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: Event) => {
      if (event.type === "keydown") {
        const keyboardEvent = event as KeyboardEvent;
        if (keyboardEvent.key !== "Escape") return;
        keyboardEvent.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("keydown", dismiss);
    document.addEventListener("pointerdown", dismiss);
    return () => {
      document.removeEventListener("keydown", dismiss);
      document.removeEventListener("pointerdown", dismiss);
    };
  }, [open]);

  function toggleSettings() {
    if (open) {
      setOpen(false);
      return;
    }
    const historyButton = document.querySelector<HTMLButtonElement>('[aria-controls="conversation-history"]');
    if (historyButton?.getAttribute("aria-expanded") === "true") historyButton.click();
    setOpen(true);
  }

  function chooseTheme(nextTheme: ThemeId) {
    applyTheme(nextTheme);
    setTheme(nextTheme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {
      // The selected theme remains active for this page when storage is disabled.
    }
  }

  function resetTheme() {
    if (theme === DEFAULT_THEME_ID) return;
    applyTheme(DEFAULT_THEME_ID);
    setTheme(DEFAULT_THEME_ID);
    try {
      window.localStorage.removeItem(THEME_STORAGE_KEY);
    } catch {
      // The default theme remains active for this page when storage is disabled.
    }
  }

  return (
    <div ref={rootRef} className="absolute top-0 right-[calc(100%+0.25rem)] z-30">
      <button
        ref={triggerRef}
        type="button"
        aria-label={open ? "關閉色彩主題設定" : "開啟色彩主題設定"}
        aria-expanded={open}
        aria-controls={PANEL_ID}
        onClick={toggleSettings}
        className="grid size-11 place-items-center rounded-xl border border-transparent text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-expanded:border-border aria-expanded:bg-card aria-expanded:text-primary aria-expanded:shadow-xs"
      >
        <span
          aria-hidden="true"
          className="size-5 rounded-full border border-[var(--control-border)]"
          style={{ background: "linear-gradient(135deg, var(--primary) 0 50%, var(--secondary) 50% 100%)" }}
        />
      </button>

      <section
        id={PANEL_ID}
        aria-label="色彩主題設定"
        hidden={!open}
        className="theme-settings-panel rounded-2xl border border-border bg-[var(--surface-elevated)] p-4 text-foreground shadow-[0_20px_48px_var(--panel-shadow)]"
      >
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">色彩主題</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">套用於舞台、控制項與卡片</p>
          </div>
          <button
            type="button"
            aria-label="重設為預設主題"
            title="重設為預設主題"
            aria-disabled={theme === DEFAULT_THEME_ID}
            onClick={resetTheme}
            className="grid size-8 shrink-0 place-items-center rounded-lg border border-[var(--control-border)] text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-disabled:cursor-not-allowed aria-disabled:border-border aria-disabled:text-muted-foreground/55 aria-disabled:hover:bg-transparent aria-disabled:hover:text-muted-foreground/55"
          >
            <Icon name="reset" className="size-5" />
          </button>
        </div>
        <div role="group" aria-label="選擇色彩主題" className="grid grid-cols-2 gap-2">
          {THEME_PRESETS.map((preset) => (
            <button
              key={preset.id}
              ref={theme === preset.id ? selectedRef : undefined}
              type="button"
              aria-label={`${preset.label}主題`}
              aria-pressed={theme === preset.id}
              onClick={() => chooseTheme(preset.id)}
              className="flex min-h-11 min-w-0 items-center gap-1.5 rounded-xl border border-[var(--control-border)] bg-card px-2.5 py-2 text-left text-sm font-medium text-card-foreground hover:border-primary hover:ring-1 hover:ring-inset hover:ring-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-pressed:border-primary aria-pressed:ring-1 aria-pressed:ring-inset aria-pressed:ring-primary aria-pressed:bg-secondary aria-pressed:font-semibold aria-pressed:text-secondary-foreground"
            >
              <span
                aria-hidden="true"
                className="size-5 shrink-0 rounded-full border border-[var(--control-border)]"
                style={{ background: `linear-gradient(135deg, ${preset.preview.primary} 0 50%, ${preset.preview.secondary} 50% 100%)` }}
              />
              <span className="min-w-0 flex-1 whitespace-nowrap">{preset.label}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
