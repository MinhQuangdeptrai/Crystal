# Crystal Foundation

Run **Crystal: Show Diagnostics** in the Command Palette. The output reports the product and API version, URI scheme, workspace trust and folder count, and extension installation and activation as observed through the public VS Code API. The command works in Restricted Mode and does not read workspace files, change trust, activate vendors, read settings or credentials, make network requests, or start processes. Installation and activation describe the local extension host. Vendor account and provider readiness require a separate runtime check.

The built-in extension also provides [Crystal Brain](BRAIN.md). Its trusted local indexing worker is separate from diagnostics. Claude Code and Antigravity own their sessions, authentication, tools and approvals.

## Switching workspaces

Click **Developer Mode** or **Vibe Mode** in the status bar to switch. The Command Palette also offers **Crystal: Switch Workspace Mode** and direct commands for either mode. A new workspace starts in Developer Mode.

- **Vibe Mode** opens the Crystal activity bar view and, with a trusted workspace and the supported Claude extension, its native secondary sidebar. Select **Antigravity** to open its primary view alongside Claude. Click the Crystal activity bar icon to return. **Claude sessions** and **Antigravity conversations** open native navigation. If the vendor is still loading, use its own history control.
- **Project** provides recent workspaces, file navigation, Project Brain, manual context preview and agent configuration. **Context Inspector** shares the Brain panel's live local state. Installed and Active describe the extension host. Neither establishes authentication or model use.
- **Review and run** opens Source Control, a Git diff for a changed active file, preview and the integrated terminal. Markdown opens beside the editor. Other files use the built-in browser's URL prompt in a trusted workspace. Start any development server yourself and enter only a trusted URL. Vendor decisions remain in their native interfaces.
- **Developer Mode** opens Explorer and hides the secondary sidebar. Use the built-in layout controls to reopen it. Open editors and terminals remain in the workbench. Switching modes never changes vendor grants.

Crystal saves the mode and editor group geometry per workspace. Layouts with a different number of groups leave the current groups in place to protect open work. Native workbench state owns view placement, widths and tabs. A customized sidebar may need manual adjustment. Returning to Vibe restores the Crystal navigation surface when it was visible at shutdown. Use **Crystal: Vibe Mode** to refocus it.

Prefer read-only MCP or the explicit clipboard workflow in [the Brain guide](BRAIN.md). Automatic hooks are experimental.
