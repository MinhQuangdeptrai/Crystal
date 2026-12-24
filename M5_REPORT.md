# Crystal 0.1 Alpha · M5 integration and reliability audit

**M5 PARTIAL · release on hold.** T05 and T15 passed. T16 passed on repetition after an initial timeout. The feature freeze continues. This audit covers the existing unpacked Windows application. No IDE rebuild, production changes, hook trials, vendor patches or installer operations. [Frozen inputs](evidence/m5/freeze.json) identify Windows build 26200, Node 26.13.1 for local tests, parent b87936e, pinned Code - OSS 1.151.1 and the two binaries. All 20 Crystal Foundation files in the package matched source. [Reproduction](evidence/m5/README.md) · [Incomplete attempts](evidence/m5/exceptions.md).

## Whole-product workflow

The representative project was the complete 20-file Crystal Foundation tree copied from the frozen commit into a dedicated subfolder of the isolated fixture. This exercised real product source and preserved the original Git tree. It was a small extension project inside an existing workspace. Under was untouched.

A fixture operator script created a synthetic proposal through the packaged Brain API, checked its human origin and source fingerprint, then verified it. The reference was a random 80-bit value in the scoped SQLite store. Neither the prompts nor the source contained that value. The audit used fresh sessions in the official Claude Code 2.1.358 and Antigravity 1.14.0 views. The second pair received an additional edit instruction. Official activation records and individual time-correlated receipts are in [activation](evidence/m5/activation.json) and [live results](evidence/m5/live.json). Recovery from a stale Claude composer used the public Open in New Tab command before any submission. No uncertain sends were repeated.

| T05 · PASS | Desktop / extension host | MCP retrieval | Exact value and foundation/README.md |
| --- | --- | --- | --- |
| Claude Code before restart | 32676 / 18888 | 1 reviewed item, 373 bytes, 10.04 ms | PASS |
| Antigravity before restart | 32676 / 18888 | 1 reviewed item, 373 bytes, 2.73 ms | PASS |
| Claude Code after restart | 21080 / 34828 | 1 reviewed item, 373 bytes, 6.01 ms | PASS |
| Antigravity after restart | 21080 / 34828 | 1 reviewed item, 373 bytes, 3.50 ms | PASS |

Each reply was checked after its own prompt against the record re-read from disk. All four matched one scope, ID digest, decision body digest and evidence path. Times measure local delivery inside the adapter. They exclude the model, UI and permission wait. This demonstrates explicit retrieval in these sessions only. [M3](M3_REPORT.md) stays PARTIAL. The supported alternatives are agent-driven MCP and a user-reviewed manual attachment. Automatic hooks remain experimental. No token savings or guaranteed model behavior is inferred.

## T15 · PASS with user-attested Claude acceptance

The user authorized four paid turns, then one additional Antigravity-only edit proposal after accepting both initial changes. All five slots were spent exactly once, two Claude and three Antigravity. No further paid work is authorized. A Claude MCP "Yes" counted only as a tool permission. The user separately confirmed accepting the source diff in Claude. The sampler missed that specific click. This part of the evidence combines user attestation with the visible response, exact source delta and native comparison. No automated approval or assertion about Claude's permission mode is implied.

| Separate native task | User decision | File result |
| --- | --- | --- |
| Claude Code, extension.cjs | Accepted | Only the diagnostics label changed from Crystal Diagnostics to Crystal Workspace Diagnostics. |
| Antigravity, panel.cjs | Accepted | Only the task topic placeholder changed from Short task topic without secrets to Describe the task without secrets. Native Reject all and Accept all disappeared after review. |
| Fresh Antigravity review, workspace.cjs | Rejected | Proposed Markdown or website replaced Markdown or web on disk. The user clicked Reject all. Both decision controls disappeared and the file reverted to its original SHA-256. |

[Receipts and hashes](evidence/m5/live.json) show the rejection transition from original to proposed to original. Only the two explicitly accepted changes survived. Both matched exact byte substitutions and passed Node syntax checks. The vendor temporarily wrote the rejected change before review. Do not run unreviewed edits on the assumption they remain in memory. [Crystal review](evidence/m5/review.json) opened Source Control, compared the accepted file to the frozen version and showed both grants as explicit, hooks off, and model use unverified. This separate comparison covered the untracked project copy. The Inspector describes local capabilities. It does not audit vendor decisions. A second synthetic decision citing the accepted diagnostics change was saved through the packaged store after review and checked after reopening. No generated claim was automatically promoted. Temporary context grants were revoked and all pre-existing fixture files outside Git metadata matched their initial bytes.

## Performance · T14 PARTIAL

[Six desktop launches](evidence/m5/desktop.json) used the same machine and Playwright, independent fresh user and empty extension directories, no workspace, and time to visible workbench from launch. Peak is sampled once per second through the first 12 seconds after readiness. Idle columns use the last three samples per run. Working sets sum the processes reported by Electron and can double-count shared pages. They exclude external descendants. These were fresh profiles with OS caches uncontrolled. The upstream development build and packaged Crystal differ in packaging and built-ins. The difference cannot be attributed solely to Crystal.

| Target | Startup ms, three runs | Median ms | Sampled peak MiB | Last three working sets per run, MiB range | Summed Electron CPU % range in last three samples |
| --- | --- | ---: | --- | --- | --- |
| Pinned Code - OSS dev | 13833, 4836, 4825 | 4836 | 2537, 2754, 2677 | 2471–2753 | 0.010–7.881 |
| Crystal | 2955, 2390, 2462 | 2462 | 1931, 1924, 1937 | 1907–1920 | 0.011–0.020 |

The first upstream launch still showed activity at the end of sampling. This short post-start observation cannot establish long-term idle behavior.

[Packaged worker benchmark](evidence/m5/index.json) used 6,000 generated TypeScript files, initially 5,031,780 bytes, with a short comment appended on each update. Three fresh databases ran sequentially in one Node process. Each latency distribution excludes a warmup and includes 30 verified lookups through the worker. The single-file update parsed exactly one file each time. The earlier setup without an independent repository inherited the parent ignore rule and indexed zero. Those invalid data were discarded and the fixture given its own Git root.

| Run | Index ms | Process CPU ms | RSS start → sampled peak MiB | Retrieval median / p95 ms | One-file scan ms |
| --- | ---: | ---: | --- | --- | ---: |
| 1 | 5288.5 | 3562 | 139 → 184 | 19.16 / 20.19 | 377.2 |
| 2 | 5140.3 | 3391 | 172 → 202 | 20.73 / 23.57 | 406.6 |
| 3 | 6322.3 | 4125 | 173 → 199 | 26.39 / 29.98 | 473.2 |

No agreed candidate budgets were found. Release thresholds remain open. Upstream has no equivalent Crystal Brain workload.

## Security and distribution

[Seven packaged transport checks](evidence/m5/pipes.json) passed. Two concurrently active repositories shared a storage directory and identical relative file names. Each live named pipe returned only its own decision. A pending scan, inactive workspace, branch change and revocation each denied retrieval. Closing the bridge dropped the open socket and invalidated the old capability. A new connection recovered with a rotated capability. Revoking one grant left the other working. The old note was withheld before watcher reconciliation, and marked stale after it. Synthetic sensitive values were absent from wire results, database files and event logs. This tests the scoped transport and worker. Automatic reconnect by vendor software and resistance to malicious code with the same OS account are outside this evidence.

[Signature matrix](evidence/m5/signature.json) · PASS for the eight adapter cases. Live Open VSX metadata for EditorConfig 0.18.2 led to a same-origin Ed25519 public key. The recorded SPKI SHA-256 is a measurement. The adapter trusts HTTPS and the registry's current key selection. It does not independently pin the key or authenticate a publisher. The packaged adapter matched [source](registry/open-vsx-sign/verify.mjs) byte for byte. The original succeeded. A valid ZIP with a changed comment and a wrong signature failed. Missing or malformed signatures, simulated metadata/key outages and a foreign key origin all returned non-success. Failure to execute is distinct from a negative cryptographic result.

[Built Windows gallery path](upstream/code-oss/src/vs/platform/extensionManagement/node/extensionManagementService.ts#L340) rejects non-success when verification is enabled, subject to the unsigned exception for items not requiring repository signatures. The [default manifest](upstream/code-oss/src/vs/platform/extensionManagement/common/extensionGalleryManifestService.ts#L225) requires signed public items. The [policy](upstream/code-oss/src/vs/platform/extensionManagement/common/extensionManagement.ts#L836) depends on item and manifest. Local VSIX installation and override paths need separate controls. The adapter verifies whole archive bytes. Review the [Open VSX CLI verification workflow](https://github.com/eclipse-openvsx/openvsx/blob/main/cli/README.md) for manifest checks and key handling. No claim of universal fail-closed installation follows from adapter results. Validate actual rejected installation, expected item binding and key lifecycle in M6.

**Distribution remains blocked pending review.** The [Claude Code terms guidance](https://code.claude.com/docs/en/legal-and-compliance) sets conditions on product distribution, authentication, billing and presentation. [Google Antigravity terms](https://antigravity.google/terms/) describe supported integration boundaries. Neither registry availability nor compatibility proves the right to redistribute either exact package and its dependencies. Retain separate installation and vendor-owned sign-in. Resolve scope of the Google archive's included license and applicable service terms. EditorConfig 0.18.2 includes an MIT grant in extension/LICENSE.md with notice obligations. Review transitive components independently. See [prior acquisition review](evidence/M0.md).

## Sustained load

The [worker stress run](evidence/m5/soak.json) completed eight forced full scans of 12,000 TypeScript files (10,069,780 bytes) in 94.928 s. Peak sampled process RSS was 229 MiB, with a maximum 12 ms delay beyond the 100 ms timer interval on the caller. A verified result queued behind each scan took **10.53–13.77 s**. Each scan used 6.78–9.52 process CPU seconds. The worker serialized these calls. A live MCP connection checks scan readiness and may report unavailable instead. These observations do not establish long-term leak freedom or measure model latency. This run overlapped some desktop work. Treat resource comparisons as indicative.

## Desktop reliability

- **Restricted profile · PASS for withholding access.** A clean profile continued reporting restricted status after a trust confirmation in chat. No index appeared. The waiters for two closed windows timed out. No trust setting was edited. For fault injection a new independent repository was created inside the already trusted disposable M1 fixture after vendor grants were removed. The application used the isolated audit user data, an empty extensions directory and a distinct SQLite file. [Initial 13-file load](evidence/m5/recovery-trust.json).
- **Index interruption · PASS for atomicity, PARTIAL for recovery on first relaunch.** The harness checked the package path, profile, extension-host PID, parentage and an active SQLite writer before stopping both processes. [First stop](evidence/m5/recovery-index.json) retained the 13 committed files and verified decision. PID 7212 / host 39380 did not reconcile 12,000 new files within the first observation window of about 70 seconds. The harness closed normally with the original 13 rows intact. The next launch [reconciled every hash](evidence/m5/recovery-write.json) without repair. Cause unconfirmed.
- **Independent recovery repeat · PASS.** A [new interruption](evidence/m5/repeat-recovery-index.json) and [first restart](evidence/m5/repeat-recovery-reconcile.json) in another disposable Git scope reconciled 12,013/12,013 source hashes, preserved the decision and passed integrity checks after **72.095 s** of observation following startup. The previous 13-row snapshot was still visible at 63.596 s. [Extension-host counters](evidence/m5/repeat-progress.json) show reads continuing during the wait. The 272 app samples peaked at 1,812 MiB with mean summed Electron CPU of 0.90%. This verifies eventual recovery on that first restart. The initial timeout and latency remain open.
- **Proposal interruption · PASS.** After full reconciliation, the native project memory command submitted a synthetic proposal with 12 supporting files. The harness observed a busy writer at submission, killed the isolated host and desktop, and reopened SQLite. No proposal, orphan evidence or lost prior decision was detected. The [next process](evidence/m5/recovery-mode.json) verified all 12,013 hashes. Writer detection is a lock observation correlated with the operation, without transaction tracing.
- **Interrupted mode switch · PASS.** The Vibe navigation tree appeared while the mode status had not yet updated, about 51 ms from dispatch. After termination [the new process](evidence/m5/recovery-verify.json) restored Developer Mode, completed a Vibe/Developer round trip, reported both missing vendors unavailable and opened the manual lookup prompt. SQLite integrity was OK. The earlier disabled-vendor run also showed two unavailable rows.
- **Responsiveness · PASS for a measured command, PARTIAL for generality.** The first Diagnostics label selector did not find a visible match in eight seconds. Those waits are inconclusive. An independent timed command measured palette invocation through the visible Create proposal picker at 110 ms before rebuild and 71 ms with the writer busy both before and after the request. One sample each includes UI overhead. The packaged workbench rebuilt 12,013 files in 5,288.6 ms internally (5,561 ms observed). Ten rebuild samples ranged from 1,682 to 1,785 MiB summed working set and 3.24–4.40% Electron CPU. The single pre-rebuild sample was 1,811 MiB and 2.50%. The sample boundary and caching preclude a precise incremental memory estimate.

## Regression matrix

Results describe the tested unpacked target or the named prior scope. They do not certify an installed candidate. [Local suite](evidence/m5/regression.txt) passed 12 M2/M4 and five selected M3 cases. No live hook tests ran.

| Test | Status | Evidence and boundary |
| --- | --- | --- |
| T01 | PASS | [M1 packaged smoke](M1_REPORT.md), current repeated startup and restart. |
| T02 | PASS | Prior official installs and EditorConfig control in M1, both official extensions active in current hosts. |
| T03 | PARTIAL | Real Claude edit and acceptance here, gateway in M1. Local syntax check was operator-run. No fresh agent-run fixture assertion. |
| T04 | PARTIAL | Real Antigravity edits and decisions. No fresh agent-run fixture assertion. |
| T05 | PASS | Four exact explicit Brain MCP results over two desktops. |
| T06 | PASS | [M4](M4_REPORT.md) native layout checks plus current interruption and round trip. |
| T07 | PASS | [M0 command inventory](evidence/M0_FINAL.md) and M1 gateway route, unchanged boundaries. No new network attribution. |
| T08 | PASS | Incremental suite and three bounded single-file edits. |
| T09 | PARTIAL | Decisions restored in fresh sessions. [M2](M2_REPORT.md) covers local record types. No new combined architecture-summary and session-metadata test. |
| T10 | PASS | Prior M2 fixed matrix 19/20 top five. Current reviewed lookup and provenance checks. |
| T11 | PASS | Current stale withholding, deletion and review regression. |
| T12 | PASS | Independent roots, branch, detached HEAD, worktree, escape and concurrent pipe checks. |
| T13 | PASS | Synthetic exclusions, index replacement, reviewed data, MCP, storage and event checks in tested cases. |
| T14 | PARTIAL | Repeated measurements above. Candidate budgets and sustained installed-target comparison outstanding. |
| T15 | PASS | Explicit user acceptance and native rejection, exact final bytes, scoped permissions and review. Claude click user-attested. |
| T16 | PASS | Both interrupted writes rolled back. Independent first-restart reconciliation passed in 72.095 s. Initial timeout retained under T14. |
| T17 | NOT VERIFIED | Installer payload, installation, uninstall and installed smoke remain M6 gates. |

## Known issues and engineering verdict

| Severity | Issue | Required disposition |
| --- | --- | --- |
| P0 release blocker | Installer predates the overlay. Distribution basis and installed verification policy unresolved. | Follow [M6 plan](M6_PLAN.md). Keep vendor redistribution out of the payload absent clearance. |
| P1 reliability | First post-crash launch exceeded observation window. Worker reads can queue for a full scan. | Repeat cold interruption with progress and resource traces, set a recovery deadline and verify it across representative cold launches. Establish responsiveness budgets before acceptance. |
| P1 verification | Strict T03/T04 command evidence and complete T09 scenario are incomplete for this target. | Check prior records for exact test output. Close gaps on the candidate under separate authorization for any live calls. |
| P1 integration limitation | M3 automatic delivery remains experimental. | Keep explicit MCP and reviewed manual sharing visible. No automatic delivery promises. |
| P2 audit coverage | Claude edit click user-attested. Diagnostics label timing inconclusive. Startup uses a dev baseline. | Retain the limitations and improve command timing and review capture on the candidate. |

**M5 PARTIAL · no release authorization.** T05 and T15 passed for explicit integration and native review in this isolated package. Source integrity, later recovery and scope checks passed. The first recovery delay and remaining acceptance gaps prevent release clearance. Continue the freeze. [M6](M6_PLAN.md) is a plan only.
