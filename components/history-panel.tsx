"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ConversationTranscript, dayLabel, timeLabel } from "@/components/conversation-transcript";
import { Icon } from "@/components/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { conversationPreview, conversationTitle, type StoredConversation } from "@/lib/history/store";
import { cn } from "@/lib/utils";

/** "今天 14:32" for the same day, "11月30日 週一 · 14:32" otherwise. */
function stampLabel(epoch: number, now: number): string {
  const sameDay = new Date(now).toDateString() === new Date(epoch).toDateString();
  return sameDay ? `今天 ${timeLabel(epoch)}` : `${dayLabel(epoch)} · ${timeLabel(epoch)}`;
}

const FOCUSABLE = 'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

interface HistoryPanelProps {
  past: StoredConversation[];
  loading: boolean;
  viewing?: StoredConversation;
  busy: boolean;
  currentEmpty: boolean;
  currentTitle: string;
  onView: (id: string) => void;
  onBack: () => void;
  onResume: (id: string) => void;
  onStartNew: () => void;
  onClose: () => void;
}

/**
 * The history control opens saved conversations, not the live one: the live
 * conversation stays on the stage behind this panel. A transcript view shows a
 * saved conversation in order and offers to make it current again.
 *
 * This is a popover, not a modal dialog: the scrim dismisses it and the
 * microphone stays reachable with a pointer. Keyboard focus stays inside while
 * it is open, and Escape closes it, so the stage is never an accidental target.
 */
export function HistoryPanel({
  past, loading, viewing, busy, currentEmpty, currentTitle, onView, onBack, onResume, onStartNew, onClose,
}: HistoryPanelProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const viewedId = useRef<string | undefined>(undefined);
  // The list stamp compares against the clock from when the panel opened.
  const [openedAt] = useState(() => Date.now());

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.show();
    // Announce the panel itself, not just the expanded state of the trigger.
    closeRef.current?.focus();
    return () => dialog.close();
  }, []);

  // Moving between the list and a transcript unmounts the control that was
  // focused, so put focus back on the control that replaced it.
  const viewingId = viewing?.id;

  // One scroller serves both views, so a new view starts at its own top.
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
  }, [viewingId]);

  const wasViewing = useRef(false);
  useEffect(() => {
    const viewing = Boolean(viewingId);
    if (viewing === wasViewing.current) return;
    wasViewing.current = viewing;
    if (viewing) {
      viewedId.current = viewingId;
      backRef.current?.focus();
      return;
    }
    const row = viewedId.current
      ? bodyRef.current?.querySelector<HTMLButtonElement>(`[data-history-id="${CSS.escape(viewedId.current)}"]`)
      : null;
    (row ?? closeRef.current)?.focus();
  }, [viewingId]);

  const trapFocus = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.key !== "Tab") return;
    const stops = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
    if (stops.length === 0) return;
    const first = stops[0];
    const last = stops.at(-1)!;
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !stops.includes(active as HTMLElement))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const canStartNew = !currentEmpty;
  const controlClass =
    "relative flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition after:absolute after:-inset-2 after:content-[''] hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

  const resumeButton = viewing ? (
    <button
      type="button"
      aria-label={busy ? "回覆中，請稍候" : "繼續這段對話"}
      title={busy ? "回覆中，請稍候" : "繼續這段對話"}
      disabled={busy}
      onClick={() => onResume(viewing.id)}
      className={cn(
        "absolute right-4 bottom-4 z-20 grid size-12 place-items-center rounded-full bg-primary text-primary-foreground shadow-[0_10px_24px_rgba(20,34,29,0.22)] transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring short-landscape:right-3 short-landscape:bottom-3 short-landscape:size-11",
        busy ? "cursor-not-allowed opacity-60" : "hover:bg-primary/90",
      )}
    >
      {busy
        ? <Icon name="voice-waiting" className="size-4" />
        : <Icon name="resume" className="size-5 stroke-[2]" />}
    </button>
  ) : null;

  return (
    <>
      <div aria-hidden onClick={onClose} className="fixed inset-0 z-10 bg-[var(--overlay-scrim)]" />
      <dialog
        ref={dialogRef}
        id="conversation-history"
        aria-labelledby="history-title"
        data-viewing={viewing ? "true" : "false"}
        onKeyDown={trapFocus}
        className="panel-dialog absolute right-0 top-full bottom-auto left-auto z-20 mt-2 mb-0 flex flex-col overflow-hidden rounded-2xl border border-border bg-[var(--surface-elevated)] p-0 text-foreground shadow-[0_24px_60px_var(--panel-shadow)]"
        onCancel={(event) => {
          event.preventDefault();
          onClose();
        }}
      >
        <header className="sticky top-0 z-10 flex min-h-12 shrink-0 items-center gap-4 border-b border-border bg-[var(--surface-elevated)] px-4 py-1.5 short-landscape:min-h-11 short-landscape:px-3">
          {viewing && (
            <button ref={backRef} type="button" aria-label="返回對話清單" onClick={onBack} className={cn(controlClass, "-ml-1")}>
              <Icon name="back" className="size-4" />
            </button>
          )}
          <h2
            id="history-title"
            className="min-w-0 flex-1 truncate text-[15px] font-semibold text-foreground"
          >
            {viewing ? conversationTitle(viewing) : "對話紀錄"}
          </h2>
          {!viewing && canStartNew && (
            <button
              type="button"
              onClick={onStartNew}
              disabled={busy}
              aria-label={busy ? "回覆完成後再開始新對話" : "開始新的對話"}
              className={cn(
                "relative flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-2 py-1.5 text-[13px] font-semibold text-primary transition after:absolute after:-inset-1 after:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                busy ? "cursor-not-allowed opacity-50" : "hover:bg-muted",
              )}
            >
              <Icon name="plus" className="size-4" />
              新的對話
            </button>
          )}
          <button ref={closeRef} type="button" aria-label="關閉對話紀錄" onClick={onClose} className={cn(controlClass, "-mr-1")}>
            <Icon name="close" className="size-4" />
          </button>
        </header>
        <p role="status" className="sr-only">{viewing ? `已開啟對話：${conversationTitle(viewing)}` : "對話紀錄清單"}</p>

        <div
          ref={bodyRef}
          {...(viewing ? { tabIndex: 0, role: "region", "aria-label": "對話內容" } : {})}
          className={cn(
            "panel-scroll relative flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-6",
            "short-landscape:px-3 short-landscape:pt-3",
            viewing ? "pb-20 short-landscape:pb-16" : "pb-4",
            "[mask-image:linear-gradient(to_bottom,transparent_0,black_24px,black_calc(100%-40px),transparent_100%)]",
            "short-landscape:[mask-image:linear-gradient(to_bottom,transparent_0,black_12px,black_calc(100%-20px),transparent_100%)]",
            "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
            "[&_[data-slot=card]]:max-w-none [&_[data-slot=card]]:gap-3 [&_[data-slot=card]]:py-3.5",
            "[&_[data-slot=card]]:shadow-none [&_[data-slot=card-content]]:px-4 [&_[data-slot=card-header]]:px-4",
          )}
        >
          {viewing ? (
            <ConversationTranscript messages={viewing.messages} now={openedAt} />
          ) : loading ? (
            <div role="status" aria-label="正在載入對話紀錄" className="flex flex-col gap-2.5">
              {[0, 1, 2].map((row) => (
                <div key={row} className="rounded-xl border border-border/60 px-3.5 py-3">
                  <Skeleton className="h-4 w-2/5 rounded-full" />
                  <Skeleton className="mt-2 h-3 w-4/5 rounded-full" />
                </div>
              ))}
            </div>
          ) : past.length === 0 ? (
            <div className="my-auto flex flex-col items-center px-4 py-6 text-center">
              <p className="text-sm font-semibold text-foreground">還沒有過去的對話</p>
              <p className="mt-1.5 max-w-[19rem] text-pretty text-sm leading-relaxed text-muted-foreground">
                開始新的對話後，目前的對話會保留在這裡。
              </p>
              {!currentEmpty && (
                <p className="mt-4 max-w-[19rem] truncate text-xs text-muted-foreground">目前對話：{currentTitle}</p>
              )}
            </div>
          ) : (
            <ul aria-label="過去的對話" className="flex flex-col gap-2">
              {past.map((conversation) => (
                <li key={conversation.id}>
                  <button
                    type="button"
                    data-history-id={conversation.id}
                    onClick={() => onView(conversation.id)}
                    className="flex w-full flex-col gap-1 rounded-xl border border-border/70 bg-card px-3.5 py-3 text-left transition hover:border-border hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate text-sm font-semibold text-foreground">
                        {conversationTitle(conversation)}
                      </span>
                      <time
                        dateTime={new Date(conversation.updatedAt).toISOString()}
                        className="shrink-0 text-xs tabular-nums text-muted-foreground"
                      >
                        {stampLabel(conversation.updatedAt, openedAt)}
                      </time>
                    </span>
                    <span className="min-w-0 truncate text-xs text-muted-foreground">
                      {conversationPreview(conversation)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        {resumeButton}
      </dialog>
    </>
  );
}
