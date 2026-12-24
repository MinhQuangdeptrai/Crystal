"""Read-only packaged M1 observations. No prompts, vendor stores or network requests."""
import argparse
import hashlib
import json
import re
import sqlite3
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import unquote, urlparse

LOCAL = Path(__file__).resolve().parents[1] / ".crystal-local"
ROOT = LOCAL / "m1-runtime"
DATA = ROOT / "user-data"
FIXTURE = ROOT / "fixture"
RUN = ROOT / "acceptance"
BASE = RUN / "before-restart.json"
VENDORS = {"claude": "anthropic.claude-code", "antigravity": "google.google-antigravity"}


def read(p):
    return json.loads(p.read_text(encoding="utf-8-sig"))


def records(p):
    if p.exists():
        for line in p.read_text(encoding="utf-8-sig").splitlines():
            if line.strip():
                yield json.loads(line)


def processes():
    # Return only the package's own PIDs, timestamps and path checks, never command lines.
    script = r"""
    $r=(Resolve-Path .crystal-local/m1-runtime).Path
    $exe=(Resolve-Path .crystal-local/VSCode-win32-x64/Crystal.exe).Path
    Get-CimInstance Win32_Process -Filter "Name='Crystal.exe'" | Where-Object ExecutablePath -eq $exe |
    ForEach-Object {
      $cmd=$_.CommandLine.Replace('"','')
      $ok=$true
      foreach ($arg in "--user-data-dir $r\user-data","--extensions-dir $r\extensions","$r\fixture"){
        $ok=$ok -and ($cmd -match ([regex]::Escape($arg)+'( |$)'))
      }
      [pscustomobject]@{id=$_.ProcessId; parent=$_.ParentProcessId; isolated=$ok; start=([DateTimeOffset]$_.CreationDate).ToUnixTimeMilliseconds()} | ConvertTo-Json -Compress
    }
    """
    out = subprocess.check_output(["pwsh", "-NoProfile", "-Command", script], cwd=LOCAL.parent, text=True)
    return {p["id"]: p for p in map(json.loads, out.splitlines())}


def workbench():
    candidates = list((DATA / "User/workspaceStorage").glob("*/workspace.json"))
    if len(candidates) != 1:
        raise ValueError("Unexpected workspace inventory")
    url = urlparse(read(candidates[0])["folder"])
    if url.scheme != "file" or url.netloc or Path(unquote(url.path).lstrip("/")).resolve() != FIXTURE:
        raise ValueError("Unexpected workspace URI")
    db = candidates[0].with_name("state.vscdb")
    if not db.resolve().is_relative_to(DATA):
        raise ValueError("Unexpected storage location")
    connection = sqlite3.connect(db.as_uri() + "?mode=ro", uri=True, timeout=2)
    try:
        if connection.execute("PRAGMA quick_check").fetchall() != [("ok",)]:
            raise ValueError("SQLite integrity")
        # Only upstream workbench layout, never extension state.
        rows = connection.execute("SELECT key, value FROM ItemTable WHERE key IN (?,?) ORDER BY key",
                                  ("workbench.sideBar.position", "workbench.editor.centered")).fetchall()
        if len(rows) != 2:
            raise ValueError("Missing layout keys")
        return hashlib.sha256(repr(rows).encode()).hexdigest()
    finally:
        connection.close()


def called(events, vendor, value, start, end):
    for event in events:
        if (event.get("client") == vendor and event.get("method") == "tools/call"
                and event.get("tool") == "read_crystal_fixture" and event.get("verification") == value
                and start <= datetime.fromisoformat(event["utc"]).timestamp()*1000 < end):
            return True
    return False


def inspect(stage):
    startup = list(records(ROOT / "startup.jsonl"))[-1]
    pid, start = startup["pid"], startup["started"]
    live = processes()
    # Playwright may return a cmd.exe launcher on Windows.
    main, = [p for p in live.values() if p["isolated"] and pid in (p["id"],p["parent"])]
    if not main["isolated"] or abs(main["start"] - start) > 5000 or not startup["windowFound"]:
        raise ValueError("No matching live isolated launch")
    paths = [ROOT, DATA, FIXTURE, ROOT / "extensions", ROOT / "probe", RUN]
    if any(p.resolve() != p for p in paths):
        raise ValueError("Redirected fixture")
    log = max((DATA / "logs").glob("*/window1/exthost/exthost.log"))
    stamp = datetime.strptime(log.parents[2].name, "%Y%m%dT%H%M%S").timestamp()*1000
    if not -1100 <= stamp-start <= 60000:
        raise ValueError("Stale logs")
    host_log = log.read_text(encoding="utf8").lower()
    host = int(re.findall(r"extension host with pid (\d+) started", host_log)[-1])
    diag = read(next(log.parent.glob("*/[0-9]*-Crystal Diagnostics.log")))
    layout = workbench()
    checks = {"startup": True, "isolatedWorkspace": True, "databaseIntegrity": True,
              "liveExtensionHost": host in live and live[host]["parent"] == main["id"] and live[host]["start"] >= start,
              "trustedFixture": diag["app"] == "Crystal" and diag["uriScheme"] == "crystal"
              and diag["workspace"] == {"folderCount": 1, "trusted": True},
              "diagnostics": "oncommand:crystal.diagnostics" in host_log}
    before = read(BASE) if stage == "after" else None
    if before:
        checks["oldProcessesExited"] = all(p not in live for p in (before["main"], before["host"]))
        checks["layoutPersisted"] = layout == before["layout"] and start > before["start"]
    versions = {e["identifier"]["id"].lower(): e["version"] for e in read(ROOT / "extensions/extensions.json")}
    value = read(ROOT / "probe/state.json")["verification"]
    if not re.fullmatch(r"[0-9a-f]{32}", value):
        raise ValueError("Invalid probe")
    checks["noHostErrors"] = "[error]" not in host_log
    checks["pinnedVendors"] = (versions.get("anthropic.claude-code") == "2.1.358"
                               and versions.get("google.google-antigravity") == "1.14.0")
    checks["sameRecord"] = not before or before["record"] == hashlib.sha256(value.encode()).hexdigest()
    for vendor, extension in VENDORS.items():
        checks[vendor+".active"] = (diag["extensions"][vendor]["active"] and
                                    "_doactivateextension "+extension+"," in host_log and extension in versions)
        first = RUN / (vendor+"-1.json")
        receipt = read(first) if first.exists() else {}
        timestamp = receipt.get("time", 0)
        launch = before or startup
        valid = receipt.get("pid") == launch["pid"] and timestamp >= launch.get("started", launch.get("start"))
        end = start if before else datetime.now().timestamp()*1000
        events = list(records(ROOT / "probe/logs" / (vendor+".jsonl")))
        methods = {event["method"] for event in events if event["client"] == vendor
                   and launch.get("started", launch.get("start")) <= datetime.fromisoformat(event["utc"]).timestamp()*1000 < end}
        checks[vendor+".discovered"] = {"initialize","tools/list"} <= methods
        checks[vendor+".mcp"] = valid and called(events, vendor, value, timestamp, end)
        file = FIXTURE / (vendor+".cjs")
        original = subprocess.check_output(["git", "-C", str(FIXTURE), "show", "HEAD:"+file.name], text=True)
        checks[vendor+".edit"] = (original.rstrip("\n") == 'module.exports = "initial";' and valid and file.resolve() == file and
                                  timestamp <= file.stat().st_mtime*1000 < end and
                                  file.read_text().rstrip("\n") == f'module.exports = "m1-{vendor}-verified";')
        proof = Path(str(first)+".proof")
        result = read(proof) if proof.exists() else {}
        checks[vendor+".reply"] = (valid and result.get("turn")==1 and result.get("pid")==launch["pid"] and
                                   all(result.get(k) for k in ("idle","promptVisible","verification","knowledge")))
        if vendor == "claude":
            checks["gatewayPeer"] = valid and any(timestamp <= e["epoch"] < min(end, timestamp+120000)
                and e["GatewayPeerMatches"] and e["FixtureClaudeProcesses"] == 1 for e in records(ROOT/"peers.jsonl"))
        if before:
            second = RUN / (vendor+"-2.json")
            proof = Path(str(second)+".proof")
            reply = read(proof) if proof.exists() else {}
            checks[vendor+".continuity"] = (second.exists() and read(second)["time"] >= start
                and read(second)["pid"] == pid and reply.get("pid")==pid and reply.get("turn")==2
                and all(reply.get(k) for k in ("idle","prior","promptVisible","recalled")))
    print(json.dumps({"utc":datetime.now(timezone.utc).isoformat(),"stage":stage, "launcher":pid,"main":main["id"],"host":host,"versions":{v:versions.get(v) for v in VENDORS.values()},
                      "checks":checks}, indent=2))
    if not all(checks.values()):
        return 1
    if stage == "before":
        with BASE.open("x") as target:
            json.dump(dict(pid=pid,main=main["id"],host=host,start=start,layout=layout,record=hashlib.sha256(value.encode()).hexdigest()),target)
    return 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("stage", choices=["status", "before", "after"])
    try:
        sys.exit(inspect(parser.parse_args().stage))
    except (OSError, ValueError, IndexError, KeyError, sqlite3.Error, StopIteration, subprocess.SubprocessError) as exc:
        print("Incomplete evidence:", type(exc).__name__, file=sys.stderr)
        sys.exit(2)
