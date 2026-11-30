import type { Page } from "playwright-core";

declare global {
  interface Window {
    acceptanceVoice: {
      say: ((text: string) => void) | null;
      finishPlayback: (() => void) | null;
    };
  }
}

export async function mockBrowserVoice(page: Page) {
  await page.addInitScript(() => {
    const voice: Window["acceptanceVoice"] = { say: null, finishPlayback: null };
    window.acceptanceVoice = voice;

    class MockRecognition {
      onstart?: () => void;
      onend?: () => void;
      onresult?: (event: { results: Array<{ isFinal: boolean; 0: { transcript: string } }> }) => void;

      start() {
        voice.say = (text) => {
          voice.say = null;
          this.onresult?.({ results: [{ isFinal: true, 0: { transcript: text } }] });
          this.onend?.();
        };
        this.onstart?.();
      }

      abort() {
        voice.say = null;
        this.onend?.();
      }
    }

    Object.defineProperty(window, "SpeechRecognition", { configurable: true, value: MockRecognition });
    Object.defineProperty(window, "SpeechSynthesisUtterance", {
      configurable: true,
      value: class {
        text: string;
        constructor(text: string) {
          this.text = text;
        }
      },
    });
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: {
        speak(utterance: SpeechSynthesisUtterance) {
          voice.finishPlayback = () => {
            voice.finishPlayback = null;
            utterance.onend?.(new Event("end") as SpeechSynthesisEvent);
          };
        },
        cancel() {
          voice.finishPlayback = null;
        },
      },
    });
  });
}

export async function askByVoice(page: Page, text: string) {
  await page.getByRole("button", { name: "開始語音", exact: true }).click();
  await page.waitForFunction(() => Boolean(window.acceptanceVoice.say));
  await page.evaluate((prompt) => window.acceptanceVoice.say!(prompt), text);
}

export async function stopAfterVoiceReply(page: Page) {
  await page.waitForFunction(() => Boolean(window.acceptanceVoice.finishPlayback));
  await page.getByRole("button", { name: "停止語音", exact: true }).click();
}
