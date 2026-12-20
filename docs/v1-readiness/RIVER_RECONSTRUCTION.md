# River Reconstruction

## Routing and width

The desktop workspace defaults to multiple-flow direction (MFD). Scripts using
`createDefaultParams()` retain D-infinity for reproducibility. Only MFD can
use the Rust MFD working layers. Selecting D8 or D-infinity retains that routing
and its accumulated discharge. A full rerun clears the previous fractional graph.
The display follows the primary receiver, not every fractional flow path.

The annual volume at each channel node is divided by 31,557,600 seconds to give
mean flow Q in cubic metres per second. The scenario uses F times Q; F defaults
to 2.35 and ranges from 0.05 to 10. This does not scale annual precipitation,
runoff or discharge. For positive flow, estimated width in metres is:

`max(0.12, 4.8 Q^0.5 F^0.26 (1 - 0.40 C) (1 - 0.24 S*) (1 - 0.16 R*))`

- C is g / (g + 0.08), where g is the smaller positive transverse grade
  to the two adjacent banks. If either side is missing or does not rise, C is zero.
- S* is the square root of the energy slope divided by 0.08, capped at one
  after taking the square root. R* is the root cohesion index clipped to [0, 1].
- Zero mean discharge gives zero width. Grid spacing is not a hydraulic width cap.

The power-law form follows the distinction between downstream and at-station
[hydraulic geometry](https://pubs.usgs.gov/publication/pp252). The coefficients
and terrain modifiers are scenario assumptions, not regional calibrations.

## Hydraulic Computation

Channel normal depth is solved in SI units using the finite rectangular section:

`A = b y`, `P = b + 2 y`, `R = A/P`, `Q = A R^(2/3) sqrt(S) / n`.

A bracketed depth search replaces the wide-channel `R ~= y` approximation.
Velocity is `Q/A`; it is not independently clipped after solving. Mean boundary
shear uses `rho g R S`. Zero discharge gives zero channel depth and velocity.
Unit tests invert 20 independently specified width/depth sections, check stored
Float32 discharge consistency, and exercise dry, invalid and limited states.

The method follows the uniform-flow definition described in the
[USBR Water Measurement Manual](https://www.usbr.gov/tsc/techreferences/mands/wmm/chap02_16.html)
and the [USACE normal-depth model](https://www.hec.usace.army.mil/confluence/hmsdocs/hmstrm/channel-flow/normal-depth-model).
GeoLab does not implement HEC-RAS or HEC-HMS.

Important assumptions remain:

- Width is an estimated regional-grid quantity, not a measured cross section.
- Roughness is estimated from surface properties.
- The flow multiplier is not a calibrated design flood or return-period estimate.
- The existing energy-slope range of 0.00003 to 0.35 is retained and counted when
  applied. A truly horizontal reach has no positive uniform normal-flow solution.
- Depths exceeding the numerical search limit are flagged, not called converged.
- Supercritical conditions are counted. Hydraulic jumps, backwater, structures,
  flood-wave propagation and turbulence require different models.
- Non-channel sheet-flow diagnostics retain their previous approximation.

`stats.hydraulicDiagnostics.normalDepth` records the method, solved/dry/limited
counts, slope regularization, supercritical counts and maximum relative residual.
The solver runs inside the existing model workflow; it is not a new Rust solver.

## Bed change

**Evolve river bed** updates the working elevation field. Each of four experimental
passes recomputes browser hydrology, distributes sediment using the selected routing
fractions, then applies the changes together. The worker can subsequently reconcile
the final MFD hydrology with Rust. A pass is not a year or a calibrated flood.

The procedure follows the supply-versus-capacity distinction described in
[USACE sediment continuity](https://www.hec.usace.army.mil/confluence/rasdocs/rassed1d/1d-sediment-transport-technical-reference-manual/sediment-continuity).
Volumes use constant bulk packing. The capacity proxy depends on reach footprint,
actual bed drop, depth, power and deposition index. Excess incoming material
settles. A deficit permits shear-limited incision resisted by vegetation and roots.
There is no cutting through an adverse bed slope. On bends, outer-bank erosion
and inner-bar deposition are partitions of those totals, not extra sources.
They require suitable adjacent cells and a channel wider than a quarter of a grid
step. A coarse map can therefore show zero bank erosion. Slope redistribution
is a separate simultaneous transfer between nodes.

Signed DEM volume change plus the change in retained sub-precision increments
plus outgoing bulk volume should be near zero. Sea and open outlets count as
export, not offshore deposition. The map shows the signed fluvial change of
largest magnitude in each display pixel. CSV includes every changed fluvial
node, with zero-based column and row, distance from west and north in km,
signed bulk change in cubic metres and equivalent node-average change in mm.
Negative is removal. Neither map nor CSV includes slope relaxation.

In dry areas, the area threshold also screens annual discharge against an
equivalent runoff depth over the threshold area: 100 mm at P/PET <= 0.1,
decreasing linearly to zero at 0.2. External flowline masks bypass this screen.
This heuristic selects channels, not perennial flow or the annual water balance.

## Connected Mesh

The river display graph retains supplied directions and deduplicates repeated
links. Invalid endpoints and cycle-affected components are counted and omitted
from display without changing simulation arrays. The graph has an explicit edge
budget and reports truncation. Components downstream of a cycle are also excluded.

Ordinary reaches share cross-section vertices. At confluences and divergences,
each branch has its own mouth, connected by a star-shaped triangulated patch.
Tests reject edges shared by more than two triangles. Junction display widths may
narrow to prevent overlapping mouths; these are display dimensions only.

Cross sections stop at the first dry bank on either side. A horizontal stage
requires two resolved banks and a centre depth consistent with the local estimate.
Elsewhere the renderer uses depth for shading and fits the ribbon to the terrain.
Triangles split at grid lines and the same diagonals used by the terrain mesh.
The 0.02 m drawing offset prevents coplanar flicker; it is not added to model depth.
This does not excavate channels, generate bathymetry or solve longitudinal profiles.

Overview lines widen subpixel streams and fade when zooming in. They do not
change hydraulic widths. The optional head audit compares endpoint values of
`z + depth + velocity^2 / (2g)` on the original terrain. A downstream increase
over 0.01 m outside coastal links is flagged. Orange means at least one endpoint
was raised by more than 0.01 m for depression routing; pink means other increases.
The counts include checked links even when terrain blocks drawing. A flag is
not proof of reverse flow. Inspect the DEM, filled surface and normal-depth
assumptions before interpreting these locations.

Network coordinates keep animated wave phase continuous at shared vertices.
Flow speed and local Froude number influence broken water. Sediment transport
and deposition indices tint gravel and water; they are not measured concentrations.

## Surface Detail

Vegetation, topographic wetness, impervious coverage and active channel masks
screen exposed rock and scree display density. Erosion and deposition risk affect
mineral exposure. These bounded rules do not infer lithology, grain-size sorting,
rockfall runout or actual deposited sediment thickness.

## Verification

- `outputs/geo-sim/tests/riverContact.test.mjs`: interior triangle clearance over a
  V-shaped depression at three vertical scales, head flags, changing flow, mass
  continuity and switching routing methods.
- `outputs/geo-sim/tests/riverReconstruction.test.mjs`: numerical, graph, mesh,
  model integration and data-isolation checks.
- `outputs/geo-sim/tests/fixtures/river-reconstruction.html`: synthetic junction
  scene using the production river and terrain materials, not a surveyed location.
- Desktop browser checks at 1600 x 900 and 2560 x 1440, with orbit, animation and
  nonblank canvas checks; full-app rebuild and volume views are checked separately.
