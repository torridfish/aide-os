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
  "東京現在多雲時晴，氣溫 18 度，降雨機率不高。",
  "",
  "```card:weather",
  '{"city": "東京", "temp": 18, "high": 22, "low": 14, "rain": 0.1, "condition": "partly-cloudy", "onclick": "alert(1)"}',
  "```",
  "",
  "這是東京的三天打包清單。",
  "",
  "```card:list",
  '{"title": "攜帶清單", "items": [{"text": "薄外套", "done": true}, "折疊傘（以備不時之需）"]}',
  "```",
  "",
  "Anything else?",
].join("\n");

const exampleCard = (summary, name, props) => `${summary}\n\n\`\`\`card:${name}\n${JSON.stringify(props)}\n\`\`\`\n`;

function previewReply(question) {
  if (question.includes("一加一")) return "一加一等於二。";
  if (question.includes("列出隱藏檔案")) {
    return [
      "## 列出目前目錄的檔案", "", "1. 開啟終端機。", "2. 執行下列指令。", "",
      "```sh", "ls -la", "```", "", "| 參數 | 用途 |", "| --- | --- |",
      "| `-l` | 顯示詳細資訊 |", "| `-a` | 包含隱藏檔案 |",
    ].join("\n");
  }
  if (question.includes("示意 K 線")) {
    return exampleCard("用八筆示意資料，看每天的開盤、收盤與價格區間。", "candles", {
      title: "八日價格走勢示意",
      source: "illustrative",
      candles: [
        [100, 108, 98, 105], [105, 112, 103, 110], [110, 113, 104, 106], [106, 112, 102, 109],
        [109, 119, 107, 116], [116, 120, 110, 112], [112, 122, 109, 119], [119, 126, 114, 123],
      ].map(([open, high, low, close], index) => ({ date: `2025-01-0${index + 2}`, open, high, low, close })),
    });
  }
  if (question.includes("蔥花炒蛋")) {
    return exampleCard("蔥花炒蛋約十分鐘就能上桌。", "recipe", {
      title: "蔥花炒蛋",
      servings: 2,
      minutes: 10,
      ingredients: [
        { name: "雞蛋", amount: "3 顆" }, { name: "蔥", amount: "1 支" },
        { name: "鹽", amount: "1/4 小匙" }, { name: "植物油", amount: "1 大匙" },
      ],
      steps: ["把蔥切細，和雞蛋、鹽拌勻。", "熱鍋下油，倒入蛋液。", "用鍋鏟從外往內推，炒到蛋液完全凝固。"],
    });
  }
  if (question.includes("RSA")) {
    return exampleCard("RSA 用公鑰加密，私鑰解密。用小數字看運算怎麼進行。", "explainer", {
      title: "RSA 如何加密？",
      steps: [
        { title: "建立金鑰", detail: "選兩個質數 5 和 11。這個示例的公鑰指數為 3，私鑰指數為 27。", example: "n = 5 × 11 = 55" },
        { title: "用公鑰加密", detail: "把明文 7 做三次方，再取除以 55 的餘數。", example: "7³ mod 55 = 13" },
        { title: "用私鑰解密", detail: "把密文 13 做 27 次方，再取除以 55 的餘數。", example: "13²⁷ mod 55 = 7" },
        { title: "實際使用", detail: "這些小數字只用來示範。正式的 RSA 加密需要安全的金鑰長度與 OAEP 填充。" },
      ],
    });
  }
  return SCRIPTED_REPLY;
}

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
  const last = body.messages?.at(-1);
  const question = typeof last?.content === "string" ? last.content : JSON.stringify(last?.content ?? "");
  const reply = last?.role === "tool" ? "價格是 999，這是即時報價。" : previewReply(question);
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
