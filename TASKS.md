# Crystal task board

The remediation checkpoint and individual runtime test outcomes are in [M0 remediation evidence](evidence/M0_REMEDIATION.md). M0-02 remains blocked at elevated installation. The local MCP protocol check does not satisfy M0-06.

| ID | Priority | Depends on | Status | Acceptance criteria | Required evidence |
| --- | --- | --- | --- | --- | --- |
| M0-01 | P0 | — | PASS | Initialize `D:\Crystal` and pin stable Code - OSS in an isolated checkout. | Git submodule SHA and tag, workspace path, clean upstream tree. |
| M0-02 | P0 | M0-01 | FAIL | Verify the exact Node and pnpm pins, Python for node-gyp, supported Windows C++ Build Tools and SDK, and adequate build resources. | Tool versions, compiler and SDK discovery, and environment record. |
| M0-03 | P0 | M0-02 | FAIL | Attempt the unchanged upstream build. Run a Windows startup smoke when an executable is available. | Frozen install and compile exits, launch command, host log, T01. |
| M0-04 | P0 | M0-01 | PASS | Identify authorized official extension packages, record licensing boundaries, and acquire both packages with publisher metadata and matching registry hashes. | Open VSX URLs, versioned manifests, SHA-256, and distribution findings. |
| M0-05 | P0 | M0-03, M0-04 | NOT VERIFIED | Install and activate both official extensions and run a real task in each. Verify an authorized third-party extension. | T02–T04, actual task output, extension-host logs, and manifest IDs. |
| M0-06 | P0 | M0-05 | NOT VERIFIED | Verify both extensions read one local MCP probe and test the documented Claude gateway path with the existing settings and credential mechanism. | T05 and T07, sanitized tool and gateway evidence. |
| M0-07 | P0 | M0-05 | PARTIAL | Verify supported view placement, scope of session and context actions, permission visibility, and orchestration limits. | T06 and T07, public API sources, and runtime observations. |
| M0-08 | P0 | M0-01, M0-04 | PASS | Complete all requested documentation and create the bootstrap/audit checkpoint. | Documentation, M0 verdict, task board, reproducible evidence, and Git checkpoint. |
| M1-01 | P0 | Cleared M0 | NOT VERIFIED | Build the isolated Crystal Windows x64 foundation using the release identity and smoke inherited IDE features. | Reproducible build commands, branded binary, T01 and T02. |
| M2-01 | P0 | M1-01 | NOT VERIFIED | Implement Crystal Brain's local store, incremental index, retrieval, provenance, staleness and recovery. | T08–T14 and T16, fixture outputs and resource data. |
| M3-01 | P0 | M2-01, M0-06, M0-07 | NOT VERIFIED | Connect both official extensions to Crystal MCP and present supported orchestration and visibility in Crystal Manager. | T03–T05, T07, and T15 on the Crystal build. |
| M4-01 | P1 | M1-01, M3-01 | NOT VERIFIED | Deliver Vibe Workspace, Developer Workspace, and a working layout switch. | T06 and T15 on the candidate. |
| M5-01 | P0 | M2-01, M3-01, M4-01 | NOT VERIFIED | Freeze features and clear the full candidate integration matrix. | All applicable test rows, regression results, risks, and release-candidate checkpoint. |
| M6-01 | P0 | M5-01 | NOT VERIFIED | Package Crystal 0.1 Alpha for Windows x64 and verify distribution, installation, launch, and cleanup. | T17, package checksum, notices, executable name, and final release audit. |
