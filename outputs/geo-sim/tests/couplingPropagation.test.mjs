import assert from "node:assert/strict";
import {
  buildModel,
  buildPhysicalCouplingReport,
  createDefaultParams,
  measureCouplingPropagation,
  refreshModelAfterKernelIntegration
} from "../src/geoEngine.js";

// A coupling is a claim that a change in one system reaches another through the model's own equations.
// Correlations cannot establish that: a dead link and a strong link both produce a number. The exported
// report perturbs each link's driver and re-runs the stage that should carry it, and this test holds the
// audit to that: every claimed link must transmit at the default scenario, and the audit must notice a
// link that transmits nothing.

const params = {
  ...createDefaultParams(),
  resolution: 64,
  mapSizeKm: 64,
  flowRouting: "mfd",
  landscapeBlockGrid: 8,
  wildlifeMaxAgents: 20
};
const model = buildModel(params);
const report = buildPhysicalCouplingReport(model, params);
const audit = report.perturbationAudit;

assert.equal(audit.evaluated, true);
assert.equal(audit.links.length, 11);
assert.equal(report.couplings.length, 11);
const status = (id) => audit.links.find((item) => item.id === id)?.status;
for (const link of audit.links) {
  assert.ok(link.targets.length >= 1, `${link.id} must probe at least one target`);
  assert.ok(link.stages.length >= 1, `${link.id} must name the stages it re-runs`);
  assert.equal(link.status, "propagates",
    `${link.id} must transmit its driver through the model: ${link.targets.map((item) => `${item.field}:${item.status}`).join(", ")}`);
  for (const target of link.targets) {
    assert.ok(target.eligibleCellCount > 0, `${link.id}/${target.field} had no eligible cells`);
    assert.ok(target.respondingCellCount > 0, `${link.id}/${target.field} never moved`);
    assert.ok(Number.isFinite(target.medianRelativeChangePct), `${link.id}/${target.field} needs a response size`);
    if (target.expectedSign !== "respond") {
      assert.ok(target.signAgreement >= 0.8, `${link.id}/${target.field} must move in the claimed direction`);
    }
  }
}
assert.equal(report.summary.causalIntegrityIndex, 1, "eleven propagating links must score a full causal index");
assert.equal(report.summary.noResponseLinkCount, 0);
assert.equal(report.summary.wrongSignLinkCount, 0);
for (const coupling of report.couplings) {
  assert.ok(coupling.perturbation, `${coupling.id} must be annotated with its perturbation evidence`);
  assert.equal(coupling.perturbation.status, "propagates");
}

// The water-to-subsurface chain is the reason this audit exists. The water budget reports recharge while
// the water table used to be raised by an unrelated local proxy, so perturbing the reported recharge did
// nothing. The probe now has to show a shallower water table for more recharge.
const recharge = audit.links.find((item) => item.id === "water-subsurface");
const waterTable = recharge.targets.find((item) => item.field === "columnWaterTableDepthM");
assert.ok(waterTable, "the recharge link must probe the water table depth");
assert.equal(waterTable.expectedSign, "decrease", "more recharge must make the water table shallower");
assert.ok(waterTable.respondingFraction > 0.9, "recharge must move nearly every land column");
assert.ok(waterTable.medianRelativeChangePct < -5, `water table response was ${waterTable.medianRelativeChangePct}%`);
assert.ok(waterTable.signAgreement > 0.99);
assert.ok(waterTable.meanPerturbed < waterTable.meanBaseline, "the perturbed mean water table must be shallower");

// The landslide screen reads fracture and liquefaction risk from the subsurface columns. That chain is
// claimed in the ledger and has to transmit: weakening the columns must raise slope-failure risk.
const weakness = audit.links.find((item) => item.id === "subsurface-hazards");
assert.ok(weakness, "the audit must evaluate the subsurface-to-landslide link");
assert.equal(weakness.status, "propagates");
const weaknessTarget = weakness.targets.find((item) => item.field === "landslideRisk");
assert.equal(weaknessTarget.expectedSign, "increase");
assert.ok(weaknessTarget.respondingFraction > 0.25);
assert.ok(weaknessTarget.medianRelativeChangePct > 0.5, `landslide response was ${weaknessTarget.medianRelativeChangePct}%`);
assert.ok(weaknessTarget.signAgreement >= 0.99);

// Negative control: if the water budget routes no recharge, the audit must say the link transmits
// nothing rather than inventing a response. Zeroing the budget recharge and rebuilding the downstream
// state makes the recharge probe a perturbation of a constant, and the subsurface has no other driver
// to answer with.
const deadModel = buildModel(params);
deadModel.hydroBudget.groundwaterRechargeMm = new Float32Array(deadModel.height.length);
refreshModelAfterKernelIntegration(deadModel, params);
const deadAudit = measureCouplingPropagation(deadModel, params);
const deadLink = deadAudit.links.find((item) => item.id === "water-subsurface");
assert.equal(deadLink.status, "no-response", "a link whose driver never moves its target must be reported as dead");
assert.ok(deadAudit.summary.noResponseLinkCount >= 1, "the dead recharge link must be counted");
assert.ok(deadAudit.summary.propagatingLinkCount < 10, "one dead link must lower the propagating count");

// A model that has not run the downstream stages gets an explicit not-evaluated audit, not a fake pass.
const partial = measureCouplingPropagation({ height: new Float32Array(9), n: 3 }, {});
assert.equal(partial.evaluated, false);
assert.equal(partial.links.length, 0);
assert.ok(partial.reason.length > 0);

// The live build stays on the fast screening; only the exported report pays for the audit.
assert.equal(model.physicalCoupling.perturbationAudit, undefined);
assert.equal(model.physicalCoupling.summary.causalIntegrityIndex, undefined);

console.log(`coupling propagation: ${audit.links.length} links perturbed, ${audit.summary.propagatingLinkCount} propagate, dead-link control detected`);