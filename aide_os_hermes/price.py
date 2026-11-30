"""Read the public TWSE quote through the installed Hermes terminal tool."""
import json
import re
import shlex
import sys

from tools.terminal_tool import terminal_tool


def main(symbol):
    if not re.fullmatch(r"[0-9]{4,6}", symbol):
        raise ValueError("Invalid TWSE symbol")
    url = f"https://mis.twse.com.tw/stock/api/getStockInfo.jsp?ex_ch=tse_{symbol}.tw&json=1&delay=0"
    command = shlex.join(["curl", "--fail", "--silent", "--show-error", "--max-time", "10", url])
    result = json.loads(terminal_tool(command, timeout=15))
    if result.get("exit_code") != 0 or result.get("error"):
        raise RuntimeError("TWSE request failed")
    print(json.dumps(json.loads(result["output"]), ensure_ascii=False))


if __name__ == "__main__":
    main(sys.argv[1])
