# M1 packaged foundation observations

These checks used the approved Crystal.exe with the foundation overlay and isolated test profiles. No production workspace was opened.

- Approved EXE SHA-256 `39B14A08F09302266335AEEC9DE64754C48080336B2174A6DDC5E06F90CE1501`. The overlay stages product gallery configuration, the registry verifier and the first-party extension. The branding and native executable were reused.
- Crystal’s default-path observation created `%APPDATA%/Crystal/User` and `~/.crystal/extensions`. The existing VS Code settings fingerprint matched before and after. Both isolated profiles maintained independent settings and extension inventories. The diagnostics profile's line number setting applied after restart.
- Product IDs observed in the package included application ID `crystal`, AppUserModelID `CrystalIDE.Crystal`, URI scheme `crystal`, mutex `crystal-ide` and registry value `CrystalIDE`. Both installer IDs and shared data folder also differ from the pinned upstream product.
- The Diagnostics Output channel reported app `Crystal`, version `1.151.1`, scheme `crystal`, `trusted: false`, and one folder. The extension host recorded activation of `crystal.crystal-foundation` on `onCommand:crystal.diagnostics`.
- The live gallery UI listed `DavidAnson.vscode-markdownlint` 0.63.1. The first attempt failed because the packaged signer module was absent. After the overlay added the Open VSX adapter, the packaged CLI logged `Success. Executed: true`, installed 0.63.1 and listed the exact version. The extension host activated on `onLanguage:markdown`. Problems showed MD001 for heading h1 followed by h3 in the fixture. After removal, the CLI list omitted the package and Problems showed no diagnostics following restart. A separate probe against the packaged verifier accepted the genuine signature and rejected a wrong one. The official Open VSX CLI had also verified the same example VSIX. [Registry listing](https://open-vsx.org/extension/DavidAnson/vscode-markdownlint/0.63.1)
- The diagnostics profile's initial process exited and a new process reopened. Both split editors restored the same Markdown fixture and the secondary sidebar reappeared. The new editor saved the line `M1 editor save probe.` into that fixture.
- After the user trusted the fixture through Workspace Trust, Source Control showed `main*`, five changes and two commits. The working-tree comparison showed the added line `// Saved through the Crystal M1 editor.` at line 3. No staging or commit was required.
- F5 started `Crystal M1 debugger` in the integrated terminal. The debugger reported `reason entry` at `smoke.cjs:1`, then `reason step` at line 2 after F10. F5 continued to `crystal-m1-smoke` and the shell prompt returned. The terminal was opened by the native launch configuration.
- A fresh launch of the packaged fixture loaded the foundation overlay. Diagnostics reported `trusted: true`, `folderCount: 1`, and active Git, Claude Code and Antigravity extensions. The debugger was inactive in the fresh process. Extension activation alone does not establish a model response.
- `scripts/verify-foundation-assets.ps1` matched the upstream notices, the approved EXE and native dependencies. Valid Authenticode was observed for OpenConsole, ConPTY and VC runtime. The original and packaged Inno updater both report `NotSigned`. The unsigned setup program was left uninstalled.

The public registry verification, package install and the known-invalid-signature test used no agent-provider quota. Raw audit data remains local.

## Live M1 gate on 2026-12-24

[Final assertions](checks.json) · [Regression procedure](../../TEST_PLAN.md)

The fixture ran on the approved package with separate profile paths. The diagnostics command and host logs confirmed both official extensions active. A UI Automation draft did not enable the Claude submit button. It was cleared without submission. Playwright Electron used visible vendor controls for four submissions in total. The user handled the Claude MCP approval. No model output was supplied by the test harness.

| Extension | First turn | After full restart |
| --- | --- | --- |
| Claude Code 2.1.358 | One successful probe call at 10:36:29 UTC. Changed only the assigned export from `initial` to `m1-claude-verified`. The isolated client had established connections to the configured gateway address and port during the turn. | The original conversation was visible. The new reply contained its exact marker with the prefix `[N]`. |
| Google Antigravity 1.14.0 | One successful probe call at 10:35:55 UTC. Changed the assigned export to `m1-antigravity-verified`. | Opening the Antigravity tab restored the original conversation. The new reply contained its exact marker. |

Both replies matched the same random verification value, decision, summary and source. The second question contained no marker. Each client logged exactly one successful tool call across both turns. The peer check indicates the gateway route and does not inspect encrypted traffic or prove provider billing.

Playwright launcher 43220 had Crystal process 25256 and extension host 8432. All three exited. Launcher 50988 started Crystal process 19592 and host 16164. The isolated workspace URI matched, read-only SQLite quick checks passed, and fingerprints of the workbench sidebar position and centered editor setting matched across restart. Session evidence came separately from the visible conversations and follow-up replies. The final checker returned exit 0. The test processes were closed. A further no-send smoke of the reusable launcher opened the workbench and exited cleanly.

The fixture exercises the local stdio transport only. It does not establish M2 storage behavior or future Crystal MCP functionality.
