# Crystal M0 audit

- **Verdict** HOLD
- **Target** Crystal 0.1 Alpha for Windows x64
- **Audit date** 2026-12-24

The Visual Studio 2026 x64 toolchain passed verification. The frozen install and both compile steps passed on the pinned Code - OSS source. The actual Windows desktop launched, saved a fixture file, and reopened the same workspace. Both official extensions and the EditorConfig control installed into the isolated profile. Workspace Trust approval for the disposable fixture is pending.

## M0 completion criteria

| Requirement | Status | Evidence |
| --- | --- | --- |
| Isolated workspace exists | PASS | `D:\Crystal` initialized as the Crystal Git repository with a separate source submodule. |
| Stable upstream revision is pinned | PASS | Code - OSS tag `1.151.1` at `5333c1dd678257d8b3d71cbd683e0923ad2d3d0d`. |
| All required project documents exist | PASS | [AGENTS](AGENTS.md), [Architecture](ARCHITECTURE.md), [Roadmap](ROADMAP.md), [Test plan](TEST_PLAN.md), [Tasks](TASKS.md), [Handoff](HANDOFF.md), and [Master prompt](MASTER_PROMPT.md). |
| Build prerequisites verified | PASS | Visual Studio Build Tools 18.13.2 with MSVC 14.52.37025, Windows SDK 10.0.26100.0, required Spectre libraries, pinned Node and pnpm, Python 3.14.10, and node-gyp 12.4.0 were verified. |
| Baseline build and desktop startup | PASS | Frozen install, client compile, bundled Copilot compile, and actual isolated desktop launch succeeded on the unchanged source. T01's terminal and Source Control checks are separate. |
| Official extension compatibility investigated | PARTIAL | Both official packages and the EditorConfig control installed. Activation and real requests await Workspace Trust approval. |
| Integration capabilities and limitations documented | PASS | Runtime evidence and documentation-based findings are distinguished in the matrix below and in [Architecture](ARCHITECTURE.md). |
| Architecture and roadmap reflect evidence | PASS | The stable pin, current blocker, authorized distribution candidate, testable proposals, and release gates are documented. |

## Mandatory compatibility checks

| # | Check | Status | Result |
| --- | --- | --- | --- |
| 1 | Build and start Code - OSS on this machine | PASS | Frozen install and both compile tasks exited 0. The first desktop window appeared in 6.59 seconds, a fixture edit was saved, and the workspace reopened after a full restart. |
| 2 | Install and activate official Claude Code | PARTIAL | `anthropic.claude-code@2.1.358` installed and listed in the isolated profile. Activation remains unverified. |
| 3 | Install and activate official Google Antigravity | PARTIAL | `google.google-antigravity@1.14.0` installed and listed in the isolated profile. Activation remains unverified. |
| 4 | Execute real tasks in both extensions | NOT VERIFIED | Pending startup, installation, activation, and supported auth flows. |
| 5 | Connect both extensions to a shared local MCP server | NOT VERIFIED | Vendor documentation describes MCP at the product level. Exact extension configuration, supported transports, and successful calls still need a probe in each extension. |
| 6 | Reuse the existing Claude gateway safely | NOT VERIFIED | Anthropic documents environment variables and credential helpers. The test needs a running extension and a real routed request, with existing credentials and settings preserved. |
| 7 | Arrange both views for vibe coding using supported mechanisms | PARTIAL | Native workbench view movement is documented. Public manifests contribute Claude sidebars and an Antigravity sidebar. Placement and persistence need runtime testing. |
| 8 | Inventory public session, context, permission and orchestration surfaces | PARTIAL | Vendor UI and declared commands cover parts of session control, focus, contextual input, and review. Public API behavior, cross-agent orchestration, and programmatic state visibility remain open. |

### Distribution and integration findings

- Microsoft excludes Code - OSS forks from accessing Visual Studio Marketplace. Both usable audit candidates came from verified Open VSX namespaces. Audit each vendor's terms and the exact package contents before bundling extensions or making support claims. Anthropic's package points to its legal agreements. Google's listed package license file has an MIT heading and Microsoft copyright. That file alone leaves the scope of Google service and bundled component terms unresolved. [Microsoft Marketplace FAQ](https://code.visualstudio.com/docs/supporting/faq) · [Anthropic's Open VSX metadata](https://open-vsx.org/api/Anthropic/claude-code/win32-x64/2.1.358) · [Google's Open VSX metadata](https://open-vsx.org/api/Google/google-antigravity/1.14.0) · [Anthropic legal terms](https://code.claude.com/docs/en/legal-and-compliance)
- Claude Code documents conversation history, contextual mentions, and inline diff or plan review. Its published manifest contributes sidebar and session views, with commands such as `claude-vscode.sessionList.resume` and `claude-vscode.reviewSessionChanges`. Google documents sign-in, chat context, and change review in its VS Code extension. Its manifest exposes panel focus and inline diff accept/reject commands. Treat manifest command IDs as leads for a supported runtime probe and consult the vendor docs before depending on them. [Claude Code VS Code guide](https://code.claude.com/docs/en/vs-code) · [Google Antigravity VS Code guide](https://antigravity.google/docs/ide/extensions/vscode/)
- The shared MCP and Crystal Manager designs depend on the runtime probes. Exercise both extensions independently and confirm they can call the same tools within the same workspace. If the official extensions prove unusable on Code - OSS, evaluate a temporary Crystal extension prototype in an isolated profile on supported Microsoft VS Code, subject to the exact publisher terms and integration limits. Keep the standalone decision pending review. [Claude Code MCP](https://code.claude.com/docs/en/mcp) · [Claude gateway configuration](https://code.claude.com/docs/en/llm-gateway-rollout) · [Google Antigravity MCP](https://antigravity.google/docs/mcp/) · [VS Code view placement](https://code.visualstudio.com/docs/configure/custom-layout)

## Gate to resume

Approve Workspace Trust for the isolated disposable fixture, then finish the T01 terminal and Source Control checks and run extension activation, real-agent, shared MCP, gateway, and layout probes. The disposable MCP probe passed a local protocol test. Live results are tracked in [remediation evidence](evidence/M0_REMEDIATION.md).

Keep M0 open until its critical compatibility gates are satisfied. [Upstream Windows prerequisites](https://github.com/microsoft/vscode/wiki/How-to-Contribute#prerequisites) · [Reproduction steps and logs](evidence/M0.md) · [Handoff](HANDOFF.md)
