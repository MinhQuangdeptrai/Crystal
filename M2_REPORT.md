# M2 · Crystal Brain

**Verified M2 foundation.** The first-party Crystal Foundation 0.2.0 extension now contains the local Brain, native Explorer view and optional read-only MCP service. The desktop executable was reused. See [operator guide and MCP contract](extensions/crystal-foundation/BRAIN.md), [test transcript](evidence/m2/regression.txt), [measurements](evidence/m2/benchmarks.json) and [M3 review plan](M3_PLAN.md).

## Verification

| Gate | Observed evidence |
| --- | --- |
| T08 · Index | The fixture indexed 116 files initially. Reopening read zero source files. A targeted edit inspected, read and parsed one file. An offline rename, deletion and creation removed two old paths and parsed two new ones. Clear and rebuild were exercised. |
| T09 · Persistence | Reopened SQLite with a reviewed decision, checked its evidence hash and retrieved it. Task, issue, resolution, test, completed work, convention and architecture records were also exercised. No automatic agent memory is claimed. |
| T10 · Retrieval | 19 of 20 preselected queries returned the designated file in the first five results. In Crystal, “runtime session continuity” placed M1_REPORT.md eighth. [Cases](scripts/m2-cases.json) |
| T11 · Staleness | Edits reset approval, a changed fingerprint blocked verification and invalidated the old decision. Unreviewed and stale notes stayed out of retrieval. |
| T12 · Isolation | Real branch switches, detached HEAD and another worktree used separate databases. Requests to an old branch failed pending refresh. Untrusted construction, external traversal, a junction and a hard link were rejected. |
| T13 · Exclusion | Git-ignored tracked and untracked files, a custom glob, credentials, environment files and private-key markers were tested. A synthetic canary was absent from search and the closed store. Replacing a source with sensitive data dropped the incoming link. |
| T14 · Resource bounds | Tested a file over 512 KiB, bounded read-only retrieval and serialized UTF-8 result sizes. Measured standalone process peaks and SQLite sizes below. |
| T16 · Recovery and concurrency | Two simultaneous workers opened the same new SQLite store and wrote independent records. An interrupted transaction deleting both files and memory rolled back. Reopening preserved both records, required zero source reads and returned SQLite integrity `ok`. Physical database destruction is not covered. |
| MCP | Two independent stdio processes initialized and called all nine tools against a shared worker. Responses matched. Write and root-override attempts failed. Closing the pipe released both clients. These were protocol clients, not live vendor models. |
| Packaged workbench | Playwright Electron ran the existing trusted M1 fixture in Crystal.exe. The view reported 4 files and 1 symbol, then 5 and 2. Search located the new symbol and clicking its source opened the correct editor. Removing the probe restored 4 and 1. The window closed cleanly. The approval and private sharing dialogs were not automated. |

The final regression suite passed 10/10 under embedded Node 24.22.3. The packaged extension files matched the source byte-for-byte. The approved EXE SHA-256 remained `39B14A08F09302266335AEEC9DE64754C48080336B2174A6DDC5E06F90CE1501`. The upstream notices and native asset verification passed. No installer, vendor internals or model configuration changed. No model turns were requested.

## Measurements

Medians of three independent processes per working tree. Each process created a new database, closed and reopened it in the same process, timed 40 context queries at 6000 bytes each, and changed one file in a disposable Git snapshot of the indexed files. The warm pass includes Git inventory and metadata reconciliation. The one-file figure excludes the 450 ms UI event coalescing delay. Times measure the engine, not whole-IDE launch or provider latency.

| Working tree | Files / symbols / links | Cold ms | Warm ms | One edit ms | Context median / p95 ms | Peak RSS range MiB | Closed DB bytes | Top 5 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Crystal | 52 / 482 / 20 | 700.37 | 446.53 | 459.1 | 1.21 / 1.90 | 139.1–141.7 | 348160 | 9/10 |
| Under | 512 / 4850 / 166 | 865.79 | 511.21 | 443.3 | 1.65 / 2.82 | 122.3–125.1 | 3149824 | 10/10 |

All six warm passes read and parsed zero source files. All six edit passes parsed exactly one file. Under's slowest cold pass was 4252.52 ms. File-system caches were not flushed. Peak RSS includes the host runtime, queries and replica scan, not incremental IDE overhead. Git inventory and reference reconciliation still scale with project size. No percentage speedup is inferred.

The inputs were the Crystal overlay at `0901da6` with uncommitted regression evidence, excluding the Code - OSS submodule and ignored build trees, and the available Under working tree at `d8c93c7` with existing local changes. Both were read in place. The test source edits occurred in temporary copies. Reruns on later trees can differ.

## Issues found and limits

- The first package launch invalidated a stale extension cache. A subsequent activation exposed a real local storage mismatch. Crystal supplies a local `vscode-userdata` URI as well as file URIs. The adapter now checks for a trusted local host and an absolute storage path.
- Concurrent first opens exposed SQLite BUSY while enabling WAL. Initialization now waits for a bounded interval in the worker. Five focused reruns passed. Embedded Node also required writable disposable Git objects for cleanup on Windows.
- Language support is syntax-based. JS/TS uses the shipped TypeScript parser. Python, GDScript, Lua/Luau and PowerShell use limited patterns. Dynamic imports, aliases, runtime dispatch, all syntax forms and all package resolvers are not guaranteed. Directory groups and candidate entry names are labeled separately from literal dependencies.
- The index is a snapshot of saved local files. Unsaved buffers, missed OS events and external changes can require refresh. Retrieval has bounded candidate sets. Secret filtering is heuristic. Set sensitive exclusions before indexing. Local data uses OS access controls and is not encrypted by Brain.
- Explicit sharing is per window and root. A capability must be renewed after restart. Vendor-specific installation, automatic context delivery and feedback are M3 review items.

## Reproduction

Run in PowerShell at the repository root with the M1 package, build dependencies, trusted disposable profile and Git available. Close the fixture first. Use the extension-only copy when the packaged foundation is already present. The app launch uses the M1 environment helper. No manual credential entry is automated.

~~~powershell
rtk proxy pwsh -NoProfile -Command 'Copy-Item -Path extensions/crystal-foundation/* -Destination .crystal-local/VSCode-win32-x64/resources/app/extensions/crystal-foundation/ -Recurse -Force'
rtk proxy pwsh -NoProfile -Command '$env:ELECTRON_RUN_AS_NODE=1; & ./.crystal-local/VSCode-win32-x64/Crystal.exe --disable-warning=ExperimentalWarning --test --test-timeout=60000 scripts/m2.test.cjs | Out-String'
rtk proxy pwsh -NoProfile -Command '. ./scripts/desktop-environment.ps1; Preserve-GitConfigForDesktop; Set-IsolatedClaudeSession .crystal-local/m1-runtime/claude-config; node scripts/m2-workbench.cjs'
rtk proxy pwsh -NoProfile -Command '$env:ELECTRON_RUN_AS_NODE=1; foreach($repo in "D:/Crystal","D:/Under"){foreach($i in 1..3){& ./.crystal-local/VSCode-win32-x64/Crystal.exe --disable-warning=ExperimentalWarning scripts/m2-bench.cjs $repo | Out-String}}'
rtk proxy pwsh -NoProfile -File scripts/verify-foundation-assets.ps1
~~~
