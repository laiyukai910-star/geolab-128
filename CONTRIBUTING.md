# Contributing to GeoLab 128

Thanks for improving GeoLab 128. This project values transparent assumptions, reproducible behavior, and careful communication of model limits.

## Before You Start

- Search existing issues and pull requests before opening a new one.
- Describe whether a proposal affects visualization, exploratory simulation, data import, validation, or documentation.
- Do not present an exploratory output as a measured, calibrated, or operational result unless the supporting evidence is included.

## Development Setup

```powershell
rustup show
cargo test --manifest-path engine/Cargo.toml --workspace
cd outputs/geo-sim-desktop
npm ci
npm run vendor
npm run start
```

The Rust computation core and local API live in `engine`; the browser application lives in `outputs/geo-sim`; the Electron runtime and sidecar lifecycle live in `outputs/geo-sim-desktop`.

## Language Level

Three languages are in play, each with its own floor:

- **Rust** — edition 2024, toolchain pinned in `rust-toolchain.toml` and matched by CI. Both crates and the wasm target build on the same toolchain.
- **TypeScript** — `outputs/geo-sim/src-ts`, checked by `npm run typecheck`. It targets **ES2023** and enables `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` on top of `strict`. The typed layer is numeric and index-heavy, so an out-of-range read is its most likely failure: without those flags it yields `undefined`, which compares false against every bound and passes a validation loop. A read from any wire buffer, raster band or grid goes through `src-ts/wireLayers.ts`, which reports the cell instead.
- **Application JavaScript** — `outputs/geo-sim/src` is plain ESM and is **not** type-checked; `checkJs` over it reports roughly 5,800 errors, so tightening it is a migration rather than a compiler setting. New computation and transport code belongs in `src-ts`, which is compiled to `src` by `npm run browser:build`.

The modules under `src-ts` are bundled one-to-one into `src/<name>.js` by an explicit list in `outputs/geo-sim-desktop/build-local.mjs`. Adding a typed module means adding it to that list, and the emitted file is committed, so a change to a `.ts` file without a rebuild shows up as a stale `.js` in review.

## Pull Requests

1. Create a focused branch from `main`.
2. Keep each pull request limited to one coherent change.
3. Explain the user-facing effect and any model, data, or validation implication.
4. Add or update checks when behavior changes.
5. Run the relevant local verification before requesting review.

At minimum, validate changed JavaScript files with `node --check <file>`. Rust changes must pass formatting, Clippy with warnings denied, and workspace tests. For UI changes, also check desktop and mobile layouts, interactions, console errors, and the Rust-backend connection state where relevant.

```powershell
cargo fmt --manifest-path engine/Cargo.toml --all -- --check
cargo clippy --manifest-path engine/Cargo.toml --workspace --all-targets -- -D warnings
cargo test --manifest-path engine/Cargo.toml --workspace
```

## Model and Data Changes

For changes involving terrain, climate, hydrology, hazards, ecology, or data adapters, include:

- the intended domain and scale;
- the assumptions and known limitations;
- input units, coordinate-reference expectations, and provenance where relevant;
- an update to documentation or quality-gate behavior when the interpretation changes;
- a benchmark, regression case, or a clear reason it cannot yet be supplied.

Keep point spacing, cell support area, projected coordinates, and vertical units distinct. A change to one of these contracts must include an area/volume closure test and an interoperability note.

Routing changes must demonstrate acyclic topology, per-cell fraction closure, and map-area closure at outlets. Groundwater and sediment changes must preserve their independent storage or mass ledgers. Habitat changes must keep suitability/connectivity bounded and patch assignment complete. A desirable environmental outcome is not a substitute for a passing numerical-process gate.

Avoid adding claims of accuracy without a documented validation method and representative evidence.

## Documentation Style

Use direct English. Distinguish clearly among `implemented`, `demonstrated`, `calibrated`, and `validated`. Keep teaching examples marked as examples rather than real-world predictions.

## Security and Safety

Do not commit secrets, private source data, personally identifiable information, or restricted datasets. Report security concerns privately to the repository owner rather than opening a public issue.
