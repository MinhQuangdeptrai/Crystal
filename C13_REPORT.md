# Crystal 0.2 Alpha · c-13 stabilization

Use [the current candidate manifest](release/current-candidate.json). Private unsigned Windows x64 package only. This revision preserves the staged c-12 baseline and carries Foundation 0.9.1. No installer, signing or redistribution approval.

**PARTIAL** · The 2,883 payload hashes matched. Only four Embedded modules and the Foundation manifest differed from c-12. Both vendors demonstrated the firmware workflow. First-turn tool availability remains inconsistent. Do not promote to general distribution.

## Evidence

| Result | Check | Observation |
| --- | --- | --- |
| PASS | Existing regression | [45/45 on c-12](evidence/c13/baseline.txt). All 45 plus three new tests [passed on c-13](evidence/c13/final.txt). |
| PASS | Browser runtime | Playwright 1.61.1 resolves its own core and Chromium 1228 (149.0.7827.55). Direct core 1.61.0-alpha-2026-06-04 uses 1226 (149.0.7827.22). Both full Chrome and headless shell launched with exact version assertions using the isolated D: cache. |
| FAIL | Historical defects | [c-12](evidence/c13/before.png) reproduced the length error. CLI 1.6.1 emitted an empty object for board listall. First c-13 preflight fixed that exception but [remained busy](evidence/c13/preflight-busy.png) while the notification promise remained pending. Preflight was archived separately before final staging. The default C: cache also failed full Chrome startup with Windows SideBySide errors. The project verification script selects its own restored cache. |
| PASS | Empty workspace | [Board](evidence/c13/empty-board.png), [port](evidence/c13/empty-port.png), [platforms](evidence/c13/empty-boards.png) and [libraries](evidence/c13/empty-libraries.png) guided setup on the packaged desktop. The next control became enabled even while notifications were present. No uncaught Embedded exception observed in the exercised paths. |
| PASS | Managers | Real [AVR search](evidence/c13/search-boards.png) and [Servo search](evidence/c13/search-libraries.png) through the pickers. Installed arduino:avr 1.8.8 and Servo 1.3.0 with the official CLI in a separate managed directory. No UI install confirmation was automated. |
| PASS | Editor | Activity Bar → Embedded, Developer and Vibe mode switching. Actual [226 px](evidence/c13/embedded-226.png) and [390 px](evidence/c13/embedded-390.png) sidebar widths. Created Probe.ino, edited and saved, verified [compiler output](evidence/c13/compile-error.png) and [Problems](evidence/c13/problems.png) at 1:16. Corrected and [compiled for Uno](evidence/c13/compile-pass.png), 558 program bytes. [Reopened after restart](evidence/c13/reopened.png) with the same board and code. |
| PASS | M9 | Saved a marker via the desktop editor. Selected the timestamp and changed file, inspected [Before ↔ After](evidence/c13/diff.png) and clicked the inline [rollback](evidence/c13/rollback.png). Disk matched the original byte for byte. An inverse group appeared. Initial harness launch failed Git discovery. Retested with preserved Git parameters and an independent Git repository in SketchLab. |
| PASS | Browser navigation | Actual [integrated preview](evidence/c13/browser.png), URL input and back navigation. Loopback server recorded two preview hits and one details hit. |
| PASS | Desktop Browser MCP | The first call expired at the user prompt. After separate user approvals the project stdio client listed five tools, opened a fresh loopback URL in Crystal, read the expected title and clicked the link. Both endpoints received requests. This was a protocol client on the Claude connection, not a paid model call. Desktop fill, scroll and Antigravity browser use remain NOT VERIFIED. |
| PASS | Claude Code | One native request. Eight tools listed. Observed firmware configuration, Servo 1.3.0, diagnostics for the blinded symbol, the marked source change, approved MCP compilation, successful reply and Verified output. |
| FAIL | Antigravity first turn | After user onboarding the native request stopped with a missing-server report. The server logged eight tools listed 595 ms after reservation. The timing alone does not establish why the model could not find them. No file change. |
| PASS | Antigravity second turn | Separate explicit approval, fresh session, fully qualified tool names. [Native result](evidence/c13/antigravity-proof.png) matched the blinded error broken_52ba1e80 at Probe.ino:1:16, arduino:avr:uno and Servo 1.3.0. Verified the marked pinMode edit on disk, Crystal's Compile approval dialog, user approval and Verified output (558 bytes, 9 bytes RAM). Native edit review left to the user. |
| NOT VERIFIED | Hardware | No identified physical board. No serial connection, Bluetooth substitution, flash or sensor measurements. |

## Scope

The independent read-only stdio check between Antigravity turns used the workspace's actual configured server. Its list event is separate from vendor activity. Only the live session result, on-disk change, authorization and workbench build count toward vendor acceptance. No server-side per-tool audit of all reads was available. One Claude and two Antigravity turns were consumed. Do not repeat. For future separately approved runs the second submission step requires --approved-second-agy in addition to --approved-turns.

Empty initialization used a disposable user-data directory, extension directory and LOCALAPPDATA. Only CLI binary and index files were copied initially. The separate CLI regression checks missing and truncated binaries with an intentionally incomplete archive and recovery with the verified binary. It also checks malformed inventories and an unavailable platform. This does not exercise every possible OS or network failure. Arduino IDE was not installed. The managed source installation was read only. M3 automatic injection remains experimental.

**PASS** · A second packaged desktop (PID 40924) started with a missing executable and an incomplete archive, displayed [repair guidance](evidence/c13/interrupted.png) for a truncated executable, then recognized the restored verified binary in the same window. The toolbar was enabled and the page-error listener reported no exceptions. This tests recovery after replacing the broken file. No automated reinstall over an unknown archive was attempted.

The [sanitized runtime ledger](evidence/c13/runtime.json) contains selected assertions, process IDs, activation records and MCP listing events. It excludes credentials and vendor transcripts. Screenshots were taken in disposable workspaces. Test-harness issues included an ambiguous Activity Bar selector, a screenshot timeout resolved using Electron capturePage, and an early check for the first randomized compiler error before Output painted. The later Output read confirmed the actual diagnostic before submission.

## Reproduce from the project root

Windows x64, Node 26.13.1, pinned local Code OSS pnpm dependencies, Git, Arduino CLI 1.6.1 and the original managed package and index cache are required. Private setup reads the candidate manifest. Its inventory check found Claude Code 2.1.358 and Antigravity 1.14.0 in the existing authorized test extensions directory.

```powershell
rtk proxy pwsh -NoProfile -File scripts/c13-verify.ps1 -Restore
. ./scripts/desktop-environment.ps1
Preserve-GitConfigForDesktop
rtk proxy node scripts/c13-interrupted.cjs
```

The verification script installs both pinned browser revisions in a project-only cache, launches all four binaries, checks the candidate inventory and runs every test. Omit -Restore to reuse the verified cache. For a separate clean reproduction use a fresh checkout with the pinned package directories staged and a new .crystal-local/c13 working directory. Preserve existing profiles and receipts.

```powershell
rtk proxy node scripts/c13-clean.cjs
git init -q .crystal-local/c13/SketchLab
rtk proxy node scripts/c13-desktop.cjs c-13
```

In a second terminal send one step at a time, for example `Set-Content .crystal-local/c13/step.txt open`. Check each result in the local desktop.log before proceeding. Use open, first, search, then run `rtk proxy node scripts/c13-deps.cjs` in that terminal. Continue with create, uno, bad, good, close. Relaunch and use reopen, snap, modify, diff, rollback, browser, prepare, close. The driver uses actual workbench controls and the loopback fixture. Only run against disposable files. Screenshots use fixed filenames, so preserve the original evidence.

For live acceptance grant-claude, grant-agy and browser-connect require user decisions. Restart with --live and the authorized environment for vendor preflight. Submission steps also require --approved-turns and explicit budget. Never resubmit a reserved turn. A live build needs separate vendor and Crystal approvals. No approval automation is included.
