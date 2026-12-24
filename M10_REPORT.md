# Crystal 0.3 Alpha · M10 A–F

## c-21 Explorer placement

Moved the native Explorer container to the secondary sidebar by default. Explicit user placements and reversed sidebar settings can differ. The ARTEX window was updated through Move To > Secondary Side Bar. The packaged check (node scripts/explorer-right.cjs c-21) found demo.js on the right, opened it in the center and retained Chat on the left. Explorer began at x=1145 before restart and x=1148 after restart. Desktop navigation, sidebar audit, all 52 tests and 2,884 file hashes passed. Prior agent and release limitations remain.

## c-20 composer dismissal

The launch handler closes its own panel only after a successful local handoff. Pending launch locks draft editing. A failed command leaves the composer open. Verified with node scripts/m10-vendors.cjs c-20 --composer using a separate profile and empty drafts. Enter opened Claude Code, then a fresh New chat launched Antigravity by button. Both times the originating tab detached and the official title appeared. No paid prompts. All 52 tests, sidebar audit and 2,884 payload hashes passed. Desktop CLI launch and cross-folder flow were not retested.

## c-19 project trust picker · PARTIAL

The Projects picker uses Open and Trust. Choosing a new project from the composer uses Select and Trust. Both specify that code may run in the project and its subfolders. Only the directory returned by the picker goes to Code OSS workspace trust. Drive roots, remote URIs and multiple selections are rejected. Trust is stored at selection time. Revoke through Workspaces > Manage Workspace Trust in the command palette. File > Open Folder retains native trust handling. The restricted banner defaults to never, leaving explicit user overrides intact. Restricted sidebar navigation still indicates Restricted Mode. Workspace trust does not grant agent permissions, enable automatic edits or share Brain data.

Verified 2,884 files, 51 existing tests and the sidebar audit on c-19. The additional trust-picker.test.cjs contract test passed with stand-in services for cancellation, unsupported paths, exact selection and repeat selection. The initial in-profile fixture appeared trusted. Running node scripts/trust-desktop.cjs c-19 against a separate temporary folder with trust enabled verified the restricted indicator, hidden banner and single-directory picker button. The test intercepted Electron's dialog and returned cancellation. No real trust decision was made. Actual persistence after selecting and reopening a new folder remains NOT VERIFIED. With the owner's consent, select a disposable folder and reopen it in the same profile to verify persistence, then check revocation. Prior vendor limitations remain.

## c-18 composer fix

The previous composer only bound Ctrl+Enter. Launching without a directory stopped at the project picker. Plain Enter now shares the button action and an empty local window can launch either official view directly. Shift+Enter inserts a newline. IME composition and key repeat do not launch. Selecting a different project explicitly still switches workspaces. Draft text is copied for manual paste and send.

Verified 2,884 files with `node scripts/m7-release.mjs verify c-18`. The 50 previous tests and sidebar audit passed. With CRYSTAL_TEST_EXTENSION pointing at c-18, `node --test scripts/chat-launch.test.cjs` separately verified typed draft dispatch, double Enter protection, IME, Shift+Enter and the button in Chromium. `node scripts/m10-vendors.cjs c-18 --composer` exercised Enter for Claude Code and a click for Antigravity in an empty packaged window. Both native titles appeared and activation started without a host activation failure. Desktop launches used empty drafts to avoid replacing clipboard contents. No paid requests or authentication checks. The following screenshots and broader results remain specific to c-17.

## c-17 baseline

Private unsigned Windows x64 portable candidate **c-17**. Overall **PARTIAL**. [Candidate hashes](release/current-candidate.json) · [Previous c-13](release/c13.json).

| Scope | Result | Evidence |
| --- | --- | --- |
| A. Centered starting screen | PASS for layout | [Dark](evidence/m10/chat.png), [light](evidence/m10/Light.png), [high contrast](evidence/m10/contrast.png). The prototype became the shipped webview. Final user visual acceptance remains open. |
| B. Navigation | PASS for exercised paths | [Desktop](evidence/m10/desktop.txt) shows 260 CSS px sidebar at 1376 × 864. Activity and status bars hide in Chat, reappear in Code and Arduino. Alt reveals the menu. Search and Escape tested. Native editor tabs remain visible for switching and closing work. |
| C. Agents and sessions | PARTIAL | [Official titles and activation starts](evidence/m10/vendors.txt). Claude Code 2.1.358 and Antigravity 1.14.0 installed from hash-pinned local VSIX in separate 0.3 storage. [Headless sidebar](evidence/m10/sidebar.txt) read 15 real Claude fixture rows and the Antigravity CLI list. Tested collapse, search, nested rows, recents and resume dispatch at 240/300/410 px. Antigravity project linking stays explicit. |
| D. Workspace switching | PASS for navigation | Code and return with draft retained, [Arduino empty state](evidence/m10/arduino.png), Chat return button and [Browser beside](evidence/m10/browser.png). Ctrl+Alt+1/2/3 select Chat/Code/Arduino. No physical hardware, firmware upload or model-driven browser operation tested here. |
| E. Changes and Brain | PARTIAL | Review opens a 292 px secondary sidebar. More exposes Brain, review, snapshots, extensions, CLI edit mode, Explorer, browser agents and vendor history. Component checks cover snapshot action dispatch and hiding after trust loss. Host harness with real worker and disk checks stale selection, diff arguments, rollback and inverse restore. Trusted desktop end-to-end verification of the new controls remains open. |
| F. Regression and packaging | PASS for portable candidate | [50 passed, zero skipped](evidence/m10/tests.txt). [2,884 hashes verified](evidence/m10/integrity.txt). Eleven changed or added paths relative to c-13. No removed files. The executable, private SDK, dependencies and notices retain their original bytes. |

## Boundaries and findings

- The centered editor drafts text. Copy & open writes to the clipboard, then the user pastes and sends in the official client. Ctrl+Enter follows the same handoff. No paid turns, login actions or permission changes. Existing 0.2 profiles and project links were not migrated.
- The isolated Antigravity renderer logged a command listing endpoint error after opening. Native title visibility and host activation do not establish authentication, functional commands or session continuity. The workbench also logged "No default agent contributed" with built-in chat disabled. No uncaught page errors in the three layout runs. Live model use, authenticated resume after restart and hardware remain NOT VERIFIED.
- A snapshot covers the latest retained disk batch, possibly including manual edits. Multi-file Review opens the timeline. Rollback targets the displayed batch, subject to the existing dirty-file, scope and content checks. Counts use bounded line comparison and may be omitted. Reverting a batch creates another snapshot. Keep external backups.
- Early c-14 Foundation activation failed on a misplaced worker condition. c-15 sidebar updates referenced an out-of-scope variable. Both were corrected. c-16 exposed an obsolete snapshot display on trust loss during review. c-17 clears it before rendering restricted navigation. Intermediate packages are excluded from acceptance.
- The scoped Code OSS overlay in scripts/m10-stage.mjs validates the c-13 inventory, matches unique layout anchors and regenerates the upstream workbench checksum. Revalidate on upstream changes. No vendor patch, installer or public distribution. M3 automatic context remains experimental. Use explicit MCP or reviewed manual attachment. Signing and distribution rights remain open.

## Reproduction from D:\Crystal with the local c-13 payload and pinned tools

Use an unused stage number for a rebuild, for example `node scripts/m10-stage.mjs c-18`. The commands below target the recorded candidate. The two desktop scripts open isolated windows. The vendor check requires the authorized VSIX cache.

```powershell
$env:PLAYWRIGHT_BROWSERS_PATH = "$PWD\.crystal-local\c13\browsers"
$env:PLAYWRIGHT_SKIP_BROWSER_GC = '1'
$env:CRYSTAL_TEST_EXTENSION = (Resolve-Path .crystal-local/m7/package-c-17/resources/app/extensions/crystal-foundation).Path
node scripts/m7-release.mjs verify c-17
node --test scripts/*.test.cjs
node scripts/sidebar-audit.cjs c-17
. ./scripts/desktop-environment.ps1
Preserve-GitConfigForDesktop
node scripts/m10-desktop.cjs c-17
node scripts/m10-vendors.cjs c-17
```

For a separate authorized private installation, run `pwsh -NoProfile -File scripts/crystal-private-setup.ps1` with the approved VSIX cache. It leaves installed versions in place. The portable folder must remain together.
