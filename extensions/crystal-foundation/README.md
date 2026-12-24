# Crystal Foundation

Run **Crystal: Show Diagnostics** in the Command Palette. The output reports the product and API version, URI scheme, workspace trust and folder count, and extension installation and activation as observed through the public VS Code API. The command works in Restricted Mode and does not read workspace files, change trust, activate vendors, read settings or credentials, make network requests, or start processes. Installation and activation describe the local extension host. Vendor account and provider readiness require a separate runtime check.

The built-in extension also provides [Crystal Brain](BRAIN.md). Its trusted local indexing worker is separate from the diagnostics command. Code - OSS owns editor and workbench state. Claude Code and Antigravity own their sessions, authentication, tools and approvals. Later Crystal features can add independently testable modules behind this extension boundary.
