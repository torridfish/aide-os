// TypeScript's DOM library types the result list, but omits the recognizer.
export interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onresult: ((event: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  start(): void;
  abort(): void;
}

export interface VoiceWindow {
  isSecureContext: boolean;
  navigator: Pick<Navigator, "language">;
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
  speechSynthesis?: Pick<SpeechSynthesis, "speak" | "cancel">;
  SpeechSynthesisUtterance?: typeof SpeechSynthesisUtterance;
}

export type VoiceState = {
  phase: "idle" | "starting" | "listening" | "thinking" | "speaking" | "restarting";
  notice?: string;
};

export function createVoiceLoop(
  win: VoiceWindow,
  send: (text: string) => Promise<string>,
  changed: (state: VoiceState) => void,
) {
  const Recognizer = win.SpeechRecognition ?? win.webkitSpeechRecognition;
  const Utterance = win.SpeechSynthesisUtterance;
  const synth = win.speechSynthesis;
  const unavailable = !win.isSecureContext ? "Open this page over HTTPS to use the microphone."
    : !Recognizer || !Utterance || !synth ? "This browser does not support voice chat." : undefined;
  const lang = win.navigator.language;
  let active = false;
  let generation = 0;
  let mic: Recognition | null = null;
  let playback: SpeechSynthesisUtterance | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function stop(notice?: string) {
    active = false;
    generation++;
    clearTimeout(timer);
    const previous = mic;
    mic = null;
    previous?.abort();
    if (playback) {
      playback = null;
      synth?.cancel();
    }
    changed({ phase: "idle", notice });
  }

  function restart() {
    changed({ phase: "restarting" });
    // Let the recognizer release the device and speaker output decay.
    timer = setTimeout(listen, 350);
  }

  function speak(text: string) {
    if (!text.trim()) return restart();
    if (!Utterance || !synth) return stop(unavailable);
    changed({ phase: "speaking" });
    let remaining = text.trim();
    const nextChunk = () => {
      // Android speech engines limit utterance length. Prefer a word or sentence boundary.
      const prefix = remaining.slice(0, 240);
      let end = prefix.length;
      if (end < remaining.length) {
        const boundary = /[\s.!?。！？、，,][^\s.!?。！？、，,]*$/.exec(prefix);
        if (boundary) end = boundary.index + 1;
        else if (/[\uD800-\uDBFF]/.test(prefix[end - 1])) end--;
      }
      const utterance = new Utterance(remaining.slice(0, end));
      remaining = remaining.slice(end).trimStart();
      playback = utterance;
      utterance.lang = lang;
      utterance.onend = () => {
        if (playback !== utterance) return;
        playback = null;
        if (remaining) nextChunk();
        else restart();
      };
      utterance.onerror = playbackFailed;
      function playbackFailed() {
        if (playback === utterance) stop("Speech playback failed. You can type a message.");
      }
      try {
        synth.speak(utterance);
      } catch {
        playbackFailed();
      }
    };
    nextChunk();
  }

  async function reply(text: string) {
    const turn = generation;
    changed({ phase: "thinking" });
    try {
      const answer = await send(text);
      if (turn === generation) speak(answer);
    } catch {
      if (turn === generation) stop("Voice chat interrupted. You can type a message.");
    }
  }

  function listen() {
    if (!active || !Recognizer) return;
    try {
      const recognition = new Recognizer();
      mic = recognition;
      recognition.lang = lang;
      recognition.continuous = false;
      recognition.interimResults = false;
      let finalText = "";
      recognition.onstart = () => {
        if (mic === recognition) changed({ phase: "listening" });
      };
      recognition.onresult = ({ results }) => {
        if (mic !== recognition) return;
        // Each event carries the cumulative result list for this recognition.
        finalText = Array.from(results).filter((r) => r.isFinal).map((r) => r[0].transcript.trim()).join(" ").trim();
      };
      recognition.onend = () => {
        if (mic !== recognition) return;
        mic = null;
        if (finalText) void reply(finalText);
        else restart();
      };
      recognition.onerror = ({ error }) => {
        if (mic !== recognition || error === "no-speech") return;
        const denied = error === "not-allowed" || error === "service-not-allowed";
        stop(denied ? "Microphone permission denied. You can type a message." : `Microphone error (${error}). You can type a message.`);
      };
      changed({ phase: "starting" });
      recognition.start();
    } catch {
      stop("Microphone could not start. Check site permissions or type a message.");
    }
  }

  return {
    unavailable,
    start() {
      if (active) return;
      if (unavailable) return stop(unavailable);
      active = true;
      listen();
    },
    stop,
  };
}
