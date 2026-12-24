# Crystal handoff

## Current checkpoint

- **Milestone** M0, environment and compatibility audit. Verdict **HOLD**.
- **Crystal revision** `m0-live-audit` on `main`. Earlier desktop and remediation checkpoints remain tagged.
- **Upstream revision** Code - OSS `1.151.1` at `5333c1dd678257d8b3d71cbd683e0923ad2d3d0d` in `upstream/code-oss`.
- **Completed** M0-01, M0-02, M0-04, and M0-08. Verified the installed x64 native toolchain and cached the official VSIX files from Open VSX.
- **Pending** M0-03, M0-05, M0-06, and M0-07. See [TASKS.md](TASKS.md) for acceptance evidence.

## Decisions and current results

Track stable upstream with a submodule. Keep Crystal identity and future product changes in the parent repository. Start Project Intelligence with local SQLite and source provenance. Probe shared MCP and supported vendor integration on the pinned executable before committing to orchestration or layout features.

The trusted isolated workbench is open. Both official extensions activated and made exact one-line fixture edits. Claude used the existing gateway, and Antigravity completed the MCP call with an exact fixture match. Both extensions discovered the probe. Claude is paused at its Auto mode classifier billing notice. Antigravity is now in the Secondary Side Bar, the Claude conversation is open in the editor, and integrated PowerShell opened on the right fixture directory.

| Path | Purpose |
| --- | --- |
| [M0_REPORT.md](M0_REPORT.md) | Audit status and critical gates |
| [evidence/M0.md](evidence/M0.md) | Build environment, exact commands, logs, and package hashes |
| [upstream/code-oss/build/npm/preinstall.ts](upstream/code-oss/build/npm/preinstall.ts) | Pinned prerequisite code |
| [upstream/code-oss/product.json](upstream/code-oss/product.json) | Upstream product configuration boundary |
| [upstream/code-oss/scripts/code.bat](upstream/code-oss/scripts/code.bat) | Upstream Windows runner |
| [TEST_PLAN.md](TEST_PLAN.md) | Runtime, integration, and packaging verification |

## Next action

Resume Computer Use only after the user is ready. Let the user resolve Claude's billing notice, then observe its MCP call and exact value. Close the isolated app and relaunch with [the desktop runner](evidence/m0-desktop.ps1), reusing the successful build. Confirm Git Source Control opens with the preserved Git configuration and EditorConfig shows three spaces for the fixture. Verify the sidebar positions, reopen the original conversations, and ask each agent to recall its unprompted marker. The test expects `LANTERN-5042` for Claude and `PRISM-8061` for Antigravity. [Live evidence](evidence/M0_REMEDIATION.md)
