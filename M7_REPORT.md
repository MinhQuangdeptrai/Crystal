# Crystal 0.2 Alpha · M7 engineering report

**Closure at c-9**. User approved the actual sidebar and closed M7 for private use before M8. Verified 2,869 payload entries. Browser model use, provider metrics and remaining layout coverage stay PARTIAL in the backlog. The historical report below is retained.

**Verdict · PARTIAL.** The Windows development candidate implements Vibe-first onboarding, native agent workspaces, Usage and the Integrated Browser. User-controlled browser tools are available. Browser control through Claude Code or Antigravity, direct provider account metrics and the exact three-region arrangement for every vendor and window size have incomplete coverage. Public distribution remains on hold.

## Candidate

The M7 branch starts from `crystal-0.1-alpha-rc1` at 43cf81d. It uses the same pinned Code - OSS 1.151.1 executable and upstream notices. Foundation 0.5.0 carries the new product surfaces. The RC1 offline hash and receipt checker passed again. RC1 remains the stable evaluation baseline. ClaudeBase 2.0 was inspected read-only for its browser design.

The development installer is unsigned. The published filename and exact checksums are in [m7.json](release/m7.json) and [m7.sha256](release/m7.sha256). [Setup instructions and build recipe](M7_RELEASE.md) cover the installed and unpacked variants.

## M7-A · Workspace and onboarding

- Fresh empty windows default to Vibe. Crystal Home uses the approved mark, deep-dark colors and an adaptive card layout. Native pickers handle project location and recents. The local folder creator checks valid Windows names and refuses to replace existing folders.
- Vibe navigation has direct entries for projects, new sessions, vendor conversations, Brain, Context Inspector, Git, terminal, preview, Browser, Extensions, Usage and Settings. The existing per-workspace mode state and native layout controls remain authoritative. Previously configured workspaces retain their choices.
- Claude’s official editor is usable in the center. Antigravity stays in its contributed view and shares the primary sidebar by default on the test profile. The native **View: Move View** command lets the user arrange supported views. Exact automatic relocation and independent conversation grouping in Crystal remain unavailable. The vendor conversation pickers supply the fallback. Developer Mode restores the conventional Explorer layout.
- Local extension status separates **Unavailable**, **Restricted Mode**, **Installed** and **Active**. Sign-in remains in the official client. The installation action looks up the exact publisher ID or opens the native VSIX picker. No vendor packages are bundled.

[Onboarding evidence](evidence/m7/A.md) · [Installed fresh profiles](evidence/m7/installed-home.json) · [Project and Git receipt](evidence/m7/project.json)

## M7-B · Usage Center

Provider cards show account metrics as unavailable and link to vendor sources. A separate section shows completed local Crystal MCP calls and response bytes. History is bounded by the existing log, grouped by UTC day and vendor, and filtered by Crystal window or a selected project scope. A configurable local alert evaluates the current window’s count at refresh. No background provider polling, provider credentials or transcript reads are required.

The packaged dashboard was exercised with synthetic event rows. It refreshed only on request, separated current-window and retained history, excluded experimental hooks and displayed unreported provider metrics. The provider API credentials and response validation needed for live quota, balances, billing and token values were outside this authenticated test. Vendor guides remain the supported route. [Source matrix and evidence](evidence/m7/B.md)

## M7-C · Browser, live agents and restart

The pinned Integrated Browser supplies tabs, navigation, reload, site permissions, device emulation, Chromium Developer Tools and external open. Crystal opens the browser beside the active editor. The project preview entry accepts only explicitly entered HTTP or HTTPS loopback addresses. The app still allows ordinary user browsing through the native address bar. The test exercised sandbox and context isolation with Node integration disabled, two independently navigable tabs, back, forward, reload, emulation, browser tab restoration, DevTools opening, a viewport capture from the fixture and a real connection refusal. Dedicated Stop Loading and the external application launch were not verified. The Console and Network panes are supplied by Chromium DevTools. Their individual workflows were not fully exercised.

The native browser’s agent access relies on upstream chat/session context. Crystal keeps optional built-in agent browser tools disabled by default. The stable surface does not yield a scoped vendor browser session covering list, navigation, page reads, screenshots and click/fill as Crystal MCP tools. Use the native browser manually and share reviewed evidence through the official agent UI. Neither official vendor received browser access in this run. Automatic knowledge hooks remain experimental.

The user approved one paid request per agent. Each agent returned the exact marker from its separate disposable file. Both files retained their initial hashes. Claude’s native view attached the already open synthetic editor file and first tried a missing relative source before locating the requested fixture. The run used the supported existing vendor sessions. There were no automatic retries or preference changes. Antigravity initially shared the restored workbench with an expired preview server. After process replacement, both original responses were visible at once with the restored live preview, and no new model request was sent. [Claude](evidence/m7/live-claude.json) · [Antigravity](evidence/m7/live-antigravity.json) · [Restart](evidence/m7/restore.json) · [Installed browser](evidence/m7/installed-browser.json)

## Visual acceptance

| Scenario | Evidence and disposition |
| --- | --- |
| Fresh install and missing agents | PASS. [1100×780](evidence/m7/installed/home-1100.png), [1920×1080](evidence/m7/installed/home-1920.png), [2560×1600](evidence/m7/installed/home-2560.png). |
| Both official extensions and active conversations | PASS on the authorized fixture. [Both agents after restart](evidence/m7/restored.png). |
| Browser preview with an agent | PASS in the supported native arrangement. The restored browser and both prior model replies were visible. |
| Project Brain | PASS. [Trusted-project inspection](evidence/m7/installed/brain.png). |
| Usage with unavailable account metrics | PASS. [Dashboard](evidence/m7/usage.png). |
| Native Git review | PASS. The installed fixture showed the native diff and matched independent Git status. [Native diff](evidence/m7/installed/diff.png). |
| Developer Mode | PASS. [Developer screenshot](evidence/m7/installed/developer.png) and persisted mode checks. |
| Restart | PASS for the tested Vibe/Developer modes, browser tabs and original vendor responses. |

Window sizes are logical pixels at the Windows scale recorded in each receipt. Home buttons and horizontal overflow were checked at all three sizes. The restored agent workspace and browser were captured at [1100×780](evidence/m7/restored-1100.png), [1920×1080](evidence/m7/restored.png) and [2560×1600](evidence/m7/restored-2560.png). The narrow window truncates native tab titles and needs scrolling or collapsing a view when both sidebars, the terminal and several editor groups are open. A full ten-scenario by three-size sweep, independent accessibility audit and exact geometry across arbitrary native vendor customizations remain unverified. Initial automated Git and DevTools checks missed the native controls. Successful checks used the visible Source Control entry and the focused browser’s DevTools control.

## Regression and release decision

The M2, M3 and M4 suites and the new folder, dashboard and preview tests passed 25 of 25. The RC1 checksum checker still verifies the original release. Current installed tests recheck the workbench, extension presence, Git, Browser and the setup lifecycle. The live M7 model turns covered source reads and conversation restoration. RC1's broader paid edit, assertion, gateway and review evidence remains historical. M7 did not spend requests on a new full T01–T17 pass. [Regression output](evidence/m7/regression.txt)

[Three fresh installed launches](evidence/m7/performance.json) reached the workbench in 3.174–3.226 s and Crystal Home in 4.204–4.284 s. Sampled combined Electron working set peaked at 1,692 MiB. The final three samples averaged 0.014–0.015% summed CPU in each launch. These checks used the prior 10 s, 3 GiB and 10% budgets on the same host. Windows caches were uncontrolled, no project or vendor extension was open and shared pages may be counted more than once. This run does not measure indexing under load or provider latency.

The M7 setup uses distinct uninstall, profile, shell and App Paths identifiers. It leaves agent packages out and compares every installed application file with the candidate. See the [Windows setup receipts](evidence/m7/setup-install.json) and [removal](evidence/m7/setup-remove.json). The protected-state snapshot samples VS Code and Crystal 0.1 settings, extension indexes, the preserved installer and selected Windows registrations. Native dependency bytes match the approved RC1 inventory. Signing, distribution rights, live provider dashboards and additional browser-agent integration remain open before a broader release.
