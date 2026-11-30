/** Isolated M3 calendar browser acceptance: mock model + demo event only. */
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import net from "node:net";
import { chromium } from "playwright-core";

const ROOT = new URL("..", import.meta.url).pathname;
const OUT = `${ROOT}.e2e`;
mkdirSync(OUT, { recursive: true });
const children: ChildProcess[] = [];
function freePort() { return new Promise<number>((resolve, reject) => {
  const server = net.createServer();
  server.listen(0, "127.0.0.1", () => { const port = (server.address() as net.AddressInfo).port; server.close(() => resolve(port)); });
  server.on("error", reject);
}); }
function start(command: string, args: string[], env: Record<string, string>) {
  const child = spawn(command, args, { cwd: ROOT, env: { ...process.env, ...env }, detached: true, stdio: ["ignore", "pipe", "pipe"] });
  const logs: string[] = [];
  child.stdout.on("data", (d) => logs.push(String(d)));
  child.stderr.on("data", (d) => logs.push(String(d)));
  (child as ChildProcess & { logs: string[] }).logs = logs;
  children.push(child);
}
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
    AIDE_OS_LIVE_MODE: "demo", AIDE_OS_BASE_URL: `http://127.0.0.1:${mockPort}/v1`, AIDE_OS_MODEL: "mock-model", NEXT_TELEMETRY_DISABLED: "1",
  });
  await waitFor(`http://127.0.0.1:${appPort}/`);
  const response = await fetch(`http://127.0.0.1:${appPort}/api/chat`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({
    id: "calendar", messages: [{ id: "u", role: "user", parts: [{ type: "text", text: "2025年1月2日有什麼行程？" }] }],
  }) });
  assert.equal(response.status, 200);
  const stream = await response.text();
  writeFileSync(`${OUT}/m3-calendar-stream.txt`, stream);
  const events = stream.split("\n").filter((l) => l.startsWith("data: ")).map((l) => l.slice(6)).filter((l) => l !== "[DONE]").map((l) => JSON.parse(l));
  const input = events.find((e) => e.type === "tool-input-available");
  const output = events.find((e) => e.type === "tool-output-available");
  assert.deepEqual(input?.input, { startDate: "2025-01-02", days: 1 });
  assert.equal(output?.output.ok, true);
  assert.equal(output?.output.demo, true);
  assert.equal(output?.output.events[0].summary, "研究會議");

  const browser = await chromium.launch({ executablePath: process.env.AIDE_OS_CHROMIUM || chromium.executablePath(), headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: "zh-TW" });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto(`http://127.0.0.1:${appPort}/`);
    await page.getByRole("button", { name: "Type a message" }).click();
    await page.getByRole("textbox", { name: "Message" }).fill("2025年1月2日有什麼行程？");
    await page.getByRole("button", { name: "Send message" }).click();
    const stage = page.getByTestId("voice-stage");
    const card = stage.getByLabel("行事曆");
    await card.getByText("研究會議").waitFor({ timeout: 20000 });
    await card.getByText("模擬資料", { exact: true }).waitFor();
    await stage.getByText(/模擬資料：2025年1月2日有 1 個行程/).waitFor();
    assert.equal(await card.locator("time").getAttribute("datetime"), "2025-01-02T09:00:00+08:00");
    assert.equal(await page.getByText("價格是 999，這是即時報價。").count(), 0);
    await page.locator('[data-stage-status="idle"]').waitFor();
    await page.getByRole("button", { name: "Type a message" }).click();
    await page.getByRole("textbox", { name: "Message" }).fill("2025年1月2日起三天有什麼行程？");
    await page.getByRole("button", { name: "Send message" }).click();
    await card.getByText("2025-01-02 起 3 天").waitFor({ timeout: 20000 });
    await card.getByText("次日會議").waitFor();
    assert.match(await card.innerText(), /1月3日 上午11:00/);
    await page.locator('[data-stage-status="idle"]').waitFor();
    await page.screenshot({ path: `${OUT}/m3-calendar-mobile.png`, fullPage: true });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.getByRole("button", { name: "Open history" }).click();
    const history = page.locator("dialog[open]");
    assert.equal(await history.getByLabel("行事曆").count(), 2);
    assert.equal(await page.getByText("價格是 999，這是即時報價。").count(), 0);
    await page.getByRole("button", { name: "Close history" }).click();

    // Verify a tall multi-event card in compact 780x380 landscape keeps its title reachable and scrolls cleanly.
    await page.setViewportSize({ width: 780, height: 380 });
    const tallOutput = {
      ok: true,
      demo: true,
      startDate: "2025-01-02",
      days: 5,
      events: [1, 2, 3, 4, 5].map((n) => ({
        id: `tall-${n}`,
        summary: `第 ${n} 場會議`,
        start: `2025-01-0${n + 1}T09:00:00+08:00`,
        end: `2025-01-0${n + 1}T10:00:00+08:00`,
        allDay: false,
      })),
    };
    await page.route("**/api/chat", async (route) => {
      const sse = [
        `data: ${JSON.stringify({ type: "start" })}`,
        `data: ${JSON.stringify({ type: "start-step" })}`,
        `data: ${JSON.stringify({ type: "tool-input-available", toolCallId: "tall-cal", toolName: "getCalendar", input: { startDate: "2025-01-02", days: 5 } })}`,
        `data: ${JSON.stringify({ type: "tool-output-available", toolCallId: "tall-cal", output: tallOutput })}`,
        `data: ${JSON.stringify({ type: "finish-step" })}`,
        `data: ${JSON.stringify({ type: "finish" })}`,
        "data: [DONE]",
      ].join("\n\n") + "\n\n";
      await route.fulfill({
        status: 200,
        headers: { "content-type": "text/event-stream", "x-vercel-ai-ui-message-stream": "v1" },
        body: sse,
      });
    });
    await page.getByRole("button", { name: "Type a message" }).click();
    await page.getByRole("textbox", { name: "Message" }).fill("2025年1月2日起五天有什麼行程？");
    await page.getByRole("button", { name: "Send message" }).click();
    await card.getByText("2025-01-02 起 5 天").waitFor({ timeout: 20000 });
    await page.locator('[data-stage-status="idle"]').waitFor();
    const scrollContainer = page.getByTestId("voice-stage-scroll");
    const tallGeometry = await page.evaluate(() => {
      const scroller = document.querySelector('[data-testid="voice-stage-scroll"]')!;
      const title = [...scroller.querySelectorAll('[data-slot="card-title"]')].find((el) => el.textContent?.includes("2025-01-02 起 5 天"))!;
      const sRect = scroller.getBoundingClientRect();
      const tRect = title.getBoundingClientRect();
      return {
        scrollTop: scroller.scrollTop,
        clientHeight: scroller.clientHeight,
        scrollHeight: scroller.scrollHeight,
        titleTop: tRect.top,
        scrollerTop: sRect.top,
      };
    });
    assert.ok(tallGeometry.scrollHeight > tallGeometry.clientHeight, "expected 5-event calendar card to overflow 780x380 stage");
    assert.ok(tallGeometry.titleTop >= tallGeometry.scrollerTop, `expected card title top (${tallGeometry.titleTop}) >= stage top (${tallGeometry.scrollerTop})`);
    await scrollContainer.evaluate((el) => { el.scrollTop = el.scrollHeight; });
    const fifthVisible = await card.getByText("第 5 場會議").evaluate((el) => {
      const scroller = document.querySelector('[data-testid="voice-stage-scroll"]')!;
      const sRect = scroller.getBoundingClientRect();
      const eRect = el.getBoundingClientRect();
      return eRect.top >= sRect.top && eRect.bottom <= sRect.bottom + 1;
    });
    assert.equal(fifthVisible, true, "expected 5th event to be reachable by scrolling");
    await scrollContainer.evaluate((el) => { el.scrollTop = 0; });
    await page.screenshot({ path: `${OUT}/m3-calendar-tall-landscape.png` });
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ status: "PASS", mode: "isolated-demo", browser: await browser.version(), viewport: "390x844 + 780x380-tall", tallGeometry, card: await card.first().innerText(), screenshot: `${OUT}/m3-calendar-mobile.png` }, null, 2));
  } finally { await browser.close(); }
} catch (error) {
  console.error(error);
  for (const child of children) console.error((child as ChildProcess & { logs?: string[] }).logs?.join("").slice(-3000));
  process.exitCode = 1;
} finally {
  for (const child of children) try { process.kill(-child.pid!, "SIGTERM"); } catch {}
  process.exit(process.exitCode ?? 0);
}
