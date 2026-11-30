# Aide OS

Voice-first personal assistant that turns answers into **live UI cards**: the agent streams **markdown + typed card blocks**, and the renderer draws **live components**. Built for a landscape-first assistant stage that doubles as an always-on personal display (kiosk on a spare Android phone).

Idea lineage: [md2s](https://github.com/torridfish/md2s) proved "LLMs already write markdown, so agents can draft decks". Aide OS applies the same philosophy to an assistant surface: the agent streams plain markdown for prose, and emits **whitelisted fenced blocks** for anything that deserves a real component. No model-authored HTML ever reaches the DOM.

## Core contract

```
Prose streams as normal markdown.

A card is a fenced block whose info string starts with `card:`:

```card:weather
{"city": "Tokyo", "temp": 18, "high": 22, "low": 14, "rain": 0.1}
```
```

- Renderer parses the block, looks up `card:weather` in a **component registry**, renders a React component with typed props.
- Unknown `card:*` type → render the JSON in a generic fallback card (never silently dropped).
- Invalid JSON → render the raw text with an error badge. Never crash the stream.
- Blocks stream in like any other token: skeleton first, hydrate when the closing fence arrives.

## Security rules (non-negotiable)

- No `dangerouslySetInnerHTML` for model output. Markdown renderer must not allow raw HTML.
- Only block types present in the registry render as components; everything else falls back.
- No remote image loading from model-provided URLs without an allowlist.
- The model can never choose arbitrary props beyond the component's zod schema.

## Architecture

- **Frontend**: Next.js (App Router) + Vercel AI SDK 5 (`useChat`), shadcn/ui for component library.
- **Backend**: thin route handler proxying to an **OpenAI-compatible endpoint** (Hermes `hermes proxy` or api_server). API keys only on the server.
- **Cards**: registry maps `card:<name>` → { zod schema, React component, skeleton }. Start with: `weather`, `calendar`, `list`, `countdown`, `chart`, `progress`. Extend freely.
- **Voice (M2)**: browser Web Speech recognition and synthesis use the browser language. Each completed voice turn goes through the same streaming chat as typed input.
- **Kiosk (M4)**: full-screen layout, always-on display profile for a spare Android phone in a browser.

## Milestones

- **M1 — talk**: streaming chat against a real OpenAI-compatible endpoint, markdown renderer, `card:weather` + `card:list` working end-to-end with streamed blocks.
- **M2 — hear**: Web Speech STT + TTS reply; hands-free loop.
- **M3 — live**: cards fed by agent tool calls (calendar, tasks, prices) via Hermes; conversation decides what to show.
- **M4 — live with it**: kiosk mode on the old phone, always-on, wake word via browser or HA satellite.

## Dev workflow

- Main repo lives under `torridfish/aide-os`.
- UI polish runs the **design-grind** loop: capture states → parallel reviewer agents score (typography, hierarchy, spacing, contrast, consistency, clarity, overall) → implement → recapture until 9/10.
- Every session works inside T3 Code (`t3`) so progress is visible to the user from a browser.

## Running

```bash
npm install
cp .env.example .env.local   # fill AIDE_OS_BASE_URL / AIDE_OS_API_KEY / AIDE_OS_MODEL
npm run dev                  # http://localhost:3000
npm run build                # production build + typecheck
npm run test:m2              # simulated speech events, playback, stop/restart and text fallback
npm run test:stage           # Stage content/status selection: one card, 3-line summary, no private history
npm run e2e:m1               # mock OpenAI server → next dev → curl /api/chat, asserts streaming + card hydration
```

### Voice Stage preview

The home screen is a landscape-first assistant stage: status on top, one primary card beside a three-line spoken summary, and microphone / keyboard / history controls at the bottom. The stage always pairs the card and summary from the same assistant reply; a text-only reply clears the stale card instead of pairing it with unrelated prose. Live M3 tool results (`getPrice` and `getCalendar`) render their checked card and grounded spoken summary directly on stage without model-authored prose. Chat bubbles and private history render only inside the non-modal keyboard/history panel, and submitting a typed message closes the panel so the stage streams the reply.

```bash
MOCK_PORT=4011 MOCK_DELAY_MS=180 npm run mock:openai
AIDE_OS_LIVE_MODE=demo AIDE_OS_BASE_URL=http://127.0.0.1:4011/v1 AIDE_OS_MODEL=mock-model npm run dev
open http://localhost:3000
```

Ask “Weather in Tokyo?” from the keyboard control to watch the weather card stream in and the list card replace it, or ask `台積電 2330 現在多少錢？`, `0050 成交價多少？`, or `2025年1月2日起三天有什麼行程？` to exercise the live price, fallback, and calendar cards on stage. Browser evidence for this layout lives in `docs/assets/voice-stage/`, including a portrait capture.

- Card registry: `components/cards/registry.tsx` (components) + `lib/cards/schemas.ts` (zod schemas, also used for the system prompt).
- Streaming splitter: `lib/aide-os/split-blocks.ts`; resolution + fallbacks: `lib/cards/resolve.ts`, `components/cards/fallback-cards.tsx`.
- Mock upstream: `scripts/mock-openai.mjs` (`npm run mock:openai`).

### Security note

`AIDE_OS_LIVE_MODE=hermes` exposes your real TWSE, Google Calendar, and Outline checklist data to anyone who can reach the Next.js server. The app has no authentication yet, so run it only on a trusted private network or add authentication before exposing it publicly.

### M3 read-only prices

Set `AIDE_OS_LIVE_MODE=hermes` to enable `getPrice`. It asks the installed Hermes CLI for its fully bootstrapped runtime, then calls Hermes `tools.terminal_tool.terminal_tool` to read TWSE-listed stock and ETF prices. Only the symbol is an argument; the public HTTPS endpoint is fixed. Unset mode disables live tools. OTC securities are not supported.

- `npm run live:price` performs an actual, unmocked Hermes + TWSE lookup for 2330. It prints the returned instrument, last trade, TWD and source time. `hermes` must be on the server's PATH, or set `AIDE_OS_HERMES_BIN` to its absolute path. Lookup failures are logged on the server.
- `npm run test:m3` runs deterministic parsing, demo mismatch, failure and voice-summary tests.
- `npm run e2e:m3:price` starts an isolated mock model and demo fixture, then checks the streaming tool events and a 390x844 Chromium page. Demo cards and speech are explicitly labelled. Install a browser with `npx playwright-core install chromium`, or set `AIDE_OS_CHROMIUM` to a Chromium executable. This host's headless browser may also need its shared libraries and fonts (see the test log).
- Price turns show the checked card rather than model prose; ask unrelated follow-up questions in a separate message.
- Try `台積電 2330 現在多少錢？` or `0050 成交價多少？`. The card shows TWD per share (one beneficiary unit for an ETF, not a 1,000-share board lot), with the instrument and source timestamp. The page and voice use checked tool output, never the model's numeric prose. These are the latest trades returned by TWSE, not real-time exchange streaming.

### M3 read-only calendar

`getCalendar` uses the installed Hermes `google-workspace` wrapper through Hermes `terminal_tool`, with only `calendar list` (no writes). `AIDE_OS_CALENDAR_IDS` accepts up to five comma-separated calendar IDs and defaults to `primary`; each range uses explicit Asia/Taipei bounds. The prompt includes the current Taipei date for relative dates. Cards and speech identify multi-day ranges and event dates. Reads fail rather than truncate above 100 events per calendar (500 total); duplicate events are removed and sorted by instant. The installed wrapper drops Google pagination tokens, so a rare short page cannot be distinguished; that is documented here as a known limitation. Event labels include their own Taipei dates whenever an event starts or ends outside the requested day, including all-day ranges and overnight events.

- `npm run live:calendar` performs a real Google Calendar read. On this host it currently fails at OAuth refresh with `invalid_scope`; reauthorization is required, so real calendar data is not claimed as verified. The tool returns an unavailable result rather than a false empty schedule.
- `npm run e2e:m3:calendar` uses a separate mock model and clearly labelled demo event. Try `2025年1月2日有什麼行程？` for reproducible acceptance, or `今天有什麼行程？` with real Google authorization.

### M3 read-only tasks

`getTasks` reads Markdown checklists from Outline via the local Magpie MCP hub (`outline-personal__search_documents` and `outline-personal__read_document`, read-only with zero model-controlled arguments). Set `AIDE_OS_ENABLE_TASKS=1` alongside `AIDE_OS_LIVE_MODE=hermes` (or `demo`) to expose `getTasks` on `/api/chat`; it stays off by default until `TasksCard` is mounted in `app/page.tsx` by the voice-stage UI branch, preventing ungrounded model prose from rendering on the main page without a card. Set `AIDE_OS_TASKS_DOCUMENT` to pin an Outline document ID or URL; when unset, it finds the most recently updated document matching `待辦`. Long documents paginate up to 10 pages and fail closed if still truncated or above 200 checklist items. Fenced code blocks are skipped during checklist parsing. Cards and voice summaries use only validated tool output.

- `npm run live:tasks` runs an actual, unmocked Outline checklist read through `aide_os_hermes.tasks`.
- `npm run e2e:m3:tasks` runs an isolated mock-model and demo-fixture browser acceptance test on `/tasks-preview` (a standalone harness route so `app/page.tsx` layout integration stays conflict-free with the voice-stage UI branch), covering both success and failure states.
- `AIDE_OS_MAGPIE_HUB` optionally overrides the local Magpie MCP hub URL (loopback `http`/`https` only: `127.0.0.1`, `localhost`, or `::1`; default `http://127.0.0.1:3425/mcp/magpie/hub`). `MAGPIE_API_KEY` is read from the environment or `$HERMES_HOME/.env`.

### Android voice acceptance

1. Open the running app in Android Chrome over trusted HTTPS. Tap **Start voice**, allow microphone access and wait for **Listening…**.
2. With the phone speaker on, ask for a weather card and a one-sentence summary. Check that one user message appears, the card renders during the stream, and the phone reads only the summary.
3. Wait for **Listening…** again. Ask a follow-up without touching the phone and check the chat for duplicate turns or captured speaker audio.
4. Tap **Stop voice** during playback. Confirm audio stops, the microphone stays off and a typed message works. Block microphone access in site settings and start voice again to check the permission message and typed fallback.
