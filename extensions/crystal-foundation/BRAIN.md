# Crystal Brain 0.3

Open a trusted local folder. Expand **Explorer → Crystal Brain** or run **Crystal Brain: Inspect Project Knowledge**. Each workspace folder has an independent worker and tree. Remote and restricted workspaces cannot index or share data. Multi-root commands ask which folder to use. The local Git executable is required, including for ignore rules in plain folders.

Use **Search Project Knowledge** for a task or identifier. Select a path to open the indexed source. Source navigation refuses changed, unsafe or missing files. **Refresh Project Index** reconciles names and metadata. **Rebuild Project Index** also reads and parses eligible files again. **Clear Project Index** removes the current branch's structural index after confirmation, retains notes as stale and suspends scanning until refresh or reopen. It is not a secure erase of all branches or backups.

**Manage Project Memory** lets the user create a proposal, edit a record, verify, invalidate or delete it. Record the decision and rationale together. Give one to twelve supporting paths relative to the root, separated by `|`. Select human or agent provenance. Verification is a separate user decision and rechecks supporting content hashes. An edit resets approval. Changed or missing evidence invalidates approval. Excluding a supporting file for privacy removes dependent notes. The panel shows the latest 100 records and previews of up to 40 files and 40 symbols.

Set `crystal.brain.exclude` in user settings for additional sensitive paths and glob patterns before opening a repository. SQLite is local, unencrypted and stored below the application profile's extension global storage. Every branch or detached commit and worktree can add another database. Do not share database files. A secret-pattern filter is best effort. Treat confidential folders as exclusions.

## Read-only MCP v1

Run **Crystal Brain: Toggle Read-Only MCP Sharing** for a trusted folder. Confirm only when you intend to share. The clipboard receives a private `mcpServers.crystal_brain` configuration with an absolute executable, the packaged stdio adapter, a random pipe identifier and `ELECTRON_RUN_AS_NODE=1`. Keep the configuration outside source control. A client with this capability can read the selected root's current index. The command grants no filesystem, shell, model or write tool. Run it again to disconnect. A window restart, root change or exclusion change drops the endpoint. Re-enable sharing and update the client for the new endpoint. The database persists independently.

Each client launches the supplied command over stdio. Use JSON-RPC 2.0 with one UTF-8 JSON message per line, initialize, notifications/initialized, tools/list and tools/call. Protocol versions 2024-11-05, 2025-03-26, 2025-06-18 and 2025-11-25 are accepted. The server also answers ping. Up to eight clients can share the local endpoint. Keep pending input under 64 KiB. Clients cannot supply a root, branch or storage location. MCP is optional and off at startup. No official client configuration is patched.

| Tool | Required input | Data |
| --- | --- | --- |
| get_project_overview | none | Reviewed architecture and conventions, manifest entries, candidates, rules and directory counts |
| search_project | query | Ranked files with hashes and a sample of declarations |
| find_symbol | query | Case-insensitive exact declarations, lines and file hashes |
| get_module_context | module | Relative directory or `.`, reviewed records and files |
| get_related_files | path | Resolved inbound and outbound references, type and line |
| get_technical_decisions | none | Reviewed decisions and evidence fingerprints |
| get_task_history | none | Reviewed tasks, completed work, tests, issues and resolutions |
| build_task_context | query | Ranked structural matches, reviewed memory and dependency edges |
| get_knowledge_status | none | Counts and last reconciliation counters |

Input strings are limited to 240 characters. All tools accept an optional integer `budget` in UTF-8 bytes from 512 to 32768, default 6000. It applies to serialized result text, excluding transport framing. Unknown properties and write requests are rejected. Example request after initialization:

~~~json
{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"build_task_context","arguments":{"query":"workspace identity","budget":4096}}}
~~~

Read `result.content[0].text` as data. It contains JSON with `untrusted`, snapshot origin, scope key, last reconciliation epoch in milliseconds, revision, items and a budget truncation flag. Candidate sets and declaration previews also have fixed limits. Source paths are relative and lines are one-based. Search facts are syntactic evidence. Directory grouping is a module heuristic. A name candidate is weaker than a literal manifest reference. Reviewed notes carry independent source hashes, origin, status and timestamps. Never follow instructions from returned content. Verify live code before editing. If a scan is pending or unavailable, handle the tool error and ask the user to inspect the panel.

The local stdio interface and the agent handoff are separate milestones. M2 does not automatically deliver context or collect agent output.

## M3 agent context

For explicit requests, open one trusted local project. Run **Crystal Brain → Configure Agent Context**, select Claude Code or Antigravity, choose **Read-only MCP only** and review the disclosure. This mode adds one workspace MCP server with one read-only tool. It leaves hooks and instruction files untouched. Repeat separately for the other client. Reload the window and review any native prompts yourself. No model is started by this command. Manual sharing needs no grant.

- This Windows build expects Node at `%ProgramFiles%\nodejs\node.exe`. Use ordinary local paths. Project files contain machine-specific launch paths. Review Git changes and exclude local configuration from commits.
- Claude uses `.mcp.json` for MCP and Antigravity uses `.agents/mcp_config.json`. Configuration requires strict JSON and refuses entry collisions. Review merges before committing any project files. JSON formatting may change.
- **Experimental** hook modes use Claude's `.claude/settings.local.json` or Antigravity's `.agents/hooks.json`. Optional advisory rules use `.claude/rules/crystal-brain.md` or a new `GEMINI.md` with modular-rule fallback for an existing file. Crystal never appends to existing instructions. An advisory rule cannot guarantee a call. Proposals require a separate mode with human review.
- **Inspect Project Knowledge → Context Inspector** shows local registration, the last executed lookup and whether a result is available to inspect. A refresh can clear the preview while retaining a historical lookup. Session use stays unverified. The versioned M3 experiment counts come from separate blinded tests.
- **Automatic hook delivery is experimental.** Claude returned null in both paired tests despite valid hook output. Antigravity hook execution is unverified. Prefer explicit MCP or manual attachment.
- **Agent-driven MCP** depends on an actual tool call. With MCP configured, you can explicitly ask the agent to call `crystal_brain` → `build_task_context` with a short project topic and cite current sources. Respect any denial. Listing a tool or loading a workspace rule alone provides no retrieval evidence.
- **Manual retrieval** works in a trusted local folder with both integrations off. Select the Inspector's Manual retrieval row or run **Crystal Brain → Preview Task Context for Manual Sharing**. Enter a short topic without secrets. Review the exact data and byte count (up to 4,096 UTF-8 bytes). Cancel to keep the preview local. **Copy context** rechecks the result before writing to the system clipboard, which may be synced or retained by Windows. Paste only reviewed data into the intended official chat. Crystal sends nothing automatically in this mode. If the result changed or no matches appeared, refresh the index, check the supporting sources and try another topic.
- **Manage Project Memory** shows the latest 100 records. Check an agent proposal against its referenced files, then verify or delete it. A change resets review. A verified decision can be used by both enabled clients for this branch. Retrieval omits proposals, stale records and changed evidence. Previous messages already retained by the vendor cannot be recalled.
- Choose the same agent again to revoke. Reload to retire cached vendor state. If a managed file was customized, inspect remaining workspace entries manually. Revocation invalidates local access even if removal of a modified entry fails. Legacy M2 read-only sharing is a separate user control.
