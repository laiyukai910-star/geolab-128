# Terrain Surface Materials

The natural-surface view uses the existing heightfield and a separate procedural
material layer. Elevation, flow routing, soil parameters, ecological inputs, and
process-gate results are unchanged.

## Surface Layers

| Layer | Rendering behavior |
| --- | --- |
| Exposed mineral | Warped cellular joints, interrupted fractures, strata, chips, and granular relief |
| Soil | Multiscale grain, diffuse variation, and roughness |
| Vegetation cover | Broad patches with finer ground-cover mottling |
| Sealed ground | Attenuates natural relief and vegetation tones |
| Wetness proxy | Darkens the base color and reduces roughness |

Rock exposure is a visual slope/cover heuristic, not a lithology inference.
Wetness uses the existing topographic wetness index; it is not measured surface
water or soil moisture. The system does not invent snow cover, mapped fractures,
or additional terrain elevations.

Patterns use continuous three-dimensional local coordinates in metres, before
vertical exaggeration. Their nominal scales range from 160 m patches to 4.5 cm
grit. These scales describe synthesized patterns, not measurement accuracy.
Pixel-footprint filtering suppresses detail that cannot be resolved on screen.
Relief modifies shading normals only; silhouettes, collision surfaces, and
scientific raster resolution remain unchanged.

## Landform Processes

A surface that draws the same rock-and-soil grain whatever shaped the ground is describing the wrong
place. The generator already decides which processes shaped a scenario, and the surface now follows
them: each is a weight the model declares, and each weight gates its own set of patterns.

| Process | Surface |
| --- | --- |
| Wind (dune fields) | Ripples across the wind, winnowed crests, and metre-scale streaks aligned with it |
| Karst dissolution | Solution flutes down the steep faces, rounded clints between them, and runnels at range |
| Ice | Striations along the flow with the rock polished smooth where the ice passed |
| Evaporite crust | Polygonal salt crust with raised, cracked edges and no relief between them |
| Badlands | Close-set rills cutting the steep ground, and the gullies that carry them |
| Volcanic | Angular clinker on the steep ground, smooth rope where the flow ponded |
| Travertine | Cemented rims where the water spills over, smooth floors in the pools behind them |
| Running water | Scoured, polished, slightly darker valley floors |
| Banded strata | Beds of different hardness weathering into ledges and recesses, with per-bed tone |
| Columnar jointing | Lava cooled into a field of standing prisms rather than a bedded rock |
| Frost shattering | Shattered faces above, angular debris fields below |
| Cut terraces | Level treads with sharp risers, a different shape from a natural bed edge |

A scenario that declares none of these draws exactly what it drew before: twelve weights, each in
0..1, all zero. Each process carries a fine scale and a coarse one, because ripples are centimetres
and vanish a few hundred metres away while the field they belong to does not.

Slope drives the one pattern every scenario shares, and it is the one the raster cannot resolve: at a
500 m grid a face is one cell, so chutes and scree appear on ground the grid calls flat. Slope and
aspect are recovered from the shading normal by dividing its horizontal components by the vertical
exaggeration, which returns the surface the model actually solved without adding a vertex attribute.

## Close Comparison

Both captures use the same synthetic 160 m inspection patch, 257 x 257 height
samples, camera, lighting, base colors, and tile geometry. This patch is a
rendering fixture, not a surveyed location or a new selectable simulation extent.

Base color only:

![Base material on the inspection heightfield](media/terrain-close-before.png)

Procedural surface enabled:

![Rock surface with joints and granular relief](media/terrain-close-after.png)

The fixture is stored at
[`outputs/geo-sim/tests/fixtures/terrain-material.html`](../../outputs/geo-sim/tests/fixtures/terrain-material.html).
Serve the browser application and open `/tests/fixtures/terrain-material.html`.
Use `?version=before&shot=close` and `?version=after&shot=close` to compare the
same camera. Omit `shot=close` for the overview. Orbit interaction is available.

## Integration And Checks

- Natural surface is the default view; elevation and other analytical palettes
  retain their original color values without procedural roughness or relief.
- Global heightfield differences provide matching normals on shared tile edges.
- Local height edits also refresh adjacent-tile normals and geometry bounds.
- Material weights require four bytes per render vertex. No additional terrain
  triangles, remote textures, or new runtime dependencies are introduced.
- The terrain regression covers bounded weights, deterministic colors,
  unmodified scientific arrays, analytical colors, shared normals, adjacent-tile
  dirty updates, and updated culling bounds. It is included in CI.
- Local Chrome/Playwright captures passed pixel and orbit checks at
  1440 x 900 and 390 x 844, with no recorded shader or page errors.
- The static application passed offline startup, real drawer-based layer
  switching, and a temperature rebuild through the browser WASM runtime.
  All 13 process gates passed; mean temperature changed from approximately
  12.962 C to 14.462 C when the input increased by 1.5 C.

These materials improve surface appearance, not photogrammetric fidelity. Dedicated
snow, sand, exposed lithologies, eroded cliff silhouettes, and calibrated material
response remain separate work. The shader is specific to the Three.js workspace;
Unity/Unreal exports continue to use their existing heightfields and masks.

## Fjords and Closed Basins

The generic fjord, Icelandic fjord and Geirangerfjord use one synthetic
elevation model with different widths and bends. It includes a submerged
mouth sill, an overdeepened inner basin and side valleys that meet the main
trough above its floor. At the preset sea level, the marine cells connect to
the mouth. The geometry follows the [NPS glacial landform guide][nps-fjord]
and [NASA's fjord profile description][nasa-fjord]. Depths are scenario values,
and the model does not solve marine circulation.

The generic playa and Uyuni reference use a low-relief pan surrounded by
alluvial aprons and higher terrain, following the [USGS playa description][usgs-playa].
Priority-Flood starts at the pan's lowest cell as well as at the map boundary
when the procedural pan lies above sea level and the entire perimeter is
higher than its floor. An imported DEM or bathymetry uses the ordinary outlet
policy. `boundaryLowerBoundM` is the minimum perimeter elevation. A spill
saddle requires its own delineation.

The terrain drawer shows the contributing area of the inland terminal.
The report separates annual inflow to the terminal from surface runoff across
the map boundary. These values describe routed water; lake stage, evaporation
from standing water, seasonal overflow and salt chemistry are outside this
calculation. The browser keeps JavaScript routing for an active inland terminal
because the Rust solver currently uses external outlets. Regression tests
check shoreline connectivity, cross sections, rim edits and contributing-area
and runoff closure in D8, D-infinity and MFD.

[nps-fjord]: https://www.nps.gov/articles/ushapedvalleysfjordshangingvalleys.htm
[nasa-fjord]: https://science.nasa.gov/earth/earth-observatory/hardangerfjord-norway-1269/
[usgs-playa]: https://pubs.usgs.gov/of/2004/1007/playas.html
