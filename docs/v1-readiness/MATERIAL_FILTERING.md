# Material rendering

GeoLab's procedural materials run locally and do not require texture downloads.
They change shading, not simulation fields, exported elevations or collision geometry.

## Surface families

- Terrain: soil, vegetation, exposed rock and preset-specific finishes. Bedding and
  joint patterns are filtered using their projected size, including coordinate warping.
- Facilities: object-aligned finishes keep panel and masonry patterns attached to
  rotated instances. Projection normals account for non-uniform scaling.
  Merged facilities use their existing per-member roughness/metalness attributes
  to keep wall joints off glazing and metal frames.
- Vegetation and other procedural assets: the shared finish path applies filtered
  relief highlights to their existing class-specific patterns.
- Rivers: depth-dependent coverage fades at dry banks; deep pools are smoother
  than shallow riffles. These remain display cues, not a fluid simulation.
- Sea surface: three filtered wave scales, depth-dependent roughness and broken
  shallow-edge foam. Foam is illustrative, not a wave-breaking calculation.
- Underground: lamination retains its mean brightness when unresolved. Mineral
  stains use the footprint of their stretched coordinates; they are not a
  groundwater saturation measurement.

The shared highlight filter measures the procedural normal change only. Three.js
already handles geometry-normal roughness. No additional draw calls or texture
samplers are introduced; procedural shading still adds fragment work.

## Checks

From the repository root:

```sh
node outputs/geo-sim/tests/materialFiltering.test.mjs
node outputs/geo-sim/tests/assetSurfaceFinish.test.mjs
node outputs/geo-sim/tests/terrainSurface.test.mjs
```

Serve `outputs/geo-sim` locally, then run `materialVisual.browser.mjs` in its tests
directory. `GEOLAB_URL` selects the server (default port 48135), and
`PLAYWRIGHT_MODULE` accepts an absolute path to Playwright's entry module.
The browser check uses installed Chrome, checks actual shader compilation and
nonblank fixture pixels, and captures the original application as well as material
inspection scenes under `outputs/geo-sim/artifacts/material-upgrade/`.

These finishes are not scanned PBR assets and do not add silhouette detail.
