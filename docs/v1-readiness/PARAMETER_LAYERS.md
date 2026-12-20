# Parameter Catalogue

The model computes about a hundred and thirty raster fields. The workspace used to expose fifty-eight
of them, which left the tool reading as an illustration: the quantities a reader would ask for first —
how deep the water is in metres, what the factor of safety is, how far down the bedrock sits — were
computed and then never shown.

The catalogue closes that gap. It is one table (`outputs/geo-sim/src/parameterLayers.js`) and it drives
three things at once: the colour of a layer, the key that explains it, and the picker that offers it.
They cannot disagree, because they read the same numbers.

## What It Adds

| Group | Layers | Examples |
| --- | --- | --- |
| Hazard, physical units | 5 | Flood depth (m), flood velocity (m/s), slope factor of safety, water balance (mm), fine fuel moisture |
| Hazard, current time | 7 | The four hazard screens and their combined index as the simulation clock stands, plus the vegetation the scenario projects |
| Hydrology and hydraulics | 7 | Channel depth and width (m), bed shear stress (Pa), sediment transport index, annual runoff depth and volume, hydrologically filled elevation |
| Flow direction | 3 | Flow bearing (a compass wheel), primary and secondary receiver fractions |
| Subsurface | 6 | Bedrock depth and water table depth (m), subsurface storage (mm), fracture and liquefaction risk, inference reliability |
| Surface properties | 4 | Canopy roughness length (m), canopy interception capacity (mm), vegetation resilience, wind exposure |

Each entry states the field it reads, the unit that field is in, and the range it was given. A layer
whose field is constant, or that varies across a few percent of its range, is drawn flat and tells a
reader nothing, so those fields were left out rather than given a layer: relative humidity, the
water-budget residual, the imported-source count and the aquifer volume are all effectively constant
without imported data. A field that already has a layer is not catalogued twice.

## Reading A Layer

A ramp is chosen per layer from a small shared set, one ramp per meaning rather than one per layer, so
two layers that look alike mean alike: water quantity runs pale to deep blue, depth below a surface
runs pale to dark, hazard runs green through amber to red, and **factor of safety runs the other way**,
because a low number is the dangerous end. A water deficit is the one diverging ramp, running from
surplus through a neutral middle to deficit. No-data cells are drawn in a neutral grey rather than as
the bottom of a ramp.

Every layer the picker offers carries its unit and both ends of its ramp in the analysis legend, and a
logarithmic layer says so on the key, because a reader cannot tell a log axis from a linear one by
looking at the colours. Two layers are exempt and say why: the natural surface and the hypsometric tint
are views rather than fields, and `BASE_VIEW_NOTES` in `src/layerKeys.js` records that.

The layers that predate the catalogue — precipitation, temperature, velocity, shear, sediment, erosion,
deposition, the hazard screens, slope, the vegetation family, the soil water family, curvature, TPI,
roughness and the rest, forty-four in all — draw their ramps from inside the model's own colour
function. Their keys are therefore not written by hand: `tools/gen-layer-keys.mjs` reads the
`colorForValue` branch table, extracts each ramp, diverging scale, log scale and class palette, and
emits `src/layerKeys.js`, which `LAYER_LEGENDS` spreads in. A key that disagreed with the map would have
to disagree with the source it was read from. Three layers genuinely have no single scale — flow
accumulation is normalised per scenario, and the subsurface and wildlife layers are composites — and
they are keyed by a sentence plus, for flow, the gradient itself.

Two assertions keep this from rotting. `tests/layerCatalog.test.mjs` requires a key of every layer the
picker offers, requires the key's kind to be one the legend panel can draw, and compares each extracted
ramp's stop count with the branch it came from. `node tools/gen-layer-keys.mjs --check` fails if the
committed file is not what the generator produces, and CI runs it.

Colour modes that already had hand-written keys — aspect's wheel, discharge's log ramp, stream power's
channel background — keep them: they carry detail a mechanical extraction would drop, and the generator
fails if a mode it defers has no such entry.

## Limits

The domains are the ranges these fields reach in a default scenario at 64 km, measured before each
layer was added and asserted by `tests/parameterLayers.test.mjs`, which also checks that the model's
own colour function and the catalogue agree cell for cell. A scenario outside those ranges saturates at
the end of the ramp rather than rescaling, which keeps two maps comparable but hides the difference
between two very large values.

These are modelled quantities. A flood depth is the screening model's depth on its own surface, not a
surveyed flood extent; a factor of safety is a limit-equilibrium screen, and a high value means the
screen found no driver rather than that the slope is safe; channel width is a hydraulic geometry
estimate, not a survey or the stroke width of the overview map. Each entry says so in its own note.
