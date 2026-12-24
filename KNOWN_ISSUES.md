# Known issues · Crystal 0.1 Alpha RC1

| Severity | Boundary | Impact and action |
| --- | --- | --- |
| Release blocker | Unsigned development artifacts | Windows cannot authenticate the installer publisher. Use only in an authorized test environment with independent checksum verification. Obtain a signing and update policy before broader distribution. |
| Release blocker | Distribution review | Claude Code and Antigravity are separate installations. No redistribution grant for their packages is assumed. The optional Copilot extension and shim are omitted. Upstream native dependencies, including the Copilot SDK runtime inside the engine package, remain intact. Reconcile the complete dependency inventory, notices and rights before sharing externally. |
| High | Registry trust | The expected gallery cache key is checked against the package. The Open VSX HTTPS service supplies the verification key. There is no independent key pin, revocation feed, publisher attestation or offline fallback. Local VSIX installation is a separate trust decision. Never disable verification to resolve an outage. |
| High | Cold recovery | M5 initially timed out. RC1 reconciled on both first restarts in 73.12–75.47 s. During reconciliation explicit requests can return busy. Wait for the index to finish before requesting current context. Unexpected database corruption still requires a known-good backup. |
| High | M3 PARTIAL | Automatic hooks remain experimental. Historic Claude trials did not consistently show model use. Automatic Antigravity hook delivery is unverified. Prefer explicit read-only MCP retrieval or reviewed manual attachment. Check the quoted source. The Inspector cannot confirm a model followed a record. |
| Medium | File and account boundaries | Agent edits can reach disk before acceptance. Review untrusted changes before running code. A grant applies to its folder. Revoke through Configure Agent Context and restart the official session. Keep local capability files private. Sensitive-pattern exclusions are not a complete secret detector. |
| Medium | Optional Windows integration | The withdrawn build dropped a trailing user PATH separator during uninstall. The revised installer guards an absent bin directory. Keep PATH and association options disabled. Opt-in PATH rewriting has no acceptance coverage. |
| Medium | Test coverage | Results cover one Windows x64 host and isolated profiles. They do not certify other machines, ARM64, upgrade from an earlier supported version, every optional shell integration, or extended soak behavior. The existing executable retains the upstream compatibility version. Identify RC1 by its installer and payload hashes. |

For exact measurements and unresolved acceptance criteria see [the final report](FINAL_REPORT.md).
