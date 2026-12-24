# Crystal handoff

## Current checkpoint

- **Milestone** M0 complete. Verdict **GO for M1 review**.
- **Crystal revision** `m0-final` on `main`. Earlier bootstrap, remediation, desktop, and live audit checkpoints remain tagged.
- **Upstream revision** Code - OSS `1.151.1` at `5333c1dd678257d8b3d71cbd683e0923ad2d3d0d` in `upstream/code-oss`.
- **Completed** M0-01 through M0-08, including T01–T07 on the pinned baseline. See [TASKS.md](TASKS.md) for acceptance evidence.
- **Pending** Review of the [M1 execution plan](M1_PLAN.md) before implementation.

## Decisions and current results

Track stable upstream with a submodule. Keep Crystal identity and future product changes in the parent repository. Start Project Intelligence with local SQLite and source provenance. Probe shared MCP and supported vendor integration on the pinned executable before committing to orchestration or layout features.

Both official extensions activated and made exact one-line fixture edits. Claude used the existing gateway, and both agents independently invoked the shared MCP probe and returned an exact fixture match. After the old desktop process exited, the new process restored the customized layout, terminal, and both conversations. Both agents returned their original markers from new requests. Source Control reopened the fixture and EditorConfig applied three-space indentation. Claude's prior Auto notice did not recur on the resumed MCP call. Auto remained selected and future classifier billing compatibility and manual approval behavior remain unverified.

| Path | Purpose |
| --- | --- |
| [M0_REPORT.md](M0_REPORT.md) | Audit status and critical gates |
| [evidence/M0.md](evidence/M0.md) | Build environment, exact commands, logs, and package hashes |
| [evidence/M0_FINAL.md](evidence/M0_FINAL.md) | Final T01–T07 matrix and sanitized live evidence |
| [upstream/code-oss/build/npm/preinstall.ts](upstream/code-oss/build/npm/preinstall.ts) | Pinned prerequisite code |
| [upstream/code-oss/product.json](upstream/code-oss/product.json) | Upstream product configuration boundary |
| [upstream/code-oss/scripts/code.bat](upstream/code-oss/scripts/code.bat) | Upstream Windows runner |
| [TEST_PLAN.md](TEST_PLAN.md) | Runtime, integration, and packaging verification |

## Next action

Review the [M1 execution plan](M1_PLAN.md). Keep the successful Code - OSS baseline intact as a comparison for the future branded build. Start M1 only after review.
