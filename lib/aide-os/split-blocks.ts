/**
 * Streaming-safe splitter: turns (possibly partial) assistant text into an
 * ordered list of markdown segments and `card:<name>` fenced-block segments.
 *
 * Pure and dependency-free so it runs in the browser, on the server and in
 * plain Node (scripts/e2e-m1.ts) without a build step.
 */

export type CardStatus =
  /** Opening fence seen, closing fence not yet streamed: render a skeleton. */
  | "streaming"
  /** Closing fence seen: parse JSON, validate, hydrate. */
  | "closed"
  /** Stream finished without a closing fence: show raw text + error badge. */
  | "unterminated";

export type Segment =
  | { kind: "markdown"; text: string }
  | { kind: "card"; name: string; status: CardStatus; body: string };

export interface SplitOptions {
  /**
   * True once the message is complete. While streaming, an unfinished last
   * line is held back if it could still turn into a fence, so a half-typed
   * "```car" never flashes as a code block.
   */
  final?: boolean;
}

// CommonMark fence: up to 3 spaces of indent, >=3 backticks or tildes.
const OPEN_FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const CLOSE_FENCE = /^ {0,3}(`{3,}|~{3,})[ \t]*$/;
const CARD_PREFIX = "card:";

interface OpenFence {
  char: string;
  len: number;
  card: boolean;
  name: string;
  body: string[];
}

export function splitBlocks(text: string, options: SplitOptions = {}): Segment[] {
  const final = options.final ?? false;
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  // While streaming, the last line is incomplete unless the text ends in "\n".
  let partial: string | null = null;
  if (!final) partial = lines.pop() ?? null;

  const segments: Segment[] = [];
  let md: string[] = [];
  let fence: OpenFence | null = null;

  const flushMarkdown = () => {
    const joined = md.join("\n");
    if (joined.trim() !== "") segments.push({ kind: "markdown", text: joined });
    md = [];
  };

  for (const line of lines) {
    if (fence === null) {
      const m = OPEN_FENCE.exec(line);
      // Backtick fences may not contain backticks in the info string.
      if (m && !(m[1][0] === "`" && m[2].includes("`"))) {
        const info = m[2].trim();
        const isCard = info.toLowerCase().startsWith(CARD_PREFIX);
        fence = {
          char: m[1][0],
          len: m[1].length,
          card: isCard,
          name: isCard ? info.slice(CARD_PREFIX.length).trim().split(/\s+/)[0].toLowerCase() : "",
          body: [],
        };
        if (isCard) flushMarkdown();
        else md.push(line);
        continue;
      }
      md.push(line);
      continue;
    }

    const c = CLOSE_FENCE.exec(line);
    if (c && c[1][0] === fence.char && c[1].length >= fence.len) {
      if (fence.card) {
        segments.push({ kind: "card", name: fence.name, status: "closed", body: fence.body.join("\n") });
      } else {
        md.push(line);
      }
      fence = null;
      continue;
    }
    if (fence.card) fence.body.push(line);
    else md.push(line);
  }

  if (partial !== null && partial !== "") {
    if (fence?.card) {
      // Part of the card body (or a not-yet-confirmed closing fence): keep
      // the skeleton until the line completes.
      fence.body.push(partial);
    } else if (fence) {
      md.push(partial);
    } else if (!/^ {0,3}[`~]/.test(partial)) {
      md.push(partial);
    }
    // else: possible fence opener still being typed — hold it back.
  }

  if (fence?.card) {
    flushMarkdown();
    segments.push({
      kind: "card",
      name: fence.name,
      status: final ? "unterminated" : "streaming",
      body: fence.body.join("\n"),
    });
  } else {
    flushMarkdown();
  }
  return segments;
}
