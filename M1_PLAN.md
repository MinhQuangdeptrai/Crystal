# Crystal M1 execution plan

**Status** Branding authorized and built on branch `m1-branding`. See [M1 verification](M1_REPORT.md) for the live results and remaining foundation checks.

**Goal** Produce a reproducible, branded Windows x64 development build of Crystal on the verified Code - OSS 1.151.1 foundation. The Windows executable must be `Crystal.exe` and use application identities and data paths that do not collide with Code - OSS or Microsoft VS Code.

| Step | Work | Exit evidence |
| --- | --- | --- |
| 1 · Freeze the verified baseline | Branch from the final M0 checkpoint. Keep upstream SHA `5333c1dd678257d8b3d71cbd683e0923ad2d3d0d` and the pinned dependencies. Record the exact tools, extension versions, and authorized package sources from M0. | Clean upstream pin, a reviewable M1 branch, and baseline evidence references. |
| 2 · Apply the Crystal identity | Create a small, reviewable build-time overlay sourced from `release/identity.json`. Set product and executable names, the Windows application and installer identifiers, mutexes, shell names, and Crystal-owned data paths. Keep upstream notices and test both a fresh profile and coexistence with existing VS Code. | Overlay diff, identity inspection, isolated profile paths, and a launch beside installed VS Code with no shared application state. |
| 3 · Build and launch on Windows x64 | Use the verified native toolchain and pinned install inputs. Build the branded target sequentially with the existing instrumentation. Launch `Crystal.exe` from an isolated test environment and retain measured build and startup results. | Reproducible commands, output SHA-256, executable name, Windows file metadata, and startup logs. |
| 4 · Smoke-test inherited functionality | Open and save a fixture, open the terminal, inspect a Git diff, and attach the bundled debugger to a disposable local program. Install the two authorized official VSIX files and the EditorConfig control in the Crystal profile. Rerun the critical M0 agent, gateway, MCP and layout smoke checks against the branded identity, paying particular attention to vendor sign-in callbacks. | Test matrix, UI and filesystem results, plugin versions, sanitized MCP logs, and documented product-specific differences. |
| 5 · Review the foundation | Record M1 deviations and defects, update the handoff, and checkpoint the validated development build. Leave Crystal Brain, Crystal Manager orchestration, and production packaging to their assigned milestones. | Reviewable checkpoint, resolved or assigned blockers, and an explicit M1 verdict. |

## Review points

- Confirm the Windows identity and local data paths before implementing the overlay.
- Preserve the vendor gateway and permission boundaries from M0. A successful MCP result under the current Auto mode does not establish compatibility with future classifier billing behavior. Use a supported manual mode for further tool checks where available and respect vendor approval prompts.
- Require the branded build to pass the smoke matrix before starting M2. Treat a vendor regression caused by the new application identity as a blocking M1 finding.

[M0 report](M0_REPORT.md) · [Final M0 evidence](evidence/M0_FINAL.md) · [Roadmap](ROADMAP.md) · [Release identity](release/identity.json)
