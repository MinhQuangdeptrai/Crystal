# Crystal handoff

## Current checkpoint

- **Milestone** M0, environment and compatibility audit. Verdict **HOLD**.
- **Crystal revision** `m0-remediation` on `main`. The prior bootstrap is tagged `m0-bootstrap-audit`.
- **Upstream revision** Code - OSS `1.151.1` at `5333c1dd678257d8b3d71cbd683e0923ad2d3d0d` in `upstream/code-oss`.
- **Completed** M0-01, M0-04, and M0-08. Verified and cached both official VSIX files from Open VSX. Recorded naming in [release identity](release/identity.json).
- **Pending** M0-02, M0-03, M0-05, M0-06, and M0-07. The exact state and acceptance evidence for each task are in [TASKS.md](TASKS.md).

## Decisions and current results

Track stable upstream with a submodule. Keep Crystal identity and future product changes in the parent repository. Start Project Intelligence with local SQLite and source provenance. Probe shared MCP and supported vendor integration on the pinned executable before committing to orchestration or layout features.

The last frozen dependency install used workspace-local Node `24.22.3`, native pnpm `12.26.0`, and the Node distribution's bundled node-gyp `12.4.0`. It returned exit 1 at the C/C++ toolchain check. The checkout has no compiled entry point or Electron executable. The extension findings are package and documentation evidence.

| Path | Purpose |
| --- | --- |
| [M0_REPORT.md](M0_REPORT.md) | Audit status and critical gates |
| [evidence/M0.md](evidence/M0.md) | Build environment, exact commands, logs, and package hashes |
| [upstream/code-oss/build/npm/preinstall.ts](upstream/code-oss/build/npm/preinstall.ts) | Pinned prerequisite code |
| [upstream/code-oss/product.json](upstream/code-oss/product.json) | Upstream product configuration boundary |
| [upstream/code-oss/scripts/code.bat](upstream/code-oss/scripts/code.bat) | Upstream Windows runner |
| [TEST_PLAN.md](TEST_PLAN.md) | Runtime, integration, and packaging verification |

## Next action

The Windows launcher is staged at `.crystal-local/vs-setup/install-build-tools.cmd`. The task runner rejected elevation. The user has been asked to run the launcher in an Administrator Command Prompt. After setup, read its exit code, confirm whether a restart is required, and run [the measured baseline script](evidence/m0-build.ps1) in a fresh shell. [Remediation evidence](evidence/M0_REMEDIATION.md)

Obtain an elevated installation of Visual Studio 2026 Build Tools with Desktop development with C++ and the x64 Windows SDK components specified by the upstream Windows prerequisites. Then use the exact environment and `pnpm.exe install --frozen-lockfile` command in [evidence/M0.md](evidence/M0.md), followed by sequential compilation. After successful startup, install both cached VSIX files into the isolated profile and execute T02–T07. Update this handoff and the report when the observed failure or milestone changes. [Upstream Windows prerequisites](https://github.com/microsoft/vscode/wiki/How-to-Contribute#prerequisites)
