# D: Drive Storage Cleanup Report (`c-45`)

Date: `2026-12-26`  
Scope: Controlled, non-destructive storage cleanup across `D:\` performed after Crystal `c-45` acceptance. Zero processes terminated, zero locked files force-deleted, zero unknown or personal directories modified.

---

## 1. Available Disk Space (Before vs After)

| Metric | Before Cleanup | After Cleanup | Net Change |
| --- | ---: | ---: | ---: |
| **D: Free Space** | `443.084 GiB` (`475,757,772,800` bytes) | **`453.094 GiB`** (`486,505,660,416` bytes) | **`+10.010 GiB` reclaimed** (`10,747,887,616` bytes) |
| **Logical File Bytes Deleted** | — | `14.696 GiB` across `77` obsolete directories | `4.686 GiB` shared via NTFS hardlinks |

---

## 2. Deleted Paths (Verified Obsolete Artifacts Only)

All deleted directories were verified via source/script reference audits to have zero runtime or test dependencies and zero active file locks (`Crystal`, `jcode`, `bridge`, `arduino-cli` process count = `0`):

| Deleted Path | Logical Size | Reason |
| --- | ---: | --- |
| `D:\Crystal\.crystal-local\c13\tests-*` (`67` directories) | `8,367.0 MiB` (`8.17 GiB`) | Abandoned historical `c-13` temporary test scratch directories (`c13\browsers`, `c13\clean`, `c13\ui`, `*.reserved` preserved) |
| `D:\Crystal\.crystal-local\c42-preflight` | `3,462.5 MiB` (`3.38 GiB`) | Synthetic aborted preflight scratch (`package-c-942`, `package-c-943`, `incomplete-first-attempt.zip`) with zero script references |
| `D:\Crystal\.crystal-local\pnpm-store` | `3,083.6 MiB` (`3.01 GiB`) | Disposable local pnpm download cache inside `.crystal-local` with zero script references |
| `D:\Crystal\.crystal-local\m5-lab\perf-*` (`6` dirs) & `index-jJAbsR` | `135.6 MiB` | Obsolete M5 benchmark/index temporary scratch directories |
| `D:\Crystal\.crystal-local\m7\profile-TFpwnc` | `0.0 MiB` | Empty leftover temporary Electron test profile directory |
| **Total Deleted (`77` directories)** | **`15,048.7 MiB` (`14.70 GiB` logical / `10.010 GiB` physical)** | — |

---

## 3. Preserved Directories & Protected Releases

- **Protected Crystal Releases & Rollbacks (100% preserved & reverified)**:
  - `D:\Crystal\.crystal-local\m7\package-c-45` (`3,475` files) + `payload-c-45.json` + `dist\Crystal-0.3-Alpha-c-45-win32-x64-private.zip`
  - `D:\Crystal\.crystal-local\m7\package-c-44` (`3,475` files) + `payload-c-44.json` + `dist\Crystal-0.3-Alpha-c-44-win32-x64-private.zip`
  - `D:\Crystal\.crystal-local\m7\package-c-43`, `package-c-42`, `package-c-41`, `package-c-40`, `package-c-39` + matching `payload-*.json` + `dist\Crystal-0.3-Alpha-c-*.zip`
  - Protected `c-13` baseline: `D:\Crystal\.crystal-local\m7\payload-c-13.json`, `product-c-13.json`, `D:\Crystal\.crystal-local\c13\browsers` (`1.37 GiB` Playwright runtime)
- **Active Crystal Build/Test Infrastructure (preserved)**:
  - `D:\Crystal\upstream`, `.git`, `extensions`, `scripts`, `evidence`, `release`, `patches`
  - `D:\Crystal\.crystal-local\m1-code-oss`, `m1-runtime`, `rc1`, `VSCode-win32-x64`, `jcode-lab`, `jcode-audit`, `m8`, `m7\sidebar-sdk`, `perf`, `reliability`, `m11`, `m111`
- **All Non-Crystal User & Personal Directories on `D:\` (untouched)**:
  - `D:\SteamLibrary` (`76.01 GiB`), `D:\Riot Games` (`50.68 GiB`), `D:\ClaudeBase` (`20.68 GiB`, protected legacy product), `D:\Meowsic-Rust` (`5.15 GiB`), `D:\RTH` (`2.44 GiB`), `D:\geo3d` (`1.27 GiB`), `D:\Video` (`1.10 GiB`), `D:\artex_src` (`0.94 GiB`), `D:\.pnpm-store` (`0.84 GiB`), `D:\Minecraft`, `D:\MidnightStudio`, `D:\WinToHDD`, `D:\Tools`, `D:\Under`, `D:\antigravity`, `D:\code`, `D:\ARTEX`, `D:\FocusFlow`, `D:\baritone`, `D:\rob`, `D:\anti-project`, `D:\RobloxInjector`.

---

## 4. Remaining Cleanup Candidates Requiring Explicit Approval

These items were intentionally **NOT** deleted because they belong to other projects, are protected/historical builds, or contain read-only/restricted files requiring explicit user approval:

| Candidate Path | Approx. Size | Notes / Approval Needed |
| --- | ---: | --- |
| `D:\Meowsic-Rust\target` | `5.133 GiB` | Rust Cargo build artifacts in a separate user project outside Crystal |
| `D:\Crystal\.crystal-local\m7\package-c-41` + `dist\Crystal-0.3-Alpha-c-41-win32-x64-private.zip` | `~2.03 GiB` (logical) | Historically rejected `c-41` candidate; preserved pending explicit pruning approval |
| `D:\Crystal\.crystal-local\m7\package-c-42` + `package-c-43` + matching ZIPs | `~4.00 GiB` (logical) | Older superseded rollbacks (if keeping only `c-45`, `c-44`, `c-40`, `c-39`, `c-13`) |
| `D:\.pnpm-store` | `0.843 GiB` | Global pnpm store on `D:\` shared across multiple user projects |
| `D:\Crystal\.crystal-local\gui-verify*`, `independent41`, `m7\profile-*` (6 dirs), `m5-lab\index-5xgtBz` | `~0.60 GiB` | Skipped safely without force-delete due to read-only Git pack/object attributes inside disposable test fixtures |

---

## 5. Post-Cleanup Reverification (`PASS`)

- `node scripts/jcode-verify.cjs c-45`: **PASS** (`3,475` files, `10` checksums, payload SHA-256 `77b95e49eb5b3796ec2a3550b83900b4d2835f4f41619484435df832b1e4ce30`).
- `node scripts/m7-release.mjs verify c-45`: **PASS** (`3,475` files).
- `node scripts/m7-release.mjs verify c-44`: **PASS** (`3,475` files).
- `node scripts/m7-release.mjs verify c-43`: **PASS** (`3,475` files).
- `node scripts/m7-release.mjs verify c-40`: **PASS** (`3,473` files).
- `node scripts/m7-release.mjs verify c-39`: **PASS** (`3,472` files).
- `payload-c-13.json` and `c13\browsers`: **PRESENT**.
- Packaged regression spot-check (`browser-agent.test.cjs`, `c44-unified-providers.test.cjs`, `c45-hardening.test.cjs` against `package-c-45`): **12/12 PASS**.
