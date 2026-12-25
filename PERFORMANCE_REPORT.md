# Performance Report (`c-39` → `c-40` → `c-41` → `c-43` → `c-44`)

Measured under identical single-machine Windows x64 conditions via [scripts/perf-benchmark.cjs](scripts/perf-benchmark.cjs) (3 repeated runs per desktop/UI benchmark, Node `v26.13.1`, BSOD-safe sequential execution). Raw JSON receipts: `.crystal-local/perf/c-39.json`, `c-40.json`, `c-41.json`, `c-43.json`, and `c-44.json`.

## Summary comparison

| Metric | `c-39` | `c-40` | `c-43` | `c-44` | `c-44` vs `c-43` |
| --- | ---: | ---: | ---: | ---: | ---: |
| **Cold startup** (median workbench ready) | `3,118 ms` | `3,114 ms` | `3,236 ms` | `3,261 ms` | `+25 ms` (`+0.8%`) |
| **Cold working set / private memory** | `1,681.0 / 1,537.7 MiB` | `1,560.6 / 1,344.2 MiB` | `1,698.6 / 1,555.4 MiB` | `1,698.6 / 1,561.2 MiB` | `0 / +5.8 MiB` |
| **Cold idle CPU** (last 3s of 8s) | `0.28%` | `0.47%` | `0.37%` | **`0.24%`** | `-0.13%` |
| **Warm startup** (median workbench ready) | `2,192 ms` | `2,108 ms` | `2,207 ms` | **`2,168 ms`** | `-39 ms` (`-1.8%`) |
| **Warm working set / private memory** | `1,560.2 / 1,323.3 MiB` | `1,530.6 / 1,309.6 MiB` | `1,525.7 / 1,306.2 MiB` | `1,542.3 / 1,325.7 MiB` | `+16.6 / +19.5 MiB` |
| **Warm idle CPU** (last 3s of 8s) | `0.36%` | `0.32%` | `0.56%` | **`0.43%`** | `-0.13%` |
| **Streaming 1,200 chunks (~24.4 KB)** total time | `5,687 ms` | `784 ms` | `801 ms` | **`801 ms`** | `0 ms` (`-85.9%` vs `c-39`) |
| **Streaming event-loop lag p95** (16 ms timer) | `65.2 ms` | `2.5 ms` | `2.9 ms` | **`3.1 ms`** | `+0.2 ms` (`-95.2%` vs `c-39`) |
| **Streaming event-loop lag max** | `77.4 ms` | `4.4 ms` | `6.0 ms` | **`4.9 ms`** | `-1.1 ms` (`-93.7%` vs `c-39`) |
| **Streaming DOM mutations** | `1,201` | `34` | `34` | **`35`** | `+1` (`-97.1%` vs `c-39`) |
| **Large history render** (160 msgs, 66,940 px) | `18 ms` | `17 ms` | `17 ms` | **`17 ms`** | `0 ms` |
| **Brain 400-file cold scan** | `950.4 ms` | `897.5 ms` | `1,025.5 ms` | `1,105.0 ms` | `+79.5 ms` |
| **Brain 400-file warm incremental scan** (1 edit) | `443.5 ms` | `429.0 ms` | `530.6 ms` | `537.3 ms` | `+6.7 ms` |
| **Brain `build_task_context` query** | `9.68 ms` | `8.34 ms` | `8.48 ms` | **`7.83 ms`** | `-0.65 ms` (`-7.7%`) |
| **Jcode first open** (cold `runtime.verify`) | `1,092 ms` | `1,061 ms` | `1,138 ms` | `1,246 ms` | `+108 ms` |
| **Jcode second open** (stamp-cached `verify`) | `491 ms` | `231 ms` | `248 ms` | **`250 ms`** | `+2 ms` (`-49.1%` vs `c-39`) |
| **Two concurrent Jcode opens total** | `1,582 ms` | `1,292 ms` | `1,386 ms` | `1,496 ms` | `+110 ms` |
| **Cleanup / leaked `jcode` + `bridge` processes** | `307 ms` / `0` leaked | `425 ms` / `0` leaked | `321 ms` / `0` leaked | **`310 ms` / `0` leaked** | `-11 ms` / `0` leaked |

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
