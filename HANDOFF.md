# Crystal handoff

## Current checkpoint

- **Milestone** M1 partially verified. The approved Crystal.exe has verified editor, layout, registry, first-party diagnostics and isolated storage behavior.
- **Crystal revision** Branch `m1-branding`, based on `m0-final`. The evidence checkpoint for the completed M1 checks is `m1-foundation-partial`. The M0 baseline remains on `main`.
- **Upstream revision** Code - OSS `1.151.1` at `5333c1dd678257d8b3d71cbd683e0923ad2d3d0d` in `upstream/code-oss`.
- **Completed** M0-01 through M0-08, including T01–T07 on the pinned baseline. See [TASKS.md](TASKS.md) for acceptance evidence.
- **Pending** User-operated fixture-only Workspace Trust, integrated terminal, Git/Source Control, debugger, and live vendor tasks, Claude gateway, shared MCP and vendor session continuity. [M1 verification](M1_REPORT.md)

## Decisions and current results

Track stable upstream with a submodule. Keep Crystal identity and future product changes in the parent repository. Start Project Intelligence with local SQLite and source provenance. Probe shared MCP and supported vendor integration on the pinned executable before committing to orchestration or layout features.

On M0 Code - OSS, both official extensions activated and made exact one-line fixture edits. Claude used the existing gateway, and both agents independently invoked the shared MCP probe. The restarted process restored both original conversations and both agents returned their original markers on new requests. M1 has verified installed vendor versions and the launcher setup. It still needs its own live evidence. Auto billing compatibility and manual approval behavior remain unverified.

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

Use the existing packaged `Crystal.exe` and the isolated `.crystal-local/m1-runtime/user-data` profile. The Workspace Trust editor is open for `.crystal-local/m1-runtime/fixture`. The user needs to select **Trust** for exactly that folder. Then open the integrated terminal, inspect the Git diff in Source Control and run **Crystal M1 debugger** with the stop-on-entry fixture.

Once an explicit model budget is available, ask each official extension to make one exact change to its assigned fixture file and invoke the shared `crystal_m1` tool. Verify both on disk, match the returned probe values, and correlate a real Claude request to the existing gateway without recording secrets. Exit Crystal, confirm the old process exits and reopen both sessions by supported UI. If budget allows, ask each to recall its original marker without repeating it. Record the verdict in the [M1 report](M1_REPORT.md) and create the final checkpoint after the remaining gates pass.

Use [M2 plan](M2_PLAN.md) after M1 closes. The Open VSX verifier, first-party extension and gallery configuration can be reapplied to the same approved build with `rtk proxy node scripts/foundation-overlay.mjs`.
