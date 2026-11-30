"use client";

import { Chat, useChat } from "@ai-sdk/react";
import type { UIMessage } from "ai";
import { useEffect, useMemo, useRef, useState } from "react";
import { ConversationPanel } from "@/components/conversation-panel";
import { Icon } from "@/components/icons";
import { Stage, statusColors } from "@/components/stage";
import { getStageStatus, selectStage } from "@/lib/stage";
import { cn } from "@/lib/utils";
import { createVoiceLoop, type VoiceState } from "@/lib/voice/loop";
import { sendVoiceMessage } from "@/lib/voice/chat";

type PanelMode = "history" | "keyboard" | null;

export default function AssistantPage() {
  const [chat] = useState(() => new Chat<UIMessage>({}));
  const { messages, sendMessage, status, stop, error } = useChat({ chat });
  const [voice, setVoice] = useState<VoiceState>({ phase: "idle" });
  const [loop, setLoop] = useState<ReturnType<typeof createVoiceLoop> | null>(null);
  const [input, setInput] = useState("");
  const [panel, setPanel] = useState<PanelMode>(null);
  const [interruptedReplyId, setInterruptedReplyId] = useState<string>();
  const bottomRef = useRef<HTMLDivElement>(null);
  // UIMessage carries no timestamp, so stamp each message once on first sight.
  const stamps = useRef(new Map<string, number>());
  const lastPrompt = useRef("");
  const busy = status === "submitted" || status === "streaming";
  const voiceActive = voice.phase !== "idle";
  const stage = useMemo(() => selectStage(messages, busy, interruptedReplyId), [messages, busy, interruptedReplyId]);
  const hasStageContent = Boolean(stage.card || stage.liveCard || stage.summary);
  const pendingCard = Boolean(
    (stage.card && stage.card.status === "streaming") ||
      (stage.liveCard && stage.liveCard.state !== "output-available" && stage.liveCard.state !== "output-error") ||
      (busy && !hasStageContent),
  );
  const stageStatus = getStageStatus(voice, busy, error, loop?.unavailable, pendingCard);
  const messageTimes = messages.map((message) => {
    if (!stamps.current.has(message.id)) stamps.current.set(message.id, Date.now());
    return stamps.current.get(message.id)!;
  });
  const voiceUnavailable = Boolean(loop?.unavailable);
  const showStatusDetail = stageStatus.tone === "error" && !(panel && error);

  useEffect(() => {
    const session = createVoiceLoop(window, (text) => {
      lastPrompt.current = text;
      return sendVoiceMessage(chat, text);
    }, setVoice);
    setLoop(session);
    const leavePage = () => session.stop();
    window.addEventListener("pagehide", leavePage);
    return () => {
      window.removeEventListener("pagehide", leavePage);
      session.stop();
    };
  }, [chat]);

  useEffect(() => {
    if (panel) bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages, panel]);

  const cancelReply = async () => {
    if (chat.status !== "submitted" && chat.status !== "streaming") return;
    await stop();
    const lastMessage = chat.messages.at(-1);
    if (lastMessage?.role === "assistant") setInterruptedReplyId(lastMessage.id);
  };

  const stopConversation = () => {
    loop?.stop();
    void cancelReply();
  };

  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    loop?.stop();
    lastPrompt.current = text;
    void sendMessage({ text });
    setInput("");
    setPanel(null);
  };

  return (
    <main className="aide-canvas flex h-dvh flex-col overflow-hidden text-foreground">
      <header className="kiosk-header relative z-20 flex min-h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-10">
        <div className="flex items-center gap-2.5">
          <div
            className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs"
            aria-hidden
          >
            <Icon name="brand" className="size-4.5 stroke-[2.2]" />
          </div>
          <p className="text-[15px] font-semibold tracking-tight text-foreground">Aide OS</p>
        </div>

        <div
          role={panel && error ? undefined : "status"}
          data-stage-status={stageStatus.tone}
          className={cn(
            "flex min-h-9 max-w-[66%] items-center gap-2.5 rounded-full border px-3.5 py-1.5 shadow-xs backdrop-blur transition-colors",
            stageStatus.tone === "error"
              ? "border-[var(--error-border)] bg-[var(--error-bg)] text-[var(--error-ink)]"
              : "border-border bg-white/80 text-foreground",
          )}
        >
          <span className="relative flex size-2.5 shrink-0" aria-hidden>
            {stageStatus.tone !== "idle" && stageStatus.tone !== "error" && (
              <span className={cn("absolute inline-flex size-full animate-ping rounded-full opacity-40", statusColors[stageStatus.tone])} />
            )}
            <span className={cn("relative inline-flex size-2.5 rounded-full", statusColors[stageStatus.tone])} />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold leading-tight">{stageStatus.label}</p>
            {showStatusDetail && (
              <p className="line-clamp-2 text-xs leading-snug text-[var(--error-ink)]/85 sm:truncate">
                {stageStatus.detail}
              </p>
            )}
          </div>
        </div>
      </header>

      <Stage
        content={stage}
        busy={busy}
        tone={stageStatus.tone}
        dimmed={Boolean(panel)}
        onPrompt={(text) => {
          if (busy) return;
          loop?.stop();
          lastPrompt.current = text;
          void sendMessage({ text });
        }}
        onRetry={lastPrompt.current ? () => {
          if (busy) return;
          loop?.stop();
          void sendMessage({ text: lastPrompt.current });
        } : undefined}
      />

      <nav
        aria-label="助理控制"
        className="kiosk-dock-wrap relative z-30 flex justify-center px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <div className="grid w-full max-w-md grid-cols-3 gap-1.5 rounded-[1.5rem] border border-border bg-white/85 p-1.5 shadow-[0_14px_40px_rgba(28,43,37,0.09)] backdrop-blur-xl">
          <button
            type="button"
            aria-label={voiceActive ? "停止語音" : voiceUnavailable ? "麥克風不可用" : busy ? "中斷回覆並開始語音" : "開始語音"}
            aria-pressed={voiceActive}
            disabled={!loop || voiceUnavailable}
            onClick={voiceActive ? stopConversation : async () => {
              setPanel(null);
              if (busy) await cancelReply();
              loop?.start();
            }}
            className={cn(
              "kiosk-dock-btn flex min-h-14 flex-col items-center justify-center gap-1 rounded-[1.15rem] px-2 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed sm:text-[13px]",
              voiceActive
                ? "bg-primary text-primary-foreground shadow-xs"
                : voiceUnavailable
                  ? "text-muted-foreground"
                  : busy || !panel
                    ? "bg-primary/10 text-primary ring-1 ring-primary/35 ring-inset hover:bg-primary/15"
                    : "text-foreground/80 hover:bg-muted",
            )}
          >
            <Icon
              name={voiceActive ? "stop" : voiceUnavailable ? "mic-off" : "microphone"}
              className="size-5 shrink-0"
            />
            <span>{voiceActive ? "停止語音" : voiceUnavailable ? "麥克風不可用" : busy ? "語音插話" : "麥克風"}</span>
          </button>
          <button
            type="button"
            aria-label={panel === "keyboard" ? "關閉鍵盤" : "輸入文字"}
            aria-expanded={panel === "keyboard"}
            onClick={() => setPanel((current) => current === "keyboard" ? null : "keyboard")}
            className={cn(
              "kiosk-dock-btn flex min-h-14 flex-col items-center justify-center gap-1 rounded-[1.15rem] px-2 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-[13px]",
              panel === "keyboard"
                ? "bg-primary text-primary-foreground shadow-xs"
                : voiceUnavailable && !panel
                  ? "bg-primary/10 text-primary ring-1 ring-primary/35 ring-inset hover:bg-primary/15"
                  : "text-foreground/80 hover:bg-muted",
            )}
          >
            <Icon name="keyboard" className="size-5 shrink-0" />
            <span>鍵盤</span>
          </button>
          <button
            type="button"
            aria-label={panel === "history" ? "關閉紀錄" : "開啟紀錄"}
            aria-expanded={panel === "history"}
            onClick={() => setPanel((current) => current === "history" ? null : "history")}
            className={cn(
              "kiosk-dock-btn flex min-h-14 flex-col items-center justify-center gap-1 rounded-[1.15rem] px-2 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-[13px]",
              panel === "history"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-foreground/80 hover:bg-muted",
            )}
          >
            <Icon name="history" className="size-5 shrink-0" />
            <span>紀錄</span>
          </button>
        </div>
      </nav>

      {panel && (
        <ConversationPanel
          messages={messages}
          times={messageTimes}
          busy={busy}
          submitted={status === "submitted"}
          error={error}
          input={input}
          mode={panel}
          bottomRef={bottomRef}
          onInput={setInput}
          onSubmit={onSubmit}
          onStop={stopConversation}
          onClose={() => setPanel(null)}
        />
      )}
    </main>
  );
}
