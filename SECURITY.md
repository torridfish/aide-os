# Security policy

## Supported versions

The `main` branch receives security fixes. Older branches and tags do not.

## Report a vulnerability

Use GitHub private vulnerability reporting on this repository (Security, then Advisories, then Report a vulnerability). Do not open a public issue for a suspected vulnerability. Include the affected route or component, the steps to reproduce it, and the impact that you expect.

We will reply on the advisory. We will credit you in the published advisory unless you ask us not to.

## Known design limits

Read these before you deploy the app.

- The app has no authentication. Anyone who can reach the server can send chat requests. Run it only on a trusted private network.
- Live mode (`AIDE_OS_LIVE_MODE=hermes`) returns private calendar events and Outline tasks to the person who sends a request. Do not enable it on a public endpoint.
- Chat messages go to the model endpoint that the operator configures.
- Browser speech recognition can send microphone audio to the speech service of the browser vendor.
- Only card types in the component registry render as components. The renderer drops raw HTML from model output. Remote images load only from an allowlist that is empty by default.

## Scope

In scope: the Next.js server routes, the card renderer and its schemas, the voice loop, credential handling, and cross-site scripting or prompt-injection paths that reach the browser.

Out of scope: findings that need a modification of the operator's own environment, and reports that only show that the app has no authentication, which this document states above.
