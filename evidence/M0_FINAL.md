# Crystal M0 final verification

This verification reused the Code - OSS 1.151.1 build at `5333c1dd678257d8b3d71cbd683e0923ad2d3d0d` and existing extension versions. The source tree and the two agent-authored fixture edits were preserved. [Build and initial live evidence](M0_REMEDIATION.md)

| Test | Result | Evidence |
| --- | --- | --- |
| T01 Windows startup | PASS | Existing build launched in a new process. Editor save, restored fixture, terminal, and working Source Control verified. |
| T02 Extension compatibility | PASS | Both official extensions installed and activated. The EditorConfig control applied the fixture rule. |
| T03 Claude Code | PASS | Real edit and exact unprompted `LANTERN-5042` reply after restart in the original conversation. |
| T04 Antigravity | PASS | Real edit and exact unprompted `PRISM-8061` reply after restart in the original conversation. |
| T05 Shared MCP | PASS | Both agents called the same read-only stdio probe backed by one persistent record and returned matching results. |
| T06 Workbench layout | PASS | Customized panels and both original conversations restored after the old desktop process exited. |
| T07 Public integration and existing gateway | PASS | Real Claude request through the configured gateway, supported vendor session and MCP controls, editor and Git review, and workbench layout operations verified. The current Auto mode classifier notice and unverified Manual mode are recorded below. |

## Outstanding checks

| Check | Result | Sanitized evidence |
| --- | --- | --- |
| Claude classifier notice | PASS | The earlier turn had stopped by the time the original conversation was reopened. Closing and fully reopening the isolated desktop restored the conversation through the supported UI. The pending tool call proceeded after the restart. The audit operator accepted no billing prompt or change to permissions. The restored session displayed Auto, so this run does not verify Manual approval behavior. |
| Claude MCP invocation | PASS | The probe's `claude.jsonl` records one successful `tools/call` of `read_crystal_fixture`. The Claude UI returned the expected verification value, decision ID, and summary. |
| Shared persistent knowledge | PASS | Antigravity and Claude separately called the same local probe using the same persisted state file. The recorded invocations and both rendered model responses matched the complete fixture record. See the comparison below. |
| Full isolated restart | PASS | Old desktop PID `52948` exited. The new application process, PID `37712`, presented its first window after 4.38 seconds. Startup observer time was 08:33:36.8839218 UTC on 2026-12-24. |
| Antigravity conversation continuity | PASS | Original conversation `2b225939…` reappeared in the secondary sidebar after restart. A new prompt asked for the earlier marker without providing it, and the model replied exactly `PRISM-8061`. |
| Claude conversation continuity | PASS | Original conversation `308d5249…` reopened after restart with previous events. A new text-only request asked for the earlier marker without including it, and Claude replied exactly `LANTERN-5042`. |
| Workbench restoration | PASS | After the full restart, Claude Sessions appeared in the primary sidebar and the original Claude chat stayed in the editor. Antigravity reopened in the secondary sidebar with its original conversation, and the integrated PowerShell terminal showed the fixture directory. A read-only query of the saved profile recorded the Antigravity container at secondary-sidebar location `2`. |
| Source Control | PASS | The restarted extension host opened the disposable Git repository and detected branch `main` and both agent edits. Opening `antigravity.mjs` from Changes displayed its original and working-tree diff. This verifies the isolated launcher's Git environment fix. |
| EditorConfig | PASS | Opening `antigravity.mjs` as a normal editor displayed `Spaces: 3`. The EditorConfig output separately recorded `tabSize: 3`, `indentSize: 3`, and `insertSpaces: true`, matching `.editorconfig`. |

## Shared MCP evidence

| Client | Server event | Verified value and record |
| --- | --- | --- |
| Antigravity | Local probe logged a call at approximately 08:26:25 UTC | `f4d1176517f8b778002734a25d5bc9d6` · `M0-FIXTURE-001` · “Validate the upstream desktop and official agent clients before product work.” |
| Claude | Local probe logged a call at approximately 08:34:04 UTC | Exact match for the same verification value, decision ID and summary. |

Each official client launched the same read-only MCP implementation over stdio. The processes shared a persistent record. The Claude observation followed a complete desktop restart. No credentials, account identifiers, gateway address, or unrelated session content are included in this evidence.

## Reproducibility

- `.crystal-local/desktop-evidence/startup.jsonl` contains the desktop PID and timing records. The existing `claude-gateway-peer-check.json` records the configured-gateway match counts from M0.
- `.crystal-local/mcp-probe/live-logs` contains separate Claude and Antigravity invocation records. `live-state.json` is the source for the comparison.
- `.crystal-local/user-data/logs/20261224T153336` contains the Git extension's repository-open event and EditorConfig output after the restart.
