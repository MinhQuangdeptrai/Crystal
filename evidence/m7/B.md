# M7-B Usage Center evidence

The [Windows dashboard](usage.png) keeps provider availability separate from recent local Crystal MCP results. The [packaged receipt](b.json) uses synthetic log rows to verify refresh, filters, unavailable states and exclusion of experimental hook records. The fixture sent zero model requests and the dashboard did not request provider data.

| Field | Source |
| --- | --- |
| MCP calls | Completed Crystal MCP events with a reviewed result or an empty result in Foundation’s bounded JSONL log |
| Response bytes | Recorded size of the local response representation in those events |
| Current window | Ephemeral Crystal window identifier written only to new MCP events |
| History and project filter | Retained events grouped by UTC day and vendor, filtered against the chosen folder's current workspace, branch or worktree scope |
| Refresh and alerts | Local read timestamp and configurable threshold for completed window calls |
| Claude Code metrics | Account & usage in the official client where available. Anthropic organization usage APIs require separately eligible credentials. |
| Antigravity metrics | The official client or the Antigravity CLI /usage experience where available |
| Vilao balance and usage | Documented account and LLM usage APIs require a separately authorized personal access token with read scopes. |

Crystal does not request provider credentials. Provider tiles show availability and a route to the official documentation. Local metrics are bounded observations. The log can rotate and older events can lose coverage. Vendor sessions, token totals and billed balances stay unavailable in the dashboard.

[Claude Code commands](https://code.claude.com/docs/en/commands) · [Anthropic organization API](https://platform.claude.com/docs/en/manage-claude/admin-api) · [Antigravity usage](https://antigravity.google/docs/cli/commands/usage/) · [Vilao API Explorer](https://vilao.ai/docs/api-explorer)
