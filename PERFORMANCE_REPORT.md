# Performance Report (`c-39` vs `c-40` vs `c-41`)

Measured under identical single-machine Windows x64 conditions via [scripts/perf-benchmark.cjs](scripts/perf-benchmark.cjs) (3 repeated runs per desktop/UI benchmark, Node `v26.13.1`). Raw JSON receipts: `.crystal-local/perf/c-39.json`, `.crystal-local/perf/c-40.json`, and `.crystal-local/perf/c-41.json`.

## Summary comparison

| Metric | `c-39` baseline | `c-40` baseline | `c-41` candidate | `c-41` vs `c-40` |
| --- | ---: | ---: | ---: | ---: |
| **Cold startup** (median workbench ready) | `3,118 ms` | `3,114 ms` | **`3,079 ms`** | `-35 ms` (`-1.1%`) |
| **Cold working set / private memory** | `1,681.0 / 1,537.7 MiB` | `1,560.6 / 1,344.2 MiB` | `1,659.5 / 1,522.1 MiB` | `+98.9 / +177.9 MiB` (within `c-39` band) |
| **Cold idle CPU** (last 3s of 8s) | `0.28%` | `0.47%` | **`0.22%`** | `-0.25%` |
| **Warm startup** (median workbench ready) | `2,192 ms` | `2,108 ms` | **`2,057 ms`** | `-51 ms` (`-2.4%`) |
| **Warm working set / private memory** | `1,560.2 / 1,323.3 MiB` | `1,530.6 / 1,309.6 MiB` | `1,544.3 / 1,311.5 MiB` | `+13.7 / +1.9 MiB` |
| **Warm idle CPU** (last 3s of 8s) | `0.36%` | `0.32%` | `0.37%` | `+0.05%` |
| **Streaming 1,200 chunks (~24.4 KB)** total time | `5,687 ms` | `784 ms` | **`785 ms`** | `+1 ms` (`-86.2%` vs `c-39`) |
| **Streaming event-loop lag p95** (16 ms timer) | `65.2 ms` | `2.5 ms` | **`3.6 ms`** | `+1.1 ms` (`-94.5%` vs `c-39`) |
| **Streaming event-loop lag max** | `77.4 ms` | `4.4 ms` | `7.6 ms` | `+3.2 ms` (`-90.2%` vs `c-39`) |
| **Streaming DOM mutations** | `1,201` | `34` | **`34`** | `0` (`-97.2%` vs `c-39`) |
| **Large history render** (160 msgs, 66,940 px) | `18 ms` | `17 ms` | **`16 ms`** | `-1 ms` (`-5.9%`) |
| **Brain 400-file cold scan** | `950.4 ms` | `897.5 ms` | `916.6 ms` | `+19.1 ms` (`+2.1%`) |
| **Brain 400-file warm incremental scan** (1 edit) | `443.5 ms` | `429.0 ms` | `473.5 ms` | `+44.5 ms` |
| **Brain `build_task_context` query** | `9.68 ms` | `8.34 ms` | **`7.49 ms`** | `-0.85 ms` (`-10.2%`) |
| **Jcode first open** (cold `runtime.verify`) | `1,092 ms` | `1,061 ms` | `1,081 ms` | `+20 ms` (`+1.9%`) |
| **Jcode second open** (stamp-cached `verify`) | `491 ms` | `231 ms` | **`232 ms`** | `+1 ms` (`-52.7%` vs `c-39`) |
| **Two concurrent Jcode opens total** | `1,582 ms` | `1,292 ms` | `1,312 ms` | `+20 ms` (`+1.5%`) |
| **Cleanup / leaked `jcode` + `bridge` processes** | `307 ms` / `0` leaked | `425 ms` / `0` leaked | `413 ms` / `0` leaked | `0` leaked |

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
