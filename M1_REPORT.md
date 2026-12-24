# Crystal M1 branding and foundation

**Verdict** Branding build verified. Foundation smoke remains open.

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
| Foundation smoke | PARTIAL | Crystal's CLI installed and listed Claude Code 2.1.358, Antigravity 1.14.0, and EditorConfig 0.18.2 from the authorized cache. A UI save added the expected comment to the disposable source, and its status bar showed the fixture's three-space EditorConfig rule. The new isolated workbench requires user approval of Workspace Trust for live Git, terminal, debugger, and official-agent operation. |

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
