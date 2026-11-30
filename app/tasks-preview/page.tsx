"use client";

import { Chat, useChat } from "@ai-sdk/react";
import type { UIMessage } from "ai";
import { useEffect, useRef, useState } from "react";
import { TasksCard } from "@/components/cards/tasks-card";
import { MessageContent } from "@/components/message-content";
import { cn } from "@/lib/utils";
import { sendVoiceMessage } from "@/lib/voice/chat";
import { createVoiceLoop, type VoiceState } from "@/lib/voice/loop";

const voiceLabels = {
  idle: "點麥克風開口提問。",
  starting: "正在開啟麥克風…",
  listening: "我在聽…",
  thinking: "正在準備回覆…",
  speaking: "正在朗讀回覆…",
  restarting: "準備繼續聆聽…",
};

export default function TasksPreviewPage() {
  const [chat] = useState(() => new Chat<UIMessage>({}));
  const { messages, status, stop, error, clearError } = useChat({ chat });
  const [voice, setVoice] = useState<VoiceState>({ phase: "idle" });
  const [loop, setLoop] = useState<ReturnType<typeof createVoiceLoop> | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const busy = status === "submitted" || status === "streaming";
  const voiceActive = voice.phase !== "idle";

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
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  const stopConversation = () => {
    loop?.stop();
    if (busy) void stop();
  };

  return (
    <main className="mx-auto flex h-dvh max-w-2xl flex-col">
      <header className="flex items-center justify-between gap-3 border-b px-4 py-3">
        <div>
          <h1 className="font-semibold tracking-tight">Aide OS · 待辦</h1>
          <p role="status" className="text-muted-foreground text-sm">
            {loop?.unavailable ?? voice.notice ?? voiceLabels[voice.phase]}
          </p>
        </div>
        <button
          type="button"
          className="min-h-11 shrink-0 rounded-md border px-3 text-sm disabled:opacity-50"
          disabled={!loop || !!loop.unavailable || (!voiceActive && busy)}
          onClick={voiceActive ? stopConversation : () => {
            clearError();
            loop?.start();
          }}
        >
          {voiceActive ? "停止語音" : "開始語音"}
        </button>
      </header>

      <section className="flex-1 space-y-6 overflow-y-auto px-4 py-6" aria-live="polite">
        {messages.length === 0 && (
          <p className="text-muted-foreground text-sm">可以問目前有哪些待辦事項。</p>
        )}
        {messages.map((m, mi) => {
          const isLast = mi === messages.length - 1;
          const hasTasks = m.role === "assistant" && m.parts.some((part) => part.type === "tool-getTasks");
          return (
            <div key={m.id} className={cn("flex", m.role === "user" && "justify-end")}>
              <div
                className={cn(
                  m.role === "user" ? "bg-primary text-primary-foreground max-w-[85%] rounded-2xl px-4 py-2" : "w-full",
                )}
              >
                {m.parts.map((part, pi) =>
                  part.type === "text" && !hasTasks ? (
                    m.role === "user" ? (
                      <p key={pi} className="whitespace-pre-wrap">{part.text}</p>
                    ) : (
                      <MessageContent
                        key={pi}
                        text={part.text}
                        final={part.state === "done" || !(isLast && busy)}
                      />
                    )
                  ) : part.type === "tool-getTasks" && m.role === "assistant" ? (
                    <TasksCard key={pi} state={part.state} output={part.output} />
                  ) : null,
                )}
              </div>
            </div>
          );
        })}
        {status === "submitted" && <p className="text-muted-foreground text-sm motion-safe:animate-pulse">…</p>}
        {error && <p role="alert" className="text-destructive text-sm">{error.message}</p>}
        <div ref={bottomRef} />
      </section>
    </main>
  );
}
