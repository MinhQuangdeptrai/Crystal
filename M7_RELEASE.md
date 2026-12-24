# Crystal 0.2 Alpha development candidate

Open `.crystal-local/m7/package-c/Crystal.exe` to run the unpacked candidate. Keep the accompanying files in that directory. The dedicated M7 profile and extension folder separate this test build from Crystal 0.1 Alpha. You can also use the per-user unsigned Windows x64 setup in `dist/m7`. Compare the installer with [the manifest](release/m7.json) and [the checksums](release/m7.sha256) before running it.

Choose a dedicated program directory. Leave PATH integration, file associations and optional shell entries unchecked for isolated evaluation. The installer contains the pinned engine and Crystal Foundation. Install official agent extensions separately through Open VSX or an authorized VSIX. Use the official views to authenticate and manage permissions.

In Vibe Mode, open **Crystal Home**, choose a project and start or resume a conversation through the native vendor UI. **Open Local Preview Beside** opens a running loopback address on the right. The app uses native tab and view controls for layout. Open **Browser: Developer Tools** for Chromium’s Console and Network tabs and its screenshot command menu. Share selected evidence manually after reviewing it. Use the status bar to switch to Developer Mode.

## Reproduce in the workspace

The M7 stager reads every candidate input from the original unpacked RC1 payload and checks it against the RC1 manifest. Reproduce in a dedicated copy of the workspace with the approved RC1 candidate and branded Inno compiler inputs from [the RC1 build guide](BUILD_RC1.md). Preserve the existing `.crystal-local/m7` and `dist/m7` receipts. Use empty output paths for a rerun. Keep the project’s native build toolchain pinned.

```powershell
rtk proxy node scripts/m7-stage.mjs c
rtk proxy node scripts/m7-release.mjs verify c
rtk proxy node scripts/m7-release.mjs build c
```

The builder compares the input and output inventories, uses the same compiler hash as RC1 and writes an isolated per-user identity. Setup preserves the RC1 PATH guard. The engine and executable metadata keep the pinned upstream compatibility version. The manifests record the actual bytes of this unsigned build. Inno timestamps can differ between runs.

For the recorded [results](M7_REPORT.md), see [the evidence directory](evidence/m7). Public distribution requires a separate release decision.
