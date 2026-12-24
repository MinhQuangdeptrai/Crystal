# Crystal M0 audit

- **Verdict** HOLD
- **Target** Crystal 0.1 Alpha for Windows x64
- **Audit date** 2026-12-24

The Crystal workspace and documentation are in place, the stable Code - OSS source is pinned, and both official agent extension packages are available through verified Open VSX namespaces. The baseline install reached upstream's Windows C/C++ prerequisite check and exited with code 1. The host has no detected supported Visual Studio C++ Build Tools or Windows SDK. Compilation and the critical runtime probes remain open.

## M0 completion criteria

| Requirement | Status | Evidence |
| --- | --- | --- |
| Isolated workspace exists | PASS | `D:\Crystal` initialized as the Crystal Git repository with a separate source submodule. |
| Stable upstream revision is pinned | PASS | Code - OSS tag `1.151.1` at `5333c1dd678257d8b3d71cbd683e0923ad2d3d0d`. |
| All required project documents exist | PASS | [AGENTS](AGENTS.md), [Architecture](ARCHITECTURE.md), [Roadmap](ROADMAP.md), [Test plan](TEST_PLAN.md), [Tasks](TASKS.md), [Handoff](HANDOFF.md), and [Master prompt](MASTER_PROMPT.md). |
| Build prerequisites verified | FAIL | Workspace-local Node `24.22.3` and pnpm `12.26.0` work. Python `3.14.10` was located via uv, but native compilation remains untested. The C++ toolchain check fails. |
| Baseline build attempted | PASS | Ran the frozen dependency install on the unmodified source. It failed in preinstall before compilation. This row measures the attempt. |
| Official extension compatibility investigated | PARTIAL | Authorized candidate VSIX files acquired, registries and manifest versions checked, and publisher docs reviewed. Installation and activation require a runnable pinned build. |
| Integration capabilities and limitations documented | PASS | Runtime evidence and documentation-based findings are distinguished in the matrix below and in [Architecture](ARCHITECTURE.md). |
| Architecture and roadmap reflect evidence | PASS | The stable pin, current blocker, authorized distribution candidate, testable proposals, and release gates are documented. |

## Mandatory compatibility checks

| # | Check | Status | Result |
| --- | --- | --- | --- |
| 1 | Build and start Code - OSS on this machine | FAIL | The build stopped at dependency preinstall. No startup test ran. |
| 2 | Install and activate official Claude Code | PARTIAL | Verified Open VSX namespace and hash for `Anthropic.claude-code` `2.1.358` Windows x64. Declared engine `^1.94.0`. |
| 3 | Install and activate official Google Antigravity | PARTIAL | Verified Open VSX namespace and hash for `Google.google-antigravity` `1.14.0` universal. Declared engine `^1.80.0`. Google's VS Code setup guide lists version 1.90 or later. |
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

Remediation staged the Microsoft-signed Build Tools installer and its exact x64 component selection. The task runner rejected the administrator launch, so installation requires the user's elevated Windows session. The disposable MCP probe passed a local protocol test. Live gate results and remaining tests are tracked in [remediation evidence](evidence/M0_REMEDIATION.md).

Install supported Visual Studio Build Tools with the Windows x64 C++ workload and required SDK using an elevated setup. Re-run the frozen install and compile in order, then run the pinned startup, extension, shared MCP, gateway, layout, and public interface probes. Keep M0 open until its completion evidence and critical compatibility gates are satisfied. [Upstream Windows prerequisites](https://github.com/microsoft/vscode/wiki/How-to-Contribute#prerequisites) · [Reproduction steps and logs](evidence/M0.md) · [Handoff](HANDOFF.md)
