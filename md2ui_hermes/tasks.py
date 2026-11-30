"""Read-only Outline checklist access through the local Magpie MCP hub."""
import json
import os
from pathlib import Path
import re
import urllib.parse
import urllib.request

DEFAULT_HUB = "http://127.0.0.1:3425/mcp/magpie/hub"
MAX_PAGES = 10


def _hub_url():
    url = os.environ.get("MD2UI_MAGPIE_HUB", DEFAULT_HUB).strip()
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme == "http" and parsed.hostname in ("127.0.0.1", "localhost"):
        return url
    if parsed.scheme == "https" and parsed.hostname:
        return url
    raise ValueError("MD2UI_MAGPIE_HUB must use localhost HTTP or HTTPS")


def _key():
    env_key = os.environ.get("MAGPIE_API_KEY", "").strip()
    if env_key:
        return env_key
    home = Path(os.environ.get("HERMES_HOME", str(Path.home() / ".hermes")))
    env = home / ".env"
    for line in env.read_text(encoding="utf-8").splitlines():
        if line.startswith("MAGPIE_API_KEY="):
            value = line.split("=", 1)[1].strip()
            if len(value) >= 2 and value[0] == value[-1] and value[0] in ("'", '"'):
                value = value[1:-1]
            if value:
                return value
    raise RuntimeError("MAGPIE_API_KEY is not configured")


def _call(name, arguments):
    if name not in ("outline-personal__search_documents", "outline-personal__read_document"):
        raise ValueError(f"Unsupported read-only tool: {name}")
    payload = json.dumps({
        "jsonrpc": "2.0",
        "id": 1,
        "method": "tools/call",
        "params": {"name": name, "arguments": arguments},
    }).encode()
    request = urllib.request.Request(_hub_url(), data=payload, headers={
        "Authorization": "Bearer " + _key(),
        "Content-Type": "application/json",
        "Accept": "application/json, text/event-stream",
        "User-Agent": "Mozilla/5.0",
    })
    with urllib.request.urlopen(request, timeout=20) as response:
        result = json.load(response)
    if "error" in result:
        detail = result["error"].get("message") if isinstance(result["error"], dict) else str(result["error"])
        raise RuntimeError(detail or "Outline hub returned an error")
    body = result.get("result") or {}
    content = body.get("content", [])
    text = content[0].get("text", "") if content else ""
    if body.get("isError"):
        raise RuntimeError(text or "Outline request failed")
    return text


def _first_document(search):
    match = re.search(r"\[([^\]]+)\]\s+(.+?)\r?\n\s+in:\s+(.+?)\s+\|\s+updated\s+(\S+)", search)
    if not match:
        raise RuntimeError("No Outline checklist document was found")
    return match.group(1).strip(), match.group(2).strip(), match.group(3).strip(), match.group(4).strip()


def _parse_read_page(raw):
    parts = re.split(r"\r?\n---\r?\n", raw, maxsplit=1)
    if len(parts) != 2:
        raise RuntimeError("Unexpected Outline document format")
    header, markdown = parts
    title_match = re.search(r"^\[([^\]]+)\]\s+(.+)$", header, re.MULTILINE)
    if not title_match:
        raise RuntimeError("Missing Outline document title")
    title = title_match.group(2).strip()
    location_match = re.search(r"^in:\s+(.+?)\s+\|", header, re.MULTILINE)
    location = location_match.group(1).strip() if location_match else ""
    updated_match = re.search(r"\bupdated\s+(\d{4}-\d{2}-\d{2})\b", header)
    updated = updated_match.group(1) if updated_match else ""
    cont_match = re.search(r"Continue with offset=(\d+)\.", header)
    next_offset = int(cont_match.group(1)) if cont_match else None
    return title, location, updated, markdown, next_offset


def _read_full_document(document, call=_call):
    chunks = []
    offset = None
    title = ""
    location = ""
    updated = ""
    for _ in range(MAX_PAGES):
        args = {"document": document}
        if offset is not None:
            args["offset"] = offset
        page_title, page_loc, page_updated, markdown, next_offset = _parse_read_page(
            call("outline-personal__read_document", args)
        )
        if not title:
            title, location, updated = page_title, page_loc, page_updated
        chunks.append(markdown)
        if next_offset is None:
            return title, location, updated, "\n".join(chunks)
        if offset is not None and next_offset <= offset:
            raise RuntimeError("Outline pagination did not advance")
        offset = next_offset
    raise RuntimeError(f"Outline document exceeds the {MAX_PAGES}-page safety limit")


def fetch_tasks(document=None, call=_call):
    target = (document or "").strip()
    fallback_title = ""
    fallback_location = ""
    fallback_updated = ""
    if not target:
        search = call("outline-personal__search_documents", {"query": "待辦", "sort": "updated", "limit": 5})
        target, fallback_title, fallback_location, fallback_updated = _first_document(search)
    title, location, updated, markdown = _read_full_document(target, call=call)
    return {
        "source": title or fallback_title,
        "location": location or fallback_location or None,
        "updated": updated or fallback_updated or "unknown",
        "markdown": markdown,
    }


def main():
    payload = fetch_tasks(os.environ.get("MD2UI_TASKS_DOCUMENT"))
    print(json.dumps(payload, ensure_ascii=False))


if __name__ == "__main__":
    main()
