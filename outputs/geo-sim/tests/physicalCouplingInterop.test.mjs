import assert from "node:assert/strict";
import {
  buildModel,
  buildPhysicalCouplingReport,
  createDefaultParams,
  makePhysicalCouplingCSV
} from "../src/geoEngine.js";
import {
  buildEngineScenePackage,
  chooseEngineResolution,
  ENGINE_EXPORT_PROFILES
} from "../src/engineInterop.js";

const params = {
  ...createDefaultParams(),
  resolution: 64,
  mapSizeKm: 128,
  landscapeBlockGrid: 12,
  wildlifeMaxAgents: 60
};
const model = buildModel(params);
const water = model.stats.waterBudget;

assert.equal(model.hydroBudget.method, "annual-water-partition-with-NRCS-event-response-screening");
assert.equal(water.method, "precipitation-plus-irrigation-minus-demand-ET-runoff-recharge-storage");
assert.ok(Math.abs(water.residualPctOfInput) < 1e-6);
assert.ok(water.groundwaterRechargeVolumeM3 > 0);
assert.ok(water.soilStorageChangeVolumeM3 > 0);
assert.ok(water.generatedRunoffAnnualM3 > 0);
assert.ok(model.stats.meanPotentialEvapotranspiration >= model.stats.meanActualEvapotranspiration);
assert.ok(model.stats.meanNetRadiationMjM2Day > 0);
assert.ok(model.stats.meanVaporPressureDeficitKPa >= 0);

const coupling = model.physicalCoupling;
assert.equal(coupling.type, "geolab-physical-coupling-state");
assert.equal(coupling.gates.length, 12);
assert.equal(coupling.routingNetwork.volumeStatus, "pass");
assert.equal(coupling.couplings.length, 11);
// Two links were added for geographic features that drove a hazard the ledger did not yet follow: wetness
// against slope failure and paving against flood hazard. Each carries its own measured evidence, and each
// names the fields it links, so the ledger can be read without guessing which systems were related.
for (const id of ["water-mass-movement", "built-flood"]) {
  const link = coupling.couplings.find((item) => item.id === id);
  assert.ok(link, `the ledger must carry the ${id} link`);
  assert.ok(link.signals.length >= 4, `${id} must name the geographic fields it links`);
  assert.ok(link.score > 0 && link.score <= 1, `${id} must carry a measured score`);
}
// The evidence is a land-cell correlation: measured over every cell it mostly reports the land/sea split,
// because both fields are zero at sea, which turned a negative relationship into +0.56 in review.
// Changing the coastline changes the covariance. Check the actual land-only
// Pearson coefficients independently instead of assuming the old map's sign.
const land=Array.from(model.height.keys()).filter(i=>model.height[i]>params.seaLevel);
function pearson(xs,ys){
  const avg=a=>a.reduce((s,v)=>s+v,0)/a.length;
  const mx=avg(xs),my=avg(ys);
  const dx=xs.map(x=>x-mx),dy=ys.map(y=>y-my);
  const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
  return dot(dx,dy)/Math.sqrt(dot(dx,dx)*dot(dy,dy));
}
for (const [key, x, y] of [
  ["wetnessLandslideCorrelation", i=>Math.min(1,Math.max(0,model.wetnessIndex[i]/12)), model.hazards.landslideRisk],
  ["imperviousFloodCorrelation",i=>model.surface.imperviousFraction[i],model.hazards.floodHazard],
  ["droughtFireCorrelation",i=>model.hazards.droughtStress[i],model.hazards.wildfireRisk],
  ["slopeLandslideCorrelation",i=>Math.min(1,model.slope[i]/45),model.hazards.landslideRisk]
]) {
  const value = coupling.diagnostics[key];
  assert.ok(Number.isFinite(value), `the ledger must publish the ${key} measurement`);
  assert.ok(Math.abs(value-pearson(land.map(x),land.map(i=>y[i])))<1e-8,key);
}
assert.ok(coupling.diagnostics.imperviousFloodCorrelation>0);
assert.ok(coupling.diagnostics.wetnessLandslideCorrelation>.1);
assert.ok(coupling.diagnostics.droughtFireCorrelation<-.1);
// A link the evidence does not support is published as a measurement, not claimed as a coupling.
assert.ok(!coupling.couplings.some((item) => item.id === "drought-fire"),
  "drought to fire measures negative on land here, so it must not be claimed as a coupling");
assert.equal(coupling.summary.activeCouplingCount, 11);
assert.equal(coupling.summary.failedGateCount, 0);
assert.ok(coupling.summary.processIntegrityIndex > 0.75);
assert.ok(coupling.summary.couplingIntegrityIndex > 0.65);
assert.ok(coupling.methodReferences.some((item) => item.id === "fao56-reference-et"));
assert.ok(coupling.methodReferences.some((item) => item.id === "nrcs-direct-runoff"));
assert.ok(coupling.diagnostics.maximumAbsoluteRecomputedWaterResidualMm < 0.01);
assert.ok(coupling.diagnostics.meanWaterLedgerMismatchMm < 0.01);

const mfdModel = buildModel({
  ...params,
  resolution: 32,
  mapSizeKm: 64,
  flowRouting: "mfd",
  landscapeBlockGrid: 8,
  wildlifeMaxAgents: 20
});
assert.equal(gateById(mfdModel, "downslope-routing").status, "pass");
assert.equal(gateById(mfdModel, "accumulation-continuity").status, "pass");

const report = buildPhysicalCouplingReport(model, params);
assert.equal(report.map.areaKm2, 16384);
assert.equal(report.summary.activeCouplingCount, 11);

// The exported report carries a causal audit beside the correlation screening: every claimed link is
// perturbed at its driver and the stage that should carry the change is re-run. The recharge link used
// to be dead — the water budget reported recharge while the water table was raised by a separate local
// proxy — so this asserts that a 30% recharge perturbation now moves the water table the right way.
const audit = report.perturbationAudit;
assert.equal(audit.evaluated, true);
assert.equal(audit.linkCount, 11);
assert.equal(audit.links.length, 11);
assert.equal(report.summary.propagatingLinkCount, 11,
  `every claimed link must propagate its driver: ${audit.links.filter((item) => item.status !== "propagates").map((item) => `${item.id}:${item.status}`).join(", ")}`);
assert.equal(report.summary.noResponseLinkCount, 0);
assert.equal(report.summary.wrongSignLinkCount, 0);
assert.equal(report.summary.causalIntegrityIndex, 1);
for (const item of report.couplings) {
  assert.ok(item.perturbation, `${item.id} must carry its perturbation evidence in the exported report`);
  assert.equal(item.perturbation.status, "propagates", `${item.id} perturbation must propagate`);
}
const rechargeLink = audit.links.find((item) => item.id === "water-subsurface");
assert.ok(rechargeLink, "the audit must evaluate the water-to-subsurface link");
const waterTableTarget = rechargeLink.targets.find((item) => item.field === "columnWaterTableDepthM");
assert.ok(waterTableTarget, "the water-to-subsurface link must probe the water table");
assert.equal(waterTableTarget.status, "propagates");
assert.ok(waterTableTarget.respondingFraction > 0.9, "recharge must move almost every land column");
assert.ok(waterTableTarget.medianRelativeChangePct < -5,
  `a 30% recharge rise must raise the water table materially, measured ${waterTableTarget.medianRelativeChangePct}%`);
assert.ok(waterTableTarget.signAgreement > 0.99, "the water table must not deepen when recharge rises");
// The live state stays on the fast screening; the audit is paid for on export.
assert.equal(model.physicalCoupling.perturbationAudit, undefined, "a model build must not run the perturbation audit");

const csv = makePhysicalCouplingCSV(report);
assert.ok(csv.startsWith("record_type,id,label,status,score,evidence_or_signals"));
// One header row, one row per gate and per coupling, the perturbation summary and one row per perturbed
// link, then the evidence, diagnostics and network records.
assert.equal(csv.trim().split("\n").length,
  1 + coupling.gates.length + coupling.couplings.length + 1 + audit.links.length + 3);
assert.ok(csv.includes("perturbation_audit"));
assert.ok(csv.includes('perturbation,water-subsurface,Surface water to subsurface recharge,propagates'));
assert.ok(csv.includes('sampling-and-integrity'));

assert.equal(chooseEngineResolution(128, ENGINE_EXPORT_PROFILES.unity.allowedResolutions), 129);
assert.equal(chooseEngineResolution(128, ENGINE_EXPORT_PROFILES.unreal.allowedResolutions), 127);

const unityPackage = buildEngineScenePackage(model, params, { engine: "unity" });
assert.equal(unityPackage.engine, "unity");
assert.equal(unityPackage.manifest.terrain.exportResolution, 65);
assert.deepEqual(unityPackage.manifest.engine.axisMapping, { east: "+X", north: "+Z", up: "+Y" });
assert.equal(unityPackage.manifest.terrain.heightEncoding.bitDepth, 16);
assert.equal(unityPackage.manifest.terrain.heightEncoding.byteOrder, "little-endian");
assert.equal(unityPackage.manifest.terrain.heightEncoding.rowOrder, "south-to-north");
assert.deepEqual(unityPackage.manifest.terrain.unity.terrainObjectPositionM, {
  x: -64000,
  y: unityPackage.manifest.terrain.heightEncoding.elevationMinimumM,
  z: -64000
});
assert.equal(fileSize(unityPackage, "heightmap-unity-65.raw"), 65 * 65 * 2);
assert.equal(fileSize(unityPackage, "layers/vegetation.tga"), 18 + 65 * 65);
assert.ok(unityPackage.files.some((file) => file.path === "reports/physical-coupling.json"));
await assertZipSignature(unityPackage.blob);
const unityHeight = await readStoredZipFile(unityPackage.blob, "heightmap-unity-65.raw");
assert.equal(readRawHeight(unityHeight, 0), expectedRawHeight(model.height[(model.n - 1) * model.n], unityPackage));
assert.equal(readRawHeight(unityHeight, (65 - 1) * 65), expectedRawHeight(model.height[0], unityPackage));

const unrealPackage = buildEngineScenePackage(model, params, { engine: "unreal" });
assert.equal(unrealPackage.engine, "unreal");
assert.equal(unrealPackage.manifest.terrain.exportResolution, 127);
assert.deepEqual(unrealPackage.manifest.engine.axisMapping, { east: "+X", north: "+Y", up: "+Z" });
assert.equal(fileSize(unrealPackage, "heightmap-unreal-127.r16"), 127 * 127 * 2);
assert.equal(fileSize(unrealPackage, "layers/flood.r8"), 127 * 127);
assert.ok(unrealPackage.files.some((file) => file.path === "heightmap-unreal-127.json"));
assert.ok(unrealPackage.manifest.terrain.unreal.landscapeScaleCm.x > 0);
assert.ok(unrealPackage.manifest.terrain.unreal.landscapeScaleCm.z > 0);
assert.equal(unrealPackage.manifest.terrain.unreal.landscapeLocationCm.z, unrealPackage.manifest.terrain.unreal.landscapeLocationZCm);
await assertZipSignature(unrealPackage.blob);

console.log("physical coupling and engine interoperability tests passed");

function fileSize(packageResult, path) {
  return packageResult.files.find((file) => file.path === path)?.sizeBytes;
}

async function assertZipSignature(blob) {
  const bytes = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
  assert.deepEqual(Array.from(bytes), [0x50, 0x4b, 0x03, 0x04]);
}

function gateById(modelState, id) {
  return modelState.physicalCoupling.gates.find((gate) => gate.id === id);
}

function readRawHeight(bytes, sampleIndex) {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint16(sampleIndex * 2, true);
}

function expectedRawHeight(elevation, packageResult) {
  const encoding = packageResult.manifest.terrain.heightEncoding;
  const ratio = (elevation - encoding.elevationMinimumM) /
    Math.max(0.0001, encoding.elevationMaximumM - encoding.elevationMinimumM);
  return Math.round(Math.max(0, Math.min(1, ratio)) * 65535);
}

async function readStoredZipFile(blob, expectedPath) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const decoder = new TextDecoder();
  let cursor = 0;
  while (cursor + 30 <= bytes.length && view.getUint32(cursor, true) === 0x04034b50) {
    const compressedSize = view.getUint32(cursor + 18, true);
    const nameLength = view.getUint16(cursor + 26, true);
    const extraLength = view.getUint16(cursor + 28, true);
    const nameStart = cursor + 30;
    const dataStart = nameStart + nameLength + extraLength;
    const path = decoder.decode(bytes.subarray(nameStart, nameStart + nameLength));
    if (path === expectedPath) return bytes.subarray(dataStart, dataStart + compressedSize);
    cursor = dataStart + compressedSize;
  }
  throw new Error(`ZIP entry not found: ${expectedPath}`);
}
