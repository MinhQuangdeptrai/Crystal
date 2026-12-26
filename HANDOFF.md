# Crystal handoff

## Current checkpoint

**c-46 · Real-World IDE Quality & Developer Experience · PARTIAL** — [Crystal.exe](.crystal-local/m7/package-c-46/Crystal.exe) and [private ZIP](dist/Crystal-0.3-Alpha-c-46-win32-x64-private.zip). Verified **3,475** payload files (inventory SHA-256 `7d187efb1ddedbb58ce28db99a05bb3c6e6f05a24c6a9f9c31c6da623867596d`, 10 workbench checksums, managed Jcode `575` files) and **3,482** ZIP entries (SHA-256 `87dc3098db19f704724d264aea687abc5d184fa2b734bafd1d8d6dd9a0215df5`). Branch `codex/c42-corrective`, built from `94be167` (`c-45`), preserving `c-45`, `c-44`, `c-43`, `c-42`, `c-41`, `c-40`, `c-39`, and `payload-c-13.json` untouched.

Key outcomes:
- **Chat & Workspace Developer UX**: Added code-block language headers & `Copy` buttons, safe clickable workspace file references (`path:line` validated via `scope.safeFile` opening directly in editor), `Open` action alongside `Diff` & `Rollback` in `#changes`, Markdown tables/blockquotes/comments (inert DOM), clear visual distinction between Thinking / Tool execution (with elapsed duration) / Assistant responses, sibling `.msg-meta` timestamps + elapsed execution time, smart scroll anchoring + `↓ Jump to latest`, `Escape` cancel shortcut, and webview draft persistence (`host.getState`/`setState`).
- **Jcode SDK Audit & Integrations**: Created [JCODE_CAPABILITY_MATRIX.md](JCODE_CAPABILITY_MATRIX.md) from pinned `protocol.js` v1.17 / `client.js` and integrated native **`Compact`** (`client.compact`) and mid-turn **`Queue`** (`client.softInterrupt`) with secret guards.
- **Verification**: **107/107 PASS** source & packaged `package-c-46`; real packaged `Crystal.exe c-46` GUI verified (`Copy`, clickable `py_service/pricing.py:1` editor open, elapsed `4.3s`, `Compact`, restart restore, independent Main/Side models); real polyglot multi-file coding passed `python -m unittest`, `node --test`, and `arduino-cli compile --fqbn arduino:avr:uno` (`882 bytes`, `exit 0`); cold/warm startup improved (`3,142 ms` / `2,112 ms`); `0` stray processes; `c-45` & `c-44` rollbacks verified.
- **Rollback**: Switch to `c-45` (`94be167`, `package-c-45\Crystal.exe`, ZIP SHA-256 `48ba4e9af4acded75d3020743b6b462b8dbc5745303e13c30f76904cfe39c887`) or `c-44` (`2956d59`).
- **Remaining Open**: Physical Arduino USB upload/serial (`0` ports), human-supervised `c-42` sign-off (`--supervised-live`), Windows `0xD1` driver BSOD (OS/driver layer), upstream Jcode at-rest encryption, Windows code signing, external redistribution review.

## Prior checkpoint (`c-45`)

**c-45 · Performance & Reliability Hardening · PARTIAL** — [Crystal.exe](.crystal-local/m7/package-c-45/Crystal.exe) and [private ZIP](dist/Crystal-0.3-Alpha-c-45-win32-x64-private.zip). Verified **3,475** payload files (inventory SHA-256 `77b95e49eb5b3796ec2a3550b83900b4d2835f4f41619484435df832b1e4ce30`, 10 workbench checksums, managed Jcode `575` files) and **3,482** ZIP entries (SHA-256 `48ba4e9af4acded75d3020743b6b462b8dbc5745303e13c30f76904cfe39c887`). Branch `codex/c42-corrective`, built from `2956d59` (`c-44`), preserving `c-44`, `c-43`, `c-42`, `c-41`, `c-40`, `c-39`, and `payload-c-13.json` untouched.

Key outcomes:
- **Memory & Lifecycle Hardening**: 60-second idle worker eviction with transparent SQLite reopen (`resumeKey`) in Brain (`brain/client.cjs`, `store.cjs`, `worker.cjs`) and Snapshots (`snapshots.cjs`, `snapshot-store.cjs`), plus lazy loading in `embedded.cjs` and `usage.cjs`. Settled idle private memory: **`1,231.1 MiB` (`1.20 GiB`)**, `extensionHost` reduced **`175.1 → 119.8 MiB` (`-55.3 MiB`)**; `< 1 GiB` floor documented honestly in [PERFORMANCE_REPORT.md](PERFORMANCE_REPORT.md).
- **Chat Bug Fixes**: Fixed duplicate history on 120s idle engine restoration (`chat.cjs` `reattach` + `chat.html` idempotent history), fixed focus/viewState cancelling idle timers permanently, fixed split-pane visible chat dropping first-click `Send`/actions (`panel.visible`), and added `server.unref()` in `agents-bridge.cjs`.
- **Live Verification (`c-45`)**: **105/105 PASS** source & packaged; **4 genuinely concurrent real Vilao agents** (`23.3 s`, 4/4 `unittest` PASS, 5th rejected, independent cancel PASS); **real Vision on `claude-haiku-5-5`** (traceback, circuit diagram, multi-element UI dashboard, 2-PNG multi-image, 3 negative rejections); **packaged `Crystal.exe c-45` Main + Side Chat GUI** (concurrent streaming, draft preservation, `Fetch Models` sync, real 126s idle timeout `2 → 0` `jcode.exe` & duplicate-free recall, 5 open/close cycles, restart restore, `0` stray processes).
- **Stability & Privacy**: Documented host BSOD `0x000000D1` (`122526-26359-01.dmp` + `LiveKernelEvent 0x1D4`, kernel/driver layer, NOT claimed resolved) and Jcode plaintext session storage evaluation in [STABILITY_REPORT.md](STABILITY_REPORT.md).
- **Rollback**: Switch to `c-44` (`2956d59`, `package-c-44\Crystal.exe`, ZIP SHA-256 `b5b6544a453c8119ffecf8491690ce6cc0aa2ea5b4065885df7797d0b40a8c01`) or earlier preserved rollbacks (`c-43`..`c-39`, `c-13`).
- **Remaining Open**: Physical Arduino USB upload/serial (`0` ports), human-supervised `c-42` sign-off (`--supervised-live`), Windows `0xD1` driver BSOD (OS/driver layer), upstream Jcode at-rest encryption, Windows code signing, external redistribution review.

## Prior checkpoint (`c-44`)

**c-44 · Unified Provider Architecture, Multi-Agent Isolation, Vision & Memory Optimization · PARTIAL** — [Crystal.exe](.crystal-local/m7/package-c-44/Crystal.exe) and [private ZIP](dist/Crystal-0.3-Alpha-c-44-win32-x64-private.zip). Verified **3,475** payload files (inventory SHA-256 `5358f826ff69bbcbb26bcc8f1bb783601d2efc717a7d5490415b2f6fa455bd0a`, 10 workbench checksums, managed Jcode `575` files) and **3,482** ZIP entries (SHA-256 `b5b6544a453c8119ffecf8491690ce6cc0aa2ea5b4065885df7797d0b40a8c01`). Branch `codex/c42-corrective`, based on `3ac6e1a` (`c-43`), preserving `c-43`, `c-42`, `c-41`, `c-40`, `c-39`, and `payload-c-13.json` untouched.

Key outcomes:
- **Unified Provider Registry & Side Chat**: Shared `providers.cjs` + `SecretStorage` across Main Chat, Side Chat (`crystal.workspace.sideChat`), and Native Agents (`agents-bridge.cjs` `catalog`/`fetchModels`/`markVerified`), with in-flight `fetchModels` dedup, non-destructive `onChange` sync preserving active turns/drafts, and split-pane `panel.visible` discovery support.
- **Native Agents & Guardrails**: Added `MAX_CONCURRENT_TURNS = 4` and `CRYSTAL_AGENT_DEPTH >= 2` anti-recursion guard. Verified two independent Native Agents in isolated workspaces (`WorkspaceA` `deepseek-v4.1-flash` syncing `· verified` back to Main Chat; `WorkspaceB` `claude-haiku-5-5` selected from synced Native Agents dropdown) plus restart recovery and `0` stray processes.
- **Vision**: Unified Main/Side Chat onto `agents-images.cjs` `pixels()` + conservative `supportsVision()`. Confirmed live vision inference through packaged `jcode.exe` on `claude-haiku-5-5` (blue PNG → `"Blue"`, red PNG → `"Red"`); unconfirmed models (`deepseek-v4.1-flash`, `zai-org/glm-5.3-flash`) stay strictly non-vision.
- **Memory & Tests**: Explained ~488 MiB working-set double-counting (`1,506.4 MiB` private vs `1,994.9 MiB` WS), added `120 s` idle engine release in `chat.cjs` and hidden-sidebar `publish()` gating in `sidebar.cjs`. **101 / 101 PASS** source and packaged `package-c-44`, `0` stray processes.
- **Remaining Open**: Physical Arduino USB upload/serial (`0` ports), independent human-supervised `c-42` sign-off (`--supervised-live`), plaintext local history encryption, Windows code signing, external redistribution review.

## Prior checkpoint (`c-43`)

**c-43 · Dynamic Model Discovery, Real-World QA & Arduino Verification · PARTIAL** — [Crystal.exe](.crystal-local/m7/package-c-43/Crystal.exe) and [private ZIP](dist/Crystal-0.3-Alpha-c-43-win32-x64-private.zip). Verified **3,475** payload files (inventory SHA-256 `b58308d9b1613c0788b1e674abe06b9fa2c003dc1ae503736c0c2f67958f04ea`, 10 workbench checksums, managed Jcode `575` files) and **3,482** ZIP entries (SHA-256 `c72a81a3d2128858246f85e133058ceaae196ec50730b2c860b7891d7459d110`). Built on `codex/c42-corrective` starting from `39270be` (`c-42`), keeping all `c-42` corrective fixes and preserving `c-42`, `c-41`, `c-40`, `c-39`, and `payload-c-13.json` untouched.

Key outcomes:
- **Dynamic OpenAI-compatible model discovery** (`339961a`): `providers.cjs`, `chat.cjs`, `chat.html`, `agents-bridge.cjs` fetch `GET /models` via backend (`Fetch Models` loading/ok/error states, `#modelFilter` searchable selector, `+ Model` manual add, per-profile `crystal.jcode.modelCatalog.v1` persistence, keep previous list on error, and `· verified` / `· discovered` / `· manual` badges keeping exact IDs unchanged).
- **Tests**: **98 / 98 PASS** source (`58.9 s`) and **98 / 98 PASS** packaged `package-c-43` (`60.7 s`), zero weakened assertions.
- **Real packaged GUI (`Crystal.exe` `c-43`)**: `Fetch Models` returned `7` real models from `https://api.vilao.ai/v1/models`; discovered model **`zai-org/glm-5.3-flash`** persisted across restart and ran 2 real Jcode turns (`read_file`, `create_file helper.py`, `edit_file app.py`, `powershell` `unittest` exit 0, `delete_file old_note.txt` confirmation, real `arduino-cli` `BlinkBug.ino` compile fail `exit 1` → AI fix → `exit 0`, native Monaco Diff, Markdown/syntax highlight, badge upgraded **`· discovered` → `· verified`** while unrun `deepseek-v4.1-flash` stayed `· discovered`, `0` stray processes). `delete_file obsolete.tmp` was legitimately rejected by the `.tmp` file allowlist (`Completed with tool errors`).
- **Remaining `NOT VERIFIED` / HOLD**: Native Agents supervised live audit from `c-42` (`C42_REMEDIATION.md`) remains open; physical Arduino USB upload & live hardware serial (`0` serial ports connected), live vision model inference, Windows code signing, and external redistribution review remain open.

## Prior checkpoint (`c-42`)

**c-42 corrective candidate · HOLD for supervised Vilao and independent review.** c-41 (29fcc19) was rejected by the independent audit (9f0541f). Its original report below is historical. Do not promote c-41. Retain c-40 and c-39. Use [the manifest](release/current-candidate.json) and [remediation matrix](C42_REMEDIATION.md), never the largest package number.

The source and packaged runs each passed 94 tests. The packaged desktop restarted and continued one loopback chat. No live model requests or GUI permissions were issued by the c-42 harness during this run. Human supervision is required before the next paid turn. Read the manual gate and the preflight failures in the report before running any acceptance harness. Do not reuse a paid lock. Unverified paths include simultaneous live UI decisions, fresh live diffs, live vision and long-duration resource behavior. Public distribution stays on hold.

## Historical c-41 implementation report (superseded by rejection)

**c-41 · Native Agents Full Jcode Integration · PARTIAL** — [Crystal.exe](.crystal-local/m7/package-c-41/Crystal.exe) and [private ZIP](dist/Crystal-0.3-Alpha-c-41-win32-x64-private.zip). Verified **3,474** payload files (inventory SHA-256 `d8d8cf7e614ac4f912b7fcfe5e68895f1449c70230ae784f023eeb66f75dd5c1`, 10 workbench checksums, managed Jcode `575` files `67081938a1651b32fe421c2d51d2313215dc04ee43c20bac87f658b1c7e4ffb9`) and **3,481** ZIP entries (SHA-256 `ccaf6513225d0368e309e61334e18115e6578dcbf33ce515d09111a8c6262792`). **`c-40` and `c-39` are preserved untouched as verified rollback candidates.**

Key outcomes:
- **Native Agents coding parity**: Integrated existing Jcode runtime (`jcode/runtime.cjs`, `jcode/tools.cjs`, `jcode/files.cjs`, `brain/client.cjs`, `snapshot-store.cjs`) into `agents-provider.cjs` + `agents-workspace.cjs` with zero duplicated coding engine. Fixed Windows `MAX_PATH` SQLite crash (`SQLITE_CANTOPEN`) via `aj/<16>/s` + `\\?\` extended-length path prefix, and resolved `c-40`'s `text_delta` vs `getHistory()` empty-row discrepancy.
- **Tests**: **85 / 85 PASS** against source and **85 / 85 PASS** against packaged `package-c-41` (zero weakened assertions). Stress harness `scripts/reliability-stress.cjs c-41`: 8 rapid cycles in `10,453 ms`, `0` leaked processes.
- **Real Native Agents GUI (`Crystal.exe` `c-41`)**: Full end-to-end coding workflow with live Vilao `deepseek-v4.1-flash`: 6 real `Allow Once` / `Skip` approvals (`find_symbol` Brain MCP, `read_file` × 2, failing `powershell` `unittest`, `edit_file pricing.py`, passing `powershell` `unittest`), `brain-events.jsonl` (`agent: "jcode", mode: "mcp"`), real `FileEditTracker` `changes-pane-monaco-diff` displaying `0.85`, `ProjectNativeBeta` workspace isolation, full restart session restore (`9629d992-a6e5-4932-9f35-40c39d99b521`), Live Turn 2 recall (`apply_tier_discount`), token usage (`32,032/1,072` + `9,554/126`), and `0` stray processes. See [LIVE_GUI_VERIFICATION.md](LIVE_GUI_VERIFICATION.md).
- **Performance vs `c-40` / `c-39`**: Cold `3,079 ms` (`-1.1%` vs `c-40`), warm `2,057 ms` (`-2.4%` vs `c-40`), streaming `785 ms` / `34` mutations (`-86.2%` vs `c-39`), second Jcode open `232 ms` (`-52.7%` vs `c-39`), `0` leaked processes. See [PERFORMANCE_REPORT.md](PERFORMANCE_REPORT.md).
- **Open / `NOT VERIFIED`**: Physical Arduino USB flashing & live serial, live vision model inference, Windows code signing, and external redistribution review. Overall status: **`PARTIAL`**.
- **Deliverables**: [ACCEPTANCE_REPORT.md](ACCEPTANCE_REPORT.md) · [ENGINEERING_AUDIT.md](ENGINEERING_AUDIT.md) · [BUG_FIX_REPORT.md](BUG_FIX_REPORT.md) · [PERFORMANCE_REPORT.md](PERFORMANCE_REPORT.md) · [LIVE_GUI_VERIFICATION.md](LIVE_GUI_VERIFICATION.md).

## Rollback baseline (`c-40`)

**c-40 · Extended engineering, Group B completion, performance, reliability and live GUI verification · PARTIAL** — [Crystal.exe](.crystal-local/m7/package-c-40/Crystal.exe) and [private ZIP](dist/Crystal-0.3-Alpha-c-40-win32-x64-private.zip). Verified **3,473** payload files (inventory SHA-256 `dddd258773a0923934af234b45f486f42198bc29f47b9da619eedc0d047c5188`, 10 workbench checksums, managed Jcode `575` files `67081938a1651b32fe421c2d51d2313215dc04ee43c20bac87f658b1c7e4ffb9`) and **3,480** ZIP entries (SHA-256 `7570b172667c1d7823d72aeddc19c3fb05d9805450945741d27bc0ba939423bb`). **`c-39` is preserved untouched as the verified rollback candidate.**

Key outcomes:
- **Tests**: **81 / 81 PASS** against source and **81 / 81 PASS** against packaged `package-c-40` (zero manual Playwright env setup, zero weakened assertions). Stress harness `scripts/reliability-stress.cjs c-40`: 8 rapid Jcode cycles in `10.3 s`, `0` leaked processes.
- **Performance vs `c-39`**: Streaming 1,200 chunks **`5,687 ms` → `784 ms` (`-86.2%`)**, p95 lag **`65.2 ms` → `2.5 ms` (`-96.2%`)**, DOM mutations **`1,201` → `34` (`-97.2%`)**; second Jcode open **`491 ms` → `231 ms` (`-53.0%`)**. See [PERFORMANCE_REPORT.md](PERFORMANCE_REPORT.md).
- **Live GUI (`Crystal.exe` `c-40`)**: Embedded UI, Terminal, Local Preview loopback, Live Vilao Turn 1 (`18.6 s`, 5 real tool approvals incl. Brain MCP `find_symbol` + Python `unittest`, native Monaco Diff, Crystal Usage `Custom Provider (Jcode)` + alert), restart & restore, settings persistence, simultaneous 2-tab lock, Native Agents window, crash recovery `.bak`, `ProjectBeta` isolation, and `0` stray processes all **PASS**. Turn 2 live recall was aborted client-side by a selector typo (`turn2.submitted`, not retried). Hardware upload/serial and live vision remain **NOT VERIFIED**. See [LIVE_GUI_VERIFICATION.md](LIVE_GUI_VERIFICATION.md).
- **Deliverables**: [ACCEPTANCE_REPORT.md](ACCEPTANCE_REPORT.md) · [ENGINEERING_AUDIT.md](ENGINEERING_AUDIT.md) · [BUG_FIX_REPORT.md](BUG_FIX_REPORT.md) · [PERFORMANCE_REPORT.md](PERFORMANCE_REPORT.md) · [LIVE_GUI_VERIFICATION.md](LIVE_GUI_VERIFICATION.md).

## Rollback baseline

**c-39 · Hardening, lean refactor and single-build retention** — [Crystal.exe](.crystal-local/m7/package-c-39/Crystal.exe) and [private ZIP](dist/Crystal-0.3-Alpha-c-39-win32-x64-private.zip). Verified **3,472** payload files (inventory SHA-256 `612e9dad36f132c105921486fc1c464261100070c050d50b7480f84f756196c4`, 10 workbench checksums) and **3,479** ZIP entries (SHA-256 `ec8280ec569dab85a9d502227735dc32b03e64d08abaddb2538c32c66f3defa5`).

Delivered Group A and Group C improvements:
- **A.1** Fixed Browser Agents `package-c-*` pin regex in `browser-agents.cjs` (`pinnedLauncher`) for `c-20+` stages while preserving SHA-256 verification.
- **A.2** Enforced actual decompressed byte bounds in `registry/open-vsx-sign/verify.mjs` `readEntry()` and added `scripts/open-vsx-sign.test.cjs` (spoofed ZIP header rejected before network fetch, valid 64-byte control reaches fetch).
- **A.3** Added `setupScript()` source fallback to `scripts/m8-setup.ps1` in `arduino.cjs`.
- **A.4** Logged `jcode` Brain MCP lookups via `brain/integration.cjs` `log()` in `panel.cjs` and added `jcode` support (`Custom Provider (Jcode)`) in `usage.cjs`.
- **C.8** Updated `scripts/m10-stage.mjs` to overlay `registry/open-vsx-sign`, hardlink unchanged baseline files, and preserve `product-c-13.json`; updated `scripts/jcode-archive.ps1` for Windows PowerShell 5.1 compatibility; added `scripts/prune-builds.mjs` and pruned older builds/archives in `.crystal-local/m7` and `dist/` so only `c-39` is retained (plus `payload-c-13.json`, `product-c-13.json`, `.crystal-local/VSCode-win32-x64`, `sidebar-sdk`, and reservation receipts). `profile-TFpwnc` remained on disk due to locked log files (`Git.log`, `GitHub.log`, `GitHub Authentication.log`, `exthost.log`, `extHostTelemetry.log`) held by another process; post-prune `jcode-verify.cjs c-39`, `m7-release.mjs verify c-39`, and `payload-c-13.json` baseline resolution (`0` missing) all passed.
- **C.9** Updated `.gitignore`, `release/current-candidate.json`, `README.md`, and `KNOWN_ISSUES.md` to `Crystal 0.3 Alpha` / `c-39`.
- **C.10** Folded `home.cjs` into `usage.cjs` (removed `home.cjs` and unused `usage` emitter/return API), extracted `brain/tree.cjs` from `panel.cjs`, and moved Serial Monitor and Embedded MCP bridge logic out of `embedded.cjs` into `serial.cjs` (`createMonitor`) and `embedded-tools.cjs` (`createBridge`).

**Tests**: **71/73 PASS** against source and **71/73 PASS** against packaged `package-c-39` (with `PLAYWRIGHT_BROWSERS_PATH=D:\Crystal\.crystal-local\c13\browsers`). The 2 failing tests are the untouched Group B.5 CDP tests in `scripts/browser-agent.test.cjs` that hardcode `%LOCALAPPDATA%\ms-playwright\chromium_headless_shell-1228`. No live model inference, visible desktop launch, or hardware upload was run.

**c-38 · Chat progress branding** — Superseded on disk by `c-39` (pruned). Same Jcode preview limits as c-37 below. Both desktop stylesheets embed the approved Crystal SVG on the working indicator. Verified 3472 payload entries. Inventory SHA-256 `2b970b1f6a7efe488e09b7907b16cce33eab62f643dd3775b9fb46d9fc49f36a`. The first isolated window closed before observation. After loading scripts/desktop-environment.ps1 and calling Preserve-GitConfigForDesktop, `node scripts/jcode-agents-probe.cjs c-38 --icon` passed on rerun. Native Agents showed a 12×12 progress element with the Crystal background and all upstream artwork and fallback glyph hidden. Offline missing-key path only. No added inference.

**c-37 · Native Agents chat preview** — [Crystal.exe](.crystal-local/m7/package-c-37/Crystal.exe). Vibe Mode opens the native Agents window for the editor workspace. Use the status bar, Ctrl+Alt+1 with workbench focus or Crystal: Vibe Mode. New editor workspaces start in Developer Mode. Existing editor layouts remain available. Switch Workspace Mode → Classic Chat keeps the previous tool-capable experience. Jcode is the local fallback when no provider has been picked. First launch may show optional Copilot onboarding. Continue without signing in for Jcode. Keep Workspace Trust decisions with the user.

One approved Vilao turn succeeded through the packaged Agents UI after the user confirmed rotation. Budget exhausted. Do not repeat. See [evidence](evidence/m111/agents-c37.md). This preview requires VILAO_API_KEY in the launch environment. It supports plain chat only. Before expanding it, bind tools to the native session's verified folder and trust changes, implement approval forwarding, and verify cancellation, streaming and restart recovery separately. Do not promote this preview as a replacement for the full c-33 distribution.

## Protected private release

**c-33 · Crystal 0.3 Alpha · M11.1 stabilization · private Windows x64**

Run [Crystal.exe](.crystal-local/m7/package-c-33/Crystal.exe) at `D:\Crystal\.crystal-local\m7\package-c-33\Crystal.exe` or extract the entire [private ZIP](dist/Crystal-0.3-Alpha-c-33-win32-x64-private.zip) from `D:\Crystal\dist\Crystal-0.3-Alpha-c-33-win32-x64-private.zip`. Product commit `01a54c7`, final checkpoint tag `crystal-c33-private`. c-30 stays at `crystal-c30-protected`. No M12 work.

**PASS** on 69/69 source tests and 69/69 packaged tests, fresh GUI DeepSeek inference via Vilao, approved Brain and Browser calls, multi-file edits and tests, diff review, corrected completion status, four normal restarts, two injected interrupted snapshots, two-window ownership transfer, cancellation during Uno compilation, official vendor launches and packaged process cleanup. Read [M11.1 acceptance](M11_1_RELEASE_REPORT.md) and [measurements](evidence/m111/acceptance.json) for test scope and the initial failed probes. Restore an existing session from Recent sessions. Close its chat in the owning window before opening it elsewhere. M9 review remains workspace-specific.

**NOT VERIFIED** for vision, hardware and public distribution. Keep the build private and unsigned. Local history is plaintext. The Vilao key appeared in an earlier PowerShell tool error. Revoke and rotate that credential before continued use. To audit results without inference, run `node scripts/m111-receipt.cjs` on this machine with the isolated test state intact. Do not repeat paid test phases.

## Previous checkpoint

**c-30 · Crystal 0.3 Alpha · M11 Jcode coding agent · private Windows x64**

Launch [Crystal.exe](.crystal-local/m7/package-c-30/Crystal.exe) at `D:\Crystal\.crystal-local\m7\package-c-30\Crystal.exe`. Extract the whole [private portable ZIP](dist/Crystal-0.3-Alpha-c-30-win32-x64-private.zip) at `D:\Crystal\dist\Crystal-0.3-Alpha-c-30-win32-x64-private.zip`. Product commit f5cd498. See the current evidence linked below. Recover c-24 from tag `crystal-c24-protected`.

Open a trusted local folder, choose New chat → Custom Provider · Jcode and select the Vilao model. Use Providers to configure model pricing. New chat opens a separate tab. Stop cancels current work. Retry restores a draft for review. Use Diff and Rollback on changed files or open Snapshots. Review the scope of each shell approval because the shell has the Windows user's rights.

**PASS** for 66/66 source and 66/66 staged tests, 3,469 staged files, 10 workbench checksums and 3,476 ZIP entries. Live Vilao DeepSeek V4.1 Flash created, fixed and reviewed a multi-file Python project across c-25 through c-28. After restoring the session on c-28 the model added valuation tests, reproduced two errors and fixed both. All 13 Python tests passed and both native diffs reopened after restart. The exact compiled Uno sketch hash, byte-identical rollback, denied deletion, blocked follow-up tool and cancellation passed. c-28 verified saved conversations, native diffs after a forced test-host crash, cleanup and concurrent tabs using those sessions.

c-30 recovered an interrupted Jcode save from its matching backup and journal after c-29 rejected a redirected path. The desktop showed the previous session and both valuation diffs. The content hash matched all 42 pre-repair records. The last live model turn was on c-28. c-29 and c-30 changed only recovery and tests.

**NOT VERIFIED** for fresh paid inference specifically on c-30, simultaneous ownership in two separate GUI windows, vision inference, active compiler cancellation under load and public release. Next verify the separate-window case where supported and test vision only with a configured capable model. Keep the build private and unsigned pending clearance. Local conversation history remains plaintext. See [release report](M11_RELEASE_REPORT.md), [acceptance matrix](evidence/m11/acceptance.json) and [desktop log](evidence/m11/desktop.jsonl) for stage-specific failures and verification. Use the receipt script offline to avoid repeated paid requests.

## Previous c-24 checkpoint

**c-24 · Crystal 0.3 Alpha · Custom Providers, private Windows x64**
Launch [Crystal.exe](.crystal-local/m7/package-c-24/Crystal.exe) at `D:\Crystal\.crystal-local\m7\package-c-24\Crystal.exe`. The [portable ZIP](dist/Crystal-0.3-Alpha-c-24-win32-x64-private.zip) is `D:\Crystal\dist\Crystal-0.3-Alpha-c-24-win32-x64-private.zip`. Extract the whole folder. Previous builds are preserved.

Open one trusted local folder. Choose New chat → Custom Provider · Jcode → Open chat. Use Providers to save a profile in Crystal, or use the existing Vilao environment entry. Select a model and send. History is scoped to this project. Open Snapshots to review and restore edits.

Verified on this PC with live Vilao deepseek-v4.1-flash through the pinned Jcode v1.11.7 harness. Connection discovery, streaming, tool events, read and edit, the approved PowerShell command, Arduino Uno compilation, native diff, byte-identical rollback, recovery after full desktop restarts and in-stream cancellation passed. The final suite passed 58/58 in each run. The staged inventory verified 3,466 files plus 10 workbench checksums. The ZIP verified 3,473 entries. See [engineering report](JCODE_REPORT.md), [machine receipt](evidence/jcode/acceptance.json) and [desktop checks including failures](evidence/jcode/desktop.jsonl).

Keep private. The Windows build is unsigned and public redistribution review remains open. Initial c-22 path failure and c-23/c-24 ignored project and Git environment failures are documented. Use a separate Git fixture and a clean launcher environment. The desktop diff check now waits for the actual lines. Do not replay paid tests automatically. No hardware upload, live image test, induced rate limit or new paid Claude or Antigravity test. Browser and Brain were exercised offline. The real key came from the user environment. The masked key entry and SecretStorage path have deterministic tests only. History is local plaintext. File writes are scoped to existing eligible files. Use a new chat for another model.

## Previous c-21 checkpoint

**c-21**. [Portable executable](.crystal-local/m7/package-c-21/Crystal.exe). Explorer now defaults to the secondary sidebar. Preserve explicit layout customizations. See [verification](M10_REPORT.md).

## Previous c-20 checkpoint

**c-20 · Chat handoff**. [Current executable](.crystal-local/m7/package-c-20/Crystal.exe). Successful local agent launch disposes only the originating New chat panel. Drafts still need manual paste and send. See [checks](M10_REPORT.md).

## Previous c-19 checkpoint

**c-19 · Crystal project trust picker**. Launch [Crystal.exe](.crystal-local/m7/package-c-19/Crystal.exe). The Projects folder button opens a single local directory picker with explicit Open and Trust. The composer offers Select and Trust. The native File menu retains ordinary opening. Restricted projects keep a Manage Workspace Trust action. No existing grants or vendor permissions changed. See [verification and limits](M10_REPORT.md).

## Previous c-18 checkpoint

**Chat hotfix c-18**. Open [Crystal.exe](.crystal-local/m7/package-c-18/Crystal.exe). Enter and the button open the selected official view without a project picker in an empty window. Shift+Enter inserts a line. Drafts still require paste and send in the vendor UI. See [validation](M10_REPORT.md). Keep the c-17 limitations below.

## Previous c-17 checkpoint

**M10 A–F · Crystal 0.3 Alpha c-17 · PARTIAL**. [Current candidate](release/current-candidate.json) and [evidence](M10_REPORT.md). Open `.crystal-local/m7/package-c-17/Crystal.exe`. The new profile has separate extension storage. Alt reveals the menu. Ctrl+Alt+1/2/3 switch Chat, Developer and Arduino. Keep c-13 intact and ignore intermediate c-14 through c-16.

Next, verify native session resume after restart and sidebar rollback on a trusted disposable project. Investigate the Antigravity command listing error with supported vendor diagnostics. No live submissions authorized. Preserve c-13 SketchLab decisions and settings. Do not reuse 0.2 installer scripts for 0.3.

## Previous c-13 checkpoint

**c-13 stabilization · PARTIAL**. Read [current candidate](release/current-candidate.json) and [engineering report](C13_REPORT.md) before selecting a package. Use the manifest executable and `pwsh -NoProfile -File scripts/c13-verify.ps1 -Restore`. C: browser cache showed SideBySide launch failures. The verified runtime is in the isolated project cache. The earlier c-13-preflight directory is forensic evidence only. No new milestone is authorized.

One Claude and two Antigravity turns consumed. No remaining authorized submissions. Browser protocol and both live firmware workflows passed after manual consent. Antigravity initially reported missing tools. A separately approved fresh session with explicit project tool names passed. Do not assume reliable first-turn discovery. The marked edit was on disk at verification and native review remained open. Leave that choice to the user. Keep the grants isolated in SketchLab. The desktop driver closes its test window on timeout.

## Previous c-12 checkpoint

**M9 c-12 · PARTIAL**. [Snapshots report](M9_REPORT.md). 45 automated checks passed. Use c-13 or later for new stages. When visible testing and separate model requests are authorized, open a disposable trusted project, wait for the tracked count, make one change per official agent, inspect Before and After and roll back from the editor and timestamp. Verify bytes, inverse entries and persistence after reopening. Never attribute a batch to a vendor solely by its timestamp.

**M8 c-11 · PARTIAL**. Use [Arduino Activity Bar update](M8_REPORT.md) in place of c-10. Check the infinity icon from Developer and Vibe when desktop testing is permitted, then verify saved sketch reopening and Output. 42 automated tests passed. Preserve c-11 and stage future work in c-12 or later.

**M8 c-10 · PARTIAL**. See [report and reproduction steps](M8_REPORT.md) and [automated results](evidence/m8/regression.txt). Private portable executable at `D:\Crystal\.crystal-local\m7\package-c-10\Crystal.exe`. Close other 0.2 Alpha instances normally before switching builds. Preserve c-6 for pinned Browser launchers. Stage future changes in a new directory.

1. When visible testing is permitted, open one trusted local folder, switch Vibe → Embedded → Developer, save a sketch, select board options, restart and verify restored selection, output and Problems.
2. With an identified test board, safe wiring and explicit authorization, check the USB driver and port, cancel an upload first, then verify an approved flash, reconnect, serial contention, plot and exports. COM7 and COM8 were Bluetooth devices. Never use either as a presumed board.
3. With a separate model budget, connect each vendor in a disposable project using Embedded MCP + Brain. Verify discovery, approved compile, diagnostics, reviewed proposal and revocation. Share only an explicitly reviewed serial excerpt. No live vendor coverage in M8.

## Previous private checkpoint

M7 c-9 visually approved and closed for private use. Outstanding browser, metrics and layout checks remain PARTIAL. This supersedes earlier pending sign-off notes.

**c-9 · Vibe UI · PARTIAL**. New chat opens a centered project and provider launcher. A nonempty draft is copied only on Copy & open. Paste in the official agent to send. Existing tabs stay open. The empty editor can show the launcher on Vibe entry. The sidebar places search and primary actions above Projects and Recents. More contains Explorer, Browser Agents and native histories. Keep c-6 for the existing browser launchers.

35 regression tests passed. Both browser descriptors validated. Verified 2,869 inventory files, SHA-256 of inventory 22878af6a49e323dd1c48dd3e78cf9c2351394846422aaad5a1429a0b07b7ddd. Headless sidebar-audit.cjs and vibe-preview.cjs verified the packaged components and message dispatch. The preview uses supplied theme tokens and a test bridge. No visible workbench or paid request. Verify actual editor handoff, folder switching and visual approval when permitted.

**c-8 · One-click Auto Edits**. Removed the Crystal confirmation and off notification. Three targeted tests passed using packaged files, including a simulated status item and both CLI help checks. Verified 2,867 inventory entries and both existing D:\test browser descriptors. Native desktop interaction remains unverified. Provider prompts are unchanged.

**c-7 · CLI edit mode · PARTIAL**. Sidebar launches in one trusted local folder can opt into Claude Code acceptEdits or Antigravity accept-edits. Default off. Enabled launches use CLI editor terminals. Switching off affects future launches only. Existing processes, native extension chats and approvals remain under provider control. No common public live extension switch was found. Browser permissions remain independent. Keep c-6 for the pinned existing browser stdio launcher. Both existing descriptors validated with c-7. No project setting or provider consent changed.

35 Node tests passed, including a simulated status item, actual CLI help checks for launch and resume arguments and headless browser fixtures. The component audit passed. No visible desktop, model submission or live edit was tested. When permitted, verify opt-in, actual edits, session exit, off and native new conversation in a disposable trusted project. Inventory hash for 2,867 verified c-7 files is 3788117f49fae8ddad61c33b446b7d11ba2db1ba131bf4f4e9d942021bcb1394.

**c-6 · Browser Agents · PARTIAL**. [Integration and verification](BROWSER_AGENTS.md). Private setup and D:\test now target c-6. Verify both MCP handshakes on next permitted launch. No paid requests authorized.

[M7-A sidebar](M7A_REPORT.md) is PARTIAL on `native-workbench`. The private setup helper targets c-4. The [previous native preview](NATIVE_WORKBENCH_REPORT.md) is c-3. Keep windows closed until the user permits interactive checks. Then run the desktop checklist in the report and obtain explicit visual approval. No model budget is active.

- **Milestone** [Crystal 0.2 Alpha development candidate](M7_REPORT.md), tag `crystal-0.2-alpha-dev-m7` on branch `m7-experience`. M3 automatic context delivery remains experimental. External release is on hold.
- **Stable baseline** `crystal-0.1-alpha-rc1` stays at 43cf81d on branch `rc1`. The [verified 0.1 Alpha package](release/rc1.json) and its original launch path remain available.
- **Upstream revision** Code - OSS `1.151.1` at `5333c1dd678257d8b3d71cbd683e0923ad2d3d0d` in `upstream/code-oss`.
- **Completed** M0-01 through M0-08, including T01–T07 on the pinned baseline. See [TASKS.md](TASKS.md) for acceptance evidence.
- **Completed** M1-01 including real vendor tasks, Claude gateway, shared MCP and session continuity. [M1 verification](M1_REPORT.md)

- **Completed** M2-01. Native tree, persistent branch-scoped store, reviewed memory, nine read-only MCP tools, two clients and benchmarks. [M2 report](M2_REPORT.md) · [Usage](extensions/crystal-foundation/BRAIN.md)

## Decisions and current results

Track stable upstream with a submodule. Keep Crystal identity and future product changes in the parent repository. The local index and memory use SQLite with explicit provenance. The working package uses the same M1 executable and a refreshed built-in extension. Do not repackage the IDE for isolated extension changes.

On M0 Code - OSS, both official extensions activated and made exact one-line fixture edits. Claude used the existing gateway, and both agents independently invoked the shared MCP probe. The restarted process restored both original conversations and both agents returned their original markers on new requests. The packaged M1 repeated both live workflows with two GUI submissions per vendor. The user approved the Claude MCP request. Auto billing compatibility and additional permission modes were outside this gate.

| Path | Purpose |
| --- | --- |
| [M0_REPORT.md](M0_REPORT.md) | Audit status and critical gates |
| [evidence/M0.md](evidence/M0.md) | Build environment, exact commands, logs, and package hashes |
| [evidence/M0_FINAL.md](evidence/M0_FINAL.md) | Final T01–T07 matrix and sanitized live evidence |
| [upstream/code-oss/build/npm/preinstall.ts](upstream/code-oss/build/npm/preinstall.ts) | Pinned prerequisite code |
| [upstream/code-oss/product.json](upstream/code-oss/product.json) | Upstream product configuration boundary |
| [upstream/code-oss/scripts/code.bat](upstream/code-oss/scripts/code.bat) | Upstream Windows runner |
| [TEST_PLAN.md](TEST_PLAN.md) | Runtime, integration, and packaging verification |

## Next action

Review the [M7 scope and remaining gates](M7_REPORT.md). The candidate is staged in `.crystal-local/m7/package-c`, separate from 0.1 Alpha. The unsigned 0.2 setup and manifests are in `dist/m7`. Use the [candidate guide](M7_RELEASE.md) for build and launch instructions. Review signing, third-party rights and registry policy before external distribution.

M7 spent the two approved model requests, one per vendor. The restart checks used no additional requests. Keep the reservation receipts in the ignored M7 audit directory. New turns require a new budget. The temporary M7 installation has been removed. The isolated test profiles remain for evidence.

The stable RC1 artifact remains verifiable with `rtk proxy node scripts/rc1-check.cjs`. Review its [known issues](KNOWN_ISSUES.md) and [release decision](FINAL_REPORT.md) separately.

RC1 spent one approved prompt per vendor. No further requests authorized. Both assertions passed. Claude’s change remains in the disposable rc1-audit fixture. Antigravity restored its original file after the user rejected that edit. Both grants were removed. Recovery repositories and withdrawn setup are in the ignored RC1 lab. Preserve the spent reservations. See [reproduction instructions](BUILD_RC1.md).

Initial tests found restoration timing and an offscreen composer. The revised gate verifies both native view bounds across the run. A check looking for a diff after cancelling web preview timed out. Focus the changed file before review or choose it in Source Control. Git diff and preview passed independently. M5 covered interruption mid-switch. Exact restoration of arbitrary custom sidebar placements is outside the editor geometry snapshot.

The user authorized M4 after the [explicit integration gate](evidence/m3/explicit.json), now PASS. Two approved Claude prompts were spent. Both returned exact reviewed decisions and filenames. No further sends authorized. The isolated workbench was closed, the grant and synthetic files removed and the original project configuration verified.

Use **Read-only MCP only** or **Crystal Brain → Preview Task Context for Manual Sharing**. Review the exact payload, copy only if suitable and paste in the official composer. Clipboard transfer and use after paste passed for Claude. Antigravity retrieved both values through MCP with a pre-existing GEMINI.md preserved. Automatic delivery remains experimental. Do not repeat Claude hook trials. The Inspector's M3 counts are historical.

M5 used all five approved requests (two Claude and three Antigravity), including a separately authorized rejection. No further requests authorized. [Live evidence](evidence/m5/live.json) shows both exact lookups before and after restart, two user-accepted edits and one independently rejected edit. User attested to the Claude acceptance. All grants were revoked. The ignored fixture retains the reviewed Foundation copy and its two accepted changes. Preserve existing reservations. Run `rtk proxy node scripts/m5-check.cjs` for offline receipt checks. No Manager, Swarm or hook experiments.

M2 used no model turns. The M1 budget is exhausted. Do not submit further agent turns without new authorization. Use the [efficient regression procedure](TEST_PLAN.md) and [sanitized final checks](evidence/m1/checks.json). Playwright returned a launcher PID on Windows. The verifier follows it to the real package and extension host. UI Automation alone left the Claude send button disabled. Playwright text input worked. If a vendor changes its UI, require a unique composer or use manual submission. Taskbar appearance remains unverified.

Use [M2 reproduction steps](M2_REPORT.md) for regression. SQLite crash rollback passed. Irrecoverable disk corruption requires restoring a backup. If a project changes outside a watcher, use Refresh Project Index. Entry-point names and lightweight parsers are heuristic. Under had existing changes and was benchmarked in place with edits restricted to a disposable snapshot. The Crystal query for runtime session continuity missed the top five.

The Open VSX verifier, first-party extension and gallery configuration can be reapplied to the same approved build with `rtk proxy node scripts/foundation-overlay.mjs`.
