# Live GUI Verification (`Crystal 0.3 Alpha · c-46`, `c-45`, `c-44`, `c-43` & `c-41`)

## `c-46` Real-World IDE Quality & Developer Experience

Executed against packaged `D:\Crystal\.crystal-local\m7\package-c-46\Crystal.exe` and packaged `package-c-46\resources\app\extensions\crystal-foundation\jcode\runtime\jcode.exe` on a disposable polyglot repository (Python + JavaScript + Arduino `.ino`), using real Vilao models (`deepseek-v4.1-flash`, `zai-org/glm-5.3-flash`), `{ flag: 'wx' }` single-shot locks, and `0` auto-retries.

| Scenario | Result | Evidence |
| --- | --- | --- |
| **Live Main + Side Chat independent models & sync** | **PASS** | `Fetch Models` synced `7` live Vilao models; Main (`deepseek-v4.1-flash`) & Side (`zai-org/glm-5.3-flash`, `sideContainsOk: true`) ran independently side-by-side. |
| **Code-block `Copy` button** | **PASS** | Rendered `button.copy-code` clicked on real streamed Python code block; UI confirmed `Copied` (`copyCount: 1, copyWorked: true`). |
| **Clickable workspace file references (`file-ref`)** | **PASS** | Clicked rendered `py_service/pricing.py:1` pill inside chat response → VS Code opened `pricing.py` in a real editor tab (`fileOpenedInEditor: true`). |
| **Elapsed execution time & timestamps** | **PASS** | Status bar showed `"Complete · 4.3s"`; sibling `.msg-meta` showed `"Assistant · 11:16 AM · 4.3s"` without breaking `article.assistant` hash parity. |
| **Jcode native `Compact` button** | **PASS** | `#compact` enabled on active session and dispatched `engine.compact()` cleanly (`Compacting session context…`). |
| **Restart session restoration** | **PASS** | Full close & relaunch restored saved sessions (`restoredSessionCount: 2`). |
| **Polyglot multi-file coding & verification (Python + JS + Arduino)** | **PASS** | Single live Jcode session (`21.4 s`, `8` scoped approvals, `28,784 in / 1,168 out`) fixed all 3 files (`py_service/pricing.py`, `js_utils/math.cjs`, `BlinkLab/BlinkLab.ino`, `3 files changed, 3 insertions(+), 3 deletions(-)`); `python -m unittest` **PASS**, `node --test js_utils/math.test.cjs` **PASS**, and `arduino-cli --config-file ... compile --fqbn arduino:avr:uno BlinkLab.ino` **PASS** (`882 bytes`, `ARDUINO_EXIT=0`, no physical upload). |
| **Process cleanup** | **PASS** | `strayCrystal: 0`, `strayJcodeBridge: 0`. |

---

## `c-45` Performance Hardening, 4 Concurrent Agents, Real Vision & 120s Idle Restoration

Executed against packaged `D:\Crystal\.crystal-local\m7\package-c-45\Crystal.exe` and packaged `package-c-45\resources\app\extensions\crystal-foundation\jcode\runtime\jcode.exe` using real Vilao models, isolated disposable workspaces, `{ flag: 'wx' }` single-shot locks, and `0` auto-retries.

| Scenario | Result | Evidence |
| --- | --- | --- |
| **4 genuinely concurrent real Vilao agents** (`W1`–`W4`, mixed models) | **PASS** | Ran `W1` (`deepseek-v4.1-flash`), `W2` (`zai-org/glm-5.3-flash`), `W3` (`claude-haiku-5-5`), and `W4` (`deepseek-v4.1-flash-1214`) simultaneously in `23,310 ms` across 4 isolated Git workspaces (`17` scoped tool approvals); all 4 edited only their own `calc.py` and passed `python -m unittest test_calc.py` (`PASS_W1`..`PASS_W4`); zero cross-workspace writes. |
| **5th concurrent turn rejection** (`W5`) | **PASS** | Cleanly rejected with `"Too many active Jcode turns. Wait for an active agent to finish."` without spawning a 5th engine. |
| **Independent cancellation** | **PASS** | Cancelled `W2` mid-turn (`state: cancelled`) while concurrent `W1` completed cleanly (`"ALIVE_W1"`, `state: complete`). |
| **Real Vision — Programming error screenshot** (`claude-haiku-5-5`) | **PASS** | Identified `ZeroDivisionError`, `billing.py`, `line 42`, `compute_average`, and offending variable `divisor_count = 0` (`15,836 in / 186 out`). |
| **Real Vision — Circuit diagram** (`claude-haiku-5-5`) | **PASS** | Identified `5V` supply, `R1 220 Ohm` resistor, `Red LED (D1)`, and `Pin D13` / `GND` (`17,220 in / 252 out`). |
| **Real Vision — Multi-element UI dashboard** (`claude-haiku-5-5`) | **PASS** | Read `"Crystal Build Status"`, badge `"FAILED"`, `"1.42 GiB"`, `"Error: Port 8080 already in use"`, and button `"Retry Build"` (`18,672 in / 170 out`). |
| **Real Vision — Multiple attached images** (`2` PNGs in 1 turn) | **PASS** | Read both Image 1 (`ALPHA-73`) and Image 2 (`BETA-91`) in a single turn (`19,642 in / 70 out`). |
| **Vision negative rejections** (`.gif`, `>4 MiB`, corrupted PNG) | **PASS** | All 3 rejected locally before reaching provider (`Only PNG, JPEG or WebP images are supported.`, `Images exceed the limit.`, `Invalid or unsupported image.`). |
| **Packaged `Crystal.exe c-45` Main Chat + Side Chat concurrent streaming** | **PASS** | Live `Fetch Models` synced `7` Vilao models across panes; Main (`deepseek-v4.1-flash` → `"MAIN_CODE_88"`) and Side (`zai-org/glm-5.3-flash` → `"SIDE_CODE_77"`) streamed concurrently with `draftPreserved: true` (after fixing split-pane `panel.active` → `panel.visible` send drop). |
| **Real 120-second idle engine timeout & duplicate-free restoration** | **PASS** | `jcodeBeforeIdle: 2` → waited `126 s` → `jcodeAfterIdle: 0`; follow-up turn reattached transparently, recalled `"MAIN_CODE_88"`, and rendered `userArticles: 2, assistantArticles: 2` (`noDuplicateHistory: true`). |
| **Repeated open/close (5 cycles) & restart session restoration** | **PASS** | `5` open/close cycles clean; full close & relaunch restored saved sessions (`savedCount: 2`, `restoredArticles: 4`, contains `"MAIN_CODE_88"`). |
| **Process cleanup** | **PASS** | `strayCrystal: 0`, `strayJcodeBridge: 0` after every suite. |
| **Physical Arduino USB hardware / human-supervised `c-42` sign-off** | **NOT VERIFIED / OPEN** | Explicitly preserved pending (`0` physical COM ports; human sign-off required for `--supervised-live`). |

---

## `c-44` Unified Provider Architecture, Two Independent Native Agents & Live Vision

Executed against packaged `D:\Crystal\.crystal-local\m7\package-c-44\Crystal.exe` in isolated profile `.crystal-local/gui-verify-c44/` via [scripts/c44-live-acceptance.cjs](scripts/c44-live-acceptance.cjs).

| Scenario | Result | Evidence |
| --- | --- | --- |
| Main Chat + Side Chat unified `Fetch Models` & manual sync | **PASS** | Single `Fetch Models` click in non-focused split pane synced all `7` Vilao models to both Main Chat & Side Chat; manual add (`manual-c44-sync`) synced without wiping Main Chat's draft or selected model. |
| Independent model selection & vision `#attach` gating | **PASS** | `#attach` disabled on `deepseek-v4.1-flash` and `zai-org/glm-5.3-flash`, enabled on confirmed vision model `claude-haiku-5-5`. |
| Native Agent A (`WorkspaceA`, `deepseek-v4.1-flash`) + cross-surface `markVerified` | **PASS** | `29,547 ms`, `4` real `Allow Once` approvals (`read_file` × 2, `edit_file calc_a.py`, `powershell unittest` exit 0); **`markVerified` synced back to Main Chat in real time** (`deepseek-v4.1-flash · verified`). |
| Native Agent B (`WorkspaceB`, `claude-haiku-5-5`) + workspace isolation | **PASS** | Picked `claude-haiku-5-5 (Vilao · environment)` from synced Native Agents dropdown; `27,162 ms`, `4` real `Allow Once` approvals (`read_file` × 2, `edit_file calc_b.py`, `powershell unittest` exit 0); zero file/session contamination with `WorkspaceA`. |
| Native Agent A restart recovery | **PASS** | Full close & relaunch restored `WorkspaceA` session cleanly. |
| Live Vision inference through packaged `jcode.exe` | **PASS** | Fresh solid blue 32×32 PNG → `agents-images.cjs pixels()` → packaged `jcode.exe` → Vilao `claude-haiku-5-5` → replied **`"Blue"`** (`status: Complete`); direct red PNG probe replied **`"Red"`**. |
| Memory & process cleanup | **PASS** | `idle_workspaceA`: `1,556.0 MiB` WS / `1,396.2 MiB` private (`8` procs, `0%` CPU); `main_and_side_chat`: `1,635.4 MiB` WS / `1,430.2 MiB` private (`9` procs); `strayProcessesAfterExit: 0`. |
| Physical Arduino USB upload / human-in-the-loop `c-42` sign-off | **NOT VERIFIED / OPEN** | `0` physical Arduino serial ports connected; automated disposable runs do not replace manual human-supervised `c-42` sign-off. |

---

## `c-43` Dynamic Model Discovery, Classic Chat QA & Arduino Verification

Executed against packaged `D:\Crystal\.crystal-local\m7\package-c-43\Crystal.exe` in isolated profile `.crystal-local/gui-verify-c43/` via [scripts/c43-live-qa.cjs](scripts/c43-live-qa.cjs) and [scripts/c43-live-qa-part2.cjs](scripts/c43-live-qa-part2.cjs). No user settings modified, zero secrets logged, zero auto-retries of paid turns.

| Scenario | Result | Evidence |
| --- | --- | --- |
| Live `Fetch Models` (`GET https://api.vilao.ai/v1/models`) | **PASS** | `state: ok`, `Fetched 7 models.` (`deepseek-v4.1-flash`, `zai-org/glm-5.3-flash`, `deepseek-ai/deepseek-v4.1-flash-1017`, `deepseek-v4-1-flash-1017`, `claude-haiku-5-5`, `deepseek-v4.1-flash-1214`, `qwen4-uncensored`) labeled `· discovered`. |
| Searchable selector & manual model add | **PASS** | `#modelFilter` (`glm`) narrowed to `zai-org/glm-5.3-flash`; `+ Model` added `manual-qa-model · manual`. |
| Discovery persistence across full restart | **PASS** | Relaunched `Crystal.exe` showed `count: 8` (`7` discovered + `1` manual). |
| Turn 1 with **discovered** model `zai-org/glm-5.3-flash` | **PASS** (`Completed with tool errors`) | `34,226 ms`, `494` DOM updates, `12,651 in / 176 out`, `5` approvals (`read_file` × 2, `create_file helper.py`, `edit_file app.py`, `powershell python -B -m unittest test_app -v` exit 0). `delete_file obsolete.tmp` was legitimately rejected by the `.tmp` allowlist; Crystal honestly held off marking `verified`. |
| Restart restore, Markdown, syntax highlight, native Monaco Diff | **PASS** | Restored `d04b566a-54fc-4746-95f3-6e0d88301709`, `h3: 1`, `codeTokens: 5`, `.monaco-diff-editor` showing `0.9`. |
| Turn 2: real Arduino compile error fix & `delete_file` confirm | **PASS** | `arduino-cli 1.6.1` + `arduino:avr@1.8.8` failed (`exit 1`, `expected ';' before '}'`) on `BlinkBug/BlinkBug.ino`; Jcode (`zai-org/glm-5.3-flash`, `8,596 ms`, `13,219 in / 61 out`, `3` approvals incl. `Delete file?` on `old_note.txt`) fixed it (`status: Complete`); recompile exited **`0`**. |
| `· discovered` → `· verified` provenance upgrade | **PASS** | `zai-org/glm-5.3-flash` upgraded to `· verified`; unrun `deepseek-v4.1-flash` stayed `· discovered`. |
| Embedded Mode UI, Terminal, Local Preview Browser | **PASS** | All verified inside packaged `package-c-43\Crystal.exe`. |
| Calm session-switch memory & process cleanup | **PASS** | `switch_1` `2,160.9 MiB` → `switch_2` `2,168.0 MiB` → `switch_3` `2,174.6 MiB` (CPU `0.36%`), `0` stray processes after exit. |
| Arduino USB upload / live serial / live vision | **NOT VERIFIED** | `0` physical Arduino serial ports detected; no vision model inference run. |

---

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
