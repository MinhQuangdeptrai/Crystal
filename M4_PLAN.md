# Crystal M4 · Workspace layout review

**Authorized and implemented.** The user accepted M3's PARTIAL status for layout work after the [explicit gate](evidence/m3/explicit.json). [M4 results](M4_REPORT.md) describe the actual packaged placements, tests and limitations. This plan preserves the original acceptance criteria.

## Entry decision

The [M3 results](M3_REPORT.md) and [task board](TASKS.md) retain the vendor limitations. Keep candidate T05 and T15 open until tested. Layout viability must not depend on automatic hook delivery.

## Proposed work

1. **Baseline and rollback.** Use a disposable profile and the approved Windows package. Inventory supported workbench commands and contributed views. Record the original editor groups, visible views, sidebar placement and panel state. Preserve user changes and provide a reversible route to Developer Workspace.
2. **Vibe Workspace.** Use native view placement. Start with Claude Sessions in the primary sidebar, Claude conversation in an editor group, and Antigravity in the secondary sidebar as observed in M0. Keep code, diffs, Git, terminal, the Brain Inspector and manual preview reachable. Keep session controls and approvals in vendor UI.
3. **Switching.** Prefer documented commands for a user-triggered switch. Test idempotence, missing extensions, narrow windows and interrupted switches. If exact restoration needs manual placement, document the steps and leave automated switching PARTIAL. Avoid private storage edits and proprietary UI modifications.
4. **Verification.** Run deterministic checks, then scoped Playwright Electron or Windows accessibility assertions on the packaged target. Record process identity before and after restart, supported view locations, recovery steps and remaining manual interactions.

## Acceptance

| Gate | Required evidence |
| --- | --- |
| T06 | Developer → Vibe → Developer and restart from each layout. Editors, diff review, Git, terminal and both native agent surfaces remain usable. Returning preserves the user's baseline. |
| Context boundary | The Inspector and manual preview remain accessible with grants off. Switching layouts never enables a grant, submits a prompt or changes permissions. Experimental results remain distinct from session status. |
| T05 follow-up | Separately authorized official-client MCP calls before and after restart, exact shared decision and source attribution. Keep hook evidence separate. |
| T15 | Separately authorized edit tasks. The user rejects one and approves the other in native vendor UI. Only the accepted diff reaches disk. |

Record PASS, PARTIAL, FAIL or NOT VERIFIED with sanitized receipts. Update the task board and handoff and create a Git checkpoint. Review remaining blockers before M5. No Swarm, background conversation collection, custom approval flow or model routing.
