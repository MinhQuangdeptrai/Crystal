# RC1 acceptance limits fixed before testing

Engineering limits for this Windows host and the named local fixtures. No provider latency targets.

- 12,000-file full scan. Every read submitted while a scan is outstanding returns an explicit busy error within 500 ms, including a real local MCP request. No cached result on busy. No invalidated decision after an evidence change, including before watcher reconciliation. Fresh reviewed lookup p95 ≤ 250 ms over 30 warm calls. One-file update ≤ 2 s.
- Two independent Git roots with 12,000 new files each. Kill during an observed write. First restart must reconcile every hash and retain the verified knowledge with SQLite integrity OK within 120 seconds per root. This allows headroom over the 72 s M5 cold observation. A second launch cannot rescue acceptance.
- Installed application on this laptop, three launches. Visible workbench within 10 s each. Sampled app working set ≤ 3 GiB, post-start CPU below 10% averaged over the final three one-second samples per launch. Visible extension command response ≤ 2 s during indexing. Full worker scan ≤ 120 s, sampled worker process RSS ≤ 512 MiB. Every correctness violation fails regardless of timing.

M5 timings remain historical. These limits are engineering choices subject to review before broader rollout.
