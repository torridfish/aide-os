<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Browser acceptance and implementation review

Build each user-facing feature in the web app so a user can exercise it by opening a browser, including on a phone. For each UI change, the working session opens the app, tries the affected interaction and reports what appeared on screen. Use the local mock upstream when testing without model credentials. Identify anything that still needs a real device, such as microphone or speaker behavior.

For each implementation step, the primary working session starts an independent Claude Code reviewer subagent using `claude-opus-5-5`. Give the reviewer the requirements, current diff and test evidence. Leave the working session's conclusions out of the brief so the reviewer forms its own verdict. If the reviewer raises issues, fix them, rerun relevant tests and start a fresh reviewer subagent to inspect the revised changes. Advance or report completion only after the reviewer explicitly returns `OK` for the current implementation. Include the review verdict with the verification results. If the reviewer is unavailable, report the blocker.

## Commit messages

Use Conventional Commits for every commit, for example `feat(voice): add spoken replies` or `fix(chat): handle an interrupted stream`.
