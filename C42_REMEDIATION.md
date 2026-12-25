# Crystal 0.3 Alpha c-42 • Corrective candidate

**HOLD.** The engineering build and offline verification are complete. Manual live acceptance and an independent decision are outstanding. The c-41 implementation report does not override its rejection. No paid inference, vendor consent changes, signing or public release were part of this run.

Baseline `29fcc19`. Independent audit `9f0541f`, including the paired Git, boundary, context, history and package probes. Read it with `git show 9f0541f:INDEPENDENT_C41_AUDIT.md`. The audit artifacts remain in their separate worktree.

## Deliverables

- [Manifest](release/current-candidate.json), [portable executable](.crystal-local/m7/package-c-42/Crystal.exe), [private unsigned ZIP](dist/Crystal-0.3-Alpha-c-42-win32-x64-private.zip). Artifacts are local to this machine.
- [Payload checks](evidence/c42/package.json) and [release verifier](evidence/c42/verify.txt) cover 3,475 files and 10 workbench checksums. The [seven changed payload paths](evidence/c42/changed-files.json) comprise six Foundation modules and the Agent Host overlay. Jcode, its bridge and job launcher retain c-41 hashes. The EXE alone cannot identify the build.
- [Archive verification](evidence/c42/archive.json) covers all 3,482 entries including seven notice/source files checked against c-41. SHA-256 `b134610b6915a1a01648f2343d7c88b41afe2e7785cb15b934ea11e258c43464`. Inventory SHA-256 `291fb0275ca45342c382e24eeaa6140198bb42c104e2816b47320ce7a2db1592`. The archive was reopened and rehashed in a separate verification run.
- [Rollback integrity](evidence/c42/rollback.txt) passed for c-41, c-40 and c-39 against their original Git manifests. The check includes ZIPs, exact payload sets and hashes. Profile downgrade compatibility was not tested.

## Finding disposition

Each PASS below applies only to the named checks. [Source](evidence/c42/source.txt) and [packaged configuration](evidence/c42/packaged.txt) each report 94/94, zero skipped, cancelled or todo. These are the same 85 prior tests and nine additions. Harness and overlay checks that use repository source remain source checks in both runs. The logged Brain.guard refusal accompanies the branch-switch negative test. Only trailing whitespace was trimmed in the two test transcripts.

| Audit | Correction and evidence | Remaining boundary |
|---|---|---|
| Critical C1 | [Provider](extensions/crystal-foundation/jcode/agents-provider.cjs#L550) allocates host UUIDs separately from per-turn SDK deduplication. An exact pending object owns entry, turn, call, timer and listeners. [Decision matrix](scripts/c42.test.cjs#L113) PASS for 16 ordered pairs, 32 different IDs, late and duplicate decisions. [Paired Git](scripts/c41-native-agents.test.cjs#L599) PASS with two actual Jcode engines and identical upstream IDs. A denied, B granted. Only B returned its file. | Matrix uses a controlled transport and test-only decision consumer. Simultaneous human decisions in two live GUI chats remain unverified. |
| High H1 | [Per-window pipes](extensions/crystal-foundation/jcode/agents-bridge.cjs), [workspace binding](extensions/crystal-foundation/jcode/agents-workspace.cjs), [editor](extensions/crystal-foundation/jcode/chat.cjs) and [host trust](scripts/workbench-overlay.mjs#L92) require matching active state, explicit trust and current exclusions. No silent fallback on failed IPC, missing state or ambiguous roots. Recheck after permission waits. [Window and stale-read probes](scripts/c42.test.cjs#L170) PASS. | Tests use real pipes with controlled editor replies. Keep one editor per root. Reopen the chat after a bridge change. An approved PowerShell command runs as the Windows user and is outside file-tool filtering. |
| High H2 | [Attachment validation](extensions/crystal-foundation/jcode/agents-provider.cjs#L164) checks the assembled text, key, count, aggregate size, workspace paths and file type. [Image conversion](extensions/crystal-foundation/jcode/agents-images.cjs) decodes in a bounded Windows child and transmits re-encoded PNG pixels. [Invalid and valid PNG](scripts/c41-native-agents.test.cjs#L440), [secret, oversize and outside-root tests](scripts/c42.test.cjs#L235) and zero requests for the secret in the paired probe PASS. | Four images at most, 4 MiB total on each side of conversion, 12 MP per image, 24,000 text characters. Unsupported codecs, including WebP on machines without a decoder, fail closed. No OCR or promise to detect secrets visible in pixels. |
| High H3 | [Native live harness](scripts/c41-native-agents-gui.cjs) and [resume](scripts/c41-native-agents-gui-resume.cjs) require supervised invocation. Removed automatic trust and permission clicks from the affected desktop scripts, retained submission locks, removed inherited PASS labels and separated opening a second window from concurrency. [Static regression](scripts/c42.test.cjs#L359) PASS. | The live execution itself is BLOCKED pending a supervisor. A dialog disappearing proves no decision. Inspect the actual persisted results. |
| High H4 | [Approval finalizer](extensions/crystal-foundation/jcode/agents-provider.cjs#L562) records requested, granted, denied, expired or cancelled. Tool outcome is separate. Failed PowerShell exit can record executed and failed. Denied or expired calls never receive user-action. Session policy grants map to setting when reported by the host. [Matrix](scripts/c42.test.cjs#L113) and [granted but stale](scripts/c42.test.cjs#L208) PASS. | Default deadline 50 s. Cancellation during execution cannot prove that an external command made no changes. Review the workspace before retrying. |
| Medium M1 | [Reference release](extensions/crystal-foundation/jcode/agents-workspace.cjs#L343) and [idle lifecycle](extensions/crystal-foundation/jcode/agents-provider.cjs#L1145) release engines, trackers, workers and snapshot DBs. [Eight repositories](scripts/c42.test.cjs#L256) PASS with every observed DB closed. [64-entry cap and reuse](scripts/c42.test.cjs#L319) PASS. | Idle engine and transcript eviction after 120 s uses a shorter timer in tests. Release a chat to free its metadata slot. Long soak and byte-leak claims remain unverified. |
| Medium M2 | [Synchronous reservation](extensions/crystal-foundation/jcode/agents-provider.cjs#L798) precedes route lookup. Abort races transport and closes the private runtime. [Overlapping sends](scripts/c42.test.cjs#L235), [early and stalled cancellation](scripts/c42.test.cjs#L319) and [real shell PID and promise settlement](scripts/c41-native-agents.test.cjs#L344) PASS. | No inference about provider billing after cancellation. |
| Medium M3 | [Failure path](extensions/crystal-foundation/jcode/agents-provider.cjs#L1051) emits chat/error and stores an error for unresolved failures. The shared runtime still recognizes a later successful retry of the exact command. [Paired SDK](scripts/c41-native-agents.test.cjs#L599) PASS with 202 input and 18 output tokens per chat across two synthetic responses. | PARTIAL for accounting. Local usage is not an invoice. Cached tokens, unseen cancellation usage and cost reconciliation remain unverified. |
| Medium M4 | [Persistence and identity](extensions/crystal-foundation/jcode/agents-provider.cjs#L336) validate owner, chat and canonical path plus volume and directory identifier. Redaction survives a model change. Persistence errors surface. [Storage failure](scripts/c42.test.cjs#L235) and [killed provider after durable save, then folder replacement](scripts/c42.test.cjs#L280) PASS. | PARTIAL for confidentiality. See retention policy below. Abrupt loss during a filesystem write was not tested. Old folder sessions lacking identity must start fresh. |
| Medium M5 | [Tool registration](extensions/crystal-foundation/jcode/tools.cjs) requires actual callbacks. [Tool list assertion](scripts/c42.test.cjs#L120) PASS. No directory means no workspace tools. | Native Browser and Embedded actions remain omitted. Use supported Classic paths. Live vision is NOT VERIFIED. |
| Low L1 | Updated the active-client comment. [Host sample](evidence/c42/cleanup.json) contains ten policy-context-unavailable messages during customization listing and zero host send failures. | OPEN. Do not relax host policy. Do not infer MCP installation availability from successful Jcode sends. |
| Low L2 | [Desktop runner](scripts/c42-desktop.cjs), [observations](evidence/c42/gui.txt) and [renderer](evidence/c42/renderer.json) PASS for actual packaged Native Agents loopback execution. | Two turns only. No baseline speed claim. |

## Native desktop observations

Playwright launched the packaged executable with a disposable profile, clicked Vibe Mode and verified the selected native Jcode session through the workbench. Only the test process supplies a synthetic credential resolver and HTTP loopback endpoint. The application, runtime binary, Monaco input, Send button, renderer and stored sessions are real. No model service was billed.

The first process (33064) reached the checked controls in 7,881 ms. Send to visible random text took 4,056 ms. Completion took 5,225 ms, including an intentional 650 ms split in the fixture response. Electron aggregate working set was 2,508,812 KiB before Send, 2,607,744 after and 2,610,312 after settling. These sums can double count shared pages and exclude external children.

After full shutdown the second PID (4472) restored the same chat. The second POST included the first prompt and assistant marker exactly once each. Two distinct renderer turn IDs share the same session. Follow-up to visible final text took 4,097 ms. Host-internal first-text times were 2,884 and 2,786 ms. These use different timing boundaries from the UI. Two inference POSTs and six non-POST requests were observed. Close took 723 and 894 ms. [Later process sample](evidence/c42/cleanup.json) found no matching Crystal, Jcode or bridge executable. The result proves transport replay, not model cognition.

## Retention and unresolved risks

Native JSON under the profile's crystal-agents-jcode/sessions retains the latest 100 turns per saved chat. The SDK keeps separate local state under LOCALAPPDATA/Crystal/Jcode. These are plaintext and have no guaranteed time-based purge. Closing releases memory. Explicit chat disposal removes the matching native file and SDK directory. Other workbench stores, snapshots, logs and backups have separate lifetimes. Restrict the Windows account, protect the volume, avoid sensitive inputs and dispose of evaluation chats after review. Pattern filtering and removal of the active credential do not guarantee removal of every possible secret. Do not publish raw profiles.

Preflight issues retained for review: a Windows text conversion broke the middle-dot assertion and was corrected without changing its expected value. Two early automated exits while chat state was settling hung at veto.chat and required terminating only the isolated preflight processes. The final probe waits 3.5 seconds after each completed response. Immediate shutdown remains unverified on c-42. An early loopback harness counted non-POST traffic as turns and rejected valid traffic. The corrected harness counts every POST and checks both payloads. The first ZIP attempt encountered pre-1980 input timestamps. That incomplete archive was quarantined. The packaging script now fixes ZIP timestamps without modifying source files.

## Reproduction and live gate

Windows x64, Node 26.13.1 and Python 3.13.18 via uv. Use the pinned local runtime, build inputs and Playwright installation. In the original checkout only run verification against existing artifacts. The build commands intentionally refuse overwrites. Use a separate prepared checkout with matching input bytes and line endings to rebuild.

```powershell
rtk proxy node --test scripts/*.test.cjs
# Fresh staging only
rtk proxy node scripts/m10-stage.mjs c-42
rtk proxy uv run --no-project --offline --python 3.13 scripts/c42-package.py build
# Existing package
rtk proxy node scripts/jcode-verify.cjs c-42
rtk proxy node scripts/m7-release.mjs verify c-42
rtk proxy uv run --no-project --offline --python 3.13 scripts/c42-package.py verify
$env:CRYSTAL_TEST_EXTENSION=(Resolve-Path .crystal-local/m7/package-c-42/resources/app/extensions/crystal-foundation).Path
rtk proxy node --test scripts/*.test.cjs
Remove-Item Env:CRYSTAL_TEST_EXTENSION
. ./scripts/desktop-environment.ps1
Preserve-GitConfigForDesktop
rtk proxy node scripts/c42-desktop.cjs c-42
rtk proxy uv run --no-project --offline --python 3.13 .crystal-local/independent41/review/evidence/c41-independent/check.py
```

**Stop before Vilao.** Only with a human supervisor and explicit budget for up to two submissions, run `rtk proxy node scripts/c41-native-agents-gui.cjs c-42 --supervised-live`. A submission can involve multiple provider requests. Never remove a lock or retry an uncertain send. The human must inspect the exact fixture folder, Brain symbol query, two reads, failing and passing Python command and single pricing edit. Decline unrelated actions. Check both Monaco diff sides, file bytes, unittest exit, MCP event, audit metadata and conversation-only nonce after restart. Require a separate two-chat human routing check before independent promotion. No approval is delegated to this harness.
