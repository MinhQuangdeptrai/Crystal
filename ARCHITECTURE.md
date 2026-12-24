# Crystal architecture

## Code - OSS foundation

Crystal targets Windows x64 and uses Microsoft Code - OSS as its editor and workbench. The inherited platform supplies the editor, extension host and API, terminal, Git integration, debugger, language intelligence, and workspace infrastructure. The source submodule is pinned to stable tag `1.151.1`, commit `5333c1dd678257d8b3d71cbd683e0923ad2d3d0d`. See the [M0 audit](M0_REPORT.md) for the distinction between source inspection and runtime evidence. [Upstream release](https://github.com/microsoft/vscode/releases/tag/1.151.1)

## Integration boundaries

| Component | Ownership and interfaces | Status |
| --- | --- | --- |
| Code - OSS | Workbench, desktop process, extension host, developer tools, workspace trust, and installation CLI | M1 packaged editor, profile, extension registry and native layout verified. The trusted fixture exercised the Git diff viewer and the Node debugger with the integrated terminal. |
| Crystal Foundation | A first-party extension activated by `crystal.diagnostics`. Uses stable VS Code APIs to report product, trust, and extension presence and activation. | Packaged command verified before and after workspace trust. Trust applies to the workbench. A vendor can still request independent approval for the folder and MCP tools. Read-only and credential-free. |
| Official Claude Code and Google Antigravity extensions | Vendor lifecycle, configuration, authentication, permissions, and native views. Public commands, workspace context, and MCP are the integration points. | M1 verified real edits, native conversations after restart, shared MCP and the existing Claude gateway in the packaged product. [Evidence](evidence/m1/foundation.md) |
| Crystal Brain | Local store, incremental indexing, source provenance, context retrieval, and reviewable project knowledge | Proposed |
| Crystal Manager | Agent selection, session links and labels, permission visibility, and handoff context where vendor APIs expose them | Proposed. Vendor systems remain authoritative for their state and approvals. |
| Crystal MCP | Shared local entry point to Crystal Brain through documented MCP transports and tool schemas | Proposed. Both extension clients must connect to the same project scope. |

[VS Code extension API](https://code.visualstudio.com/api/references/vscode-api) · [Claude Code for VS Code](https://code.claude.com/docs/en/vs-code) · [Google Antigravity for VS Code](https://antigravity.google/docs/ide/extensions/vscode/)

## Crystal Brain

- Keep a SQLite database in Crystal-owned local application data, with workspace identity based on canonical root paths and repository or worktree identity. Scope branch-specific knowledge by Git branch and worktree. Handle detached HEAD by commit identity and folders without Git by canonical workspace identity.
- Index paths, file fingerprints, and available workspace or document symbols. Use existing language intelligence and lightweight deterministic parsing for module relationships where supported. Record introductions, deletions, and renames by reconciling filesystem events with the current workspace snapshot.
- Store architectural summaries and technical decisions with source paths, content fingerprints or revisions, timestamps, and review state. Flag records for refresh when their supporting sources change or disappear. Current source takes precedence over stored summaries.
- Prefer SQLite full-text search and deterministic filters initially. Use bounded results with source references and freshness status. Record retrieval fixtures before investing in vector search, new LLM providers, or a graph database.
- Use transactional writes for each index update and persist enough revision state to reconcile after a crash or branch switch. Review changes and make stale or missing sources visible from Crystal.

## Crystal MCP and Crystal Manager

The M0 compatibility fixture uses a disposable read-only stdio tool backed by one local JSON record. Each official extension independently launched the same implementation and returned the matching persistent record. That verifies the local integration path and leaves Crystal MCP and Crystal Manager implementation to their planned milestones. [Final M0 evidence](evidence/M0_FINAL.md)

Start the integration probe with local stdio if both extensions support it. Each client may launch its own server process. The processes must resolve the same authorized workspace and share the same durable store safely. Consider authenticated loopback Streamable HTTP only if it is required by supported client configuration. Expose narrow query and inspection tools first. Route mutations through review and approval, and use workspace membership checks at every entry point. [MCP transports](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) · [Claude Code MCP](https://code.claude.com/docs/en/mcp) · [Google Antigravity MCP](https://antigravity.google/docs/mcp/)

Crystal Manager can track Crystal-owned handoff metadata and display permissions the agents make available through public interfaces. Verify vendor support before promising programmatic session control, transcript access, model selection, or permission events. Keep vendor sign-in and approvals in their supported flows. Reuse the existing Claude gateway through documented configuration scoped for the test, with secrets supplied by the user's existing mechanism. [Claude Code gateway rollout](https://code.claude.com/docs/en/llm-gateway-rollout)

## Local data and permissions

Index only within trusted workspace roots. Canonicalize paths on access and reject paths that escape those roots, including through junctions and symlinks. Exclude credential files and sensitive paths by default, honor relevant ignore settings, and minimize stored content. Keep logs free of credential values and raw secrets. Show the scope, provenance, and review status of knowledge returned to agents. Apply vendor approval and Crystal trust checks independently.

## Workspaces

The **Vibe Workspace** prioritizes agent views, code and diff review, Crystal Brain inspection, and session and permission visibility. M0 confirmed native vendor view placement and restoration in an isolated profile. Claude Sessions stayed in the primary sidebar, the Claude conversation stayed in an editor group, and Antigravity stayed in the secondary sidebar across a full restart. A dedicated Crystal container can present Crystal-owned views via the extension API.

The **Developer Workspace** preserves the conventional editor, Explorer, Source Control, terminal, and debugger. Confirm that switching layouts keeps open work and standard commands available. [Custom layout](https://code.visualstudio.com/docs/configure/custom-layout) · [Tree view API](https://code.visualstudio.com/api/extension-guides/tree-view)

## Upstream updates, branding, and distribution

Keep the stable source in the submodule and track Crystal changes in the parent repository as a small, reviewable overlay or patch series. For each upstream update, advance the pin explicitly and rerun build, real-agent, workspace layout, and packaging gates before adoption. Keep existing upstream notices and verify the terms of each candidate extension. Test authorized VSIX installations from verified owners and preserve a route for compatible third-party extensions.

The packaged foundation overlay sets the Open VSX gallery and supplies the verifier required by the pinned extension-management code. The verifier checks signed VSIX bytes against the Open VSX registry's published public key and fails closed for invalid or unavailable verification data. Manual VSIX installation remains upstream-owned. The overlay also stages the built-in Crystal Foundation extension. It touches neither application binaries nor branding assets. [Overlay](scripts/foundation-overlay.mjs) · [Verifier](registry/open-vsx-sign/README.md)

Crystal uses its own default application data, settings and extension directories. M1 acceptance uses explicit disposable profile paths. Crystal-owned data added in M2 should stay behind the first-party extension boundary and obey the workspace trust reported by the workbench. [M2 implementation plan](M2_PLAN.md)

The M1 test harness lives outside the desktop application. It uses the upstream Playwright dependency for necessary interactions with visible controls, diagnostics from the extension host, read-only checks of workbench layout keys, and a disposable MCP probe. No vendor database or private API is part of the integration. The harness keeps approval decisions with the user. [Testing policy](TEST_PLAN.md)

[Release identity](release/identity.json) defines all Crystal names. The Windows build uses upstream `product.nameShort` as the executable basename. During M1, apply Crystal branding at the product configuration boundary. Assign isolated data directories, app IDs, installer IDs, shell associations, and mutexes. During M6, check the packaged executable name, file metadata, installer identity, and release notes together. [Upstream Windows setup tasks](https://github.com/microsoft/vscode/blob/5333c1dd678257d8b3d71cbd683e0923ad2d3d0d/build/gulpfile.vscode.win32.ts) · [Marketplace policy](https://code.visualstudio.com/docs/supporting/faq)
