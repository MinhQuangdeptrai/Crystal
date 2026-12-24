# Crystal Custom Providers

## Audit before implementation

Baseline c-21, M0 critical gates passed. Crystal routes the New chat webview through sidebar.cjs to workspace.cjs. The two external agents use extension commands or a CLI handoff. There is no shared streaming client. Preserve those paths and add a managed route with its own webview.

Pinned [Jcode v1.11.7](https://github.com/1jehuang/jcode/tree/632b29e76cfe615b0e34253b025a10447ad241c3) at the peeled release tag. The downloaded [x64 asset](https://github.com/1jehuang/jcode/releases/tag/v1.11.7) matches the GitHub release SHA-256 and reports v1.11.7 (632b29e76). Root and TypeScript SDK licenses are MIT. Include both notices and the npm dependency licenses. Binary integrity is digest-based. No publisher signature or complete third-party license clearance for public distribution is claimed.

* sdk/typescript/src/client.ts exposes protocol v1, attach, history, per-session tools, streaming, cancellation and usage. The version in the tag is 1.3.0. Its optional Windows npm binary was unavailable at that version. SDK launch fails on Windows. Cargo.toml and src/cli/args.rs gate the bundled api-bridge command on Unix. Reproduced exit 2.
* Build crates/jcode-harness-api-server/src/bin/bridge.rs from the same tag with Cargo.lock. The official standalone bridge uses Windows named pipes. Verified JcodeClient.connect, createSession, model identity and a single-tool allowlist against the real daemon, with no inference. ACP and terminal scraping are unnecessary.
* Use serve with explicit openai-compatible, model and JCODE_OPENAI_COMPAT_API_BASE, API_KEY_NAME and DEFAULT_MODEL overrides. Provider discovery is a bounded GET /models, never a chat request. Vilao returned deepseek-v4.1-flash. No credentials in arguments, webviews, profiles or evidence.
* crates/jcode-base/src/mcp/protocol.rs imports other clients' servers, including project .mcp.json. Use private state and neutral working directory, empty MCP config and no login inheritance. Jcode pre_tool hooks fail open on timeout (crates/jcode-config-types/src/lib.rs). Use SDK configureTools with an empty native set and Crystal's guarded host callbacks, including existing MCP contracts. Reapply and inspect the policy on attach. No agent loop or prompt compaction in Crystal.
* Keep state per trusted local root, profile, model and conversation. SDK session history is local plaintext. The private process runs as the current Windows user, not an OS sandbox. Do not allow background workspace instructions to select endpoints or approve actions.

