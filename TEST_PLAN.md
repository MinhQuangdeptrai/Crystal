# Crystal test plan

## c-13 acceptance

Follow [c-13 verification](C13_REPORT.md). Require both pinned runtime pairs, all 45 existing tests plus first-run regressions, real desktop evidence and independent live vendor results. Keep Browser MCP distinct from manual browser navigation. Do not substitute Bluetooth for a physical board.

## M9 snapshots

Run [M9 regression](M9_REPORT.md) and use the desktop sequence in [handoff](HANDOFF.md) when permitted. Include an uncommitted baseline, a deletion, a new file and a conflicting later edit. Compare restored bytes and Git index. Confirm dirty buffers block rollback and undo restores the prior change.

## Embedded gates

Run the [M8 reproduction commands](M8_REPORT.md) against a verified private stage. Record CLI, cores, library versions, build artifacts and intentional error locations. Keep simulated serial results separate from hardware evidence. Scripted host state reload and MCP adapters cover integration logic only.

Desktop acceptance requires actual layout transitions and restart persistence. Hardware acceptance requires an identified board, driver and matching port, canceled and approved upload paths, disconnect and contention handling, known serial output, confirmed safe input and exported log and plot comparison. Never flash without approval. Vendor acceptance requires authorized real sessions with correlated requests and results per agent. Check denial and revocation separately.

## Test setup and evidence

Start from the pinned Code - OSS submodule and record the Git commit, Windows build, tool versions, package identities and checksums, agent extension versions, and configuration mode. Use separate audit user-data and extension directories under `.crystal-local`, with disposable fixture repositories. Use synthetic markers for indexing and secret tests. Keep real-agent transcripts local and emit only sanitized evidence.

For M0, use the upstream runner with explicit isolation flags. In the candidate release, repeat applicable rows with the packaged `Crystal.exe`. Start the resource-intensive build or test run after the previous one completes. For test statuses use **PASS**, **PARTIAL**, **FAIL**, or **NOT VERIFIED**. Save the command, timestamps, exit code, and sanitized output for each run.

## Test selection from M1 onward

Use CLI and deterministic checks first, then documented application and extension APIs, then automated integration tests. Reuse the pinned [upstream test suites](upstream/code-oss/test/README.md). When UI behavior matters, use Playwright Electron or Windows UI Automation with scoped assertions. Avoid screenshots, menu exploration, repeated discovery and dumping UI text. Ask for the smallest necessary manual action, including sign-in and permissions. Use Computer Use only as a last resort with an explicit justification.

For official agent tests, use only the vendor's supported interface. Do not reverse-engineer private APIs, automate credential entry or permission grants, or replace an extension with its CLI. If automation cannot reliably submit to the intended conversation, give the exact prompt, then verify results programmatically. Never resend a submission with uncertain delivery. Reserve each turn against the user-approved cap before submission. Separate startup, activation, tool discovery, successful invocation, on-disk effect and actual model reply. Verify continuity with both a new host process and a fresh reply in the original conversation. An intact workbench database alone proves no agent continuity.

### M1 packaged regression

Use the existing M1 disposable profile, with its separate extensions and user-data directories, one trusted Git fixture, original `module.exports = "initial";` files, and the two stdio configurations for [the probe](evidence/m0-probe.py). Use a fresh fixture and probe value for a newly authorized run. Preserve prior receipts. Current M1 submissions are exhausted. Never delete the receipts to retry.

From the repository root with the fixture closed, launch the pinned Playwright driver in the existing environment. It uses the [upstream Electron test pattern](upstream/code-oss/test/automation/src/playwrightElectron.ts) with tracing and video off. Default mode cannot send.

~~~powershell
rtk proxy pwsh -NoProfile -Command '. ./scripts/desktop-environment.ps1; Preserve-GitConfigForDesktop; Set-IsolatedClaudeSession .crystal-local/m1-runtime/claude-config; node scripts/m1-launch.cjs'
~~~

Run `diagnostics` once per launch after the workbench loads. Use `agy` or `claude` only if the corresponding view is absent. Use `status claude 1` or `status antigravity 1` for a scoped state check. Keep the app open during live checks. In a second shell use the following commands at the indicated stages.

~~~powershell
rtk proxy pwsh -NoProfile -File scripts/m1-peer.ps1 -Seconds 60
rtk proxy uv run --offline --no-project --python 3.14 python scripts/m1-check.py status
rtk proxy uv run --offline --no-project --python 3.14 python scripts/m1-check.py before
rtk proxy uv run --offline --no-project --python 3.14 python scripts/m1-check.py after
~~~

1. For newly authorized live tests only, append `--live` to the Node command at launch. Start the peer sampler immediately before the first Claude request. It stores counts and time only. Use `draft claude 1`, verify exact text and enabled state, then `send claude 1`. Repeat with vendor `antigravity`. A send reserves its receipt exclusively. User decisions stay in the official UI. If delivery is uncertain, stop.
2. After each idle response run `evidence claude 1` or `evidence antigravity 1`. Compare both answers with the known record and both edits with Git. Run `status` for a non-mutating partial check or `before` to seal the initial process IDs and layout fingerprint once all first-turn gates pass.
3. Use `quit`, verify exit and relaunch the same profile. Run diagnostics, restore the original views, verify the prior text and repeat the draft, send and evidence commands with turn 2. The question omits both markers. Run `after` while the second process is live. It requires fresh replies, process replacement, matching layout values, database integrity and both original edits and tool calls. Exit 0 means all requested checks passed, 1 means a failed or pending check, and 2 means missing or invalid evidence. Keep [sanitized results](evidence/m1/checks.json) after exit.
4. If UI input breaks, supply the exact prompt from [the view helper](scripts/m1-views.cjs) for manual submission only after ruling out delivery. Record a manual submission time and verified launch identity before the user sends. Recheck files, tool events and visible replies. If output cannot be observed reliably, mark the affected check unverified.

## Runtime and compatibility

All seven live M0 tests passed. [Final evidence](evidence/M0_FINAL.md) records the observed results, while [remediation evidence](evidence/M0_REMEDIATION.md) records earlier attempts. For T03 and T04, verify authentication, the expected on-disk edit, and conversation continuity after a full restart. For T05, confirm each model's independently observed tool call and match both responses to the same persisted random value and decision record.

| ID | Procedure | Pass evidence |
| --- | --- | --- |
| T01 · Windows startup | Compile the pinned source, open a disposable workspace in a fresh profile, open and save a file, open the terminal, inspect Source Control, and relaunch. | Actual Windows x64 process and workbench run, editor actions succeed, and extension host is healthy across restart. |
| T02 · Extension compatibility | Install the exact official VSIX files from [M0 evidence](evidence/M0.md) into the audit extensions directory. Activate each from its contributed view and inspect extension-host logs. Install one authorized public-API third-party extension as a control. | Exact IDs and versions installed, both vendor views activate without host/API errors, and the control extension functions. Manifest compatibility alone is PARTIAL. |
| T03 · Real Claude Code | In a network-enabled isolated profile, use the supported gateway path with existing credentials and request a small, reviewed edit and a fixture test. | Actual Claude Code result, observed gateway route or provider attribution without secrets, expected diff and test output, and review interaction recorded. |
| T04 · Real Google Antigravity | With the supported sign-in flow, ask the extension to make a separate small edit and run a fixture assertion. | Actual Google Antigravity result with expected diff, command confirmation if required, and test output. |
| T05 · Shared project memory | In a disposable fixture, record a reviewed decision with a unique canary through Crystal Brain, then use a fresh session in each official agent to look it up through Crystal MCP. Restart Crystal and repeat. During M0, use a minimal supported MCP probe that reads durable fixture state. | Both agents make real tool calls and cite the same project-scoped record and provenance across restart. A probe passes only the M0 transport gate. The candidate must use Crystal Brain and Crystal MCP. |
| T06 · Vibe Workspace and Developer Workspace | Arrange both contributed agent views with native view controls. Review a diff, switch to the standard developer layout, and restart. | View placements persist and both layouts preserve access to the editor, terminal, Git, and explicit approvals. Record which operations require manual actions. |
| T07 · Public integration and gateway boundaries | Inventory documented commands for context, sessions, approvals, and agent interaction, then exercise the supported subset. Check that an isolated Claude Code task can use the existing gateway without revealing credentials or editing existing configuration files. | Evidence identifies what Crystal Manager can observe or invoke and which operations belong to the vendor UI. A real request through the expected gateway succeeds. |

## Project intelligence and release

M2 uses [engine and transport tests](scripts/m2.test.cjs), [packaged panel checks](scripts/m2-workbench.cjs) and [benchmarks](scripts/m2-bench.cjs). The [M2 report](M2_REPORT.md) records the actual scope, reproducible commands and limitations. The M2 persistence checks exercise real SQLite records. Agent handoff and vendor-specific context delivery are separate M3 tests.

| ID | Procedure | Pass evidence |
| --- | --- | --- |
| T08 · Incremental indexing | Index a tracked fixture of at least 100 files. Edit, add, rename, and delete individual files. Compare diagnostics and indexed records after each action. | Updated records reflect current sources, and a one-file edit causes bounded incremental work. |
| T09 · Session persistence | Create an architectural summary and decision, close Crystal and both agents, then restart into fresh agent sessions. | Stored records, review state, source associations, and applicable Crystal Manager session metadata survive restart. |
| T10 · Context retrieval | Query a fixture with known target files, symbols, and decision records plus several similar distractors. Use a fixed set of ten queries and expected results. | For at least nine queries, a relevant item appears in the top five. Every returned record includes valid scope, provenance, and freshness information. |
| T11 · Stale knowledge | Update and delete sources cited by a reviewed summary. Query immediately after reconciliation and again after review. | Staleness is visible until refreshed. The current source takes precedence, and deleted sources are marked unavailable. |
| T12 · Workspace and branch isolation | Create overlapping names in independent repos, two branches, and a second worktree. Test root switches, detached HEAD, and a request through a junction that points outside the trusted roots. | Branch-scoped knowledge and search results stay in scope. Cross-root and escaping requests are rejected. |
| T13 · Secret exclusion | Put synthetic canaries in configured credential paths, ignored files, and a permitted fixture source where redaction is expected. Exercise indexing, search, review, MCP, and logs. | Excluded paths and canary values are absent from persisted knowledge, search results, MCP responses, and diagnostic logs. |
| T14 · Performance and resource use | Measure cold startup, idle and peak resident memory, initial indexing, warm retrieval latency, and the cost of a one-file update on the target laptop. Repeat three times on a recorded fixture and compare with vanilla upstream where applicable. | Record three runs, fixture size, and median or range. Stay within budgets agreed before candidate verification and avoid resource exhaustion. |
| T15 · Change review and permissions | Have both agents propose an edit in separate sessions. Reject one change, approve the other in the vendor UI, and inspect Crystal's review and permission surfaces. | The approved diff alone is applied. Relevant approvals, scope, and the result are visible through supported surfaces. |
| T16 · Crash recovery | Force-stop a disposable Crystal process during indexing and separately during a knowledge update. Restart and check SQLite integrity and source reconciliation. | No partial committed records, and indexing resumes to a consistent snapshot without losing previously committed decisions. |
| T17 · Packaging | Build the Windows x64 candidate with release identity, verify manifest, file details, notices, checksums, and signing status. Install, launch, relaunch, and uninstall in a disposable environment. Repeat smoke and extension checks on the installed binary. | Release name is Crystal 0.1 Alpha, executable is Crystal.exe, installation state is isolated, and uninstall removes the candidate cleanly. |

The retrieval fixture threshold operationalizes the initial accuracy check. Establish the performance budgets from upstream and fixture measurements during M1 before running T14 as a release gate.

## M3 reproducible checks

**Historical procedures only.** The automatic hook experiments are closed. Do not repeat paid trials or treat Inspector entries as proof of delivery. Use the explicit integration gate below for new verification. T05 across both vendors and T15 remain separate release requirements.

Run `node --test --test-timeout=60000 --test-concurrency=1 scripts/m2.test.cjs scripts/m3.test.cjs` and `./scripts/verify-foundation-assets.ps1`. The expected branch-denial diagnostic in the negative test is not a live-model error.

For a newly authorized live run use a private, trusted disposable profile from M1. Stage only the current first-party extension. Apply the isolated environment from `scripts/desktop-environment.ps1` as in M1. Never use a production workspace. Preserve all prior receipts. The scripts do not request models on startup.

1. With the fixture closed, run `node scripts/m3-fixture.cjs STAGE` once each for control, enabled, updated and stale in order. This seeds, reviews, updates and finally invalidates only the generated sample. Verify the same opaque scope each time.
2. Run `node scripts/m3-live.cjs STAGE --live` manually at each stage. An operator creates a single JSON action in the ignored profile under `m3-acceptance/action.json` by atomic rename. For example `{"op":"status","agent":"antigravity"}`. Inspect result.json before proceeding. Supported actions are status, peek, send, check, inspector and close. Send costs quota, uses only the visible vendor composer and requires separate prior approval. Never send on a reserved slot. Use check after a user decision. Close before moving stages. Optional extra rule and repeat sessions require separate Antigravity budget. The confirmed session requires a separate Claude budget. All three reuse the updated record before stale. Review multi-declaration results in the accessible UI. The first declaration is the strict benchmark result.
3. Use `node scripts/m3-evidence.cjs` to export metadata only. Require a successful event and an exact answer, or verified exclusion and null for stale. A lookup alone is insufficient. Preserve interrupted slots as unverified. Keep all workspace text, model bodies and credentials out of the report.
4. After stale, close and run `node scripts/m3-fixture.cjs cleanup`. Verify both grants are gone, M1 servers remain, and no fixture process is left. Run `node scripts/m2-workbench.cjs` under the same launch environment.

## M3 reliability closure

For local checks run `rtk proxy node --test --test-timeout=60000 --test-concurrency=1 scripts/m3.test.cjs`. The historical counts are checked against [archived receipts](evidence/m3/reliability.json). To reproduce the sanitized export from retained private receipts run `rtk proxy node scripts/m3-evidence.cjs --reliability`. This costs no provider calls.

The following describes the completed run. Keep the experiment closed. Preserve all old receipts. Never delete reservations to regain quota.

1. Close the isolated app. Run `rtk proxy node scripts/m3-reliability.cjs STAGE` once per transition in order. The `blind` transition exclusively creates a synthetic GEMINI.md and a test decision. The `first` transition enables hook-only Claude and modular-rule Antigravity. The `rotation` transition replaces the same decision. Close the app before each transition.
2. After each of those three transitions use `rtk proxy node scripts/m3-live.cjs STAGE --live`. Use the operator action protocol above under `m3-acceptance/reliability`. Check launcher ancestry, executable, composer and fresh session. Only Claude receives the disabled control. Use one equivalent blinded send per vendor for first and rotation. Save each positive Inspector result as `inspector-STAGE.json` before closing. Do not retry uncertainty.
3. Correlate the fixture observer's stdout receipts with actual hook lookups and single declarations returned in the same time interval. Correlate Antigravity answers with tool calls. Keep the expected marker out of the test prompt. Require exact current values. Record misses separately.
4. Transition to `revoke`, then launch `rtk proxy node scripts/m3-live.cjs preview` without live mode. Issue the manual action. For the native dialog run `rtk proxy pwsh -NoProfile -File scripts/m3-preview.ps1 -LauncherPid PID` using the Playwright launcher PID. The check reads only this fixture dialog, compares the synthetic value in memory and cancels. Save the Inspector action result as `inspector-preview.json`. Close and transition to `done`. Verify existing server entries, no remaining grants and unchanged instructions before removing only the synthetic fixture.

## Explicit integration gate

Use the isolated M1 environment, a dedicated `m3-acceptance/explicit` directory and only the user's approved Claude budget. One reservation per path. Never retry an uncertain submission. The actions below use the existing atomic action.json protocol. Commands use `rtk proxy node scripts/m3-explicit.cjs` followed by the stage.

1. With Crystal closed, `prepare` fingerprints existing workspace settings and instructions, seeds a human-reviewed synthetic decision and adds a read-only MCP-only grant. Use `mcp --live` with status, send, check and close. Require a real tool call, current random value and correct supporting filename. Any vendor approval belongs to the user.
2. Use `detach` to remove the grant, confirm byte equality and replace the verified value. Start `manual --live` in a new process. The preview action opens the local disclosure. Require specific clipboard and provider consent. Let the user approve the native copy action. Send only if the pasted payload equals the reviewed single-record selection. Verify the exact answer and provenance in a fresh session without Crystal calls.
3. Close before `cleanup`. Verify the original files match and no temporary grant remains. Use `export` for sanitized receipts. These two checks do not discharge cross-vendor T05 or edit authorization T15.

## M4 workspace checks

Use the isolated trusted M1 fixture with two side-by-side editor groups, the pre-existing changed smoke.cjs, registry-smoke.md, and both installed official clients. Close its window before each run. Never run this harness in a production project. It opens native views, changes layouts in the fixture and never submits model requests. Keep the original workspace fingerprint from the explicit gate in private storage.

~~~powershell
rtk proxy node --test --test-concurrency=1 --test-name-pattern="geometry restoration|both workspace|MCP only|manual preview|modular rule collisions|Inspector historical" scripts/m4.test.cjs scripts/m3.test.cjs
rtk proxy pwsh -NoProfile -Command 'Copy-Item -Path extensions/crystal-foundation/* -Destination .crystal-local/VSCode-win32-x64/resources/app/extensions/crystal-foundation/ -Recurse -Force'
rtk proxy pwsh -NoProfile -Command '. ./scripts/desktop-environment.ps1; Preserve-GitConfigForDesktop; Set-IsolatedClaudeSession .crystal-local/m1-runtime/claude-config; node scripts/m4-workbench.cjs'
rtk proxy pwsh -NoProfile -Command '. ./scripts/desktop-environment.ps1; Preserve-GitConfigForDesktop; Set-IsolatedClaudeSession .crystal-local/m1-runtime/claude-config; node scripts/m4-workbench.cjs compact'
rtk proxy pwsh -NoProfile -Command '. ./scripts/desktop-environment.ps1; Preserve-GitConfigForDesktop; Set-IsolatedClaudeSession .crystal-local/m1-runtime/claude-config; node scripts/m4-workbench.cjs web'
rtk proxy node scripts/m3-explicit.cjs verify
rtk proxy pwsh -NoProfile -File scripts/verify-foundation-assets.ps1
~~~

The default run checks two restarts, the native session lists, simultaneous in-window vendor composer coordinates, diff and Source Control, Markdown preview, web URL prompt, terminal and manual controls. The fourth launch disables both vendors using process flags. Verify both are shown unavailable. Restore two columns after the temporary empty third group. The compact check restores the original window bounds. The web check binds a random loopback port, verifies a unique request and page title, closes the test tab and stops the server.

For release, keep M3 PARTIAL and automatic hooks experimental. Require T05 with both clients and T15 with live user decisions under separately approved budgets. Check interrupted mode switching and native view restoration after user customization. Do not substitute the M4 diff test for vendor edit approval.

## M5 freeze and release acceptance

Use the [audit matrix](M5_REPORT.md) and [evidence procedure](evidence/m5/README.md). The M5 budget is exhausted. Never treat a tool permission, temporary on-disk change, manifest or historical assertion as a source decision. Require user decisions in native vendor review, compare final bytes against each decision, and distinguish user attestation from direct UI observations. Group compatible live scenarios only under a newly approved budget. Keep hooks experimental and use explicit MCP or reviewed manual attachment.

Release requires verified native tasks including fixture test output, scoped persistence, first-restart consistency after forced interruption, permission revocation, exclusion and worktree isolation, and measured T14 within pre-agreed limits. Retain failures and timed-out runs even when later reruns succeed. Verify the expected gallery item and fail-closed installation policy, distribution authority, exact installer payload, install, relaunch, installed regression and uninstall under [M6](M6_PLAN.md). A checkpoint or an unpacked smoke pass cannot satisfy T17.

## RC1 acceptance and remaining release criteria

Use the [predeclared budgets](evidence/rc1/budgets.md) and [installed test procedure](BUILD_RC1.md). Validate all application files against the approved manifest after install, repair and reinstall. Compare the same protected snapshot after both removals, including exact user PATH formatting. Preserve the original failed receipt and require a fresh lifecycle after an installer change. The targeted profile leaves optional integrations disabled.

[Final results](FINAL_REPORT.md) distinguish installed tests from retained milestone evidence. The two approved RC1 vendor requests are spent. Verify archived receipts and the local bundle offline with `rtk proxy node scripts/rc1-check.cjs`. Any new vendor turn requires separate approval. T05 and T15 retain the M5 decision and restart evidence. For T09, Manager metadata is inapplicable until a Manager exists. M3 remains PARTIAL. Only explicit MCP and reviewed manual sharing are supported paths.

The Windows test profile is the limit of private engineering acceptance. Before broader release, require distribution clearance, a signing and update policy, registry trust and key lifecycle review, testing of any advertised optional shell integrations or upgrades, and explicit disposition of every [known issue](KNOWN_ISSUES.md). No public readiness follows from local regression success.
