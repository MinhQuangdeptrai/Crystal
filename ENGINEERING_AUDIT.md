# Crystal Engineering Audit (`c-39` → `c-40`)

## Scope and baseline

- **Starting checkpoint**: Crystal 0.3 Alpha `c-39` (`345be77`, `71/73 PASS` without manual Playwright env).
- **Target candidate**: Crystal 0.3 Alpha `c-40` (retaining `c-39` untouched for rollback).
- **Pinned upstream**: Code - OSS `1.151.1` (`5333c1dd678257d8b3d71cbd683e0923ad2d3d0d`) — submodule tree verified clean.
- **Pinned runtime**: Jcode `1.11.7` (`632b29e76cfe615b0e34253b025a10447ad241c3`).

## Phase 1 — Group B Recovery & Completion

Historical `M7-B` (Usage Center truthfulness, documented in [M7_PLAN.md](M7_PLAN.md) and [evidence/m7/B.md](evidence/m7/B.md)) remained valid and was extended in `c-39` to track `jcode` MCP calls separately from provider billing cards. The 3 unfinished engineering items from Group B were completed:

| Item | Deliverable | Status |
| --- | --- | --- |
| **B.5 Playwright browser discovery** | [scripts/playwright-support.cjs](scripts/playwright-support.cjs) auto-discovers `PLAYWRIGHT_BROWSERS_PATH` (`.crystal-local/c13/browsers`, then `%LOCALAPPDATA%\ms-playwright`) and resolves `chrome-headless-shell.exe` dynamically from `playwright-core/browsers.json`. Wired into `browser-agent.test.cjs`, `chat-launch.test.cjs`, `jcode.test.cjs`, `m11.test.cjs`, `m8.test.cjs`, `sidebar-audit.cjs`, `vibe-preview.cjs`, and `m7-desktop.cjs`. Both CDP tests pass with zero weakened assertions. | PASS |
| **B.6 `agents-provider.cjs` IPC bridge** | [extensions/crystal-foundation/jcode/agents-bridge.cjs](extensions/crystal-foundation/jcode/agents-bridge.cjs) provides a token-authenticated (`timingSafeEqual`, mode `0o600` descriptor containing zero secrets) local named-pipe bridge from the Extension Host (`SecretStorage` + custom provider catalog) to the separate `agentHostMain` utility process. Falls back to `process.env.VILAO_API_KEY` when absent. Verified with unit tests (custom endpoint + `SecretStorage` key with `VILAO_API_KEY` unset, tampered token rejection) and desktop `Vibe Mode` launch. | PASS |
| **B.7 Source-level upstream patch vs minified overlay** | Generated [patches/code-oss-1.151.1/crystal-upstream.patch](patches/code-oss-1.151.1/crystal-upstream.patch) covering all 7 upstream TypeScript/CSS edits (`layout.ts`, `workspace.contribution.ts`, `workbench.contribution.ts`, `explorerViewlet.ts`, `sessionTypePicker.ts`, `chatWorkingLogo.css`, `agentHostMain.ts`), verified with `git -C upstream/code-oss apply --check`. Extracted [scripts/workbench-overlay.mjs](scripts/workbench-overlay.mjs) replacing hardcoded minified names (`first2`, `configuration2`) with structural regex captures and uniqueness assertions. | PASS |

### Upstream integration evaluation

Keeping **both** `crystal-upstream.patch` (for full Code - OSS upgrades/rebuilds) and `workbench-overlay.mjs` (for fast `1.151.1` staging from precompiled artifacts without a multi-minute TS rebuild) avoids both brittle minified-name coupling and unnecessary rebuild cost during stabilization.

## Phase 2 — Architecture & Security Audit Findings

| Area | Finding | Severity | Disposition |
| --- | --- | --- | --- |
| **Extension-host blocking** | `jcode/files.cjs` and `usage.cjs` called `spawnSync('git')` directly on the Extension Host thread. | High | **Fixed** — added async `gitAsync`, `identityAsync`, `ignoredPathAsync`, `inventoryAsync` in [brain/scope.cjs](extensions/crystal-foundation/brain/scope.cjs) and switched callers (`jcode/files.cjs`, `usage.cjs`). Worker threads retain sync versions. |
| **Redundant I/O on session open** | `jcode/runtime.cjs` `verify()` re-read and SHA-256 hashed all 575 runtime files (~40 MB) on every session open/attach. | Medium | **Fixed** — added `bigint` stamp cache keyed by canonical dir; still re-verifies `inventory.json` SHA-256, `lstat`s every entry, rejects symlinks/extras/missing files, and re-hashes on any stamp mismatch. |
| **Streaming `O(N²)` DOM thrash** | `jcode/chat.html` re-parsed full accumulated Markdown on every `text_delta` chunk (`1,201` DOM mutations per 1,200-chunk burst, p95 lag `65.2 ms`). | High | **Fixed** — immediate first-chunk render + `20 ms` coalescing with synchronous flush before non-delta events. |
| **Broken resume after disconnect** | `jcode/chat.html` `case 'choices'` re-selected the disconnected session `uid` after `status: disconnected`, preventing `onchange` from firing on retry. | Medium | **Fixed** — ignore `m.selected` while `offline === true`. |
| **Silent `maxBuffer` misreporting** | `jcode/tools.cjs` checked `if (e.killed)` only; under `job.exe`, exceeding `32768` bytes throws `ERR_CHILD_PROCESS_STDIO_MAXBUFFER` with `e.killed === false`, yielding `"Denied, unavailable or unsafe result."`. | Medium | **Fixed** — check `e.killed \|\| e.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER'`. |
| **Git watcher leak & deferred trust** | `panel.cjs` pushed Git listeners without deduplication or cleanup on repo close, and skipped setup if Workspace Trust was granted after launch. | Medium | **Fixed** — tracked in `watchedRepos` Map, disposed on close/deactivate, initialized via idempotent `initGitWatcher()` on startup and `onDidGrantWorkspaceTrust`. |
| **History wipe on log cap** | `brain/integration.cjs` `log()` called `fs.truncateSync(file)` at 256 KiB, destroying all recent usage records. | Medium | **Fixed** — rolling newline-aligned ~128 KiB tail retention with atomic temp+rename and mode `0o600`. |
| **CDP / controller lifecycle leak** | `browser-tools.cjs` did not dispose `onDidReceiveMessage` / `onDidClose` listeners or reset `controller` immediately when a browser tab crashed; `jcode/chat.cjs` leaked `controller`/`browserListener` if `runtime.open()` failed. | Medium | **Fixed** — listener disposal, `onDisconnect` callback, and `try/catch` cleanup on failed start. |
| **Corrupted metadata & unhandled rejection** | `jcode/chat.cjs` `rows()` and `sidebar.cjs` `refresh()`/`handoff()` assumed valid state objects; `onDidGrantWorkspaceTrust` dropped `handoff()` rejections. | Low | **Fixed** — runtime shape validation, `uid` deduplication, and `.catch(() => {})`. |
| **Serial process orphan risk** | `serial.cjs` spawned `powershell.exe` directly without Job Object ownership. | Low | **Fixed** — uses `jcode/job.cjs` `owned()` when `job.exe` is present (graceful source fallback). |
| **Template re-reading & UI polish** | Repeated `readFileSync` for static HTML; `#project` lacked `white-space: nowrap`; `serial.html` lacked `:focus-visible` and `:disabled` styles; `arduino.html` used `float: right` on `#result`; `#status` lacked error foreground styling. | Low | **Fixed** — lazy template caching and targeted CSS/accessibility fixes. |

## Remaining known boundaries (not rewritten)

- **Native Agents `c-37+`** remains a plain-chat preview without tool/approval forwarding, cross-restart history restoration, or live streaming deltas (requires a future upstream-aligned Agent Host approval bridge).
- **Local Jcode session history** remains plaintext inside `%LOCALAPPDATA%\Crystal\Jcode\...`.
- **Open VSX verifier** trusts Open VSX HTTPS key distribution without an offline pin or revocation feed.
- **Physical Arduino hardware** and **live vision model inference** remain `NOT VERIFIED` due to unavailable hardware/test configuration.
