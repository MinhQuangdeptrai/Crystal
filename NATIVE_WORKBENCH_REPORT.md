# Crystal 0.2 Alpha · Native workbench

The private development build uses Crystal Foundation 0.5.1 and the approved Code - OSS Windows executable. The workbench replaces the Home marketing page with native Sessions and Project trees on the left. Review, Pending Permissions and Context Inspector are separate views in the secondary sidebar. The editor, official agent views, integrated browser and bottom panel use their existing native surfaces. Usage retains its dashboard with theme tokens, smaller controls and compact sections. Dark Modern and Light Modern use restrained Crystal focus accents. Other themes supply their normal colors.

## Private setup

Run the setup helper from the repository. It provisions both approved packages once, retains installed versions and launches Crystal if requested.

```powershell
rtk proxy pwsh -NoProfile -File scripts/crystal-private-setup.ps1 -Launch
```

The helper defaults to the unpacked native candidate and the previously acquired local VSIX directory. An authorized evaluator can specify both paths and a separate profile. Missing packages are checked against the M0 SHA-256 pins before the native CLI installs them. There are no proprietary packages in the candidate. Existing authentication, provider configuration and gallery signature policy are untouched. Installed extensions may still require the user to sign in. The Windows setup previously produced for M7 contains the earlier UI. [Supported extension installation](https://code.visualstudio.com/docs/configure/extensions/extension-marketplace)

## Session and review boundaries

- The Sessions tree is scoped to the open workspace and hands off to the official conversation pickers for search, resume and management. The extensions remain authoritative for identity, titles, activity, renaming and history. Crystal displays extension activation separately from account status. The pinned extension manifests expose picker commands, but no joint feed for title, state or last activity. The Antigravity ACP and SDK session stores have their own boundaries. A unified per-conversation list and a merged live status feed remain open. [Claude session management](https://code.claude.com/docs/en/how-claude-code-works) · [Antigravity for VS Code](https://antigravity.google/docs/ide/extensions/vscode/) · [Antigravity ACP](https://antigravity.google/docs/ide/extensions/acp/)
- Changed Files lists real Git changes in trusted repositories. Counts compare the working tree with HEAD where available. The native diff handles changed files. Git decisions remain available in Source Control, and agent accept or reject decisions remain in the official agent review UI. Pending Permissions links to those views. It cannot infer which approvals are pending.
- This turn does not authorize new paid requests. Previous RC1 and M7 native accept/reject evidence remains historical. Public distribution stays on hold pending signing and rights.

## Verification

The packaged evidence is in [the native workbench audit](evidence/native-workbench). For comparison, [the earlier Vibe layout](evidence/m7/home-1100.png) had a separate marketing editor. The native build removes it while keeping the Crystal mark and the source review controls in the same workbench.

| Gate | Result |
| --- | --- |
| Portable Windows candidate | PASS. All 2,811 files matched the staged inventory. The established RC1 checksum verifier also passed. |
| Provisioning, activation and real history | PASS for the tested profiles. The clean fixture installed both approved VSIXs. The authenticated test profile restored the actual Claude and Antigravity replies with zero new model requests. |
| Browser and resizing | PASS in the restored profile. The preview was visible at 1100×780, 1920×1080 and 2560×1600. Independent sash dragging remains unverified. |
| Review | PARTIAL. The native tree displayed the actual fixture file with +2 and −1 counts. The automation did not reliably open the diff from the new tree. Vendor acceptance and rejection were not repeated. |
| Themes and modes | PARTIAL. The packaged Dark Modern Usage dashboard followed its editor theme, and Vibe Mode was visible. Light and High Contrast rendering and a new Developer Mode round trip remain unverified. |

The final interactive checks stopped at the user's request. No test window remains open. The existing M7 installer and the RC1 candidate remain separate from this portable build. [Dark Usage](evidence/native-workbench/dark-modern.png) · [Changed files](evidence/native-workbench/review.png) · [Restored vendor replies](evidence/native-workbench/restored.png) · [Regression output](evidence/native-workbench/regression.txt)
