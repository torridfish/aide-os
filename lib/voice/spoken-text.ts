import type { Nodes } from "mdast";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { splitBlocks } from "../aide-os/split-blocks.ts";

const markdown = unified().use(remarkParse).use(remarkGfm);

function prose(node: Nodes): string {
  switch (node.type) {
    case "text":
    case "inlineCode":
      return node.value;
    case "break":
      return " ";
    case "paragraph":
    case "heading":
    case "listItem":
    case "list":
    case "blockquote":
    case "root":
      return node.children.map(prose).join("") + "\n";
    case "emphasis":
    case "strong":
    case "link":
    case "linkReference":
      return node.children.map(prose).join("");
    default:
      return "";
  }
}

export function spokenText(text: string): string {
  return splitBlocks(text, { final: true })
    .map((segment) => segment.kind === "markdown" ? prose(markdown.parse(segment.text)) : "")
    .join("\n").replace(/\n+/g, "\n").trim();
}
