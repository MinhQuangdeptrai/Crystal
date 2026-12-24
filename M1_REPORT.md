# Crystal M1 branding and foundation

**Verdict** PASS for all ten M1 foundation requirements on the packaged Windows x64 executable. [Machine checks](evidence/m1/checks.json) · [Live evidence and limits](evidence/m1/foundation.md). Taskbar appearance remains unverified. The unsigned development installer remains uninstalled.

## Approved identity

The three attached reference compositions were treated as visual assets. The supplied geometric C, lettering, and wordmark proportions inform the masters in [branding](branding/README.md). The requested tagline is in [the release identity](release/identity.json) and appears in the stacked lockup. Background, corner sparkles, and the concept label from the presentations were excluded from the marks.

| Surface or deliverable | Status | Evidence |
| --- | --- | --- |
| Vector masters and transparent PNG | PASS | Standalone, horizontal, and vertical assets are in [branding](branding/README.md). |
| Windows ICO sizes | PASS | The icon's original frames were decoded at 16, 24, 32, 48, 64, 128, and 256 px. Each retained transparency, the open C silhouette, and three distinguishable colored facets. [Native-size preview](evidence/m1/icon-grid.png) |
| Native application icons | PASS | The final Windows x64 executable's PE icon group contains byte-for-byte copies of all seven frames. The running workbench showed the C in the window chrome, and Explorer rendered it for the executable. [Extracted executable resource](evidence/m1/executable-icon.png) · [Explorer screenshot](evidence/m1/explorer-executable.jpg) |
| Window title and isolated profile | PASS | Actual workbench process titled `Welcome - fixture - Crystal`, launched from the x64 package with separate Crystal user-data and extensions paths and AppUserModelID `CrystalIDE.Crystal`. |
| About dialog | PASS | Actual About dialog displayed the horizontal lockup, Crystal 0.1 Alpha, the pinned upstream revision, and version 1.151.1. [Live screenshot](evidence/m1/about.jpg) |
| Welcome screen | PASS | The corrected header displays the entire stacked logo and tagline. The host's walkthrough says “Get started with Crystal.” [Live screenshot](evidence/m1/welcome.jpg) |
| Installer | PASS | Built the user setup and opened the real wizard. It showed the horizontal logo, the C window icon, and Crystal 0.1 Alpha. Preview exited before installation. [Installer screenshot](evidence/m1/installer-welcome.jpg) |
| Taskbar | PARTIAL | The running Windows package reports AppUserModelID `CrystalIDE.Crystal` and embeds the approved native icon. The shell's taskbar surface was unavailable to the window capture tool, so direct taskbar appearance remains unverified. |
| Foundation smoke | PASS | Crystal's CLI installed Claude Code 2.1.358, Antigravity 1.14.0, and EditorConfig 0.18.2 from the authorized cache. The editor saved a disposable fixture and applied its three-space EditorConfig rule. See the gate below for the current test coverage. |

## Final foundation gate

| # | Requirement | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Workspace Trust | PASS | The user trusted only `m1-runtime/fixture` through the UI. On relaunch Crystal Diagnostics reported one folder and `trusted: true`. Claude Code has its own separate folder prompt. |
| 2 | Editor, terminal, Git, Source Control and debugger | PASS | Saved a disposable file. Source Control listed five changes on `main` and displayed the saved comment in the working-tree diff. The Node debugger paused at entry on line 1, stepped to line 2, and printed `crystal-m1-smoke` in the integrated terminal on Continue. |
| 3 | Official Claude Code and Antigravity tasks | PASS | Claude Code 2.1.358 and Antigravity 1.14.0 each changed their own CommonJS export from `initial` to the requested value. Verified exact one-line diffs and the final files after restart. |
| 4 | Existing Claude gateway and shared MCP | PASS | The isolated Claude process connected to the configured gateway peer during the request. Each client independently initialized, discovered and called `crystal_m1.read_crystal_fixture` once. Both replies matched the same random value and three knowledge fields. The user approved the Claude MCP request. |
| 5 | Sessions across restart | PASS | Verified process replacement, workbench SQLite integrity, preserved layout values and both original transcripts. Each extension recalled its distinct marker on a new turn without the marker in the question. Claude prefixed the correct marker with `[N]`. Total usage was two submissions per extension. |
| 6 | Live Open VSX | PASS | Searched by exact extension ID in Crystal. The packaged CLI installed DavidAnson markdownlint 0.63.1 directly from the registry with signature verification successful. Opening Markdown activated the extension and emitted MD001. Uninstallation removed the package from the isolated profiles and the warning disappeared after restart. |
| 7 | Isolated data, settings, extensions and identifiers | PASS | A clean default Crystal launch created `%APPDATA%/Crystal/User` and `~/.crystal/extensions`, with installed VS Code settings hash unchanged. Separate test profiles held different settings and extension inventories. App ID, URI scheme, mutex and installer IDs differ from upstream. |
| 8 | Minimum first-party extension | PASS | `Crystal: Show Diagnostics` ran in the packaged extension host under Restricted Mode. The actual Output channel reported product, API version, URI scheme, workspace trust and extension presence. [Integration boundary](extensions/crystal-foundation/README.md) |
| 9 | Supported native layout | PASS | Toggled the secondary sidebar, split an open editor and restored both groups and the secondary sidebar in a new Crystal process. Vendor-specific session/view restoration is covered by row 5. |
| 10 | Notices and signed native files | PASS | Upstream license and notices match the pinned checkout byte-for-byte. ConPTY, OpenConsole and VC runtime match their original files and have valid Authenticode. The unchanged upstream Inno updater is unsigned. [Reproducible asset check](scripts/verify-foundation-assets.ps1) |

The initial direct registry installation returned “Signature verification was not executed.” The packaged workbench lacked the verifier it imports dynamically. The foundation overlay adds the Open VSX gallery and a verifier scoped to the published Open VSX signature and key format. Repeating the same install succeeded with `Success` and `Executed: true`. A separate test rejected an incorrect signature. The existing EXE, approved assets, native dependencies and installer were reused. [Open VSX CLI verification](https://github.com/eclipse-openvsx/openvsx/blob/main/cli/README.md) · [Foundation overlay](scripts/foundation-overlay.mjs) · [Sanitized observations](evidence/m1/foundation.md)

## Build and isolation

M1 uses a detached staging worktree at `.crystal-local/m1-code-oss` and preserves the M0 source submodule at `5333c1dd678257d8b3d71cbd683e0923ad2d3d0d`. The branded application output is `.crystal-local/VSCode-win32-x64/Crystal.exe`. Local profiles and disposable fixtures are under `.crystal-local/m1-runtime`. Upstream version compatibility remains 1.151.1. Crystal release identity is displayed separately.

The first package used the approved icon and completed its stage output. The last upstream metadata step attempted to update unrelated signed dependencies. The Crystal overlay preserves those native dependencies and their original signatures. Branding applies to Crystal-owned surfaces and the application executable. The subsequent package stage passed.

The final client refresh and repackaging passed in 204.61 seconds. SHA-256 of `Crystal.exe` is `39b14a08f09302266335aeec9de64754c48080336b2174a6ddc5e06f90ce1501`. The packaged `resources/app/LICENSE.txt` and `ThirdPartyNotices.txt` are byte-for-byte matches for the pinned upstream files. The executable also retains the upstream copyright notice.

The unsigned development installer is at `.crystal-local/m1-code-oss/.build/win32-x64/user-setup/CrystalSetup.exe`. It compiled successfully in 261.51 seconds. Its SHA-256 is `0ebd23e8632713bb1b85586857ba7cbed1682f1299eb872ea50db91fbf6cd693`. The build runner supplies the verified upstream SHA through Code - OSS's build environment so the worktree-based package and installer both carry their source revision.

Reproduce from the repository root with the verified M0 toolchain:

~~~powershell
pwsh -NoProfile -File branding/build.ps1 -Mode install
pwsh -NoProfile -File branding/build.ps1 -Mode package
pwsh -NoProfile -File branding/build.ps1 -Mode extensions
pwsh -NoProfile -File branding/build.ps1 -Mode launch
pwsh -NoProfile -File branding/build.ps1 -Mode installer
~~~

For a client-only branding change after the first package, `-Mode refresh` reuses staged extension bundles, rebuilds the desktop bundle, and repackages it. [M1 plan](M1_PLAN.md) · [M0 evidence](evidence/M0_FINAL.md)
