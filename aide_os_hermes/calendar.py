"""Read-only Google Calendar access through Hermes terminal_tool."""
import datetime
import json
import os
from pathlib import Path
import re
import shlex
import sys

from tools.terminal_tool import terminal_tool


def main(start, days):
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", start) or days not in range(1, 8):
        raise ValueError("Invalid date range")
    datetime.date.fromisoformat(start)
    home = Path(os.environ.get("HERMES_HOME", str(Path.home() / ".hermes")))
    script = home / "skills/productivity/google-workspace/scripts/google_api.py"
    ids = [value.strip() for value in os.environ.get("AIDE_OS_CALENDAR_IDS", "primary").split(",") if value.strip()]
    if not ids or len(ids) > 5:
        raise ValueError("Configure one to five calendar IDs")
    events = []
    for calendar_id in ids:
        end = (datetime.date.fromisoformat(start) + datetime.timedelta(days=days)).isoformat()
        args = [sys.executable, str(script), "calendar", "list", "--calendar", calendar_id,
                "--start", f"{start}T00:00:00+08:00", "--end", f"{end}T00:00:00+08:00", "--max", "101"]
        result = json.loads(terminal_tool(shlex.join(args), timeout=25))
        if result.get("exit_code") != 0 or result.get("error"):
            detail = str(result.get("output", ""))
            reason = "OAuth refresh failed (invalid_scope)" if "invalid_scope" in detail else "read command failed"
            raise RuntimeError(f"Google Calendar {reason}")
        page = [{key: item.get(key, "") for key in ("id", "summary", "start", "end")}
                for item in json.loads(result["output"])]
        if len(page) > 100:
            raise RuntimeError("Calendar result exceeds the 100-event per-calendar safety limit")
        events.extend(page)
    print(json.dumps(events, ensure_ascii=False))


if __name__ == "__main__":
    main(sys.argv[1], int(sys.argv[2]))
