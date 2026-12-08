/** Isolated M3 calendar browser acceptance: mock model + demo event only. */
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
    await mockBrowserVoice(page);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto(`http://127.0.0.1:${appPort}/`);
    await askByVoice(page, "2025年1月2日有什麼行程？");
    await stopAfterVoiceReply(page);
    const stage = page.getByTestId("voice-stage");
    const card = stage.getByLabel("行事曆");
    await card.getByText("研究會議").waitFor({ timeout: 20000 });
    await card.getByText("模擬資料", { exact: true }).waitFor();
    await stage.getByText("1 個行程，最早 研究會議 上午9:00。").waitFor();
    assert.equal(await card.locator("time").getAttribute("datetime"), "2025-01-02T09:00:00+08:00");
    assert.equal(await page.getByText("價格是 999，這是即時報價。").count(), 0);
    await page.locator('[data-stage-status="idle"]').waitFor();
    await askByVoice(page, "2025年1月2日起三天有什麼行程？");
    await stopAfterVoiceReply(page);
    await card.getByText("2025年1月2日起 3 天").waitFor({ timeout: 20000 });
    await card.getByText("次日會議").waitFor();
    assert.match(await card.innerText(), /1月3日 上午11:00/);
    await page.locator('[data-stage-status="idle"]').waitFor();
    await page.screenshot({ path: `${OUT}/m3-calendar-mobile.png`, fullPage: true });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    const openHistory = page.getByRole("button", { name: "對話紀錄", exact: true });
    const history = page.locator("#conversation-history");
    await openHistory.click();
    await history.waitFor();
    const panelBounds = await history.boundingBox();
    const triggerBounds = await openHistory.boundingBox();
    assert.ok(panelBounds && triggerBounds);
    assert.ok(Math.abs(panelBounds.x + panelBounds.width - triggerBounds.x - triggerBounds.width) <= 1);
    assert.ok(panelBounds.y >= triggerBounds.y + triggerBounds.height);
    // The panel lists past conversations only; the live one stays on the stage.
    await history.getByText("還沒有過去的對話").waitFor();
    assert.equal(await history.getByLabel("行事曆").count(), 0);
    assert.equal(await page.getByText("價格是 999，這是即時報價。").count(), 0);
    // Browsing hides the microphone instead of dodging it.
    assert.equal(await page.getByRole("button", { name: /^開始語音|^聆聽中/ }).count(), 0);
    await page.keyboard.press("Escape");
    await history.waitFor({ state: "detached" });
    assert.equal(await openHistory.evaluate((el) => el === document.activeElement), true);
    // Closing brings the microphone back, and the close control works too.
    const micButton = page.getByRole("button", { name: "開始語音" });
    await micButton.waitFor();
    await openHistory.click();
    await page.getByRole("button", { name: "關閉對話紀錄" }).click();
    await history.waitFor({ state: "detached" });
    assert.equal(await micButton.count(), 1);

    // Verify a compact landscape card shows the first two events and the remaining count.
    await page.setViewportSize({ width: 780, height: 380 });
    const tallOutput = {
      ok: true,
      demo: true,
      startDate: "2025-01-02",
      days: 6,
      events: [1, 2, 3, 4, 5, 6].map((n) => ({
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
        `data: ${JSON.stringify({ type: "tool-input-available", toolCallId: "tall-cal", toolName: "getCalendar", input: { startDate: "2025-01-02", days: 6 } })}`,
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
    await askByVoice(page, "2025年1月2日起六天有什麼行程？");
    await stopAfterVoiceReply(page);
    await card.getByText("2025年1月2日起 6 天").waitFor({ timeout: 20000 });
    await page.locator('[data-stage-status="idle"]').waitFor();
    assert.equal(await card.locator("time").count(), 2);
    const geometry = await card.getByText("還有 4 個行程").evaluate((count) => {
      const scroller = count.closest('[data-testid="voice-stage-scroll"]')!;
      const card = count.closest('[data-card="calendar"]')!;
      const stageBounds = scroller.getBoundingClientRect();
      return {
        cardTop: card.getBoundingClientRect().top,
        countBottom: count.getBoundingClientRect().bottom,
        stageTop: stageBounds.top,
        stageBottom: stageBounds.bottom,
      };
    });
    assert.ok(geometry.cardTop >= geometry.stageTop, "expected the card header to be visible");
    assert.ok(geometry.countBottom <= geometry.stageBottom, "expected the count to be inside the stage");
    assert.equal(await page.getByRole("button", { name: "開始語音" }).getAttribute("data-placement"), "corner");
    await page.screenshot({ path: `${OUT}/m3-calendar-tall-landscape.png` });
    const cardText = await card.innerText();
    await page.unroute("**/api/chat");

    const longParagraph = "這段是模擬的長回覆，用來確認舞台在有足夠內容時允許收合。".repeat(15);
    const listItems = Array.from({ length: 16 }, (_, index) => `確認第 ${index + 1} 項`);
    let reply = longParagraph;
    await page.route("**/api/chat", async (route) => {
      const events = [
        { type: "start" },
        { type: "text-start", id: "long-reply" },
        { type: "text-delta", id: "long-reply", delta: reply },
        { type: "text-end", id: "long-reply" },
        { type: "finish" },
      ];
      await route.fulfill({
        headers: { "content-type": "text/event-stream", "x-vercel-ai-ui-message-stream": "v1" },
        body: events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("") + "data: [DONE]\n\n",
      });
    });
    const scroll = stage.getByTestId("voice-stage-scroll");
    const microphone = page.getByRole("button", { name: "開始語音" });
    for (const sample of [
      longParagraph,
      "這是完整清單。\n```card:list\n" + JSON.stringify({ title: "檢查項目", items: listItems }) + "\n```\n",
    ]) {
      reply = sample;
      await askByVoice(page, "請給我詳細的回覆。");
      await stopAfterVoiceReply(page);
      assert.equal(await microphone.getAttribute("data-placement"), "corner");
      assert.equal(await scroll.evaluate((el) => getComputedStyle(el).overflowY), "auto");
      const didScroll = await scroll.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
        return el.scrollTop > 0;
      });
      assert.equal(didScroll, true);
      if (sample !== longParagraph) {
        const textEnd = await scroll.locator("li").last().boundingBox();
        const micBounds = await microphone.boundingBox();
        assert.ok(textEnd && micBounds);
        assert.ok(textEnd.y + textEnd.height < micBounds.y, "the microphone must leave the last list item visible");
      }
    }
    // The long conversation opens as a saved transcript once it is left.
    await openHistory.click();
    await history.getByRole("button", { name: "開始新的對話" }).click();
    await history.waitFor({ state: "detached" });
    await openHistory.click();
    await history.getByRole("listitem").first().getByRole("button").click();
    await history.getByRole("list", { name: "訊息" }).getByText("確認第 16 項", { exact: true }).waitFor();
    await history.getByRole("button", { name: "繼續這段對話" }).click();
    await history.waitFor({ state: "detached" });
    await page.unroute("**/api/chat");
    await askByVoice(page, "如何列出隱藏檔案？");
    await stopAfterVoiceReply(page);
    await stage.locator("pre code").waitFor();
    assert.equal((await stage.locator("pre code").innerText()).trim(), "ls -la");
    assert.equal(await stage.locator("ol > li").count(), 2);
    await stage.getByRole("table").getByText("包含隱藏檔案", { exact: true }).waitFor();
    assert.equal(await stage.locator("[data-card]").count(), 0);
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ status: "PASS", mode: "isolated-demo", browser: await browser.version(), viewport: "390x844 + 780x380", geometry, card: cardText, scrollableReplies: 2, screenshot: `${OUT}/m3-calendar-mobile.png` }, null, 2));
  } finally { await browser.close(); }
} catch (error) {
  console.error(error);
  for (const child of children) console.error((child as ChildProcess & { logs?: string[] }).logs?.join("").slice(-3000));
  process.exitCode = 1;
} finally {
  for (const child of children) try { process.kill(-child.pid!, "SIGTERM"); } catch {}
  process.exit(process.exitCode ?? 0);
}
