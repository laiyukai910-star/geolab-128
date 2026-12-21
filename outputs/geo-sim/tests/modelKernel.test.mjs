import assert from "node:assert/strict";
import { auditRoutingNetwork } from "../src/routingAudit.js";
import { readFile } from "node:fs/promises";
import { buildBackendScenario } from "../src/backendClient.js";
import { buildModel, createDefaultParams, refreshModelAfterKernelIntegration } from "../src/geoEngine.js";
import { applyRustAuthoritativeSurfaceLayers } from "../src/modelKernel.js";
import { createRustWasmKernel } from "../src/wasmAbi.js";

const params = {
  ...createDefaultParams(),
  resolution: 32,
  mapSizeKm: 32,
  flowRouting: "mfd",
  landscapeBlockGrid: 8,
  wildlifeMaxAgents: 20
};
const model = buildModel(params);
const scenario = buildBackendScenario(model, params, {
  resolution: model.n,
  maximumResolution: 512,
  authoritativeSurfaceLayers: true,
  includeLayers: false
});
scenario.management.runoffRetentionFraction[5] = 0.39;
const wasmBytes = await readFile(new URL("../vendor/geolab/geolab_core.wasm", import.meta.url));
const kernel = await createRustWasmKernel(wasmBytes);
const envelope = kernel.simulate(scenario);
const completeEnvelope = kernel.simulate({
  ...scenario,
  output: { authoritativeSurfaceLayers: false },
  includeLayers: true
});

assert.equal(envelope.report.layers, null);
assert.equal(envelope.report.authoritativeSurfaceLayers.filledElevationM.length, model.n * model.n);
assert.equal(envelope.report.authoritativeSurfaceLayers.flowTargetOffsets.length, model.n * model.n + 1);
assert.equal(envelope.report.summary.failedGateCount, 0);
assert.equal(envelope.report.summary.passedGateCount, 13);
assert.ok(envelope.report.waterBudget.retainedRunoffM3 > 0);
assert.ok(JSON.stringify(envelope).length < JSON.stringify(completeEnvelope).length * 0.75);

const previousReceiver = model.receiver;
const state = applyRustAuthoritativeSurfaceLayers(model, {
  transport: "browser-wasm",
  durationMs: 12,
  report: envelope.report
}, { seaLevel: Number(params.seaLevel) });
assert.equal(state.status, "applied");
assert.equal(state.appliedLayers.length, 14);
assert.ok(state.appliedLayers.includes("groundwater-baseflow"));
assert.equal(model.flowRouting, "mfd");
assert.notEqual(model.receiver, previousReceiver);
assert.equal(model.rustFlowTargets.offsets.length, model.n * model.n + 1);
assert.equal(model.sortedByHeight.length, model.n * model.n);
assert.equal(model.hydroBudget.method, "rust-authoritative-annual-water-partition-with-managed-retention");
assert.ok(model.retainedFlowAnnualM3[5] > 0);
assert.ok(model.rustAuthoritative.comparison.dominantReceiverAgreement >= 0);

// The commit replaces actual ET. A water balance left on the working-layer ET then answers a different
// question from the partition in the same model: before this check, every land cell at 32² disagreed
// with its own committed terms (up to 305 mm/yr in a wet scenario), and the hazard, subsurface and
// ecology readers consumed the stale balance. The runoff coefficient must stay the fraction of
// post-demand, post-ET water the kernel routed, not a fraction of total input.
let balanceChecked = 0;
let coefficientChecked = 0;
for (let index = 0; index < model.height.length; index += 1) {
  if (!(model.height[index] > Number(params.seaLevel))) {
    assert.equal(model.surface.waterBalance[index], 0, `open-water cell ${index} must not carry a land water balance`);
    continue;
  }
  const precipitation = Math.max(0, model.precipitation[index] || 0);
  const irrigation = Math.max(0, model.infrastructureInfluence?.irrigationMm?.[index] ?? 0);
  const availableWater = Math.max(0, precipitation + irrigation - (model.hydroBudget.allocatedDemandMm[index] ?? 0));
  const actualEt = Math.max(0, model.surface.actualEvapotranspiration[index] ?? 0);
  const partitionable = Math.max(0, availableWater - actualEt);
  assert.ok(Math.abs(model.surface.waterBalance[index] - partitionable) < 1e-3,
    `cell ${index} water balance must use the committed ET and demand, not the working-layer balance`);
  balanceChecked += 1;
  if (partitionable > 1e-3) {
    const expected = Math.min(0.95, Math.max(0, (model.hydroBudget.localRunoffDepthMm[index] ?? 0) / partitionable));
    assert.ok(Math.abs(model.runoffCoefficient[index] - expected) < 1e-5,
      `cell ${index} runoff coefficient must be the committed runoff fraction, not runoff over total input`);
    coefficientChecked += 1;
  }
}
assert.ok(balanceChecked > 0 && coefficientChecked > 0,
  "the committed partition must be checked on land cells that route water");

const committedBalance = Float32Array.from(model.surface.waterBalance);
refreshModelAfterKernelIntegration(model, params);
for (let index = 0; index < model.height.length; index += 1) {
  assert.equal(model.surface.waterBalance[index], committedBalance[index],
    `refresh must not restore the working-layer balance at ${index}`);
}
assert.equal(model.lastUpdateMode, "rust-authoritative");
assert.equal(model.stats.rustAuthoritative.status, "applied");
assert.equal(model.physicalCoupling.summary.failedGateCount, 0);
const routed = model.physicalCoupling.routingNetwork;
assert.equal(routed.volumeStatus, "pass");
assert.ok(routed.volume.baseflowM3 > 0);
assert.ok(Math.abs(routed.volume.baseflowM3 - envelope.report.subsurfaceBudget.baseflowM3) < 1e-5);
const damaged = { ...model, hydroBudget: { ...model.hydroBudget, groundwaterBaseflowMm: new Float64Array(model.n**2) } };
assert.equal(auditRoutingNetwork(damaged, params.seaLevel).volumeStatus, "fail");
for (const [altered,reason] of [[{durationDays:30},/365-day/],
  [{groundwaterBaseflowMm:Array(model.n**2).fill(0)},/groundwater baseflow/]]) {
  const invalid = {...envelope.report,authoritativeSurfaceLayers:{...envelope.report.authoritativeSurfaceLayers,...altered}};
  assert.throws(()=>applyRustAuthoritativeSurfaceLayers(model,{report:invalid}),reason);
}
assert.ok(model.riverSegments.length > 0);

const rejectedModel = buildModel(params);
const rejectedReceiver = rejectedModel.receiver;
const rejectedReport = {
  ...envelope.report,
  summary: { ...envelope.report.summary, failedGateCount: 1 }
};
assert.throws(
  () => applyRustAuthoritativeSurfaceLayers(rejectedModel, {
    transport: "browser-wasm",
    durationMs: 12,
    report: rejectedReport
  }),
  /gates rejected commit/
);
assert.equal(rejectedModel.receiver, rejectedReceiver);
assert.equal(rejectedModel.rustAuthoritative, undefined);

const cyclicModel = buildModel(params);
const cyclicReceiver = cyclicModel.receiver;
const cyclicLayers = structuredClone(envelope.report.authoritativeSurfaceLayers);
let cycleSource = -1;
let cycleTarget = -1;
for (let index = 0; index < model.n * model.n; index += 1) {
  const start = cyclicLayers.flowTargetOffsets[index];
  const end = cyclicLayers.flowTargetOffsets[index + 1];
  if (end - start !== 1) continue;
  const target = cyclicLayers.flowTargetIndices[start];
  if (cyclicLayers.flowTargetOffsets[target + 1] - cyclicLayers.flowTargetOffsets[target] !== 1) continue;
  cycleSource = index;
  cycleTarget = target;
  break;
}
assert.ok(cycleSource >= 0 && cycleTarget >= 0);
const returnTargetOffset = cyclicLayers.flowTargetOffsets[cycleTarget];
cyclicLayers.flowTargetIndices[returnTargetOffset] = cycleSource;
cyclicLayers.dominantFlowReceiver[cycleTarget] = cycleSource;
const cycleElevation = Math.min(
  cyclicLayers.filledElevationM[cycleSource],
  cyclicLayers.filledElevationM[cycleTarget]
) - 1;
cyclicLayers.filledElevationM[cycleSource] = cycleElevation;
cyclicLayers.filledElevationM[cycleTarget] = cycleElevation;
const cyclicReport = {
  ...envelope.report,
  authoritativeSurfaceLayers: cyclicLayers
};
assert.throws(
  () => applyRustAuthoritativeSurfaceLayers(cyclicModel, {
    transport: "browser-wasm",
    durationMs: 12,
    report: cyclicReport
  }),
  /flow graph contains a cycle/
);
assert.equal(cyclicModel.receiver, cyclicReceiver);
assert.equal(cyclicModel.rustAuthoritative, undefined);

console.log("Rust authoritative model integration tests passed");
