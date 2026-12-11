# Model Construction and Surface Rendering

Rendering geometry is separate from terrain elevation, hydraulic state, ecological
abundance, and facility placement. All assets below are generated locally and ship
with the desktop application.

## Detail Tiers And Geometric Precision

The workspace offers four detail tiers — high, ultra, exhaustive, closeup — through
`proceduralDetailProfile` in `src/assetPipeline.js`: radial 14/24/40/64, curve
9/18/32/48, lobes 6/10/16/24, bars 7/12/20/30, repetitions 8/14/22/32, surface segments
12/24/40/64, organic subdivision 1/2/3/4 and bevel segments 1/3/5/8. The tier is a
precision claim, so `tests/geometryPrecision.test.mjs` holds it to one: all 216 built
catalogue entries — 166 procedural components and 50 organism morphotypes — must produce
strictly more triangles at each step, and the profile itself must ascend in every field.
The closeup rung is opt-in; ultra remains the default, and the closeup budget raises the
pixel-ratio cap, supersampling factor and instanced budgets rather than changing what a
default scenario builds.

The claim was false in five ways before that test existed. The catalogue collapsed
ultra onto exhaustive for every organism, so the viewer showed two tiers as one mesh
while the anatomy builder had a ladder of its own (18/32/48 chords at the time). Seven
procedural components never read the tier at all, including a canal bank that was two
raw wedges and a box — thirty-six triangles at every setting. Eleven rock, debris and
foliage lumps called `deformedPolyhedron("high", …)`, pinning the coarsest subdivision
wherever they appeared. Twenty-nine thin rods — railing bars, stay wires, stalk stubs,
downpipes — carried a literal five to nine radial segments, and three extruded sections
hard-coded `"ultra"` inside themselves. Thin rods now refine at half the radial rate
through `slenderRadial`, with a floor of six where a cylinder stops reading as a
polygon; a limb, which is read as a silhouette in the viewer, takes the full rate and
gains height segments with the tier.

Refinement has to be real rather than nominal. Subdividing a straight edge adds
coplanar triangles and no precision, so a component without curvature — a slab, a
marking, a gauge board — refines through its chamfers and cap resolution, and the four
components that had neither were rebuilt: the bank as an extruded section, the rail as a
section whose head is sampled as an arc of four to twelve chords, and the rack and
gantry with tier-scaled bracing. Every asset keeps its unit footprint: a brace that
reached past the posts would enlarge the rack rather than detail it, which the envelope
tests check.

Two families are outside this ladder and say so: the 32 bundled CC0 nature-kit models
and the scanned rock reference are fixed meshes, so their precision is whatever the file
carries and the tier cannot refine them.

## Facility Geometry

The construction factory replaces 21 body/component templates. Facility types
reuse these components; this is not a claim that every facility has a new,
individually authored model.

| Templates | Geometry |
| --- | --- |
| Setback tower, courtyard midrise, L-plan lowrise, civic building | Fitted windows, mullions, raised sills, roof cornices, closed building bodies |
| Industrial building, hipped roof | Recessed loading doors, roof courses, capped ridges, service exhaust |
| Tapered landmark | Revolved shell, continuous floor rings and roof cap |
| Process tank, water-tower tank | Domed lid, seam rings, inspection ladder and service pipe |
| Dam, spillway, bridge pier | Buttresses, gate ribs, stepped chute, bearing pads and foundations |
| Road, solar panel | Crowned pavement, curbs, cell divisions and busbars |
| Turbine blade | Spanwise tapered, twisted closed section; not an aerodynamic design |
| Greenhouse, stadium, observatory | Roof ribs and panels, continuous terraced bowl, slotted dome |
| Crane boom | Longitudinal chords, diagonal bracing and hoist cable |
| Tunnel portal, utility gallery | Open arch, lining ribs, invert slab, ceiling fixtures and service pipes |

All templates retain normalized placement bounds, finite vertex colors, indexed
buffers and quality tiers. Per-vertex roughness and metalness distinguish glazing,
metal fittings and masonry within the same instanced assembly. Existing site-specific colors still tint the assemblies.
Generic facade grids and extra roofs are suppressed on integrated envelopes to
avoid detached or intersecting details. Service yards and facility-specific
equipment remain separate.

Other registered components retain their existing geometry. Classified masonry,
metal, glass, technical and constructed-mineral finishes add filtered material
variation; a material update alone is not counted as a geometry rebuild.

## Underground Structures

Tunnel and metro facility types use open entrance/gallery assemblies rather than
solid building blocks. Their passages have geometric holes, checked with raycasts.
These are entrance-scale display structures. They do not carve the terrain,
generate a connected underground transport network, or alter groundwater flow.
Natural cave display and geological cutaway controls remain separate.

## Asset Surface Finish

Procedural meshes carry vertex colour, and a vertex colour cannot show a mortar joint, a brushed
panel, bark fissures or a rain streak. A shared finish layer supplies those per fragment, so an asset
family reads as the material it claims rather than as one flat shell. It adds no attribute, no
texture unit and no draw call, and it never writes to a scientific array.

| Family | Finish |
| --- | --- |
| Brick and block buildings | Recessed bed and head joints in running bond, per-block tone, rain streaks, splash-back and dust on upward faces |
| Cast concrete (piers, dams, spillways, linings, slabs, bowls) | Formwork board marks, tie-hole positions, pour blotching, aggregate at the surface and lime run-out — no courses |
| Rendered and plastered walls | Trowel swirl, patch repairs, hairline cracks and splash-back |
| Roofs | Overlapping tile courses with a stepped lip, per-course tone, streaks below the ridge, moss on the lowest courses and a ridge cap |
| Roads, runways, aprons, platforms | Cast slab joints, aggregate, polished wheel paths, edge grit and shrinkage cracks |
| Paved plazas and courts | Slab paving with joint sand, foot and tyre polish along the routes taken, and moss in the joints that hold water |
| Rolled structural steel | Mill-scale finish along the rolling direction, with rust gathering on upper faces and bleeding down the member |
| Galvanised steel | Crystalline zinc spangle, matte rather than shiny, with white zinc-oxide staining below |
| Painted steel | Paint film: chalking, chipping to primer, and rust bleeding out of the chips |
| Stranded cable | A helical strand lay that rotates with height, with dirt packed in the grooves |
| Moulded composites | Gel coat with a faint mould weave, non-metallic and not corroding |
| Plate-steel tanks and vessels | Rolled-brush streaks, panel seams, soiling and oxidation |
| Glazing | Panel-to-panel reflection variation, panel grid, dust and rain film |
| Horticultural glazing | Condensation banding, dirt along the glazing bars, and an algal film near the ground |
| Markings, gauge boards, signs | Paint wear, dirt at the marking edge, aggregate grain |
| Vegetation | Leaves separated from wood by the vertex colour the reader sees, with bark fissures, leaf mottling, canopy depth and lichen |
| Sports turf | Mowing stripe, blade grain, worn and dry patches |
| Timber and woven screens | Grain, growth rings, shakes and grey weathering; weft, warp, slack and edge dirt |
| Animals | Fleece, guard hair, dappling and damp lower body |
| Rock, talus, snow, levees, stone walls | Four separate mineral variants: fissures and moss, wind-packed sintered snow, aggregate and rill erosion, coursed stone |
| Water ribbons | Capillary ripples, shallow-edge foam and a depth response |

A material class says which family a surface belongs to; it does not say what the object is made of. The
classes are therefore subdivided by nature, because one brushed sheet pattern was drawing the same
surface on a cable, a lattice tower, a painted mast and a moulded turbine blade, and one brick course
was being laid on a bridge pier, a spillway, a tunnel lining and a stadium bowl. The split is data: a
kind maps to the nature it is made of, and the nature selects the pattern set.

A surface is measured against the extent it covers, not against the instance's height alone: a pavement
slab is metres wide and centimetres thick, so road, field and timber patterns are sized across the
instance's width while wall and roof patterns are sized by its height. A sports field, a timber
sleeper and a woven screen take the organic profile rather than the masonry default they inherited,
and a roof takes the matte mineral profile instead of a wall's.

Patterns are anchored to the instance transform and written as proportions of the instance, so a 150 m
display tower and a kiosk read the same, a rotated instance keeps its courses horizontal and its
streaks vertical, and two neighbouring copies of one model do not share a pattern. Every wavelength is
band-limited against the on-screen pixel footprint, so detail the screen cannot resolve fades toward
its mean instead of aliasing. These are illustrative finishes: a course spacing is a display
proportion, and rust, lichen and staining are synthesised rather than simulated.

Base colour only, and the same wall with the finish applied:

![Base colour on a facility wall](media/asset-finish-before.png)

![The same wall with masonry joints, weathering and splash-back](media/asset-finish-after.png)

One specimen per asset family, drawn through the production path:

![Asset families with their procedural finishes](media/asset-finish-specimens.png)

A pavement slab, before and after. The slab is metres wide and centimetres thick, so its pattern is
sized across the surface it covers; measuring it by the instance's height, as a wall is, would put
every joint below a pixel. An earlier version of this pipeline filed pavements, sleepers, screens and
a sports field under the masonry default, which drew courses of brick on all of them.

![Pavement base colour](media/asset-finish-pavement-before.png)

![Pavement with cast slab joints, aggregate and polished wheel paths](media/asset-finish-pavement.png)

The fixture is `outputs/geo-sim/tests/fixtures/material-finish.html`. It takes the geometry from
`createProceduralGeometry` and the material class from `proceduralMaterialProfile`, so it cannot
drift from what the workspace draws. Use `?shot=close&class=<kind>` for a single specimen, and
`?version=before` for the same camera without the finish.

## Terrain and Water

Soil aggregates, mineral grain and damp pore shading use continuous local
coordinates. Screen-footprint filtering suppresses detail too small to resolve.
Procedural millimetre-scale shading is not millimetre-resolution terrain data.

River geometry carries modeled channel depth, local downstream direction and mean
velocity. The renderer uses these for depth tint, fading banks, two downstream wave
trains at different wavelengths, flow-aligned broken water where the channel is
shallow or fast, and a gloss that increases with modeled depth. It does not recompute
discharge or simulate turbulent fluid motion, and broken water is a readability cue
rather than a turbulence model.
Width remains bounded for the regional display grid; smoothed centerlines are
not surveyed channel geometry.

Real streamflow assessment depends on cross-section and velocity measurements,
not on the appearance of animated water. See the
[USGS streamflow measurement overview](https://www.usgs.gov/water-science-school/science/how-streamflow-measured).

Geological surfaces add filtered lamination and mineral micrograin while retaining
existing cave clipping and inspection lighting. They also carry seepage streaks that
run down the face and cross-cutting mineral veins that ignore the bedding, and cave
speleothems take the same mineral finish. They do not infer observed strata, and a
synthesised vein is not a mapped structure.

## Reference Asset Pipeline

The right-hand analysis drawer includes **Scanned reference model** and
**Return to sandbox**. The reference viewer supports orbit and close inspection
without rebuilding scientific fields. Large-map orbit distance no longer prevents
meter-scale inspection.

The first bundled reference is [Poly Haven Rock 09](https://polyhaven.com/a/rock_09),
distributed under [CC0](https://polyhaven.com/license). Its source mesh and 2K
base-color, tangent-space normal and packed surface maps are processed in local
Blender and embedded in GLB. This is an external reference, not a GeoLab-authored
scan. The pipeline retains its irregular mesh and UV mapping rather than
approximating its shape with assembled primitives.

- Detailed mesh: 12,416 triangles, 5,925,872 bytes including textures.
- Distant mesh: 2,730 triangles, 98,372 bytes; shares the detailed material.
- Its 2K maps are filtered at the device's maximum anisotropy, and the mineral finish adds the dust,
  lichen and grain a photographed albedo cannot know, sized by the scan's own measured bounds.
- Runtime files: `outputs/geo-sim/assets/scanned/`; no external asset requests.
- Preparation: run `powershell -File tools/prepare-rock-scan.ps1` with Blender installed.
  The script downloads hash-checked source files only during preparation.
- In terrain: nearby rock batches load a shared reference on demand, preserve its
  proportions and use screen-size LOD. A failed load leaves procedural rocks visible.
- Placement uses the local surface normal and scanned mesh bounds, embedding 12%
  of its thickness in the tangent plane. This is a visual contact approximation,
  not a rigid-body settling simulation or excavation of the terrain.
- Imported coordinates are not independently surveyed dimensions. Display placement
  is illustrative and does not change geology, erosion or collision calculations.

Only this rock reference is integrated so far. Facilities, vegetation and other
organisms retain their existing implementations. More triangles or a normal map
alone do not establish scientific fidelity.

## Desktop Checks

- Reference assets: embedded GLB/PBR contracts, coalesced loading, retries, disposal and section-plane inheritance.
- Asset finishes: every material class the pipeline can assign resolves to a pattern, every registered asset kind is recognised as one that carries a finish, each class and variant compiles against the real chunk source, the class and variant detail is present in the generated shader, and no terrain-detail asset renders with the fallback pattern.
- Live material inventory: each instanced batch in a running scenario is read back with the class and variant it actually resolved to, which is how a flat asset family is caught even when every unit test passes.
- Reference LOD fixture: 1600 x 900 and 2560 x 1440 canvas checks, deferred loading and near/distant switching.
- All registered templates: finite position/color buffers and valid indices.
- All 21 rebuilt templates: increasing geometry detail across quality tiers and stable bounds.
- Tunnel/gallery openings: unobstructed central ray in every quality tier.
- River buffers: direction/depth/velocity attributes, malformed-input checks and scientific data isolation.
- Local inspection fixture: 1920 x 1080 and 2560 x 1440 rendering, pixel checks, orbit interaction and moving river shading.
- Full application: startup, terrain rebuild, analytical views, underwater and geological sections.
- Desktop EXE: bundled local modules and Three.js addon; no remote model or texture downloads.

The inspection scene is `outputs/geo-sim/tests/fixtures/facility-rebuild.html`.
The scanned LOD scene is `outputs/geo-sim/tests/fixtures/scanned-reference.html`.
It uses normalized construction parts with representative display proportions,
not a surveyed settlement. Mobile adaptation is paused.

The implementation uses Three.js
[extruded shapes](https://threejs.org/docs/pages/ExtrudeGeometry.html),
indexed geometry utilities and
[physical materials](https://threejs.org/docs/pages/MeshPhysicalMaterial.html).
