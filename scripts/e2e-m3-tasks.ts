/** Isolated M3 tasks browser acceptance: mock OpenAI + demo fixture through /api/chat and /tasks-preview. */
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync } from "node:fs";
import net from "node:net";
import { chromium } from "playwright-core";

const ROOT = new URL("..", import.meta.url).pathname;
const OUT = `${ROOT}.e2e`;
mkdirSync(OUT, { recursive: true });
const children: ChildProcess[] = [];

function freePort() {
  return new Promise<number>((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, "127.0.0.1", () => {
      const port = (server.address() as net.AddressInfo).port;
      server.close(() => resolve(port));
    });
    server.on("error", reject);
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

async function stopChild(child: ChildProcess) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const closed = new Promise<void>((resolve) => child.once("exit", () => resolve()));
  try { process.kill(-child.pid!, "SIGTERM"); } catch {}
  await Promise.race([closed, new Promise<void>((resolve) => setTimeout(resolve, 5000))]);
}

async function waitFor(url: string) {
  for (let i = 0; i < 240; i++) {
    try {
      if ((await fetch(url)).status < 500) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

try {
  const [mockPort, appPort, failAppPort] = [await freePort(), await freePort(), await freePort()];
  start(process.execPath, ["scripts/mock-openai.mjs"], { MOCK_PORT: String(mockPort), MOCK_DELAY_MS: "1" });
  const appChild = start(`${ROOT}node_modules/.bin/next`, ["dev", "--port", String(appPort), "--hostname", "127.0.0.1"], {
    AIDE_OS_BASE_URL: `http://127.0.0.1:${mockPort}/v1`,
    AIDE_OS_MODEL: "mock-model",
    AIDE_OS_LIVE_MODE: "demo",
    AIDE_OS_ENABLE_TASKS: "1",
    NEXT_TELEMETRY_DISABLED: "1",
  });
  await Promise.all([waitFor(`http://127.0.0.1:${mockPort}/v1/models`), waitFor(`http://127.0.0.1:${appPort}/tasks-preview`)]);

  const response = await fetch(`http://127.0.0.1:${appPort}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ messages: [{ id: "u1", role: "user", parts: [{ type: "text", text: "我有什麼待辦？" }] }] }),
  });
  assert.equal(response.status, 200);
  const sse = await response.text();
  assert.match(sse, /"toolName":"getTasks"/);
  assert.match(sse, /"demo":true/);
  assert.match(sse, /重生 random CoT baseline/);

  const browser = await chromium.launch({ executablePath: process.env.AIDE_OS_CHROMIUM || chromium.executablePath(), headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: "zh-TW" });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto(`http://127.0.0.1:${appPort}/tasks-preview`, { waitUntil: "networkidle" });
    await page.getByRole("textbox", { name: "Message" }).fill("我現在有什麼待辦？");
    await page.getByRole("button", { name: "Send", exact: true }).click();
    const card = page.getByLabel("待辦");
    await card.getByText("模擬資料 · 更新於 2025-01-02").waitFor({ timeout: 20000 });
    await card.getByText("會議記錄").waitFor();
    await card.getByText("2 項未完成 / 共 3 項").waitFor();
    assert.equal(await card.getByRole("checkbox", { name: "重生 random CoT baseline" }).isChecked(), false);
    assert.equal(await card.getByRole("checkbox", { name: "補 noise / mean 實驗" }).isChecked(), true);
    await page.locator('form button[type="button"]').waitFor({ state: "hidden" });
    assert.equal(await page.getByText("價格是 999").count(), 0);
    await page.screenshot({ path: `${OUT}/m3-tasks-mobile.png`, fullPage: true });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);

    await stopChild(appChild);
    start(`${ROOT}node_modules/.bin/next`, ["dev", "--port", String(failAppPort), "--hostname", "127.0.0.1"], {
      AIDE_OS_BASE_URL: `http://127.0.0.1:${mockPort}/v1`,
      AIDE_OS_MODEL: "mock-model",
      AIDE_OS_LIVE_MODE: "demo",
      AIDE_OS_ENABLE_TASKS: "1",
      AIDE_OS_TASKS_DEMO_FAIL: "1",
      NEXT_TELEMETRY_DISABLED: "1",
    });
    await waitFor(`http://127.0.0.1:${failAppPort}/tasks-preview`);
    await page.goto(`http://127.0.0.1:${failAppPort}/tasks-preview`, { waitUntil: "networkidle" });
    await page.getByRole("textbox", { name: "Message" }).fill("我現在有什麼待辦？");
    await page.getByRole("button", { name: "Send", exact: true }).click();
    const failCard = page.getByLabel("待辦");
    await failCard.getByText("無法讀取待辦").waitFor({ timeout: 20000 });
    await page.locator('form button[type="button"]').waitFor({ state: "hidden" });
    assert.equal(await failCard.getByText("重生 random CoT baseline").count(), 0);
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({
      status: "PASS",
      mode: "isolated-demo",
      browser: await browser.version(),
      viewport: "390x844",
      card: await failCard.innerText(),
      screenshot: `${OUT}/m3-tasks-mobile.png`,
    }, null, 2));
  } finally {
    await browser.close();
  }
} catch (error) {
  console.error(error);
  for (const child of children) console.error((child as ChildProcess & { logs?: string[] }).logs?.join("").slice(-3000));
  process.exitCode = 1;
} finally {
  for (const child of children) try { process.kill(-child.pid!, "SIGTERM"); } catch {}
  process.exit(process.exitCode ?? 0);
}
