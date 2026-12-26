# Acceptance Report — Crystal 0.3 Alpha `c-46` (Real-World IDE Quality & Developer Experience)

## Final Classification: **PARTIAL**

**Crystal `c-46`** (built from protected baseline `c-45` `94be167` on branch `codex/c42-corrective`, preserving `c-45`, `c-44`, `c-43`, `c-42`, `c-41`, `c-40`, `c-39`, and `c-13` untouched) upgrades Crystal's daily-driver IDE experience, exposes two high-value native Jcode SDK v1.17 capabilities (**context compaction `compact()`** and **mid-turn message queueing `softInterrupt()`**), documents the full [JCODE_CAPABILITY_MATRIX.md](JCODE_CAPABILITY_MATRIX.md), passes **107/107** source and packaged tests, improves cold (`3,142 ms`) and warm (`2,112 ms`) startup over `c-45`, and passes real-world packaged `Crystal.exe c-46` + polyglot (Python + JavaScript + Arduino Uno compile) live acceptance with `0` stray processes.

Overall classification remains truthfully **`PARTIAL`** due to previously documented out-of-scope / hardware / OS blockers: physical Arduino USB flashing (`0` COM ports), human-supervised `c-42` sign-off (`--supervised-live`), Windows `0xD1` kernel driver BSOD (host OS/driver layer), upstream Jcode plaintext session storage, Windows code signing, and external redistribution review.

### `c-46` highlights

- **Chat & Developer UX (`jcode/chat.html`, `jcode/chat.cjs`)**: Code-block headers with language tag + **`Copy`** button, clickable workspace **file references (`path/file.py:42`)** strictly validated by `scope.safeFile()` opening directly in the editor at the target line, **`Open`** button alongside `Diff` & `Rollback` in `#changes`, Markdown tables, blockquotes & comment highlighting (100% inert DOM), distinct **Thinking** / **Tool execution (with duration)** / **Assistant** styling with sibling `.msg-meta` timestamps & turn elapsed duration, smart scroll anchoring with floating **`↓ Jump to latest`** pill, `Escape` to stop active turn, and webview draft state persistence (`host.getState`/`setState`).
- **Jcode SDK Capability Integration (`jcode/runtime.cjs`, [JCODE_CAPABILITY_MATRIX.md](JCODE_CAPABILITY_MATRIX.md))**: Audited all `protocol.js` v1.17 / `JcodeClient` interfaces and exposed native **`Compact`** (`client.compact`) and mid-turn **`Queue`** (`client.softInterrupt`) with secret-scrubbing guards.
- **Real-World Live Acceptance (`package-c-46\Crystal.exe`)**: Verified `Copy` button (`Copied`), clickable `py_service/pricing.py:1` opening in a real editor tab, `"Complete · 4.3s"` & `"Assistant · 11:16 AM · 4.3s"`, `Compact`, restart restore (`2` sessions), and polyglot multi-file fixes passing `python -m unittest`, `node --test`, and `arduino-cli compile --fqbn arduino:avr:uno` (`882 bytes`, `exit 0`, no physical upload), with `0` stray processes.
- **Package integrity**: `package-c-46` (`3,475` files, inventory SHA-256 `7d187efb1ddedbb58ce28db99a05bb3c6e6f05a24c6a9f9c31c6da623867596d`); ZIP `dist/Crystal-0.3-Alpha-c-46-win32-x64-private.zip` (`3,482` entries, SHA-256 `87DC3098DB19F704724D264AEA687ABC5D184FA2B734BAFD1D8D6DD9A0215DF5`).
- **Tests**: **107/107 PASS** source (`64.5 s`) and **107/107 PASS** packaged `package-c-46` (`62.6 s`).

---

## Previous milestone: `c-45` (Performance & Reliability Hardening)

**Crystal `c-45`** (built from protected baseline `c-44` `2956d59` on branch `codex/c42-corrective`, preserving `c-44`, `c-43`, `c-42`, `c-41`, `c-40`, `c-39`, and `c-13` untouched) hardens idle memory usage, fixes three real-world chat lifecycle bugs (duplicate history on 120s idle engine restoration, focus/viewState permanently cancelling the 120s idle timer, and split-pane `panel.active` dropping first-click `Send`), verifies **4 genuinely concurrent real Vilao agents** plus **5th-turn rejection** and **independent cancellation**, verifies **rich real Vision comprehension on `claude-haiku-5-5`** (error screenshot, circuit diagram, multi-element UI dashboard, multi-image 2-PNG turn, and negative rejections), passes **105/105** source and packaged tests, and documents an honest Windows BSOD (`0x000000D1` + `LiveKernelEvent 0x1D4`) and Session Privacy evaluation in [STABILITY_REPORT.md](STABILITY_REPORT.md).

Overall classification remains truthfully **`PARTIAL`** because:
- Steady-state idle private memory dropped to **`1,231.1 MiB` (`1.20 GiB`)** (`extensionHost` down `-55.3 MiB`), while `< 1 GiB` is below the settled upstream Electron/Code-OSS/AgentHost/GPU floor (`1,111.3 MiB`) without disabling core features.
- Physical Arduino USB upload / live hardware serial (`0` COM ports), human-supervised `c-42` sign-off (`--supervised-live`), Windows `0xD1` kernel driver BSOD resolution, upstream Jcode plaintext session encryption, Windows code signing, and external redistribution review remain open / `NOT VERIFIED`.

### `c-45` highlights

- **Memory optimization**: Added 60-second idle worker eviction with transparent SQLite reopen (`resumeKey`) in `brain/client.cjs`, `brain/store.cjs`, `brain/worker.cjs`, `snapshots.cjs`, and `snapshot-store.cjs`, plus lazy module loading in `embedded.cjs` and `usage.cjs`. Settled idle private memory fell `1,828.5 MiB → 1,231.1 MiB` (`extensionHost` `175.1 MiB → 119.8 MiB`, `-55.3 MiB`); `perf-benchmark.cjs` warm private memory improved `1,325.7 MiB → 1,309.9 MiB`, Brain cold scan `-92.4 ms`, Jcode first open `-127 ms`.
- **Chat & Split-Pane Hardening**: Fixed (1) duplicate conversation history on 120-second idle engine restoration (`reattach = true` in `chat.cjs` + idempotent `history` clear in `chat.html`), (2) `onDidChangeViewState` permanently cancelling the idle timer, (3) split-pane visible chat dropping first-click `Send`/actions (`panel.active` → `panel.visible`), and (4) `agents-bridge.cjs` `server.unref()` clean shutdown.
- **4-Agent Concurrency & Real Vision**: All 4 concurrent mixed-model Vilao agents (`deepseek-v4.1-flash`, `zai-org/glm-5.3-flash`, `claude-haiku-5-5`, `deepseek-v4.1-flash-1214`) edited isolated repos and passed `unittest` in `23.3 s`, 5th turn rejected cleanly, independent cancel passed, and `claude-haiku-5-5` passed all 4 rich Vision tasks + 3 negative rejections with `0` stray processes.
- **Packaged GUI (`Crystal.exe c-45`)**: Concurrent Main Chat + Side Chat streaming, draft preservation, `Fetch Models` sync, **real 126-second idle timeout (`2 → 0` `jcode.exe`) + duplicate-free follow-up recall**, 5 open/close cycles, restart restore, and `0` stray processes all **PASS** ([LIVE_GUI_VERIFICATION.md](LIVE_GUI_VERIFICATION.md)).
- **Package integrity**: `package-c-45` (`3,475` files, inventory SHA-256 `77b95e49eb5b3796ec2a3550b83900b4d2835f4f41619484435df832b1e4ce30`); ZIP `dist/Crystal-0.3-Alpha-c-45-win32-x64-private.zip` (`3,482` entries, SHA-256 `48BA4E9AF4ACDED75D3020743B6B462B8DBC5745303E13C30F76904CFE39C887`).
- **Tests**: **105/105 PASS** source (`57.5 s`) and **105/105 PASS** packaged `package-c-45` (`56.7 s`).

---

## Previous milestone: `c-44` (Unified Provider Architecture)

**Crystal `c-44`** (built from `c-43` `3ac6e1a`, branch `codex/c42-corrective`, preserving `c-43`, `c-42`, `c-41`, `c-40`, `c-39`, and `c-13` untouched) delivers a **Unified Provider Registry** across Main Chat, Side Chat (`crystal.workspace.sideChat`), and Native Agents, adds concurrency & anti-recursion guards (`MAX_CONCURRENT_TURNS = 4`, `CRYSTAL_AGENT_DEPTH < 2`), unifies the vision pipeline (`agents-images.cjs` `pixels()` + conservative `supportsVision` gating), optimizes idle/hidden memory behavior, passes **101/101** source and packaged tests, and passes real packaged GUI acceptance including **live vision inference through packaged `jcode.exe`** (`claude-haiku-5-5`).

Overall classification remains truthfully **`PARTIAL`** because physical Arduino USB firmware upload / live hardware serial (`0` ports connected), independent human-in-the-loop supervised sign-off from `c-42` (`--supervised-live`), local plaintext session storage encryption, Windows code signing, and external redistribution review remain open/`NOT VERIFIED`.

### `c-44` highlights

- **Unified Provider Registry**: Single `providers.cjs` + `SecretStorage` source of truth with in-flight `fetchModels` deduplication, `onChange` live sync across Main Chat, Side Chat, and Native Agents (`agents-bridge.cjs` `catalog`/`fetchModels`/`markVerified`), independent per-session model selection, and non-destructive provider edits preserving active turns/drafts.
- **Native Agents**: Two independent agents executed with real Vilao models in isolated workspaces (`WorkspaceA` with `deepseek-v4.1-flash` syncing `· verified` back to Main Chat; `WorkspaceB` with `claude-haiku-5-5` picked from the synced Native Agents dropdown), plus restart recovery, concurrency cap, anti-recursion guard, and `0` stray processes.
- **Vision**: Live vision confirmed end-to-end on `claude-haiku-5-5` (sanitized PNG → packaged `jcode.exe` → `"Blue"`, plus direct probe `"Red"`). Unconfirmed models (`deepseek-v4.1-flash`, `zai-org/glm-5.3-flash`) stay strictly non-vision even when Vilao `/v1/models` advertises `supports_vision: true`.
- **Memory investigation & cleanup**: Proved ~488 MiB of the prior `2.1 GiB` reading was Chromium shared working set double-counting (`sumWsMiB 1,994.9` vs `sumWinPrivMiB 1,506.4 MiB`); added idle engine release (`120 s`) in `chat.cjs` and hidden-sidebar `publish()` gating in `sidebar.cjs`. `idle_workspaceA`: `1,556.0 MiB` WS / `1,396.2 MiB` private; `main_and_side_chat`: `1,635.4 MiB` WS / `1,430.2 MiB` private; `0` leaked processes.
- **Package integrity**: `package-c-44` (`3,475` files, inventory SHA-256 `5358f826ff69bbcbb26bcc8f1bb783601d2efc717a7d5490415b2f6fa455bd0a`); ZIP `dist/Crystal-0.3-Alpha-c-44-win32-x64-private.zip` (`3,482` entries, SHA-256 `B5B6544A453C8119FFECF8491690CE6CC0AA2EA5B4065885DF7797D0B40A8C01`).
- **Tests**: **101/101 PASS** source and **101/101 PASS** packaged (`60.4 s`).

---

## Previous milestone: `c-43` (Dynamic Model Discovery + QA + Arduino)

**Crystal `c-43`** (built on top of `c-42` `39270be`, branch `codex/c42-corrective`, preserving `c-42`, `c-41`, `c-40`, `c-39`, and `c-13` untouched) delivers **dynamic OpenAI-compatible model discovery**, passes **98/98** source and packaged tests, and passes **real packaged GUI QA** with live Vilao `GET /models`, real discovered-model Jcode execution (`zai-org/glm-5.3-flash`), real `arduino-cli` compilation + AI-assisted debugging (`arduino:avr@1.8.8`), and calm stability checks (`0` stray processes).

Overall classification remains truthfully **`PARTIAL`** because physical Arduino USB upload & live hardware serial (`0` serial ports connected), live vision model inference, Windows code signing, and external redistribution review remain open/`NOT VERIFIED`.

### `c-43` highlights

- **Dynamic model discovery**: Live `Fetch Models` inside `Crystal.exe` `c-43` returned `7` models from `https://api.vilao.ai/v1/models`; `#modelFilter`, `+ Model`, persistence across restart (`8` models), and `· discovered` → `· verified` badge upgrade (`zai-org/glm-5.3-flash`) all **PASS**.
- **Real Arduino workflow**: `arduino-cli 1.6.1` + `arduino:avr@1.8.8` installed; real compile failed (`exit 1`, `expected ';' before '}'`) on `BlinkBug/BlinkBug.ino`, Jcode fixed it using the real compiler output, and recompile passed (`exit 0`). Upload remains `NOT VERIFIED` (`0` boards).
- **Package integrity**: `package-c-43` (`3,475` files, inventory SHA-256 `b58308d9b1613c0788b1e674abe06b9fa2c003dc1ae503736c0c2f67958f04ea`); ZIP `dist/Crystal-0.3-Alpha-c-43-win32-x64-private.zip` (`3,482` entries, SHA-256 `C72A81A3D2128858246F85E133058CEAAE196EC50730B2C860B7891D7459D110`).
- **Tests**: **98/98 PASS** source (`58.9 s`) and **98/98 PASS** packaged (`60.7 s`).

---

## Previous milestone: `c-41` Feature Parity Matrix

| # | Capability | Classic Chat (`c-40`/`c-41`) | `c-40` Native Agents | `c-41` Native Agents | Verification Evidence |
| --- | --- | :---: | :---: | :---: | --- |
| 1 | File read, edit, create, search (`jcode/files.cjs`) | YES | NO (`tools: []`) | **YES** | `c41-native-agents.test.cjs` + Live GUI `sdk-2`, `sdk-3`, `sdk-5` |
| 2 | PowerShell & child-tree cancellation (`jcode/tools.cjs` + `job.exe`) | YES | NO | **YES** | `c41-native-agents.test.cjs` abort test + Live GUI `sdk-4` (fail) & `sdk-6` (pass) |
| 3 | Brain MCP tools & `brain-events.jsonl` logging | YES | NO | **YES** | `c41-native-agents.test.cjs` + Live GUI `sdk-1` (`find_symbol`, `agent: "jcode", mode: "mcp"`) |
| 4 | Tool approval & permission gating (`Allow Once` / `Skip`, Workspace Trust) | YES | NO | **YES** | `c41-native-agents.test.cjs` trust/deny + Live GUI 6 real `Allow Once` cards |
| 5 | Real-time `20 ms` coalesced streaming & active cancel | YES | NO | **YES** | `c41-native-agents.test.cjs` `chat/delta` test + `perf-benchmark.cjs c-41` |
| 6 | Native Monaco diff review (`FileEditTracker` / `session-db:/`) | YES | NO | **YES** | Live GUI `changes-pane-monaco-diff` displaying `0.85` (`+1 -1`) |
| 7 | Token & usage accounting (`chat/usage`, optional cost metadata) | YES | NO | **YES** | Live GUI Turn 1 (`32,032 in / 1,072 out`) & Turn 2 (`9,554 in / 126 out`) |
| 8 | Session persistence, discovery & restoration across full restart | YES | NO | **YES** | Live GUI full close/relaunch restored `9629d992-a6e5-4932-9f35-40c39d99b521` & recalled `apply_tier_discount` |
| 9 | Concurrent sessions & workspace isolation | YES | Partial | **YES** | `c41-native-agents.test.cjs` + Live GUI `ProjectNativeAlpha` / `ProjectNativeBeta` |
| 10 | Vision image attachment validation (`<= 4 MB`, model capability gate) | YES | NO | **YES** (offline) | `c41-native-agents.test.cjs` (`gpt-4o`/`claude-sonnet-4` accepted, `deepseek-v4.1-flash` rejected); live vision `NOT VERIFIED` |
| 11 | Runtime crash recovery, clean shutdown & `text_delta`/`getHistory()` parity | YES | NO | **YES** | `c41-native-agents.test.cjs` Test 4 hash parity + `reliability-stress.cjs c-41` (`0` stray) |

## Acceptance gates

| Gate | Status | Evidence |
| --- | --- | --- |
| Source test suite (no manual Playwright env) | **PASS** | `85 / 85 PASS`, `0` failures, `0` skipped (`27.8 s`, checkpoint `d545e36`). |
| Packaged `c-41` test suite | **PASS** | `85 / 85 PASS`, `0` failures, `0` skipped (`27.3 s`). |
| Zero weakened test assertions | **PASS** | All `81` pre-existing tests preserved verbatim + `4` new `c-41` tests. |
| Single Jcode runtime (no duplicated engine) | **PASS** | `agents-provider.cjs` & `agents-workspace.cjs` reuse `jcode/runtime.cjs`, `jcode/tools.cjs`, `jcode/files.cjs`, `brain/client.cjs`, and `snapshot-store.cjs`. |
| Jcode payload integrity (`c-41`) | **PASS** | `node scripts/jcode-verify.cjs c-41`: `3,474` files, `10` workbench checksums, payload SHA-256 `d8d8cf7e614ac4f912b7fcfe5e68895f1449c70230ae784f023eeb66f75dd5c1`. Managed Jcode `575` files, `67081938a1651b32fe421c2d51d2313215dc04ee43c20bac87f658b1c7e4ffb9`. |
| Candidate payload verification (`c-41`) | **PASS** | `node scripts/m7-release.mjs verify c-41`: `Verified candidate payload files 3474`. |
| Portable ZIP archive integrity (`c-41`) | **PASS** | `dist/Crystal-0.3-Alpha-c-41-win32-x64-private.zip`: `3,481` entries, SHA-256 `CCAF6513225D0368E309E61334E18115E6578DCBF33CE515D09111A8C6262792`. |
| Rollback candidates preserved (`c-39` & `c-40`) | **PASS** | `c-39` (`3,472` files) and `c-40` (`3,473` files) untouched and re-verified via `m7-release.mjs verify`. |
| Real Native Agents GUI acceptance (`c-41`) | **PASS** | [LIVE_GUI_VERIFICATION.md](LIVE_GUI_VERIFICATION.md): full coding loop with live Vilao `deepseek-v4.1-flash`, 6 real `Allow Once` approvals, Brain MCP `find_symbol`, failing→passing `unittest`, `changes-pane-monaco-diff`, `ProjectNativeBeta` isolation, restart restore, Turn 2 recall (`apply_tier_discount`), `0` stray processes. |
| Stress reliability (`c-41`) | **PASS** | `node scripts/reliability-stress.cjs c-41`: 8 rapid cycles in `10,453 ms`, `0` before → `0` after stray processes. |
| Performance comparison vs `c-40` & `c-39` | **PASS** | [PERFORMANCE_REPORT.md](PERFORMANCE_REPORT.md): cold `3,079 ms` (`-1.1%` vs `c-40`), warm `2,057 ms` (`-2.4%`), streaming `785 ms` (`-86.2%` vs `c-39`), second Jcode open `232 ms` (`-52.7%` vs `c-39`). |
| Zero critical/high regressions | **PASS** | `upstream/code-oss` submodule tree clean; `crystal-upstream.patch` passes `git apply --check`; `0` secret leaks. |
| Hardware upload / live serial / live vision | **NOT VERIFIED** | No physical Arduino USB board attached; `deepseek-v4.1-flash` is text-only. |
| Code signing & external distribution | **OPEN (blocker)** | Unsigned private Windows x64 build; public distribution remains on hold. |

## Reproducible build and verification commands

```powershell
# 1. Source test suite (Playwright auto-discovered)
node --test scripts/*.test.cjs

# 2. Verify upstream source patch applicability
git -C upstream/code-oss apply --check ../../patches/code-oss-1.151.1/crystal-upstream.patch

# 3. Stage, verify, and archive a new candidate (replace c-42 with unused stage number)
node scripts/m10-stage.mjs c-42
node scripts/jcode-verify.cjs c-42
node scripts/m7-release.mjs verify c-42
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/jcode-archive.ps1 -Stage c-42

# 4. Run packaged test suite, stress test & benchmark against c-41
$env:CRYSTAL_TEST_EXTENSION = (Resolve-Path '.crystal-local/m7/package-c-41/resources/app/extensions/crystal-foundation').Path
node --test scripts/*.test.cjs
Remove-Item Env:CRYSTAL_TEST_EXTENSION
node scripts/reliability-stress.cjs c-41
node scripts/perf-benchmark.cjs c-41
```

## Deliverables

- [ENGINEERING_AUDIT.md](ENGINEERING_AUDIT.md) · [BUG_FIX_REPORT.md](BUG_FIX_REPORT.md) · [PERFORMANCE_REPORT.md](PERFORMANCE_REPORT.md) · [LIVE_GUI_VERIFICATION.md](LIVE_GUI_VERIFICATION.md)
- [release/current-candidate.json](release/current-candidate.json) · [README.md](README.md) · [KNOWN_ISSUES.md](KNOWN_ISSUES.md) · [HANDOFF.md](HANDOFF.md)
