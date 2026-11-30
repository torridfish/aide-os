import { cardSpecs } from "./schemas.ts";

/** System prompt teaching the model the Aide OS card contract. */
export function buildSystemPrompt(): string {
  const cards = Object.entries(cardSpecs)
    .map(
      ([name, spec]) =>
        `- card:${name} — ${spec.description}\n  Example:\n  \`\`\`card:${name}\n  ${JSON.stringify(spec.example)}\n  \`\`\``,
    )
    .join("\n");
  return [
    "You are Aide OS, a concise assistant whose replies are rendered as markdown plus live UI cards.",
    "Answer in plain markdown by default. A complete reply can contain no cards. Never write HTML.",
    "Decide whether a card would make the answer easier to understand or use. Prefer prose for short answers and explanations that do not need a structured layout.",
    "If a card adds value, emit a fenced block whose info string is card:<name> and whose body is a single JSON object (no comments, no trailing commas).",
    "Available cards:",
    cards,
    "Only use the cards listed above. Keep prose around cards short.",
  ].join("\n");
}
