# Crystal 0.3 Alpha c-33 · M11.1

**PASS** for the private Windows x64 acceptance gates. The product checkpoint is `01a54c7` on `codex/m11-1-stabilization`. Tag `crystal-c30-protected` preserves `19e0dcd`. Jcode 1.11.7 stays at `632b29e76cfe615b0e34253b025a10447ad241c3`. No M12 work.

## Final acceptance

| Gate | Result | Evidence on c-33 |
|---|---|---|
| Vilao through Jcode | PASS | Packaged Chat selected `vilao-env` and `deepseek-v4.1-flash`. The SDK snapshot records the OpenAI-compatible route, model and tool results. Two new user turns, each submitted once. |
| Multi-file task and review | PASS | DeepSeek located the packing calculation, read three files, reproduced two failures, edited quote.py and label.py, then passed both tests. Independent Python also passed. Four Git diff lines matched the response. Both native diffs reopened after restart. |
| Completion status | PASS | The approved `python -B -m unittest test_packs -v` exited 1 then 0. The GUI showed `Complete · retry passed`. The failed tool remains visible. Only later success of the identical failed PowerShell command clears that error. Unrelated, overlapping, denied and ambiguous failures stay visible. |
| Brain and Browser | PASS | The model called find_symbol, open_url and read_page. It found pack_total in quote.py and returned the batch ID from a loopback page. Each action had its own approval. |
| Two GUI windows | PASS | A folder and a one-folder workspace used the same isolated profile. Renderer PIDs 32188 and 34072 selected the same session. The second saw a busy message and no transcript until the first closed its chat. The second then restored the matching response. |
| Persistence | PASS | Four normal process restarts and two cold starts after injected interrupted writes. Identical rendered assistant hash and both diffs each time. Both pre-injection message hashes match the final SDK history. |
| Active Uno cancellation | PASS | Stop during a confirmed `arduino-cli compile` process (PID 20144) reached Cancelled in 448 ms. No late success. The earlier c-32 probe also observed `avr-g++` in flight. No upload. |
| Existing launchers | PASS | Claude Code 2.1.358 and Antigravity 1.14.0 opened their official views from blank New chat in separate disposable profiles. No account setup or vendor prompts sent. |
| Regression and packaging | PASS | 69/69 source and 69/69 packaged tests, 0 skipped. 3,470 payload files, 10 workbench checksums, 3,477 ZIP entries verified. No matching runtime, test profile or Arduino compiler processes remained after exit. |
| Optional and external | NOT VERIFIED | Vision, vendor inference, hardware flashing, long-duration load and public redistribution. Private, unsigned. |

## Measurements

| Measurement | Observed |
|---|---|
| Four ordinary restarts | Median workbench 2.17 s, chat ready 5.40 s, session selection to restored 2.72 s |
| Memory after restore | Median working set 2,088 MiB (2,053–2,392), private commit 1,656.5 MiB (1,622–1,675) |
| Composer | 48 local probes, 4 ms median, 11 ms maximum |
| Live coding | First text or reasoning update 4.43 s, 135 DOM updates including collapsed reasoning, 52.0 s total with approvals |
| Streaming cadence | Median 16 ms, p95 176 ms within text blocks. Heartbeat delay p95 12 ms and max 15 ms in the coding turn |

The workbench timer starts before Electron launch. Chat readiness includes automation waits. Memory is a sum over Electron-reported PIDs after both diffs, excluding external Jcode and compiler processes. Shared pages can be counted more than once. Composer latency is a Playwright draft write and readback without sending. Streaming measures DOM updates of reasoning or answer text. Gap statistics exclude transitions between messages. A 50 ms webview heartbeat measures scheduling delay. These are single-machine observations.

## Limits and earlier failures

* **FAIL** on c-31. The file-only profile check prevented desktop chat. c-32 accepted absolute local `vscode-userdata` paths with no authority.
* **FAIL** on one extra c-32 restart. The daemon logged restored subscription then disconnect before history inspection. The next opening and 14 offline SDK attaches succeeded. c-33 retries an incomplete attachment once after closing the old transport. A conflicting ID or working directory blocks the session. The exact failing wire response was unavailable. The incomplete identity test is deterministic.
* **FAIL** in the initial vendor probes and an early ownership probe. The harness saw an unready project selector or read the previous status. Fresh launches after trust initialization and the corrected status wait passed. On c-33 the original code probe required the literal prefix and ID together. Its assertion failed after both diffs. Offline inspection verified the actual ID in the last persisted text and the complete page in the tool result. No paid turn was repeated.
* Interrupted writes were simulated with Crystal closed by moving the disposable snapshot to its backup, keeping its real journal and leaving a partial temp file. Network fault tests use deterministic local endpoints. Live evidence comes only from the packaged GUI using Vilao. The three earlier c-32 turns used a different disposable fixture. A user turn can involve multiple provider requests.
* New session references are scoped to the local profile and exact trusted folder identity. Existing c-30 references and M9 batches stay in their originating workspace. Local history remains plaintext.
* A PowerShell diagnostic exposed the Vilao environment key in tool output. Revoke and replace it. The value is omitted here. The ZIP and tracked change set were checked for the exact key.

## Files

[Acceptance data](evidence/m111/acceptance.json) · [GUI events](evidence/m111/desktop.jsonl) · [Earlier attempts](evidence/m111/interim-desktop.jsonl) · [Source tests](evidence/m111/source33.txt) · [Packaged tests](evidence/m111/packaged-c-33.txt) · [Cleanup](evidence/m111/cleanup.json)

The offline receipt script reads private test state and never sends requests. The GUI harness requires a dedicated fixture. Its code and compile phases are paid and use exclusive submission markers. Do not automate retries.

ZIP SHA-256 `A2B013F122B4C179F0E19C1CE57246A31A3D9093AA06E45391A8C5481BF80ADB`
