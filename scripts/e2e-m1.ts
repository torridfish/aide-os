/**
 * M1 end-to-end: mock OpenAI-compatible server → `next dev` → curl /api/chat.
 *
 * Proves: (1) the route proxies to the upstream with server-side key/model,
 * (2) the response streams incrementally, (3) the streamed text, fed through
 * the same splitter/resolver the UI uses, shows card skeletons mid-stream and
 * hydrates valid card:weather / card:list props once the fence closes.
 *
 * Run: npm run e2e:m1   (Node >= 22.18 for TS type stripping, curl on PATH)
 */
import { spawn, execFileSync, type ChildProcess } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import net from "node:net";
import assert from "node:assert/strict";
import { splitBlocks } from "../lib/aide-os/split-blocks.ts";
import { resolveCard } from "../lib/cards/resolve.ts";

const ROOT = new URL("..", import.meta.url).pathname;
const OUT = `${ROOT}.e2e`;
mkdirSync(OUT, { recursive: true });
const children: ChildProcess[] = [];

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, "127.0.0.1", () => {
      const port = (s.address() as net.AddressInfo).port;
      s.close(() => resolve(port));
    });
    s.on("error", reject);
  });
}

function start(cmd: string, args: string[], env: Record<string, string>, tag: string): ChildProcess {
  const child = spawn(cmd, args, { cwd: ROOT, env: { ...process.env, ...env }, detached: true, stdio: ["ignore", "pipe", "pipe"] });
  const log: string[] = [];
  child.stdout!.on("data", (d) => log.push(String(d)));
  child.stderr!.on("data", (d) => log.push(String(d)));
  child.on("exit", () => writeFileSync(`${OUT}/${tag}.log`, log.join("")));
  (child as ChildProcess & { logs: string[] }).logs = log;
  children.push(child);
  return child;
}

function cleanup() {
  for (const c of children) {
    try {
      process.kill(-c.pid!, "SIGTERM");
    } catch {}
  }
}
process.on("exit", cleanup);
process.on("SIGINT", () => process.exit(130));

async function waitFor(url: string, timeoutMs: number) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try {
      const r = await fetch(url);
      if (r.status < 500) return r.status;
    } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`timeout waiting for ${url}`);
}

function step(msg: string) {
  console.log(`\n▶ ${msg}`);
}

async function main() {
  step("parser unit checks (incl. unknown-card + invalid-JSON fallbacks)");
  execFileSync(process.execPath, ["scripts/test-parser.ts"], { cwd: ROOT, stdio: "inherit" });

  const mockPort = await freePort();
  const appPort = await freePort();
  const API_KEY = "mock-secret-key";

  step(`mock OpenAI-compatible server on :${mockPort}`);
  start(process.execPath, ["scripts/mock-openai.mjs"], { MOCK_PORT: String(mockPort), MOCK_API_KEY: API_KEY }, "mock");
  await waitFor(`http://127.0.0.1:${mockPort}/v1/models`, 10_000);

  step(`next dev on :${appPort}`);
  const next = start(
    `${ROOT}node_modules/.bin/next`,
    ["dev", "--port", String(appPort), "--hostname", "127.0.0.1"],
    {
      AIDE_OS_BASE_URL: `http://127.0.0.1:${mockPort}/v1`,
      AIDE_OS_API_KEY: API_KEY,
      AIDE_OS_MODEL: "mock-model",
      NEXT_TELEMETRY_DISABLED: "1",
    },
    "next-dev",
  );
  const pageStatus = await waitFor(`http://127.0.0.1:${appPort}/`, 120_000);
  assert.equal(pageStatus, 200, "GET / should be 200");
  console.log(`  GET / → ${pageStatus}`);

  step("curl -N POST /api/chat");
  const payload = JSON.stringify({
    id: "e2e",
    messages: [{ id: "u1", role: "user", parts: [{ type: "text", text: "Weather in Tokyo?" }] }],
  });
  const curl = spawn("curl", [
    "-sS", "-N", "-i",
    "-X", "POST", `http://127.0.0.1:${appPort}/api/chat`,
    "-H", "content-type: application/json",
    "--data-binary", payload,
  ]);
  const t0 = Date.now();
  const arrivals: { t: number; bytes: number }[] = [];
  let raw = "";
  curl.stdout.on("data", (d: Buffer) => {
    arrivals.push({ t: Date.now() - t0, bytes: d.length });
    raw += d.toString("utf8");
  });
  let curlErr = "";
  curl.stderr.on("data", (d) => (curlErr += d));
  const code: number = await new Promise((r) => curl.on("close", r));
  writeFileSync(`${OUT}/curl-output.txt`, raw);
  assert.equal(code, 0, `curl failed: ${curlErr}`);

  const sep = raw.indexOf("\r\n\r\n");
  const head = sep >= 0 ? raw.slice(0, sep) : "";
  const body = sep >= 0 ? raw.slice(sep + 4) : raw;
  console.log(head.split("\r\n").filter((l) => /^(HTTP|content-type|x-vercel-ai-ui-message-stream)/i.test(l)).map((l) => `  ${l}`).join("\n"));
  assert.match(head, /^HTTP\/1\.1 200/, "status 200");
  assert.match(head, /content-type: text\/event-stream/i, "SSE content-type");

  // Parse the AI SDK 5 UI message stream (SSE `data: {json}` lines).
  const events = body
    .split("\n")
    .filter((l) => l.startsWith("data: "))
    .map((l) => l.slice(6))
    .filter((l) => l !== "[DONE]")
    .map((l) => JSON.parse(l) as { type: string; delta?: string; errorText?: string });
  const types = [...new Set(events.map((e) => e.type))];
  console.log(`  event types: ${types.join(", ")}`);
  assert.ok(!events.some((e) => e.type === "error"), `stream error: ${events.find((e) => e.type === "error")?.errorText}`);
  const deltas = events.filter((e) => e.type === "text-delta");
  assert.ok(body.includes("data: [DONE]"), "stream terminated with [DONE]");

  const spanMs = arrivals.at(-1)!.t - arrivals[0].t;
  console.log(`  ${deltas.length} text-delta events over ${arrivals.length} network reads, spread ${spanMs} ms`);
  assert.ok(deltas.length >= 20, "expected many text deltas (streaming)");
  assert.ok(arrivals.length >= 10 && spanMs >= 200, "expected incremental arrival, not one buffered blob");

  step("replay deltas through the UI splitter/resolver");
  let acc = "";
  const timeline: string[] = [];
  let sawWeatherSkeleton = false;
  let sawListSkeleton = false;
  let weatherHydratedAt = -1;
  for (const [i, d] of deltas.entries()) {
    acc += d.delta ?? "";
    const states = splitBlocks(acc, { final: false })
      .filter((s) => s.kind === "card")
      .map((s) => {
        const r = resolveCard(s as Extract<typeof s, { kind: "card" }>);
        return `${s.kind === "card" ? s.name : ""}:${r.type === "pending" ? "skeleton" : r.type}`;
      });
    const sig = states.join(" ") || "(prose only)";
    if (timeline.at(-1)?.split(" @")[0] !== sig) timeline.push(`${sig} @delta#${i}`);
    if (states.includes("weather:skeleton")) sawWeatherSkeleton = true;
    if (states.includes("list:skeleton")) sawListSkeleton = true;
    if (weatherHydratedAt < 0 && states.includes("weather:ok")) weatherHydratedAt = i;
  }
  console.log(timeline.map((t) => `  ${t}`).join("\n"));
  assert.ok(sawWeatherSkeleton, "weather card should render as skeleton mid-stream");
  assert.ok(sawListSkeleton, "list card should render as skeleton mid-stream");
  assert.ok(weatherHydratedAt > 0 && weatherHydratedAt < deltas.length - 1, "weather should hydrate before stream end");

  const finalSegs = splitBlocks(acc, { final: true });
  console.log(`  final segments: ${finalSegs.map((s) => (s.kind === "card" ? `card:${s.name}` : "markdown")).join(" → ")}`);
  const resolved = finalSegs.filter((s) => s.kind === "card").map((s) => resolveCard(s as never));
  const weather = resolved.find((r) => r.name === "weather");
  const list = resolved.find((r) => r.name === "list");
  assert.equal(weather?.type, "ok");
  assert.equal(list?.type, "ok");
  if (weather?.type === "ok") {
    console.log(`  weather props: ${JSON.stringify(weather.props)}`);
    assert.deepEqual(weather.props, { city: "Tokyo", temp: 18, unit: "C", high: 22, low: 14, rain: 0.1, condition: "partly-cloudy" });
    assert.ok(!("onclick" in (weather.props as object)), "model-injected prop must be stripped");
  }
  if (list?.type === "ok") console.log(`  list props: ${JSON.stringify(list.props)}`);
  assert.match(acc, /^Here's the weather in \*\*Tokyo\*\*/, "prose preserved");

  step("upstream request as seen by the mock");
  const last = (await (await fetch(`http://127.0.0.1:${mockPort}/__last-request`)).json()) as {
    headers: { authorization: string };
    body: { model: string; stream: boolean; messages: { role: string; content: unknown }[] };
  };
  const sys = last.body.messages.find((m) => m.role === "system");
  console.log(`  model=${last.body.model} stream=${last.body.stream} auth=${last.headers.authorization ? "Bearer ***" : "none"} system_prompt_has_card_contract=${String(sys?.content).includes("card:weather")}`);
  assert.equal(last.headers.authorization, `Bearer ${API_KEY}`, "server-side key forwarded");
  assert.equal(last.body.model, "mock-model");
  assert.equal(last.body.stream, true);
  assert.ok(String(sys?.content).includes("card:weather"), "system prompt teaches card contract");
  assert.ok(!raw.includes(API_KEY), "API key never appears in the client response");

  void next;
  console.log(`\n✅ e2e:m1 passed (raw curl output: .e2e/curl-output.txt)`);
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(`\n❌ e2e:m1 failed: ${e instanceof Error ? e.stack : e}`);
    for (const c of children) {
      const logs = (c as ChildProcess & { logs?: string[] }).logs;
      if (logs?.length) console.error(`--- ${c.spawnfile} log tail ---\n${logs.join("").slice(-3000)}`);
    }
    process.exit(1);
  });
