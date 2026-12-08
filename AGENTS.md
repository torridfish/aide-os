<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Browser acceptance and implementation review

Build each user-facing feature in the web app so a user can exercise it by opening a browser, including on a phone. For each UI change, the working session opens the app, tries the affected interaction and reports what appeared on screen. Use the local mock upstream when testing without model credentials. Identify anything that still needs a real device, such as microphone or speaker behavior.

For each implementation step, the primary working session starts an independent Claude Code reviewer subagent using `claude-opus-5-5`. Give the reviewer the requirements, current diff and test evidence. Leave the working session's conclusions out of the brief so the reviewer forms its own verdict. If the reviewer raises issues, fix them, rerun relevant tests and start a fresh reviewer subagent to inspect the revised changes. Advance or report completion only after the reviewer explicitly returns `OK` for the current implementation. Include the review verdict with the verification results. If the reviewer is unavailable, report the blocker.

## Feature delivery via pull requests

Land every feature through a pull request to `main` from its feature branch, with a Conventional Commit title. Do not push feature branches straight to `main`.

Write the PR title and body in English. Use no icons and no emoji. Keep the sections and order of the template in [.github/PULL_REQUEST_TEMPLATE.md](.github/PULL_REQUEST_TEMPLATE.md): Purpose, Implementation, Related Issue, Demo, Others. Do not add or drop sections.

The PR body must carry the real browser evidence for the change, so a reviewer can preview the behavior without running the app:

- Screenshots of each user-visible state (idle, listening, speaking, error, and each card).
- A short screen recording (GIF or MP4, kept under a few MB) of the interactive acceptance steps, recorded from an actual browser session.

Store PR acceptance media on the `evidence` branch. Images that `README.md` embeds stay on `main`; everything else stays off it.

Check `evidence` out in its own worktree, commit the media there, and push before you open the PR:

```sh
git fetch origin evidence
git worktree add ../aide-os-evidence evidence
mkdir -p ../aide-os-evidence/docs/assets/<topic>-pr<N>
cp <screenshots-and-recording> ../aide-os-evidence/docs/assets/<topic>-pr<N>/
git -C ../aide-os-evidence add docs/assets/<topic>-pr<N>
git -C ../aide-os-evidence commit -m "docs(evidence): add <topic> PR <N>"
git -C ../aide-os-evidence push origin evidence
```

Give each PR its own directory under `docs/assets/`, for example `docs/assets/voice-stage-pr2/`, and never overwrite an existing file. A blob URL that names a branch always serves the branch tip, so overwriting a file would silently change the evidence shown in an older PR. If a push is rejected because another PR pushed first, rebase on `origin/evidence` and push again: `git -C ../aide-os-evidence pull --rebase origin evidence && git -C ../aide-os-evidence push origin evidence`. Pushes to `evidence` are scanned by `.github/workflows/secret-scan.yml` on that branch; keep that file when you reorganize media.

Embed media with GitHub blob URLs that point at `evidence`, in image syntax. The example below is an existing path on `evidence`; do not reuse its directory for a new PR: `![Idle](https://github.com/torridfish/aide-os/blob/evidence/docs/assets/voice-stage/idle.png)`. A URL tied to a feature branch breaks when that branch is deleted; a URL tied to `evidence` stays valid. Do not use repo-relative paths in a PR body: GitHub resolves them against the base branch, so the media 404s until the PR merges. The repository is public, so these URLs render inline. GitHub does not play repository MP4 files inline, so keep an MP4 as a plain link and provide the interactive recording as a GIF in image syntax. Capture the evidence from the real app, never mock up or fabricate screenshots. The independent Claude Code reviewer checks the same PR evidence before returning its verdict.

## Commit messages

Use Conventional Commits for every commit, for example `feat(voice): add spoken replies` or `fix(chat): handle an interrupted stream`.
