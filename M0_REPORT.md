# Crystal M0 audit

- **Verdict** GO for M1 review
- **Target** Crystal 0.1 Alpha for Windows x64
- **Audit date** 2026-12-24

All critical M0 gates passed on the existing pinned Windows x64 Code - OSS build. Both official extensions executed real edits, retrieved the same persistent MCP record, and recalled their original conversation markers after a full process restart. The customized layout, Source Control, terminal, and EditorConfig all passed verification. Claude used the existing gateway. Its initially paused MCP call completed through the restored vendor session without the audit operator accepting a billing commitment. The restored session still showed Auto, so manual approval behavior and future classifier billing compatibility remain unverified. [Final evidence](evidence/M0_FINAL.md)

## M0 completion criteria

| Requirement | Status | Evidence |
| --- | --- | --- |
| Isolated workspace exists | PASS | `D:\Crystal` initialized as the Crystal Git repository with a separate source submodule. |
| Stable upstream revision is pinned | PASS | Code - OSS tag `1.151.1` at `5333c1dd678257d8b3d71cbd683e0923ad2d3d0d`. |
| All required project documents exist | PASS | [AGENTS](AGENTS.md), [Architecture](ARCHITECTURE.md), [Roadmap](ROADMAP.md), [Test plan](TEST_PLAN.md), [Tasks](TASKS.md), [Handoff](HANDOFF.md), and [Master prompt](MASTER_PROMPT.md). |
| Build prerequisites verified | PASS | Visual Studio Build Tools 18.13.2 with MSVC 14.52.37025, Windows SDK 10.0.26100.0, required Spectre libraries, pinned Node and pnpm, Python 3.14.10, and node-gyp 12.4.0 were verified. |
| Baseline build and desktop startup | PASS | Frozen install, client compile, bundled Copilot compile, and actual isolated desktop launch succeeded on the unchanged source. T01's terminal and Source Control checks are separate. |
| Official extension compatibility investigated | PASS | Both official packages activated and completed real tasks and MCP calls. Both conversations resumed and returned their markers after restart. EditorConfig applied three-space indentation to the fixture. |
| Integration capabilities and limitations documented | PASS | Runtime evidence and documentation-based findings are distinguished in the matrix below and in [Architecture](ARCHITECTURE.md). |
| Architecture and roadmap reflect evidence | PASS | The stable pin, current blocker, authorized distribution candidate, testable proposals, and release gates are documented. |

## Mandatory compatibility checks

| # | Check | Status | Result |
| --- | --- | --- | --- |
| 1 | Build and start Code - OSS on this machine | PASS | Frozen install and both compile tasks exited 0. The first desktop window appeared in 6.59 seconds, a fixture edit was saved, and the workspace reopened after a full restart. |
| 2 | Install and activate official Claude Code | PASS | `anthropic.claude-code@2.1.358` installed, appears in extension-host activation logs, and opened an interactive session. |
| 3 | Install and activate official Google Antigravity | PASS | `google.google-antigravity@1.14.0` installed, appears in extension-host activation logs, and presented a functioning authenticated session. |
| 4 | Execute real tasks in both extensions | PASS | Both inspected their assigned source file and changed only the requested return value. Both resumed the original conversation after a complete restart and returned their exact markers without being given them again. |
| 5 | Connect both extensions to a shared local MCP server | PASS | Both initialized and independently called the same read-only probe over stdio. Both returned the exact verification value, decision ID, and summary from the same persistent record. |
| 6 | Reuse the existing Claude gateway safely | PASS | The vendor UI attributed the request to the configured gateway. During the model request, the isolated Claude process matched an established connection to that gateway in 8 of 8 samples. |
| 7 | Arrange both views for vibe coding using supported mechanisms | PASS | After a full process restart, Claude Sessions remained in the primary sidebar, Claude Chat remained in the editor, and Antigravity remained in the secondary sidebar. Editor, terminal, and Source Control were accessible. |
| 8 | Inventory public session, context, permission and orchestration surfaces | PASS | Tested native session creation and restoration, contextual file edits, vendor permission UI, native view movement, and documented project MCP. These tests cover supported user-facing interaction. Cross-agent orchestration API discovery is later product work. |

### Distribution and integration findings

- Microsoft excludes Code - OSS forks from accessing Visual Studio Marketplace. Both usable audit candidates came from verified Open VSX namespaces. Audit each vendor's terms and the exact package contents before bundling extensions or making support claims. Anthropic's package points to its legal agreements. Google's listed package license file has an MIT heading and Microsoft copyright. That file alone leaves the scope of Google service and bundled component terms unresolved. [Microsoft Marketplace FAQ](https://code.visualstudio.com/docs/supporting/faq) · [Anthropic's Open VSX metadata](https://open-vsx.org/api/Anthropic/claude-code/win32-x64/2.1.358) · [Google's Open VSX metadata](https://open-vsx.org/api/Google/google-antigravity/1.14.0) · [Anthropic legal terms](https://code.claude.com/docs/en/legal-and-compliance)
- Claude Code documents conversation history, contextual mentions, and inline diff or plan review. Its published manifest contributes sidebar and session views, with commands such as `claude-vscode.sessionList.resume` and `claude-vscode.reviewSessionChanges`. Google documents sign-in, chat context, and change review in its VS Code extension. Its manifest exposes panel focus and inline diff accept/reject commands. Treat manifest command IDs as leads for a supported runtime probe and consult the vendor docs before depending on them. [Claude Code VS Code guide](https://code.claude.com/docs/en/vs-code) · [Google Antigravity VS Code guide](https://antigravity.google/docs/ide/extensions/vscode/)
- The shared MCP and Crystal Manager designs depend on the runtime probes. Exercise both extensions independently and confirm they can call the same tools within the same workspace. If the official extensions prove unusable on Code - OSS, evaluate a temporary Crystal extension prototype in an isolated profile on supported Microsoft VS Code, subject to the exact publisher terms and integration limits. Keep the standalone decision pending review. [Claude Code MCP](https://code.claude.com/docs/en/mcp) · [Claude gateway configuration](https://code.claude.com/docs/en/llm-gateway-rollout) · [Google Antigravity MCP](https://antigravity.google/docs/mcp/) · [VS Code view placement](https://code.visualstudio.com/docs/configure/custom-layout)

## Review

The [M1 execution plan](M1_PLAN.md) is ready for review. M1 implementation is pending that review. The [final evidence](evidence/M0_FINAL.md) records the T01–T07 results. [Reproduction steps and logs](evidence/M0.md) · [Handoff](HANDOFF.md)
