# Crystal M0 remediation evidence

The Code - OSS submodule remains pinned at `5333c1dd678257d8b3d71cbd683e0923ad2d3d0d`. [Initial audit evidence](M0.md)

This file records the intermediate remediation checkpoints. [Final M0 evidence](M0_FINAL.md) supersedes the runtime statuses below.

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
| T01 Windows startup | PARTIAL | Window observed at 6.59 seconds on first launch and 1.60 seconds after relaunch. Editor save, restart, and integrated PowerShell on the fixture passed. Git provider startup encountered a lost empty environment value and needs a rerun after the launch fix. |
| T02 Extension activation and third-party control | PARTIAL | Both official extensions and EditorConfig installed and activated in extension-host logs. Vendor sessions worked. The EditorConfig three-space behavior still needs a UI check. |
| T03 Claude task, filesystem change, restart continuity | PARTIAL | A real authenticated session used Read and Edit, and changed only the return value to `verified-by-claude`. Conversation continuity remains open. |
| T04 Antigravity task, filesystem change, restart continuity | PARTIAL | A real authenticated Gemini session read `initial`, changed only the return value to `verified-by-antigravity`, and reported the edit. Conversation continuity remains open. |
| T05 Shared MCP with actual model calls | PARTIAL | Both clients initialized and listed the probe. Antigravity logged an invocation and its model output matched the persisted value, decision ID, and summary. Claude issued a tool-use block but its server logged no call before the billing prompt. |
| T06 Workbench layout | PARTIAL | Native `Move To → Secondary Side Bar` relocated Antigravity. The Claude conversation, text editor, and integrated terminal were available in the arranged workbench. Full restart restoration remains open. |
| T07 Public command behavior and existing gateway | PARTIAL | Native Claude and Antigravity session creation, vendor permission UI, and MCP discovery were exercised. The Claude gateway check passed. Additional commands and session resumption remain open. |
| T08–T17 Product and release tests | NOT VERIFIED | Product implementation and candidate verification are later milestones. |

[Microsoft bootstrapper and command-line reference](https://learn.microsoft.com/en-us/visualstudio/install/use-command-line-parameters-to-install-visual-studio?view=visualstudio) · [Code - OSS Windows prerequisites](https://github.com/microsoft/vscode/wiki/How-to-Contribute#prerequisites)

## Baseline after installation

Start a fresh PowerShell process in `D:\Crystal` and run `rtk proxy pwsh -NoProfile -File evidence/m0-build.ps1`. It checks the source pin and exact native components, then runs the frozen install and sequential compile tasks. The logs, exit codes, wall-clock duration, and sampled peak process-tree working set go under `.crystal-local/baseline-<timestamp>`. The sampled working set can double-count shared pages and miss brief peaks between samples. Capture actual desktop startup and extension-host evidence using the isolated profile in [the initial evidence](M0.md).

After the baseline compiles, run `rtk proxy pwsh -NoProfile -File evidence/m0-desktop.ps1 -Mode launch`. It invokes upstream prelaunch, then opens only the disposable Git workspace using the audit user-data and extension directories. The runner records elapsed time from process launch until a window is observed. Close the baseline window before running the same script with `-Mode install-extensions`. EditorConfig `0.18.2` was acquired from its verified Open VSX namespace as the T02 control. Its registry SHA-256 is `cbc0370ff204bc16d84a3ee6830536fc04355856fa0e895ab064e1a03cfcb84a`. A fixture rule expects three spaces in a JavaScript editor as a functional activation check. [EditorConfig package metadata](https://open-vsx.org/api/EditorConfig/EditorConfig/0.18.2)

The startup measurements and CLI output are under `.crystal-local/desktop-evidence`. The user approved both workbench and Claude folder trust. The launcher isolates Claude session state and inherits the existing gateway and model selections for its requests.

## Live observations

- In the extension-host log for `20261224T151840`, EditorConfig activated at 15:18:45.416 local time, Claude Code at 15:21:27.135, and Google Antigravity at 15:21:27.283. Google's local agent hub reported READY.
- The disposable Git baseline was `581b22b`. The live agent diff contains a single removed line and a single added line in each of `claude.mjs` and `antigravity.mjs`. No other tracked fixture file changed.
- Claude's session ID starts `308d5249` and the readable local transcript contains `Read`, `Edit`, and `mcp__crystal_m0__read_crystal_fixture` tool-use blocks. In the UI, Claude attributed requests to the existing gateway. The independent peer check matched that gateway in all eight samples while the request was active. The local JSON evidence records PID and match counts without the hostname, addresses, or auth data.
- Antigravity's conversation ID starts `2b225939`. At 08:26:25 UTC its server log recorded the actual tool call. Antigravity reported verification value `f4d1176517f8b778002734a25d5bc9d6`, decision `M0-FIXTURE-001`, and “Validate the upstream desktop and official agent clients before product work.” All three matched the stored fixture. Claude's log had initialization and discovery only. The classifier billing notice paused it before execution.
- The Git extension log reported `missing config value GIT_CONFIG_VALUE_0` in the launched app. The launcher now serializes the same inherited Git entries in process-scoped `GIT_CONFIG_PARAMETERS`. Before and after `git config --list` matched exactly in the local validation. The updated launch still needs the workbench check.
- The user stopped Computer Use with Escape after Antigravity moved to the Secondary Side Bar. No further app input ran. The pending billing decision, restart, and follow-up tests remain in [the handoff](../HANDOFF.md).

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
