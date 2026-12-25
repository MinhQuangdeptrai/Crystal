# Performance Report (`c-39` vs `c-40` vs `c-41` vs `c-43`)

Measured under identical single-machine Windows x64 conditions via [scripts/perf-benchmark.cjs](scripts/perf-benchmark.cjs) (3 repeated runs per desktop/UI benchmark, Node `v26.13.1`). Raw JSON receipts: `.crystal-local/perf/c-39.json`, `c-40.json`, `c-41.json`, and `c-43.json`.

## Summary comparison

| Metric | `c-39` | `c-40` | `c-41` | `c-43` | `c-43` vs `c-40` |
| --- | ---: | ---: | ---: | ---: | ---: |
| **Cold startup** (median workbench ready) | `3,118 ms` | `3,114 ms` | `3,079 ms` | `3,236 ms` | `+122 ms` (`+3.9%`) |
| **Cold working set / private memory** | `1,681.0 / 1,537.7 MiB` | `1,560.6 / 1,344.2 MiB` | `1,659.5 / 1,522.1 MiB` | `1,698.6 / 1,555.4 MiB` | `+138.0 / +211.2 MiB` |
| **Cold idle CPU** (last 3s of 8s) | `0.28%` | `0.47%` | `0.22%` | `0.37%` | `-0.10%` |
| **Warm startup** (median workbench ready) | `2,192 ms` | `2,108 ms` | `2,057 ms` | `2,207 ms` | `+99 ms` (`+4.7%`) |
| **Warm working set / private memory** | `1,560.2 / 1,323.3 MiB` | `1,530.6 / 1,309.6 MiB` | `1,544.3 / 1,311.5 MiB` | **`1,525.7 / 1,306.2 MiB`** | `-4.9 / -3.4 MiB` |
| **Warm idle CPU** (last 3s of 8s) | `0.36%` | `0.32%` | `0.37%` | `0.56%` | `+0.24%` |
| **Streaming 1,200 chunks (~24.4 KB)** total time | `5,687 ms` | `784 ms` | `785 ms` | **`801 ms`** | `+17 ms` (`-85.9%` vs `c-39`) |
| **Streaming event-loop lag p95** (16 ms timer) | `65.2 ms` | `2.5 ms` | `3.6 ms` | **`2.9 ms`** | `+0.4 ms` (`-95.6%` vs `c-39`) |
| **Streaming event-loop lag max** | `77.4 ms` | `4.4 ms` | `7.6 ms` | `6.0 ms` | `+1.6 ms` (`-92.2%` vs `c-39`) |
| **Streaming DOM mutations** | `1,201` | `34` | `34` | **`34`** | `0` (`-97.2%` vs `c-39`) |
| **Large history render** (160 msgs, 66,940 px) | `18 ms` | `17 ms` | `16 ms` | **`17 ms`** | `0 ms` |
| **Brain 400-file cold scan** | `950.4 ms` | `897.5 ms` | `916.6 ms` | `1,025.5 ms` | `+128.0 ms` |
| **Brain 400-file warm incremental scan** (1 edit) | `443.5 ms` | `429.0 ms` | `473.5 ms` | `530.6 ms` | `+101.6 ms` |
| **Brain `build_task_context` query** | `9.68 ms` | `8.34 ms` | `7.49 ms` | `8.48 ms` | `+0.14 ms` |
| **Jcode first open** (cold `runtime.verify`) | `1,092 ms` | `1,061 ms` | `1,081 ms` | `1,138 ms` | `+77 ms` |
| **Jcode second open** (stamp-cached `verify`) | `491 ms` | `231 ms` | `232 ms` | **`248 ms`** | `+17 ms` (`-49.5%` vs `c-39`) |
| **Two concurrent Jcode opens total** | `1,582 ms` | `1,292 ms` | `1,312 ms` | `1,386 ms` | `+94 ms` |
| **Cleanup / leaked `jcode` + `bridge` processes** | `307 ms` / `0` leaked | `425 ms` / `0` leaked | `413 ms` / `0` leaked | **`321 ms` / `0` leaked** | `-104 ms` / `0` leaked |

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
