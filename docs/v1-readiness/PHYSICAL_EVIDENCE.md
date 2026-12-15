# Internal consistency checks

GeoLab checks computed fields separately from their visual representation. Passing
these checks establishes neither measurement accuracy nor suitability for engineering
design. The aggregate screening indices are not confidence probabilities.

## Water accounting

The annual surface-column ledger is:

`P + irrigation - demand - actual ET - runoff - recharge - storage change = residual`

Terms are in mm/yr. Storage change is signed: positive values retain water and
negative values release it. This is a column partition, not a complete coupled
catchment budget with independently measured boundary groundwater fluxes.
Missing/nonfinite inputs are invalid evidence, not zero flux. An absent irrigation
layer means no configured irrigation; an existing layer must be complete and valid.

Every sampled land cell is checked against both the equation and its stored residual.
The absolute tolerance is `0.01 mm/yr + abs(input) * 1e-6`. A local failure is not
hidden by the mean score. Reports include mean/max absolute residuals, failed-cell
counts and invalid-field examples. These tolerances are numerical checks, not
observational error bars or externally certified acceptance limits.

The balance is a partition, not an independent estimate of each term: recharge is a
fraction of the water left after runoff, and storage change is the remainder of that
same step, so a stored residual of zero confirms the implemented arithmetic rather than
hydrological accuracy. An authoritative kernel commit replaces actual ET and the
partition terms; the surface water balance is then re-derived from the committed terms,
and the runoff coefficient is the fraction of post-demand, post-ET water that the kernel
routed rather than a fraction of total input. The working layer's sea mask is retained,
so open water does not acquire a land balance. Without that re-derivation the inspector,
hazard and ecology readers would keep the working-layer ET's balance while the report
used the committed ET.

## Routing

- D8: check its active receiver.
- D-infinity: check both active receiver fractions, their sum, adjacency and state.
- JavaScript MFD: reconstruct the existing slope-weighted fractions for comparison.
- Rust authoritative mode: read the solver's actual CSR targets and fractions.

Each receiver must lie in the grid, be a distinct neighbouring cell, and receive at
least its allocated contributing area. Elevation tolerance is 0.05 m; accumulation
tolerance is the greater of 1e-6 model units and 1e-6 of the allocated contribution.
Partition-sum tolerance is 1e-6. This lower-bound check is not a proof of global
flow conservation, topology acyclicity or measured river discharge.

Two additional checks operate on complete networks up to 262,144 cells:

- Kahn's algorithm must visit every grid node. Unvisited nodes identify a cycle
  or nodes downstream of one; the report does not mislabel every unvisited node
  as a cycle member.
- Each stored contributing area must equal local source area plus weighted incoming
  contributions. The sum at terminal nodes must equal the total source area.
  This catches both missing contributions and artificially inflated accumulation.

The JavaScript solver adds local support only on land; Rust's current routing kernel
adds it on every grid cell. The ledger states which convention it checks. A difference
between these source conventions is not treated as a numerical conservation failure.
Local area tolerance is `1e-7 km2 + 2e-6 * max(abs(actual), abs(expected))`;
outlet tolerance is `1e-7 km2 + 1e-5 * total source area`. These account for floating
point accumulation, not hydrological uncertainty. Ledger equality establishes area
accounting, not discharge accuracy or a complete basin water balance.

D-infinity's numerical transport includes every positive secondary fraction.
The 0.1% display significance threshold no longer discards water or area.

## Coverage and interpretation

The report records sampled grid count, total grid count, land sample count and stride.
Grids above 262,144 cells use systematic sampling; unsampled defects can be missed.
Full-network topology and area checks are explicitly unevaluated above this limit,
to bound audit memory; sampling cannot prove global acyclicity or area conservation.
Array dimensions are checked regardless of stride. Checks with no relevant observations
are marked `not-evaluated`, not passed. Any failed check prevents the overall report
from receiving a coherent/conditional screening classification.

Ecological carrying capacity is treated separately from numerical constraints:
finite population overshoot requests review, while negative/nonfinite population
or capacity values fail integrity checks. The current population model permits
limited transient overshoot; the checker must not call that a conservation error.

JSON and CSV exports retain coverage, tolerances and numerical diagnostics. The
Export drawer shows check statuses and up to eight invalid-field examples. Field
record counts are not counts of unique failed cells.

## References

- [USGS Circular 1308: Water Budgets](https://pubs.usgs.gov/publication/cir1308),
  for water accounting and changes in storage.
- [TauDEM: D-Infinity Flow Directions](https://hydrology.usu.edu/taudem/taudem5/help/DInfinityFlowDirections.html),
  for partitioning flow between neighbouring downslope cells.

References establish methodological context; they do not validate GeoLab's outputs.

## Geographic coupling links

The event ledger follows eleven physical gates with eleven cross-system links. Two were added
for geographic features that drove a hazard the ledger did not yet follow: wetness against
slope failure (with root cohesion as the resisting term) and imperviousness against flood
hazard. A third claims a chain the landslide screen already computed but the ledger did not
follow: fracture and liquefaction risk read from the subsurface columns raise slope-failure
risk. Each names the fields it links and carries its own measured evidence, so a reader
can see which systems were related and how strongly.

Two further candidates were measured and are **not** claimed. Steepness against slope
failure measures r = -0.008 across land cells, and drought stress against wildfire risk
measures r = -0.253: in this model fuel grows where it is wet, so a drought-to-fire link
is not supported by the fields it would be asserted from. Both are published in the
ledger's diagnostics, because a measurement that contradicts the expectation is worth
keeping and a coupling that fails its own evidence is not worth claiming.

The instrument matters as much as the number. Measured across every cell, drought against
wildfire reads +0.562 and imperviousness against flood hazard reads +0.687, because both
fields are zero at sea: the correlation was reporting the land/sea split rather than the
relationship. The ledger samples land cells only, so the same pairs read -0.253 and +0.180
there. A bivariate correlation between two geographic fields also largely reports the
climate they share — soil water capacity and drought stress correlate at +0.726 across the
map while the drought equation itself subtracts capacity, and holding temperature fixed
does not repair it. These scores are screening evidence, not validation, and a link that
matters should be checked by perturbation rather than by correlation; the exported report
now does that for all eleven links, as the next section describes.

Adding the two hazard links moved the coupling integrity index from 0.933 to 0.883. The
subsurface-to-landslide link brings the ledger to eleven links and moves the index to 0.858
at 128², with `water-mass-movement` still the limiting link. The headline number went down
because the ledger now follows more relationships, which is the direction it should move
when coverage grows and the new evidence is weaker than the average.

## Driver perturbation audit

The coupling report exported from the drawer carries the perturbation check the
correlation section asks for. The live ledger keeps the fast correlation screening; the
export perturbs one driver per link, re-runs the stage that should carry the change on
the displayed model, and compares the target on the same cells.

| Link | Driver perturbed | Target(s) | Domain |
| --- | --- | --- | --- |
| atmosphere-water | precipitation +10% | local runoff, groundwater recharge | land |
| terrain-atmosphere | relief +15% | wind speed, precipitation | land |
| soil-water | infiltration capacity +10% | runoff coefficient | land |
| water-subsurface | groundwater recharge +30% | water table depth, subsurface storage | land |
| water-geomorphology | annual discharge +20% | stream power, erosion risk | channel cells |
| ecology-stability | root cohesion +10% | erosion risk, landslide risk | land |
| human-water | impervious fraction +10% | runoff coefficient | land |
| water-ecology | precipitation +10% | vegetation cover | land |
| water-mass-movement | wetness index +10% | landslide risk (wetness rises it, root cohesion lowers it) | land |
| subsurface-hazards | fracture and liquefaction risk +10% | landslide risk | land |
| built-flood | impervious fraction +10% | flood hazard | land |

A signed target `propagates` when at least 25% of eligible cells respond, at least 80% of
the responders move in the claimed direction, and the median relative change is at least
0.2%. A target without a uniform expected direction (`terrain-atmosphere`) must move at
least 25% of eligible cells with a mean absolute relative change of at least 1%. A link
takes the weakest status of its targets: `partial`, `wrong-sign` (under half the
responders agree with the claim) or `no-response` (no eligible cell moves). The summary
adds a `causalIntegrityIndex` — 1 for a propagating link, 0.6 partial, 0.15 wrong-sign,
0.1 no-response — beside the correlation-based `couplingIntegrityIndex`.

The audit found one dead chain, and this change fixes it. `groundwaterRechargeMm` was
reported by the annual water partition, but `computeSubsurfaceVolume` derived a second,
local recharge proxy from water balance and conductivity and never read the reported
recharge: perturbing `groundwaterRechargeMm` by 30% moved no water table at all. The
subsurface now uses the budget recharge — a share of precipitation, `0.35 + 2.3·R/P`,
keeping the former 0–1.35 index range — so the same perturbation raises the water table
in every land column and lifts subsurface storage. The legacy proxy remains only as a
fallback for a model evaluated without a water budget. In the default scenario the audit
reports eleven propagating links; in a dry canyon scenario `terrain-atmosphere` and
`water-mass-movement` come back `partial` because the terrain is flat and most landslide
screens sit at their lower clamp, which is the honest reading of a weak local response
rather than a claim that the link is absent.

The audit is a structural test of the model's own equations, not a field experiment. It
shows that a change in a driver reaches its target with the stated sign and a measurable
size; it does not estimate real-world sensitivity. After an authoritative Rust commit the
probes exercise the JavaScript stages downstream of the committed layers, not the kernel's
own response to a perturbed driver.

## Regression checks

Run `node outputs/geo-sim/tests/physicalEvidence.test.mjs`,
`node outputs/geo-sim/tests/physicalCouplingInterop.test.mjs`,
`node outputs/geo-sim/tests/couplingPropagation.test.mjs`, and
`node outputs/geo-sim/tests/modelKernel.test.mjs` from the repository root.
`couplingPropagation.test.mjs` checks that every claimed link transmits its driver at the
default scenario and that a link whose driver never moves its target is reported dead.
`node outputs/geo-sim/tests/routingAudit.test.mjs` checks cycles, source conventions,
inflated area and D-infinity's small secondary branches.
The browser check `physicalEvidence.browser.mjs` verifies both interface languages,
drawer layout and the downloaded report against the displayed model's evidence.
