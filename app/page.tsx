"use client";

import { Chat, useChat } from "@ai-sdk/react";
import type { UIMessage } from "ai";
import { useEffect, useMemo, useRef, useState } from "react";
import { ConversationPanel } from "@/components/conversation-panel";
import { Icon } from "@/components/icons";
import { Stage } from "@/components/stage";
import { getStageStatus, selectStage } from "@/lib/stage";
import { cn } from "@/lib/utils";
import { createVoiceLoop, type VoiceState } from "@/lib/voice/loop";
import { sendVoiceMessage } from "@/lib/voice/chat";

export default function AssistantPage() {
  const [chat] = useState(() => new Chat<UIMessage>({}));
  const { messages, sendMessage, status, stop, error, clearError } = useChat({ chat });
  const [voice, setVoice] = useState<VoiceState>({ phase: "idle" });
  const [loop, setLoop] = useState<ReturnType<typeof createVoiceLoop> | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [interruptedReplyId, setInterruptedReplyId] = useState<string>();
  const bottomRef = useRef<HTMLDivElement>(null);
  // UIMessage carries no timestamp, so stamp each message once on first sight.
  const stamps = useRef(new Map<string, number>());
  const lastPrompt = useRef("");
  const busy = status === "submitted" || status === "streaming";
  const voiceActive = voice.phase !== "idle";
  const stage = useMemo(() => selectStage(messages, busy, interruptedReplyId), [messages, busy, interruptedReplyId]);
  const replyId = messages.findLast((message) => message.role === "assistant")?.id;
  const stageStatus = getStageStatus(voice, status, error, loop?.unavailable);
  const messageTimes = messages.map((message) => {
    if (!stamps.current.has(message.id)) stamps.current.set(message.id, Date.now());
    return stamps.current.get(message.id)!;
  });
  const voiceUnavailable = Boolean(loop?.unavailable);
  const stopLabel = `${stageStatus.label} · 停止`;
  const showNotice = stageStatus.tone === "error" && !(historyOpen && error);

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
    if (historyOpen) bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages, historyOpen]);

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

  return (
    <main className="aide-canvas flex h-dvh flex-col overflow-hidden text-foreground" data-stage-status={stageStatus.tone}>
      <header className="kiosk-header flex min-h-16 shrink-0 items-center gap-2.5 px-4 sm:px-6 lg:px-10">
        <div
          className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs"
          aria-hidden
        >
          <Icon name="brand" className="size-4.5 stroke-[2.2]" />
        </div>
        <p className="text-[15px] font-semibold tracking-tight text-foreground">Aide OS</p>
      </header>

      <p role="status" className="sr-only">{stageStatus.tone !== "error" && stageStatus.label}</p>
      <Stage
        key={replyId}
        content={stage}
        busy={busy}
        tone={stageStatus.tone}
        dimmed={historyOpen}
        showMicrophoneHint={!voiceUnavailable}
        onRetry={lastPrompt.current ? () => {
          if (busy) return;
          loop?.stop();
          void sendMessage({ text: lastPrompt.current });
        } : undefined}
      />

      {showNotice && (
        <p role="alert" className="mx-auto w-fit max-w-[calc(100%-2rem)] rounded-lg border border-[var(--error-border)] bg-[var(--error-bg)] px-3 py-2 text-sm text-[var(--error-ink)]">
          {stageStatus.detail}
        </p>
      )}
      <nav
        aria-label="助理控制"
        className="kiosk-dock-wrap relative z-30 flex shrink-0 justify-center px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <div className="grid w-full max-w-xs grid-cols-2 gap-1.5 rounded-[1.5rem] border border-border bg-white/85 p-1.5 shadow-[0_14px_40px_rgba(28,43,37,0.09)] backdrop-blur-xl">
          <button
            type="button"
            aria-label={voiceActive ? `${stopLabel}語音` : voiceUnavailable ? "麥克風不可用" : busy ? "中斷回覆並開始語音" : "開始語音"}
            aria-pressed={voiceActive}
            disabled={!loop || voiceUnavailable}
            onClick={voiceActive ? stopConversation : async () => {
              setHistoryOpen(false);
              if (busy) await cancelReply();
              clearError();
              loop?.start();
            }}
            className={cn(
              "kiosk-dock-btn flex min-h-14 flex-col items-center justify-center gap-1 rounded-[1.15rem] px-2 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed sm:text-[13px]",
              voiceActive
                ? "bg-primary text-primary-foreground shadow-xs"
                : voiceUnavailable
                  ? "text-muted-foreground"
                  : "bg-primary/10 text-primary ring-1 ring-primary/35 ring-inset hover:bg-primary/15",
            )}
          >
            <Icon name={voiceActive ? "stop" : voiceUnavailable ? "mic-off" : "microphone"} className="size-5 shrink-0" />
            <span className="text-balance">{voiceActive ? stopLabel : voiceUnavailable ? "麥克風不可用" : busy ? "語音插話" : "麥克風"}</span>
          </button>
          <button
            type="button"
            aria-label={historyOpen ? "關閉紀錄" : "開啟紀錄"}
            aria-expanded={historyOpen}
            onClick={() => setHistoryOpen((open) => !open)}
            className={cn(
              "kiosk-dock-btn flex min-h-14 flex-col items-center justify-center gap-1 rounded-[1.15rem] px-2 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-[13px]",
              historyOpen ? "bg-primary text-primary-foreground shadow-xs" : "text-foreground/80 hover:bg-muted",
            )}
          >
            <Icon name="history" className="size-5 shrink-0" />
            <span>紀錄</span>
          </button>
        </div>
      </nav>

      {historyOpen && (
        <ConversationPanel
          messages={messages}
          times={messageTimes}
          busy={busy}
          submitted={status === "submitted"}
          error={error}
          bottomRef={bottomRef}
          onClose={() => setHistoryOpen(false)}
        />
      )}
    </main>
  );
}
