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
    MD2UI_LIVE_MODE: "demo", MD2UI_BASE_URL: `http://127.0.0.1:${mockPort}/v1`, MD2UI_MODEL: "mock-model", NEXT_TELEMETRY_DISABLED: "1",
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

  const browser = await chromium.launch({ executablePath: process.env.MD2UI_CHROMIUM || chromium.executablePath(), headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: "zh-TW" });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto(`http://127.0.0.1:${appPort}/`);
    await page.getByRole("textbox", { name: "Message" }).fill("2025年1月2日有什麼行程？");
    await page.getByRole("button", { name: "Send", exact: true }).click();
    const card = page.getByLabel("行事曆");
    await card.getByText("研究會議").waitFor({ timeout: 20000 });
    await card.getByText("模擬資料", { exact: true }).waitFor();
    assert.equal(await card.locator("time").getAttribute("datetime"), "2025-01-02T09:00:00+08:00");
    assert.equal(await page.getByText("價格是 999，這是即時報價。").count(), 0);
    await page.getByRole("textbox", { name: "Message" }).fill("2025年1月2日起三天有什麼行程？");
    await page.getByRole("button", { name: "Send", exact: true }).click();
    const range = page.getByLabel("行事曆").nth(1);
    await range.getByText("2025-01-02 起 3 天").waitFor();
    await range.getByText("次日會議").waitFor();
    assert.match(await range.innerText(), /1月3日 上午11:00/);
    await page.locator('form button[type="button"]').waitFor({ state: "hidden" });
    await page.screenshot({ path: `${OUT}/m3-calendar-mobile.png`, fullPage: true });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ status: "PASS", mode: "isolated-demo", browser: await browser.version(), viewport: "390x844", card: await card.first().innerText(), screenshot: `${OUT}/m3-calendar-mobile.png` }, null, 2));
  } finally { await browser.close(); }
} catch (error) {
  console.error(error);
  for (const child of children) console.error((child as ChildProcess & { logs?: string[] }).logs?.join("").slice(-3000));
  process.exitCode = 1;
} finally {
  for (const child of children) try { process.kill(-child.pid!, "SIGTERM"); } catch {}
  process.exit(process.exitCode ?? 0);
}
