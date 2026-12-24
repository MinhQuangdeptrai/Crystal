# Crystal M0 remediation evidence

The Code - OSS submodule remains pinned at `5333c1dd678257d8b3d71cbd683e0923ad2d3d0d`. [Initial audit evidence](M0.md)

| Check | Status | Evidence |
| --- | --- | --- |
| Installer source and signature | PASS | Downloaded the Microsoft Visual Studio 2026 Stable Build Tools bootstrapper. File version `18.13.12514.329`, SHA-256 `DEA6CEB162ACFEBEC31D8E3B64F9E6B03DD7383CC43352061EA8D55217A71129`, Authenticode valid, signer Microsoft Corporation. |
| Administrator launch from the task runner | FAIL | The runner rejected the elevated process before launch. The signed bootstrapper and user-run launcher are staged in `.crystal-local/vs-setup/`. The launcher records the installer exit code. |
| C++ and SDK component verification | NOT VERIFIED | The expected x64 workload, SDK 26100, Spectre runtime libraries, ATL, and MFC are in the install selection. Verify installed component IDs and files after approval. |
| Node, pnpm, Python and node-gyp preflight | PASS | Node 24.22.3 and pnpm 12.26.0 match the source pins. Python 3.14.10 ran the vendored GYP help command. The bundled node-gyp 12.4.0 recognizes Visual Studio 18 as 2026. Native compilation is a separate test. |
| Baseline measurement script syntax | PASS | PowerShell parser accepted [m0-build.ps1](m0-build.ps1). Actual install, memory and duration measurement, compile, and startup remain pending. |
| Read-only MCP protocol check | PASS | The subprocess negotiated `2025-11-25`, listed its tool, returned the persisted random value and decision record, and rejected invalid arguments. Protocol-check events were logged separately from live extension evidence. |
| T01 Windows startup | NOT VERIFIED | Baseline compilation and the isolated desktop launch are pending. The historical frozen install remains FAIL. |
| T02 Extension activation and third-party control | NOT VERIFIED | Cached VSIX files are ready. Installation and host logs must come from the isolated pinned build. |
| T03 Claude task, filesystem change, restart continuity | NOT VERIFIED | Disposable fixture ready. Awaiting live extension UI. |
| T04 Antigravity task, filesystem change, restart continuity | NOT VERIFIED | Disposable fixture ready. Awaiting live extension UI. |
| T05 Shared MCP with actual model calls | NOT VERIFIED | The local protocol check supplies no agent evidence. Independent discovery, tool calls, and matching output are still required. |
| T06 Workbench layout | NOT VERIFIED | View moves, restart restoration, and editor and terminal observations pending. |
| T07 Public command behavior and existing gateway | NOT VERIFIED | Awaiting real extension sessions and an observed request via the existing gateway. |
| T08–T17 Product and release tests | NOT VERIFIED | Product implementation and candidate verification are later milestones. |

[Microsoft bootstrapper and command-line reference](https://learn.microsoft.com/en-us/visualstudio/install/use-command-line-parameters-to-install-visual-studio?view=visualstudio) · [Code - OSS Windows prerequisites](https://github.com/microsoft/vscode/wiki/How-to-Contribute#prerequisites)

## Baseline after installation

Start a fresh PowerShell process in `D:\Crystal` and run `rtk proxy pwsh -NoProfile -File evidence/m0-build.ps1`. It checks the source pin and exact native components, then runs the frozen install and sequential compile tasks. The logs, exit codes, wall-clock duration, and sampled peak process-tree working set go under `.crystal-local/baseline-<timestamp>`. The sampled working set can double-count shared pages and miss brief peaks between samples. Capture actual desktop startup and extension-host evidence using the isolated profile in [the initial evidence](M0.md).

## Shared probe and fixture

[m0-probe.py](m0-probe.py) uses local stdio and reads a single immutable fixture file outside the agents' disposable workspace. Separate client processes serve the same record with labeled invocation logs. The live verification value was generated locally and excluded from the protocol check and prompts. If a vendor requires a different transport or a single physical server process, verify that as a separate compatibility requirement.

Use the absolute Python executable returned by `uv python find 3.14 --no-project --no-python-downloads`. Configure the named probe in each extension through its supported configuration mechanism with the following arguments. Replace the client label for Antigravity. Keep credentials and global vendor settings out of the probe.

```text
D:\Crystal\evidence\m0-probe.py
--state D:\Crystal\.crystal-local\mcp-probe\live-state.json
--client claude
--logs D:\Crystal\.crystal-local\mcp-probe\live-logs
```

In `.crystal-local/live-fixture`, ask each model to inspect its own `claude.txt` or `antigravity.txt` and change only `initial` to `verified-by-claude` or `verified-by-antigravity`. Check the file on disk. Record a distinct harmless conversation marker with each agent, fully restart the isolated application, resume the original session, and verify recall of the marker from the original conversation.

In each official extension, separately prompt the model to call the MCP tool `read_crystal_fixture` and report the verification value, decision ID, and summary. Compare the responses with the local fixture and correlate independent initialize, discovery, and call logs. Save sanitized output from each live model without including gateway credentials. [MCP stdio specification](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)
