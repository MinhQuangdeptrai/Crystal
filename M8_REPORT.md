# Crystal Embedded · M8 private engineering report

## Arduino Activity Bar update · c-11

Launch `D:\Crystal\.crystal-local\m7\package-c-11\Crystal.exe` with other Alpha instances closed. Foundation 0.8.1 adds a dedicated **Arduino** infinity icon on the left Activity Bar independent of the current mode. It opens Embedded Mode with a compact toolbar, board and port pickers, Sketchbook, managers and serial tools. A saved sketch reopens in the native editor with Output below by default. Otherwise select New sketch or Open. No Arduino IDE installation required.

**PASS** for [42 automated tests](evidence/m8/regression-c11.txt), including headless toolbar dispatch and a 220 px sidebar. The packaged host harness compiled Uno through the view message handler and selected COM8 without connecting. Verified 2,880 files with inventory SHA-256 `ed95790b3073970f739882c904479eacc01b3defd8ba0500a54ab32f4f8d9047`. **NOT VERIFIED** for native desktop placement, actual icon click, physical upload and live serial. Reproduce with the commands below using the existing c-11 package, skipping staging. Use c-12 for a new stage.

## Original c-10 results

**PARTIAL**. M7 was accepted for private use before work started. M8 adds Embedded Mode to Crystal 0.2 Alpha, with Foundation 0.8.0. Real Windows CLI builds passed. Native window checks, vendor model calls and hardware operation are outstanding. RC1, c-9, existing user Arduino15 packages and ClaudeBase 2.0 were left in place. No Arduino IDE, system driver, PATH change or administrator privilege was needed.

## Use the candidate

Launch `D:\Crystal\.crystal-local\m7\package-c-10\Crystal.exe` after closing other Crystal 0.2 Alpha windows normally. This is a private unsigned portable build. Keep c-6 for the existing pinned D:\test browser launcher. On a fresh system run the private setup helper with authorized VSIX files to provision the optional agents.

1. Open one trusted local folder. Select **Embedded** in Vibe, use the mode indicator, or run **Crystal: Embedded Mode**. Switch back from the status bar. Select **Sketch** to create a sketch or open a main .ino matching its directory name.
2. Select **Board** and **Board options**. The managed installation on this machine includes Arduino AVR Boards 1.8.8, esp32 4.0.0 and Servo 1.3.0. Use Board Manager for another platform on the Arduino or Espressif indexes. Library Manager can select versions and install their declared dependencies. Removing a managed package affects other Crystal projects.
3. Save files and choose **Verify / Compile**. No port is required. See Crystal Embedded output, Problems, Sketch dependencies and Review build for Brain. Use the Brain memory view to review and verify proposals. Last-build evidence describes a past build. Recompile after source, board or library changes.
4. Identify a physical device yourself before selecting **Port**. Check drivers and tools lists Windows port services, USB errors and package tool directories. Unknown serial ports do not establish board identity. Upload compiles first, prompts before flashing and requires the monitor to be disconnected. The user must confirm the port and physical target. Never assume wiring from a board name.
5. Serial Monitor & Plotter uses an explicit connect action and configurable baud, default 115200. Connecting may reset hardware. Each manual line adds LF and needs approval. Use newline-delimited numbers or named values such as `temp:23 humidity:50`. Monitor retains 2,000 lines of up to 1,024 characters and displays the latest 500. Plot displays up to eight channels over 50–2,000 retained samples. Pausing the plot does not stop capture. Old samples roll off even while paused. CSV uses retained samples. Log export includes the entire retained log. Protect exported files.
6. **Agent connections → Claude Code or Antigravity → Embedded MCP + Brain** is opt-in separately per trusted folder and agent. Existing grants are never upgraded automatically. If changing mode, revoke the old connection first. Review changes to project MCP files and restart the vendor client. No model usage is required for local builds.

## Verification ledger

| Gate | Result | Evidence |
| --- | --- | --- |
| M7 closure | PASS | User approved the actual c-9 sidebar with real history. Existing vendor and layout gaps remain documented. |
| CLI acquisition and discovery | PASS | No matching CLI on PATH at audit. Repeated official Windows installer script in a separate disposable directory. CLI 1.6.1, commit 36efbd95c. SHA-256 pins below. |
| Board Manager | PASS for CLI and manager logic | Verified 25 existing archive checksums against newly downloaded indexes before copying matching archives. Real install of AVR and ESP32. Disposable AVR 1.8.7 → 1.8.8 → removed. Three AVR and 19 ESP32 tool directories present. |
| Board selection | PASS for CLI data | Uno, Nano, ESP32 Dev Module, S3 and C3 all enumerated. Nano cpu=atmega328old confirmed via board details. No S3 or C3 compilation claim. |
| Library Manager | PASS for CLI and manager logic | Servo 1.2.2 → 1.3.0 → removed in disposable environment. Adafruit GFX Library 2.0.1 pulled Adafruit BusIO 1.17.4. Both removed after verification. Managed inventory still contains Servo 1.3.0. |
| Uno | PASS | Packaged integration compiled a Servo sketch. 3.939 s, 3,270-byte Intel HEX file. |
| Negative compile | PASS | Missing symbol produced error at line 1, column 15 and no success status. 2.659 s. |
| ESP32 | PASS | Packaged integration compiled a simple sketch. 23.774 s, 259,952-byte BIN. Earlier first build took 70.099 s. No comparative speed claim. |
| Persistence and device selection | PARTIAL | Scripted host reloaded project settings from disk, selected COM8 from real discovery without connecting, created and compiled an Uno sketch. Desktop restart remains unverified. |
| Hardware | NOT VERIFIED | COM7 and COM8 are Bluetooth serial services with no board match. No ports opened. Physical USB driver compatibility, flashing, reset, live serial, real sensor plotting and contention require a board. |
| Serial components | PARTIAL | SIMULATED 30,000-line buffer test and headless monitor and plot checks, including filtering, history, pause, resume, clear and export requests. Initial resume assertion raced rendering. Fixed the test to await the new legend. PowerShell parser passed. Native file dialogs untested. |
| Brain and MCP | PARTIAL | Both disposable stdio configurations listed seven embedded tools plus task context. Library inventory came from the actual CLI. Denied operations and unverified proposals tested using a host adapter. No real vendor turns, serial disclosure or live MCP-triggered compilation. |
| Regression | PASS for automated coverage | [41 tests](evidence/m8/regression.txt), Vibe and sidebar component audits, c-6 browser descriptor compatibility, and all 2,878 c-10 files verified. No visible app window launched. Actual desktop layout and switching remain NOT VERIFIED. |

## Reproduce

Use Windows x64, Node with node:sqlite, the pinned Code OSS Playwright installation, the verified RC1 package and an existing private sidebar SDK staging directory. Use an unused stage number when rebuilding. The existing staging scripts keep the original m7 path convention.

```powershell
rtk proxy pwsh -NoProfile -File scripts/m8-setup.ps1
rtk proxy node scripts/m7-stage.mjs c-11 --private-sidebar
rtk proxy node scripts/m7-release.mjs verify c-11
$env:CRYSTAL_TEST_EXTENSION = 'D:\Crystal\.crystal-local\m7\package-c-11\resources\app\extensions\crystal-foundation'
rtk proxy node --test scripts/*.test.cjs
rtk proxy node scripts/m8-build.cjs
rtk proxy node scripts/m8-inventory.cjs
rtk proxy node scripts/m8-packages.cjs
rtk proxy node scripts/m8-workflow.cjs
rtk proxy node scripts/sidebar-audit.cjs c-11
rtk proxy node scripts/vibe-preview.cjs c-11
```

First use initializes the managed directories and indexes. On a clean install select AVR 1.8.8, esp32 4.0.0 and Servo 1.3.0 before the build tests. The inventory script requires the two Adafruit test libraries to be absent. The host harness expects an enumerated serial port. It never opens one. The task context and CLI tests use separate local fixtures. Release signing and redistribution rights remain open.

[Official Windows archive and checksums](https://github.com/arduino/arduino-cli/releases/tag/v1.6.1) · [CLI configuration](https://docs.arduino.cc/arduino-cli/configuration/) · [Espressif stable index instructions](https://docs.espressif.com/projects/arduino-esp32/en/latest/installing.html)

| Artifact | SHA-256 |
| --- | --- |
| Arduino CLI Windows x64 ZIP | af2575009a30a0e7963985322857c8ec2439f8ed026c06f293219ee314f99d87 |
| arduino-cli.exe | c757f5143104fe1997ddd5c09b258c207352c9c556e4c0327963f921d00fece4 |
| payload-c-10.json | 4d462923b0ca24c838c74efb6fe883e4057b49334ffcd61c47734d7eed281f75 |
| Uno fixture HEX | 71d7f3d80d292978395a9c6cff751452604471d8bbbc8a188084d9e9bb5d9244 |
| ESP32 fixture BIN | b8b36099227a7b04030f3e0c304ea5d3be968e814ca57cd6b7267dbe9127793c |
