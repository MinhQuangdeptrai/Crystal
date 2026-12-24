# Crystal handoff

## Current checkpoint

- **Milestone** M1 foundation in progress. The Crystal branding candidate has been built and inspected.
- **Crystal revision** Branch `m1-branding`, based on the `m0-final` checkpoint. The M0 baseline remains on `main`.
- **Upstream revision** Code - OSS `1.151.1` at `5333c1dd678257d8b3d71cbd683e0923ad2d3d0d` in `upstream/code-oss`.
- **Completed** M0-01 through M0-08, including T01–T07 on the pinned baseline. See [TASKS.md](TASKS.md) for acceptance evidence.
- **Pending** Remaining Windows foundation smoke scenarios in [M1 verification](M1_REPORT.md).

## Decisions and current results

Track stable upstream with a submodule. Keep Crystal identity and future product changes in the parent repository. Start Project Intelligence with local SQLite and source provenance. Probe shared MCP and supported vendor integration on the pinned executable before committing to orchestration or layout features.

Both official extensions activated and made exact one-line fixture edits. Claude used the existing gateway, and both agents independently invoked the shared MCP probe and returned an exact fixture match. After the old desktop process exited, the new process restored the customized layout, terminal, and both conversations. Both agents returned their original markers from new requests. Source Control reopened the fixture and EditorConfig applied three-space indentation. Claude's prior Auto notice did not recur on the resumed MCP call. Auto remained selected and future classifier billing compatibility and manual approval behavior remain unverified.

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

Use the packaged `D:\Crystal\.crystal-local\VSCode-win32-x64\Crystal.exe` and the existing isolated Crystal profile. Enable the requested fixture-only Workspace Trust through the normal workbench UI. Continue the terminal, Git, debugger, and live official-extension smoke tests without rebuilding the candidate. The [branding directory](branding/README.md) maps the assets to the staging worktree. [M1 plan](M1_PLAN.md) · [M1 verification](M1_REPORT.md)
