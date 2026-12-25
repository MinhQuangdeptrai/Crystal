# Live GUI Verification (`Crystal 0.3 Alpha · c-41`)

## `c-41` Native Agents (`Vibe Mode`) Acceptance — Real Vilao Model

Executed against the real packaged executable `D:\Crystal\.crystal-local\m7\package-c-41\Crystal.exe` in isolated disposable profiles under `.crystal-local/gui-verify-c41/` via [scripts/c41-native-agents-gui.cjs](scripts/c41-native-agents-gui.cjs) and [scripts/c41-native-agents-gui-resume.cjs](scripts/c41-native-agents-gui-resume.cjs). Legacy Custom Provider (`Classic Chat`) runs are **not** counted toward these Native Agents gates. No user settings in `%USERPROFILE%` were modified, and zero secrets appear in logs or persisted files.

### Verification matrix (`c-41` Native Agents)

| Scenario | Result | Evidence |
| --- | --- | --- |
| Packaged `Crystal.exe` launch & Native Agents (`Vibe Mode`) binding | **PASS** | `ProjectNativeAlpha` launched (`3,080 ms` cold; `2,034–2,091 ms` warm), `Workspace: ProjectNativeAlpha`, `Pick Session Type, Jcode`, `Models, deepseek-v4.1-flash`. |
| Live Turn 1 coding loop (Jcode + Brain MCP + edits + PowerShell) | **PASS** | `23,073 ms` turn (`24,956 ms` wall incl. approvals), `hasSendFailed: false`, **`6` real inline `Allow Once` / `Skip` approvals**: `sdk-1` `find_symbol` (Brain MCP), `sdk-2` `read_file pricing.py`, `sdk-3` `read_file test_pricing.py`, `sdk-4` `powershell` `python -B -m unittest test_pricing -v` (`Exit 1`, 2 expected failures), `sdk-5` `edit_file pricing.py` (`amount - 15` → `round(amount * 0.85, 2)`), `sdk-6` `powershell` `python -B -m unittest test_pricing -v` (`Exit 0`, `Ran 3 tests OK`). Independent Python 3.13 `unittest discover -v` exited `0`. |
| Brain MCP telemetry (`brain-events.jsonl`) | **PASS** | `1` event recorded with `agent: "jcode"`, `mode: "mcp"`, `status: "retrieved"`, `count: 1`, `elapsedMs: 1.41`. |
| Native Monaco diff review (`FileEditTracker`) | **PASS** | Persisted `sdk-5` holds real `session-db:/` `before` & `after` URIs (`+1 -1`); opening `Changes (Ctrl+Shift+G)` → `pricing.py` opened `.monaco-diff-editor` displaying `0.85` (`changes-pane-monaco-diff`). |
| Token & usage accounting | **PASS** | Turn 1: `32,032 in · 1,072 out` (`deepseek-v4.1-flash`). Turn 2: `9,554 in · 126 out` (`deepseek-v4.1-flash`). |
| Session persistence (zero secret leaks) | **PASS** | Persisted `9629d992-a6e5-4932-9f35-40c39d99b521` (`engineId: session_kikazaru_1798197119729_355d7e0a4e60fc30`) under `data/crystal-agents-jcode/sessions/`; verified no `VILAO_API_KEY` content. |
| Full restart & session restoration | **PASS** | Closed all windows (`0` stray processes), relaunched `package-c-41\Crystal.exe`, Native Agents sidebar automatically discovered `ProjectNativeAlpha` → `Use find_symbol with {"query":"apply_tier_discount"}...` and restored Turn 1 response (`restoredHashPrefix: 7a66720b149c`). |
| Live Turn 2 recall on restored session | **PASS** | `5,913 ms`, asked `"What function name did you edit in pricing.py? Reply with only the function name, no tools."`, replied **`apply_tier_discount`**. |
| Concurrent workspace isolation | **PASS** | Launched independent `ProjectNativeBeta` window (`data-beta`); zero `ProjectNativeAlpha` session text leaked, `sensor.py` and `pricing.py` untouched. |
| Process cleanup after exit | **PASS** | `strayProcessesAfterExit: 0` (no leftover `Crystal.exe` for profile, `jcode.exe`, `bridge.exe`, or `job.exe`). |
| Physical Arduino USB flashing & live hardware serial | **NOT VERIFIED** | No physical Arduino USB board attached on this host. |
| Live vision model inference | **NOT VERIFIED** | `deepseek-v4.1-flash` is text-only; vision validation/rejection is verified in `scripts/c41-native-agents.test.cjs`. |

### Paid provider consumption (`c-41`)

- **Provider**: `vilao-env` (`deepseek-v4.1-flash`)
- **Submitted turns**: `2` (`turn1.submitted`, `turn2.submitted` — exclusive `{ flag: 'wx' }` lock files; zero retries).
- **Usage**: Turn 1 `32,032 in / 1,072 out`; Turn 2 `9,554 in / 126 out` (total `41,586 in / 1,198 out`).
- **Automation notes**: Initial diff selector check failed only on the harness selector (hidden `Changes` button and dummy read-only Monaco `textarea` vs `div.native-edit-context`), fixed in the test scripts without retrying any paid submission. Raw receipt: `.crystal-local/gui-verify-c41/report.json`.

---

## Previous baseline: `c-40` Classic Chat verification

Executed against `package-c-40\Crystal.exe` (`.crystal-local/gui-verify/report.json`): Embedded Mode UI, Terminal, Local Preview loopback, Live Vilao Turn 1 (`18,641 ms`, 5 approvals, native Monaco Diff, Usage Center `Custom Provider (Jcode)` + alert), restart restore (`0b60e882-890a-4be7-b0fb-67dfe4222dd1`), 2-tab ownership lock, crash recovery `.bak`, `ProjectBeta` isolation, and `0` stray processes all **PASS**. Turn 2 recall on `c-40` Classic Chat was aborted client-side by a selector typo (`turn2.submitted`, not retried).
