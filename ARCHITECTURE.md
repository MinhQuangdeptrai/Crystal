# Crystal architecture

## Snapshots

A workspace worker keeps a local SQLite baseline and before/after groups separate from Brain and provider configuration. Crystal handoffs await a scan. File events trigger background reconciliation for edits from any process. A native Review tree and read-only content provider supply historical diffs. Restore checks disk and unsaved documents before writing and schedules an inverse snapshot. See [M9 limits](M9_REPORT.md).

## Embedded development

Since c-11 the Arduino Activity Bar container owns the Embedded webview. Its visibility activates Embedded Mode and scopes discovery. The view sends allowlisted action IDs to Foundation. Editing, output, diagnostics, board pickers and upload confirmation stay native.

Foundation contributes Embedded Mode alongside Vibe and Developer. `embedded.cjs` coordinates the native view, discovery, project selection, Problems and build output. One trusted local folder scopes project settings in workspaceState. `embedded-manager.cjs` manages board and library packages shared across Crystal projects. `arduino.cjs` runs the verified CLI directly with isolated data, cache, downloads and sketchbook under `%LOCALAPPDATA%\Crystal\Arduino`. See [M8](M8_REPORT.md) for pins and index sources.

Builds use the selected sketch, FQBN and board options. Dependency snapshots and diagnostic proposals describe historical builds. Users review them before verification in Brain. Upload requires a fresh build, port checks, a disconnected monitor and confirmation. The hidden PowerShell serial helper owns the port during a connection. The monitor and plot share bounded history. Connecting can reset a device and every manual line requires confirmation.

The existing Brain stdio transport offers an opt-in Embedded grant per project and vendor. It exposes board discovery, firmware settings, libraries, diagnostics, compile, shared serial excerpts and fix proposals. Compile, sharing and proposals require interactive approval. The interface provides no upload, arbitrary shell or serial write tool. Neither metadata nor successful compilation establishes physical wiring.

## Crystal 0.2 Alpha experience

Crystal Home and Usage are first-party editor webviews. They render packaged assets with a restrictive Content Security Policy and use fixed, user-initiated actions. The Vibe navigation, Context Inspector and workbench retain native focus, sizing and tab persistence. Fresh profiles open in Vibe. Earlier workspace mode selections still load from the same workspace state. The initial auxiliary bar closes once when empty. Developer Mode remains available from the status bar and command palette. Built-in AI chat is off by default and stays configurable through the upstream setting.

Claude can open in a central editor group using its contributed command. Antigravity remains a native view. Use **View: Move View** for user-controlled placement where the vendor supports it. The fallback uses its contributed sidebar with the editor and browser beside it. Agent authentication, session lists, model execution and edit decisions belong to each extension.

Usage refresh reads the bounded local Brain event log. Only completed MCP results count. Project filters use the selected folder’s canonical Brain scope. A fresh opaque identifier distinguishes a Crystal window from earlier retained events. These metrics describe local delivery and are separate from vendor sessions and billing. See [usage evidence](evidence/m7/B.md).

Crystal opens the upstream Integrated Browser in a native editor group. **Open Local Preview Beside** accepts explicit HTTP or HTTPS loopback addresses from the user. Websites run under the upstream sandbox and site permissions, with workspace browser storage as the default. Agent browser tools in optional built-in chat default to disabled. The stable extension surface does not supply a separately scoped browser session token for the two official vendor clients. Manual browser inspection and reviewed attachment stay available. [Operational scope](M7_REPORT.md) · [Upstream browser documentation](https://code.visualstudio.com/docs/debugtest/integrated-browser)

## Code - OSS foundation

Crystal targets Windows x64 and uses Microsoft Code - OSS as its editor and workbench. The inherited platform supplies the editor, extension host and API, terminal, Git integration, debugger, language intelligence, and workspace infrastructure. The source submodule is pinned to stable tag `1.151.1`, commit `5333c1dd678257d8b3d71cbd683e0923ad2d3d0d`. See the [M0 audit](M0_REPORT.md) for the distinction between source inspection and runtime evidence. [Upstream release](https://github.com/microsoft/vscode/releases/tag/1.151.1)

## Integration boundaries

| Component | Ownership and interfaces | Status |
| --- | --- | --- |
| Code - OSS | Workbench, desktop process, extension host, developer tools, workspace trust, and installation CLI | M1 packaged editor, profile, extension registry and native layout verified. The trusted fixture exercised the Git diff viewer and the Node debugger with the integrated terminal. |
| Crystal Foundation | A first-party extension activated on startup, view open or command invocation. Uses stable VS Code APIs to report product, trust, and extension presence and activation. | Packaged command verified before and after workspace trust. The diagnostics command remains read-only. The indexing worker requires a trusted local root. Vendor approvals remain independent. |
| Official Claude Code and Google Antigravity extensions | Vendor lifecycle, configuration, authentication, permissions, and native views. Public commands, workspace context, and MCP are the integration points. | M1 verified real edits, native conversations after restart, shared MCP and the existing Claude gateway in the packaged product. [Evidence](evidence/m1/foundation.md) |
| Crystal Brain | Local store, incremental indexing, source provenance, context retrieval, and reviewable project knowledge | Implemented in M2. See [results](M2_REPORT.md). |
| Crystal Manager | Agent selection, session links and labels, permission visibility, and handoff context where vendor APIs expose them | Proposed. Vendor systems remain authoritative for their state and approvals. |
| Crystal MCP | Shared local entry point to Crystal Brain through documented MCP transports and tool schemas | M2 verified two protocol clients. See M3 evidence for the separate opt-in vendor adapters. |

[VS Code extension API](https://code.visualstudio.com/api/references/vscode-api) · [Claude Code for VS Code](https://code.claude.com/docs/en/vs-code) · [Google Antigravity for VS Code](https://antigravity.google/docs/ide/extensions/vscode/)

## Crystal Brain

[Crystal Foundation 0.2](extensions/crystal-foundation/BRAIN.md) owns a native tree, commands and a bounded worker per local trusted folder. The worker serializes requests. Clients only see tool results for that folder. A debounced watcher batches paths, and the built-in Git API signals HEAD changes. A scan reconciles Git-visible names including untracked sources, skips unchanged metadata, hashes remaining candidates and updates only changed facts in one immediate transaction. Directory events, startup and branch changes can require broader reconciliation. A HEAD change during a scan aborts the transaction.

The local store uses SQLite WAL, schema version 1, structural tables, FTS5, explicit source links and reviewed records. Its identity hashes the canonical folder, Git directory and filesystem identity, plus symbolic ref or detached commit. Plain folders use their real path. A stamp includes size, file identity and nanosecond modification and change times. Git inventory uses an isolated empty Git directory for plain folders. Each scope limits indexing to 25,000 candidate files, 512 KiB per file, 256 MiB read per scan, 5,000 memory records and a 131,072-page SQLite limit. The worker heap limit is 256 MiB. These are per-scope limits, not a total profile disk quota.

The shipped TypeScript parser and lightweight declaration extractors produce deterministic facts. Local references resolve only against the indexed file set. BM25, path and symbol matches rank candidates. The context compiler adds resolved neighbors and reviewed decisions, tasks and tests, prioritizing relevant evidence and recent reviews. Stale or proposed records cannot be presented as verified. Every response identifies the snapshot and marks its content untrusted. [Source](extensions/crystal-foundation/brain) · [Test matrix](M2_REPORT.md)

- Keep a SQLite database in Crystal-owned local application data, with workspace identity based on canonical root paths and repository or worktree identity. Scope branch-specific knowledge by Git branch and worktree. Handle detached HEAD by commit identity and folders without Git by canonical workspace identity.
- Index paths, file fingerprints, and available workspace or document symbols. Use existing language intelligence and lightweight deterministic parsing for module relationships where supported. Record introductions, deletions, and renames by reconciling filesystem events with the current workspace snapshot.
- Store architectural summaries and technical decisions with source paths, content fingerprints or revisions, timestamps, and review state. Flag records for refresh when their supporting sources change or disappear. Current source takes precedence over stored summaries.
- Prefer SQLite full-text search and deterministic filters initially. Use bounded results with source references and freshness status. Record retrieval fixtures before investing in vector search, new LLM providers, or a graph database.
- Use transactional writes for each index update and persist enough revision state to reconcile after a crash or branch switch. Review changes and make stale or missing sources visible from Crystal.

## Crystal MCP and Crystal Manager

The M0 compatibility fixture uses a disposable read-only stdio tool backed by one local JSON record. Each official extension independently launched the same implementation and returned the matching persistent record. That verifies the local integration path and leaves Crystal MCP and Crystal Manager implementation to their planned milestones. [Final M0 evidence](evidence/M0_FINAL.md)

M2 uses a user-enabled read-only stdio adapter per client. It connects to a private per-window named pipe, routing only validated tool queries to the authorized folder worker. Closing sharing disconnects clients. The user controls all proposal and review mutations. [MCP contract](extensions/crystal-foundation/BRAIN.md) Consider authenticated loopback Streamable HTTP only if it is required by supported client configuration. Expose narrow query and inspection tools first. Route mutations through review and approval, and use workspace membership checks at every entry point. [MCP transports](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) · [Claude Code MCP](https://code.claude.com/docs/en/mcp) · [Google Antigravity MCP](https://antigravity.google/docs/mcp/)

Crystal Manager can track Crystal-owned handoff metadata and display permissions the agents make available through public interfaces. Verify vendor support before promising programmatic session control, transcript access, model selection, or permission events. Keep vendor sign-in and approvals in their supported flows. Reuse the existing Claude gateway through documented configuration scoped for the test, with secrets supplied by the user's existing mechanism. [Claude Code gateway rollout](https://code.claude.com/docs/en/llm-gateway-rollout)

## Local data and permissions

Index only within trusted workspace roots. Canonicalize paths on access and reject paths that escape those roots, including through junctions and symlinks. Exclude credential files and sensitive paths by default, honor relevant ignore settings, and minimize stored content. Keep logs free of credential values and raw secrets. Show the scope, provenance, and review status of knowledge returned to agents. Apply vendor approval and Crystal trust checks independently.

## RC1 workspaces

Crystal Foundation 0.4.0 contributes a **Vibe Workspace** activity bar container, native navigation tree, Context Inspector and status-bar switch. [Workspace implementation](extensions/crystal-foundation/workspace.cjs) uses [Tree Views](https://code.visualstudio.com/api/extension-guides/tree-view) and [built-in commands](https://code.visualstudio.com/api/references/commands). The Inspector shares its provider state with the Explorer Brain view. No duplicate worker, chat client or conversation storage is involved.

The packaged fixture places Claude's native view in the secondary sidebar. Antigravity, Claude Sessions and Crystal use the primary sidebar in turn. This differs from the customized M0 profile. Crystal opens vendor-contributed views and conversation controls. Installation and activation come from the local extension host. No command changes vendor permissions, sends a prompt or infers account state.

**Developer Mode** selects Explorer and hides the secondary sidebar. A workspace memento records the selected mode, Vibe navigation visibility and outgoing editor group layout. Crystal applies saved geometry only when the group count agrees, with a guard against overlapping transitions. Native Code - OSS persistence owns tabs, panel state, sizes and user-moved views. Switching presets does not snapshot arbitrary sidebar customization. [Workspace guide](extensions/crystal-foundation/README.md) · [M4 evidence](M4_REPORT.md)

## Upstream updates, branding, and distribution

Keep the stable source in the submodule and track Crystal changes in the parent repository as a small, reviewable overlay or patch series. For each upstream update, advance the pin explicitly and rerun build, real-agent, workspace layout, and packaging gates before adoption. Keep existing upstream notices and verify the terms of each candidate extension. Test authorized VSIX installations from verified owners and preserve a route for compatible third-party extensions.

The packaged foundation overlay sets the Open VSX gallery and supplies the verifier required by the pinned extension-management code. The verifier checks signed VSIX bytes against the Open VSX registry's published public key and fails closed for invalid or unavailable verification data. Manual VSIX installation remains upstream-owned. The overlay also stages the built-in Crystal Foundation extension. It touches neither application binaries nor branding assets. [Overlay](scripts/foundation-overlay.mjs) · [Verifier](registry/open-vsx-sign/README.md)

Crystal uses its own default application data, settings and extension directories. M1 acceptance uses explicit disposable profile paths. M2 stores its scope-specific databases in the first-party extension global storage and observes workbench trust. [M2 implementation plan](M2_PLAN.md)

The M1 test harness lives outside the desktop application. It uses the upstream Playwright dependency for necessary interactions with visible controls, diagnostics from the extension host, read-only checks of workbench layout keys, and a disposable MCP probe. No vendor database or private API is part of the integration. The harness keeps approval decisions with the user. [Testing policy](TEST_PLAN.md)

[Release identity](release/identity.json) defines all Crystal names. The Windows build uses upstream `product.nameShort` as the executable basename. During M1, apply Crystal branding at the product configuration boundary. Assign isolated data directories, app IDs, installer IDs, shell associations, and mutexes. During M6, check the packaged executable name, file metadata, installer identity, and release notes together. [Upstream Windows setup tasks](https://github.com/microsoft/vscode/blob/5333c1dd678257d8b3d71cbd683e0923ad2d3d0d/build/gulpfile.vscode.win32.ts) · [Marketplace policy](https://code.visualstudio.com/docs/supporting/faq)

## M3 agent context boundary

Crystal Foundation owns trusted-folder grants, local named pipes and the Inspector. Read-only MCP-only grants create one lookup endpoint with no hook endpoint, proposal tool or rule. Automatic hooks remain experimental. The extension host uses the same single-folder worker and branch-keyed SQLite store as M2. Grants persist in Crystal profile storage for this folder. Random live capability paths rotate on open and are never written to workspace configuration. No network listener, account access, vendor database reader or additional model client is involved.

A short-lived hook adapter filters event type, working directory, workspace and subagent scope, drops slash commands and recognized secrets, and forwards at most 240 normalized characters for local ranking. A separate stdio adapter exposes only task lookup plus an optional proposal tool. Project rules recommend a lookup. The client decides whether to call. Both routes check authority before and after retrieval, revalidate candidate files and return bounded untrusted evidence. A provider may retain the evidence once delivered. This is a local trust boundary, not a sandbox against processes running as the same OS user.

The log retains operation metadata, opaque project scope, status, counts, bytes and service timing. Prompt bodies, raw responses and project text are absent. Inspector details are in memory. Proposal writes require existing evidence, use the agent origin and remain unverified. The service rate limits proposals. Only the local review command can promote them through the UI. Verification rechecks source fingerprints. M2 read-only sharing keeps its original schema.

Manual retrieval uses the same bounded evidence selection without opening a vendor bridge. The user previews the data locally. A copy request triggers a second lookup and requires identical scope and text before writing to the system clipboard. The user controls any subsequent paste. The Inspector separates preparation, the last observed lookup, and unverified session use. The versioned M3 experiment summary is static and checked against archived receipts.

See [operating instructions](extensions/crystal-foundation/BRAIN.md) and [M3 verification](M3_REPORT.md) for client-specific limits.

## RC1 reliability boundaries

Crystal Foundation rejects reads during active indexing or knowledge mutations and discards outstanding results overtaken by a mutation. A busy response carries no old context. Source associations are rechecked before delivery. Clients must wait for reconciliation and make a fresh request. Explicit read-only MCP and manual review are the supported paths. Automatic delivery remains experimental.

The Open VSX adapter checks the cache identity used by the pinned downloader against the package before accepting a signed archive. HTTPS registry trust and individual publisher trust remain separate. [Release evidence](FINAL_REPORT.md) covers the real gallery path, installer isolation and outstanding distribution decisions. The Windows package keeps the pinned executable and inventories every installed application file independently from the generated uninstaller.
