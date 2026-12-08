"use client";

import { Chat, useChat } from "@ai-sdk/react";
import type { UIMessage } from "ai";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { HistoryPanel } from "@/components/history-panel";
import { Icon } from "@/components/icons";
import { ThemeSettings } from "@/components/theme-settings";
import { Stage } from "@/components/stage";
import {
  conversationTitle,
  loadHistory,
  mergeActiveMessages,
  mergeWithStored,
  pastConversations,
  saveHistory,
  selectConversation,
  startConversation,
  type ConversationHistory,
} from "@/lib/history/store";
import { getStageStatus, selectStage } from "@/lib/stage";
import { cn } from "@/lib/utils";
import { createVoiceLoop, type VoiceState } from "@/lib/voice/loop";
import { sendVoiceMessage } from "@/lib/voice/chat";

function lastUserText(messages: UIMessage[]): string {
  const last = messages.findLast((message) => message.role === "user");
  return last ? last.parts.flatMap((part) => (part.type === "text" ? [part.text] : [])).join(" ").trim() : "";
}

export default function AssistantPage() {
  const [chat] = useState(() => new Chat<UIMessage>({}));
  const { messages, setMessages, sendMessage, status, stop, error, clearError } = useChat({ chat });
  const [voice, setVoice] = useState<VoiceState>({ phase: "idle" });
  const [loop, setLoop] = useState<ReturnType<typeof createVoiceLoop> | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  // `null` until the browser store has been read, so the panel can show a loading state.
  const [history, setHistory] = useState<ConversationHistory | null>(null);
  const [viewingId, setViewingId] = useState<string>();
  const [interruptedReplyId, setInterruptedReplyId] = useState<string>();
  const historyButtonRef = useRef<HTMLButtonElement>(null);
  // UIMessage carries no timestamp, so stamp each message once on first sight.
  const stamps = useRef(new Map<string, number>());
  const lastPrompt = useRef("");
  const busy = status === "submitted" || status === "streaming";
  const voiceActive = voice.phase !== "idle";
  const stage = useMemo(() => selectStage(messages, busy, interruptedReplyId), [messages, busy, interruptedReplyId]);
  const replyId = messages.findLast((message) => message.role === "assistant")?.id;
  const stageStatus = getStageStatus(voice, status, error, loop?.unavailable);
  const voiceUnavailable = Boolean(loop?.unavailable);
  const microphoneState = voiceUnavailable ? "unavailable"
    : voice.phase === "starting" || voice.phase === "restarting" ? "waiting"
    : stageStatus.tone;
  const microphoneAtCorner = voiceActive || busy || Boolean(stage.card || stage.liveCard || stage.markdown);
  const showNotice = stageStatus.tone === "error";
  const past = history ? pastConversations(history) : [];
  const viewing = history && viewingId
    ? history.conversations.find((conversation) => conversation.id === viewingId)
    : undefined;
  const activeConversation = history?.conversations.find((conversation) => conversation.id === history.activeId);

  // Latest values for callbacks that run outside the render that created them.
  const historyRef = useRef<ConversationHistory | null>(null);
  const messagesRef = useRef(messages);
  const busyRef = useRef(busy);
  messagesRef.current = messages;
  busyRef.current = busy;

  const applyHistory = useCallback((next: ConversationHistory) => {
    // Another tab may have saved conversations since this one loaded.
    const merged = mergeWithStored(next, loadHistory(window.localStorage, Date.now()));
    historyRef.current = merged;
    setHistory(merged);
    saveHistory(window.localStorage, merged);
  }, []);

  /** Copy the live chat into the active conversation and write it to the device. */
  const persist = useCallback(() => {
    const current = historyRef.current;
    if (!current) return;
    const now = Date.now();
    applyHistory(mergeActiveMessages(
      current,
      messagesRef.current.map((message) => ({ message, at: stamps.current.get(message.id) ?? now })),
      now,
    ));
  }, [applyHistory]);

  /** Make a saved conversation current, so the microphone continues it. */
  const switchTo = useCallback((id: string) => {
    if (busyRef.current) return;
    // Flush the live chat first; the conversation being left must keep its messages.
    persist();
    const current = historyRef.current;
    const target = current?.conversations.find((conversation) => conversation.id === id);
    if (!current || !target) return;
    loop?.stop();
    clearError();
    setInterruptedReplyId(undefined);
    stamps.current = new Map(target.messages.map((entry) => [entry.message.id, entry.at]));
    const restored = target.messages.map((entry) => entry.message);
    lastPrompt.current = lastUserText(restored);
    messagesRef.current = restored;
    setMessages(restored);
    applyHistory(selectConversation(current, id, Date.now()));
    setViewingId(undefined);
    setHistoryOpen(false);
    historyButtonRef.current?.focus();
  }, [applyHistory, clearError, loop, persist, setMessages]);

  const startNewConversation = useCallback(() => {
    if (busyRef.current) return;
    persist();
    const current = historyRef.current;
    if (!current) return;
    loop?.stop();
    clearError();
    setInterruptedReplyId(undefined);
    stamps.current = new Map();
    lastPrompt.current = "";
    messagesRef.current = [];
    setMessages([]);
    applyHistory(startConversation(current, Date.now()));
    setViewingId(undefined);
    setHistoryOpen(false);
    historyButtonRef.current?.focus();
  }, [applyHistory, clearError, loop, persist, setMessages]);

  const closeHistory = useCallback(() => {
    setViewingId(undefined);
    setHistoryOpen(false);
    historyButtonRef.current?.focus();
  }, []);

  // Read the saved conversations once the browser is available.
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    const stored = loadHistory(window.localStorage, Date.now());
    const active = stored.conversations.find((conversation) => conversation.id === stored.activeId);
    if (active?.messages.length) {
      stamps.current = new Map(active.messages.map((entry) => [entry.message.id, entry.at]));
      const restoredMessages = active.messages.map((entry) => entry.message);
      messagesRef.current = restoredMessages;
      lastPrompt.current = lastUserText(restoredMessages);
      setMessages(restoredMessages);
    }
    historyRef.current = stored;
    setHistory(stored);
  }, [setMessages]);

  // Stamp each message once, off the render path. Restored messages already
  // have their saved time, and switching conversations replaces the map, so a
  // stale entry can never outlive the page.
  useEffect(() => {
    const now = Date.now();
    for (const message of messages) {
      if (!stamps.current.has(message.id)) stamps.current.set(message.id, now);
    }
  }, [messages]);

  // Saved after the reply settles, and coalesced while it streams.
  useEffect(() => {
    if (!historyRef.current) return;
    const timer = setTimeout(persist, 250);
    return () => clearTimeout(timer);
  }, [messages, persist]);

  useEffect(() => {
    const session = createVoiceLoop(window, (text) => {
      lastPrompt.current = text;
      return sendVoiceMessage(chat, text);
    }, setVoice);
    setLoop(session);
    const leavePage = () => {
      session.stop();
      persist();
    };
    window.addEventListener("pagehide", leavePage);
    return () => {
      window.removeEventListener("pagehide", leavePage);
      session.stop();
    };
  }, [chat, persist]);

  // An automatic turn reopens the microphone; do not keep a forced panel on top.
  const wasListening = useRef(false);
  useEffect(() => {
    // Only a fresh listening phase closes the panel; opening the panel while
    // already listening is the normal case during a voice conversation.
    const listening = voice.phase === "listening";
    if (listening === wasListening.current) return;
    wasListening.current = listening;
    if (!listening || !historyOpen) return;
    // The loop opens the microphone, so the panel must go. Keep the keyboard
    // where it was instead of dropping focus onto the document.
    const panel = document.getElementById("conversation-history");
    const focusInside = panel ? panel.contains(document.activeElement) : false;
    setViewingId(undefined);
    setHistoryOpen(false);
    if (focusInside) historyButtonRef.current?.focus();
  }, [voice.phase, historyOpen]);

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
      <header className="stage-header pointer-events-none relative z-20 flex shrink-0 items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs" aria-hidden>
            <Icon name="brand" className="size-4.5 stroke-[2.2]" />
          </div>
          <p className="text-[15px] font-semibold tracking-tight text-foreground">Aide OS</p>
        </div>

        <div className="pointer-events-auto relative shrink-0">
          <ThemeSettings />
          <button
            ref={historyButtonRef}
            type="button"
            aria-label="對話紀錄"
            aria-haspopup="dialog"
            aria-expanded={historyOpen}
            aria-controls={historyOpen ? "conversation-history" : undefined}
            onClick={() => (historyOpen ? closeHistory() : setHistoryOpen(true))}
            className={cn(
              "relative z-30 grid size-11 place-items-center rounded-xl border border-transparent text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              historyOpen ? "border-border bg-card text-primary shadow-xs" : "hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon name="history" className="size-5" />
          </button>
          {historyOpen && (
            <HistoryPanel
              past={past}
              loading={!history}
              viewing={viewing}
              busy={busy}
              currentEmpty={messages.length === 0}
              currentTitle={activeConversation ? conversationTitle(activeConversation) : "新的對話"}
              onView={setViewingId}
              onBack={() => setViewingId(undefined)}
              onResume={(id) => switchTo(id)}
              onStartNew={startNewConversation}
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
      {!historyOpen && (
      <button
        type="button"
        data-voice-state={microphoneState}
        data-placement={microphoneAtCorner ? "corner" : "center"}
        aria-label={voiceActive ? `${stageStatus.label}，停止語音` : voiceUnavailable ? "麥克風不可用" : busy ? "中斷回覆並開始語音" : "開始語音"}
        aria-pressed={voiceActive}
        disabled={!loop || voiceUnavailable}
        onClick={async () => {
          // The panel scrim sits below this button, so one tap closes the panel
          // and starts listening. It never switches conversations: only the
          // explicit "繼續這段對話" action does that.
          if (voiceActive) {
            stopConversation();
            setViewingId(undefined);
            setHistoryOpen(false);
            return;
          }
          if (busy) await cancelReply();
          setViewingId(undefined);
          setHistoryOpen(false);
          clearError();
          loop?.start();
        }}
        className={cn(
          "stage-microphone z-20 grid place-items-center rounded-full border border-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed",
          voiceUnavailable
            ? "border-border bg-card text-muted-foreground"
            : "theme-microphone bg-primary text-primary-foreground hover:bg-primary/90",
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
      )}
    </main>
  );
}
