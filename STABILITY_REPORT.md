# Stability & Session Privacy Report — Crystal `c-45`

Date: `2026-12-26`  
Host: Windows 11 Home `10.0.26200` (`16,450,084 KiB` / ~`15.7 GiB` RAM, ~`3.4 GiB` available physical RAM at audit time), NVIDIA GeForce RTX 4060 Laptop GPU (driver `32.0.16.1656`, status `OK`), VBS / HVCI enabled (`VBS Enabled, VSM Required, Hvci`).

---

## 1. Windows BSOD & System Stability Investigation

### Observed OS / Event Log Evidence

Read-only inspection of Windows Event Logs (`System`, `Application`, `WHEA-Logger`) and `C:\Windows\Minidump\` confirmed:

| Signal | Observed Evidence |
| --- | --- |
| Crash dump | `C:\Windows\Minidump\122526-26359-01.dmp` (`6,908,884` bytes, timestamp `2026-12-25 20:35:59` local) |
| BugCheck code | **`0x000000d1` (`DRIVER_IRQL_NOT_LESS_OR_EQUAL`)** |
| BugCheck parameters | `(0x0, 0x2, 0x8, 0x0)` — kernel-mode instruction fetch (`0x8`) at NULL address (`0x0`) at `IRQL = DISPATCH_LEVEL (2)` |
| Correlated events | `EventLog 6008` (unexpected shutdown), `Kernel-Power 41`, `WER-SystemErrorReporting 1001` |
| Paired WER kernel report | **`LiveKernelEvent` `P1: 1d4` (`0x1D4`, `P3: 5`, `P5: 102`)** logged in Application Event 1001 alongside the `0xD1` BlueScreen reports |
| Hardware errors (WHEA) | **`0`** `Microsoft-Windows-WHEA-Logger` events in the prior 30 days |
| `Crystal.exe` crashes | **`0`** Windows Application Error / crash events for `Crystal.exe`, `jcode.exe`, or `bridge.exe` |
| Unrelated app events | Unrelated `RobloxPlayerInstaller.exe` (`BEX64`) and `cs2.exe` (`RADAR_PRE_LEAK_64`) entries |

### Root-Cause Classification

- **Primary cause (Kernel / Driver / OS layer)**: User-mode processes (`Crystal.exe`, Electron, Node.js, `jcode.exe`) cannot directly jump to a NULL kernel instruction pointer at `IRQL = DISPATCH_LEVEL`. A `0x000000D1 (0x0, 0x2, 0x8, 0x0)` BugCheck paired with `LiveKernelEvent 0x1D4` indicates a **kernel-mode driver or Windows OS/VBS/display/filter subsystem defect** (outside Crystal's user-mode code).
- **Contributing host pressure**: This laptop has ~`15.7 GiB` physical RAM with ~`3.4 GiB` free under normal multitasking. Aggressive parallel builds or uncontrolled process spawning increase memory/I/O pressure and can expose kernel driver races sooner.
- **Honest verdict on BSOD**: Crystal **`c-45` does NOT claim to fix the Windows `0xD1` BSOD**. No drivers, BIOS settings, registry keys, or Windows security/HVCI settings were modified.
- **Application-side mitigations implemented in `c-45`**:
  - Reduced steady-state idle private memory to **`1,231.1 MiB` (`1.20 GiB`)** via 60-second idle eviction of Brain and Snapshot Node `worker_threads` (`extensionHost` drops `175.1 MiB → 119.8 MiB`, `-55.3 MiB`) and lazy loading of Arduino/Embedded modules.
  - Fixed `chat.cjs` focus/viewState bug where clicking back into an idle chat panel permanently cancelled the 120-second `jcode.exe` idle release timer.
  - Enforced `MAX_CONCURRENT_TURNS = 4` (verified clean 5th-turn rejection) and `CRYSTAL_AGENT_DEPTH < 2` anti-recursion guard.
  - Verified **`0` stray processes** (`Crystal.exe`, `jcode.exe`, `bridge.exe`) after every `c-45` test, live multi-agent run, vision run, and GUI run.
  - Followed BSOD-safe sequential execution for all benchmarks and live verification.

---

## 2. Session Privacy & At-Rest Storage Evaluation

### Current Storage Footprint

1. **Upstream pinned `jcode.exe` session store** (`%LOCALAPPDATA%\Crystal\Jcode\<hash>\sessions\`):
   - Files: `session_<id>.json`, `session_<id>.bak`, `session_<id>.journal.jsonl`, and `owner.sqlite`.
   - Format: **Plaintext JSON / JSONL**, read and written directly by the pinned Rust `jcode.exe` binary.
   - CLI inspection (`jcode.exe --help`): No native at-rest encryption flag or environment variable exists in the pinned `jcode.exe` runtime.
   - Observed Windows NTFS ACL on `%LOCALAPPDATA%\Crystal\Jcode`: `NT AUTHORITY\SYSTEM (FullControl)`, `BUILTIN\Administrators (FullControl)`, `LENOVOR9000P\a (FullControl)`, and inherited `LENOVOR9000P\CodexSandboxUsers (ReadAndExecute, Synchronize)`. Note that POSIX `mode: 0o600` in Node.js is a no-op on Win32 NTFS.
2. **Crystal Native Agents session index** (`<userData>\crystal-agents-jcode\sessions\<uid>.json`):
   - Format: Plaintext JSON (`version: 2`), atomic temp-file write + rename, pre-scrubbed by `redactSecrets()` (API keys and credential patterns stripped before write, verified by `c42.test.cjs`).
   - Referenced directly by existing `c-42` crash-recovery tests (`scripts/c42.test.cjs` lines 248 & 308).

### Evaluation of Windows-Backed Encryption Options

| Option | Compatibility with Jcode Lifecycle | Migration & Recovery Risks | Decision for `c-45` |
| --- | --- | --- | --- |
| **External wrapper decrypt-on-open / re-encrypt-on-close around `%LOCALAPPDATA%\Crystal\Jcode`** | **Incompatible**: Breaks `jcode.exe` `.bak`/`.journal.jsonl` crash recovery and `owner.sqlite` exclusive lock semantics; leaves decrypted plaintext on disk after abrupt crash or BSOD. | High risk of corrupting or stranding existing user sessions during unexpected resets. | **Rejected (unsafe)** |
| **Encrypting only `crystal-agents-jcode/sessions/<uid>.json` via Windows DPAPI (`CurrentUser`) or Electron `safeStorage`** | **Partial / Misleading**: `safeStorage` is Electron Main-only (unavailable in AgentHost/CLI without new IPC); PowerShell DPAPI adds ~150–300 ms per turn; breaks `c42.test.cjs` JSON format expectations if enabled by default; **does NOT encrypt `jcode.exe`'s own duplicate plaintext transcript right next to it**. | DPAPI `CurrentUser` keys become unrecoverable on profile copy or forced Windows password reset; partial encryption creates false security confidence. | **Deferred (not implemented in `c-45`)** |
| **Upstream Jcode native encryption or OS full-disk encryption (BitLocker / Windows Device Encryption)** | **Fully compatible** with Jcode crash recovery and backward compatibility; preserves all existing user sessions untouched. | Note: Windows 11 Home does not support per-file NTFS EFS; Device Encryption / BitLocker is OS-managed outside Crystal. | **Recommended path; documented honestly in `KNOWN_ISSUES.md`** |

### Verified Privacy Safeguards Retained in `c-45`

- API keys remain strictly inside VS Code `SecretStorage` (OS-backed credential store) or launch environment — never written to profiles, session JSON, logs, or bridge descriptors.
- `chat.cjs` blocks outgoing prompts matching `scope.secret` or `VILAO_API_KEY` locally before reaching Jcode.
- `agents-provider.cjs` runs `redactSecrets()` on session summaries and turns before atomic write.
- All existing user sessions remain 100% intact and readable.
