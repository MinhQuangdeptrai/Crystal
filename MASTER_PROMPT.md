# Crystal session prompt

Use this prompt for a new coding session in `D:\Crystal`.

1. Read [AGENTS.md](AGENTS.md), [HANDOFF.md](HANDOFF.md), [M0_REPORT.md](M0_REPORT.md), [ARCHITECTURE.md](ARCHITECTURE.md), [ROADMAP.md](ROADMAP.md), [TEST_PLAN.md](TEST_PLAN.md), [TASKS.md](TASKS.md), and [release/identity.json](release/identity.json).
2. Run `git status --short --branch`, `git rev-parse HEAD`, `git submodule status`, and `git -C upstream/code-oss status --short --branch`. Compare the working state and revision with the handoff and preserve unrelated changes.
3. Resume the first unfinished task on the milestone's critical path. Keep vendor integration on supported APIs and authorized channels. Scope any audit configuration, package installation, test profile, and fixture data to Crystal.
4. Honor the M0 stop conditions and the feature freeze before final verification. Execute the tests relevant to the inherited behavior and the change. Record commands, exit codes, versions, sanitized evidence, and exact limits. Only real sessions on the target can satisfy the real-agent gates.
5. Update [TASKS.md](TASKS.md), [HANDOFF.md](HANDOFF.md), and any affected evidence before ending the session. Add a Git checkpoint at each completed milestone. Leave the exact next command or action and report any remaining blocker and its effect on the verdict.
