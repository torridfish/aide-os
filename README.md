# md2ui

Conversational generative-UI assistant: the agent writes **markdown + typed card blocks**, the renderer draws **live components**. A chat surface that doubles as an always-on personal display (kiosk on a spare Android phone).

Idea lineage: [md2s](https://github.com/torridfish/md2s) proved "LLMs already write markdown, so agents can draft decks". md2ui applies the same philosophy to an assistant surface: the agent streams plain markdown for prose, and emits **whitelisted fenced blocks** for anything that deserves a real component. No model-authored HTML ever reaches the DOM.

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
- **Voice (M3+)**: browser Web Speech API for STT first; TTS via the same endpoint or Piper later.
- **Kiosk (M4)**: full-screen layout, always-on display profile for a spare Android phone in a browser.

## Milestones

- **M1 — talk**: streaming chat against a real OpenAI-compatible endpoint, markdown renderer, `card:weather` + `card:list` working end-to-end with streamed blocks.
- **M2 — hear**: Web Speech STT + TTS reply; hands-free loop.
- **M3 — live**: cards fed by agent tool calls (calendar, tasks, prices) via Hermes; conversation decides what to show.
- **M4 — live with it**: kiosk mode on the old phone, always-on, wake word via browser or HA satellite.

## Dev workflow

- Main repo lives under `torridfish-bot`; transfer to `torridfish` when mature.
- UI polish runs the **design-grind** loop: capture states → parallel reviewer agents score (typography, hierarchy, spacing, contrast, consistency, clarity, overall) → implement → recapture until 9/10.
- Every session works inside T3 Code (`t3`) so progress is visible to the user from a browser.

## Running (M1)

```bash
npm install
cp .env.example .env.local   # fill MD2UI_BASE_URL / MD2UI_API_KEY / MD2UI_MODEL
npm run dev                  # http://localhost:3000
npm run build                # production build + typecheck
npm run e2e:m1               # mock OpenAI server → next dev → curl /api/chat, asserts streaming + card hydration
```

- Card registry: `components/cards/registry.tsx` (components) + `lib/cards/schemas.ts` (zod schemas, also used for the system prompt).
- Streaming splitter: `lib/md2ui/split-blocks.ts`; resolution + fallbacks: `lib/cards/resolve.ts`, `components/cards/fallback-cards.tsx`.
- Mock upstream: `scripts/mock-openai.mjs` (`npm run mock:openai`).
