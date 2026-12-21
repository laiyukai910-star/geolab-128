import { auditRoutingNetwork } from "./routingAudit.js";

const MAX_SPATIAL_SAMPLES = 262144;

export const PROCESS_METHOD_REFERENCES = Object.freeze([
  {
    id: "usgs-water-budget",
    organization: "USGS",
    title: "Water Budgets: Foundations for Effective Water-Resources and Environmental Management",
    url: "https://pubs.usgs.gov/publication/cir1308",
    role: "Water accounting and signed changes in storage; not site calibration"
  },
  {
    id: "taudem-dinfinity",
    organization: "Utah State University",
    title: "TauDEM D-Infinity Flow Directions",
    url: "https://hydrology.usu.edu/taudem/taudem5/help/DInfinityFlowDirections.html",
    role: "Two-neighbour flow partition and downstream contributing-area checks"
  },
  {
    id: "fao56-reference-et",
    organization: "FAO",
    title: "Crop evapotranspiration - Guidelines for computing crop water requirements (FAO-56)",
    url: "https://www.fao.org/4/X0490E/x0490e00.htm",
    role: "Reference evapotranspiration and atmospheric-demand structure"
  },
  {
    id: "nrcs-direct-runoff",
    organization: "USDA NRCS",
    title: "NEH Part 630, Subpart H - Estimation of Direct Runoff from Storm Rainfall",
    url: "https://directives.nrcs.usda.gov/sites/default/files2/1754923466/Subpart%20H%20%E2%80%93%20Estimation%20of%20Direct%20Runoff%20from%20Storm%20Rainfall.pdf",
    role: "Curve-number event-response screening and hydrologic-soil interpretation"
  },
  {
    id: "usgs-stream-power",
    organization: "USGS",
    title: "Assessment of ephemeral stream channel stability and erosion mechanisms",
    url: "https://pubs.usgs.gov/publication/sir20235145/full",
    role: "Shear-stress and stream-power interpretation for erosion potential"
  },
  {
    id: "unccd-aridity",
    organization: "UNCCD",
    title: "P/PET aridity-zone definitions",
    url: "https://www.unccd.int/sites/default/files/sessions/documents/ICCD_CRIC6_3_Add.1/3add1eng.pdf",
    role: "Climatic aridity screening"
  }
]);

export function buildPhysicalCouplingState(model, params = {}) {
  if (!model?.height?.length || !model?.surface || !model?.hydroBudget) {
    throw new Error("A fully evaluated surface and hydro-budget state is required");
  }

  const len = model.height.length;
  const stride = Math.max(1, Math.ceil(len / MAX_SPATIAL_SAMPLES));
  const seaLevel = finite(params.seaLevel, 0);
  let samples = 0;
  let validWaterSamples = 0;
  let sampledCellCount = 0;
  const invalidFields = {};
  const invalidExamples = [];
  const invalid = (field, index, value) => {
    invalidFields[field] = (invalidFields[field] || 0) + 1;
    if (invalidExamples.length < 8) invalidExamples.push({ field, index, value: String(value) });
  };
  const waterFields = [
    ["precipitation", model.precipitation],
    ["allocatedDemandMm", model.hydroBudget.allocatedDemandMm],
    ["actualEvapotranspiration", model.surface.actualEvapotranspiration],
    ["potentialEvapotranspiration", model.surface.potentialEvapotranspiration],
    ["netRadiationMjM2Day", model.surface.netRadiationMjM2Day, true],
    ["localRunoffDepthMm", model.hydroBudget.localRunoffDepthMm],
    ["groundwaterRechargeMm", model.hydroBudget.groundwaterRechargeMm],
    ["soilStorageChangeMm", model.hydroBudget.soilStorageChangeMm, true],
    ["waterBudgetResidualMm", model.hydroBudget.waterBudgetResidualMm, true]
  ];
  if (model.infrastructureInfluence?.irrigationMm != null) waterFields.push(["irrigationMm", model.infrastructureInfluence.irrigationMm]);
  const routingMode = String(model.flowRouting || "d8");
  const authoritativeRouting = model.rustAuthoritative?.status === "applied";
  const targets = authoritativeRouting ? model.rustFlowTargets : null;
  const requiredFields = [...waterFields, ["filledHeight", model.filledHeight], ["flowAccumulation", model.flowAccumulation]];
  if (authoritativeRouting) {
    if (targets?.offsets?.length !== len + 1 || targets?.indices?.length !== targets?.fractions?.length
      || targets?.offsets?.[0] !== 0 || targets?.offsets?.[len] !== targets?.indices?.length) invalid("rustFlowTargets.shape", null, "invalid CSR shape");
  } else if (routingMode === "dinf") requiredFields.push(
    ["dInfinityReceiver", model.dInfinityReceiver], ["dInfinitySecondaryReceiver", model.dInfinitySecondaryReceiver],
    ["dInfinityPrimaryFraction", model.dInfinityPrimaryFraction], ["dInfinitySecondaryFraction", model.dInfinitySecondaryFraction]);
  else if (routingMode !== "mfd") requiredFields.push(["receiver", model.receiver]);
  for (const [name, array] of requiredFields) if (array?.length !== len) invalid(`${name}.length`, null, array?.length);
  if (!Number.isInteger(model.n) || model.n * model.n !== len) invalid("gridShape", null, model.n);
  if (!["d8", "dinf", "mfd"].includes(routingMode)) invalid("flowRouting", null, routingMode);
  let etBoundPass = 0;
  let energyBoundPass = 0;
  let routingPass = 0;
  let routingChecks = 0;
  let accumulationPass = 0;
  let accumulationChecks = 0;
  let localClosureScore = 0;
  let recomputedResidualAbsMm = 0;
  let ledgerMismatchAbsMm = 0;
  let maximumRecomputedResidualAbsMm = 0;
  let waterClosureFailures = 0;
  let orographicUpliftRain = 0;
  let orographicUpliftCount = 0;
  let orographicNeutralRain = 0;
  let orographicNeutralCount = 0;
  let populationChecks = 0;
  let populationCapacityPass = 0;
  const infiltrationRunoff = pairAccumulator();
  const streamPowerErosion = pairAccumulator();
  const rootsErosion = pairAccumulator();
  const imperviousRunoff = pairAccumulator();
  const waterVegetation = pairAccumulator();
  const droughtFire = pairAccumulator();
  const slopeLandslide = pairAccumulator();
  const wetnessLandslide = pairAccumulator();
  const subsurfaceLandslide = pairAccumulator();
  const imperviousFlood = pairAccumulator();

  for (let i = 0; i < len; i += stride) {
    sampledCellCount += 1;
    if (!Number.isFinite(model.height[i])) { invalid("height", i, model.height[i]); continue; }
    if (model.height[i] <= seaLevel) continue;
    samples += 1;
    let validWater = true;
    for (const [name, array, signed = false] of waterFields) {
      const value = array?.[i];
      if (!Number.isFinite(value) || (!signed && value < 0)) { invalid(name, i, value); validWater = false; }
    }
    const precipitation = Math.max(0, finite(model.precipitation?.[i], 0));
    const irrigation = Math.max(0, finite(model.infrastructureInfluence?.irrigationMm?.[i], 0));
    const demand = Math.max(0, finite(model.hydroBudget.allocatedDemandMm?.[i], 0));
    const actualEt = Math.max(0, finite(model.surface.actualEvapotranspiration?.[i], 0));
    const potentialEt = Math.max(0, finite(model.surface.potentialEvapotranspiration?.[i], 0));
    const radiation = finite(model.surface.netRadiationMjM2Day?.[i], 0);
    const runoff = Math.max(0, finite(model.hydroBudget.localRunoffDepthMm?.[i], 0));
    const recharge = Math.max(0, finite(model.hydroBudget.groundwaterRechargeMm?.[i], 0));
    const storage = finite(model.hydroBudget.soilStorageChangeMm?.[i], 0);
    const storedResidual = finite(model.hydroBudget.waterBudgetResidualMm?.[i], 0);
    const input = precipitation + irrigation;
    const recomputedResidual = input - demand - actualEt - runoff - recharge - storage;
    const residualAbs = Math.abs(recomputedResidual);
    const ledgerMismatch = Math.abs(storedResidual - recomputedResidual);
    if (validWater) {
      validWaterSamples += 1;
      recomputedResidualAbsMm += residualAbs;
      ledgerMismatchAbsMm += ledgerMismatch;
      maximumRecomputedResidualAbsMm = Math.max(maximumRecomputedResidualAbsMm, residualAbs);
      const closureToleranceMm = 0.01 + Math.abs(input) * 1e-6;
      if (residualAbs > closureToleranceMm || ledgerMismatch > closureToleranceMm) waterClosureFailures += 1;
      localClosureScore += clamp(1 - (residualAbs + ledgerMismatch) / Math.max(1, input) * 20, 0, 1);
      if (actualEt <= Math.max(0, input - demand - Math.min(0, storage)) + 0.01 && actualEt <= potentialEt * 1.15 + 0.01) etBoundPass += 1;
      if (potentialEt <= 3200.01 && Math.abs(radiation) <= 42) energyBoundPass += 1;
    }

    for (const name of ["filledHeight", "flowAccumulation"]) {
      const value = model[name]?.[i];
      if (!Number.isFinite(value) || (name === "flowAccumulation" && value < 0)) invalid(name, i, value);
    }
    const checkRoute = (receiver, fraction) => {
      routingChecks += 1;
      accumulationChecks += 1;
      const adjacent = Number.isInteger(receiver) && receiver >= 0 && receiver < len && receiver !== i
        && Math.abs(receiver % model.n - i % model.n) <= 1
        && Math.abs(Math.floor(receiver / model.n) - Math.floor(i / model.n)) <= 1;
      if (!adjacent || !Number.isFinite(fraction) || fraction <= 0 || fraction > 1) {
        invalid("flowEdge", i, `${receiver}:${fraction}`); return;
      }
      if (!Number.isFinite(model.filledHeight?.[receiver]) || !Number.isFinite(model.flowAccumulation?.[receiver])) {
        invalid("receiverState", receiver, "non-finite"); return;
      }
      if (model.filledHeight[receiver] <= model.filledHeight[i] + 0.05) routingPass += 1;
      const requiredContribution = model.flowAccumulation[i] * fraction;
      const epsilon = Math.max(1e-6, Math.abs(requiredContribution) * 1e-6);
      if (model.flowAccumulation[receiver] + epsilon >= requiredContribution) accumulationPass += 1;
    };
    if (authoritativeRouting) {
      const start = targets?.offsets?.[i], end = targets?.offsets?.[i + 1];
      if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start
        || end > targets?.indices?.length || end - start > 8) invalid("rustFlowTargets.offset", i, `${start}:${end}`);
      else {
        let sum = 0;
        const seen = new Set();
        for (let j = start; j < end; j++) {
          const receiver = targets.indices?.[j], fraction = targets.fractions?.[j];
          if (seen.has(receiver)) invalid("rustFlowTargets.duplicate", i, receiver);
          seen.add(receiver); sum += fraction;
          checkRoute(receiver, fraction);
        }
        if (end > start && (!Number.isFinite(sum) || Math.abs(sum - 1) > 1e-6)) invalid("rustFlowTargets.partition", i, sum);
      }
    } else if (routingMode === "mfd") {
      for (const route of mfdReceiverFractions(model, i)) checkRoute(route.receiver, route.fraction);
    } else if (routingMode === "dinf") {
      const primary = model.dInfinityReceiver?.[i], secondary = model.dInfinitySecondaryReceiver?.[i];
      const a = model.dInfinityPrimaryFraction?.[i], b = model.dInfinitySecondaryFraction?.[i];
      if (![a,b].every(value => Number.isFinite(value) && value >= 0 && value <= 1)
        || (primary >= 0 && Math.abs(a + b - 1) > 1e-6)
        || (primary === -1 && (a !== 0 || b !== 0))
        || (secondary === -1 && b !== 0) || (primary === secondary && a > 0 && b > 0)
        || !Number.isInteger(primary) || primary < -1 || !Number.isInteger(secondary) || secondary < -1) {
        invalid("dInfinityPartition", i, `${primary}:${a},${secondary}:${b}`);
      }
      if (a > 0) checkRoute(primary, a);
      if (b > 0) checkRoute(secondary, b);
    } else {
      const receiver = model.receiver?.[i];
      if (receiver !== -1) checkRoute(receiver, 1);
    }

    const uplift = finite(model.windUplift?.[i], 0);
    if (uplift > 0.015) {
      orographicUpliftRain += precipitation;
      orographicUpliftCount += 1;
    } else if (uplift < 0.003) {
      orographicNeutralRain += precipitation;
      orographicNeutralCount += 1;
    }

    addPair(infiltrationRunoff, finite(model.surface.infiltrationCapacity?.[i], 0), finite(model.runoffCoefficient?.[i], 0));
    addPair(streamPowerErosion, Math.log1p(Math.max(0, finite(model.hydraulics?.streamPowerWm2?.[i], 0))), finite(model.hydraulics?.erosionRisk?.[i], 0));
    addPair(rootsErosion, finite(model.surface.rootCohesion?.[i], 0), finite(model.hydraulics?.erosionRisk?.[i], 0));
    addPair(imperviousRunoff, finite(model.surface.imperviousFraction?.[i], 0), finite(model.runoffCoefficient?.[i], 0));
    addPair(waterVegetation, clamp((precipitation - actualEt + recharge + storage) / 1800, -1, 1), finite(model.surface.vegetation?.[i], 0));
    // The hazard couplings: each pairs a geographic driver the model computes with the hazard it is supposed
    // to raise. A hazard screen that no field moves is a screen, not a model.
    const slopeForHazard = clamp(finite(model.slope?.[i], 0) / 45, 0, 1);
    const wetnessForHazard = clamp(finite(model.wetnessIndex?.[i], 0) / 12, 0, 1);
    const drought = finite(model.hazards?.droughtStress?.[i], 0);
    const landslide = finite(model.hazards?.landslideRisk?.[i], 0);
    addPair(droughtFire, drought, finite(model.hazards?.wildfireRisk?.[i], 0));
    addPair(slopeLandslide, slopeForHazard, landslide);
    addPair(wetnessLandslide, wetnessForHazard, landslide);
    // Subsurface weakness the landslide equation already carries: fracture and liquefaction raise slope
    // failure while root cohesion resists it. The ledger did not follow this chain even though the hazard
    // formula reads both fields, so it is claimed here and probed by perturbation in the exported report.
    const subsurfaceWeakness = clamp(
      0.5 * (subsurfaceColumnValue(model, "columnFractureRisk", i, 0) + subsurfaceColumnValue(model, "columnLiquefactionRisk", i, 0)),
      0,
      1
    );
    addPair(subsurfaceLandslide, subsurfaceWeakness, landslide);
    addPair(imperviousFlood, finite(model.surface.imperviousFraction?.[i], 0), finite(model.hazards?.floodHazard?.[i], 0));
  }

  for (const population of model.wildlife?.populations || []) {
    populationChecks += 1;
    if (!Number.isFinite(population.populationEstimate) || population.populationEstimate < 0
      || !Number.isFinite(population.carryingCapacity) || population.carryingCapacity < 0) invalid("wildlifeCapacity", populationChecks - 1, "invalid population or capacity");
    else if (population.populationEstimate <= population.carryingCapacity + 1) populationCapacityPass += 1;
  }

  const areaClosureScore = clamp(1 - Math.abs(finite(model.stats?.rasterAreaClosurePct, 100) - 100) / 2, 0, 1);
  const waterClosureScore = samples ? localClosureScore / samples : 0;
  const etBoundScore = samples ? etBoundPass / samples : 0;
  const energyBoundScore = samples ? energyBoundPass / samples : 0;
  const routingScore = routingChecks ? routingPass / routingChecks : 1;
  const accumulationScore = accumulationChecks ? accumulationPass / accumulationChecks : 1;
  const populationCapacityScore = populationChecks ? populationCapacityPass / populationChecks : 1;
  const upliftMean = orographicUpliftCount ? orographicUpliftRain / orographicUpliftCount : 0;
  const neutralMean = orographicNeutralCount ? orographicNeutralRain / orographicNeutralCount : upliftMean;
  const orographicScore = orographicUpliftCount && orographicNeutralCount
    ? clamp(0.68 + (upliftMean - neutralMean) / Math.max(200, neutralMean) * 0.8, 0, 1)
    : 0.65;
  const soilRunoffScore = inverseCorrelationScore(correlation(infiltrationRunoff));
  const streamPowerScore = positiveCorrelationScore(correlation(streamPowerErosion));
  const rootStabilityScore = inverseCorrelationScore(correlation(rootsErosion));
  const imperviousRunoffScore = positiveCorrelationScore(correlation(imperviousRunoff));
  const waterVegetationScore = positiveCorrelationScore(correlation(waterVegetation), 0.45);
  const droughtFireScore = positiveCorrelationScore(correlation(droughtFire), 0.5);
  const slopeLandslideScore = positiveCorrelationScore(correlation(slopeLandslide), 0.5);
  const wetnessLandslideScore = positiveCorrelationScore(correlation(wetnessLandslide), 0.5);
  const subsurfaceLandslideScore = positiveCorrelationScore(correlation(subsurfaceLandslide), 0.5);
  const imperviousFloodScore = positiveCorrelationScore(correlation(imperviousFlood), 0.5);
  const ecologicalConsistencyScore = clamp(finite(model.landscapeNetwork?.geographicConsistency?.meanClimateVegetationConsistency, waterVegetationScore), 0, 1);
  const subsurfaceRechargeScore = subsurfaceRechargeConsistency(model);

  const routingNetwork = auditRoutingNetwork(model, seaLevel);
  const gates = [
    { ...gate("routed-volume-closure", "Annual flow closes at each cell and across all terminals",
      routingNetwork.volumeStatus === "pass" ? 1 : 0,
      "Incoming discharge plus local runoff after retention and calibration plus groundwater release equals routed discharge (m3/yr)"),
      status: routingNetwork.volumeStatus },
    { ...gate("routing-acyclicity", "Flow graph has no directed cycles", routingNetwork.topologyStatus === "pass" ? 1 : 0,
      "Complete Kahn traversal of the active routing network, including receiving water cells"), status: routingNetwork.topologyStatus },
    { ...gate("contributing-area-closure", "Contributing area closes locally and at outlets", routingNetwork.areaStatus === "pass" ? 1 : 0,
      "Stored area equals local support plus incoming weighted contributions; outlet area equals source support"), status: routingNetwork.areaStatus },
    gate("numerical-data-integrity", "Required fields and routing partitions are valid", Object.keys(invalidFields).length ? 0 : 1, "Missing, non-finite, negative unsigned values and invalid receiver edges cannot count as valid evidence"),
    gate("water-mass-closure", "Local annual water partition closes", waterClosureScore, "P + irrigation = demand + actual ET + runoff + recharge + soil storage"),
    gate("evapotranspiration-bounds", "Actual evapotranspiration respects available water and reference ET", etBoundScore, "Actual ET cannot exceed allocable water or materially exceed reference atmospheric demand"),
    gate("energy-demand-bounds", "Reference ET and radiation stay within screening bounds", energyBoundScore, "Configured plausibility limits: reference ET <= 3200.01 mm/yr and absolute net radiation <= 42 MJ/m2/day; not universal physical limits"),
    gate("downslope-routing", "Flow receivers follow the depression-resolved surface", routingScore, "Priority-Flood surface must not route uphill beyond numerical epsilon"),
    gate("accumulation-continuity", "Active receivers carry their allocated contributing area", accumulationScore, "Uses authoritative Rust edges when active; otherwise checks both D-infinity branches or reconstructed MFD fractions"),
    gate("raster-area-closure", "Raster support area equals declared map area", areaClosureScore, "Cell support area is map area divided by cell count"),
    gate("orographic-response", "Windward uplift increases precipitation response", orographicScore, "Uplift and neutral terrain samples are compared under the active wind field"),
    gate("wildlife-capacity", "Population pressure relative to habitat capacity", populationCapacityScore, "Estimated capacity is a dynamic ecological indicator; finite overshoot calls for review, not a mass-conservation failure")
  ];
  for (const id of ["water-mass-closure", "evapotranspiration-bounds", "energy-demand-bounds"]) {
    const item = gates.find(entry => entry.id === id);
    if (validWaterSamples < samples) item.status = "fail";
    else if (!samples) item.status = "not-evaluated";
  }
  if (waterClosureFailures) gates.find(item => item.id === "water-mass-closure").status = "fail";
  if (etBoundPass < samples) gates.find(item => item.id === "evapotranspiration-bounds").status = "fail";
  if (energyBoundPass < samples) gates.find(item => item.id === "energy-demand-bounds").status = "fail";
  if (!Number.isFinite(model.stats?.rasterAreaClosurePct)) gates.find(item => item.id === "raster-area-closure").status = "not-evaluated";
  if (!routingChecks) for (const id of ["downslope-routing", "accumulation-continuity"]) gates.find(item => item.id === id).status = "not-evaluated";
  if (routingPass < routingChecks) gates.find(item => item.id === "downslope-routing").status = "fail";
  if (accumulationPass < accumulationChecks) gates.find(item => item.id === "accumulation-continuity").status = "fail";
  if (!populationChecks) gates.find(item => item.id === "wildlife-capacity").status = "not-evaluated";
  else if (populationCapacityPass < populationChecks) gates.find(item => item.id === "wildlife-capacity").status = invalidFields.wildlifeCapacity ? "fail" : "review";
  if (!orographicUpliftCount || !orographicNeutralCount) gates.find(item => item.id === "orographic-response").status = "not-evaluated";

  const couplings = [
    coupling("atmosphere-water", "Atmosphere to water balance", geometricMean([waterClosureScore, etBoundScore, energyBoundScore]), ["precipitation", "reference ET", "actual ET", "runoff", "recharge", "storage"]),
    coupling("terrain-atmosphere", "Terrain to wind and precipitation", geometricMean([orographicScore, routingScore]), ["wind exposure", "orographic uplift", "rain shadow", "elevation lapse"]),
    coupling("soil-water", "Soil and cover to runoff partition", geometricMean([soilRunoffScore, waterClosureScore]), ["hydrologic soil group", "Ksat", "available water", "curve number", "runoff"]),
    coupling("water-subsurface", "Surface water to subsurface recharge", geometricMean([subsurfaceRechargeScore, waterClosureScore]), ["recharge", "water table", "aquifer saturation", "permeability"]),
    coupling("water-geomorphology", "Hydraulics to erosion and deposition", geometricMean([streamPowerScore, routingScore]), ["discharge", "shear stress", "unit stream power", "erosion", "deposition"]),
    coupling("ecology-stability", "Vegetation to slope and erosion resistance", geometricMean([rootStabilityScore, ecologicalConsistencyScore]), ["root cohesion", "vegetation resilience", "erosion risk", "landslide risk"]),
    coupling("human-water", "Built surface to runoff and retention", geometricMean([imperviousRunoffScore, waterClosureScore]), ["imperviousness", "water demand", "irrigation", "local retention", "runoff"]),
    coupling("water-ecology", "Water availability to habitat condition", geometricMean([waterVegetationScore, ecologicalConsistencyScore]), ["P/PET", "water balance", "vegetation", "effective habitat", "edge pressure"]),
    // Three more links, each added only because its evidence is measured rather than assumed, and each
    // stated for what the measurement supports: wetness raises slope failure while root cohesion resists it,
    // and paving raises flood hazard. Steepness on its own does not survive as evidence on land (r = -0.008
    // against landslide risk) and a drought-to-fire link measures negative here (r = -0.253), because fuel
    // grows where it is wet; both are published as diagnostics rather than claimed as couplings.
    coupling("water-mass-movement", "Wetness and root cohesion to slope failure", geometricMean([wetnessLandslideScore, rootStabilityScore]), ["wetness index", "shear stress", "landslide risk", "root cohesion", "vegetation resilience"]),
    // The landslide screen already reads fracture and liquefaction risk from the subsurface columns, but
    // the ledger did not follow that chain. It is claimed here with the same kind of evidence as the other
    // links: the correlation of subsurface weakness against landslide risk, and a driver perturbation in
    // the exported report.
    coupling("subsurface-hazards", "Subsurface weakness to slope failure", geometricMean([subsurfaceLandslideScore, wetnessLandslideScore]), ["fracture risk", "liquefaction risk", "pore pressure", "landslide risk"]),
    coupling("built-flood", "Built surface to flood hazard", geometricMean([imperviousFloodScore, waterClosureScore]), ["imperviousness", "runoff coefficient", "flow accumulation", "flood hazard", "retention"])
  ];

  const evaluatedGates = gates.filter(item => item.status !== "not-evaluated");
  const processIntegrityIndex = geometricMean(evaluatedGates.map((item) => Math.max(0.01, item.score)));
  const couplingIntegrityIndex = geometricMean(couplings.map((item) => Math.max(0.01, item.score)));
  const failedGates = gates.filter((item) => item.status === "fail");
  const reviewGates = gates.filter((item) => item.status === "review");

  return {
    type: "geolab-physical-coupling-state",
    method: "constraint-led-cross-system-screening",
    summary: {
      processIntegrityIndex,
      couplingIntegrityIndex,
      passedGateCount: gates.filter((item) => item.status === "pass").length,
      reviewGateCount: reviewGates.length,
      failedGateCount: failedGates.length,
      notEvaluatedGateCount: gates.length - evaluatedGates.length,
      activeCouplingCount: couplings.length,
      limitingCouplingId: couplings.slice().sort((a, b) => a.score - b.score)[0]?.id || null,
      sampledLandCellCount: samples,
      spatialSampleStride: stride,
      routingSource: authoritativeRouting ? "rust-authoritative-csr" : routingMode === "mfd" ? "reconstructed-mfd" : routingMode,
      interpretationClass: failedGates.length || !samples ? "review-required" : processIntegrityIndex >= 0.9 && couplingIntegrityIndex >= 0.8 ? "coherent-screening" : processIntegrityIndex >= 0.72 ? "conditional-screening" : "review-required"
    },
    evidence: {
      scope: stride === 1 ? "all-grid-cells" : "systematic-grid-sample",
      totalCellCount: len, sampledCellCount, validWaterSampleCount: validWaterSamples,
      coverageFraction: sampledCellCount / len, invalidFields, invalidExamples,
      routingEdgeCount: routingChecks, failedRoutingEdgeCount: routingChecks - routingPass,
      deficientAccumulationEdgeCount: accumulationChecks - accumulationPass,
      waterClosureFailureCount: waterClosureFailures,
      routingSource: authoritativeRouting ? "rust-authoritative-csr" : routingMode === "mfd" ? "reconstructed-mfd" : routingMode,
      spatialSampleStride: stride,
      bounds: { routingElevationToleranceM: 0.05, accumulationRelativeTolerance: 1e-6, partitionTolerance: 1e-6,
        waterAbsoluteToleranceMmYr: 0.01, waterRelativeTolerance: 1e-6 },
      interpretation: "Internal consistency checks, not measurement accuracy or a confidence probability"
    },
    routingNetwork,
    waterPartition: compactWaterPartition(model.stats?.waterBudget),
    gates,
    couplings,
    diagnostics: {
      upliftMeanPrecipitationMmYr: upliftMean,
      neutralMeanPrecipitationMmYr: neutralMean,
      infiltrationRunoffCorrelation: correlation(infiltrationRunoff),
      streamPowerErosionCorrelation: correlation(streamPowerErosion),
      rootCohesionErosionCorrelation: correlation(rootsErosion),
      imperviousRunoffCorrelation: correlation(imperviousRunoff),
      waterVegetationCorrelation: correlation(waterVegetation),
      droughtFireCorrelation: correlation(droughtFire),
      slopeLandslideCorrelation: correlation(slopeLandslide),
      wetnessLandslideCorrelation: correlation(wetnessLandslide),
      subsurfaceLandslideCorrelation: correlation(subsurfaceLandslide),
      imperviousFloodCorrelation: correlation(imperviousFlood),
      meanAbsoluteRecomputedWaterResidualMm: validWaterSamples ? recomputedResidualAbsMm / validWaterSamples : null,
      maximumAbsoluteRecomputedWaterResidualMm: validWaterSamples ? maximumRecomputedResidualAbsMm : null,
      meanWaterLedgerMismatchMm: validWaterSamples ? ledgerMismatchAbsMm / validWaterSamples : null
    },
    limitations: [
      "These are screening-level process constraints, not a calibrated CFD, groundwater, sediment, or ecosystem forecast.",
      "FAO-56 radiation, humidity, and daily temperature range are derived when measured meteorological fields are absent.",
      "The NRCS curve-number term is used as an event-response constraint; it is not treated as a continuous infiltration equation.",
      "Engine exports preserve model geometry and diagnostics but do not create certified engineering or ecological assets."
    ],
    methodReferences: PROCESS_METHOD_REFERENCES,
    generatedAt: new Date().toISOString()
  };
}

function mfdReceiverFractions(model, index) {
  const n = model.n;
  const x = index % n;
  const y = Math.floor(index / n);
  const sourceHeight = finite(model.filledHeight?.[index], 0);
  const cellSizeM = Math.max(1, finite(model.cellSizeKm, 1) * 1000);
  const routes = [];
  let totalWeight = 0;
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
      const receiver = ny * n + nx;
      const drop = sourceHeight - finite(model.filledHeight?.[receiver], sourceHeight);
      if (drop <= 0) continue;
      const distanceM = Math.hypot(dx, dy) * cellSizeM;
      const weight = Math.pow(drop / Math.max(1, distanceM), 1.1);
      if (!(weight > 0)) continue;
      routes.push({ receiver, weight });
      totalWeight += weight;
    }
  }
  if (!(totalWeight > 0)) return [];
  return routes.map((route) => ({ receiver: route.receiver, fraction: route.weight / totalWeight }));
}

export function buildPhysicalCouplingReport(model, params = {}) {
  const state = model?.physicalCoupling || buildPhysicalCouplingState(model, params);
  return {
    ...state,
    type: "geolab-physical-coupling-report",
    map: {
      sizeKm: finite(model?.sizeKm, null),
      areaKm2: finite(model?.areaKm2, null),
      resolution: model?.n || null,
      cellSupportAreaKm2: finite(model?.cellSupportAreaKm2, null),
      spatialContext: model?.spatialContext || null
    },
    generatedAt: new Date().toISOString()
  };
}

export function makePhysicalCouplingCSV(input) {
  const report = input?.type === "geolab-physical-coupling-report" ? input : { ...(input || {}) };
  const audit = report.perturbationAudit || null;
  const rows = [
    ["record_type", "id", "label", "status", "score", "evidence_or_signals"],
    ...(report.gates || []).map((item) => ["gate", item.id, item.label, item.status, round(item.score, 6), item.evidence]),
    ...(report.couplings || []).map((item) => ["coupling", item.id, item.label, item.status, round(item.score, 6), item.signals.join(" | ")]),
    ...(audit ? [
      ["perturbation_audit", "summary", "One-at-a-time driver perturbation through the model's own stages", audit.evaluated ? "evaluated" : "not-evaluated", round(report.summary?.causalIntegrityIndex, 6), JSON.stringify({
        ...audit.summary,
        causalIntegrityIndex: round(report.summary?.causalIntegrityIndex, 6),
        limitingCausalLinkId: report.summary?.limitingCausalLinkId ?? null,
        thresholds: audit.thresholds,
        scope: audit.scope
      })],
      ...(audit.links || []).map((item) => ["perturbation", item.id, item.label, item.status, round(item.score, 6), JSON.stringify({
        driver: item.driver,
        perturbation: item.perturbation,
        stages: item.stages,
        targets: item.targets
      })])
    ] : []),
    ...(report.evidence ? [["evidence", "sampling-and-integrity", "Sampling scope, tolerances and invalid fields", "information", "", JSON.stringify(report.evidence)]] : []),
    ...(report.diagnostics ? [["diagnostics", "residuals-and-correlations", "Residuals in mm/yr; correlations dimensionless", "information", "", JSON.stringify(report.diagnostics)]] : []),
    ...(report.routingNetwork ? [["network", "routing-network-ledger", "Topology, area (km2) and annual routed volume (m3)", "information", "", JSON.stringify(report.routingNetwork)]] : [])
  ];
  return rows.map((row) => row.map(csvCell).join(",")).join("\n");
}

function compactWaterPartition(waterBudget) {
  if (!waterBudget) return null;
  const fields = ["totalWaterInputM3", "actualEvapotranspirationVolumeM3", "infrastructureDemandVolumeM3",
    "infrastructureDemandRequestedVolumeM3", "infrastructureUnmetDemandVolumeM3", "infrastructureDemandSatisfactionRatio",
    "generatedRunoffAnnualM3", "groundwaterRechargeVolumeM3", "soilStorageChangeVolumeM3", "unresolvedResidualM3", "residualPctOfInput"];
  return { ...Object.fromEntries(fields.map(key => [key, Number.isFinite(waterBudget[key]) ? waterBudget[key] : null])),
    closureClass: waterBudget.closureClass || "unresolved" };
}

// Read a subsurface column field at a surface cell. The volume grid may be coarser than the working
// grid above 512², where the nearest column is the one the column reasoning exports use.
function subsurfaceColumnValue(model, key, surfaceIndex, fallback = 0) {
  const volume = model?.subsurface;
  const values = volume?.[key];
  if (!values?.length) return fallback;
  if (values.length === model.height.length) return finite(values[surfaceIndex], fallback);
  const gridN = Number(volume.gridN);
  if (!Number.isInteger(gridN) || gridN <= 1) return fallback;
  const n = model.n;
  const x = surfaceIndex % n;
  const y = Math.floor(surfaceIndex / n);
  const gx = clamp(Math.round((x / Math.max(1, n - 1)) * (gridN - 1)), 0, gridN - 1);
  const gy = clamp(Math.round((y / Math.max(1, n - 1)) * (gridN - 1)), 0, gridN - 1);
  return finite(values[gy * gridN + gx], fallback);
}

function subsurfaceRechargeConsistency(model) {
  const recharge = finite(model.stats?.waterBudget?.groundwaterRechargeVolumeM3, 0);
  const input = finite(model.stats?.waterBudget?.totalWaterInputM3, 0);
  const rechargeFraction = input > 0 ? recharge / input : 0;
  const saturation = finite(model.subsurface?.stats?.meanSaturation, finite(model.subsurface?.stats?.saturatedPoreFraction, 0.4));
  const infiltration = finite(model.stats?.meanInfiltrationCapacity, 0.5);
  const expected = clamp(0.04 + infiltration * 0.42, 0.04, 0.5);
  const fractionAgreement = clamp(1 - Math.abs(rechargeFraction - expected) / Math.max(0.12, expected), 0, 1);
  const saturationAgreement = clamp(0.55 + Math.min(rechargeFraction, 0.4) + saturation * 0.18, 0, 1);
  return geometricMean([fractionAgreement, saturationAgreement]);
}

function gate(id, label, score, evidence) {
  const value = clamp(finite(score, 0), 0, 1);
  return { id, label, score: value, status: statusForScore(value), evidence };
}

function coupling(id, label, score, signals) {
  const value = clamp(finite(score, 0), 0, 1);
  return { id, label, score: value, status: statusForScore(value, 0.82, 0.58), signals };
}

function statusForScore(score, pass = 0.9, review = 0.65) {
  if (score >= pass) return "pass";
  if (score >= review) return "review";
  return "fail";
}

function positiveCorrelationScore(value, neutralScore = 0.55) {
  if (!Number.isFinite(value)) return neutralScore;
  return clamp(0.55 + value * 0.45, 0, 1);
}

function inverseCorrelationScore(value) {
  if (!Number.isFinite(value)) return 0.55;
  return clamp(0.55 - value * 0.45, 0, 1);
}

function pairAccumulator() {
  return { n: 0, sx: 0, sy: 0, sxx: 0, syy: 0, sxy: 0 };
}

function addPair(state, x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  state.n += 1;
  state.sx += x;
  state.sy += y;
  state.sxx += x * x;
  state.syy += y * y;
  state.sxy += x * y;
}

function correlation(state) {
  if (!state || state.n < 3) return null;
  const numerator = state.n * state.sxy - state.sx * state.sy;
  const denominator = Math.sqrt(
    Math.max(0, state.n * state.sxx - state.sx * state.sx) *
    Math.max(0, state.n * state.syy - state.sy * state.sy)
  );
  return denominator > 1e-12 ? clamp(numerator / denominator, -1, 1) : null;
}

function geometricMean(values) {
  const clean = values.filter(Number.isFinite).map((value) => clamp(value, 0.0001, 1));
  if (!clean.length) return 0;
  return Math.exp(clean.reduce((sum, value) => sum + Math.log(value), 0) / clean.length);
}

function csvCell(value) {
  const text = value == null ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function round(value, digits = 4) {
  if (!Number.isFinite(value)) return null;
  const power = 10 ** digits;
  return Math.round(value * power) / power;
}

function finite(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
