# Crystal M4 · Vibe Coding Workspace

**Workspace implementation and scoped T06 — PASS. Release readiness — PARTIAL.** The [explicit integration gate](evidence/m3/explicit.json) passed before M4. M3 remains PARTIAL and automatic hook delivery remains experimental. No paid model request was made during M4. T05 and T15 remain open on the candidate.

## Using the staged package

Open the existing Crystal.exe in a workspace. Reload a window that was already open when the extension changed. Click **Developer Mode** in the status bar or run **Crystal: Vibe Mode**. The Crystal activity bar icon returns to navigation after opening another view. **Crystal: Developer Mode** returns to Explorer and hides the secondary sidebar. [Workspace guide](extensions/crystal-foundation/README.md) · [Context controls](extensions/crystal-foundation/BRAIN.md)

The approved executable is unchanged. The local package includes Crystal Foundation 0.4.0. The existing setup executable still contains the earlier foundation. No new installer, new provider or custom chat surface was created.

## Results on Windows x64

| Check | Result | Observation |
| --- | --- | --- |
| Workspace switching | PASS | Command Palette, status bar and repeated Vibe selection. Both modes survived full process restarts. |
| Official views | PASS | The Antigravity composer was inside the primary sidebar while Claude's composer was inside the secondary sidebar. Bounds and native view titles were checked together. |
| Sessions | PASS | Claude's Sessions view opened. Antigravity's conversation search field appeared. No transcript or account inspection. |
| Project navigation | PASS | Opened the file and recent-workspace pickers and cancelled without changing projects. Project Brain and the shared Context Inspector appeared. |
| Manual context | PASS | Context Inspector showed grants off. Manual preview input opened with both agents disabled. Actual copy, paste and response were verified in the preceding Claude gate. |
| Change review | PASS | Opened the native Git diff for an existing fixture change and the Source Control Changes tree. No staging, approval or source edit. |
| Preview and terminal | PASS | Markdown opened beside the editor. A separate browser run requested a unique loopback route and displayed the expected page title. Integrated terminal visible. |
| Layout safety | PASS | Switched between two columns and two rows and restored both. Kept a third group when a saved layout had only two. Removed only the temporary empty group during fixture cleanup. |
| Reduced width and missing vendors | PASS | At 1101 × 781 the navigation tree and Claude composer were accessible. Both disabled extensions showed Unavailable in a separate launch. |
| Interrupted switch | NOT VERIFIED | A guard serializes switches and attempts rollback on exceptions. No process was killed mid-switch. |
| Candidate T05 and T15 | NOT VERIFIED | No paired cross-vendor MCP restart trial or opposed live edit approvals in M4. |

[Four-process workspace receipts](evidence/m4/workbench.json) · [Compact window](evidence/m4/compact.json) · [Web preview](evidence/m4/web.json) · [Six focused checks](evidence/m4/local.txt) · [Package and cleanup](evidence/m4/package.json)

The harness resolved Playwright launcher PIDs to separate Windows workbench processes and verified their executable and isolated profile. The full run began in a previously selected Vibe workspace and explicitly selected Developer before testing transitions. The final fixture closed in Developer Mode. All 20 first-party files matched the staged package. Four native dependencies, two notices and the original executable passed verification. Workspace configuration and instruction fingerprints matched the pre-gate snapshot. No temporary grants or isolated processes remained.

## Findings and scope

- A persisted mode alone left the wrong sidebar visible on startup. The extension now remembers whether Vibe navigation was visible and restores it after setting the view context.
- A mounted Antigravity composer could sit outside the viewport after Crystal reclaimed the same sidebar. The test now requires each composer's center inside the appropriate visible sidebar. In this profile Claude provides the secondary view. Antigravity and Crystal share the primary sidebar. This preserves vendor view ownership.
- An early combined check did not find the diff immediately after cancelling the URL prompt. The passing run explicitly selects the changed file for review and tests preview separately. Review applies to the active changed file. Use Source Control to select changes when browser focus or a clean editor gives no diff.
- The mode snapshot covers editor geometry with equal group counts. It does not restore every manually pinned view, sidebar width or tab. Those remain under native workbench control. No vendor interface is recreated. The Inspector's historical experiment counts do not establish use in the current conversation.

**Next review.** Keep the release gate closed pending the remaining [candidate tests](TEST_PLAN.md). Explicit read-only MCP and reviewed manual attachment are the supported paths. Further Claude hook experiments are closed. No automatic delivery, model compliance or token savings are promised.
