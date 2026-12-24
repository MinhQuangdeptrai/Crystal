# M7-A · Conversation sidebar

**PARTIAL · Visual approval pending** — Crystal 0.2 Alpha, Foundation 0.6.0. The prior command trees have been removed from Vibe Mode. The single sidebar uses a theme-aware WebviewView, Code OSS Codicons and native pickers. Review, Project Brain, Explorer, Browser, Extensions, Usage and bottom Settings open the existing workbench surfaces.

## Evidence

- The private Windows package at `.crystal-local/m7/package-c-4/Crystal.exe` matched all 2,865 inventory entries. SHA-256 of `.crystal-local/m7/payload-c-4.json` is `428bf4c83a15412c69037bd37cb3f8307063007fca11c1a4142cf9bb2a5cf881`. This is a local development package. No installer was rebuilt.
- 28 of 28 Node tests passed. The headless component audit loaded the packaged HTML, JS and font with a test message bridge and 15 real Claude sessions in the isolated fixture. Nesting, expansion, collapse, recents, search, resume message dispatch and overflow checks at 240, 300 and 410 px passed. No desktop launch, paid request, visual inspection or user approval occurred.
- The installed Antigravity CLI returned parseable history. No real conversation was assigned to a project during testing. Titles, paths and conversation IDs from history are excluded from test output.
- The private setup helper accepts c-3 and c-4. Provisioning on c-4 has not been run. Public release remains on hold for rights and signing, including review of SDK terms. M3 automatic context delivery remains experimental.

## Supported boundaries

Trusted local folders seen by Crystal are remembered in the profile. A multi-root folder opens individually for a targeted conversation. New conversation chooses the folder and provider and invokes the official extension. The provider buttons open native history. Refresh after a new session has been saved.

[Claude session metadata](https://platform.claude.com/cookbook/claude-agent-sdk-05-building-a-session-browser) comes from SDK 0.3.358, scoped to exact cwd with worktrees excluded. Rename and archive use its mutation APIs. [Antigravity CLI history](https://antigravity.google/docs/cli/conversations/) supplies IDs, titles and times without project ownership. Select the link icon on a folder to explicitly associate an existing CLI conversation. Local aliases and links persist in the Crystal profile. Unlinking leaves vendor data intact. No assumption is made that extension-only history appears in the CLI.

Row activation targets the official CLI inside an editor terminal via [Claude resume](https://code.claude.com/docs/en/how-claude-code-works) or Antigravity's conversation flag. Expected Windows binaries are `~/.local/bin/claude.exe` and `%LOCALAPPDATA%/agy/bin/agy.exe`. The native picker is the fallback for missing executables. The active highlight is limited to tracked CLI terminals. No supported exact-ID dispatch into both extension panels or reliable active chat signal was established. CLI and extension accounts may differ. No private session stores are parsed.

## Repeat checks

Run from the repository with a fresh stage number for a new package. Copy both files in `scripts/sidebar-sdk` to the private staging directory `.crystal-local/m7/sidebar-sdk` before npm ci. Never overwrite a verified stage.

```powershell
rtk proxy npm ci --prefix .crystal-local/m7/sidebar-sdk --ignore-scripts --omit=optional --legacy-peer-deps --no-audit --no-fund
rtk proxy node scripts/m7-stage.mjs c-5 --private-sidebar
rtk proxy node scripts/m7-release.mjs verify c-5
rtk proxy node --test scripts/*.test.cjs
rtk proxy node scripts/sidebar-audit.cjs c-5
```

## Desktop gate

Once visible windows are permitted, open c-4 against the isolated authenticated profile. Verify two real project switches, both native new-conversation flows without sending prompts, explicit Antigravity linking, correct identity on resume, active highlighting, reversible rename on disposable history, restart persistence, mode switching and footer shortcuts. Compare against the user's reference and obtain explicit visual approval of the working sidebar. Keep M7-A open until then.
