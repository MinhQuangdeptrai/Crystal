# Crystal c-37 native Agents verification

The private Windows x64 build uses the pinned Agent Host and Sessions bundles. The main local host registers Jcode. The session picker prefers it when no explicit choice applies. The editor command opens Agents through the native workspace handoff.

## PASS

- Packaged status bar Vibe Mode opened a second native window and selected EmptyProbe, Jcode and deepseek-v4.1-flash. A separate offline run verified Ctrl+Alt+1 after workbench focus settled. Initial shortcut testing during onboarding timed out.
- One user-approved Vilao turn from a disposable profile and empty Git repository. No attachments or project tools. The native Send button submitted `Reply with exactly AGENTS_JCODE_OK.` The response element and the assistant journal text both contained `AGENTS_JCODE_OK`. One renderer first-response record reported success, response text present, zero tools before text and 8794.5 ms elapsed. Agent Host and renderer shared request `request_7e881d50-4d98-4c7a-9bee-3b7f286132f3` and session `ahp-session:/2b6c470b-e203-4794-af3e-818bc3999ab1`. Isolated local evidence is under `.crystal-local/m7/profile-wi58sZ/data/logs`. No further paid calls authorized.
- With the key removed, Send displayed the configuration error. The packaged runtime separately negotiated an empty tool list without inference. Source and packaged extension suites passed 71/71 each with zero skips. The unit test of event ordering uses a stub and is independent of the live result.
- Verified all 3472 inventory entries. SHA-256 of `.crystal-local/m7/payload-c-37.json` is `bc7a7e929e0cd5c681116dc2a022ad9ff45bb3d5d8158b8ff8efd99568a808bc`.

## Limits and recovery

Earlier probes exposed a migration return type error, a mismatched completion string and a missing active-client handle. All were corrected before the live turn. The first quit request raced session completion. After checking the response, the idle Send control and the success event, both test windows closed normally. No c-37 Crystal, bridge or Jcode process remained. The probe now waits for idle before quitting. Host customization listing logged policy refusals. No permissions were granted by the probe.

Native chat buffers output and uses one environment-backed Vilao model. Attachments, tools, custom agent configuration and cross-restart native history are unsupported. Live cancellation and follow-up turns remain unverified. Existing full Jcode workflows stay in Classic Chat. No installer or release promotion.

## Offline reproduction from D:\Crystal

Stage a new unused label with `node scripts/m10-stage.mjs c-38` if needed. Substitute that label below for a fresh build. Never reuse a candidate directory.

```powershell
. ./scripts/desktop-environment.ps1
Preserve-GitConfigForDesktop
node scripts/m7-release.mjs verify c-37
node scripts/jcode-agents-probe.cjs c-37
node scripts/jcode-agents-probe.cjs c-37 --shortcut
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path $PWD '.crystal-local/c13/browsers'
$env:PLAYWRIGHT_SKIP_BROWSER_GC = '1'
node --test scripts/*.test.cjs
$env:CRYSTAL_TEST_EXTENSION = (Resolve-Path .crystal-local/m7/package-c-37/resources/app/extensions/crystal-foundation).Path
node --test scripts/*.test.cjs
```
