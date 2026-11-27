# GeoLab 128 Browser Application

This directory contains the English-first browser authoring environment, the exploratory simulation engine, the Three.js renderer, local data adapters, export workflows, and the typed bridge to the shared Rust kernel. The interface also includes a Simplified Chinese locale.

For the public project overview, start with the repository [README](../../README.md). The independent computation contract is documented in the [Rust engine guide](../../engine/README.md).

## Run

The recommended development entry point is the desktop runtime:

```powershell
cd outputs/geo-sim-desktop
npm ci
npm start
```

`npm start` launches Electron using the bundled browser runtime. Run `npm run runtime:build`
after changing the TypeScript bridge or Rust kernels. Electron uses the native service when its
binary is available and the bundled WebAssembly kernel otherwise. Opening GeoLab again brings
the existing window forward. The desktop address stays the same when the native service restarts.

For browser-only development:

```powershell
cd outputs/geo-sim
python -m http.server 5179 --bind 127.0.0.1
```

Open <http://127.0.0.1:5179/>. The bundled Rust WASM Worker is used automatically. To override it with a manually started native Rust service, append `?backend=http://127.0.0.1:48129`.

On Windows, `node outputs/geo-sim-desktop/launch-browser.cjs` from the repository root
starts or reuses the browser service and opens its URL after the service is ready.

## Application Structure

| Path | Role |
| --- | --- |
| `index.html` | Drawer-based application shell and controls. |
| `src/main.js` | UI state, simulation lifecycle, inspection, reporting, and export commands. |
| `src/geoEngine.js` | Browser terrain, climate, hydrology, subsurface, ecology, infrastructure, time, and hazard model. |
| `src/terrainRenderer.js` | Three.js terrain, water, vegetation, wildlife, infrastructure, wind, hazard, and subsurface rendering. |
| `src-ts/assetPipeline.ts` | Strict detail budgets, refinement profiles, PBR material classes, and deterministic spatial asset variants. |
| `src-ts/aquaticHabitats.ts` | Typed aquatic profiles, site screening, Rust water-kernel integration, and fallback diagnostics. |
| `src-ts/backendClient.ts` | Strict scenario types, bounded resampling, native/WASM selection, request control, and comparison reporting. |
| `src-ts/modelKernel.ts` | Two-phase validation, JS/Rust comparison metrics, rollback, and atomic working-layer commit. |
| `src-ts/modelWorkerClient.ts` | Recoverable typed Worker lifecycle, request isolation, diagnostics, cancellation, and transient-resource retry. |
| `src-ts/modelWorker.ts` | Serialized model jobs, native/WASM execution selection, commit orchestration, and zero-copy return transfers. |
| `src-ts/wasmAbi.ts` | Validated Rust WASM memory ABI, binary water-grid buffers, and full-scenario JSON envelopes. |
| `src-ts/rustKernelWorker.ts` | Off-main-thread Rust kernel loading and execution. |
| `src/assetPipeline.js`, `src/aquaticHabitats.js`, `src/backendClient.js`, `src/modelKernel.js`, `src/modelWorkerClient.js`, `src/modelWorker.js`, `src/wasmAbi.js`, `src/rustKernelWorker.js` | Generated browser modules; edit the TypeScript sources instead. |
| `src/dataAdapters.js` | GeoTIFF, CSV, JSON, and GeoJSON parsing, unit normalization, bounds interpretation, and provenance. |
| `src/physicalCoupling.js` | Cross-system conservation gates and directional coupling ledger. |
| `src/landscapeEcology.js` | Habitat blocks, ecological connectivity, biodiversity, carrying capacity, and release screening. |
| `src/engineInterop.js` | Unity Terrain and Unreal Landscape interchange packages. |
| `tests/` | Deterministic model, ecology, backend-contract, coupling, and export tests. |

## Scenario Authoring

The browser engine supports:

- 4-512 km square study areas and terrain grids from 128 x 128 through 4096 x 4096;
- procedural continental forms, ridges, basins, shelves, local terrain brushes, and elevations up to 10,000 m;
- wind exposure, orographic response, rain shadow, temperature lapse, climate classification, and FAO-56-structured reference ET;
- Priority-Flood drainage, D8, MFD, and D-infinity routing options, flowline constraints, river extraction, water partitioning, hydraulic diagnostics, and watershed tracing;
- layered subsurface volumes, groundwater state, borehole support, cross-sections, solid/pore/water volume ledgers, and engineering-risk screening;
- ecological blocks, resistance and functional connectivity, habitat capacity, trophic biomass, biodiversity diagnostics, wildlife agents, and screened batch releases;
- area-first infrastructure placement with typology-specific suitability, building morphology, imperviousness, demand, storage, retention, heat, habitat, and neighboring-block feedback;
- dedicated evacuation-shelter and river-hatchery typologies with distinct construction geometry, site screening, and local environmental impacts; hatchery siting uses flow and flood proxies and does not verify water quality;
- multi-year vegetation, water, erosion, compound hazard, damage, and recovery scenarios;
- source coverage, provenance, calibration, uncertainty, process gates, and interpretation boundaries.

The Rust core independently resamples the current scenario to a bounded audit grid and reports terrain, water, groundwater, sediment, habitat, and process gates. On working grids up to 512 x 512, it also returns a focused authoritative surface profile. TypeScript validates physical ranges, the complete sparse MFD graph, downhill edges, acyclic topology, and all conservation gates; it then atomically replaces thirteen compatible model layers and rebuilds dependent river, hydraulic, subsurface, hazard, infrastructure, ecology, wildlife, statistics, and 3D state in graph-topological order. Electron uses the native Rust process for these scenarios; the static application executes the same crate as WASM inside the model Worker.

Aquatic habitat connectivity uses a separate Rust binary kernel for grids up to 4096 x 4096. It runs in the model Worker on both platforms, passing Float32 elevations and Uint32 river endpoints without JSON serialization. Its cell flags feed water-connected ecological links and habitat placement. `model.stats.landscapeNetwork.waterConnectivity` records the active backend, elapsed time, cell count, and fallback reason. The TypeScript fallback preserves the same boundary-inundation rules; this screening does not infer lakes or estuarine salinity.

The 3D asset pipeline is also a reviewed TypeScript boundary. It controls monotonic quality profiles, resolution-aware layer budgets, semantic physical materials, and stable spatial variant selection. The Three.js geometry implementation consumes that contract to build multi-template vegetation, buildings, infrastructure, terrain details, and wildlife. Runtime diagnostics expose the active pipeline version and actual template/instance complexity, while the Electron smoke test verifies the rendered WebGL pixel distribution and writes a canvas capture.

## Data Inputs

Supported local inputs include:

- DEM GeoTIFF, CSV, or JSON;
- bathymetric depth and depth-to-water rasters (GeoTIFF, CSV, JSON, or gridded GeoJSON), in metres below the active sea level and local ground surface respectively;
- hydrologic soil group, saturated conductivity, available water capacity, and root depth;
- land cover, vegetation fraction, canopy height, leaf-area index, and imperviousness;
- gridded or time-series precipitation, temperature, wind speed, and wind direction;
- flowline, infrastructure, manual surface/climate patch, and subsurface observation GeoJSON;
- discharge calibration metadata and dated observations.

Raster adapters preserve source bounds, units, scale/offset metadata, NoData coverage, fill operations, and resampling method. Categorical layers use majority behavior where appropriate; continuous layers use window averaging when downsampled; wind direction uses circular averaging. Imported evidence remains distinguishable from modeled or gap-filled support.

Positive bathymetric depths set the seabed elevation to `sea level - depth`; dry DEM elevations take precedence where both layers overlap. Groundwater depth constrains the subsurface water table within the modeled depth interval, with local borehole observations applied afterward. Zero depth is valid for groundwater; missing cells retain the model inference. Use a consistent vertical datum and aligned CRS/bounds when combining sources. The cell inspector, source-coverage report, and grid CSV expose the imported values separately from modeled results.

## Exports

The export drawer provides scenario settings, model summaries, grid CSV, rivers and watersheds, ecological and wildlife reports, subsurface ledgers and transects, physical-coupling gates, Rust verification, uncertainty, time progression, local refinement tiles, and engine packages.

Unity packages contain supported `2^n+1` little-endian RAW heightfields, TGA masks, local ENU vectors, manifests, and import guidance. Unreal packages contain recommended Landscape R16 heightfields, R8 masks, RAW sidecars, scale/origin metadata, manifests, and guidance. These are transparent terrain interchange assets, not finished game-engine levels.

## Interpretation Boundary

GeoLab 128 is a teaching and exploratory prototype under active validation development. Procedural terrain is not surveyed terrain. Browser and Rust outputs are not calibrated weather, flood, groundwater, sediment, habitat, structural, or engineering forecasts. Real decisions require quality-controlled sources, a scale-appropriate model, calibration and validation data, uncertainty analysis, and qualified domain review.
