# Crystal

For the current Windows private preview see [Crystal 0.3 Alpha](M10_REPORT.md) and the [candidate manifest](release/current-candidate.json). The older RC1 and c-13 packages remain separate.

Crystal is a Windows x64 AI-native IDE project based on Microsoft Code - OSS. Its first release is planned as **Crystal 0.1 Alpha**, with **Crystal.exe** as the Windows executable.

**Crystal Brain** retains local project knowledge across sessions. **Crystal MCP** gives authorized agents access to that knowledge. **Crystal Manager** remains planned. The current workbench uses official agent views and vendor-owned sessions.

Development takes place in `D:\Crystal`. The pinned upstream is a Git submodule at `upstream/code-oss`. After cloning the Crystal repository, initialize the upstream with:

```powershell
git submodule update --init --recursive
git submodule status
```

Use the status bar or **Crystal: Switch Workspace Mode** to switch between Developer and Vibe modes. [Workspace guide](extensions/crystal-foundation/README.md) · [Brain and manual attachment](extensions/crystal-foundation/BRAIN.md) · [M2 evidence](M2_REPORT.md) · [M3 limitations](M3_REPORT.md) · [M4 results](M4_REPORT.md)

M0 passed on the pinned Windows x64 baseline. The updated first-party extension is staged in the existing Crystal package. The M1 installer predates this work. M3 remains PARTIAL. Automatic hooks are experimental. Features remain frozen. [Crystal 0.1 Alpha RC1](RELEASE_NOTES.md) is an unsigned Windows x64 development build. [Final verification](FINAL_REPORT.md) · [Install](INSTALLATION.md) · [Build](BUILD_RC1.md) · [Known issues](KNOWN_ISSUES.md). Public distribution remains on hold.

[Brand assets](branding/README.md) · [M1 live verification](M1_REPORT.md) · [M1 plan](M1_PLAN.md) · [M0 audit](M0_REPORT.md) · [Architecture](ARCHITECTURE.md) · [Roadmap](ROADMAP.md) · [Test plan](TEST_PLAN.md) · [Task board](TASKS.md) · [Handoff](HANDOFF.md)
