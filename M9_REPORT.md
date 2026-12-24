# Crystal M9 · Snapshots and rollback

**PARTIAL** · Crystal 0.2 Alpha private portable c-12, Foundation 0.9.0. Close previous Alpha instances normally before using `D:\Crystal\.crystal-local\m7\package-c-12\Crystal.exe`. No installer or vendor extension changes.

## Use

Open one trusted local project. Select **Snapshots** in Vibe or run **View: Open View… → Snapshots**. Wait for the tracked file count. Expand a timestamp and select a file to compare its saved versions in the native diff editor. The curved arrow **Rollback this change** on a file or its comparison restores that file immediately. The arrow on a timestamp restores the whole group. Inspect the group first, especially if a person and an agent edited together. A newly added file is removed on rollback. Use the newest inverse entry to undo a successful restore.

## Coverage and limits

- A separate worker saves eligible on-disk source text locally when the project opens and rescans before Crystal launches or resumes an agent. Existing agent tabs and external processes use the same rolling baseline. Watch events schedule scans after 500 ms. A batch represents observed changes between scans. It may include manual edits, multiple tool calls or only part of one task. No supported author attribution is assumed.
- No guarantee for edits during initial indexing, offline changes, missed watcher events, intermediate writes, excluded or unsaved files. Refresh to reconcile with disk while the workspace remains open. Newly created paths need a create event. The baseline is refreshed on restart and retained history remains available.
- Local SQLite files under extension workspace storage, separated by workspace and Git branch/worktree. No push or staging. 64 MiB eligible baseline per scope, newest 100 groups up to 32 MiB combined text. Oversized groups may be dropped. Uses Brain inventory, Git ignores, crystal.brain.exclude, secret heuristics, 512 KiB limit and UTF-8 only. Local plaintext history may contain sensitive source. Disable with crystal.snapshots.enabled to stop recording. Existing databases remain.
- Rollback requires matching postimages, clean buffers, safe paths and existing parent directories. It does not restore Git index, directory structure or metadata. Stop competing writes before restoring. Multi-file operations are prechecked with best-effort recovery, not crash-atomic. Inspect adjacent .crystal-*.bak files after interruption.

## Verification

| Gate | Result |
| --- | --- |
| Packaged inventory | PASS · 2,883 files, inventory SHA-256 410ea0b41194261635d5ab072c4edae338a80fda4273eb1a9b28f55ffbe2024f |
| [Automated regression](evidence/m9/regression.txt) | PASS · 45/45. Git index preserved, modified/added/deleted group, undo, conflicts, exclusions, links, branch switch and plain folder reopening |
| Worker and controls | PARTIAL · actual worker, real external process write and disk restore. Host harness supplied watcher notification and verified diff command, both sides and restore callbacks. Headless sidebar audit passed at 240/300/410 px |
| Desktop and live vendors | NOT VERIFIED · no visible application or paid prompts. No claim of vendor pre-write interception |

Initial fixture cleanup failed on Windows with SQLite handles open. Tests now close databases and await worker termination before cleanup. Automated review blocked recursive removal of five earlier synthetic fixture folders under TEMP. No user projects were used for rollback.

```powershell
$env:CRYSTAL_TEST_EXTENSION='D:\Crystal\.crystal-local\m7\package-c-12\resources\app\extensions\crystal-foundation'
rtk proxy node scripts/m7-release.mjs verify c-12
rtk proxy node --test scripts/*.test.cjs
rtk proxy node scripts/sidebar-audit.cjs c-12
```
