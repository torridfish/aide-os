# Aide OS

> **Development status:** Aide OS is in active development. Features and interfaces may change.

Aide OS is a voice-first assistant interface. It streams model replies as Markdown and validated UI cards. The landscape-first stage also works on a phone.

## Screenshots

The images below show the current interface. An updated interactive preview will be added in a later pull request.

<details>
<summary>View screenshots</summary>

![Landscape idle screen](docs/assets/voice-only-stage/idle.png)

![Portrait idle screen](docs/assets/voice-only-stage/portrait-idle.png)

![Weather card](docs/assets/voice-only-stage/weather.png)

![Price card](docs/assets/voice-only-stage/price.png)

</details>

The browser sends chat requests to a Next.js route. The route forwards each request to a server-configured OpenAI-compatible model endpoint. The browser uses Web Speech APIs for speech input and output when the browser supports them.

## Features

- Voice conversation with streaming replies and a conversation history panel.
- Markdown replies and typed cards for weather, lists, recipes, explanations, and illustrative candlestick charts.
- Read-only live tools for TWSE prices and Google Calendar through Hermes.
- An optional Outline checklist reader through a local Magpie MCP hub. The task card currently runs on the `/tasks-preview` test page.
- Responsive stage layout for phone portrait and landscape displays.

## Card format and safety

The model can return Markdown prose and fenced blocks that start with `card:`. For example:

````markdown
Tokyo is mild today.

```card:weather
{"city":"Tokyo","temp":18,"high":22,"low":14,"rain":0.1}
```
````

The renderer uses a component registry and a Zod schema for each supported card. Unknown card types and invalid data use fallback views. The renderer does not execute model-authored HTML. Remote images are disabled unless their host is added to an explicit allowlist.

## Requirements

- Node.js 22.18 or later. CI tests Node.js 22.18.0.
- npm.
- Python 3 for the M3 unit tests.
- A Chromium-based browser with Web Speech API support for voice input and output. The main stage accepts voice input only. Browser support varies. Use HTTPS on a phone because microphone access requires a secure context.
- Chromium for the browser end-to-end tests.

## Quick start with mock data

This setup uses a local mock model and fixed demo data. It does not need API credentials or external data services.

1. Install dependencies and create a local environment file:

   ```bash
   npm ci
   cp .env.example .env.local
   ```

2. Set these values in `.env.local`:

   ```dotenv
   AIDE_OS_BASE_URL=http://127.0.0.1:4010/v1
   AIDE_OS_API_KEY=
   AIDE_OS_MODEL=mock-model
   AIDE_OS_LIVE_MODE=demo
   ```

3. Start the mock model in one terminal:

   ```bash
   npm run mock:openai
   ```

4. Start the app in another terminal:

   ```bash
   npm run dev
   ```

5. Open <http://localhost:3000>. Select the microphone and ask a question.

Try `Weather in Tokyo?` for weather and list cards. The mock returns the same Chinese weather and list reply for other questions that do not match a fixture. Try `台積電 2330 現在多少錢？` for a demo price card. Try `2025年1月2日起三天有什麼行程？` for demo calendar events. Try `蔥花炒蛋`, `RSA`, or `示意 K 線` for recipe, explainer, or illustrative candlestick cards. Demo results are fixed fixtures, not current data.

To try the task card, add `AIDE_OS_ENABLE_TASKS=1` to `.env.local`. Open <http://localhost:3000/tasks-preview> and ask `我的待辦有哪些？`.

## Live service setup

The model endpoint settings are `AIDE_OS_BASE_URL`, `AIDE_OS_API_KEY`, and `AIDE_OS_MODEL`. The API key stays on the server. Do not expose it through browser code or client-side environment variables.

Set `AIDE_OS_LIVE_MODE=hermes` to enable live integrations. The server runs Python modules from `aide_os_hermes/` through the Hermes runtime. It needs a Hermes CLI that supports `--print-runtime-command` and the relevant configured tools:

- The price tool reads the latest TWSE trade for a listed stock or ETF. It does not provide real-time streaming prices or OTC prices.
- The calendar tool uses the Hermes `google-workspace` wrapper. It performs read-only calendar queries. A wrapper limitation can prevent detection of a short page that omitted later events.
- The task reader needs `AIDE_OS_ENABLE_TASKS=1` and a local Magpie MCP hub with Outline access. It only reads documents. `AIDE_OS_TASKS_DOCUMENT` can select a document by ID or URL. Without this setting, the reader selects a recently updated document that matches `待辦`.

See `.env.example` for optional settings such as the Hermes executable path, calendar IDs, and Magpie hub URL. The task card is available on `/tasks-preview` for testing. The main assistant page does not currently display task results.

### Security and privacy

The app has no authentication. Anyone who can reach the app server can send chat requests. Do not expose a server with live integrations to an untrusted network.

Live integrations can return private calendar events and Outline tasks to the person who sends a request. Chat messages also go to the model endpoint that you configure. Browser speech recognition can process microphone audio through the browser's speech service. Chromium-based browsers process speech recognition through a remote service. Use trusted services and networks. Do not enter sensitive data unless you accept those data flows.

## Tests and build

Run the checks locally with Node.js 22.18 or later:

```bash
npm run typecheck
npm run test:parser
npm run test:m2
npm run test:stage
npm run test:m3
npm run build
```

The browser tests use the mock model and demo fixtures. Install Chromium with Playwright, then run the end-to-end tests one at a time:

```bash
# Linux: install Chromium and its system libraries (requires sudo privileges)
npx playwright-core install --with-deps chromium
# macOS or Windows: install Chromium only
# npx playwright-core install chromium
npm run e2e:m1
npm run e2e:m3:price
npm run e2e:m3:calendar
npm run e2e:m3:tasks
```

Stop `npm run dev` before you run the E2E scripts. Each script starts local servers and uses the shared `.next` directory, so run the scripts sequentially. The price, calendar, and tasks scripts set demo mode. Unset `AIDE_OS_LIVE_MODE` in your shell and remove it from `.env.local` before you run `e2e:m1`, or the test can enable live tools. The scripts need no secrets. Browser speech is mocked in these tests. Test microphone and speaker behavior on a real device before release.

## Continuous integration

GitHub Actions runs on pull requests and pushes to `main` or `ci/**` branches. It installs dependencies with `npm ci`, then runs type checking, unit tests, a production build, and the mock browser tests. The E2E tests run sequentially. CI does not run the `live:*` scripts. It uploads E2E logs and screenshots as an artifact when files exist.

See [`.github/workflows/ci.yml`](.github/workflows/ci.yml) for the workflow.

## Project structure

- `app/api/chat/route.ts`: server-side model proxy and tool setup.
- `app/page.tsx`: main voice stage.
- `components/cards/registry.tsx`: card component registry.
- `lib/cards/schemas.ts`: card data schemas and model prompt examples.
- `lib/aide-os/split-blocks.ts`: streaming Markdown and card parser.
- `lib/cards/resolve.ts`: card validation and fallback selection.
- `lib/live/`: price, calendar, and task integrations.
- `aide_os_hermes/`: Python helpers for live price, calendar, and task reads. Hermes runs these modules.
- `scripts/mock-openai.mjs`: local mock model for development and tests.

## License

The project owner has not selected a license. Do not assume permission to use, modify, or distribute this project.
