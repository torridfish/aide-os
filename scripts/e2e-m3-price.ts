/** Isolated M3 browser acceptance: mock model + demo quote fixture only. */
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import net from "node:net";
import { chromium } from "playwright-core";
import { askByVoice, mockBrowserVoice, stopAfterVoiceReply } from "./browser-voice.ts";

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
function cleanup() { for (const child of children) try { process.kill(-child.pid!, "SIGTERM"); } catch {} }
process.on("exit", cleanup);
async function waitFor(url: string) {
  for (let i = 0; i < 240; i++) {
    try { if ((await fetch(url)).status < 500) return; } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

try {
  const mockPort = await freePort();
  const appPort = await freePort();
  start(process.execPath, ["scripts/mock-openai.mjs"], { MOCK_PORT: String(mockPort), MOCK_DELAY_MS: "8" });
  await waitFor(`http://127.0.0.1:${mockPort}/v1/models`);
  start(`${ROOT}node_modules/.bin/next`, ["dev", "--port", String(appPort), "--hostname", "127.0.0.1"], {
    AIDE_OS_LIVE_MODE: "demo", AIDE_OS_BASE_URL: `http://127.0.0.1:${mockPort}/v1`,
    AIDE_OS_MODEL: "mock-model", NEXT_TELEMETRY_DISABLED: "1",
  });
  await waitFor(`http://127.0.0.1:${appPort}/`);
  const url = `http://127.0.0.1:${appPort}/api/chat`;
  const response = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({
    id: "price",
    messages: [
      { id: "prior-user", role: "user", parts: [{ type: "text", text: "0050 成交價多少？" }] },
      { id: "interrupted", role: "assistant", parts: [
        { type: "tool-getPrice", toolCallId: "aborted-price", state: "input-available", input: { symbol: "0050" } },
      ] },
      { id: "u", role: "user", parts: [{ type: "text", text: "台積電 2330 現在多少錢？" }] },
    ],
  }) });
  assert.equal(response.status, 200);
  const stream = await response.text();
  writeFileSync(`${OUT}/m3-price-stream.txt`, stream);
  const events = stream.split("\n").filter((l) => l.startsWith("data: ")).map((l) => l.slice(6)).filter((l) => l !== "[DONE]").map((l) => JSON.parse(l));
  const input = events.find((e) => e.type === "tool-input-available");
  const output = events.find((e) => e.type === "tool-output-available");
  assert.deepEqual(input?.input, { symbol: "2330" });
  assert.deepEqual(output?.output, { ok: true, demo: true, symbol: "2330", name: "台積電", price: 123.45, previousClose: 121, currency: "TWD", asOf: "2025-01-02T13:30:00+08:00" });

  const executablePath = process.env.AIDE_OS_CHROMIUM || chromium.executablePath();
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: "zh-TW" });
    await mockBrowserVoice(page);
    await page.clock.setFixedTime(new Date("2025-01-02T13:33:00+08:00"));
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto(`http://127.0.0.1:${appPort}/`);
    assert.equal(await page.getByRole("textbox").count(), 0);
    await askByVoice(page, "台積電 2330 現在多少錢？");
    await page.waitForFunction(() => Boolean(window.acceptanceVoice.finishPlayback));
    await page.evaluate(() => window.acceptanceVoice.finishPlayback!());
    const listeningButton = page.getByRole("button", { name: "聆聽中，停止語音" });
    await listeningButton.waitFor();
    assert.equal(await listeningButton.getAttribute("data-voice-state"), "listening");
    assert.equal(await listeningButton.innerText(), "");
    const stage = page.getByTestId("voice-stage");
    const card = stage.getByLabel("成交價");
    await card.getByText("123.45", { exact: true }).waitFor({ timeout: 20000 }).catch(async (e) => {
      await page.screenshot({ path: `${OUT}/m3-price-failure.png`, fullPage: true });
      console.error(await page.locator("body").innerText());
      console.error(await card.evaluate((el) => ({ html: el.outerHTML, size: el.getBoundingClientRect().toJSON(), display: getComputedStyle(el).display, visibility: getComputedStyle(el).visibility })));
      throw e;
    });
    await card.getByText("TWD / 股").waitFor();
    await card.getByText("股價 · 2330").waitFor();
    const rising = card.getByText("上漲 +2.45 (+2.02%)");
    await rising.waitFor();
    assert.equal(await rising.locator("span[aria-hidden='true']").innerText(), "▲");
    assert.equal(await rising.evaluate((el) => getComputedStyle(el).color), "rgb(194, 65, 59)");
    const updated = card.locator("time");
    await card.getByText("3 分鐘前", { exact: true }).waitFor();
    assert.equal(await updated.getAttribute("datetime"), "2025-01-02T13:30:00+08:00");
    assert.equal(await updated.getAttribute("title"), "2025年1月2日 下午1:30");
    await stage.getByText("台積電 2330 成交 123.45 元。", { exact: true }).waitFor();
    assert.equal(await page.getByText("價格是 999，這是即時報價。").count(), 0);
    await card.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${OUT}/m3-price-mobile.png`, fullPage: true });
    assert.equal(await card.getByText("123.45", { exact: true }).isVisible(), true);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    let releaseRequest!: () => void;
    const waitingForTest = new Promise<void>((resolve) => { releaseRequest = resolve; });
    await page.route("**/api/chat", async (route) => {
      await waitingForTest;
      await route.continue();
    });
    try {
      await page.evaluate(() => window.acceptanceVoice.say!("0050 成交價多少？"));
      const waitingButton = page.getByRole("button", { name: "思考中，停止語音" });
      await waitingButton.waitFor();
      assert.equal(await waitingButton.getAttribute("data-voice-state"), "waiting");
      assert.equal(await waitingButton.locator(".voice-dot").count(), 3);
      assert.equal(await waitingButton.innerText(), "");
      assert.equal(await card.getByText("123.45", { exact: true }).isVisible(), true);
    } finally {
      releaseRequest();
    }
    await stopAfterVoiceReply(page);
    await page.unroute("**/api/chat");
    await card.getByText("無法取得成交價").waitFor({ timeout: 20000 });
    await page.locator('[data-stage-status="idle"]').waitFor();
    assert.equal(await stage.getByText("摘要", { exact: true }).count(), 0);
    const retry = card.getByRole("button", { name: "再試一次" });
    await retry.waitFor();
    await page.getByRole("button", { name: "對話紀錄", exact: true }).click();
    const history = page.locator("#conversation-history");
    assert.equal(await history.getByRole("textbox").count(), 0);
    // The live conversation stays on the stage; the panel lists only past ones.
    await history.getByText("還沒有過去的對話").waitFor();
    assert.equal(await history.getByLabel("成交價").count(), 0);
    assert.equal(await page.getByText("價格是 999，這是即時報價。").count(), 0);
    await history.getByRole("button", { name: "關閉對話紀錄" }).click();
    await history.waitFor({ state: "detached" });
    const retryRequest = page.waitForRequest((request) => request.method() === "POST" && request.url().endsWith("/api/chat"));
    await retry.click();
    assert.equal((await retryRequest).postDataJSON().messages.at(-1).parts[0].text, "0050 成交價多少？");
    await page.locator('[data-stage-status="idle"]').waitFor();
    let previousClose = 125;
    await page.route("**/api/chat", async (route) => {
      const response = await route.fetch();
      const stream = await response.text();
      assert.match(stream, /"previousClose":121/);
      await route.fulfill({ response, body: stream.replace('"previousClose":121', `"previousClose":${previousClose}`) });
    });
    for (const sample of [
      { close: 125, label: "下跌 -1.55 (-1.24%)", direction: "▼", color: "rgb(22, 97, 26)", time: "3 分鐘前" },
      { close: 123.45, label: "持平 0.00 (0.00%)", direction: "−", color: "rgb(76, 94, 84)", time: "2025年1月2日 下午1:30" },
    ]) {
      previousClose = sample.close;
      if (sample.close === 123.45) await page.clock.setFixedTime(new Date("2025-01-10T13:33:00+08:00"));
      await askByVoice(page, "台積電 2330 現在多少錢？");
      await stopAfterVoiceReply(page);
      const change = card.getByText(sample.label);
      await change.waitFor();
      await card.getByText(sample.time, { exact: true }).waitFor();
      assert.equal(await change.locator("span[aria-hidden='true']").innerText(), sample.direction);
      assert.equal(await change.evaluate((el) => getComputedStyle(el).color), sample.color);
      await page.locator('[data-stage-status="idle"]').waitFor();
    }
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ status: "PASS", mode: "isolated-demo", browser: await browser.version(), viewport: "390x844", toolInput: input.input, cases: ["rise", "fall", "flat", "absolute time for an older quote", "retry", "interrupted tool history"], screenshot: `${OUT}/m3-price-mobile.png` }, null, 2));
  } finally { await browser.close(); }
} catch (error) {
  console.error(error);
  for (const child of children) console.error((child as ChildProcess & { logs?: string[] }).logs?.join("").slice(-3000));
  process.exitCode = 1;
} finally {
  cleanup();
  process.exit(process.exitCode ?? 0);
}
