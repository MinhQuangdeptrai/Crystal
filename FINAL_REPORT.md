# Crystal 0.1 Alpha RC1 · Final engineering report

Target Windows x64 user setup. [Artifact manifest](release/rc1.json) · [Every payload hash](release/rc1-payload.json) · [Checksums](release/rc1.sha256) · [Known issues](KNOWN_ISSUES.md) · [Reproduction](BUILD_RC1.md).

## Scope and traceability

The audit began at M5 checkpoint cb4f047 with the feature freeze intact. The RC1 product source is fd6d97a. The pinned engine remains 1.151.1 at 5333c1dd678257d8b3d71cbd683e0923ad2d3d0d. No provider, hook trial, branding change or IDE rebuild was added. The first-party extension retains its 0.4.0 version, with the RC1 fixes identified by the payload digest. The compiler ran for 268.445 seconds. The [build record](evidence/rc1/build.json) identifies its compiler and branded installer script. Use the [installation guide](INSTALLATION.md).

The 293,571,297-byte development installer is unsigned. Its SHA-256 is `d7147c882347803c9fba0bddc96242fe92ce4a419b424b63c129a30e4063c948`. Crystal.exe is also unsigned. The installer includes neither official vendor extension nor any VSIX. The optional upstream Copilot extension and shim are excluded. Upstream engine dependencies remain, including its native Copilot SDK components. Public redistribution review remains open.

## Reliability fix and predeclared limits

The M5 caller queued context reads on the worker performing the full scan. During forced scans this caused 10.53–13.77 seconds of waiting. The RC1 client refuses retrieval while a scan or knowledge mutation is outstanding and invalidates earlier in-flight reads when mutation begins. The native commands and both MCP surfaces communicate indexing explicitly. Disconnects and revocations still withhold results. General query responses recheck cited evidence in the worker. The delivery path and manual clipboard workflow retain their fingerprint and scope checks. These guards cover the tested retrieval paths. They cannot recall material a user or model has already received.

[Engineering budgets](evidence/rc1/budgets.md) were recorded before acceptance based on M5. They apply to these fixtures and this Windows host. [Three 12,000-file runs](evidence/rc1/load.json) tested eight groups per scan, each including worker delivery, general query and a real JSON-RPC named-pipe MCP request. All 72 requests returned the explicit busy result. The worst group took 2.46 ms against a 500 ms limit. Warm delivery p95 over 30 reads per run was 27.32, 29.25 and 29.48 ms against 250 ms. Full scans took 10.50–11.52 s, one-file scans 445–469 ms, and worker process RSS peaked at 263 MiB. Reads racing an update were rejected. Changed evidence blocked the old decision before and after indexing. [Ten M2 and three targeted M3 tests](evidence/rc1/regression.txt) passed. The M5 stress harness expects queued successful reads and is historical. Use the RC1 load test for the new busy contract.

## Installed live checks

The user authorized exactly one paid prompt per vendor. Both slots were used once. A preflight on Antigravity matched the title of an earlier M5 conversation. It stopped before submission. The subsequent fresh-session check distinguished that title from a prior prompt, answer or reference. No ambiguous send was repeated. The gateway monitor initially assumed one Claude process. A second observer scoped to the isolated extension directory counted only established connections matching the configured gateway, without retaining endpoints or credentials. Both processes matched during the request. This establishes peer connectivity during the turn, without attributing individual encrypted network messages.

| Gate | Result | Evidence |
| --- | --- | --- |
| T03 Claude Code 2.1.358 | PASS | [Gateway observation](evidence/rc1/gateway.json), real source edit, visible one-time MCP and command prompts, real test process and exact model output `PASS-claude-a3a5c203b2d8ae03`. The changed source remained on disk. |
| T04 Antigravity 1.14.0 | PASS | Separate source edit and test output `PASS-antigravity-573b3b567208e0f9`. No separate command prompt observed. Native review showed both options. After the user's rejection the file matched its original digest. |
| T09 persistence | PASS | A synthetic architecture note and a decision were verified through the installed Brain implementation with a source hash. The installed desktop closed and both agents used fresh sessions after process replacement. Each retrieved two records, returned both random references and cited rc1-audit/README.md. Both reviewed states and evidence survived. No Manager session metadata applies. |

[Activation](evidence/rc1/activation.json) shows desktop and extension hosts before and after restart. [Live checks](evidence/rc1/live.json) correlate submission, MCP calls, source bytes, assertion process, output and review. The assertion scripts were unchanged. Each wrote its own unpredictable receipt only on successful assertion. Both temporary grants were revoked. Pre-existing fixture files matched after cleanup. M5 already established T05 and T15 in full. This run exercised installed retrieval, edits and rejection without rerunning that entire paid matrix. A tool permission is never counted as a source acceptance.

**M3 stays PARTIAL.** Explicit read-only MCP and reviewed manual sharing are supported. Automatic delivery remains experimental. An Inspector retrieval entry alone does not establish model behavior. No token savings, provider cost improvement or comparative performance claim is made.

## Installed gallery and trust

The [negative installation](evidence/rc1/gallery-tampered.json) used installed Crystal's gallery command for EditorConfig 0.18.2. Its isolated download cache held a syntactically valid VSIX with a one-byte archive-comment mutation. The real gallery supplied the signature. Verification executed and returned SignatureIsInvalid. CLI exit was 1 and both the extension listing and installed file search were empty. The [positive control](evidence/rc1/gallery-valid.json) installed the genuine item with verified success and then uninstalled it. An initial staging probe used a cache name without the universal suffix. The downloader fetched the valid archive separately. That attempt provided no negative evidence. Both subsequent negative tests used the observed platform key.

The pinned downloader derives its [cache name](upstream/code-oss/src/vs/platform/extensionManagement/node/extensionDownloader.ts#L296) from the requested gallery extension. Its [signature service](upstream/code-oss/src/vs/platform/extensionManagement/node/extensionSignatureVerificationService.ts#L90) passes file paths to the adapter. RC1 checks that cache name against the package publisher, name, version and target, then verifies the archive bytes. [Installed adapter tests](evidence/rc1/key.json) accepted the expected cache key and refused three mismatches. This is indirect identity binding for the pinned cache layout. Other file paths and independent publisher identity are outside that guarantee.

The verifier retrieves metadata and an Ed25519 public key over Open VSX HTTPS with constrained paths, size limits and redirects disabled. Its recorded SPKI fingerprint matched M5. The current registry-selected key is fetched on each verification. No independent root pin, out-of-band revocation check or rotation simulation was established. A key change needs publisher and registry provenance review, valid and rejected controls, and an updated reference record. Never suppress an outage or mismatch. [M5 fault cases](evidence/m5/signature.json) cover malformed or missing signatures, foreign origins and outages. Review [Open VSX verification](https://github.com/eclipse-openvsx/openvsx/blob/main/cli/README.md) separately for manifest checks. Local VSIX and alternative policy paths remain separate distribution risks.

## Installed responsiveness and recovery

[Three fresh profiles](evidence/rc1/desktop.json) reached a visible workbench in 3,198, 3,094 and 3,150 ms. The median was 3,150 ms. The sampled peaks were 1,685, 1,680 and 1,680 MiB. The final three samples per run ranged from 1,644 to 1,664 MiB and 0.008% to 0.033% summed CPU. Each launch had no open workspace or external extensions. Playwright timed launch to workbench, followed by 13 samples one second apart. Electron working sets may double-count shared pages and omit external processes. This is a short post-start observation with uncontrolled OS caches. The [M5 upstream development comparison](evidence/m5/desktop.json) had a 4,836 ms median. Different built-ins, packaging and test times preclude a speed claim.

| Independent Git root | Interrupted write | First restart to observed reconciliation | Busy response | Sampled app peak | Result |
| --- | --- | ---: | ---: | ---: | --- |
| A | [Writer active](evidence/rc1/recovery-index.json) | [75.472 s](evidence/rc1/recovery-reconcile.json) | 348 ms | 1,782 MiB | PASS |
| B | [Writer active](evidence/rc1/repeat-recovery-index.json) | [73.122 s](evidence/rc1/repeat-recovery-reconcile.json) | 471 ms | 1,822 MiB | PASS |

Both interrupted writes rolled back to the earlier verified state. On the first new process, each project matched all 12,013 source hashes, retained its reviewed decision and passed SQLite integrity within the 120 s limit. These results are consistent with the earlier M5 observation window expiring before reconciliation. They do not prove the original timeout had a single cause. Cold recovery still takes over a minute. Both test repositories are archived outside the active fixture.

## Windows lifecycle

The user authorized a per-user installation on the existing Windows account at a dedicated audit path. The test disabled optional PATH, association and context-menu tasks. It used separate application data and extension directories. The comparison covered nine file paths (six present), including common VS Code executables, extension indexes, settings, keybindings, default Crystal settings, Git configuration and an unrelated sentinel. It also checked user PATH, the VS Code App Paths default, protocol defaults and sampled .js, .ts and .txt registrations. These checks cannot establish machine-wide isolation.

**First setup attempt · FAIL.** [Installation](evidence/rc1/initial/setup-install.json) and [repair](evidence/rc1/initial/setup-repair.json) matched the payload. [Removal](evidence/rc1/initial/setup-uninstall.json) removed the product but altered the protected snapshot. The upstream uninstaller always split and rewrote PATH. Its splitter discarded a trailing separator. Restoring exactly one final delimiter reproduced the original aggregate SHA-256 before writing. The [restoration check](evidence/rc1/initial/restoration.json) then matched the original snapshot on disk. The [first installer](evidence/rc1/initial/build.json) is withdrawn. Never distribute or reuse it.

The revised setup script skips the rewrite when the application bin directory is absent from PATH. Only the Inno wrapper changed. All 2,805 approved payload hashes are identical across the two builds. Installed agent, gallery, recovery and timing evidence above came from the first installation of that payload. No paid requests were repeated. The corrected installer was tested separately against the original protected snapshot.

**Corrected installer · PASS in the tested configuration.** [Setup](evidence/rc1/setup-install.json), [repair](evidence/rc1/setup-repair.json) after [removing the installed Foundation README](evidence/rc1/repair-probe.json), and [reinstallation](evidence/rc1/setup-reinstall.json) each matched the complete approved file set, including [native dependencies and notices](evidence/rc1/native.json). Only generated unins000.exe, .dat and .msg files are exempt. Each installation registered 0.1.0-alpha-rc1 with matching App Paths and Start menu targets. [First removal](evidence/rc1/setup-uninstall.json) and [final removal](evidence/rc1/setup-remove.json) both removed the program directory, shortcut, App Paths and uninstall entry. The protected snapshot matched at every stage. The [fresh profile](evidence/rc1/reinstalled-smoke.json) opened in 3,211 ms and showed the Foundation mode control. No supported earlier version was available for an upgrade test.

[Workbench smoke](evidence/rc1/smoke.json) passed mode switching, editor save, Source Control with an independent Git status check, terminal output and Node pause and resume. An early command lookup for Show Source Control timed out before the [original successful run](evidence/rc1/initial/smoke.json). During the corrected setup retest the launcher first refused an unscoped profile. The [next run](evidence/rc1/smoke-scm-miss.json) failed to see the file and two diagnostic attempts missed [the Git command](evidence/rc1/smoke-command-miss.json) and [the file](evidence/rc1/smoke-git-env.json). [Git host evidence](evidence/rc1/git-environment.json) showed a missing empty command-runner configuration value during repository discovery. Using the existing Preserve-GitConfigForDesktop helper restored discovery without changing user settings. The final test selected the native view, refreshed and saw the same untracked file as Git. Automation launched from an environment with empty Git overrides requires that helper.

The installation is gone. Isolated application data and disposable fixtures remain in the ignored audit lab. No ordinary user project was used as a test target. See the [host record](evidence/rc1/host.json) and [reproduction guide](BUILD_RC1.md).

## Regression disposition

PASS denotes the named scope. Retained rows refer to earlier runs of unchanged paths. The [M5 matrix](M5_REPORT.md) records prior partial results and links to the raw evidence. M3 is a separate vendor limitation.

| Test | Result | Basis |
| --- | --- | --- |
| T01 | PASS | Pinned baseline build, installed startup, editor save, terminal, Git and relaunch. |
| T02 | PASS | [Official package and fixture checks](M1_REPORT.md), installed activation and EditorConfig gallery lifecycle. Vendor packages came from the authorized external profile. |
| T03 | PASS | Installed Claude task, gateway peer, test output and native prompts. |
| T04 | PASS | Installed Antigravity task, test output and native rejection. |
| T05 | PASS | [M5 four real MCP lookups](evidence/m5/live.json) plus installed post-restart retrieval by both agents. |
| T06 | PASS | [M4 layout and persistence](M4_REPORT.md), M5 interruption and installed mode changes. |
| T07 | PASS | [Public command inventory](evidence/M0_FINAL.md), M1 boundary review and installed gateway observation. |
| T08 | PASS | Incremental tests and three one-file updates. |
| T09 | PASS | Architecture and decision, source associations, review state and two fresh agent sessions. |
| T10 | PASS | [M2 fixed retrieval set](M2_REPORT.md), M5 results and RC1 provenance checks. |
| T11 | PASS | Invalidation and stale reads before and after reconciliation. |
| T12 | PASS | Retained M5 scope and worktree tests plus RC1 independent roots and revocation. |
| T13 | PASS | M5 synthetic exclusions and RC1 local regression. No exhaustive secret-detection claim. |
| T14 | PASS | Three timed desktop and worker sets within the declared limits. |
| T15 | PASS | M5 native accept and reject, including user-attested Claude acceptance. RC1 rechecked rejection and final bytes. |
| T16 | PASS | Two installed first-restart reconciliations and retained [M5 knowledge-write interruption](evidence/m5/recovery-mode.json). |
| T17 | PASS | Corrected unsigned per-user installer in the authorized configuration, including two removals. The first installer failed. |

## Engineering verdict

- **Engineering completion · PASS for the frozen RC1 scope.** M3 remains PARTIAL. Use explicit MCP or reviewed manual attachment. No guarantee of automatic context use.
- **Private Alpha · GO for controlled internal evaluation only.** Require authorization for unsigned software, the recorded checksum, a dedicated user environment and disabled optional integrations. Keep the approved payload and prior project backups. Remove the test build using Windows Installed apps if it needs to be rolled back.
- **Public distribution · NO-GO.** External sharing remains on hold. Release engineering must address signing and update provenance. Distribution review must reconcile native dependencies and usage rights. Registry maintainers must review key lifecycle, policy exceptions and local VSIX handling. Optional integrations and cross-version upgrades are NOT VERIFIED. This is not a production release.
