# Crystal Engineering Audit (`c-39` → `c-40` → `c-41`)

## Scope and baseline

- **Starting checkpoint (`c-41`)**: Crystal 0.3 Alpha `c-40` (`1686bb7`, `81/81 PASS`, Native Agents plain-chat preview).
- **Previous baseline**: `c-39` (`345be77`, `71/73 PASS`).
- **Pinned upstream**: Code - OSS `1.151.1` (`5333c1dd678257d8b3d71cbd683e0923ad2d3d0d`) — submodule tree verified clean.
- **Pinned runtime**: Jcode `1.11.7` (`632b29e76cfe615b0e34253b025a10447ad241c3`).

## `c-41` Phase 0 — Graphify Structural Audit

Executed Graphify AST structural analysis on `47` files under `extensions/crystal-foundation` (excluding `node_modules` and `runtime`) into `graphify-out/` (`graph.json`, `GRAPH_REPORT.md`):
- **588 nodes, 1,195 edges, 23 communities**.
- Highest-degree god nodes: `canonical()` (degree 29), `embedded.install()` (25), `allowed()` (19), `sidebar.install()` (16), `arduino.run()` (15), `panel.install()` (15), `connect()` (11), `chat()` (11), `runtime.connect()` (11).
- Confirmed zero need for a second coding runtime: `jcode/runtime.cjs`, `jcode/tools.cjs`, `jcode/files.cjs`, `brain/client.cjs`, and `snapshot-store.cjs` are pure Node CJS and reusable directly from `agentHostMain.js`.

## `c-41` Phase 1–2 — Native Agents Full Jcode Integration Architecture

| Component | Responsibility | Change |
| --- | --- | --- |
| [agents-workspace.cjs](extensions/crystal-foundation/jcode/agents-workspace.cjs) | Pure-Node workspace manager reusing `brain/scope.cjs`, `brain/client.cjs`, `brain/integration.cjs`, `snapshot-store.cjs`, `snapshot-lines.cjs`, `jcode/project.cjs`, and `agents-bridge.cjs`. | New: `AsyncLocalStorage` per-call context, Workspace Trust gate, bridged-first + standalone Brain MCP & M9 `History` fallback, `FileEditTracker` (`trackEditStart` → commit → `completeEdit` → `takeCompletedEdit` with deletion normalization), short `aj/<16>/s` path. |
| [agents-provider.cjs](extensions/crystal-foundation/jcode/agents-provider.cjs) | Native Agents provider running inside `agentHostMain.js`. | Upgraded: full `hostTools` dispatch, per-turn `executedCalls` dedup, `pending_confirmation` (`approvalRequirement: 'managed'` default / `'session'`), `chat/toolCallStart`/`Ready`/`Complete` + `ToolResultFileEditContent`, `20 ms` coalesced streaming (`chat/responsePart` + `chat/delta`), active turn cancellation, `chat/usage` accounting, vision validation (`<= 4 MB`, model gate), atomic session persistence (`crystal-agents-jcode/sessions/<uid>.json`), discovery/materialization, `makeOptionalEmitter()` compatibility with `m111.test.cjs`. |
| [agents-bridge.cjs](extensions/crystal-foundation/jcode/agents-bridge.cjs) & [chat.cjs](extensions/crystal-foundation/jcode/chat.cjs) | Extension Host ↔ `agentHostMain` IPC bridge. | Extended with `supportsVision()`, model `pricing`, larger buffers (`262144`/`524288`), and `workspace`, `brain`, `snapshotScan`, `snapshotCommit` actions. |
| [runtime.cjs](extensions/crystal-foundation/jcode/runtime.cjs) & [chat.html](extensions/crystal-foundation/jcode/chat.html) | History/streaming consistency. | Filtered empty tool-only assistant history rows (`r.content.length > 0`) and flushed Markdown segment on tool transitions. |
| [snapshot-store.cjs](extensions/crystal-foundation/snapshot-store.cjs) | Windows `MAX_PATH` SQLite resilience. | Added `\\?\` / `\\?\UNC\` extended-length path prefix when `dbPath.length >= 240` on Windows. |
| [scripts/workbench-overlay.mjs](scripts/workbench-overlay.mjs) & [crystal-upstream.patch](patches/code-oss-1.151.1/crystal-upstream.patch) | Upstream `agentHostMain` wiring. | Passed `URI`, `isFolderTrusted` (canonical Windows path comparison against `AgentHostWorkspaceTrustConfigKey`), and `createEditTracker` (`FileEditTracker`) into `createProvider(...)`. Verified via `upstream-overlay.test.cjs`. |

## Prior Group B & Phase 2 audit (`c-39` → `c-40`)

All `c-40` fixes remain intact in `c-41`:
- **B.5** [scripts/playwright-support.cjs](scripts/playwright-support.cjs) auto-discovers headless Chromium without hardcoded install paths.
- **B.6** Token-authenticated `agents-bridge.cjs` resolves Custom Provider profiles and `SecretStorage` keys without plaintext env vars.
- **B.7** Both `crystal-upstream.patch` (`git apply --check` clean) and structural `workbench-overlay.mjs` maintained in lockstep.
- **Hardening**: async Git helpers in `brain/scope.cjs`/`jcode/files.cjs`/`usage.cjs`, `20 ms` streaming coalescing, `runtime.verify()` stamp cache, `ERR_CHILD_PROCESS_STDIO_MAXBUFFER` handling, `brain-events.jsonl` rolling tail, Git watcher dedup, CDP crash recovery, `serial.cjs` Job Object ownership, and corrupted-metadata guards.

## Remaining open boundaries

- **Local Jcode session history** (both Classic Chat and Native Agents) remains plaintext inside the user's profile directory.
- **Open VSX verifier** relies on HTTPS key distribution without offline pinning or revocation feed.
- **Physical Arduino hardware** and **live vision model inference** remain `NOT VERIFIED`.
- **Unsigned private build**; external distribution review remains open.
