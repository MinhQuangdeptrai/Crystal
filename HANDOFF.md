# Crystal handoff

## Current checkpoint

- **Milestone** M2 local Brain and MCP retrieval verified. The approved Crystal.exe has verified Workspace Trust, editor, Git/Source Control, integrated terminal, debugger, layout, registry, first-party diagnostics and isolated storage behavior.
- **Crystal revision** Branch `m2-brain` from `m1-final`, implementation `0901da6`, verified checkpoint `m2-final`. The final M1 checkpoint is `m1-final`. The earlier `m1-foundation-partial` tag remains historical. The M0 baseline remains on `main`.
- **Upstream revision** Code - OSS `1.151.1` at `5333c1dd678257d8b3d71cbd683e0923ad2d3d0d` in `upstream/code-oss`.
- **Completed** M0-01 through M0-08, including T01–T07 on the pinned baseline. See [TASKS.md](TASKS.md) for acceptance evidence.
- **Completed** M1-01 including real vendor tasks, Claude gateway, shared MCP and session continuity. [M1 verification](M1_REPORT.md)

- **Completed** M2-01. Native tree, persistent branch-scoped store, reviewed memory, nine read-only MCP tools, two clients and benchmarks. [M2 report](M2_REPORT.md) · [Usage](extensions/crystal-foundation/BRAIN.md)

## Decisions and current results

Track stable upstream with a submodule. Keep Crystal identity and future product changes in the parent repository. The local index and memory use SQLite with explicit provenance. The working package uses the same M1 executable and a refreshed built-in extension. Do not repackage the IDE for isolated extension changes.

On M0 Code - OSS, both official extensions activated and made exact one-line fixture edits. Claude used the existing gateway, and both agents independently invoked the shared MCP probe. The restarted process restored both original conversations and both agents returned their original markers on new requests. The packaged M1 repeated both live workflows with two GUI submissions per vendor. The user approved the Claude MCP request. Auto billing compatibility and additional permission modes were outside this gate.

| Path | Purpose |
| --- | --- |
| [M0_REPORT.md](M0_REPORT.md) | Audit status and critical gates |
| [evidence/M0.md](evidence/M0.md) | Build environment, exact commands, logs, and package hashes |
| [evidence/M0_FINAL.md](evidence/M0_FINAL.md) | Final T01–T07 matrix and sanitized live evidence |
| [upstream/code-oss/build/npm/preinstall.ts](upstream/code-oss/build/npm/preinstall.ts) | Pinned prerequisite code |
| [upstream/code-oss/product.json](upstream/code-oss/product.json) | Upstream product configuration boundary |
| [upstream/code-oss/scripts/code.bat](upstream/code-oss/scripts/code.bat) | Upstream Windows runner |
| [TEST_PLAN.md](TEST_PLAN.md) | Runtime, integration, and packaging verification |

## Next action

Review the [M3 plan](M3_PLAN.md) before implementation. Start from `m2-final`. M2 stops at a working local MCP boundary. No automatic vendor delivery, Manager or Swarm is implemented. Verify the private per-window configuration with each real client under new authorization. Never publish the pipe identifier or commit it to a workspace. Keep the approved branding unchanged. The unsigned installer remains for development only.

M2 used no model turns. The M1 budget is exhausted. Do not submit further agent turns without new authorization. Use the [efficient regression procedure](TEST_PLAN.md) and [sanitized final checks](evidence/m1/checks.json). Playwright returned a launcher PID on Windows. The verifier follows it to the real package and extension host. UI Automation alone left the Claude send button disabled. Playwright text input worked. If a vendor changes its UI, require a unique composer or use manual submission. Taskbar appearance remains unverified.

Use [M2 reproduction steps](M2_REPORT.md) for regression. SQLite crash rollback passed. Irrecoverable disk corruption requires restoring a backup. If a project changes outside a watcher, use Refresh Project Index. Entry-point names and lightweight parsers are heuristic. Under had existing changes and was benchmarked in place with edits restricted to a disposable snapshot. The Crystal query for runtime session continuity missed the top five.

The Open VSX verifier, first-party extension and gallery configuration can be reapplied to the same approved build with `rtk proxy node scripts/foundation-overlay.mjs`.
