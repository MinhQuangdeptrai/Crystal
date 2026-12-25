# Live GUI Verification (`Crystal 0.3 Alpha · c-40`)

Executed against the real packaged executable `D:\Crystal\.crystal-local\m7\package-c-40\Crystal.exe` in isolated disposable profiles under `.crystal-local/gui-verify/` via [scripts/live-gui-verify.cjs](scripts/live-gui-verify.cjs) and [scripts/live-gui-verify-resume.cjs](scripts/live-gui-verify-resume.cjs). No user settings in `%USERPROFILE%` were modified, and no secret values appear in logs.

## Verification matrix

| Scenario | Result | Evidence |
| --- | --- | --- |
| Packaged `Crystal.exe` startup & profile isolation | **PASS** | `ProjectAlpha` launch `1,919 ms` (`2,068–2,132 ms` on restarts); `ProjectBeta` `2,025 ms`; `userData` confirmed isolated. |
| Workspace mode switching (`Developer` ↔ `Embedded` ↔ `Classic Chat`) | **PASS** | Real Command Palette + QuickPick switches completed cleanly. |
| Arduino Embedded Activity Bar UI | **PASS** | `[data-action=board]` and `[data-action=verify]` rendered in native sidebar. |
| Integrated Terminal | **PASS** | `Terminal: Create New Terminal` created visible `.xterm` container. |
| Integrated Browser / Local Preview | **PASS** | `Crystal: Open Local Preview Beside` opened loopback `http://127.0.0.1:58555/` (`Connection: close`). |
| Live Vilao Turn 1 (Jcode + Brain MCP + file edits + PowerShell + Markdown) | **PASS** | `vilao-env` / `deepseek-v4.1-flash`, **`18,641 ms`**, `4343 in · 47 out · last request`, `45` DOM updates, `h3Count: 1`, `codeTokenCount: 4`. Approved 5 real modal dialogs: `Share Brain context` (`find_symbol`), `Read file` (`app.py`, `test_app.py`), `Edit file` (`app.py`), `Run PowerShell` (`python -B -m unittest test_app -v`). Independent Python `unittest` exited `0`. |
| Native Monaco Diff review | **PASS** | Clicking `Diff` on `#changes` row opened `.monaco-diff-editor` displaying `0.9`. |
| Crystal Usage Center (including Jcode MCP + alert) | **PASS** | Showed `Custom Provider (Jcode)` row and `Local alert` banner (threshold `1`) during Turn 1 window; after full restart, clicking `Show retained history` displayed the retained `Custom Provider (Jcode)` row. |
| Restart & session restoration | **PASS** | Full close & relaunch restored session `0b60e882-890a-4be7-b0fb-67dfe4222dd1` (`Restored`, `354` chars, containing `calculate_discount` and `0.9`). |
| Settings persistence across restart | **PASS** | `crystal.usage.mcpAlertCalls: 1` and retained log state survived full restart. |
| Simultaneous 2-tab ownership lock | **PASS** | Second tab opened via `#new` selecting active `uid` displayed `"Session is active in another tab or window..."`. |
| Native Agents (`Vibe Mode`) window | **PASS** | `Crystal: Vibe Mode` opened a separate native Agents window showing `Workspace: ProjectAlpha`. |
| Crash recovery (`.bak` + `.incomplete.tmp` preserving `.journal.jsonl`) | **PASS** | With `Crystal.exe` closed, moved `.json` → `.bak` and wrote truncated `.incomplete.tmp`; relaunch restored identical assistant text hash (`11fee9b8b897a0ab90a7578c3e86e3bcc17b7a13309ad6bde4a1bd9c4000d089`). |
| Multi-workspace isolation (`ProjectAlpha` vs `ProjectBeta`) | **PASS** | `ProjectBeta` Jcode `#history` did not contain `ProjectAlpha`'s session `uid`. |
| Live Vilao Turn 2 recall | **PARTIAL** | Submitted once (`turn2.submitted`), but the automation script aborted immediately after click due to a test selector typo (`#cancel:hidden` instead of `locator('#cancel').waitFor({ state: 'hidden' })`). Per paid-budget policy, Turn 2 was **not** retried. Persisted check confirmed `msgCount: 3` still showed Turn 1's summary. |
| Image/file attachment UI, slow-stream `Stop` cancel, HTTP `401`/`429` | **Automated only** | Verified in headless/deterministic suites (`reliability.test.cjs`, `jcode.test.cjs`, `m11.test.cjs`); not re-driven with native OS file picker in GUI run. |
| Process cleanup after exit | **PASS** | `strayProcessesAfterExit: 0` (no leftover `Crystal.exe` for profile, `jcode.exe`, or `bridge.exe`). |
| Physical Arduino USB flashing & live hardware serial | **NOT VERIFIED** | No physical Arduino USB board attached on this machine. |
| Live vision model inference | **NOT VERIFIED** | No vision-capable model run authorized/performed. |

## Paid provider consumption

- **Provider**: `vilao-env` (`deepseek-v4.1-flash`)
- **Submitted turns**: `2` (`turn1.submitted`, `turn2.submitted` — Turn 2 interrupted client-side by test selector typo; counted as spent and never retried).
- **Recorded Turn 1 final request usage**: `4343 in · 47 out · last request` (`18.6 s` total including 5 tool approvals; earlier intermediate tool-step requests are not summed in `#usage`).
- **Turn 2 usage**: unrecorded due to early client exit on selector typo.
- **Note on Turn 1 live vs restored text hash**: Live DOM text hash (`60e9d09e...`) differed from restored `getHistory()` hash (`11fee9b8...`) because streaming emits incremental formatting while `getHistory()` reconstructs persisted assistant turns. Restored hash matched identically across subsequent restarts and crash recovery (`11fee9b8...`).

Raw logs: `.crystal-local/gui-verify/events.jsonl` and `.crystal-local/gui-verify/report.json`.
