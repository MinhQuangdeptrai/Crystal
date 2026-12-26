# Performance Report (`c-39` → `c-44` → `c-45` → `c-46`)

Measured under identical single-machine Windows x64 conditions via [scripts/perf-benchmark.cjs](scripts/perf-benchmark.cjs) (3 repeated runs per desktop/UI benchmark, Node `v26.13.1`, BSOD-safe sequential execution). Raw JSON receipts: `.crystal-local/perf/c-39.json`, `c-40.json`, `c-41.json`, `c-43.json`, `c-44.json`, `c-45.json`, and `c-46.json`.

## Summary comparison

| Metric | `c-39` | `c-44` | `c-45` | `c-46` | `c-46` vs `c-45` |
| --- | ---: | ---: | ---: | ---: | ---: |
| **Cold startup** (median workbench ready) | `3,118 ms` | `3,261 ms` | `3,245 ms` | **`3,142 ms`** | `-103 ms` (`-3.2%`) |
| **Cold working set / private memory** | `1,681.0 / 1,537.7 MiB` | `1,698.6 / 1,561.2 MiB` | `1,686.1 / 1,549.8 MiB` | `1,694.7 / 1,558.6 MiB` | `+8.6 / +8.8 MiB` |
| **Cold idle CPU** (last 3s of 8s) | `0.28%` | `0.24%` | `0.18%` | `0.28%` | `+0.10%` |
| **Warm startup** (median workbench ready) | `2,192 ms` | `2,168 ms` | `2,205 ms` | **`2,112 ms`** | `-93 ms` (`-4.2%`) |
| **Warm working set / private memory** | `1,560.2 / 1,323.3 MiB` | `1,542.3 / 1,325.7 MiB` | `1,532.3 / 1,309.9 MiB` | `1,554.4 / 1,318.1 MiB` | `+22.1 / +8.2 MiB` |
| **Warm idle CPU** (last 3s of 8s) | `0.36%` | `0.43%` | `0.56%` | **`0.37%`** | `-0.19%` |
| **Streaming 1,200 chunks (~24.4 KB)** total time | `5,687 ms` | `801 ms` | `801 ms` | `849 ms` | `+48 ms` (`-85.1%` vs `c-39`) |
| **Streaming event-loop lag p95** (16 ms timer) | `65.2 ms` | `3.1 ms` | `3.6 ms` | `5.5 ms` | `+1.9 ms` (`-91.6%` vs `c-39`) |
| **Streaming event-loop lag max** | `77.4 ms` | `4.9 ms` | `5.7 ms` | `7.9 ms` | `+2.2 ms` (`-89.8%` vs `c-39`) |
| **Streaming DOM mutations** | `1,201` | `35` | `34` | `37` | `+3` (`-96.9%` vs `c-39`) |
| **Large history render** (160 msgs, 70,870 px) | `18 ms` | `17 ms` | `16 ms` | `22 ms` | `+6 ms` (with code headers/Copy) |
| **Brain 400-file cold scan** | `950.4 ms` | `1,105.0 ms` | `1,012.6 ms` | **`997.5 ms`** | `-15.1 ms` |
| **Brain 400-file warm incremental scan** (1 edit) | `443.5 ms` | `537.3 ms` | `542.8 ms` | **`522.6 ms`** | `-20.2 ms` |
| **Brain `build_task_context` query** | `9.68 ms` | `7.83 ms` | `10.63 ms` | **`7.90 ms`** | `-2.73 ms` |
| **Jcode first open** (cold `runtime.verify`) | `1,092 ms` | `1,246 ms` | `1,119 ms` | **`1,107 ms`** | `-12 ms` |
| **Jcode second open** (stamp-cached `verify`) | `491 ms` | `250 ms` | `252 ms` | **`246 ms`** | `-6 ms` (`-49.9%` vs `c-39`) |
| **Two concurrent Jcode opens total** | `1,582 ms` | `1,496 ms` | `1,371 ms` | **`1,353 ms`** | `-18 ms` |
| **Cleanup / leaked `jcode` + `bridge` processes** | `307 ms` / `0` leaked | `310 ms` / `0` leaked | `321 ms` / `0` leaked | **`308 ms` / `0` leaked** | `-13 ms` / `0` leaked |

## `c-45` Per-Process Idle Memory Profile & `< 1 GiB` Floor Analysis

Measured against packaged `package-c-45\Crystal.exe` on a clean trusted Git workspace (`hello.py`) at **`t = 5s`** (immediately after initial Brain & Snapshot scans) and **`t = 70s`** (after 60-second idle worker eviction in `brain/client.cjs` & `snapshots.cjs` plus Chromium settle):

| Process Role | `t = 5s` Private / WS (MiB) | `t = 70s` Private / WS (MiB) | Delta Private |
| --- | ---: | ---: | ---: |
| `Tab (Renderer)` | `677.6 / 688.5` | `365.6 / 396.8` | `-312.0 MiB` |
| `GPU` | `214.8 / 120.1` | `201.3 / 117.3` | `-13.5 MiB` |
| `agentHost` (utility) | `196.8 / 201.0` | `161.8 / 168.7` | `-35.0 MiB` |
| **`extensionHost` (Crystal Foundation)** | **`175.1 / 208.3`** | **`119.8 / 164.5`** | **`-55.3 MiB`** |
| `shared-process` (utility) | `211.6 / 167.7` | `83.9 / 117.0` | `-127.7 MiB` |
| `Browser` (Electron Main) | `126.2 / 170.2` | `96.9 / 142.5` | `-29.3 MiB` |
| `fileWatcher` (utility) | `82.4 / 121.4` | `69.5 / 110.1` | `-12.9 MiB` |
| Secondary Browser / Helper | `75.8 / 121.8` | `66.7 / 113.9` | `-9.1 MiB` |
| `copilot-runtime.exe` (upstream AgentHost child) | `28.5 / 60.8` | `27.7 / 60.3` | `-0.8 MiB` |
| `json-language-features` | `27.1 / 105.2` | `25.5 / 104.0` | `-1.6 MiB` |
| `Network Service` | `12.6 / 48.1` | `12.4 / 48.0` | `-0.2 MiB` |
| **Total (11 processes)** | **`1,828.5 / 2,013.1 MiB`** | **`1,231.1 / 1,543.1 MiB` (`1.20 GiB`)** | **`-597.4 MiB` (`-32.7%`)** |

- **Crystal-owned savings**: Evicting idle Brain and Snapshot `worker_threads` after 60 s (with transparent SQLite reopen via `resumeKey`) plus lazy loading of Embedded/Arduino modules (`embedded.cjs`) and `home.css` (`usage.cjs`) reduced `extensionHost` private memory from **`175.1 MiB` → `119.8 MiB` (`-55.3 MiB`)** with zero functional regressions.
- **Honest `< 1 GiB` technical floor**: Even if `extensionHost` were `0 MiB`, the settled upstream Electron + Code - OSS `1.151.1` + AgentHost + GPU baseline totals **`1,111.3 MiB` (`1.09 GiB`)** private memory. Reaching `< 1 GiB` would require disabling GPU acceleration, AgentHost, or core workbench subsystems, which is explicitly out of bounds.

## `c-44` ~2.1 GiB Memory Investigation & Findings

- **Root cause 1 (metric double-counting)**: Per-process Windows profiling on `c-43` showed Electron's summed `workingSetSize` (`1,994.9 MiB` across 11 processes) double-counts ~`488.5 MiB` of shared Chromium DLL/memory pages compared to true Windows `PrivateMemorySize64` (`1,506.4 MiB`).
- **Root cause 2 (idle engines & hidden IPC)**: `chat.cjs` previously kept `jcode.exe` + `bridge.exe` child processes open indefinitely on hidden/idle panels, `manage()` reset all panels on provider edits, and `sidebar.cjs` `publish()` broadcast full session JSON on every tab/editor switch even while hidden.
- **Confirmed `c-44` measurements**:
  - `idle_workspaceA` (8 procs): `1,556.0 MiB` WS / **`1,396.2 MiB` private**, `0%` CPU.
  - `main_and_side_chat` (9 procs, both Main Chat + Side Chat open): `1,635.4 MiB` WS / **`1,430.2 MiB` private** (`+34.0 MiB` private delta).
  - Dual-window (`WorkspaceA` workbench + Native Agents window after restore, 11 procs): `2,486.6 MiB` WS / `2,298.3 MiB` private, `0%` CPU.
  - Post-exit stray processes: **`0`**.

## Session-switch memory (`c-43` live QA, calm sequential check)

- `idle_after_restart` (11 procs): `1,885.5 MiB`, CPU `0%`
- `switch_1` (13 procs): `2,160.9 MiB`, CPU `1.12%`
- `switch_2` (13 procs): `2,168.0 MiB` (`+7.1 MiB`), CPU `0.38%`
- `switch_3` (13 procs): `2,174.6 MiB` (`+6.6 MiB`), CPU `0.36%`
- Post-exit stray processes: **`0`** (`Crystal.exe`, `jcode.exe`, `bridge.exe`, `job.exe`, `arduino-cli.exe`).

## Stress cycle timings (`scripts/reliability-stress.cjs c-41`)

8 rapid `runtime.open` → `cancel` → `close` → `owner.sqlite` lock check cycles completed in **`10,453 ms`** (`beforeProcesses: 0`, `afterProcesses: 0`):
- Cycle 1 (cold `verify`): `openMs = 991 ms` (`totalMs = 1,402 ms`)
- Cycles 2–8 (cached `verify`): `openMs = 743–802 ms` (`totalMs = 1,094–1,229 ms`)

## Retained optimizations (preserved in `c-41`)

1. **`20 ms` `text_delta` render coalescing** in `jcode/chat.html` and `jcode/agents-provider.cjs` (flushed synchronously before tool calls and completion).
2. **Stamp-cached `runtime.verify()`** in `jcode/runtime.cjs` (full `inventory.json` hash and symlink/extra checks preserved).
3. **Async Git subprocesses** in `brain/scope.cjs`, `jcode/files.cjs`, and `usage.cjs`.
4. **Lazy HTML template caching** across `chat.html`, `arduino.html`, and `serial.html`.
5. **No measurable regression vs `c-40`** across startup, streaming, DOM mutations, history rendering, Jcode open latency, or process cleanup.
