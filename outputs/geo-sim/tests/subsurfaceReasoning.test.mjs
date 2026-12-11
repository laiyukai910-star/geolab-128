import assert from "node:assert/strict";
import {
  buildModel, createDefaultParams, buildSubsurfaceColumnReasoningAtlas, makeSubsurfaceColumnReasoningCSV
} from "../src/geoEngine.js";

// The subsurface reasoning system had no test at all, which is how two implementations of one number can
// drift apart unnoticed: the volume stores a column's inference reliability and the exported atlas
// recomputes it, and they were aggregating the layers differently — a layer-count mean against a
// volume-weighted mean. Nearly half the columns disagreed with the ledger they were exported to.
const params = {...createDefaultParams(), resolution: 64, wildlifeEnabled: false};
const model = buildModel(params);
const volume = model.subsurface;
assert.ok(volume?.voxelCount > 0, "the model must compute a subsurface volume");

const atlas = buildSubsurfaceColumnReasoningAtlas(model, params);
const rows = atlas.rows;
assert.equal(rows.length, volume.columnCellCount, "the atlas must carry one row per column");

// The rows are ordered for triage, not laid out in column order. Comparing them by array position
// compares two unrelated columns, which is exactly the mistake this assertion exists to prevent.
for (let i = 1; i < rows.length; i += 1) {
  assert.ok(rows[i].rank === rows[i - 1].rank + 1, `atlas ranks must ascend: ${rows[i - 1].rank} then ${rows[i].rank}`);
}
const seen = new Uint8Array(volume.columnCellCount);
for (const row of rows) {
  assert.ok(row.columnIndex >= 0 && row.columnIndex < volume.columnCellCount, `row ${row.rank} has no column`);
  assert.equal(seen[row.columnIndex], 0, `column ${row.columnIndex} appears twice in the atlas`);
  seen[row.columnIndex] = 1;
}
assert.equal(seen.reduce((sum, flag) => sum + flag, 0), volume.columnCellCount, "every column must appear once");

// One number, two implementations: the stored column aggregate and the exported row must be the same
// number. The stored arrays are Float32Array while the atlas accumulates in double, so "the same" means
// equal to the storage's precision — the tolerance below is the type's, not a fudge factor.
const sameAggregate = (actual, expected, what) => {
  assert.ok(Math.abs(actual - expected) <= Math.max(1, Math.abs(expected)) * 1e-7,
    `${what}: stored ${actual} against exported ${expected}`);
};
for (const row of rows) {
  sameAggregate(volume.columnInferenceReliability[row.columnIndex], row.meanInferenceReliability,
    `column ${row.columnIndex} stores a different inference reliability than the atlas exports`);
  sameAggregate(volume.columnVoxelObservedSupport[row.columnIndex], row.meanObservedSupport,
    `column ${row.columnIndex} stores a different observed support than the atlas exports`);
  sameAggregate(volume.columnEngineeringRisk[row.columnIndex], row.meanEngineeringRisk,
    `column ${row.columnIndex} stores a different engineering risk than the atlas exports`);
}

// And a third, written here from the voxel arrays alone: the aggregate is volume-weighted.
const layers = volume.layerCount;
for (const columnIndex of [0, 17, Math.floor(volume.columnCellCount / 2), volume.columnCellCount - 1]) {
  let weight = 0;
  let reliability = 0;
  let support = 0;
  let risk = 0;
  let gross = 0;
  let solid = 0;
  let water = 0;
  let air = 0;
  for (let layer = 0; layer < layers; layer += 1) {
    const v = layer * volume.columnCellCount + columnIndex;
    const w = volume.voxelGrossVolumeM3[v];
    weight += w;
    reliability += volume.voxelInferenceReliability[v] * w;
    support += volume.voxelObservedSupport[v] * w;
    risk += volume.engineeringRisk[v] * w;
    gross += w;
    solid += volume.voxelSolidVolumeM3[v];
    water += volume.voxelWaterVolumeM3[v];
    air += volume.voxelAirVoidVolumeM3[v];
  }
  const divisor = Math.max(1, weight);
  sameAggregate(volume.columnInferenceReliability[columnIndex], reliability / divisor, "reliability must be volume-weighted");
  sameAggregate(volume.columnVoxelObservedSupport[columnIndex], support / divisor, "observed support must be volume-weighted");
  sameAggregate(volume.columnEngineeringRisk[columnIndex], risk / divisor, "engineering risk must be volume-weighted");
  const row = rows.find(entry => entry.columnIndex === columnIndex);
  assert.ok(Math.abs(row.grossVolumeM3 - gross) <= Math.abs(gross) * 1e-6, "the row's volume must be the voxels' volume");
  assert.ok(Math.abs(row.solidVolumeM3 - solid) <= Math.abs(solid) * 1e-6, "the row's solid volume must be the voxels' solid volume");
  assert.ok(Math.abs(row.groundwaterVolumeM3 - water) <= Math.abs(water) * 1e-6, "the row's water must be the voxels' water");
  assert.ok(Math.abs(row.airVoidVolumeM3 - air) <= Math.abs(air) * 1e-6, "the row's air void must be the voxels' air void");
}

// Bounds and the partition the ledger's rules state: gross volume splits into solid and pore, and pore
// splits into water and air.
const declaredFlags = new Set(Object.values(volume.evidenceFlags ?? {}));
assert.ok(declaredFlags.size >= 4, "the volume must declare its evidence flags");
for (let i = 0; i < volume.voxelCount; i += 37) {
  const gross = volume.voxelGrossVolumeM3[i];
  const solid = volume.voxelSolidVolumeM3[i];
  const pore = volume.voxelPoreVolumeM3[i];
  const water = volume.voxelWaterVolumeM3[i];
  const air = volume.voxelAirVoidVolumeM3[i];
  assert.ok(Math.abs(solid + pore - gross) <= gross * 1e-5, `voxel ${i} does not split into solid and pore volume`);
  assert.ok(Math.abs(water + air - pore) <= Math.max(pore, 1) * 1e-5, `voxel ${i} does not split into water and air`);
  for (const [name, value] of [["reliability", volume.voxelInferenceReliability[i]],
    ["observed support", volume.voxelObservedSupport[i]], ["engineering risk", volume.engineeringRisk[i]]]) {
    assert.ok(value >= 0 && value <= 1, `voxel ${i} ${name} is outside 0-1: ${value}`);
  }
  // The mask may only carry flags the volume declares.
  for (let bit = 1; bit <= 0x400; bit <<= 1) {
    if (volume.voxelEvidenceMask[i] & bit) assert.ok(declaredFlags.has(bit) || bit > 0x400, `voxel ${i} carries undeclared evidence flag ${bit}`);
  }
}

// The point of the system is that evidence moves the answer. A borehole at a column must raise that
// column's observed support and its inference reliability above the uncalibrated model, and it must not
// lift the columns on the other side of the map: evidence is local.
const sizeKm = model.sizeKm;
const borehole = (xKm, yKm) => ({
  xKm, yKm, waterTableDepthM: 48, bedrockDepthM: 38,
  topDepthM: 0, bottomDepthM: 240, lithologyCode: 2, porosity: 0.32, permeabilityMmHr: 6
});
const calibrated = buildModel({
  ...params,
  externalLayers: {subsurface: {sourceName: "test boreholes", observations: [borehole(sizeKm * 0.5, sizeKm * 0.5)]}}
});
const calibratedVolume = calibrated.subsurface;
const centre = calibratedVolume.columnCellCount;
void centre;
const gridN = calibratedVolume.gridN;
const centreColumn = Math.floor(gridN / 2) * gridN + Math.floor(gridN / 2);
const corner = 0;
assert.ok(calibratedVolume.columnVoxelObservedSupport[centreColumn] > volume.columnVoxelObservedSupport[centreColumn],
  "a borehole must raise the observed support of its own column");
assert.ok(calibratedVolume.columnInferenceReliability[centreColumn] > volume.columnInferenceReliability[centreColumn] + 0.05,
  "a borehole must raise the inference reliability of its own column");
// The point of the system is that evidence moves the answer, and that it moves it where the evidence is.
// Control proximity is a smooth field rather than a hard radius, so a distant column does inherit a trace
// of the borehole; what has to hold is that the trace stays negligible next to the borehole's own column.
const centreLift = calibratedVolume.columnVoxelObservedSupport[centreColumn] - volume.columnVoxelObservedSupport[centreColumn];
const cornerLift = calibratedVolume.columnVoxelObservedSupport[corner] - volume.columnVoxelObservedSupport[corner];
assert.ok(centreLift > 0.3, `the borehole's own column must gain substantial observed support, gained ${centreLift.toFixed(4)}`);
assert.ok(cornerLift < 0.02, `a distant borehole must barely move a column, moved it by ${cornerLift.toFixed(4)}`);
assert.ok(centreLift > cornerLift * 20,
  `the borehole must matter far more at its own column: ${centreLift.toFixed(4)} against ${cornerLift.toFixed(4)}`);
const calibratedRows = buildSubsurfaceColumnReasoningAtlas(calibrated, params).rows;
const centreRow = calibratedRows.find(row => row.columnIndex === centreColumn);
assert.ok(centreRow.evidenceCodes.includes("boreholeWaterTable") || centreRow.evidenceCodes.includes("boreholeBedrock"),
  `the calibrated column must report its evidence, got ${centreRow.evidenceCodes.join("|") || "(none)"}`);
assert.match(centreRow.inferenceBasis.join("|"), /observed-support/, "the basis must name the observation that moved it");
assert.equal(buildSubsurfaceColumnReasoningAtlas(model, params), atlas,
  "the atlas is a pure function of the volume, so it is built once per volume");
// A cached object is handed out more than once, so an exporter that annotated it in place would corrupt
// every later reader rather than one caller.
const firstRowBefore = JSON.stringify(atlas.rows[0]);
const csv = makeSubsurfaceColumnReasoningCSV(atlas);
assert.equal(JSON.stringify(atlas.rows[0]), firstRowBefore, "building the CSV must not modify the cached atlas");
assert.equal(buildSubsurfaceColumnReasoningAtlas(model, params), atlas, "the atlas must stay the cached instance");
const rebuiltAtlas = buildSubsurfaceColumnReasoningAtlas(buildModel(params), params);
assert.notEqual(rebuiltAtlas, atlas, "a rebuilt model must not be served the previous model's atlas");
assert.equal(makeSubsurfaceColumnReasoningCSV(atlas).split("\n")[0].split(",").length,
  makeSubsurfaceColumnReasoningCSV(rebuiltAtlas).split("\n")[0].split(",").length,
  "both atlases must export the same columns");
const csvLines = csv.trim().split("\n");
const columns = csvLines[0].split(",").length;
assert.equal(csvLines.length - 1, volume.columnCellCount, "the CSV must carry one row per column");
for (const line of csvLines.slice(1, 6)) {
  assert.equal(line.split(",").length, columns, "every CSV row must carry the same number of fields as the header");
}

console.log(`subsurface reasoning: ${rows.length} columns, ${volume.voxelCount} voxels, one aggregate, evidence lifts reliability by ` +
  `${(calibratedVolume.columnInferenceReliability[centreColumn] - volume.columnInferenceReliability[centreColumn]).toFixed(3)}`);
