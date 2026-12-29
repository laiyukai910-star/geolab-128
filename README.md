# GeoLab 128

[![CI](https://github.com/laiyukai910-star/geolab-128/actions/workflows/ci.yml/badge.svg)](https://github.com/laiyukai910-star/geolab-128/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-2f855a.svg)](LICENSE)
[![Version](https://img.shields.io/github/v/tag/laiyukai910-star/geolab-128?label=release)](https://github.com/laiyukai910-star/geolab-128/releases)

[Windows desktop](https://github.com/laiyukai910-star/geolab-128/releases/download/v0.8.0/GeoLab-128-Local-0.8.0.exe) · [Standalone engine](https://github.com/laiyukai910-star/geolab-128/releases/download/v0.8.0/GeoLab-Engine-0.8.0.exe) · [Terrain API](engine/README.md#terrain-api) · [Release notes](https://github.com/laiyukai910-star/geolab-128/releases/tag/v0.8.0)

Use the Rust engine directly to derive slope, downhill aspect and hillshade from a metric
elevation grid. The desktop application uses the same terrain kernel for its maps. Select
**Hypsometric relief** for elevation bands and contours or **Multidirectional hillshade**
to inspect ridges and valleys without elevation colours.

Run the portable EXE directly. It includes the desktop runtime, the native Rust service,
the WebAssembly kernel and local models. No separate Node.js or Rust installation is needed.
Online imagery and external data services still require a connection.

![Generated 32 km canyon reference terrain in GeoLab 128](media/workspace-terrain.jpg)

GeoLab 128 builds a 3D map of a square region. Set the map size and grid, generate terrain or
import elevation data, then change the weather, rivers, land cover and facilities. The map can be
viewed as terrain, a geological section or a solid block. Calculated layers and reports can be
exported for inspection outside the app.

This is a teaching and exploratory project. Its maps are not surveyed terrain and its hazard
results are not site-specific forecasts.

## Contents

- [Features](#features)
- [Feature Gallery](#feature-gallery)
- 中文全功能指南（含 90 个图层）：[PDF 手册](docs/GeoLab-128-Manual.zh-CN.pdf) · [在线阅读](docs/USER_GUIDE.zh-CN.md)
- [Example Workflow](#example-workflow)
- [Architecture](#architecture)
- [Getting Started](#getting-started)
- [Scientific Scope](#scientific-scope)
- [Repository Map](#repository-map)

## Features

- **Map:** Choose a 4-512 km square area and a 128²-4096² grid. Start with a continental,
  landform or generated scenic reference, or import a DEM. Change relief, uplift and sea level;
  compare elevation, slope, curvature and roughness maps. The default 128 km / 256² grid has about 502 m between
  samples.
- **Satellite map:** Search for a place, enter latitude and longitude, or paste a Google Maps
  URL containing coordinates. Pan or click to move the square, choose its extent and select
  **Import region**. The imagery switch changes the 3D surface without modifying elevations.
  Google Maps is a location reference, not the image provider. The global layer uses
  [Sentinel-2 cloudless](https://s2maps.eu/) by EOX IT Services GmbH (Contains modified Copernicus
  Sentinel data 2016 & 2017), reprojected from [EOX Maps](https://maps.eox.at/) under
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). For the contiguous US, the picker
  also offers [USDA / USGS The National Map orthoimagery](https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer).
  Imagery is session-only. The displayed pixel spacing is not a survey accuracy claim. Place
  searches go to [Open-Meteo / GeoNames](https://open-meteo.com/en/docs/geocoding-api); coordinates
  and supported URLs are parsed locally. Map and elevation requests require a connection.
- **Terrain capture:** For elevation only, in Data set the centre and extent, then choose **Fetch relief**. Drag
  a square on the preview to zoom in. **Apply terrain** sets the extent, latitude, DEM weight
  (100%) and sea level (0 m). **Save DEM** writes a JSON file for offline import. Fetching
  [Mapzen elevation tiles](https://registry.opendata.aws/terrain-tiles/) requires a connection;
  [source credits](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) vary by region.
  Capture uses a local square approximation, up to 1024 samples per side, within ±78° latitude
  and without crossing the date line. Resampling to a finer simulation grid adds no observations.
- **Weather:** Set temperature, precipitation, humidity and wind, or import meteorological data.
  View temperature, rainfall, wind, evapotranspiration and water-balance layers.
- **Rivers:** Compare D8, D-infinity and multiple-flow routing. Adjust the contributing area
  threshold or channel flow multiplier. Inspect discharge, estimated width, depth, velocity,
  erosion and deposition. In Hydrology, choose **Focus main river** for a close view, or
  **Highlight rising head in overview** to find reaches that need checking.
  **Evolve river bed** runs four passes and maps net scour and deposition. The CSV reports
  signed volumes and area-averaged elevation changes at affected nodes.
  [How widths, water levels and bed changes are estimated](docs/v1-readiness/RIVER_RECONSTRUCTION.md).
- **Daily flow evaluation:** Plot observed and simulated discharge together. Choose the holdout
  date, inspect missing days and compare errors against the earlier period's mean. The
  [Difficult Run example](docs/DAILY_FLOW.md) includes three years of weather and gauge data.
- **Raster analysis:** Select a quantitative layer to see its distribution. Lock the range before
  changing a scenario, measure the area above a threshold and export the values or binary mask
  as an ASCII grid in local metres. Colour clipping never changes the exported values.
- **Underground:** Import lithology and groundwater-depth data. Inspect strata, geological
  sections, aquifer indicators, stress and confidence. The cave view is illustrative geometry;
  it does not solve cave flow.
- **Surface and subsurface probe:** In Layers, move over the analysis map and set a depth below
  ground. The JSON export includes the full column and map-wide measurements. Surface area and
  sea volume use the unexaggerated triangles, clipped at sea level. Column properties interpolate
  within each model layer; rock type comes from the nearest column. Drawn contacts are smoothed
  for display, not surveyed boundaries.
- **Ecology:** Edit land-cover patches, vegetation and habitat settings. View canopy, biomass,
  habitat and connectivity layers. Configure wildlife releases and inspect freshwater and marine
  habitat separately. Light at the bed is estimated as `exp(-Kd × depth)`. Salinity, sediment,
  flow, substrate and an air-temperature proxy screen potential habitats. Counts are sampled
  locations, not abundance or species observations.
- **Facilities:** Select an area and place housing, transport, public-service, industrial,
  energy or water facilities. Search, edit and remove individual placements; inspect suitability,
  footprints and demand indicators.
- **Hazards and time:** Examine flood, drought, wildfire and landslide screening at selected
  simulation times. Export hazard events and time-series data.
- **Files:** Import GeoTIFF, CSV, JSON and GeoJSON where supported by each data layer. Export
  scenario settings, grid and vector data, quality reports, and terrain packages for Unity and
  Unreal. Those packages are not complete engine scenes.
- **Geological section:** Select Section and slide the cut east or west. The plot below the
  cut tracks depth below local ground, with the water table in cyan. Hover for layer boundaries
  or download the sampled columns, saturation and pore pressure as CSV.
- **Models:** Search 649 local CC0 models in Layers by name, habitat or source.
  The [main collection](outputs/geo-sim/assets/life/README.md) covers 614 files across
  29 packs, alongside 32 Nature Kit models and three rock scans. The scene selects
  models for vegetation, wildlife, facilities and seabed habitats. Objects without a
  matching model still participate in the simulation but have no stand-in mesh.

## Feature Gallery

Browser screenshots: 32 km × 32 km, 256² grid, Grand Canyon preset. The preset now uses an inland
plateau, incised river corridor and dry climate informed by [National Park Service park
statistics](https://home.nps.gov/grca/learn/management/statistics.htm). It does not contain a
georeferenced Grand Canyon DEM. River lines come from simulated local runoff, not a traced Colorado
River or prescribed upstream inflow. The opening image shows the 3D map; below is the same scenario
with flow accumulation selected.

![Flow accumulation selected in the analysis drawer](media/workspace-flow.jpg)

For a real location, select a scenic reference under Terrain, choose **Locate site · Get real
terrain**, check the footprint, then import the region. The 22 windows are suggested views,
not surveyed boundaries. Source DEM resolution limits which narrow features can be resolved.

**Generate landform** uses synthetic elevation profiles instead. They include shared summit levels
for sandstone pillars, wind-aligned dune crests, and a low-relief salt pan. Rivers follow the
calculated drainage network.

**Yosemite Valley.** A broad glacial trough, steep granite walls and hanging tributary valleys,
based on the [National Park Service geology summary](https://www.nps.gov/yose/learn/nature/geology.htm).
32 km × 32 km, 256² grid.

![Generated Yosemite Valley landform reference](media/scenic-yosemite.jpg)

**Guilin and the Li River.** Discontinuous tower karst around a low river plain, drawing on the
[UNESCO South China Karst description](https://whc.unesco.org/en/list/1248). The visible stream
follows the model's routed channel cells. 16 km × 16 km, 256² grid.

![Generated Guilin karst landform reference](media/scenic-guilin.jpg)

**Mount Fuji.** A volcanic cone with radial gullies, a summit crater and a flank vent. The
elevation scale is checked against the [Geospatial Information Authority of Japan's summit
height](https://web1.gsi.go.jp/WNEW/PRESS-RELEASE/keikaku61003.html). 16 km × 16 km, 256² grid.

![Generated Mount Fuji landform reference](media/scenic-fuji.jpg)

**Zhangjiajie and Wulingyuan.** One sandstone plateau that its joint network has quarried into
hundreds of slender columns. Every column top still carries a remnant of the same plateau surface and
the clefts between them fall to a common floor, which is what separates this reference from the
Guilin karst towers that stand on a river plain. The two names cover one massif, so they share a
generator and differ only in column density. 32 km × 32 km, 256² grid.

![Generated Zhangjiajie quartz-sandstone pillar forest](media/scenic-zhangjiajie.png)

**The Namib and Sossusvlei.** A linear dune field whose crests run along the prevailing wind, with a
clay pan cut into it. The dunes are asymmetric: a long windward ramp and a short lee slip face. The
pan and the interdune corridors are flatter than anything the generic terrain path produces, and the
reference carries no integrated drainage. 32 km × 32 km, 256² grid.

![Generated Namib linear dune field with a clay pan](media/scenic-namib.png)

**Salar de Uyuni.** A low-relief salt pan surrounded by alluvial fans and higher terrain.
The model reports how much runoff reaches the basin floor. **Monument Valley.** A broad desert
plain with isolated flat-topped buttes. Both examples use a 32 km × 32 km extent and a 256² grid.

![Generated Monument Valley buttes on a desert plain](media/scenic-monument-valley.png)

**Ha Long Bay.** The same tower karst as Guilin, drowned: the plain between the towers now stands
below sea level, so each tower is a separate steep-sided island and the bay between them is water. The
massif is not a coastline here, it is the only land there is. 32 km × 32 km, 256² grid.

![Generated Ha Long Bay drowned karst island field](media/scenic-ha-long-bay.png)

## Example Workflow

1. Use **Satellite map** for a real area or **Terrain** for a generated map. **Ctrl+K** searches settings, layer names, presets and exports. The top controls switch between surface, section, underwater and cave views.
2. In **Weather** and **Hydrology**, change precipitation, wind, soil behaviour and channel threshold; rebuild or run the model.
3. In **Layers**, compare elevation, flow accumulation, flood screening, land cover and subsurface views. Open a section or volume view to inspect the vertical representation.
4. In **Data**, select an area and add facilities. Check the placement list and suitability output before keeping or editing each feature.
5. In **Export**, save the scenario, selected grid/vector layers and quality reports. Treat reports as model diagnostics, not as field validation.

## Architecture

```text
scenario controls and imported evidence
              |
   terrain and climate
              |
   routing, water and sediment
              |
   subsurface and ecology
              |
   wildlife and infrastructure
              |
   checks, analytical views and exports
```

`engine/geolab-core` holds the typed Rust calculations shared by the native service and the
WebAssembly worker. The browser owns interaction and rendering; a compatible working layer can be
replaced atomically by a validated Rust result, and a failed process gate leaves the existing
scenario state intact.

Water-connected habitat classification, including boundary-connected seawater and river-node
detection, runs as a Rust raster kernel up to 4096 × 4096 cells, reading binary elevation and
river arrays inside the model worker. TypeScript defines the habitat contracts and supplies a
diagnosed fallback when the kernel is unavailable.

Terrain surface, solid volume, geological sections and caves reuse modelled lithology and
landform data where available. Materials and object geometry also contain procedural display
choices; they are not measurements of real rock faces, cave passages or buildings.

## Getting Started

**Try it without installing anything:** <https://laiyukai910-star.github.io/geolab-128/>

The hosted browser build is published by [`.github/workflows/pages.yml`](.github/workflows/pages.yml).
It loads application files from GitHub Pages, then runs model calculations in the browser. The
desktop path adds the local Rust service.

### Desktop

```powershell
cd outputs/geo-sim-desktop
npm ci
npm start
```

The desktop build requires Node.js 22 or newer; CI uses Node 24. The launcher opens the existing window on repeated starts. It uses the native Rust
service when built, or the bundled WebAssembly kernel. Run `npm run runtime:build` to rebuild
the local runtime after changing the bridge or kernels.

### Browser

```powershell
cd outputs/geo-sim
python -m http.server 4174 --bind 127.0.0.1
```

Open <http://127.0.0.1:4174/>. Static mode uses the bundled WebAssembly worker. The interface
defaults to English and includes Simplified Chinese. Russian and Japanese cover the main controls,
layer names, legend controls and overview. Some reports and model names fall back to English.
A Chinese feature guide, with a
reference for all 90 layers, is at [docs/USER_GUIDE.zh-CN.md](docs/USER_GUIDE.zh-CN.md).

### Verification

```powershell
cargo test --manifest-path engine/Cargo.toml --workspace
node outputs/geo-sim/tests/<name>.test.mjs
npm run typecheck --prefix outputs/geo-sim-desktop
```

The test suite is deterministic and runs without a browser. CI runs the Rust workspace, the
TypeScript type check, the JavaScript syntax check, every model test and every entry-point
assertion on each push to `main`.

## Scientific Scope

GeoLab makes its assumptions visible and keeps imported evidence distinct from modelled fields.
Without an imported DEM, the terrain generator samples landform structure at fixed physical scales;
changing the map extent reveals a larger or smaller area rather than resizing the same pattern.
Detail below the selected grid spacing is not recovered by the generator or by the surface shader.
Its structure draws on established hydrology, geomorphology, groundwater, rock mechanics and
connectivity formulations, including FAO-56 reference evapotranspiration, NRCS runoff
constraints, multiple-flow-direction routing, Manning normal-depth inversion for finite-width
channels, groundwater-reservoir concepts, RUSLE-structured erosion accounting, Selby-style
rock-mass strength classification, joint-spacing and bed-thickness relations, and
resistance-based landscape connectivity.

The lithology class set is checked against the Global Lithological Map (GLiM v1.1). The repository
does not currently consume a global measured weathered-cover thickness grid.

It is **not** a calibrated forecast, a hydraulic CFD model, a geological survey, a
species-distribution model, or an engineering approval tool. Procedural terrain, organisms,
caves and materials are visual representations; cave geometry does not modify groundwater
conductance or storage. Real-world decisions require quality-controlled inputs, a
scale-appropriate model, calibration and validation data, uncertainty analysis, and domain
review.

Detailed method boundaries and checked behaviour:

- [Terrain materials](docs/v1-readiness/TERRAIN_MATERIALS.md)
- [Parameter catalogue](docs/v1-readiness/PARAMETER_LAYERS.md)
- [Terrain, water and underground views](docs/v1-readiness/WORLD_VOLUME.md)
- [Organisms, aquatic habitat and cave controls](docs/v1-readiness/BIOMES_AND_CAVES.md)
- [River reconstruction](docs/v1-readiness/RIVER_RECONSTRUCTION.md)
- [Asset construction notes](docs/v1-readiness/ASSET_REBUILD.md)

## Repository Map

| Path | Contents |
| --- | --- |
| `engine/geolab-core/` | Shared Rust model library |
| `engine/geolab-server/` | Loopback-only native service |
| `engine/geolab-wasm/` | WebAssembly interface |
| `outputs/geo-sim/` | Browser workspace, renderer, adapters and exports |
| `outputs/geo-sim/src-ts/` | TypeScript computation and transport boundaries |
| `outputs/geo-sim-desktop/` | Electron runtime and local build orchestration |
| `outputs/geo-sim/tests/` | Deterministic model, renderer, geology and interoperability tests |
| `media/` | Documentation images |

See [CONTRIBUTING.md](CONTRIBUTING.md) for contribution guidance, [CHANGELOG.md](CHANGELOG.md)
for release history, and [LICENSE](LICENSE) for licensing.
