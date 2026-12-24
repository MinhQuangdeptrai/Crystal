# Crystal engineering rules

- Work from evidence. Check current source, run the relevant commands, and retain reproducible results.
- Keep changes scoped and reviewable. Reuse Code - OSS infrastructure and avoid unnecessary dependencies and feature creep.
- Preserve upstream compatibility. Prefer public APIs, documented configuration, and authorized extension distribution.
- Keep credentials, tokens, authentication state, and provider configuration out of source control and diagnostic output. Use isolated audit directories and preserve existing user settings.
- Report a test as passing only after running it against the target. Mock and manifest checks cannot satisfy real-agent acceptance gates.
- Create a Git checkpoint after each completed milestone. Record failures, unresolved issues, and exact follow-up steps in [HANDOFF.md](HANDOFF.md).
- Preserve unrelated files and configurations. ClaudeBase 2.0 is a separate legacy product outside the Crystal workspace.
- Keep user-facing and release names consistent with [release/identity.json](release/identity.json).

## Efficient testing for M1 and later milestones

1. Start with CLI commands and deterministic scripts. Reuse the pinned Code - OSS test infrastructure where practical.
2. Use public application and extension APIs for supported behavior.
3. Prefer automated integration checks against the packaged target.
4. Use Playwright Electron or Windows UI Automation only for necessary UI interactions. Read scoped accessibility data or assertions. Avoid screenshots, menu traversal and rechecking known states.
5. Leave only necessary manual steps to the user. For unsupported automation, give exact prompts and verify resulting evidence programmatically.
6. Reserve Computer Use for last resort. Explain why the preceding options cannot answer the question before using it. Do not use screenshot-based Computer Use for routine regression.

Use official vendor interfaces only. Never reverse-engineer private extension APIs, enter credentials, change consent or bypass approvals. Respect per-vendor budgets, count uncertain submissions as spent and never retry them automatically. Correlate the current run with actual edits, MCP calls, process identity and restored responses. Treat missing evidence as incomplete. See [TEST_PLAN.md](TEST_PLAN.md).

- Read [M0_REPORT.md](M0_REPORT.md) before implementing product features. Proceed when the critical M0 gates pass.
