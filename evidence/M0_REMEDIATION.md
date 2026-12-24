# Crystal M0 remediation evidence

The Code - OSS submodule remains pinned at `5333c1dd678257d8b3d71cbd683e0923ad2d3d0d`. [Initial audit evidence](M0.md)

| Check | Status | Evidence |
| --- | --- | --- |
| Installer source and signature | PASS | Downloaded the Microsoft Visual Studio 2026 Stable Build Tools bootstrapper. File version `18.13.12514.329`, SHA-256 `DEA6CEB162ACFEBEC31D8E3B64F9E6B03DD7383CC43352061EA8D55217A71129`, Authenticode valid, signer Microsoft Corporation. |
| Elevated installation | PASS | The runner blocked elevation. The user's elevated Windows setup completed with exit code 0. Visual Studio Build Tools instance `18.13.12514.329` reports complete, launchable, and no reboot required. |
| C++ and SDK component verification | PASS | The baseline runner verified all six workload/component IDs and the x64 tool paths and Spectre libraries. MSVC `14.52.37025`, x64 MSBuild, and Windows SDK `10.0.26100.0` were detected in a fresh x64 developer environment. |
| Node, pnpm, Python and node-gyp preflight | PASS | Node 24.22.3 and pnpm 12.26.0 match the source pins. Python 3.14.10 ran the vendored GYP help command. The bundled node-gyp 12.4.0 recognizes Visual Studio 18 as 2026. Native compilation is a separate test. |
| Baseline measurement script syntax and preflight | PASS | [m0-build.ps1](m0-build.ps1) executed against the unchanged source in `.crystal-local/baseline-20261224-150732` and passed its native preflight. A first automatic check before setup finished correctly stopped at the incomplete-instance guard. |
| First frozen install after Build Tools setup | FAIL | Upstream preinstall passed. A native dependency could not resolve `node-gyp` and exited 1 at 176.60 seconds. The sampled peak process-tree working set was 1,102,110,720 bytes. The runner now adds the pinned Node distribution's bundled node-gyp command directory to `PATH`. |
| Frozen install after PATH recovery | PASS | Exit 0 after 174.08 seconds in `.crystal-local/baseline-20261224-151052`. Sampled peak process-tree working set was 2,051,358,720 bytes. The retry reused the pinned lockfile and package cache. |
| Baseline compile | PASS | Client exit 0 in 158.01 seconds at a sampled peak of 6,974,955,520 bytes. Bundled Copilot exit 0 in 9.15 seconds at a sampled peak of 1,601,187,840 bytes. Upstream SHA and tree stayed unchanged. |
| Read-only MCP protocol check | PASS | The subprocess negotiated `2025-11-25`, listed its tool, returned the persisted random value and decision record, and rejected invalid arguments. Protocol-check events were logged separately from live extension evidence. |
| T01 Windows startup | PARTIAL | Real pinned desktop window observed at 6.59 seconds on first launch and 1.60 seconds after closing and relaunching. The editor saved a disposable file and reopened it after restart. Source Control reported its providers disabled in Restricted Mode. Terminal and working Source Control remain open until trust is granted. |
| T02 Extension activation and third-party control | PARTIAL | Pinned CLI installed and listed all three VSIX versions. The isolated workbench remains in Restricted Mode. Vendor activation and the EditorConfig fixture behavior still require verification. |
| T03 Claude task, filesystem change, restart continuity | NOT VERIFIED | Disposable fixture ready. Awaiting live extension UI. |
| T04 Antigravity task, filesystem change, restart continuity | NOT VERIFIED | Disposable fixture ready. Awaiting live extension UI. |
| T05 Shared MCP with actual model calls | NOT VERIFIED | The local protocol check supplies no agent evidence. Independent discovery, tool calls, and matching output are still required. |
| T06 Workbench layout | NOT VERIFIED | View moves, restart restoration, and editor and terminal observations pending. |
| T07 Public command behavior and existing gateway | NOT VERIFIED | Awaiting real extension sessions and an observed request via the existing gateway. |
| T08–T17 Product and release tests | NOT VERIFIED | Product implementation and candidate verification are later milestones. |

[Microsoft bootstrapper and command-line reference](https://learn.microsoft.com/en-us/visualstudio/install/use-command-line-parameters-to-install-visual-studio?view=visualstudio) · [Code - OSS Windows prerequisites](https://github.com/microsoft/vscode/wiki/How-to-Contribute#prerequisites)

## Baseline after installation

Start a fresh PowerShell process in `D:\Crystal` and run `rtk proxy pwsh -NoProfile -File evidence/m0-build.ps1`. It checks the source pin and exact native components, then runs the frozen install and sequential compile tasks. The logs, exit codes, wall-clock duration, and sampled peak process-tree working set go under `.crystal-local/baseline-<timestamp>`. The sampled working set can double-count shared pages and miss brief peaks between samples. Capture actual desktop startup and extension-host evidence using the isolated profile in [the initial evidence](M0.md).

After the baseline compiles, run `rtk proxy pwsh -NoProfile -File evidence/m0-desktop.ps1 -Mode launch`. It invokes upstream prelaunch, then opens only the disposable Git workspace using the audit user-data and extension directories. The runner records elapsed time from process launch until a window is observed. Close the baseline window before running the same script with `-Mode install-extensions`. EditorConfig `0.18.2` was acquired from its verified Open VSX namespace as the T02 control. Its registry SHA-256 is `cbc0370ff204bc16d84a3ee6830536fc04355856fa0e895ab064e1a03cfcb84a`. A fixture rule expects three spaces in a JavaScript editor as a functional activation check. [EditorConfig package metadata](https://open-vsx.org/api/EditorConfig/EditorConfig/0.18.2)

The startup measurements and CLI output are under `.crystal-local/desktop-evidence`. The live window remains open on the fixture. The user has been asked to approve trust for that folder through the normal workbench UI. The audit verified that the inherited Claude gateway URL and token match the existing Claude configuration without logging either value. The launcher isolates Claude session state and inherits the existing gateway and model selections for the real-request test.

## Shared probe and fixture

[m0-probe.py](m0-probe.py) uses local stdio and reads a single immutable fixture file outside the agents' disposable workspace. Separate client processes serve the same record with labeled invocation logs. The live verification value was generated locally and excluded from the protocol check and prompts. If a vendor requires a different transport or a single physical server process, verify that as a separate compatibility requirement.

Use the absolute Python executable returned by `uv python find 3.14 --no-project --no-python-downloads`. Configure the named probe in each extension through its supported configuration mechanism with the following arguments. Replace the client label for Antigravity. Keep credentials and global vendor settings out of the probe.

```text
D:\Crystal\evidence\m0-probe.py
--state D:\Crystal\.crystal-local\mcp-probe\live-state.json
--client claude
--logs D:\Crystal\.crystal-local\mcp-probe\live-logs
```

In `.crystal-local/live-fixture`, ask each model to inspect its own `claude.mjs` or `antigravity.mjs` and change only the function return value from `initial` to `verified-by-claude` or `verified-by-antigravity`. Check the file on disk against the disposable Git baseline. Record a distinct harmless conversation marker with each agent, fully restart the isolated application, resume the original session, and verify recall of the marker from the original conversation.

In each official extension, separately prompt the model to call the MCP tool `read_crystal_fixture` and report the verification value, decision ID, and summary. Compare the responses with the local fixture and correlate independent initialize, discovery, and call logs. Save sanitized output from each live model without including gateway credentials. [MCP stdio specification](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)
