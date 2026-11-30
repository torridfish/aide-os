import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { convertToModelMessages, stepCountIs, streamText, type UIMessage } from "ai";
import { calendarTools, liveDataPrompt } from "@/lib/live/calendar-tools";
import { taskTools } from "@/lib/live/tasks-tools";
import { priceTools } from "@/lib/live/tools";
import { buildSystemPrompt } from "@/lib/cards/prompt";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const SYSTEM_PROMPT = buildSystemPrompt();

export async function POST(req: Request) {
  // Read env per request so a missing value fails loudly instead of at import.
  const baseURL = process.env.AIDE_OS_BASE_URL?.trim();
  const apiKey = process.env.AIDE_OS_API_KEY?.trim();
  const model = process.env.AIDE_OS_MODEL?.trim();
  if (!baseURL || !model) {
    return Response.json(
      { error: "Server misconfigured: set AIDE_OS_BASE_URL and AIDE_OS_MODEL (see .env.example)." },
      { status: 500 },
    );
  }

  let messages: UIMessage[];
  try {
    const body = (await req.json()) as { messages?: unknown };
    if (!Array.isArray(body.messages)) throw new Error("messages must be an array");
    messages = body.messages as UIMessage[];
  } catch (e) {
    return Response.json(
      { error: `Bad request: ${e instanceof Error ? e.message : "invalid JSON"}` },
      { status: 400 },
    );
  }

  // The key lives only here, on the server; it is never sent to the browser.
  const provider = createOpenAICompatible({
    name: "aide-os-upstream",
    baseURL,
    apiKey: apiKey || undefined,
  });

  const mode = process.env.AIDE_OS_LIVE_MODE;
  const prices = priceTools(mode);
  const calendar = calendarTools(mode);
  const tasks = taskTools(mode);
  const tools = prices || calendar || tasks ? { ...prices, ...calendar, ...tasks } : undefined;
  const result = streamText({
    model: provider.chatModel(model),
    tools,
    stopWhen: stepCountIs(tools ? 2 : 1),
    prepareStep: ({ stepNumber }) => stepNumber > 0 ? { toolChoice: "none" } : {},
    system: tools ? liveDataPrompt(SYSTEM_PROMPT, { tasks: Boolean(tasks) }) : SYSTEM_PROMPT,
    messages: convertToModelMessages(messages, { ignoreIncompleteToolCalls: true }),
    abortSignal: req.signal,
  });

  return result.toUIMessageStreamResponse({
    onError: (error) => {
      console.error("[api/chat] upstream error:", error);
      return "Upstream model error. Check the server logs.";
    },
  });
}
