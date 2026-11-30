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
  const bottomRef = useRef<HTMLDivElement>(null);
  const busy = status === "submitted" || status === "streaming";
  const voiceActive = voice.phase !== "idle";
  const stage = useMemo(() => selectStage(messages, busy), [messages, busy]);
  const stageStatus = getStageStatus(voice, busy, error, loop?.unavailable);

  useEffect(() => {
    const session = createVoiceLoop(window, (text) => sendVoiceMessage(chat, text), setVoice);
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

  const stopConversation = () => {
    loop?.stop();
    if (busy) void stop();
  };

  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    loop?.stop();
    void sendMessage({ text });
    setInput("");
    setPanel(null);
  };

  return (
    <main className="flex h-dvh flex-col overflow-hidden bg-[#f4f6f2] text-[#25332e]">
      <header className="relative z-20 flex min-h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-10">
        <div className="flex items-center gap-3">
          <div className="flex size-9 items-center justify-center rounded-xl bg-[#285f4f] text-sm font-semibold text-white" aria-hidden>
            a
          </div>
          <div>
            <p className="text-sm font-semibold tracking-tight">Aide OS</p>
            <p className="mt-0.5 text-[9px] font-medium uppercase tracking-[0.2em] text-[#7b867f]">Voice assistant</p>
          </div>
        </div>

        <div
          role="status"
          aria-live="polite"
          data-stage-status={stageStatus.tone}
          className="flex max-w-[62%] items-center gap-3 rounded-full border border-[#dfe5df] bg-white/65 px-4 py-2 shadow-sm backdrop-blur"
        >
          <span className="relative flex size-2 shrink-0" aria-hidden>
            {stageStatus.tone !== "idle" && stageStatus.tone !== "error" && (
              <span className={cn("absolute inline-flex size-full animate-ping rounded-full opacity-40", statusColors[stageStatus.tone])} />
            )}
            <span className={cn("relative inline-flex size-2 rounded-full", statusColors[stageStatus.tone])} />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold">{stageStatus.label}</p>
            <p className={cn(
              "text-[11px] leading-snug text-[#758079]",
              stageStatus.tone === "error" ? "line-clamp-2 sm:truncate" : "hidden truncate sm:block",
            )}>
              {stageStatus.detail}
            </p>
          </div>
        </div>
      </header>

      <Stage content={stage} busy={busy} />

      <nav aria-label="Assistant controls" className="relative z-20 flex justify-center px-3 pb-3 pt-2">
        <div className="grid w-full max-w-md grid-cols-3 gap-2 rounded-[1.75rem] border border-[#dfe5df] bg-white/75 p-2 shadow-[0_16px_50px_rgba(40,64,52,0.08)] backdrop-blur-xl">
          <button
            type="button"
            aria-label={voiceActive ? "Stop voice" : "Start voice"}
            aria-pressed={voiceActive}
            disabled={!loop || !!loop.unavailable || (!voiceActive && busy)}
            onClick={voiceActive ? stopConversation : () => {
              setPanel(null);
              loop?.start();
            }}
            className={cn(
              "flex min-h-16 flex-col items-center justify-center gap-1.5 rounded-[1.25rem] px-2 text-[11px] font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#317c66] disabled:cursor-not-allowed disabled:opacity-40",
              voiceActive ? "bg-[#285f4f] text-white" : "text-[#4e5e55] hover:bg-[#edf1ec]",
            )}
          >
            <Icon name={voiceActive ? "stop" : "microphone"} className="size-5" />
            {voiceActive ? "Stop voice" : "Microphone"}
          </button>
          <button
            type="button"
            aria-label={panel === "keyboard" ? "Close keyboard" : "Type a message"}
            aria-expanded={panel === "keyboard"}
            onClick={() => setPanel((current) => current === "keyboard" ? null : "keyboard")}
            className={cn(
              "flex min-h-16 flex-col items-center justify-center gap-1.5 rounded-[1.25rem] px-2 text-[11px] font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#317c66]",
              panel === "keyboard" ? "bg-[#e3ece6] text-[#285f4f]" : "text-[#4e5e55] hover:bg-[#edf1ec]",
            )}
          >
            <Icon name="keyboard" className="size-5" />
            Keyboard
          </button>
          <button
            type="button"
            aria-label={panel === "history" ? "Close history" : "Open history"}
            aria-expanded={panel === "history"}
            onClick={() => setPanel((current) => current === "history" ? null : "history")}
            className={cn(
              "flex min-h-16 flex-col items-center justify-center gap-1.5 rounded-[1.25rem] px-2 text-[11px] font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#317c66]",
              panel === "history" ? "bg-[#e3ece6] text-[#285f4f]" : "text-[#4e5e55] hover:bg-[#edf1ec]",
            )}
          >
            <Icon name="history" className="size-5" />
            History
          </button>
        </div>
      </nav>

      {panel && (
        <ConversationPanel
          messages={messages}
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
