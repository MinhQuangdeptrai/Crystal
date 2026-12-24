# Crystal M3 · Vendor context reliability

**Engineering verdict — PARTIAL.** Automatic hook delivery remains experimental. Further Claude automatic-hook experiments are closed. Prioritize explicit read-only MCP retrieval and manual context attachment. The original results below remain historical.

## Explicit retrieval and attachment gate

The new **Read-only MCP only** mode registers one lookup tool without registering a hook, adding a rule or enabling proposals. The packaged picker shows it first. Existing registrations are not silently migrated. Users who want to switch can revoke an old grant and choose this mode through Configure Agent Context.

**Claude Code MCP — PASS.** A fresh official Claude Code session in the packaged app discovered one tool, requested user approval and called `build_task_context`. The read-only server returned one reviewed decision (359 bytes). Claude returned its exact random routing prefix and supporting filename. There was no Crystal hook event. Playwright launcher 21360 started workbench 1536. The workspace configuration and instruction fingerprint matched its starting state after revocation.

**Manual attachment — PASS.** With explicit user consent, Crystal started a fresh workbench (47120/17284) with no grants and a replacement verified value. The native preview matched the independent database record. After Copy context the system clipboard and pasted composer text both matched the complete 502-byte payload. A fresh Claude conversation returned the new value and supporting filename, with zero Crystal calls. The prior preview-only result is superseded for this workflow. Clipboard contents may remain in Windows history.

**Gate PASS, M3 remains PARTIAL.** [Sanitized receipts](evidence/m3/explicit.json). Two approved Claude prompts used, no retries, no Antigravity request. Both tests used a synthetic decision backed by a disposable source in the actual branch-scoped Brain store. The fixture, temporary grant and adapter were removed. Configuration and instruction fingerprints matched after cleanup. No hook experiment ran. T05 across both clients after restart and T15 remain release gates. M4 layout work was authorized with these limits.

## Historical reliability closure · 2026-12-24

[Fresh-session receipts](evidence/m3/reliability.json) · [Focused regression](evidence/m3/reliability-tests.txt) · [Procedure](TEST_PLAN.md#m3-reliability-closure)

| Gate | Status | Direct observation |
| --- | --- | --- |
| Disabled control | PASS | Claude returned null, zero Crystal calls. No new Antigravity control. |
| Claude 2.1.358 automatic hook output | PASS | Both UserPromptSubmit commands returned valid JSON with the active random value, 726 bytes of additional context, exit 0 and a successful stdout write. |
| Claude model receipt | NOT VERIFIED | No per-item acknowledgement. The ordinary extension output logs provided no matching event or additionalContext entry. |
| Claude model use | FAIL | 0/2 exact. Both single declarations used null, including after rotation. The missing value in the answer cannot distinguish a dropped reminder from a model ignoring it. |
| Antigravity 1.14.0 agent-driven MCP | PASS | 2/2 exact. Each fresh chat listed tools and made a distinct 359-byte lookup. Both answers matched the current value plus a different parcel number. |
| Antigravity automatic hook | NOT VERIFIED | Zero PreInvocation lookups observed. No claim about extension support beyond these runs. |
| Existing instructions | PASS | Byte equality and one SHA-256 across five checkpoints. A separate modular rule existed only during the grant. Collision and customized-rule tests passed. |
| Inspector | PASS | Both live phases showed local retrieval and unverified session use. After revocation the final UI also showed versioned experiment counts separately from current activity. |
| Manual retrieval | PASS | With zero grants, the packaged command previewed 502 bytes including the replacement and warning. Copy was offered. The operator cancelled. |
| Clipboard transfer and subsequent model use | NOT VERIFIED | No system clipboard write or vendor submission from the preview. |

### Evidence boundary

The [Claude hook reference](https://code.claude.com/docs/en/hooks#userpromptsubmit-decision-control) documents an exit-zero JSON response with `hookSpecificOutput.hookEventName` equal to `UserPromptSubmit` and a string in `hookSpecificOutput.additionalContext`. The client can insert a reminder without displaying a chat message. The existing envelope matched. A fixture-only observer inherited stdin, ran the unchanged Crystal adapter, compared its stdout with the independently read active decision and forwarded the original bytes. The writes completed 555 and 524 ms after submission, before the corresponding replies at 4,537 and 3,101 ms. This measures output from Crystal. No CLI substitution, provider traffic inspection or transcript access was used.

[Google's rules reference](https://antigravity.google/docs/rules/#directory-scoped-rules) describes standalone instructions and modular workspace rules. The test exclusively created a synthetic GEMINI.md before configuration, with ordinary JavaScript and source-comment instructions. Crystal used `.agents/rules/crystal-brain.md` with `trigger: always_on`. The two MCP calls establish retrieval under these conditions. They cannot isolate the rule's causal effect or establish compliance with arbitrary instructions. Prior modular-rule misses remain relevant.

### Test design and limits

The user approved up to three new requests per vendor. Claude used three including the disabled control. Antigravity used two. No retry or carry-over. Each fresh session received the same JavaScript task except for the variable and serial. It requested a reviewed prefix or null, prohibited file, shell and web access, and named no client, integration, tool or value. The operator generated a new 64-bit label outside project sources and replaced it on the same verified decision while Crystal was closed. Both clients used one branch scope. The new value stayed out of prompts and rules. The same prompt constraint may affect model behavior. Two positives per vendor do not estimate a general success rate.

Claude had hook-only access. Antigravity had its hook and an advisory MCP rule. Proposals were off. Both used their previous UI settings. Playwright launcher and Windows workbench PID pairs were 46408/10828 for control, 20420/37960 for first, and 27676/27968 for replacement. The launcher ancestry and executable path were checked through Windows process inventory. The Inspector showed the active record during both runs. Only an exact blinded declaration correlated with a real retrieval counts as experimental use.

The manual check initially missed the virtualized tree after restoring a scrolled view. Focusing the named tree and pressing Home fixed the check. A new isolated process (21696/45168) confirmed the final UI with grants off. Native dialog text was checked in memory and dismissed. During cleanup one synthetic source invalidated one decision. The generated source, decision and rule fixtures were removed, both original MCP entries remained, and zero grant files or running adapters were found.

Seven focused tests passed on Node 26.13.1 and embedded Node 24.22.3. The branch-denial diagnostic is intentional. All 18 first-party files matched the staged package. The approved executable, native assets and notices passed verification. No IDE rebuild, provider change, extension patch outside Crystal Foundation or M2 benchmark run. No token, cost or performance benefit is asserted.

## Original M3 investigation

The following baseline uses the [earlier receipts](evidence/m3/live.json) and its own exhausted quota. Its prompts and grant combinations differed from the closure run.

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


## Original packaged result

All 5 authorized Claude sends and 6 Antigravity sends were used, including the separately approved additional checks. The [first-declaration receipts](evidence/m3/live.json) are intentionally conservative. [Read-only Windows accessibility observations](evidence/m3/accessible.json) confirmed the Claude stale answer started with a string containing null and ended with actual null. The stale label was absent. This fails the requested single-declaration format. The other rechecked Claude tabs each had one declaration. Both clients excluded the stale decision after one changed source was parsed and one record invalidated.

The native Inspector showed both client sections, proposals, retrieval sizes of 359 bytes for the AGY positive and 726 bytes for Claude, and the updated label in the Claude tree. No live agent proposal was solicited. Proposal behavior was tested over real local stdio. Branch switches and unauthorized workspace denial were tested locally rather than disclosing the record to another model.

The four M3 checks also passed under Crystal's embedded Node. After cleanup there were zero integration descriptors or live adapter processes, both original M1 MCP entries remained, and the packaged panel observed file creation, search and deletion. Test conversation history stays in the isolated vendor profile. Only the first-party extension changed. There is no new installer.

The original run established one exact Claude result and two exact Antigravity results. The paired follow-up above supersedes the earlier recommendation to rerun the same investigation. T05 with both agents using Crystal Brain over MCP and T15 live approval and rejection remain open.
