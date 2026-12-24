# Crystal task board

## M10 · c-17 · PARTIAL

- [x] Centered chat, compact project navigation, mode switching and snapshot actions. [Desktop captures and tests](M10_REPORT.md).
- [x] Verify 50 automated checks, both official view titles and the portable payload.
- [ ] Confirm visual acceptance, authenticated resume across restart, vendor command availability and trusted desktop snapshot rollback. Keep M3, device, signing and redistribution limits in force.

## c-13 stabilization

The [acceptance ledger](C13_REPORT.md) supersedes older unverified M8 and M9 desktop entries only for the specific cases exercised. Keep hardware, signing and distribution gates open. Use [current-candidate.json](release/current-candidate.json) for the private portable package.

## M9 · c-12 · PARTIAL

- [x] Local snapshots, handoff scans, historical diff, individual and group restore, inverse entries and automated checks.
- [ ] Desktop watcher and native controls with authorized real agent edits. [Evidence](M9_REPORT.md)

## M8 · c-10 · PARTIAL

- [x] Managed Arduino CLI, package and library operations, Uno and ESP32 builds and compiler errors. [Evidence](M8_REPORT.md)
- [x] Embedded view, bounded serial components, Brain indexing, opt-in MCP tools and automated regression suite.
- [ ] Verify native mode transitions, desktop persistence and real agent calls.
- [ ] Validate physical upload, USB, monitor, contention and plotting with authorized test hardware. See [handoff](HANDOFF.md).

M7 closed for private scope by user approval of c-9. Earlier pending visual approval entries are superseded. Browser agent execution, provider metrics and full layout coverage remain PARTIAL.

**c-9 · PARTIAL** Vibe workspace components verified headlessly. Native desktop review and M7-A user sign-off remain open.

**c-7 · PARTIAL** Auto Edits for CLI launches. Desktop and live model tests pending. No universal approval switch for the two official extension chats.

**Browser Agents · PARTIAL** [Verify the desktop bridge and official MCP clients](BROWSER_AGENTS.md). Keep vendor approval policies unchanged.

**M7-A · PARTIAL** [Conversation sidebar](M7A_REPORT.md). Desktop verification, Antigravity project association checks and explicit user visual approval remain open.

The final T01–T07 baseline results are in [Final M0 evidence](evidence/M0_FINAL.md). The packaged M1 results and completed live-agent gates are in [M1 report](M1_REPORT.md).

| ID | Priority | Depends on | Status | Acceptance criteria | Required evidence |
| --- | --- | --- | --- | --- | --- |
| M0-01 | P0 | — | PASS | Initialize `D:\Crystal` and pin stable Code - OSS in an isolated checkout. | Git submodule SHA and tag, workspace path, clean upstream tree. |
| M0-02 | P0 | M0-01 | PASS | Verify the exact Node and pnpm pins, Python for node-gyp, supported Windows C++ Build Tools and SDK, and adequate build resources. | Verified versions, compiler and SDK discovery, and environment record in `.crystal-local/baseline-20261224-150732`. |
| M0-03 | P0 | M0-02 | PASS | Build the unchanged source and complete the Windows startup smoke. | Frozen install, compilation, editor save and restart, integrated terminal, and Source Control with the launch environment fix passed. |
| M0-04 | P0 | M0-01 | PASS | Identify authorized official extension packages, record licensing boundaries, and acquire both packages with publisher metadata and matching registry hashes. | Open VSX URLs, versioned manifests, SHA-256, and distribution findings. |
| M0-05 | P0 | M0-03, M0-04 | PASS | Install and activate both official extensions and run a real task in each. Verify an authorized third-party extension. | Activation, both real edits, both original conversation markers after restart, and EditorConfig three-space behavior passed. |
| M0-06 | P0 | M0-05 | PASS | Verify both extensions read one local MCP probe and test the documented Claude gateway path with the existing settings and credential mechanism. | Verified the existing gateway and recorded exact tool results from both actual clients against the same persistent record. |
| M0-07 | P0 | M0-05 | PASS | Verify supported view placement, scope of session and context actions, permission visibility, and orchestration limits. | T06 and T07 verified native view placement and restoration, session controls, and visible vendor permissions within the M0 scope. |
| M0-08 | P0 | M0-01, M0-04 | PASS | Complete all requested documentation and create the bootstrap/audit checkpoint. | Documentation, M0 verdict, task board, reproducible evidence, and Git checkpoint. |
| M1-01 | P0 | Cleared M0 | PASS | Verify the packaged Windows x64 foundation. | Editor, isolation, diagnostics, Open VSX lifecycle, layout and native assets verified. Workspace Trust, integrated terminal, Git/Source Control and debugger passed. Both official agents edited files and recalled separate markers after restart. Verified existing Claude gateway peer and both MCP calls. Checkpoint `m1-final`. [M1 report](M1_REPORT.md) |
| M2-01 | P0 | M1-01 | PASS | Implement Crystal Brain's local store, incremental index, retrieval, provenance, staleness and recovery. | T08–T14 and T16 verified in M2 scope. Two stdio clients, native panel and six benchmark runs. [M2 results](M2_REPORT.md) · `m2-final` |
| M3-01 | P0 | M2-01, M0-06, M0-07 | PARTIAL | Verify ordinary coding tasks with reviewed context, proposals and native Inspector. | [Blinded run](evidence/m3/reliability.json). Claude hook output PASS, exact use FAIL (0/2). Antigravity MCP PASS (2/2), existing GEMINI.md preserved. Automatic Antigravity hook NOT VERIFIED. See M5 for subsequent T05 and T15 results. |
| M3-02 | P0 | M2-01 | PASS | Distinguish local preparation, executed lookups and experimental results. Provide a grant-free manual preview. | [Packaged checks](M3_REPORT.md) and [focused tests](evidence/m3/reliability-tests.txt). |
| M3-03 | P0 | M3-02 | PASS | Claude retrieves reviewed knowledge through explicit MCP and separately uses a user-approved manual attachment. | [Two fresh sessions](evidence/m3/explicit.json), two exact answers with provenance. Existing settings and instructions restored. Automatic hooks remain experimental. |
| M4-01 | P1 | M1-01, M3-03, explicit M3 limitations accepted | PASS | Deliver Vibe Workspace, Developer Workspace, and a working layout switch. | [Scoped T06 results](M4_REPORT.md). Native views, navigation, Inspector, review, preview, terminal, mode persistence and disabled-vendor behavior passed. Native edit decisions verified separately in M5. |
| M5-01 | P0 | M2-01, M3 limitations accepted, M4-01 | PARTIAL | Freeze features and verify the complete package. | [M5 audit](M5_REPORT.md) T05 and T15 PASS. Historical runtime gaps closed under M6. Policy and distribution remain open. Keep the feature freeze. |
| M6-01 | P0 | M5-01 | PASS | Verify unsigned Windows x64 RC1 for controlled evaluation. | [Final report](FINAL_REPORT.md). T03, T04, T09, T14, T16 and T17 closed in scope. First uninstall failed, state restored and revised setup passed both removals. |
| M6-02 | P0 | M6-01 | PARTIAL | Authorize broader distribution. | [Open release gates](KNOWN_ISSUES.md). Signing, distribution rights, key policy and optional integrations remain unresolved. No external release. |
| M7-A | P0 | M6-01 | PARTIAL | Vibe-first experience, onboarding and native agent workspace. | [Workspace evidence](evidence/m7/A.md). Fresh profile, native conversations, review and restarts passed. Full three-size vendor layout coverage remains open. |
| M7-B | P1 | M7-A | PARTIAL | Truthful Usage Center with local activity. | [Usage evidence](evidence/m7/B.md). Local history, filters and refresh passed. Vendor figures require separately authorized supported sources. |
| M7-C | P0 | M7-B | PARTIAL | Integrated Browser and verified private development candidate. | [M7 report](M7_REPORT.md). Native browser and installer checks passed within scope. Cross-vendor browser MCP and public release remain open. |
