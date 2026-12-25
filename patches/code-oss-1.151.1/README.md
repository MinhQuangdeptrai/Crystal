# Crystal Upstream Patch Series (`Code - OSS 1.151.1`)

- **Pinned commit**: `5333c1dd678257d8b3d71cbd683e0923ad2d3d0d` (submodule `upstream/code-oss`)
- **Patch file**: `crystal-upstream.patch` (7 upstream files)

## Why both `crystal-upstream.patch` and `scripts/workbench-overlay.mjs` exist

1. **`crystal-upstream.patch`** is the maintainable source-level representation of Crystal's workbench, sessions, trust picker, chat progress indicator, and Agent Host changes. On any future upstream upgrade, apply or rebase this patch on TypeScript source before compiling Code - OSS, rather than reverse-engineering minified JS bundles.
2. **`scripts/workbench-overlay.mjs`** remains the fast staging overlay for the pinned `1.151.1` build because `m10-stage.mjs` stages directly from the precompiled baseline without incurring a full multi-minute Code - OSS TypeScript rebuild. It replaces hardcoded minified variable names (`first2`, `configuration2`) with structural regex captures anchored on stable upstream identifiers, verifies uniqueness (`matches.length === 1`), and validates post-patch compatibility.

## Verify applicability

```powershell
git -C upstream/code-oss apply --check ../../patches/code-oss-1.151.1/crystal-upstream.patch
```

## Caveats for full source rebuilds

In `src/vs/platform/agentHost/node/agentHostMain.ts`, verify `observableValue`, `resolveAgentChatContext`, and CommonJS/ESM `createRequire` imports match the target Code - OSS build configuration when upgrading past `1.151.1`.
