# Acceptance Report — Crystal 0.3 Alpha `c-41`

## Final Classification: **PARTIAL**

**Crystal `c-41` closes the Native Agents Jcode integration gap.** All **Native Agents full-coding-runtime parity, source and packaged test (`85/85`), stress reliability, performance, packaging, and real end-to-end Native Agents GUI acceptance gates PASS** on `package-c-41\Crystal.exe` with live Vilao `deepseek-v4.1-flash`.

Overall release acceptance remains truthfully classified as **`PARTIAL`** because physical Arduino USB hardware validation, live vision model inference (unit-tested offline only; `deepseek-v4.1-flash` is text-only), Windows code signing, and external redistribution review remain open/`NOT VERIFIED`.

## Feature Parity Matrix (Native Agents vs Classic Chat)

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
