# Crystal

Crystal is a Windows x64 AI-native IDE built on Microsoft Code - OSS (`1.151.1`). The current private development release is **Crystal 0.3 Alpha** (`Crystal.exe`), with product metadata tracked in [release/identity.json](release/identity.json) and the active portable build recorded in [release/current-candidate.json](release/current-candidate.json).

Development takes place in `D:\Crystal`, with upstream pinned as a Git submodule at `upstream/code-oss`:

```powershell
git submodule update --init --recursive
git submodule status
```

## Core capabilities

- **Workspace modes**: Switch with the status bar, Command Palette, or `Ctrl+Alt+1` (Vibe / Native Agents with full Jcode coding runtime), `Ctrl+Alt+2` (Developer Mode), and `Ctrl+Alt+3` (Embedded Arduino Mode). **Classic Chat** remains available from **Switch Workspace Mode** for Jcode Custom Providers, official Claude Code, and official Google Antigravity views.
- **Crystal Brain & Crystal MCP**: Branch- and worktree-scoped local SQLite (WAL + FTS5) project index with provenance, staleness tracking, reviewed memory, manual task-context preview, and opt-in MCP sharing for Claude Code, Google Antigravity, and Custom Provider (Jcode).
- **Local Snapshots (M9)**: Automatic baseline tracking, diff inspection, and inverse rollback for trusted single-folder projects.
- **Embedded Mode (M8)**: Dedicated Arduino Activity Bar view, managed Arduino CLI `1.6.1`, board/library managers, compilation diagnostics, bounded serial monitor/plotter, and opt-in Embedded MCP tools.
- **Usage & Browser**: Local MCP usage reporting (including Claude Code, Antigravity, and Jcode) and integrated loopback/agent browser tooling with explicit user approval.

## Current build

The private unsigned portable build is `c-44` (`.crystal-local/m7/package-c-44/Crystal.exe` and `dist/Crystal-0.3-Alpha-c-44-win32-x64-private.zip`), with `c-43`, `c-42`, `c-41`, `c-40`, `c-39`, and `c-13` preserved untouched as verified rollback baselines. Public distribution remains on hold. See [ACCEPTANCE_REPORT.md](ACCEPTANCE_REPORT.md), [KNOWN_ISSUES.md](KNOWN_ISSUES.md), and [HANDOFF.md](HANDOFF.md) before use.

[Acceptance](ACCEPTANCE_REPORT.md) · [Audit](ENGINEERING_AUDIT.md) · [Bug fixes](BUG_FIX_REPORT.md) · [Performance](PERFORMANCE_REPORT.md) · [Live GUI](LIVE_GUI_VERIFICATION.md) · [Handoff](HANDOFF.md) · [Architecture](ARCHITECTURE.md) · [Known issues](KNOWN_ISSUES.md) · [M11.1 acceptance](M11_1_RELEASE_REPORT.md) · [Test plan](TEST_PLAN.md) · [Tasks](TASKS.md) · [Roadmap](ROADMAP.md) · [Brain usage](extensions/crystal-foundation/BRAIN.md)
