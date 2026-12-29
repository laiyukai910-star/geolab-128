# Changelog

Notable user-visible, model, compatibility, and reliability changes are recorded here. Detailed implementation history remains available in Git.

## [Unreleased]

## [0.8.0]

- Ship the Rust service separately from the desktop application. `POST /v1/terrain`
  accepts rectangular metric grids with missing data and independent axis spacing.
- Share a Horn gradient kernel across the simulation, interactive WASM and terrain API.
  Correct east/west downhill bearings and underestimated perimeter slopes. Recompute
  old results before comparing runs: slopes also enter runoff, erosion and habitat models.
- Add hypsometric relief with scale-dependent contour intervals, multidirectional
  hillshade, and a revised slope palette. Exported data keep their original units.

## [0.7.2]

- **Rivers:** Round bends within the terrain clearance limit. Sources, junctions and
  outlets keep their original coordinates. Flow routing and discharge are unchanged.
- **Models:** Use CC0 assets for the model catalogue and scene objects. Add 40 facility
  models and 15 reef and seabed models. Load instances before their first draw and
  sample texture colours when merging meshes.
- **Hazards:** Replace raised tiles and columns with a continuous tint on the terrain.
  Individual hazard layers and numerical results remain available for inspection.

## [0.7.1]

- **Windows x64:** Ship a portable executable with the native Rust service and offline models.
  The package excludes developer artifacts, test data and preview media.
- **Terrain:** Calculate slope and aspect in a single Rust/WASM pass over the elevation grid.
  The worker retains a single-pass JavaScript implementation for older kernels.

- **Terrain navigation:** Preserve orbit radius and viewing direction on contact with the ground.
  Section now faces the cut, with a movable depth plot, water-table trace and section CSV.
- **Ecology:** Add a searchable library of 559 CC0 models in 18 packs, with automatic mesh selection
  for 34 animal profiles and 14 plant forms. Frame previews by bounds, independently of source units.
- **Rendering:** Distinguish gravel, dry sand, marsh and frost using local terrain and climate.
  Add two more rock scans, with reduced meshes for distant instances.
- **Drainage:** Store the flood frontier in typed arrays and use a stable radix pass for large
  Float32 grids. On a local 1024² synthetic grid the median for filling and ordering alone fell
  from 398 to 124 ms over five runs. This does not measure model startup or rendering.
- **Languages:** Add Russian and Japanese interface choices, including the 90 map layers.

- **Rust and WebAssembly:** Preserve groundwater release in the compact layer transfer and reconcile surface and groundwater contributions independently at every routing node. Reject inconsistent baseflow totals and nonannual budgets before applying annual layers.
- **Map layers:** Use unlit analytical colours in 3D, a shared 2D/3D scale, a histogram and per-layer range locks. Added area above a threshold, JSON statistics and ASCII grid exports. Corrected units for mean discharge, accumulated area and depth to bedrock.
- **Daily flow:** Added a separate rainfall-runoff benchmark with chronological holdout scores, daily balances, CSV and JSON. Includes an offline USGS/NOAA example. Daily imports retain long records and distinguish gaps from dry days.
- **Gauge matching:** Compare flow and area at the same node. Scalar adjustments require a nearby channel with a documented, comparable catchment area. A fallback outlet or a daily benchmark cannot authorize an adjustment.

- **Hydrology:** Sum external discharge across all boundary and coastal terminals, separate inland sinks, and preserve the maximum cell discharge as a distinct diagnostic. A new routing check audits annual volume at each node, including retention and calibration.
- **Storm scenarios:** Set a storm depth of 0–500 mm or use automatic rainfall. Storm flood and compound scenarios now update the event runoff layer independently of the annual partition. The water ledger JSON includes both budgets and audit residuals.

- **Weather:** Added four editable presets, a weather reset and an upwind distance in kilometres. Terrain sampling now follows oblique winds, stops at the map edge and uses the sea surface offshore. Calm cells lose their directional rain shadow. Imported winds respect data weights and measured zero precipitation stays zero.
- **3D placement:** Removed a marker offset from facilities. Building groups, scattered undergrowth and moving terrestrial wildlife now use local terrain elevations.
- **Layer reference:** Added a [Chinese PDF manual](docs/GeoLab-128-Manual.zh-CN.pdf) with a linked index of all 90 layers. Clarified vegetation forecasts, D∞ flow bearings and weather input units.

- **Simplified Chinese interface:** Everything the Chinese interface still showed in English is now localized: model-catalogue names, descriptions, tiers and material classes; the layer picker's group headings, parameter names and tooltips without exposing internal field paths; the layer legend key sentences; wildlife release guild headings; the map picker's Leaflet controls and search example; coordinate, soil, terrain-index, ranking and source labels in the markup; and the coupling-audit and export status lines. Catalogue entries carry both a Chinese and an English name, so the English interface reads `Setback tower` rather than `setback-tower`, and the English interface no longer leaks Chinese for guild headings, catalogue descriptions, infrastructure types, the runtime line or live language switches. Added `tests/localization.test.mjs` and the optional browser check `tests/localization.browser.mjs`; the layer-picker tooltips now come from the parameter catalogue itself, with Chinese and English key sentences side by side.
- **Chinese feature guide:** Added [docs/USER_GUIDE.zh-CN.md](docs/USER_GUIDE.zh-CN.md), covering every workspace drawer and workflow with a full layer reference: all 59 topic layers and 31 parameter layers with units, fixed legend ranges, scale type and reading notes; legend conventions; 3D scene layers and automatic layer links; hover, magnifier, probe and brush tools; recipes by question; and the 65 facility types. Three annotated screenshots show the layer map, categorical legend and automatic underground section.
- **Layer legend fixes found while documenting:** The legend generator now reads labels from the layer picker itself, so `drought`, `wildfire` and `tpi` legends use the same names as the picker (干旱胁迫 / 野火风险 / 地形位置指数 (TPI)) instead of matching an unrelated option with the same token earlier in the page. The vegetation-change ramp now carries its own neutral-point note (brown-red loss, green gain) instead of the curvature note; `layerKeys.js` is regenerated and `node tools/gen-layer-keys.mjs --check` passes.
- **Overview:** Six groups replace the horizontally scrolling status strip. Expand the full measurements or collapse the panel for more scene space. Rock sections show bedding packages, lenses and joints. The sky follows the wind and humidity settings.
- **Bed evolution:** Hydrology now includes a four-pass experiment with sediment routing, incision, deposition, resolved bend exchange, slope transfers, a change map and CSV export. The volume ledger tracks material crossing the boundary and changes smaller than the elevation grid can store.
- **Scenic sites:** Choose a suggested map window for any of the 22 sites and import elevation with optional imagery, or generate an offline interpretation. Revised joint spacing, landform outlines, valley profiles, dune variation and regional coastlines. Dry-region channel extraction now checks upstream water supply.
- **River contact:** Water triangles now split at terrain edges and diagonals. Unresolved channels follow the ground, confined sections meet the first dry banks, and tributaries keep their own width up to the junction. Flow, sediment transport and deposition affect riffles and gravel margins.
- **Hydrology:** Choose D8, D-infinity or MFD without a background MFD calculation overwriting the other two. Change the channel flow multiplier to recompute width, normal depth, velocity and shear independently of the annual runoff budget. Focus the main river or highlight rising total head in the overview.
- **Workspace:** Satellite map, facilities, wildlife releases, run, layers and camera controls are accessible from the main view. Search tools with Ctrl+K. Long drawers have shortcuts and retain their scroll position.
- **Real imagery:** Geocode a place or use coordinates from a Google Maps link. Import a matching DEM and switch between satellite or aerial photography and simulated terrain. The imagery stays out of analysis layers and model-worker transfers.
- **Rendering:** Reduce drawing resolution during camera interaction, restore it when stationary, pause the background scene in the map picker and skip hidden analysis rasters. Large rasters paint in cancellable strips. Surface and immersion can reuse the same terrain volume.

- **Terrain capture.** Fetch a shaded Mapzen elevation preview in Data, drag a square to refine it, then apply or save the DEM. The offline JSON preserves node registration, bounds, acquisition centre, tile URLs and source credits. Complete DEM replacements skip procedural terrain generation.
- **Surface and subsurface.** The probe follows the rendered triangles, integrates slope area, connected sea area and volume, and exports a depth profile. Boundary columns now carry half or quarter area. Section wetting follows the modelled water table; shallow groundwater affects exposed surfaces. Landform roughness adjustments survive the final material pass.
- **Underwater.** Connected seawater, substrate, light attenuation and salinity constrain benthic sites. Slow freshwater habitat also uses flow and sediment transport. The submerged view adds rooted seagrass patches, grouped kelp and coral, gravel, sand ripples and moving refracted light. Suitability counts describe sampled sites, not population estimates.

- Updated the desktop toolchain to clear the dependency audit. `electron` moves from 43.1.1 to 45.7.0; `@electron/packager`, `electron-builder` and `esbuild`, which were declared as `latest`, are pinned to 20.0.2, 26.18.0 and 0.28.1 so a fresh install cannot drift; and an override forces the build-time `tar` used by `electron-builder` to 8.1.8. `npm audit --audit-level=high` now passes, with eleven moderate advisories left in `electron-builder`'s `minimatch` chain that the audit only clears through a breaking downgrade of the packager. Verified with `npm ci --ignore-scripts`, the Windows package build, the portable electron-builder export (which extracts Electron 45 through the overridden `tar`), the rebuilt WebAssembly kernel and `cargo test`/`clippy`/`fmt`. `Cargo.lock` now records the 0.7.0 workspace version. The desktop build requires Node.js 22 or newer.
- Made the water-to-subsurface chain real and checked the coupling links by perturbation. The annual water partition reported `groundwaterRechargeMm` while the subsurface water table was raised by a separate local proxy that never read it: perturbing the reported recharge by 30% moved no water table at all. The water table now follows the budget recharge as a share of precipitation (keeping the previous median depth within a metre), so a 30% recharge rise shallows the water table in every land column and lifts subsurface storage. Added the subsurface-to-landslide link the hazard equation already computed but the ledger did not follow (fracture and liquefaction risk against slope failure), bringing the ledger to eleven links. The exported coupling report now perturbs one driver per claimed link and re-runs the stage that should carry it, publishing each target's response direction, responding fraction and size, a `causalIntegrityIndex` beside the correlation index, and `no-response` / `wrong-sign` states for dead or inverted links. Eleven links propagate at the default scenario (coupling index 0.858 at 128², `water-mass-movement` still limiting), while a zero-recharge control is reported as no-response; the live ledger stays on the fast correlation screening. See [physical evidence](docs/v1-readiness/PHYSICAL_EVIDENCE.md).
- Added a fourth, opt-in detail rung above exhaustive. The ladder stopped at 40 radial / 32 curve / 48 organism chords, so a model inspected at close range in the studio viewer had nowhere finer to go; `closeup` now carries 64 radial, 48 curve, 24 lobes, 30 bars, 32 repetitions, 64 surface segments, 4 organic subdivisions and 8 bevel segments, with 64-chord organism sections and 16/17 river subdivisions and columns. The rung is derived rather than transcribed at the 29 count sites — a part that refined by 1.6× between ultra and exhaustive refines by the same factor again — so all 216 built catalogue entries (166 procedural, 50 organism) still build strictly more triangles, and the facility catalogue goes from 78 to 104 kind/tier meshes. Defaults are unchanged at ultra; the closeup budget raises the pixel-ratio cap to 4, supersampling to 2 and the instanced budgets, so the cost is paid only when the tier is selected. `geometryPrecision`, `assetDetail`, `facilityGeometry`, `proceduralGeometry` and `modelEnvelope` now walk four rungs.
- Gave the committed water partition one answer per cell. When the Rust kernel replaced the working layers it also replaced actual ET, but the surface water balance stayed on the working layer's ET and the runoff coefficient was stored against total input rather than against the water left after demand and ET. Every land cell then carried a balance that disagreed with its own committed terms — up to 305 mm/yr at 32² in a wet scenario — and the hazard, subsurface and ecology readers consumed a number that no longer answered the partition they were reading. `applyRustAuthoritativeSurfaceLayers` now re-derives the balance and the coefficient from the committed partition and keeps the working layer's sea mask, so open water does not acquire a land balance; `tests/modelKernel.test.mjs` asserts both invariants cell by cell and that a downstream refresh cannot restore the stale balance.
- Added 188 plant and 128 animal species profiles with individually authored names, habitat limits and display traits. The specimen viewer filters by common or scientific name. Named regional templates constrain membership, and land animals are checked against the raster at their render locations.
- Added separate pinnate, fan-leaf and ground-emerging palms, segmented bamboo culms, umbrella crowns, rosettes and flowering models alongside new animal anatomies. Plants use separate leaf and bark finishes with filtered leaf veins. The platypus has a continuous body, connected webbed feet and separate fur and bill finishes.

- Added oak, birch, redcedar, heath, cattail and bunchgrass morphotypes to close-range vegetation and the specimen viewer. Curved stems and folded leaves use separate surface roughness and distance-dependent geometry.
- Rebuilt five fish body and fin profiles, including new freshwater pike and marine mackerel. Added a European badger and dedicated red fox and river otter anatomy. Aquatic placement continues to check water type, depth, salinity and temperature.

- Reuse the open desktop window on repeat launch. The desktop runtime uses a stable loopback address across native computation service restarts. The Windows browser launcher waits for GeoLab to respond, reuses a running service for the same installation, and checks alternate ports when the preferred port is busy.

- Rebuilt the generic fjord and its Icelandic and Geiranger references around an ocean-connected glacial trough with a submerged sill, a deeper inner basin and hanging side valleys. Rebuilt the generic playa and Uyuni reference with a low-relief salt floor and alluvial aprons.
- Playa scenarios with an intact rim now route to an inland terminal. The terrain drawer reports its contributing area, and model reports separate basin inflow from runoff leaving the map. The browser worker retains JavaScript routing for this boundary condition. These synthetic profiles do not compute seasonal inundation, salinity or fjord circulation. See [terrain and drainage](docs/v1-readiness/TERRAIN_MATERIALS.md).

- Added two cross-system links to the physical coupling ledger, for geographic features that drove a hazard the ledger did not follow: wetness against slope failure (with root cohesion as the resisting term) and imperviousness against flood hazard. The ledger now carries ten links, each naming the fields it connects. Adding them moved the coupling integrity index from 0.933 to 0.883 and made `water-mass-movement` the limiting link: the headline number went down because the ledger follows more relationships and the new evidence is weaker than the average, which is the honest direction for a screening index.
- Measured two further candidate links and declined to claim them. Steepness against slope failure is r = -0.008 across land cells and drought stress against wildfire risk is r = -0.253 — fuel grows where it is wet in this model — so both are published as diagnostics instead of couplings. Measuring the same pairs over every cell instead of land cells gave +0.562 and +0.687, because both fields are zero at sea: the correlation was reporting the land/sea split, which is why the ledger samples land cells and why a bivariate correlation between two geographic fields is screening evidence rather than validation. Soil water capacity against drought stress reads +0.726 across the map while the drought equation subtracts capacity; holding temperature fixed does not repair it, so that link needs a perturbation test rather than a correlation.

- Made the detail tier refine every model in the catalogue. It did not: twenty-eight organism morphotypes built the same mesh at ultra as at exhaustive, seven procedural components ignored the tier completely, eleven rock, debris and foliage lumps were pinned to the lowest tier wherever they appeared, twenty-nine thin rods were written with a literal five to nine radial segments no setting could raise, and three extruded sections — a bioswale channel, a beak and a ridge — hard-coded `"ultra"` inside themselves. A tier label that does not change the mesh is a precision claim that is not true, so each of those now scales with it: median triangles went from 528/1020/1948 to 528/1432/3016 for procedural components and from 8952/33224/33224 to 8952/18944/33224 for organisms. Where an asset has no curvature to refine — a slab, a marking, a gauge board — it refines through its chamfers and cap resolution instead of staying inert; `tests/geometryPrecision.test.mjs` requires all 172 catalogue entries to build strictly more triangles at each step, so a kind that ignores the tier has to state why.
- Rebuilt four components whose geometry could not refine at all. A canal bank was two raw wedges and a box with no tier reference anywhere in the function — thirty-six triangles at every setting; a rail was three boxes per rail plus a base slab that only appeared above the lowest tier, so the tier changed the part count rather than the precision; a solar rack was nine raw boxes; an electrical gantry had no bracing. The bank is now an extruded section that picks up the tier's chamfer, the rail is a real section whose head is sampled as an arc of four to twelve chords, and the rack and gantry gain tier-scaled bracing. Each keeps its unit footprint, which the envelope tests check.
- Cut the thin rods back to the tier's own rate instead of leaving them at a literal count: railing bars, stay wires, stalk stubs and downpipes refine at half the radial rate, with a floor of six where a cylinder stops reading as a polygon. One consequence worth stating: a wildlife beak was previously built at ultra detail whatever tier was asked for, so at the lowest tier it is now cheaper (152 to 32 triangles) — the default ultra tier is unchanged and exhaustive rises to 232.

- Added bounded full-network cycle detection and local/outlet contributing-area ledgers, with separate JavaScript land-source and Rust whole-grid conventions. Fixed D-infinity accumulation discarding secondary branches at or below 0.1%; all positive branches now transport area and discharge. Reports expose ledger differences and offending cell indices; larger networks are explicitly marked unevaluated instead of claiming a global pass.

- GeoLab consistency checks now reject invalid numeric evidence, preserve signed storage changes, inspect both D-infinity branches and use the actual Rust routing graph after a backend commit. Local ledger/routing failures can no longer disappear into average scores. The Export drawer and JSON/CSV reports expose check coverage, numerical tolerances, residuals, invalid-field records and unevaluated checks. See [check methodology](docs/v1-readiness/PHYSICAL_EVIDENCE.md).

- GeoLab materials: object-aligned facility finishes, inverse-scale projection normals, filtered highlights for procedural relief, bedding-scale terrain filtering, distance-stable subsurface lamination, and smoother deep river pools with transparent shoreline transitions. Changes affect rendering only; geographic fields and exported elevations are unchanged.
- Separated glazing and metal finishes within merged buildings so wall joints no longer cross windows or frames. Added filtered sea-surface capillary detail and broken shoreline foam; replaced undefined reversed smoothstep ranges in asset finishes. See [material rendering](docs/v1-readiness/MATERIAL_FILTERING.md) for scope and checks.

- World Atlas culture: added 48 customs across rites, festivals, arts, literacy, food, dwellings, memorial practices and contests, bringing the catalogue to 77. Adoption considers gaps between cultural domains; settlements can accumulate up to 12 customs through local development and exchange. Civilization details show the full list with descriptions and suitability conditions; history books include all known customs. The practices are fictional-world building blocks, not fixed traits of real peoples.

- World Atlas diplomacy: removed automatic annexation on border contact; war settlements can only cede connected frontier cells, not capitals or distant enclaves. Fixed year-versus-turn war duration, enabled white peace for balanced battles, added postwar truces, implemented alliance renewal and dissolution, replaced assumed allies with recorded alliances, and suspended direct wartime trade. Casualties and one-off population transfers now conserve population at the minimum floor. Subject relationships record their direction and expire for renegotiation after 100 years; recurring annual tribute is not simulated.

- World Atlas: added an offline history book with a geographic gazetteer, city accounts, complete chronological events and separately identified authored notes, readable in the Civilization tab and exportable as Markdown. Replaced single-character city names with five seeded fictional naming grammars and a mixed mode. Stable geographic blocks have separate names and IDs; cities reference their location without renaming the land. Preserved region and dating metadata across the worker-to-UI boundary.

- World Atlas: added four one-click civilization interventions with automatic target and intensity selection, keeping manual scheduling under Advanced. Settlement symbols now show population-scaled building clusters and military-strength flags in the map and exports; civilization details include population sparklines. Flags represent the existing combat score, not tracked troop counts, and building clusters are schematic rather than surveyed urban footprints.

- World Atlas: expanded the searchable authored-history pool to 9,856 unique texts, preserving legacy IDs and keeping invented scenario causes out of simulation headings. Added 48 prerequisite-gated crafts and 96 products. Trade now accounts for road distance and slope and ranks exchanges by value; repeated technique IDs no longer duplicate bonuses. These are scenario rules, not calibrated economic forecasts.

- Gave the subsurface reasoning system one answer per column. A column's inference reliability, observed support and engineering risk were stored as a mean over its layers while the exported column reasoning atlas computed them volume-weighted, so the map, the cell inspector and the stored arrays disagreed with the ledger they were exported to — by up to 0.0016 in reliability and 0.0141 in engineering risk, across nearly half the columns. The stored aggregates are now volume-weighted, matching the rules the volume itself declares, and `tests/subsurfaceReasoning.test.mjs` compares the two implementations through each row's own `columnIndex`: the atlas rows are ranked for triage rather than laid out in column order, which is how the disagreement went unnoticed. No voxel field changed.
- Stopped the inference from re-deriving the column once per voxel. Nine of the ten terms in the reliability blend and every borehole flag depend on the column, not on the layer, so they are computed once per column instead of once per voxel: the same arithmetic evaluated 16,384 times rather than 131,072 at 128² with eight layers. Every voxel field is bit-identical across the change, verified by building the old and new engines in one process and comparing all 131,072 voxels; the minimum build time over six interleaved rounds fell from 398.5 ms to 359.8 ms.
- Built the column reasoning atlas once per computed volume instead of once per caller. It is a pure function of the volume, and the export and the report summary both asked for it, so the second caller now pays nothing rather than 78–103 ms. The reasoning system had no test at all before this one, which now also holds the volume partition (solid plus pore, water plus air), the declared evidence flags, the locality of borehole evidence, and that an exporter cannot modify the cached atlas.

- Gave every parameter layer a key. Forty-four of the eighty-eight layers the analysis canvas can draw — precipitation, temperature, slope, curvature, TPI, roughness, the vegetation, soil-water and hazard families — painted a colour ramp the legend panel had nothing to say about, so more than a third of the picker could not be decoded. Their keys are extracted from `colorForValue` by `tools/gen-layer-keys.mjs` rather than transcribed: the ramps, the two diverging scales, the log scales and the five class palettes are read from the same branch that paints the map, and CI fails if the committed table is not what the generator produces. Three layers have no single scale and are keyed by a sentence instead — flow accumulation is normalised per scenario, and the subsurface and wildlife layers are composites — with flow still showing its gradient. The legend panel draws that note kind, and any key may now carry one.
- Stopped the English interface from re-casing unit symbols. Every legend unit went through the label translator, which capitalises its input, so millimetres a year reached the panel as `Mm/a` — megametres a year — and metres as `M`. Units are now translated but never re-cased, and a browser check compares each rendered unit against the key it came from. Grid cells, the one unit that was Chinese, reads as `cells` in English.
- Bound the layer keys to the picker with a test that cannot pass while a layer is undecodable: every offered layer must carry a key of a kind the panel can draw, and every extracted ramp's stop count is compared with the branch it was read from. The test also stopped missing the default view — the picker pattern required the option tag to close immediately after its value, so the one option carrying `selected` had never been checked at all.
- Added a parameter catalogue of thirty-one layers for quantities the model computed and never showed, which is why the tool read as an illustration rather than an instrument: flood depth in metres, flood velocity, slope factor of safety, water balance in millimetres, fine fuel moisture, the hazard screens as the simulation clock stands, channel depth and width, bed shear stress, sediment transport, annual runoff depth and volume, hydrologically filled elevation, flow bearing with its primary and secondary receiver fractions, bedrock and water table depth, subsurface storage, fracture and liquefaction risk, inference reliability, canopy roughness length, interception capacity, vegetation resilience and wind exposure. One table drives the colour, the key and the picker, so they cannot disagree; every layer states its field, its unit and the range it was given; and fields that are constant or nearly so were left out rather than drawn flat. Factor of safety uses an inverted ramp because a low number is the dangerous end, and no-data cells are neutral grey rather than the bottom of a ramp. See [the parameter catalogue](docs/v1-readiness/PARAMETER_LAYERS.md).
- Made the ground surface follow the landform that shaped it. The generator already declares which processes shaped a scenario and the surface drew the same rock-and-soil grain whatever they were, so a dune field, a limestone tower karst, a glacier-scoured trough and a salt pan were described identically. Twelve processes now drive their own patterns, each gated by its own declared weight: wind ripples and streaks, karst solution flutes and runnels, ice striations and polish, polygonal salt crust, badlands rills and gullies, volcanic clinker and rope, travertine rims and pool floors, scoured valley floors, banded strata, columnar jointing, frost-shattered debris fields and cut terraces. A scenario that declares none of them draws what it drew before.
- Recovered true ground slope and aspect in the terrain surface from the shading normal, by dividing its horizontal components by the vertical exaggeration. The mesh normal describes the exaggerated display, so using it directly would have called a gentle slope a cliff and switched every slope-driven pattern on at once; this needs no extra vertex attribute, and it lets the surface show chutes and scree on ground the 100 m grid calls flat. Each process carries a fine scale and a coarse one, because centimetre ripples vanish a few hundred metres away while the field they belong to does not.
- Separated surfaces by what each object is made of, not only by which material family it belongs to. Twenty-one metal kinds shared one brushed-sheet pattern, which drew the same panel seams on a stranded cable, a galvanised lattice tower, a painted mast and a moulded turbine blade; thirty-nine masonry kinds shared one brick course, which laid bricks on a bridge pier, a spillway, a tunnel lining and a stadium bowl. Metal is now separated into rolled structural sections, galvanised steel, painted steel, stranded cable, moulded composite and plate-steel vessels, and masonry into brickwork, cast concrete, render and pavement: cast concrete draws formwork board marks, tie positions, pour blotching and lime run-out instead of courses, and render draws a trowel finish, patches and hairline cracks. Plazas and courts are paved rather than painted, and greenhouse glazing carries condensation banding and bar dirt rather than a curtain-wall panel grid. The split is data — a kind names the nature it is made of — and a test asserts that no two natures share a pattern body and that a rolled section and a stranded cable no longer draw the same surface.
- Classified the observatory dome as painted metal rather than glazing. It was taking the glass profile, which gave a painted steel shell a mirror clearcoat it does not have.

## [0.7.0] - 2026-09-25

- Added a model catalogue: every registered model family the workspace draws — 144 procedural components, 28 organism morphotypes, the 32 bundled CC0 nature-kit models and the scanned rock reference — can now be selected and inspected in the studio viewer, at any detail tier. Each entry reports what it is, how much geometry it carries, the material class it is drawn with, and its licence and source. The preview builds through the same path the sandbox uses, so inspecting a family answers what it will actually look like; the catalogue test asserts that coverage against the registries themselves, so a family the sandbox draws cannot be missing from the catalogue.
- Moved analysis legends below the map with resolution-independent text, aligned numeric and compass ticks, separate background keys, and complete scrollable climate categories. Legends retain scroll position during map updates and switch cleanly between Chinese and English.
- Raised the typed layer's language level: it now targets ES2023 and enables `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` on top of `strict`. Both flags matter most here because the typed layer is numeric and index-heavy, and an out-of-range read of a wire layer, raster band or grid previously produced `undefined`, which compared false against every bound and passed the validation loops that exist to reject malformed kernel results. The 71 findings that followed were fixed rather than silenced: reads now go through `src-ts/wireLayers.ts`, which reports the cell index, so a buffer shorter than its own claim is rejected with a diagnostic instead of accepted. A caller that computed `kernelTransport` as `endpoint ? undefined : transport` can now pass it through, because the option says an explicit `undefined` means the same as omitting it.
- Documented the language level each part of the repository is held to, including that the application JavaScript under `src/` is not type-checked and why: `checkJs` over it reports about 5,800 errors, so tightening it is a migration rather than a compiler setting.
- Added thirteen parameter layers for physical fields the model computes but did not draw: slope aspect, channel discharge, stream order, stream power, event runoff coefficient, runoff curve number, groundwater recharge, soil water storage change, saturated conductivity, canopy roughness length, root cohesion, wind shelter and rain shadow. Each ramp was set to the range its field actually reaches, and fields that are constant or that only vary over a few percent of their range were left out rather than drawn flat — unmet demand, aquifer volume and the imported-source count are identically zero without imported data.
- Added a readable key to every parameter layer, generalised from the climate-only legend. A ramp shows its unit and both ends on a logarithmic or linear axis, stream order shows its classes, and aspect shows a compass wheel that closes at north. The key is drawn from the same table the colours are, so the two cannot disagree, and its text follows the language setting.
- Bound the layer picker to its implementation with a test. Until now nothing connected the two, so an option could exist with no branch behind it and a field could be drawn with colours no key explained. Every option now has to render valid colours, every layer that is not uniformly blank without scenario state has to show structure, every new ramp has to cover the range its field reaches, and every label has to survive translation into English.
- Consolidated the discrete-feature landforms into one model plus data. Guilin's towers, Wulingyuan's quarried columns, Ha Long Bay's drowned islands and Monument Valley's buttes were four functions that each rebuilt the same machinery — a jittered feature grid, a radius- and elongation-normalised distance, a base-to-summit profile — and the same grid loop appeared in all four. They are now one `dissectedPlateau` model and five configuration rows, so a reference built from columns, buttes or islands is a table entry rather than a function. The rendered landforms are unchanged: the existing structural tests passed without being relaxed.
- Made the layered terrain pipeline explicit. A landform model that builds the whole field now declares it, and that declaration is the only reason the parametric geomorphology delta is skipped; previously the scenic path returned early, which left the declared landform's own delta unreachable and let the interface name a landform whose shaping function never ran.
- Added dedicated terrain generators for six more scenic references, so their landform is rebuilt from its own structure instead of borrowed from a shared landform preset: Zhangjiajie and Wulingyuan (a sandstone plateau quarried by its joints into columns whose tops share one level), the Namib and Sossusvlei (linear dunes aligned with the modelled wind, cut by a clay pan), Salar de Uyuni (a closed basin flat to metres with a raised rim and two islands), Monument Valley (a handful of flat-topped buttes on a plain that is otherwise empty), and Ha Long Bay (Guilin's tower karst drowned, so the towers are the only land and the plain between them is seabed). Each carries its own ground palette, viewing angle and, where the landform leaves no cover, its own vegetation suppression. Ten of the scenic references now have dedicated generators.
- Corrected Zhangjiajie's landform: it was filed under the limestone karst towers, which drew Guilin's river-plain towers for a quartz-sandstone massif, and its preset label carried broken bytes. The label now matches its English entry, and a test asserts that every preset label has one.
- Fixed scenic camera framing lagging one selection behind. The renderer read its own copy of the parameters, which the applied preset reaches a moment after the rebuild resolves, so choosing a reference framed it from the previous reference's angle.
- Fixed the finish never reaching one-word asset kinds. The check that decided whether an asset family should receive a surface finish required a hyphen, so a levee, a bioswale, a streetlight, a railing, a portico and a helipad kept a flat material in the live sandbox while every test still passed. The check is now the asset-family test it was meant to be, and the regression is asserted for every registered kind.
- Corrected the material class of five asset families that were falling through to the masonry default: a railway sleeper was drawing mortar joints across timber, a sports field was drawing them across grass, a windbreak screen and a market awning were drawing them across woven textile, and a hipped roof took the wall profile instead of a matte mineral one. Added pavement, roof, turf, timber and fabric finishes, and sized pavement, turf and timber patterns across the surface the asset covers rather than by its thickness, which is centimetres on a road slab.
- Gave every display asset family a procedural surface finish. Facilities now show recessed masonry joints, panel seams, brushed metal, glazing that varies panel by panel, and dirt that gathers at the base and on upward faces; roofs show overlapping tile courses with moss on the lowest courses; roads, runways and aprons show cast slab joints, polished wheel paths and edge grit; vegetation separates leaves from wood per fragment and adds bark fissures, leaf mottling and lichen; rocks, talus, snow, levees and stone walls each get their own grain, fissures and moss instead of one shared mineral look; animals get fleece, guard hair and dappling; water ribbons get ripples, capillary texture and foam at the shallows. Patterns are written as proportions of the instance, band-limited against the screen footprint, and anchored to the instance transform, so neighbouring copies of one model no longer share a pattern and a landmark tower and a kiosk read the same. The finish adds no attribute, texture or draw call, and never touches a scientific array.
- Extended the river surface shader with a second wave train, flow-aligned broken water where the modelled channel is shallow or fast, and a gloss that follows modelled depth instead of one fixed roughness. This is a readability cue for moving water and still not a fluid solver.
- Added seepage streaks, cross-cutting mineral veins and iron staining to the underground rock surface, and gave cave speleothems the same mineral finish instead of a flat fill.
- Raised the bundled rock scan to the device's maximum texture anisotropy, added its own measured height range to the finish, and covered the dust, lichen and grain a photographed albedo cannot know. The scanned maps themselves are unchanged.
- Rebuilt terrain sidewalls with continuous, antialiased stratigraphic contacts and shared corner profiles. Underground exaggeration no longer stretches rock texture into vertical stripes. Wall geometry is independent of layer count; profile textures are released on rebuild, and terrain without subsurface data now closes without invalid vertices.
- Reworked the common procedural heightfield in kilometre coordinates instead of stretching one normalized pattern across every map size. Local inland areas no longer inherit a forced coastline; terrain noise is filtered against grid spacing, and sub-metre tie-breaking is stable at the same physical coordinates across extents. Generic soil and plant display tones now respond to modelled rainfall and temperature. The status bar labels its computational grid as a grid rather than implying an imported DEM. Imported DEM values still override generated height at full data weight.
- Added dedicated generated terrain for Yosemite Valley, Guilin's riverine tower karst and Mount Fuji. Each has its own elevation profile, surface palette, climate defaults and camera framing. Routed Guilin channels are more visible; scenic tests now check valley width, inland drainage, summit height, crater form and channel-based coloring. These are landform references, not surveyed site reconstructions.
- Rebuilt the generated Grand Canyon reference as an inland plateau with a continuous incised channel, tributary cuts, drier climate, sparser vegetation and stratified warm surface tones. Scenic selection now takes priority over a stale landform choice, keeps the user seed stable and resets inherited climate settings when changing presets. Added precipitation and vegetation-cover controls, fixed preset elevation coloring, and refreshed the running-app screenshots.
- Rewrote the repository introduction and feature list in plain language, with concrete controls and outputs instead of broad claims.
- Replaced the README and tracked social-preview images with current browser screenshots. Rewrote the feature inventory around controls and inspectable outputs, and clarified illustrative 3D detail and hosted-build limits.
- Nearby trees and grass now form uneven patches with varied height and color; park trees grow in small groves. Close trees use a more detailed mesh.
- Ground color blends across source-grid cells. Removed raised green slabs and generic buildings from parks. These rendering changes do not alter elevation or biomass data.
- The placed-facility list can now be searched by localized name or type code and filtered by manual versus generated origin, including large adaptive plans.
- Added a per-facility list in the data drawer. Placed facilities can be located in the 3D scene or removed individually; manually added features can be reopened, edited and saved without clearing the scenario. Point, line and polygon focus uses each feature's GeoJSON bounds. The new controls follow the English/Chinese language setting.
- Added dedicated 3D assemblies for three existing facilities: a water-treatment works with open clarifiers and pipework, a ferry terminal with a covered boarding deck and berth, and a braced fire-watch tower with an observation cabin. These replace generic building shapes in the sand table; the generic fallback remains available when the facility detail budget is exhausted.
- Rebuilt the greenhouse bay, bridge pier, observatory shutter and crane boom: curved glazed roof with crop beds, tapered cutwater shafts with exposed bearings, a shell-aligned slit and shutter, and a fixed-panel boom with pulley rigging. Corrected the dome slit facing away from its telescope.
- Rebuilt the industrial hall's nominal sawtooth roof as four asymmetric solid roof bays with continuous glazed clerestories, frames, gutters and tiered standing seams. Detail quality no longer changes the structural bay count.
- Corrected shelter and hatchery scene scale and preserved their authored vertex colors; hatcheries now use their 9 m visual height instead of the generic 10 m fallback.
- Added evacuation shelters and river hatcheries as selectable, environment-screened facilities with separate 3D assemblies, ecosystem roles, and site-impact defaults. Added dedicated presets for six existing specialized facilities whose UI previously used generic values.
- Added local bathymetry and groundwater-depth raster inputs. Bathymetry informs seabed geometry, groundwater depth constrains the subsurface water table, and both are traceable in cell inspection, coverage reports, and grid exports. Fixed missing NoData metadata incorrectly masking valid zero-valued raster cells.
- Fixed artificial terrain ridges blocking diagonal drainage: terrain meshes, river sampling and camera collision now share the same lower-saddle triangulation, including after terrain edits.
- Fixed pinched sea outlets and water ribbons extending above the sea. River mouths retain incoming width, meet the shoreline at sea level and blend over a width-based distance. Shallow-bank appearance now uses local terrain depth.
- Corrected atmospheric water-deficit sign to PET minus precipitation, so dry scenarios report a positive deficit and wet scenarios a negative surplus. Corrected the dimensional flood-marker height conversion by removing an erroneous 40x multiplier.

- Rebuilt river display profiles around endpoint stages instead of draping water over intermediate terrain. Added first-dry-bank clipping, terrain-checked bend fallback and explicit blocked-reach diagnostics without changing modeled routing or discharge.
- Separated rising water-surface and rising total-head diagnostics, including velocity head. Documented the boundary between Manning normal-depth estimates and an unimplemented backwater solution in `docs/RIVER_RECONSTRUCTION.md`.

- Fixed anatomy dispatch ignoring bird morphotype indices, missing the lion mane option, and making the African elephant body inaccessible. Regression tests now compare selected bird/elephant meshes against their intended anatomy builders rather than only checking that a mesh exists.

- Migrated wildlife morphotype selection to strict TypeScript with a single generated browser module. Removed duplicate classification keys while preserving their previously effective values, and made empty/null indices report missing assignments instead of silently becoming zero.

- Added recessed perimeter window frames and lintels to five building families, plus open roof-edge collection channels, downpipes and wall brackets. These are visual construction details and do not add simulated drainage capacity.

### Rendering and Asset Lifecycle Repairs

- Use a lightweight branched whole-tree proxy at distance instead of switching detailed foliage to a solid crown block; retain a hysteresis band around the detail threshold.
- Avoid redundant instance-buffer uploads while retaining mandatory refreshes after asynchronous scanned-asset replacement.
- Coalesce concurrent requests for the same bundled model and prevent late requests from resurrecting disposed caches; cancelled requests remain retryable.
- Keep building-foundation bearing planes flat-shaded independently of retaining faces, and reject invalid placement dimensions/scales.

- Added bounded close-range whole-tree geometry with individual curved leaves, branching, bark relief and root flares. Distant trees retain lightweight bundled meshes; both representations share the same normalized placement envelope. Procedural detail is illustrative, not measured species anatomy.

### Asset Loading Repairs

- Resolve bundled model URLs relative to their module, not the active page, and allow manifest requests to recover after failure.
- Correct broadleaf/conifer selection, preserve source material colours, and fit complete tree models to grounded full-tree transforms without adding a second trunk.
- Keep bundled tree geometry consistent across camera distances rather than replacing a complete tree with a procedural canopy at the same transform.

### Added

- Detailed the facility models. An audit of the 21-kind library counted every primitive per kind and found seven that could not read as what they claim: four had no body or defining member at all — a house that was only a roof, a turbine blade that was a single lofted shell, a road that was a bare pavement plane, and a dome with a slit but no shutter and no telescope — and three had plenty of primitives but were missing the one that defines them, including an elevated water tank with no supports and a tunnel that was equal-section lining with no portal. Three new modules contribute the missing construction members through the library's own helpers, so they carry the same colour and construction response and pass through the same merge and normalisation: storey bands, terraces, cores, masts and entrances on the buildings; structural bays, dock doors, gantries, tank foundations, spiral stairs, tilted racks and blade root flanges on the industrial kinds; and crest parapets, gallery portals, gate gantries, stilling basins, tower legs and bracing, stadium vomitories and floodlights, truss bracing and road kerbs on the civil works. Also corrected: the observatory telescope pointed about 90 degrees away from its own slit and sat entirely inside the shell.
- Added the soluble carbonate lithology class the table was missing, so the class set can represent the rock type that matters most for karst. Limestone, dolomite, dolostone, chalk and marble now import to it instead of to generic competent bedrock, and the karst assessment can finally report a carbonate host rather than only a "soluble-looking" one. The class set is checked against the public reference global lithology model, GLiM v1.1, and its provenance is recorded in the table. Karst solubility is also decided by mineralogy rather than by a porosity threshold: the previous score weighed only porosity and bulk density and ranked a clay aquitard above limestone.
- Split weathered cover into soil and saprolite, which are different quantities and were sharing one calibrated number. A stable humid tropical slope reported 0.34 m of weathered profile instead of the tens of metres such a profile reaches, while that value was about right for the mobile soil layer. Cover retention now saturates on soil, because saprolite is weathered rock and does not hold a vegetation mat by itself, while the landform classification uses the whole profile — so gentle ground carrying metres of saprolite reads regolith-mantled rather than soil-mantled.
- Made the cave passages actually the derived ones. The skeleton computed from real bedding contacts was being discarded: the distance field, the geometry and the clipped void all still read the fixed outline, so the anchoring changed nothing on screen. One passage list now drives all three, and the cavity wall takes its tone and bedding from the host rock instead of one fixed ochre.
- Rebuilt facade envelopes for towers, courtyard residences, L-plan homes, industrial halls and civic buildings with actual window openings, recessed glazing, transoms and ground-floor entrances.
- Refined broadleaf surfaces with curved cross-sections and geometric vein relief, and added longitudinal branch detail. These remain procedural visual models, not measured botanical specimens.
- Added a strict TypeScript normal-depth solver for finite-width rectangular channels, with discharge residuals, dry-flow handling and explicit depth-limit diagnostics.
- Bundled one CC0 Poly Haven rock reference with photographed PBR textures, a Blender preparation script, and a full-canvas inspection view. Nearby terrain rocks can load the shared asset on demand; overview startup does not fetch it.
- Added detailed and distant reference meshes (12,416 and 2,730 triangles), embedded textures, source attribution, and asset lifecycle tests. This is a reference asset pipeline, not a replacement of every facility model.
- Added 13 locally generated organism models with a full-canvas specimen viewer: three fish forms, ray, octopus, jellyfish, crab, mussel, bat, fern, fungus, branching coral, and kelp.
- Added eight aquatic functional profiles with freshwater/marine separation, depth and salinity screening, water-site placement, and water-connected block migration.
- Added an adjustable illustrative karst cavity with connected passages, interior rock surfaces, speleothems, and cave-life exemplars. It does not infer caves from geological observations or alter groundwater calculations.

### Fixed

- Made the lithology table the single display source of truth. The subsurface volume, the geological section and the terrain surface each carried their own hand-copied lithology palette, and they had drifted apart. The table now holds the display tones the rendered application was tuned against, and both renderers derive from it, so a new lithology entry can no longer look different in two views.
- Stopped drawing loose ground as a jointed rock mass. Rock-mass joint spacing was being applied to soil, weathered cover and alluvium as well, which gave them wider "joints" than competent bedrock and made the weakest materials render as the largest blocks. Unconsolidated material now carries an aggregate scale instead, and the shader distinguishes the two scales explicitly, so bedding and blocky joints appear only on actual rock.
- Corrected the surface rock and scree apportioning. Deep weathered cover now suppresses bare rock instead of failing to, a channel cell is no longer treated as a bare rock face, and scree competes with vegetation for depositing ground rather than being cancelled wherever rock appears. On a flat, soil-mantled scenario this removes a spurious 81 percent bare-rock reading. An unresolved lithology code is also reported as one the table can colour, rather than as an id no consumer can resolve.
- Anchored the illustrative karst cave to real bedding contacts. Passage conduits are built from the column's own layer boundaries — one per soluble host bed at that bed's contact depth, a vadose shaft from the top contact and a phreatic outlet along the host base — with conduit reach scaling with the host's joint spacing. A column with no soluble-looking host yields no plan and the volume view keeps its generic cavity. It infers no cave from observations and changes no groundwater calculation.
- Draws subsurface lamination at the modelled bed thickness. The strata shader banded at a fixed period of about 1.6 m while modelled beds are 20 m and thicker, and the surface shader already banded at one cycle per bed. The subsurface now uses the same thickness-weighted harmonic mean the surface does, so the section view and the surface agree about bed thickness. A model with no subsurface keeps its previous period.
- Places outcrop and scree detail from rock mass strength. Block size now follows the joint spacing and the slope a mass needs before it sheds anything follows its strength, replacing fixed 28 and 18 degree thresholds and a hashed size unrelated to the rock.
- Grounded individual building envelopes using 25 samples over their rotated footprint, with level foundation tops and terrain-following skirts. Building-specific attachments move with their envelope; terrain and hydrological arrays remain unchanged. This does not yet reconstruct road connections or shoreline transitions.
- Removed a fixed 12-metre vegetation placement lift and sampled terrain elevation at the displaced planting position.
- Hid infrastructure diagnostic envelopes, pressure beacons and ecological role markers in the natural landscape view while retaining them in analytical views.
- Removed independent channel depth/velocity clipping that broke discharge consistency; channel shear stress now uses hydraulic radius rather than water depth. Reported slope regularization and supercritical conditions remain limitations of the uniform-flow approximation.
- Replaced the sky's cloud field so it no longer shimmers while the camera turns. Cloud coordinates now come from a view-direction dome folded into a bounded ring by `r/(1+0.3r)`, a map that is linear to first order, monotone, never stretching, and bounded in the far field, instead of a projected ray. Each octave is now faded by an analytic footprint derived from the view ray and split into the fold's angular and radial parts, rather than by screen derivatives of the projected coordinate whose per-pixel rate swings by orders of magnitude across one frame. Measured against a supersampled reference, cloud aliasing over a slow pan fell by 2.3x to 2.5x at the horizon and 2.3x across the sun disc, and frame-to-frame shimmer fell by about 2x. The sky shader now lives in `src/skyEnvironment.js` with its own tests.
- Grounded scanned rocks using their actual thickness and the local terrain normal, preventing the previous block-shaped placement offset from leaving thin scans suspended above slopes. Cached placement transforms are reused during camera motion.
- Removed the map-size-dependent minimum orbit distance that prevented close inspection on large maps. Terrain collision correction remains enabled.
- Supplied neutral vertex colors for unpainted procedural and fallback geometry, preventing black instanced objects when vertex-color materials are enabled.
- Grounded surface details at their displaced terrain positions and bounded their display dimensions instead of scaling them indefinitely with regional grid cells.
- Kept accidental underground camera correction at the same map location instead of retreating along the viewing ray to a distant boundary.
- Rejected malformed water grids, non-finite inputs, and out-of-range river endpoints; excluded aquatic sites with invalid channel dimensions.
- Updated the desktop build's indirect `js-yaml` dependency to 4.3.2 to address [GHSA-2883-xcg3-v3hh](https://github.com/advisories/GHSA-2883-xcg3-v3hh).
- Removed checkerboard underground presentation by reconstructing continuous display colors and filtering rock detail; categorical scientific layers remain unchanged.
- Closed cave branch endpoints, bounded cavity size in shallow columns, and shared the cavity field between clipping, mesh extraction, and camera access.
- Deferred nearby coral and kelp geometry until underwater entry; regional overviews no longer preload or draw meter-scale benthic models.
- Cleared residual orbit inertia when switching volume views and focused underwater inspection on compatible seabed sites.
- Stabilized the sky during camera rotation with a full-screen background, current-frame camera rays, and filtered cloud detail.
- Prevented the camera from entering opaque terrain and exposing culled interior faces; geological cutaways and water remain navigable.
- Added geological inspection lighting and a lighter unclassified base color so underground faces remain visible from below.

### Added

- Gave every wildlife species a real body, and added the first human figure. The catalogue defines 44 species across 22 geometry classes but the anatomy library only carried meshes for the 8 aquatic ones, so the remaining 36 species fell back to assembling a body from generic parts: a red deer, a moose and a zebra were drawn from the same torso and leg pieces. Fourteen terrestrial classes now have anatomies, each split into the morphotypes that are genuinely different animals rather than one rescaled quadruped — the ungulates are a deer, a moose and a zebra, the birds a long-legged wader, a soaring raptor and a flightless penguin, the pachyderms an elephant with a ringed trunk and tusks, a giraffe whose neck is a substantial share of its height, and a bison with a shoulder hump and shaggy skirt, and the semi-aquatic class an otter, a rodent with a broad flat paddle tail, and a pinniped with swept flippers rather than legs. Species assets now resolve 44 of 44, up from 8. The morphotype is a property of the species rather than of where an individual stands, because the renderer's generic rule derives an instance variant from its position, which for an animal would draw one species as a deer in one place and a moose in another and change which animal it is as the herd moves. `humanAnatomy` is the first human geometry in the repository, in standing, walking and seated poses; a figure drawn at regional scale is a stand-in for people and not a depiction of any individual or group, and the proportions are a generic adult morphotype rather than anthropometric measurements.
- Added a human presence layer, the model's first human representation. "Population estimate" in the interface is a wildlife figure, and the built environment previously reported only damage and resilience indices. The layer publishes the built-up land area measured from the model's own cover and infrastructure layers, a relative density index normalised to the region's own mean, and the settlement patches those form with a size class. It deliberately does not publish a head count: absolute population is not knowable from terrain, land cover and infrastructure without a census or a gridded population product, neither of which the repository consumes, so `absolutePopulation` stays null unless a scenario supplies a real density and the field names record which basis they are on.

### Changed

- Gave the subsurface lateral thickness variation instead of one layer stack for a whole region. The volume stores a single reference depth-edge array and every column was read against it, so a 128 km region gave all 4096 columns identical layer boundaries: measured, one distinct boundary set, one top-layer thickness and one joint spacing across the whole area, while the surface derivation claimed its joint spacing came from each column's own bed thickness. The variation now comes from the per-column sediment thickness the model already computes — `columnBedrockDepthM`, derived from root depth, valley fill, slope, complexity and terrain noise, which `inferSubsurfaceLithology` already uses to place the sediment-bedrock contact and which holds 10880 distinct values on a default model. The factor is the column's thickness over the region median, so it is centred on the neutral value and produces both thicker and thinner columns, and it is exactly neutral for a model with no bedrock-depth field rather than silently thinning one. The absolute thickness of the package is still not claimed: that remains the scenario's own depth. The exposed section face and the 3-D voxel slabs place each column at that column's own interfaces, so the display, the stratigraphic profile and the cave anchoring read one geometry and an anchored cave can no longer render in a differently banded slice. The exported layers stay on the reference geometry on purpose: the stored voxel arrays and the cube-coordinate and column CSV exports publish one depth range per layer, which is a reference-depth contract, and the reference array is never rewritten. An earlier attempt that derived the variation from the surface elevation rank was withdrawn after review: it thinned every column by 7.9 percent even on perfectly flat terrain, scaled the bedrock layers below the sediment contact, and was quadratic in the number of columns.
- Cleared the remaining hardcoded geological constants found by the audit. Rock clast shape now follows joint sets and bed thickness instead of a fixed five-plane cut, so a thick massive unit yields blocky clasts and a thinly bedded one yields flat slabs, and its weathering bands are drawn at the real bed thickness. The surface shader's block flattening is now bed thickness against joint spacing rather than a constant. The geomorphology presets draw one band per bed at a declared real bed thickness instead of a fixed count over an arbitrary elevation range. And a saturated voxel's darkening now scales with its porosity, so a saturated gravel changes appearance far more than a saturated granite.
- Derived the terrain's rock and weathered-cover appearance from the underlying lithology instead of one slope/cover/wetness heuristic. Rock mass strength, joint spacing, regolith thickness and a landform class now come from the model's own porosity, permeability and dry density, following published rock-mechanics and geomorphology relations recorded in `src/geoLithology.js`. Joint spacing scales with bed thickness, columnar spacing with cooling-unit thickness, and weathered cover with the balance between weathering production and slope-driven removal, so bare rock, scree, soil and vegetation are apportioned by process rather than by one tuned curve. Scenarios without a subsurface model keep the previous proxy.
- Taught the terrain surface shader the real joint and bed spacings through a new packed `terrainStructure` vertex attribute, replacing fixed procedural cell and bedding wavelengths. A sparsely jointed competent rock and a closely fractured weak one no longer share one cell size, and bedding banding follows the actual bed thickness. Weathered cover and scree are also drawn toward the lithology's own colour.
- Rebuilt river meshes around shared reach sections and separate confluence mouths with triangulated junction patches. Deduplicated display links, screened cycle-affected components, preserved modeled receiver directions and removed the renderer's cell-width clamp.
- Made water animation continuous along network coordinates and preserved inclined surface normals. Reduced high-contrast turf/soil mottling and increased shallow-river surface visibility.
- Conditioned exposed rock and scree display density on vegetation, wetness proxies, sealed ground and active channels. Erosion/deposition diagnostics also affect mineral exposure; these are visual rules, not observed lithology or sediment deposition geometry.
- Rebuilt 21 facility bodies and components with indexed construction geometry, including fitted glazing and reveals, hipped roofs, tank inspection ladders, dam buttresses, terraced stands, and open tunnel/gallery linings. Existing facility placement and simulation inputs are unchanged.
- Added classified construction finishes and removed generic facade/roof overlays from rebuilt building envelopes. Seventeen legacy geometry factories now delegate to the new implementation.
- Refined river ribbons across and along the channel, added depth-dependent transparency and velocity-directed surface animation, and filtered small ripples by screen footprint. Animation is illustrative, not a new fluid solver.
- Added near-view geological lamination and mineral grain, damp soil pore shading, and mineral-dependent terrain roughness. Tunnel and metro types use open entrance/gallery assemblies; they do not excavate a traversable underground network.
- Refined near-view foliage with curved leaf surfaces, raised midribs, tapered edges, and bark shading. Ultra and exhaustive settings retain up to 256 and 384 detailed trees per variant batch, respectively.
- Added filtered soil aggregates, mineral micrograin, and seabed sand detail down to a 2 mm procedural wavelength. These are illustrative shading layers, not additional terrain measurements or collision geometry. This update targets desktop rendering; mobile adaptation is paused.
- Rebuilt rock and scree surfaces with joint planes, mineral banding, and size variation; replaced snow's raised strip assemblies with a continuous wind-shaped surface.
- Consolidated sea and river visibility into one control and removed duplicate river/wetness patches from the surface-detail layer. Renamed the geological diagnostic overlay to distinguish it from the section view.
- Moved aquatic sea-connectivity traversal and river-node classification to Rust with a binary WebAssembly interface, used by the model Worker in browser and desktop runtimes up to 4096 x 4096 cells.
- Migrated aquatic habitat contracts and fallback logic to strict TypeScript. Added active-backend diagnostics, legacy-result parity tests, block/wildlife comparisons, and allocation-lifetime checks.
- Replaced bright river lines with hydraulic-width water ribbons and curved display centerlines. Routing data is unchanged; sub-grid curves are not surveyed bathymetry.
- Closed terrain into a solid display block with elevation-following sides, modeled underground layers, a base, and a movable geological section. Underground display exaggeration is independent of scientific depth.
- Added a local sky environment, sea-level water surfaces and boundary walls, seabed shading, and an underwater camera with depth-dependent fog.
- Clipped above-ground objects with geological sections, excluded hidden terrain from double-click focus, and fitted the overview to narrow viewports.
- Kept volume-view controls independent of scientific rebuilds and shared terrain geometry with sea surfaces to avoid duplicating grid buffers.
- Added a natural-surface view with locally generated rock joints, strata, soil grain, vegetation mottling, and wetness-dependent roughness; analytical palettes remain separate.
- Filtered subpixel terrain detail by viewing footprint and packed surface weights into four bytes per vertex, without additional mesh subdivisions or texture downloads.
- Matched terrain normals across tile boundaries and refreshed neighboring normals and culling bounds after height edits.
- Rebuilt broadleaf and conifer crowns with branched stems, folded leaves, and per-vertex foliage tones. These are procedural visual assets, not measured tree architecture.
- Added screen-size foliage LOD with shared distant meshes and a 128-instance close-detail limit per species variant batch.
- Preserved indices, UVs, and colors when combining procedural model parts, reducing repeated vertices and reconstructing smooth normals after deformation.
- Replaced transparent crown shells with opaque, double-sided leaves to resolve overlapping-canopy depth ordering.
- Reorganized the public documentation around project goals, functional systems, scale, computation, data, and validation boundaries.
- Replaced the outdated preview with current local Electron captures and a compact animated overview.
- Condensed historical release notes to user-visible and compatibility-relevant changes.

## [0.6.0] - 2026-09-04

### Added

- TypeScript contracts for 3D detail budgets, material classes, geometry variants, and diagnostics.
- Automated canvas-pixel checks for the Electron smoke test.

### Changed

- Added multiple deterministic forms for vegetation, terrain details, buildings, facilities, and wildlife.
- Applied separate mineral, organic, water, glass, metal, masonry, wildlife, and technical materials.
- Increased detail budgets for the three rendering quality levels while retaining grid-aware instance limits.

### Fixed

- Reduced repeated silhouettes across nearby procedural objects.
- Corrected depth writing for transparent water, glass, and vegetation surfaces.
- Prevented transient blank frames from passing desktop smoke verification.

## [0.5.1] - 2026-09-03

### Added

- Recoverable TypeScript clients for model and Rust WebAssembly workers.
- Failure and lifecycle tests for worker crashes, cancellation, malformed messages, and transient loading errors.

### Fixed

- Restored model generation after worker failures instead of leaving later requests unresponsive.
- Allowed Rust WebAssembly transport recovery after errors and timeouts.
- Prevented normal page shutdown from starting a fallback rebuild.
- Updated affected npm dependencies and added a high-severity audit to CI.

## [0.5.0] - 2026-08-13

### Added

- Rust output for terrain, slope, MFD routing, contributing area, discharge, evapotranspiration, runoff, retention, recharge, storage change, and residual layers.
- Two-phase validation and atomic working-layer commits for grids up to 512 x 512.
- JS/Rust comparison metrics and rollback tests.

### Changed

- Moved model-worker orchestration to TypeScript.
- Rebuilt rivers, hydraulics, groundwater, hazards, infrastructure, ecology, wildlife, statistics, and 3D state after successful Rust commits.

### Fixed

- Preserved managed runoff retention across the browser-to-Rust boundary.
- Used validated graph topology when rebuilding downstream systems.
- Included Rust execution in the displayed model runtime.

## [0.4.0] - 2026-08-13

### Added

- `geolab-wasm`, using the shared Rust core in static-browser mode.
- A dedicated Rust worker, validated memory ABI, TypeScript transport contracts, and cross-runtime tests.

### Changed

- Unified native and WebAssembly capability declarations in `geolab-core`.
- Expanded local builds and CI to cover TypeScript, native Rust, WebAssembly, and ABI execution.

### Fixed

- Enabled Rust verification without a native HTTP service.
- Added WebAssembly MIME handling to the local Electron server.

## [0.3.0] - 2026-08-13

### Added

- Freeman-style MFD routing with sparse fractions, topological accumulation, and D8 compatibility.
- Time-stepped groundwater storage, baseflow, overflow, and mass accounting.
- Sediment detachment, transport capacity, deposition, export, and a separate sediment ledger.
- Habitat suitability, patch accounting, resistance connectivity, barriers, and bottleneck diagnostics.
- Twelve independent process gates and deterministic process tests.

### Changed

- Expanded browser and desktop verification to include routing, groundwater, sediment, habitat, and declared simulation periods.

### Fixed

- Separated period discharge from annualized discharge.
- Preserved explicit zero groundwater storage.
- Corrected subsurface resampling and sediment routing inputs.
- Normalized insignificant floating-point closure noise.

## [0.2.0] - 2026-08-13

### Added

- Rust workspace with typed scenarios, validation, depression filling, slope, routing, hydroclimate partitioning, and process gates.
- Loopback-only Axum service with bounded requests, concurrency, cell counts, and execution time.
- Cross-system coupling ledger and Unity/Unreal terrain interchange packages.
- Ecological blocks, species niches, carrying capacity, trophic support, integrity diagnostics, and wildlife release screening.
- Scenario synthesis, evidence coverage, provenance, local selection focus, and lifecycle diagnostics.

### Changed

- Adopted FAO-56-structured reference evapotranspiration and an NRCS curve-number runoff constraint.
- Separated requested, supplied, and unmet infrastructure water demand.
- Corrected cell support area for volume accounting.
- Rebalanced the displayed proportions of vegetation, wildlife, and built assets.

### Fixed

- Corrected local retention so it applies to generated local runoff before routing.
- Removed unsupported infrastructure storage from annual water supply.
- Added independent water-closure and MFD receiver checks.
- Corrected engine row order, origins, English file controls, drawer focus, cleanup, and startup reporting.

## [0.1.0] - 2026-08-11

### Added

- English and Simplified Chinese interfaces.
- Local Three.js and Electron runtime.
- Initial terrain, climate, hydrology, ecology, infrastructure, import, and export workflows.

### Status

- Established the teaching and exploratory prototype baseline without predictive-performance claims.

[Unreleased]: https://github.com/laiyukai910-star/geolab-128/compare/v0.6.0...HEAD
[0.6.0]: https://github.com/laiyukai910-star/geolab-128/compare/v0.5.1...v0.6.0
[0.5.1]: https://github.com/laiyukai910-star/geolab-128/compare/v0.5.0...v0.5.1
[0.5.0]: https://github.com/laiyukai910-star/geolab-128/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/laiyukai910-star/geolab-128/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/laiyukai910-star/geolab-128/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/laiyukai910-star/geolab-128/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/laiyukai910-star/geolab-128/releases/tag/v0.1.0
