import assert from "node:assert/strict";
import { buildModel, createDefaultParams, updateEventRunoff, updateTemporalModel } from "../src/geoEngine.js";
import { auditRoutingNetwork } from "../src/routingAudit.js";

for (const flowRouting of ["mfd", "d8", "dinf"]) {
  const p = { ...createDefaultParams(), resolution: 48, wildlifeEnabled: false, flowRouting,
    externalLayers: { calibration: { dischargeScale: 1.2 } }, calibrationStrength: 1 };
  const model = buildModel(p);
  const w = model.stats.waterBudget, ledger = model.physicalCoupling.routingNetwork;
  assert.equal(ledger.volumeStatus, "pass");
  const source = (w.generatedRunoffAnnualM3 - w.retainedFlowAnnualM3) * 1.2;
  const delivery = w.outletRunoffAnnualM3 + w.terminals.inlandRunoffAnnualM3;
  assert.ok(Math.abs(source - delivery) < source * 1e-5);
  assert.ok(w.outletRunoffAnnualM3 > w.terminals.maximumCellDischargeAnnualM3);
  const annual = model.discharge.slice();
  const normal = model.hydroBudget.event.meanRunoffMm;
  updateTemporalModel(model, {...p, disasterMode: "storm_flood", disasterIntensity: 1});
  assert.ok(model.hydroBudget.event.meanRunoffMm > normal);
  updateEventRunoff(model, {...p, eventRainMm: 0});
  assert.equal(model.hydroBudget.event.directRunoffVolumeM3, 0);
  assert.equal(model.hydroBudget.event.runoffRatio, null);
  updateEventRunoff(model, {...p, eventRainMm: 75});
  assert.equal(model.hydroBudget.event.meanRainMm, 75);
  assert.ok(model.hydroBudget.event.directRunoffVolumeM3 <= model.hydroBudget.event.rainVolumeM3);
  assert.deepEqual(model.discharge, annual);
  const i = model.flowDivergence.findIndex(v => v > 0);
  model.discharge[i] += 1e6;
  const broken = auditRoutingNetwork(model, p.seaLevel);
  assert.equal(broken.volumeStatus, "fail");
  assert.ok(broken.volume.examples.some(row => row.index === i));
  assert.equal(broken.areaStatus, "pass");
  console.log(flowRouting, "terminals", w.terminals.boundaryOutlets + w.terminals.coastalOutlets,
    "relative error", Math.abs(source - delivery) / source);
}
