# Crystal M2 implementation plan

## Entry gate

The M1 workbench, official-extension, gateway, and shared MCP gates passed on packaged `Crystal.exe` at `m1-final`. Start with T08 when M2 is requested. Follow the [testing policy](TEST_PLAN.md) and keep the M1 live evidence separate from M2 storage tests. Use the pinned Code - OSS revision and the first-party Crystal Foundation extension. Vendor extensions remain separate and authoritative for model and tool execution.

| Step | Work | Acceptance evidence |
| --- | --- | --- |
| 1. Define the store | Implement a versioned SQLite schema and migrations in extension-owned local storage. Define workspace, repository/worktree, and revision identity. Expose a temporary in-process API for tests. | T08. Isolation across multiple roots, worktrees, branches and detached HEAD. Repeatable migration and reopen. |
| 2. Build deterministic indexing | Scan trusted roots with bounded work and supported workspace events. Fingerprint eligible files and store paths, symbols where available, and source references. Reconcile edits, renames, deletions and branch changes. Exclude credentials, ignored content and path escapes. | T09–T10 and T16. Tests for symlinks/junctions, excluded paths, restart, interrupted indexing and stale records. |
| 3. Add retrieval | Use SQLite full-text search and deterministic filters. Return bounded matches with source location, revision and freshness. Put only a read-only inspection command in the workbench. | T11–T12. Exact fixture queries, provenance, stale and deleted documents, and trust transitions. |
| 4. Track decisions | Add user-reviewed notes tied to source fingerprints. Flag supporting sources when missing or changed. Keep writes transactional and provide inspectable provenance. | T13–T14. Review, stale transitions, and corruption or interruption recovery. |
| 5. Measure and checkpoint | Run the test matrix against the pinned desktop. Report latency, storage size, resource overhead and correctness limits. | Packaged extension verification and a reproducible M2 checkpoint. |

Keep M2 local. Crystal MCP, agent orchestration and the full Vibe Workspace are planned for later milestones. [Architecture](ARCHITECTURE.md) · [Test plan](TEST_PLAN.md) · [M1 report](M1_REPORT.md)
