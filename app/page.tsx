"use client";

import { Chat, useChat } from "@ai-sdk/react";
import type { UIMessage } from "ai";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ConversationPanel } from "@/components/conversation-panel";
import { IconSettings } from "@/components/icon-settings";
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
  const historyButtonRef = useRef<HTMLButtonElement>(null);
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
  const microphoneState = voiceUnavailable ? "unavailable"
    : voice.phase === "starting" || voice.phase === "restarting" ? "waiting"
    : stageStatus.tone;
  const microphoneAtCorner = voiceActive || busy || Boolean(stage.card || stage.liveCard || stage.markdown);
  const showNotice = stageStatus.tone === "error" && !(historyOpen && error);
  const closeHistory = useCallback(() => {
    setHistoryOpen(false);
    historyButtonRef.current?.focus();
  }, []);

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

  // An automatic turn reopens the microphone; do not keep a forced panel on top.
  useEffect(() => {
    if (voice.phase === "listening") setHistoryOpen(false);
  }, [voice.phase]);

  useEffect(() => {
    if (!historyOpen) return;
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      closeHistory();
    };
    document.addEventListener("keydown", dismissOnEscape);
    return () => document.removeEventListener("keydown", dismissOnEscape);
  }, [closeHistory, historyOpen]);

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
    <main className="aide-canvas relative flex h-dvh flex-col overflow-hidden text-foreground" data-stage-status={stageStatus.tone}>
      <header className="stage-header relative z-20 flex shrink-0 items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs" aria-hidden>
            <Icon name="brand" className="size-4.5 stroke-[2.2]" />
          </div>
          <p className="text-[15px] font-semibold tracking-tight text-foreground">Aide OS</p>
        </div>

        <div className="relative shrink-0 flex items-center gap-2">
          <IconSettings />
          <button
            ref={historyButtonRef}
            type="button"
            aria-label={historyOpen ? "關閉紀錄" : "開啟紀錄"}
            aria-haspopup="dialog"
            aria-expanded={historyOpen}
            aria-controls={historyOpen ? "conversation-history" : undefined}
            onClick={() => setHistoryOpen((open) => !open)}
            className={cn(
              "relative z-30 grid size-11 place-items-center rounded-xl border border-transparent text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              historyOpen ? "border-border bg-card text-primary shadow-xs" : "hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon name="history" className="size-5" />
          </button>
          {historyOpen && (
            <ConversationPanel
              messages={messages}
              times={messageTimes}
              busy={busy}
              submitted={status === "submitted"}
              error={error}
              bottomRef={bottomRef}
              onClose={closeHistory}
            />
          )}
        </div>
      </header>

      <p role="status" className="sr-only">{stageStatus.tone !== "error" && stageStatus.label}</p>
      <Stage
        key={replyId}
        content={stage}
        busy={busy}
        showMicrophoneHint={!voiceUnavailable && !voiceActive && !busy}
        leaveRoomForMicrophone={!showNotice}
        onRetry={lastPrompt.current ? () => {
          if (busy) return;
          loop?.stop();
          void sendMessage({ text: lastPrompt.current });
        } : undefined}
      />

      {showNotice && (
        <div className="px-4 pb-[var(--microphone-clearance)]">
          <p role="alert" className="mx-auto w-fit rounded-lg border border-[var(--error-border)] bg-[var(--error-bg)] px-3 py-2 text-sm text-[var(--error-ink)]">
            {stageStatus.detail}
          </p>
        </div>
      )}
      <button
        type="button"
        data-voice-state={microphoneState}
        data-placement={microphoneAtCorner ? "corner" : "center"}
        aria-label={voiceActive ? `${stageStatus.label}，停止語音` : voiceUnavailable ? "麥克風不可用" : busy ? "中斷回覆並開始語音" : "開始語音"}
        aria-pressed={voiceActive}
        disabled={!loop || voiceUnavailable}
        onClick={async () => {
          // The panel scrim sits below this button, so one tap closes the panel
          // and starts listening.
          setHistoryOpen(false);
          if (voiceActive) {
            stopConversation();
            return;
          }
          if (busy) await cancelReply();
          clearError();
          loop?.start();
        }}
        className={cn(
          "stage-microphone z-20 grid place-items-center rounded-full border border-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed",
          voiceUnavailable
            ? "border-border bg-card text-muted-foreground"
            : "bg-primary text-primary-foreground shadow-[0_6px_20px_rgba(34,92,75,0.24)] hover:bg-primary/90",
          microphoneState === "listening" && "ring-2 ring-primary ring-offset-2 ring-offset-[var(--surface-canvas)]",
        )}
      >
        {microphoneState === "listening" && (
          <span aria-hidden className="absolute inset-0 rounded-full border-2 border-primary/45 motion-safe:animate-ping motion-safe:[animation-duration:1.6s]" />
        )}
        <Icon
          name={microphoneState === "unavailable" ? "mic-off" : microphoneState === "speaking" ? "voice-wave" : microphoneState === "waiting" ? "voice-waiting" : "microphone"}
          className="size-6"
        />
        {voiceActive && (
          <span aria-hidden className="absolute -right-0.5 -bottom-0.5 grid size-4 place-items-center rounded-full border border-primary bg-card text-primary">
            <Icon name="stop" className="size-3 fill-current" />
          </span>
        )}
      </button>
    </main>
  );
}
