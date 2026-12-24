"""Disposable MCP stdio probe for Crystal M0. Uses only the standard library."""

import argparse
import json
import secrets
import sys
from datetime import datetime, timezone
from pathlib import Path

TOOL = "read_crystal_fixture"
VERSIONS = {"2024-11-05", "2025-03-26", "2025-06-18", "2025-11-25"}


def initialize_fixture(path):
    path.parent.mkdir(parents=True, exist_ok=True)
    record = {
        "verification": secrets.token_hex(16),
        "knowledge": {
            "decision": "M0-FIXTURE-001",
            "summary": "Validate the upstream desktop and official agent clients before product work.",
            "source": "Crystal M0 compatibility fixture",
        },
    }
    with path.open("x", encoding="utf-8") as output:
        json.dump(record, output)


def serve(client, record, log_directory):
    log_directory.mkdir(parents=True, exist_ok=True)
    log = log_directory / f"{client}.jsonl"
    for line in sys.stdin:
        try:
            request = json.loads(line)
        except ValueError:
            continue
        if not isinstance(request, dict):
            continue
        method = request.get("method")
        if "id" not in request:
            continue
        response = {"jsonrpc": "2.0", "id": request["id"]}
        params = request.get("params") or {}
        if not isinstance(params, dict):
            response["error"] = {"code": -32602, "message": "Invalid params"}
        elif method == "initialize":
            version = params.get("protocolVersion")
            response["result"] = {
                "protocolVersion": version if isinstance(version, str) and version in VERSIONS else "2025-11-25",
                "capabilities": {"tools": {}},
                "serverInfo": {"name": "crystal-m0-probe", "version": "0.1.0"},
            }
        elif method == "ping":
            response["result"] = {}
        elif method == "tools/list":
            response["result"] = {"tools": [{
                "name": TOOL,
                "description": "Read the Crystal M0 verification value and project knowledge record.",
                "inputSchema": {"type": "object", "properties": {}, "additionalProperties": False},
                "annotations": {"readOnlyHint": True, "openWorldHint": False},
            }]}
        elif method == "tools/call" and params.get("name") == TOOL and params.get("arguments") in (None, {}):
            response["result"] = {"content": [{"type": "text", "text": json.dumps(record)}]}
        elif method == "tools/call":
            response["error"] = {"code": -32602, "message": "Unknown tool or arguments"}
        else:
            response["error"] = {"code": -32601, "message": "Method not found"}
        if method in ("initialize", "tools/list", "tools/call") and "result" in response:
            event = {"utc": datetime.now(timezone.utc).isoformat(), "client": client, "method": method}
            if method == "tools/call":
                event.update({"tool": TOOL, "verification": record["verification"]})
            with log.open("a", encoding="utf-8") as output:
                output.write(json.dumps(event) + "\n")
        print(json.dumps(response), flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--state", type=Path, required=True)
    parser.add_argument("--init", action="store_true")
    parser.add_argument("--client", choices=("claude", "antigravity", "protocol-check"))
    parser.add_argument("--logs", type=Path)
    args = parser.parse_args()
    if args.init:
        initialize_fixture(args.state)
        return
    if not args.client or not args.logs:
        parser.error("--client and --logs are required when serving")
    serve(args.client, json.loads(args.state.read_text(encoding="utf-8")), args.logs)


if __name__ == "__main__":
    main()
