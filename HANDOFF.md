# Crystal handoff

## Current checkpoint

- **Milestone** M0, environment and compatibility audit. Verdict **HOLD**.
- **Crystal revision** `m0-desktop-audit` on `main`. Earlier checkpoints are tagged `m0-bootstrap-audit` and `m0-remediation`.
- **Upstream revision** Code - OSS `1.151.1` at `5333c1dd678257d8b3d71cbd683e0923ad2d3d0d` in `upstream/code-oss`.
- **Completed** M0-01, M0-02, M0-04, and M0-08. Verified the installed x64 native toolchain and cached the official VSIX files from Open VSX.
- **Pending** M0-03, M0-05, M0-06, and M0-07. See [TASKS.md](TASKS.md) for acceptance evidence.

## Decisions and current results

Track stable upstream with a submodule. Keep Crystal identity and future product changes in the parent repository. Start Project Intelligence with local SQLite and source provenance. Probe shared MCP and supported vendor integration on the pinned executable before committing to orchestration or layout features.

The native toolchain, frozen install, client compile, and bundled Copilot compile passed. The isolated Code - OSS workbench saved and reopened the fixture file. Both official VSIX files and EditorConfig are installed. The restarted window is open in Restricted Mode for the disposable Git fixture. Build metrics are in `.crystal-local/baseline-20261224-151052`, and startup and CLI logs are in `.crystal-local/desktop-evidence`.

| Path | Purpose |
| --- | --- |
| [M0_REPORT.md](M0_REPORT.md) | Audit status and critical gates |
| [evidence/M0.md](evidence/M0.md) | Build environment, exact commands, logs, and package hashes |
| [upstream/code-oss/build/npm/preinstall.ts](upstream/code-oss/build/npm/preinstall.ts) | Pinned prerequisite code |
| [upstream/code-oss/product.json](upstream/code-oss/product.json) | Upstream product configuration boundary |
| [upstream/code-oss/scripts/code.bat](upstream/code-oss/scripts/code.bat) | Upstream Windows runner |
| [TEST_PLAN.md](TEST_PLAN.md) | Runtime, integration, and packaging verification |

## Next action

Continue from the open isolated window after the user approves Workspace Trust for the disposable `.crystal-local/live-fixture` folder. Finish the terminal and Source Control checks, verify extension activation, and execute the real-agent, MCP, gateway, and layout tests. Use [the desktop runner](evidence/m0-desktop.ps1) for a full restart when checking continuity. [Remediation evidence](evidence/M0_REMEDIATION.md)
