# Crystal engineering rules

- Work from evidence. Check current source, run the relevant commands, and retain reproducible results.
- Keep changes scoped and reviewable. Reuse Code - OSS infrastructure and avoid unnecessary dependencies and feature creep.
- Preserve upstream compatibility. Prefer public APIs, documented configuration, and authorized extension distribution.
- Keep credentials, tokens, authentication state, and provider configuration out of source control and diagnostic output. Use isolated audit directories and preserve existing user settings.
- Report a test as passing only after running it against the target. Mock and manifest checks cannot satisfy real-agent acceptance gates.
- Create a Git checkpoint after each completed milestone. Record failures, unresolved issues, and exact follow-up steps in [HANDOFF.md](HANDOFF.md).
- Preserve unrelated files and configurations. ClaudeBase 2.0 is a separate legacy product outside the Crystal workspace.
- Keep user-facing and release names consistent with [release/identity.json](release/identity.json).
- Read [M0_REPORT.md](M0_REPORT.md) before implementing product features. Proceed when the critical M0 gates pass.
