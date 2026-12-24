# Crystal 0.1 Alpha RC1

Windows x64 • Per-user installation • Unsigned development build

This candidate freezes the Crystal workspace introduced in M4. It includes Crystal Foundation 0.4.0 with the RC1 reliability fixes, the approved visual identity and the pinned Code - OSS 1.151.1 engine.

- During full indexing, context requests return an explicit retry message instead of waiting behind the full scan. Reads overtaken by an index mutation are discarded.
- The general read-only tools recheck the sources of reviewed notes before returning them. Manual preview still checks the evidence again before copying.
- The Open VSX verifier checks the expected gallery cache identity against the package manifest. The installer leaves official agent extensions to separate authorized installation.
- Vibe and Developer modes use native workbench views, Source Control, terminal and vendor sessions. Review and permission decisions stay with the user.

**M3 remains PARTIAL.** Use explicit Crystal MCP requests or preview and manually attach reviewed context. Hook delivery is experimental. A local retrieval event alone cannot confirm how a model used the material. No provider cost or token reduction was measured.

See [installation](INSTALLATION.md), [known issues](KNOWN_ISSUES.md), [verification](FINAL_REPORT.md), [artifact manifest](release/rc1.json) and [build instructions](BUILD_RC1.md).
