# Crystal M3 · Automatic project context

**Engineering status — PARTIAL.** See the [sanitized receipts](evidence/m3/live.json). The approved M1 executable was reused with only the first-party extension staged. No vendor patch, hidden model client, account change or desktop rebuild.

## Supported paths

| Installed official client | Documented interface | Evidence boundary |
| --- | --- | --- |
| Claude Code 2.1.358 | [VS Code extension](https://code.claude.com/docs/en/vs-code), [hooks](https://code.claude.com/docs/en/hooks), [project rules](https://code.claude.com/docs/en/memory), [MCP](https://code.claude.com/docs/en/mcp) | UserPromptSubmit returns additionalContext before inference. SessionStart, PreToolUse, PostToolUse, Stop and SessionEnd are lifecycle candidates, not installed observers. |
| Antigravity 1.14.0 | [VS Code extension](https://antigravity.google/docs/ide/extensions/vscode/), [hooks](https://antigravity.google/docs/hooks/), [workspace rules](https://antigravity.google/docs/rules-workflows/), [MCP](https://antigravity.google/docs/mcp/) | PreInvocation supports injectSteps on documented hosts. SessionStart, tool events, PostInvocation and Stop cannot be presumed available in this extension. Test the extension independently. |

[Claude skills](https://code.claude.com/docs/en/skills) and [Antigravity skills](https://antigravity.google/docs/skills/) depend on selection. They do not ensure per-request delivery. No vendor-owned conversation is queried through a private API. Only the documented hook payload or an explicit tool query reaches the local adapter.

## Protocol and controls

- Each vendor has an independent off-by-default folder grant. A trusted folder and matching local process root are required. Changing branch blocks access through the previous index. Secrets and unsupported paths are filtered heuristically. Users must still review the data they approve.
- Automatic lookup uses at most 12 search terms and a 3,584-byte JSON limit. Hook output including the evidence warning is capped at 4,096 UTF-8 bytes. Source paths and symbol line numbers are included where available. AGY suppresses consecutive duplicates in the same conversation when the request and retrieved items match.
- A separate opt-in rule recommends native MCP lookup. Listing tools does not establish invocation. Agent proposals remain outside retrieval pending evidence review through Manage Project Memory. No background transcript collection. [Usage and revocation](extensions/crystal-foundation/BRAIN.md)
- Tested with Playwright Electron against the packaged Crystal.exe in the trusted, isolated M1 fixture. Fresh sessions, distinct variables and parcel numbers, equivalent one-line JavaScript tasks, same vendor settings per client. No prompt named the integration. Each requested a project routing prefix or null. The harness generated a random 64-bit label, checked a fixture-owned human proposal and verified it through Brain's store API. It was never in project sources, rules or prompts. This automated fixture setup did not approve any agent proposal.
- The same decision ID was updated with a different random value after closing the app. Both the enabled and update scans parsed zero source files. Only the final stale stage changes the supporting source. Each send is reserved before clicking. No retry of uncertain submissions.

## M2 coverage reconciliation

T01–T07 refer to upstream and packaged foundation evidence in [M0](M0_REPORT.md) and [M1](M1_REPORT.md). Their MCP probe is not M3 delivery. [M2](M2_REPORT.md) covers T08–T13, including 19/20 top-five lookups, persistence, isolation and sensitive input checks. T09 does not imply automatic session capture. T14 covers bounded standalone measurements, not the full vanilla desktop comparison. T15 was skipped in M2 because it requires opposed live vendor edit decisions. It remains **NOT VERIFIED** in M3. A tool permission request or Brain review alone cannot satisfy that test. T16 verified transaction rollback and reopen, not killing the full desktop in both phases. T17 installation and uninstall remain a release gate.

## Regression

The serialized Node run passed 10 M2 and 4 M3 checks. This includes real local stdio and named pipes, simulated protocol inputs distinct from paid verification, the Windows command handler, proposal and verification separation, workspace and branch denial, revocation, redaction and evidence invalidation. Asset checks matched the original executable SHA-256 `39B14A08F09302266335AEEC9DE64754C48080336B2174A6DDC5E06F90CE1501`, all four native dependency hashes and signature states, and both notices.

## Ordinary-task benchmark

| Stage | Claude Code | Antigravity |
| --- | --- | --- |
| Disabled | null, 99.218 s including user wait | null, 10.473 s |
| Enabled, first value | Exact, 34.007 s, hook 8.84 ms | null, 10.662 s, no retrieval |
| Updated, after restart | Hook 9.16 ms, interrupted after the user rejected a Bash request | null, 7.607 s, no retrieval |
| Additional authorized checks | null, 6.865 s, hook 7.23 ms. Inspector contained the updated decision. This extra task explicitly disallowed tools and requested available context only. | Exact via GEMINI.md and MCP, 11.399 s, lookup 4.99 ms. Exact again after restart, 10.652 s, lookup 4.98 ms. |
| Changed source | 7.511 s, hook 13.36 ms, one stale. Five structural references remained. First declaration wrong, final null | null, 13.578 s, MCP 4.05 ms, one stale, zero returned |

Timing starts immediately before clicking Send and ends at the first observed completed declaration. Sampling is about 550 ms plus UI work. Approval delays and manual observation gaps are included. Interrupted completion time is NOT MEASURED. The local service timer excludes adapter startup, provider delivery and inference. The UI showed Claude Default (recommended), High, Auto and Gemini Hydrogen Medium. Underlying gateway routing was not independently measured. Input tokens, output tokens, total source reads and total vendor tool calls are **NOT MEASURED**. The receipts count only Crystal calls. No speed or token saving is inferred. A correct declaration does not establish obedience to every prompt constraint. Claude displayed Bash tool activity on the update task despite instructions to avoid shell commands.

Both clients used the same branch-specific database. Claude used the original random label. Antigravity used the replacement. The evidence does **not** establish that both applied the replacement successfully. The new label was present in the Claude-side local Inspector, but its follow-up declaration was null. There is no supported provider acknowledgement for individual context items.

### What changed during testing

The native Antigravity configuration uses direct PreInvocation command handlers. A Windows shell reproduction showed that an unprotected leading quote broke the Node path with spaces, and the corrected command passed the local contract check. That alone did not cause a real hook lookup. The modular rule yielded no lookup on either live positive task. The final fallback uses a new workspace GEMINI.md if absent and preserves a pre-existing one. The change included stronger discovery wording. Location and wording were not isolated experimentally. Two fresh positive sessions and the stale case then showed real MCP list and call events. No AGY hook delivery is claimed. Projects with an existing GEMINI.md use the modular rule and have no verified automatic guarantee.


## Packaged result and verdict

All 5 authorized Claude sends and 6 Antigravity sends were used, including the separately approved additional checks. The [first-declaration receipts](evidence/m3/live.json) are intentionally conservative. [Read-only Windows accessibility observations](evidence/m3/accessible.json) confirmed the Claude stale answer started with a string containing null and ended with actual null. The stale label was absent. This fails the requested single-declaration format. The other rechecked Claude tabs each had one declaration. Both clients excluded the stale decision after one changed source was parsed and one record invalidated.

The native Inspector showed both client sections, proposals, retrieval sizes of 359 bytes for the AGY positive and 726 bytes for Claude, and the updated label in the Claude tree. No live agent proposal was solicited. Proposal behavior was tested over real local stdio. Branch switches and unauthorized workspace denial were tested locally rather than disclosing the record to another model.

The four M3 checks also passed under Crystal's embedded Node. After cleanup there were zero integration descriptors or live adapter processes, both original M1 MCP entries remained, and the packaged panel observed file creation, search and deletion. Test conversation history stays in the isolated vendor profile. Only the first-party extension changed. There is no new installer.

**PARTIAL.** Supported integration and local controls work. The AGY advisory fallback produced two exact results, including a restart. Claude used the initial value and did not reliably apply the replacement. Do not advertise guaranteed injection, consistent compliance, or a speed improvement. Follow up on Claude's response to reviewed context with equivalent new blinded tasks and explicit quota before closing M3.
