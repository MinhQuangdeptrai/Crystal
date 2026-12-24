# Crystal handoff

## Current checkpoint

- **Milestone** [M4 workspace implementation](M4_REPORT.md) and scoped T06 PASS. [M3](M3_REPORT.md) remains PARTIAL. The existing package has Crystal Foundation 0.4.0. The executable and installer were not rebuilt.
- **Crystal revision** Branch `m4-workspace`, checkpoint `m4-workspace-verified`, from `m3-explicit` at `3b8fdb6`. Previous checkpoints include `m3-reliability`, `m3-partial`, `m2-final` and `m1-final`. The M0 baseline remains on `main`.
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

Review [workspace evidence](evidence/m4/workbench.json) before M5. The fixture closed in Developer Mode. Use the status bar or **Crystal: Vibe Mode**. Reload any pre-existing workbench window to pick up the staged extension. In this package Claude uses the secondary view. Open Antigravity or Claude Sessions from the primary Crystal view. Reopen Crystal from the activity bar. The installer predates these changes.

Initial tests found restoration timing and an offscreen composer. The revised gate verifies both native view bounds across the run. A check looking for a diff after cancelling web preview timed out. Focus the changed file before review or choose it in Source Control. Git diff and preview passed independently. Test interruption mid-switch separately. Exact restoration of arbitrary custom sidebar placements is outside the editor geometry snapshot.

The user authorized M4 after the [explicit integration gate](evidence/m3/explicit.json), now PASS. Two approved Claude prompts were spent. Both returned exact reviewed decisions and filenames. No further sends authorized. The isolated workbench was closed, the grant and synthetic files removed and the original project configuration verified.

Use **Read-only MCP only** or **Crystal Brain → Preview Task Context for Manual Sharing**. Review the exact payload, copy only if suitable and paste in the official composer. Clipboard transfer and use after paste passed for Claude. Antigravity retrieved both values through MCP with a pre-existing GEMINI.md preserved. Automatic delivery remains experimental. Do not repeat Claude hook trials. The Inspector's M3 counts are historical.

Before release, obtain a separate budget for T05 explicit MCP requests to both clients with a fresh random decision before and after restart. Use the real tool receipts, exact answers and provenance. T15 still requires separate authorized sessions with a user approval and rejection. No Manager or Swarm work.

M2 used no model turns. The M1 budget is exhausted. Do not submit further agent turns without new authorization. Use the [efficient regression procedure](TEST_PLAN.md) and [sanitized final checks](evidence/m1/checks.json). Playwright returned a launcher PID on Windows. The verifier follows it to the real package and extension host. UI Automation alone left the Claude send button disabled. Playwright text input worked. If a vendor changes its UI, require a unique composer or use manual submission. Taskbar appearance remains unverified.

Use [M2 reproduction steps](M2_REPORT.md) for regression. SQLite crash rollback passed. Irrecoverable disk corruption requires restoring a backup. If a project changes outside a watcher, use Refresh Project Index. Entry-point names and lightweight parsers are heuristic. Under had existing changes and was benchmarked in place with edits restricted to a disposable snapshot. The Crystal query for runtime session continuity missed the top five.

The Open VSX verifier, first-party extension and gallery configuration can be reapplied to the same approved build with `rtk proxy node scripts/foundation-overlay.mjs`.
