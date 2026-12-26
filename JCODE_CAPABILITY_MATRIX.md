# Jcode Capability Matrix — Crystal `c-46`

Audited directly against the pinned Jcode harness SDK (`@1jehuang/jcode-sdk`, protocol `v1.17`, `jcode/runtime/dist/protocol.js`, `jcode/runtime/dist/client.js`) and bundled `jcode.exe --help` (`jcode.exe` SHA-256 `443edd98d1b571286c852f154462d040dbdde250e172370c89a166b92804a0d5`).

## Capability Matrix

| Capability | Jcode SDK / CLI | Crystal Status (`c-46`) | Notes / Integration Point |
| --- | --- | --- | --- |
| Session create, attach, detach, history (`createSession`, `attachSession`, `detachSession`, `getHistory`) | Supported | **Exposed** | `jcode/runtime.cjs`, Main Chat, Side Chat, Native Agents |
| Scoped custom tool policy (`configureTools`, `listTools`, `tool_call`/`tool_result`) | Supported | **Exposed** | Crystal enforces strictly Crystal-owned workspace/Brain/Embedded/PowerShell tools (`enabled: []`) |
| Streaming deltas (`text_delta`, `text_replace`, `reasoning_delta`) | Supported | **Exposed** | `20 ms` coalesced Markdown + distinct Thinking / Tool / Assistant cards in `chat.html` & Native Agents |
| Tool execution lifecycle (`tool_start`, `tool_exec`, `tool_done`) | Supported | **Exposed** | Structured `.tool` cards with status (`running`/`done`/`failed`) & elapsed time in `chat.html` and Native Agents |
| Token & cost reporting (`token_usage`) | Supported | **Exposed** | `#usage` in Main/Side Chat & `chat/usage` in Native Agents |
| Turn cancellation (`cancel`) | Supported | **Exposed** | `Stop` button, `Escape` shortcut, and `abort()` across Main Chat, Side Chat & Native Agents |
| **Context compaction (`compact` / `ev: compacted`)** | Supported | **Exposed (NEW in `c-46`)** | `Compact` button in `chat.html` → `chat.cjs` → `engine.compact()` → `client.compact(id)` |
| **Mid-turn message queueing (`softInterrupt` / `soft_interrupt_injected`)** | Supported | **Exposed (NEW in `c-46`)** | `Queue` button (or `Enter` while busy) in `chat.html` → `chat.cjs` → `engine.queue(text)` → `client.softInterrupt(id, text)` |
| Image attachments (`sendMessage` with `images`) | Supported | **Exposed** | Unified WIC sanitization (`agents-images.cjs`) + confirmed vision gating (`claude-haiku-5-5`) |
| Crash recovery (`.bak` + `.journal.jsonl`) | Supported | **Exposed** | `runtime.recoverSnapshot()` verified in `m11.test.cjs` & `c42.test.cjs` |
| OpenAI-compatible provider routing & dynamic model discovery | Supported | **Exposed** | Unified `providers.cjs` + `GET /models` + per-session selection across all 3 surfaces |
| Session fork / transfer (`forkSession`, `transferSession`) | Supported | **Missing (Deferred)** | Candidate for future milestone; currently users open New Chat / Side Chat |
| Transcript rewind & undo (`rewind`, `rewindUndo`) | Supported | **Partially Implemented** | Crystal provides filesystem snapshot rollback (`M9 Snapshots`) rather than LLM turn rewind |
| Reasoning effort tuning (`setReasoningEffort`) & context cap (`setContextCap`) | Supported | **Missing (Deferred)** | Provider-dependent enum; not exposed until per-provider capability metadata is standardized |
| Session rename / bookmark / archive (`renameSession`, `setSessionSaved`, `archiveSession`) | Supported | **Missing (Deferred)** | History picker shows model + timestamp; custom labels deferred |
| Background tool move (`backgroundTool`) & persisted todo gates (`todoState`) | Supported | **Missing (Deferred)** | Low-priority for desktop IDE where terminal/editor already multitask |
| Built-in Jcode OAuth / mobile sync / cloud / ambient daemon / self-dev / voice (`jcode login`, `mobile`, `cloud`, `ambient`, `self-dev`, `dictate`) | CLI-only / Subscription | **Unsupported (By Design)** | Intentionally disabled (`--no-update`, `--no-selfdev`, `JCODE_WAKE_MODE=off`, `JCODE_NO_TELEMETRY=1`) to preserve local privacy & Crystal workspace boundaries |
| Native at-rest session encryption | **Unsupported in Jcode** | **Unsupported** | Pinned `jcode.exe` writes plaintext JSON/JSONL; documented in [STABILITY_REPORT.md](STABILITY_REPORT.md) |
