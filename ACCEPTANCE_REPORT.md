# Acceptance Report — Crystal 0.3 Alpha `c-40`

## Final Classification: **PARTIAL**

All **local software, Group B, architecture/security hardening, performance, stress reliability, packaging, and core live GUI gates** **PASS**. Overall release acceptance is truthfully classified as **`PARTIAL`** because physical Arduino USB hardware validation, live vision model inference, Live Turn 2 recall completion, code signing, and external redistribution review remain open/`NOT VERIFIED`.

## Phase 8 acceptance gates

| Gate | Status | Evidence |
| --- | --- | --- |
| Source test suite (no manual Playwright env) | **PASS** | `81 / 81 PASS`, `0` failures, `0` skipped (`25.9 s`). |
| Packaged `c-40` test suite | **PASS** | `81 / 81 PASS`, `0` failures, `0` skipped (`24.9 s`). |
| Zero weakened test assertions | **PASS** | All pre-existing assertions preserved verbatim (including `/Configure VILAO/` and both CDP tests). |
| Jcode payload integrity (`c-40`) | **PASS** | `node scripts/jcode-verify.cjs c-40`: `3,473` files, `10` workbench checksums, payload SHA-256 `dddd258773a0923934af234b45f486f42198bc29f47b9da619eedc0d047c5188`. Managed Jcode `575` files, `67081938a1651b32fe421c2d51d2313215dc04ee43c20bac87f658b1c7e4ffb9`. |
| Candidate payload verification (`c-40`) | **PASS** | `node scripts/m7-release.mjs verify c-40`: `Verified candidate payload files 3473`. |
| Portable ZIP archive integrity (`c-40`) | **PASS** | `dist/Crystal-0.3-Alpha-c-40-win32-x64-private.zip`: `3,480` entries, SHA-256 `7570B172667C1D7823D72AEDDC19C3FB05D9805450945741D27BC0BA939423BB`. |
| Rollback candidate preserved (`c-39`) | **PASS** | `package-c-39` (`3,472` files), `payload-c-39.json` (`612e9dad36f132c105921486fc1c464261100070c050d50b7480f84f756196c4`), and `Crystal-0.3-Alpha-c-39-win32-x64-private.zip` preserved untouched and re-verified. |
| Packaged desktop startup & real GUI smoke | **PASS** | [LIVE_GUI_VERIFICATION.md](LIVE_GUI_VERIFICATION.md): cold `3.1s`, warm `2.1s`, Live Turn 1 coding + Brain MCP + Diff + Usage Center + restart restore + 2-tab lock + crash recovery `.bak` + workspace isolation; `0` stray processes. |
| Performance comparison vs `c-39` | **PASS** | [PERFORMANCE_REPORT.md](PERFORMANCE_REPORT.md): streaming `-86.2%` total (`-96.2%` p95 lag), second Jcode open `-53.0%`, warm startup `-3.8%`, `0` leaked processes. |
| Zero critical/high regressions | **PASS** | Upstream submodule `upstream/code-oss` untouched; `crystal-upstream.patch` passes `git apply --check`; 0 secret leaks. |
| Live Turn 2 recall | **PARTIAL** | Aborted client-side by test selector typo; counted as spent (`turn2.submitted`), not retried. |
| Hardware upload / live serial / vision | **NOT VERIFIED** | No physical Arduino USB board attached; no vision test run. |
| Code signing & external distribution | **OPEN (blocker)** | Unsigned private Windows x64 build; public distribution remains on hold. |

## Reproducible build and test instructions

```powershell
# 1. Source test suite (Playwright auto-discovered)
node --test scripts/*.test.cjs

# 2. Verify upstream source patch applicability
git -C upstream/code-oss apply --check ../../patches/code-oss-1.151.1/crystal-upstream.patch

# 3. Stage a new candidate (replace c-41 with unused stage number)
node scripts/m10-stage.mjs c-41
node scripts/jcode-verify.cjs c-41
node scripts/m7-release.mjs verify c-41
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/jcode-archive.ps1 -Stage c-41

# 4. Run packaged test suite & stress test
$env:CRYSTAL_TEST_EXTENSION = 'D:\Crystal\.crystal-local\m7\package-c-40\resources\app\extensions\crystal-foundation'
node --test scripts/*.test.cjs
node scripts/reliability-stress.cjs c-40

# 5. Performance benchmark (comparable JSON output under .crystal-local/perf/)
node scripts/perf-benchmark.cjs c-40
```

## Deliverables

- [ENGINEERING_AUDIT.md](ENGINEERING_AUDIT.md)
- [BUG_FIX_REPORT.md](BUG_FIX_REPORT.md)
- [PERFORMANCE_REPORT.md](PERFORMANCE_REPORT.md)
- [LIVE_GUI_VERIFICATION.md](LIVE_GUI_VERIFICATION.md)
- [release/current-candidate.json](release/current-candidate.json)
- [README.md](README.md) · [KNOWN_ISSUES.md](KNOWN_ISSUES.md) · [HANDOFF.md](HANDOFF.md)
