# Crystal M3 engineering review plan

M2 provides a trusted, local, read-only project knowledge service. The next milestone tests supported delivery and feedback in both official clients. No M3 automation is active yet.

## Scope and review gates

1. **Connection and lifecycle.** Start with a trusted disposable folder, a private launch configuration and a new explicit model budget. Check vendor documentation and installed public capabilities for Claude Code and Antigravity. Observe separate initialization, tool discovery and client permission states. Verify disconnect, workspace closure, branch and worktree switches, revoked trust, provider outages and restart. Do not check the ephemeral endpoint into a project. Evaluate a stable user-scoped adapter only if the vendor cannot refresh the current endpoint safely.
2. **Context delivery.** Test a real request in each official extension against a randomized local decision record and a source edit. Ask the client to call `build_task_context` and verify the answer against the independent evidence. Read-only MCP availability alone is insufficient. Investigate documented vendor rules, hooks or context attachments for opt-in automatic retrieval. If unavailable, surface an explicit user-triggered handoff with a preview and byte budget. Label manual and automatic paths separately.
3. **Evidence and privacy.** Record counts, byte sizes, revision, opaque scope and timing locally. Never log raw sources, credentials, account details or prompt bodies. Require consent before any external transfer. Treat results as untrusted data. If a source changes between retrieval and action, invalidate the handoff and let the agent verify live code. Compare task quality and actual measured overhead with and without context using the same fixture.
4. **Knowledge feedback.** Use a separate opt-in proposal path with rate limits, source paths, fingerprints, author and review history. Validate membership and current branch on receipt. Show exact proposed edits and provenance in the existing native panel. Only explicit human approval can promote a proposal. Keep editing, deletion and verification outside the read-only MCP tool list.
5. **Manager boundary.** Limit the first pass to documented view and session controls, permission visibility and user-directed handoffs. State belongs to each official client. No hidden execution, credential entry, invented session status or private vendor API access.

## Acceptance

Apply the [test policy](TEST_PLAN.md), including automated invalidation, isolation and interruption tests before spending quota. Require real official-client calls and provider-visible evidence for T03–T05, T07 and T15. Test denied operations and confirm that no alternate tool silently takes over. Record unsupported vendor capabilities explicitly, verify that prior conversations persist, and require a checkpoint and release review before M4.
