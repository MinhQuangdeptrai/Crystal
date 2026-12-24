# Installing Crystal 0.1 Alpha RC1

**Unsigned Windows x64 development installer.** Use a dedicated test account or disposable environment. Keep backups. Obtain the installer and approved digest through a trusted channel. Do not bypass Windows protections or organizational policy. This is a per-user build. It retains Crystal's existing user installation ID, so an existing Crystal installation can be updated in place.

1. Compare the file with [the artifact manifest](release/rc1.json) using PowerShell.

   ```powershell
   Get-FileHash -Algorithm SHA256 .\Crystal-0.1-Alpha-RC1-win32-x64-user-UNSIGNED.exe
   Get-AuthenticodeSignature .\Crystal-0.1-Alpha-RC1-win32-x64-user-UNSIGNED.exe
   ```

   Expected SHA-256 is `d7147c882347803c9fba0bddc96242fe92ce4a419b424b63c129a30e4063c948`. The installer reports NotSigned. A hash alone does not establish publisher identity.
2. Close Crystal. Choose a new, empty directory owned by the test account. Setup can remove existing program subdirectories during repair. Never select a source repository, VS Code directory, or a folder containing unrelated files. Leave file associations, shell integration and PATH unchecked for isolation.
3. Start Crystal.exe. Open a disposable project and decide whether to trust that folder. Keep unrelated parent folders untrusted. The [workspace guide](extensions/crystal-foundation/README.md) explains Vibe and Developer modes. Brain indexing requires a trusted local folder.
4. To repair the same build, close Crystal and run the same setup in the original program directory. To remove it, choose Crystal in Windows Installed apps and run its uninstaller. User profiles, extensions, project files and Brain data may remain. Review retained data before deleting anything.

## Optional official agents

Install agents separately under the applicable publisher terms. The RC1 installer contains neither official vendor VSIX. The tested versions were Claude Code 2.1.358 and Google Antigravity 1.14.0. Other versions require revalidation.

- In Extensions, search Open VSX by the exact publisher and extension IDs [anthropic.claude-code](https://open-vsx.org/extension/anthropic/claude-code) and [google.google-antigravity](https://open-vsx.org/extension/google/google-antigravity). Check the publisher, compatible Windows target and version. Use Install only for authorized packages. Stop if verification fails.
- For a separately authorized VSIX, verify publisher provenance and compare the file hash against the trusted distribution record before using **Extensions: Install from VSIX…**. The local file route does not establish a gallery signature check. Do not use it to work around a rejection. See the [upstream extension guide](https://code.visualstudio.com/docs/configure/extensions/extension-marketplace).
- Sign in using the official vendor interface. Retain any existing supported gateway configuration. Usage may incur charges. Do not put credentials in project files.
- Use **Crystal Brain: Configure Agent Context** to grant read-only MCP access for one folder and one vendor. Restart the vendor session after changing the grant. Ask explicitly for reviewed project knowledge and verify the cited evidence. Alternatively use **Crystal Brain: Preview Task Context for Manual Sharing**, inspect the complete payload, approve clipboard replacement only when safe, and paste into the chosen session yourself. No automatic submission occurs. If indexing is busy, wait for completion and retry the local lookup. Only repeat a paid task with approval.
