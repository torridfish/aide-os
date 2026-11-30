#!/usr/bin/env node
/**
 * Tiny mock OpenAI-compatible server for Aide OS e2e tests.
 *
 *   POST /v1/chat/completions  → streams a scripted reply (prose + card:weather
 *                                 + card:list) as SSE chunks, split mid-token
 *                                 and mid-fence, with small delays.
 *   GET  /v1/models            → one model.
 *   GET  /__last-request       → the last chat request received (for asserts).
 *
 * Env: MOCK_PORT (default 4010), MOCK_API_KEY (if set, require Bearer auth),
 *      MOCK_CHUNK (chars per chunk, default 7), MOCK_DELAY_MS (default 12).
 */
import http from "node:http";

const PORT = Number(process.env.MOCK_PORT ?? 4010);
const API_KEY = process.env.MOCK_API_KEY ?? "";
const CHUNK = Number(process.env.MOCK_CHUNK ?? 7);
const DELAY = Number(process.env.MOCK_DELAY_MS ?? 12);

export const SCRIPTED_REPLY = [
  "Here's the weather in **Tokyo** right now — mild, with a small chance of rain.",
  "",
  "```card:weather",
  '{"city": "Tokyo", "temp": 18, "high": 22, "low": 14, "rain": 0.1, "condition": "partly-cloudy", "onclick": "alert(1)"}',
  "```",
  "",
  "Here is a quick packing list for Tokyo.",
  "",
  "```card:list",
  '{"title": "Bring", "items": [{"text": "Light jacket", "done": true}, "Umbrella (just in case)"]}',
  "```",
  "",
  "Anything else?",
].join("\n");

let lastRequest = null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (c) => (data += c));
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host}`);

  if (req.method === "GET" && url.pathname === "/__last-request") {
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify(lastRequest));
  }
  if (req.method === "GET" && url.pathname === "/v1/models") {
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify({ object: "list", data: [{ id: "mock-model", object: "model" }] }));
  }
  if (req.method !== "POST" || url.pathname !== "/v1/chat/completions") {
    res.writeHead(404, { "content-type": "application/json" });
    return res.end(JSON.stringify({ error: { message: "not found" } }));
  }

  if (API_KEY && req.headers.authorization !== `Bearer ${API_KEY}`) {
    res.writeHead(401, { "content-type": "application/json" });
    return res.end(JSON.stringify({ error: { message: "bad api key" } }));
  }

  const body = JSON.parse((await readBody(req)) || "{}");
  lastRequest = { headers: { authorization: req.headers.authorization ?? null }, body };
  const id = `chatcmpl-mock-${Date.now()}`;
  const created = Math.floor(Date.now() / 1000);
  const model = body.model ?? "mock-model";

  if (!body.stream) {
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(
      JSON.stringify({
        id, object: "chat.completion", created, model,
        choices: [{ index: 0, message: { role: "assistant", content: SCRIPTED_REPLY }, finish_reason: "stop" }],
        usage: { prompt_tokens: 10, completion_tokens: 50, total_tokens: 60 },
      }),
    );
  }

  res.writeHead(200, {
    "content-type": "text/event-stream",
    "cache-control": "no-cache",
    connection: "keep-alive",
  });
  const send = (obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);
  const chunk = (delta, finish_reason = null) =>
    send({ id, object: "chat.completion.chunk", created, model, choices: [{ index: 0, delta, finish_reason }] });

  chunk({ role: "assistant", content: "" });
  let reply = SCRIPTED_REPLY;
  const last = body.messages?.at(-1);
  const question = typeof last?.content === "string" ? last.content : JSON.stringify(last?.content ?? "");
  const symbol = question.match(/\b(\d{4,6})\b/)?.[1];
  const calendar = /行程|行事曆|calendar/i.test(question);
  const tasks = /待辦|任務|todo|tasks|checklist/i.test(question);
  if (last?.role === "user" && tasks && body.tools?.some((t) => t.function?.name === "getTasks")) {
    chunk({ tool_calls: [{ index: 0, id: `call-${Date.now()}`, type: "function", function: { name: "getTasks", arguments: "{}" } }] });
    chunk({}, "tool_calls");
    return res.end("data: [DONE]\n\n");
  }
  if (last?.role === "user" && calendar && body.tools?.some((t) => t.function?.name === "getCalendar")) {
    chunk({ tool_calls: [{ index: 0, id: `call-${Date.now()}`, type: "function", function: { name: "getCalendar", arguments: JSON.stringify({ startDate: "2025-01-02", days: question.includes("三天") ? 3 : 1 }) } }] });
    chunk({}, "tool_calls");
    return res.end("data: [DONE]\n\n");
  }
  if (last?.role === "user" && symbol && body.tools?.some((t) => t.function?.name === "getPrice")) {
    chunk({ tool_calls: [{ index: 0, id: `call-${Date.now()}`, type: "function", function: { name: "getPrice", arguments: JSON.stringify({ symbol }) } }] });
    chunk({}, "tool_calls");
    return res.end("data: [DONE]\n\n");
  }
  if (last?.role === "tool") reply = "價格是 999，這是即時報價。";
  for (let i = 0; i < reply.length; i += CHUNK) {
    if (res.destroyed) return;
    chunk({ content: reply.slice(i, i + CHUNK) });
    await sleep(DELAY);
  }
  chunk({}, "stop");
  send({ id, object: "chat.completion.chunk", created, model, choices: [], usage: { prompt_tokens: 10, completion_tokens: 50, total_tokens: 60 } });
  res.write("data: [DONE]\n\n");
  res.end();
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[mock-openai] listening on http://127.0.0.1:${PORT}/v1`);
});
