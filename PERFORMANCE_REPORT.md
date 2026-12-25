# Performance Report (`c-39` vs `c-40`)

Measured under identical single-machine Windows x64 conditions via [scripts/perf-benchmark.cjs](scripts/perf-benchmark.cjs) (3 repeated runs per desktop/UI benchmark, Node `v26.13.1`). Raw JSON receipts: `.crystal-local/perf/c-39.json` and `.crystal-local/perf/c-40.json`.

## Summary comparison

| Metric | `c-39` baseline | `c-40` candidate | Delta |
| --- | ---: | ---: | ---: |
| **Cold startup** (median workbench ready) | `3,118 ms` | `3,114 ms` | `-4 ms` (`-0.1%`) |
| **Cold working set / private memory** | `1,681.0 / 1,537.7 MiB` | `1,560.6 / 1,344.2 MiB` | `-120.4 / -193.5 MiB` |
| **Cold idle CPU** (last 3s of 8s) | `0.28%` | `0.47%` | `+0.19%` (noise band) |
| **Warm startup** (median workbench ready) | `2,192 ms` | `2,108 ms` | `-84 ms` (`-3.8%`) |
| **Warm working set / private memory** | `1,560.2 / 1,323.3 MiB` | `1,530.6 / 1,309.6 MiB` | `-29.6 / -13.7 MiB` |
| **Warm idle CPU** (last 3s of 8s) | `0.36%` | `0.32%` | `-0.04%` |
| **Streaming 1,200 chunks (~24.4 KB)** total time | `5,687 ms` | **`784 ms`** | **`-4,903 ms` (`-86.2%`, 7.25× faster)** |
| **Streaming event-loop lag p95** (16 ms timer) | `65.2 ms` | **`2.5 ms`** | **`-62.7 ms` (`-96.2%`, 26.1× lower)** |
| **Streaming event-loop lag max** | `77.4 ms` | **`4.4 ms`** | **`-73.0 ms` (`-94.3%`)** |
| **Streaming DOM mutations** | `1,201` | **`34`** | **`-1,167` (`-97.2%`)** |
| **Large history render** (160 msgs, 66,940 px) | `18 ms` | `17 ms` | `-1 ms` (`-5.6%`) |
| **Brain 400-file cold scan** | `950.4 ms` | `897.5 ms` | `-52.9 ms` (`-5.6%`) |
| **Brain 400-file warm incremental scan** (1 edit) | `443.5 ms` | `429.0 ms` | `-14.5 ms` (`-3.3%`) |
| **Brain `build_task_context` query** | `9.68 ms` | `8.34 ms` | `-1.34 ms` (`-13.8%`) |
| **Jcode first open** (cold `runtime.verify`) | `1,092 ms` | `1,061 ms` | `-31 ms` (`-2.8%`) |
| **Jcode second open** (stamp-cached `verify`) | `491 ms` | **`231 ms`** | **`-260 ms` (`-53.0%`, 2.13× faster)** |
| **Two concurrent Jcode opens total** | `1,582 ms` | `1,292 ms` | `-290 ms` (`-18.3%`) |
| **Cleanup / leaked `jcode` + `bridge` processes** | `307 ms` / `0` leaked | `425 ms` / `0` leaked | `0` leaked |

## Stress cycle timings (`scripts/reliability-stress.cjs c-40`)

8 rapid `runtime.open` → `cancel` → `close` → `owner.sqlite` lock check cycles completed in **`10,338 ms`** (`beforeProcesses: 0`, `afterProcesses: 0`):
- Cycle 1 (cold `verify`): `openMs = 1,018 ms`
- Cycles 2–8 (cached `verify`): `openMs = 777–887 ms` (median `788 ms`)

## Retained optimizations

1. **`20 ms` `text_delta` render coalescing in `jcode/chat.html`** — eliminated `O(N²)` Markdown reparsing during rapid streaming (**7.25× faster**, **96.2% lower p95 lag**), while keeping first-chunk display immediate and flushing synchronously before non-delta events.
2. **Stamp-cached `runtime.verify()` in `jcode/runtime.cjs`** — cut repeated session opens in half (**-53.0%**) while preserving `inventory.json` SHA-256 checks, symlink/extra/missing-file rejection, and re-hashing on any stamp change.
3. **Async Git subprocesses in `brain/scope.cjs`, `jcode/files.cjs`, and `usage.cjs`** — unblocked the Extension Host event loop during repository inventory and project filtering.
4. **Lazy HTML template caching** — avoided repeated synchronous disk reads when reopening `chat.html`, `arduino.html`, and `serial.html`.

No speculative rewrites were retained.
