/**
 * History browser acceptance: saved conversations, transcript view, resume,
 * reload persistence, focus return, and a microphone that stays reachable.
 *
 * Uses the mock model and mocked browser speech, so it needs no credentials.
 * Run: npm run e2e:history   (needs Chromium: npx playwright-core install chromium)
 */
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync } from "node:fs";
import net from "node:net";
import { chromium, type Page } from "playwright-core";
import { askByVoice, mockBrowserVoice } from "./browser-voice.ts";

const ROOT = new URL("..", import.meta.url).pathname;
const OUT = `${ROOT}.e2e`;
mkdirSync(OUT, { recursive: true });
const children: ChildProcess[] = [];

function freePort() {
  return new Promise<number>((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, "127.0.0.1", () => {
      const port = (s.address() as net.AddressInfo).port;
      s.close(() => resolve(port));
    });
    s.on("error", reject);
  });
}

function start(command: string, args: string[], env: Record<string, string>) {
  const child = spawn(command, args, { cwd: ROOT, env: { ...process.env, ...env }, detached: true, stdio: ["ignore", "pipe", "pipe"] });
  const logs: string[] = [];
  child.stdout.on("data", (d) => logs.push(String(d)));
  child.stderr.on("data", (d) => logs.push(String(d)));
  (child as ChildProcess & { logs: string[] }).logs = logs;
  children.push(child);
  return child;
}

function cleanup() {
  for (const child of children) {
    try {
      process.kill(-child.pid!, "SIGTERM");
    } catch {}
  }
}
process.on("exit", cleanup);

async function waitFor(url: string) {
  for (let i = 0; i < 240; i++) {
    try {
      if ((await fetch(url)).status < 500) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function step(text: string) {
  console.log(`\n▶ ${text}`);
}

const trigger = (page: Page) => page.getByRole("button", { name: "對話紀錄", exact: true });
const dialog = (page: Page) => page.locator("#conversation-history");

async function openHistory(page: Page) {
  await trigger(page).click();
  await dialog(page).waitFor();
}

async function askAndHear(page: Page, text: string) {
  await askByVoice(page, text);
  await page.waitForFunction(() => Boolean(window.acceptanceVoice.finishPlayback), null, { timeout: 20000 });
  await page.evaluate(() => window.acceptanceVoice.finishPlayback!());
}

/** A second question in the same conversation: the loop is already listening. */
async function sayNext(page: Page, text: string) {
  await page.waitForFunction(() => Boolean(window.acceptanceVoice.say), null, { timeout: 20000 });
  await page.evaluate((prompt) => window.acceptanceVoice.say!(prompt), text);
  await page.waitForFunction(() => Boolean(window.acceptanceVoice.finishPlayback), null, { timeout: 20000 });
  await page.evaluate(() => window.acceptanceVoice.finishPlayback!());
}

async function stopVoice(page: Page) {
  const stop = page.getByRole("button", { name: /停止語音$/ });
  if (await stop.count()) await stop.click();
  await page.waitForTimeout(250);
}

/** Browsing replaces the stage, so the panel hides the microphone instead of dodging it. */
async function assertMicrophoneHidden(page: Page, label: string) {
  assert.equal(
    await page.getByRole("button", { name: /^開始語音|^聆聽中|^麥克風不可用/ }).count(),
    0,
    `${label}: the microphone is hidden while the panel is open`,
  );
  const panel = (await dialog(page).boundingBox())!;
  assert.ok(panel.height > 0 && panel.width > 0, `${label}: the panel has a size`);
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
    false,
    `${label}: no horizontal overflow`,
  );
}

async function main() {
  const mockPort = await freePort();
  const appPort = await freePort();
  start(process.execPath, ["scripts/mock-openai.mjs"], { MOCK_PORT: String(mockPort), MOCK_DELAY_MS: "6" });
  await waitFor(`http://127.0.0.1:${mockPort}/v1/models`);
  start(`${ROOT}node_modules/.bin/next`, ["dev", "--port", String(appPort), "--hostname", "127.0.0.1"], {
    AIDE_OS_BASE_URL: `http://127.0.0.1:${mockPort}/v1`,
    AIDE_OS_MODEL: "mock-model",
    NEXT_TELEMETRY_DISABLED: "1",
  });
  await waitFor(`http://127.0.0.1:${appPort}/`);

  const executablePath = process.env.AIDE_OS_CHROMIUM || chromium.executablePath();
  const browser = await chromium.launch({ executablePath, headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, locale: "zh-TW" });
  await mockBrowserVoice(page);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  const requests: { messages: { role: string; parts: { type: string; text?: string }[] }[] }[] = [];
  page.on("request", (request) => {
    if (request.method() !== "POST" || !request.url().endsWith("/api/chat")) return;
    requests.push(JSON.parse(request.postData() ?? "{}"));
  });

  try {
    await page.goto(`http://127.0.0.1:${appPort}/`);

    step("voice only: the stage has no text entry");
    assert.equal(await page.getByRole("textbox").count(), 0);
    assert.equal(await page.locator("input, textarea, [contenteditable=true]").count(), 0);

    step("the history control opens an empty list by keyboard, and Escape returns focus");
    await trigger(page).focus();
    await page.keyboard.press("Enter");
    await dialog(page).waitFor();
    assert.equal(await dialog(page).getByRole("heading", { name: "對話紀錄" }).count(), 1);
    assert.equal(
      await page.evaluate(() => document.activeElement?.getAttribute("aria-label")),
      "關閉對話紀錄",
      "opening the panel moves focus into it",
    );
    await dialog(page).getByText("還沒有過去的對話").waitFor();
    await dialog(page).getByText("開始新的對話後，目前的對話會保留在這裡。").waitFor();
    assert.equal(
      await dialog(page).getByRole("button", { name: "開始新的對話" }).count(),
      0,
      "no new-conversation action while this conversation is empty",
    );
    await page.screenshot({ path: `${OUT}/history-empty.png` });
    await page.keyboard.press("Escape");
    await dialog(page).waitFor({ state: "detached" });
    assert.equal(
      await page.evaluate(() => document.activeElement?.getAttribute("aria-label")),
      "對話紀錄",
      "Escape returns focus to the history control",
    );

    step("a finished conversation becomes history once a new one starts");
    await askAndHear(page, "東京天氣如何？");
    await page.getByTestId("voice-stage").getByText("這是東京的三天打包清單。").first().waitFor({ timeout: 20000 });
    await stopVoice(page);
    await openHistory(page);
    const startAnother = dialog(page).getByRole("button", { name: "開始新的對話" });
    assert.equal(await startAnother.isEnabled(), true);
    await startAnother.click();
    await dialog(page).waitFor({ state: "detached" });
    await page.getByRole("heading", { name: "需要我做什麼？" }).waitFor();
    await askAndHear(page, "蔥花炒蛋怎麼做？");
    await page.getByTestId("voice-stage").getByText("蔥花炒蛋約十分鐘").first().waitFor({ timeout: 20000 });
    // A second reply with a tall card keeps this conversation scrollable on a phone.
    await sayNext(page, "RSA 是什麼？");
    await page.getByTestId("voice-stage").getByText("RSA 用公鑰加密").first().waitFor({ timeout: 20000 });
    await stopVoice(page);
    await openHistory(page);
    const row = dialog(page).getByRole("button", { name: /東京天氣如何？/ });
    await row.waitFor();
    assert.equal(await dialog(page).locator('ul[aria-label="過去的對話"] > li').count(), 1, "only past conversations are listed");
    await page.screenshot({ path: `${OUT}/history-list.png` });

    step("a saved conversation opens as an ordered transcript with speakers and times");
    await row.click();
    await dialog(page).getByRole("button", { name: "返回對話清單" }).waitFor();
    const items = dialog(page).locator('ol[aria-label="訊息"] > li');
    assert.equal(await items.count(), 2);
    assert.match(await items.nth(0).innerText(), /你 · \d{2}:\d{2}/, "the question names its speaker and time");
    assert.match(await items.nth(1).innerText(), /^Aide OS/, "the reply names its speaker");
    assert.match(await items.nth(1).innerText(), /Aide OS · \d{2}:\d{2}/, "the reply carries its time beside the speaker");
    assert.match(await items.nth(0).innerText(), /東京天氣如何？/, "the question comes first");
    assert.match(await items.nth(1).innerText(), /東京現在多雲時晴/, "the reply comes second");
    for (const index of [0, 1]) {
      assert.match(await items.nth(index).locator("time").innerText(), /^\d{2}:\d{2}$/, "each message shows a time");
      const stamp = await items.nth(index).locator("time").getAttribute("datetime");
      assert.ok(stamp && !Number.isNaN(Date.parse(stamp)), "the time is machine readable");
    }
    // Cards render inside a transcript, not only on the stage.
    await items.nth(1).getByText("攜帶清單").first().waitFor();
    await page.screenshot({ path: `${OUT}/history-transcript.png` });
    assert.equal(
      await page.evaluate(() => document.activeElement?.getAttribute("aria-label")),
      "返回對話清單",
      "focus moves into the transcript view",
    );

    step("browsing does not change the live conversation");
    await dialog(page).getByRole("button", { name: "返回對話清單" }).click();
    await dialog(page).getByRole("heading", { name: "對話紀錄" }).waitFor();
    assert.equal(
      await page.evaluate(() => document.activeElement?.hasAttribute("data-history-id") ?? false),
      true,
      "back returns focus to the row that was opened",
    );
    await dialog(page).getByRole("button", { name: /東京天氣如何？/ }).click();
    await dialog(page).getByRole("list", { name: "訊息" }).waitFor();
    await assertMicrophoneHidden(page, "desktop transcript");
    await page.keyboard.press("Escape");
    await dialog(page).waitFor({ state: "detached" });
    // Closing the panel brings the microphone back and leaves the live conversation alone.
    await page.getByRole("button", { name: "開始語音" }).waitFor();
    await page.getByTestId("voice-stage").getByText("RSA 用公鑰加密").first().waitFor();

    step("resume makes the saved conversation current and continues it");
    await openHistory(page);
    await dialog(page).getByRole("button", { name: /東京天氣如何？/ }).click();
    await dialog(page).getByRole("button", { name: "繼續這段對話" }).click();
    await dialog(page).waitFor({ state: "detached" });
    await page.getByTestId("voice-stage").getByText("這是東京的三天打包清單。").first().waitFor();

    const before = requests.length;
    await askAndHear(page, "那要帶傘嗎？");
    await page.waitForTimeout(500);
    await stopVoice(page);
    assert.ok(requests.length > before, "the follow-up reached the model route");
    const sent = requests.at(-1)!.messages
      .flatMap((message) => message.parts.filter((part) => part.type === "text").map((part) => part.text));
    assert.ok(sent.includes("東京天氣如何？"), "the resumed conversation is sent as context");
    assert.ok(sent.includes("那要帶傘嗎？"), "the new question is sent too");
    assert.ok(!sent.includes("蔥花炒蛋怎麼做？"), "the conversation that was left is not mixed in");

    step("the list and the current conversation survive a reload");
    await page.reload({ waitUntil: "networkidle" });
    await page.getByTestId("voice-stage").getByText("這是東京的三天打包清單。").first().waitFor();
    await openHistory(page);
    const past = dialog(page).getByRole("list", { name: "過去的對話" });
    await past.waitFor();
    await past.getByRole("button", { name: /蔥花炒蛋怎麼做？/ }).waitFor();
    await page.screenshot({ path: `${OUT}/history-after-reload.png` });
    await page.keyboard.press("Escape");
    await dialog(page).waitFor({ state: "detached" });

    step("a reload keeps the saved message times");
    const readStore = () => page.evaluate(() => {
      const raw = localStorage.getItem("aide-os:history:v1");
      return raw ? JSON.parse(raw) as { conversations: { messages: { at: number }[] }[] } : null;
    });
    const storedBefore = (await readStore())?.conversations.flatMap((conversation) => conversation.messages.map((message) => message.at));
    assert.ok(storedBefore && storedBefore.length >= 2, "the store holds saved message times");
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForTimeout(700);
    const storedAfter = (await readStore())?.conversations.flatMap((conversation) => conversation.messages.map((message) => message.at));
    assert.deepEqual(storedAfter, storedBefore, "a reload must not rewrite saved message times");
    const shown = await dialog(page).count();
    if (shown > 0) await page.keyboard.press("Escape");
    await page.locator("#conversation-history").waitFor({ state: "detached" }).catch(() => {});

    step("a phone hides the microphone while the panel is open");
    for (const viewport of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(viewport);
      await openHistory(page);
      await assertMicrophoneHidden(page, `${viewport.width}x${viewport.height} list`);
      const first = dialog(page).getByRole("button", { name: /蔥花炒蛋怎麼做？/ });
      await first.click();
      await assertMicrophoneHidden(page, `${viewport.width}x${viewport.height} transcript`);
      const body = dialog(page).locator(".panel-scroll");
      const metrics = await body.evaluate((element) => ({
        max: element.scrollHeight - element.clientHeight,
      }));
      if (viewport.height > viewport.width) {
        assert.ok(metrics.max > 0, "the portrait transcript is taller than the panel");
        // Reach the transcript with the keyboard only, then scroll it.
        await page.keyboard.press("Tab");
        await page.keyboard.press("Tab");
        assert.equal(
          await page.evaluate(() => document.activeElement?.classList.contains("panel-scroll") ?? false),
          true,
          "the transcript region joins the Tab order",
        );
        for (let press = 0; press < 4; press++) await page.keyboard.press("PageDown");
        await page.waitForTimeout(400);
        const keyed = await body.evaluate((element) => ({ top: element.scrollTop, max: element.scrollHeight - element.clientHeight }));
        assert.ok(keyed.top > 0, "the keyboard scrolls the focused transcript");
        assert.ok(keyed.top >= keyed.max - 1, "PageDown reaches the end of the transcript");
        // The continue action is the last stop; Tab from it wraps to the first control.
        await page.keyboard.press("Tab");
        assert.equal(
          await page.evaluate(() => document.activeElement?.getAttribute("aria-label")),
          "繼續這段對話",
          "the continue action follows the transcript in the Tab order",
        );
        await page.keyboard.press("Tab");
        assert.equal(
          await page.evaluate(() => document.activeElement?.getAttribute("aria-label")),
          "返回對話清單",
          "Tab wraps inside the panel",
        );
      }
      await page.screenshot({ path: `${OUT}/history-${viewport.width}x${viewport.height}.png` });
      await dialog(page).getByRole("button", { name: "關閉對話紀錄" }).click();
      await dialog(page).waitFor({ state: "detached" });
      assert.equal(
        await page.evaluate(() => document.activeElement?.getAttribute("aria-label")),
        "對話紀錄",
        "the close control returns focus to the history control",
      );
    }

    step("the history control still opens while the loop is listening");
    await page.getByRole("button", { name: "開始語音" }).click();
    await page.getByRole("button", { name: /停止語音$/ }).waitFor();
    await openHistory(page);
    await page.waitForTimeout(400);
    assert.equal(await dialog(page).isVisible(), true, "the panel stays open while the microphone listens");
    await page.keyboard.press("Escape");
    await dialog(page).waitFor({ state: "detached" });
    assert.equal(
      await page.evaluate(() => document.activeElement?.getAttribute("aria-label")),
      "對話紀錄",
      "Escape returns focus to the history control",
    );

    step("the panel closes itself when the microphone starts listening again");
    await page.waitForFunction(() => Boolean(window.acceptanceVoice.say), null, { timeout: 20000 });
    await page.evaluate(() => window.acceptanceVoice.say!("東京天氣如何？"));
    await page.waitForFunction(() => Boolean(window.acceptanceVoice.finishPlayback), null, { timeout: 20000 });
    await openHistory(page);
    await page.waitForTimeout(200);
    assert.equal(await dialog(page).isVisible(), true, "the panel opens while the reply is playing");
    for (let chunk = 0; chunk < 20; chunk++) {
      if (!(await page.evaluate(() => Boolean(window.acceptanceVoice.finishPlayback)))) break;
      await page.evaluate(() => window.acceptanceVoice.finishPlayback!());
      await page.waitForTimeout(60);
    }
    await dialog(page).waitFor({ state: "detached", timeout: 20000 });
    assert.equal(
      await page.evaluate(() => document.activeElement?.getAttribute("aria-label")),
      "對話紀錄",
      "the automatic close returns focus to the history control",
    );
    await stopVoice(page);

    step("the header resume action works on a phone in landscape");
    await page.setViewportSize({ width: 844, height: 390 });
    await openHistory(page);
    await dialog(page).getByRole("button", { name: /蔥花炒蛋怎麼做？/ }).click();
    await dialog(page).getByRole("button", { name: "繼續這段對話" }).click();
    await dialog(page).waitFor({ state: "detached" });
    await page.getByTestId("voice-stage").getByText("RSA 用公鑰加密").first().waitFor();

    assert.deepEqual(errors, [], "no page errors");
    console.log("\n✅ e2e:history passed (screenshots in .e2e/history-*.png)");
  } catch (error) {
    await page.screenshot({ path: `${OUT}/history-failure.png`, fullPage: true }).catch(() => {});
    console.error(await page.locator("body").innerText().catch(() => ""));
    throw error;
  } finally {
    await browser.close();
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(`\n❌ e2e:history failed: ${error instanceof Error ? error.stack : error}`);
    for (const child of children) {
      const logs = (child as ChildProcess & { logs?: string[] }).logs;
      if (logs?.length) console.error(`--- ${child.spawnfile} log tail ---\n${logs.join("").slice(-3000)}`);
    }
    process.exit(1);
  });
