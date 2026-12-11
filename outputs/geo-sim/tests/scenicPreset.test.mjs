import assert from "node:assert/strict";
import {
  applyTerrainPresetParams,
  buildModel,
  buildWatershedDelineation,
  colorForValue,
  createDefaultParams,
  runModel,
  scenicLandform,
  SCENIC_REPRODUCTION_PRESETS
} from "../src/geoEngine.js";
import { auditRoutingNetwork } from "../src/routingAudit.js";
import { naturalTerrainColor } from "../src/terrainAppearance.js";

const base = { ...createDefaultParams(), resolution: 64, mapSizeKm: 32, wildlifeEnabled: false };
const selection = { geomorphologyPreset: "custom", scenicPreset: "grand_canyon" };
const params = applyTerrainPresetParams(base, selection);
assert.equal(params.geomorphologyPreset, "canyon_plateau");
assert.equal(params.seaLevel, 0);
assert.equal(params.precipitationScale, 0.5);
assert.equal(params.vegetationCoverScale, 0.5);
assert.equal(params.seed, base.seed, "applying a preset must not change the user seed");
assert.equal(applyTerrainPresetParams(params, selection).seed, params.seed, "reapplying must be stable");

const model = buildModel(params);
const n = model.n;
const centerX = Math.floor(n / 2);
const profile = Array.from({ length: n }, (_, y) => model.height[y * n + centerX]);
const channelFloor = Math.min(...profile);
assert.ok(profile[0] > 2200 && profile[0] < 2700, "north rim should remain a high plateau");
assert.ok(profile[n - 1] > 1900 && profile[n - 1] < 2400, "south rim should remain a high plateau");
assert.ok(channelFloor > 650 && channelFloor < 1050, "river corridor should cut below both rims");
assert.equal(model.stats.landFraction, 1, "inland canyon must not acquire a sea coast");
assert.ok(model.stats.meanPrecipitation > 200 && model.stats.meanPrecipitation < 650,
  "canyon preset should not inherit a humid regional climate");
assert.ok(model.stats.meanVegetation < 0.35, "arid reference should not be blanketed by dense vegetation");
assert.ok(colorForValue(model, params, "elevation", centerX * n + centerX).every(Number.isFinite),
  "preset elevation coloring must not throw or return invalid channels");

for (const mapSizeKm of [8, 128]) {
  const scaleModel = buildModel({ ...params, mapSizeKm });
  assert.equal(scaleModel.stats.landFraction, 1, "a resized inland reference must stay inland");
  assert.ok(scaleModel.height.every(Number.isFinite), "resizing the scenic reference must not create invalid elevation");
}

for (const seed of [base.seed, 543210]) {
  const scenario = seed === base.seed ? model : buildModel({ ...params, seed });
  const principalReaches = [...scenario.riverSegments].sort((a, b) => b.catchment - a.catchment).slice(0, 12);
  assert.ok(principalReaches.length >= 12, "the main canyon should have a routed river network");
  for (const reach of principalReaches) {
    const x = reach.from % n;
    const y = Math.floor(reach.from / n);
    const floor = Math.min(...Array.from({ length: n }, (_, row) => scenario.height[row * n + x]));
    assert.ok(scenario.height[y * n + x] - floor < 30,
      "the largest river reaches should follow the canyon floor, not a rim or tributary wall");
  }
}

const wetter = buildModel({ ...params, precipitationScale: 1 });
assert.ok(wetter.stats.meanPrecipitation > model.stats.meanPrecipitation * 1.5,
  "the precipitation control must remain effective after applying a scenic preset");

const switched = applyTerrainPresetParams(params, { geomorphologyPreset: "canyon_plateau", scenicPreset: "yosemite_valley" });
assert.equal(switched.geomorphologyPreset, "alpine_glacier", "the new scenic selection must own its landform");
assert.equal(switched.precipitationScale, 0.8, "a new scenic reference must replace the previous dry climate");
assert.equal(switched.vegetationCoverScale, 1);
assert.equal(switched.seaLevel, 0);

const yosemite = buildModel({ ...switched, resolution: 64, mapSizeKm: 32, wildlifeEnabled: false });
const valleyX = Math.floor(yosemite.n / 2);
const valleyProfile = Array.from({ length: yosemite.n }, (_, y) => yosemite.height[y * yosemite.n + valleyX]);
const valleyFloor = Math.min(...valleyProfile);
assert.ok(valleyFloor > 1150 && valleyFloor < 1400, "Yosemite valley floor should stay near the NPS elevation");
assert.ok(Math.min(valleyProfile[0], valleyProfile.at(-1)) - valleyFloor > 700,
  "glacial valley walls must stand well above the broad floor");
assert.ok(valleyProfile.filter(height => height < valleyFloor + 80).length >= 3,
  "the Yosemite trough must have a flat floor, not a narrow V-shaped slot");
assert.ok(yosemite.stats.maxElevation < 3300, "the valley reference must not inherit implausibly high generic peaks");
assert.ok(yosemite.stats.meanPrecipitation > 750 && yosemite.stats.meanPrecipitation < 1200);
assert.equal(yosemite.stats.landFraction, 1);

const guilinParams = applyTerrainPresetParams(switched, { scenicPreset: "guilin_lijiang" });
assert.equal(guilinParams.seed, base.seed);
assert.equal(guilinParams.geomorphologyPreset, "karst_towers");
const guilin = buildModel({ ...guilinParams, resolution: 64, mapSizeKm: 32, wildlifeEnabled: false });
assert.equal(guilin.stats.landFraction, 1, "Guilin's inland river plain must not become a coast");
assert.ok(guilin.stats.minElevation > 80 && guilin.stats.maxElevation < 1100);
assert.ok(guilin.stats.maxElevation - guilin.stats.minElevation > 400,
  "karst towers must rise distinctly above the floodplain");
assert.ok(guilin.riverSegments.length > 30, "the riverine karst reference needs a routed drainage network");
const channelIndex = guilin.hydraulics.channelMask.findIndex(Boolean);
assert.ok(channelIndex >= 0, "the riverine reference needs routed channel cells");
const channelColor = naturalTerrainColor(guilin, guilinParams, channelIndex);
const channelFreeModel = { ...guilin, hydraulics: { ...guilin.hydraulics, channelMask: null } };
const dryColor = naturalTerrainColor(channelFreeModel, guilinParams, channelIndex);
assert.ok(channelColor[2] > dryColor[2] + 10, "the water tint must follow computed channels");

const fujiParams = applyTerrainPresetParams(guilinParams, { scenicPreset: "mount_fuji" });
assert.equal(fujiParams.seed, base.seed);
assert.equal(fujiParams.geomorphologyPreset, "volcanic_island");
const fuji = buildModel({ ...fujiParams, resolution: 128, mapSizeKm: 32, wildlifeEnabled: false });
const summit = Math.floor(fuji.n / 2);
const centerHeight = fuji.height[summit * fuji.n + summit];
const ringHeight = Math.max(...[-2, -1, 0, 1, 2].flatMap(dy =>
  [-2, -1, 0, 1, 2].map(dx => fuji.height[(summit + dy) * fuji.n + summit + dx])));
assert.ok(fuji.stats.maxElevation > 3600 && fuji.stats.maxElevation < 3900,
  "the summit should remain near Mount Fuji's surveyed 3776 m height");
assert.ok(ringHeight - centerHeight > 80, "the summit crater must be lower than its rim");
assert.ok(centerHeight - fuji.height[summit * fuji.n] > 1800,
  "the cone must rise sharply above its lower slopes");
assert.equal(fuji.stats.landFraction, 1, "the 32 km Fuji reference is an inland mountain, not an island");

for (const reference of [switched, guilinParams, fujiParams]) {
  for (const mapSizeKm of [8, 128]) {
    const scaled = buildModel({ ...reference, mapSizeKm, resolution: 64, wildlifeEnabled: false });
    assert.equal(scaled.stats.landFraction, 1);
    assert.ok(scaled.height.every(Number.isFinite), "dedicated references must remain finite across map extents");
  }
}

// Dedicated reproductions added after the first four. Each one is asserted on the structure that
// makes it that place, not merely on the model building: pillars whose tops share one plateau level,
// dunes aligned with the modelled wind, a basin floor flat to metres, and buttes on an empty plain.
function landform(model, {prominence = 150} = {}) {
  const n = model.n;
  const height = model.height;
  const at = (x, y) => height[Math.min(n - 1, Math.max(0, y)) * n + Math.min(n - 1, Math.max(0, x))];
  const summits = [];
  for (let y = 6; y < n - 6; y++) for (let x = 6; x < n - 6; x++) {
    const value = at(x, y);
    let highest = true, lowest = value;
    for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
      if (dx === 0 && dy === 0) continue;
      const other = at(x + dx, y + dy);
      if (other > value) highest = false;
      if (other < lowest) lowest = other;
    }
    if (highest && value - lowest >= prominence) summits.push(value);
  }
  const sorted = Float32Array.from(height).sort();
  const floor = sorted[Math.floor(sorted.length * 0.05)];
  const top = sorted[Math.floor(sorted.length * 0.9)];
  let nearFloor = 0, midSlope = 0, total = 0;
  for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) {
    const value = at(x, y);
    total++;
    if (value < floor + 30) nearFloor++;
    if (value > floor + (top - floor) * 0.3 && value < floor + (top - floor) * 0.7) midSlope++;
  }
  const directional = azimuthDeg => {
    const radians = (azimuthDeg * Math.PI) / 180;
    const dx = Math.cos(radians), dy = Math.sin(radians);
    let sum = 0, count = 0;
    for (let y = 3; y < n - 3; y++) for (let x = 3; x < n - 3; x++) {
      sum += Math.abs(at(Math.round(x + dx * 2), Math.round(y + dy * 2)) - at(Math.round(x - dx * 2), Math.round(y - dy * 2))) / 4;
      count++;
    }
    return sum / count;
  };
  const innerRelief = () => {
    let min = Infinity, max = -Infinity;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      if (Math.hypot(x / (n - 1) - 0.5, y / (n - 1) - 0.5) > 0.12) continue;
      const value = height[y * n + x];
      if (value < min) min = value;
      if (value > max) max = value;
    }
    return max - min;
  };
  return {
    summits, floor, top, summitsOnLevel: summits.filter(value => value >= top - 60).length,
    nearFloorFraction: nearFloor / total, midSlopeFraction: midSlope / total,
    directional, innerRelief
  };
}

const zhangjiajieParams = applyTerrainPresetParams(base, {scenicPreset: "zhangjiajie"});
assert.equal(zhangjiajieParams.geomorphologyPreset, "quartz_sandstone_pillars",
  "Zhangjiajie is quartz sandstone, not the karst tower landform it used to borrow");
const zhangjiajiePreset = SCENIC_REPRODUCTION_PRESETS.find(preset => preset.id === "zhangjiajie");
assert.ok(zhangjiajiePreset.labelZh.includes("张家界"), "the scenic label must not carry broken bytes");
assert.ok(!zhangjiajiePreset.labelZh.includes("\uFFFD"), "the scenic label must not contain a replacement character");

// The interface defaults to English and translates by exact match, so a preset whose label is not a
// dictionary key silently shows Chinese in an English UI.
const {translate} = await import("../src/localization.js");
for (const preset of SCENIC_REPRODUCTION_PRESETS) {
  if (preset.id === "none") continue;
  assert.doesNotMatch(translate(preset.labelZh), /[\u3400-\u9fff]/,
    `scenic preset ${preset.id} label "${preset.labelZh}" has no English translation`);
  assert.ok(preset.referenceLandformZh.length > 0,
    `scenic preset ${preset.id} must describe the landform it reproduces`);
}
const pillars = buildModel({...zhangjiajieParams, resolution: 128, mapSizeKm: 32, wildlifeEnabled: false});
const pillarShape = landform(pillars);
assert.equal(pillars.stats.landFraction, 1);
assert.ok(pillarShape.summits.length >= 30,
  `the pillar forest must resolve into many columns, found ${pillarShape.summits.length}`);
assert.ok(pillarShape.summitsOnLevel / pillarShape.summits.length > 0.85,
  "column tops must share one plateau level: that is what separates a quarried plateau from scattered peaks");
assert.ok(pillarShape.nearFloorFraction > 0.06 && pillarShape.midSlopeFraction < 0.26,
  `clefts and tops must dominate over mid-slope ground (floor ${pillarShape.nearFloorFraction.toFixed(3)}, mid ${pillarShape.midSlopeFraction.toFixed(3)})`);
assert.ok(pillars.stats.meanPrecipitation > 1100 && pillars.stats.meanPrecipitation < 2600,
  "the humid subtropical reference must not inherit the default regional rainfall");

const wulingyuanParams = applyTerrainPresetParams(base, {scenicPreset: "wulingyuan_quartz_sandstone"});
const wulingyuan = buildModel({...wulingyuanParams, resolution: 128, mapSizeKm: 32, wildlifeEnabled: false});
assert.ok(landform(wulingyuan).summits.length >= 25, "the wider Wulingyuan reference is the same landform");
assert.notDeepEqual(Array.from(wulingyuan.height.slice(0, 64)), Array.from(pillars.height.slice(0, 64)),
  "the two references must not be the same field under two names");

const duneParams = applyTerrainPresetParams(base, {scenicPreset: "namib_sossusvlei"});
const dunes = buildModel({...duneParams, resolution: 128, mapSizeKm: 32, wildlifeEnabled: false});
const duneShape = landform(dunes);
const acrossDune = duneShape.directional(Number(duneParams.aeolianAlignmentDeg) + 90);
const alongDune = duneShape.directional(Number(duneParams.aeolianAlignmentDeg));
assert.ok(acrossDune > alongDune * 2,
  `dune crests must run along the modelled wind (across ${acrossDune.toFixed(1)} vs along ${alongDune.toFixed(1)} m per cell)`);
assert.ok(dunes.stats.maxElevation - dunes.stats.minElevation < 300, "a dune field is a low-relief landform");
assert.ok(dunes.riverSegments.length < 5, "an aligned dune field has no integrated drainage network");
assert.ok(dunes.stats.meanVegetation < 0.1, "the hyper-arid reference must stay almost bare");

const salarParams = applyTerrainPresetParams(base, {scenicPreset: "salar_de_uyuni"});
const salar = buildModel({...salarParams, resolution: 128, mapSizeKm: 32, wildlifeEnabled: false});
const salarShape = landform(salar);
assert.ok(salarShape.innerRelief() < 12,
  `the basin floor must be flat to metres, measured ${salarShape.innerRelief().toFixed(1)} m`);
assert.ok(salar.stats.maxElevation - salar.stats.meanElevation > 200, "the closed basin must be ringed by higher ground");
assert.ok(salar.stats.meanElevation > 3400 && salar.stats.meanElevation < 4200,
  "the Altiplano basin sits near 3.65 km");
assert.ok(salar.stats.meanVegetation < 0.05, "a salt crust carries no cover");
assert.equal(salar.stats.landFraction, 1);

const playaParams = applyTerrainPresetParams(base, { geomorphologyPreset: "evaporite_playa" });
for (const [flowRouting, sourceParams] of [["d8", playaParams], ["dinf", salarParams], ["mfd", playaParams]]) {
  const p = { ...sourceParams, flowRouting };
  const playa = buildModel(p);
  const basin = playa.stats.terminalBasin;
  assert.ok(basin && basin.contributingAreaKm2 > playa.areaKm2 * 0.65);
  assert.equal(playa.receiver[basin.index], -1);
  assert.equal(playa.dInfinityReceiver[basin.index], -1);
  assert.equal(playa.filledHeight[basin.index], playa.height[basin.index]);
  assert.equal(playa.hydraulics.channelMask[basin.index], 0);
  assert.ok(basin.boundaryLowerBoundM > basin.elevationM + 150);
  assert.ok(Math.abs(basin.contributingAreaKm2 + basin.boundaryCatchmentKm2 - playa.areaKm2) < 0.002);
  assert.equal(playa.stats.waterBudget.outletRunoffAnnualM3, basin.boundaryRunoffAnnualM3);
  const routed = playa.stats.waterBudget.generatedRunoffAnnualM3 - playa.stats.waterBudget.retainedFlowAnnualM3;
  assert.ok(routed > 0 && basin.inflowAnnualM3 > 0);
  assert.ok(Math.abs(routed - basin.inflowAnnualM3 - basin.boundaryRunoffAnnualM3) < routed * 1e-5);
  assert.equal(auditRoutingNetwork(playa, p.seaLevel).areaStatus, "pass");
  assert.equal(buildWatershedDelineation(playa, p, { gridIndex: basin.index }).outlet.type, "inland-terminal");

  const edgeIndex = Math.round(playa.n / 2);
  const floorColor = naturalTerrainColor(playa, p, basin.index);
  const rimColor = naturalTerrainColor(playa, p, edgeIndex);
  assert.ok(floorColor[0] - rimColor[0] > 40, "salt crust must read differently from the rim");
  if (flowRouting === "d8") {
    // A channel cut to the edge invalidates the preset's closed-basin boundary assumption.
    for (let y = 0; y < playa.n / 2; y++) playa.height[y * playa.n + edgeIndex] = basin.elevationM - 1;
    runModel(playa, p);
    assert.equal(playa.terminalBasin, null);
    assert.equal(playa.stats.terminalBasin, undefined);
  }
}

const fjordHeights = [];
for (const selection of [{ geomorphologyPreset: "fjord_coast" }, { scenicPreset: "iceland_fjord" }, { scenicPreset: "geirangerfjord" }]) {
  const p = applyTerrainPresetParams(base, selection);
  for (const [resolution, mapSizeKm, seed] of [[64, 32, base.seed], [128, 64, 43128]]) {
    const fjord = buildModel({ ...p, resolution, mapSizeKm, seed });
    const { n, height } = fjord;
    const row = t => height.slice(Math.round(t * (n - 1)) * n, (Math.round(t * (n - 1)) + 1) * n);
    const sill = Math.min(...row(0.18));
    const cross = row(0.49);
    const bottom = Math.min(...cross);
    assert.ok(sill < p.seaLevel && sill > Math.min(...row(0)) + 15, "marine sill must be submerged and shallower than the mouth");
    assert.ok(sill - bottom > 160, "inner glacial basin must be deeper than the sill");
    assert.ok(Math.min(cross[0], cross[n - 1]) - bottom > 850, "steep uplands must flank the trough");
    assert.ok(cross.filter(h => h < bottom + 30).length / n > 0.07, "inner trough needs a broad, rounded floor");
    assert.ok(row(0.97).every(h => h > p.seaLevel), "inland head must close above sea level");

    const seen = new Uint8Array(height.length);
    const queue = [];
    const visit = i => {
      if (seen[i] || !(height[i] <= p.seaLevel)) return;
      seen[i] = 1;
      queue.push(i);
    };
    for (let x = 0; x < n; x++) visit(x);
    for (let head = 0; head < queue.length; head++) {
      const i = queue[head];
      if (i % n > 0) visit(i - 1);
      if (i % n < n - 1) visit(i + 1);
      if (i >= n) visit(i - n);
      if (i < height.length - n) visit(i + n);
    }
    assert.equal(queue.length, height.filter(h => h <= p.seaLevel).length, "all default marine water must connect to the mouth");
    if (resolution === 64) fjordHeights.push(cross);
  }
}
assert.notDeepEqual(fjordHeights[1], fjordHeights[2], "the two references must differ in cross section");
assert.equal(scenicLandform("iceland_fjord").height, scenicLandform("geirangerfjord").height);

const butteParams = applyTerrainPresetParams(base, {scenicPreset: "monument_valley"});
const buttes = buildModel({...butteParams, resolution: 128, mapSizeKm: 32, wildlifeEnabled: false});
const butteShape = landform(buttes);
assert.ok(butteShape.nearFloorFraction > 0.6,
  `the plain must dominate the scene, measured ${butteShape.nearFloorFraction.toFixed(3)}`);
assert.ok(butteShape.summits.length >= 4 && butteShape.summits.length <= 16,
  `a handful of isolated buttes, found ${butteShape.summits.length}`);
assert.ok(butteShape.summitsOnLevel / butteShape.summits.length > 0.5, "butte tops are flat and near one level");
assert.ok(buttes.stats.meanVegetation < 0.2, "a high desert plain is not a meadow");

const bayParams = applyTerrainPresetParams(base, {scenicPreset: "ha_long_bay"});
const bay = buildModel({...bayParams, resolution: 128, mapSizeKm: 32, wildlifeEnabled: false});
assert.ok(bay.stats.landFraction > 0.05 && bay.stats.landFraction < 0.5,
  `a drowned karst bay is mostly water, measured ${bay.stats.landFraction.toFixed(3)} land`);
// The islands must be separate islands, not a fragmented coastline: count the land components.
{
  const n = bay.n;
  const sea = Number(bayParams.seaLevel);
  const seen = new Uint8Array(n * n);
  let islands = 0, largest = 0;
  const stack = [];
  for (let start = 0; start < n * n; start++) {
    if (seen[start] || bay.height[start] <= sea) continue;
    islands++;
    let size = 0;
    stack.push(start);
    seen[start] = 1;
    while (stack.length) {
      const index = stack.pop();
      size++;
      const x = index % n, y = Math.floor(index / n);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx2 = x + dx, ny2 = y + dy;
        if (nx2 < 0 || ny2 < 0 || nx2 >= n || ny2 >= n) continue;
        const next = ny2 * n + nx2;
        if (seen[next] || bay.height[next] <= sea) continue;
        seen[next] = 1;
        stack.push(next);
      }
    }
    largest = Math.max(largest, size);
  }
  assert.ok(islands >= 10, `the bay must hold many separate islands, found ${islands}`);
  assert.ok(largest / (n * n) < 0.35, "no single island may dominate the bay");
}
assert.ok(bay.stats.meanPrecipitation > 1400 && bay.stats.meanPrecipitation < 2400,
  "the humid tropical bay must not inherit an extreme rainfall");

for (const reference of [zhangjiajieParams, wulingyuanParams, duneParams, salarParams, butteParams, bayParams]) {
  for (const mapSizeKm of [8, 128]) {
    const scaled = buildModel({...reference, mapSizeKm, resolution: 64, wildlifeEnabled: false});
    const inland = reference !== bayParams;
    if (inland) assert.equal(scaled.stats.landFraction, 1, `${reference.scenicPreset} must stay inland at ${mapSizeKm} km`);
    else assert.ok(scaled.stats.landFraction > 0 && scaled.stats.landFraction < 1,
      `${reference.scenicPreset} must keep both land and water at ${mapSizeKm} km`);
    assert.ok(scaled.height.every(Number.isFinite), `${reference.scenicPreset} must stay finite at ${mapSizeKm} km`);
    assert.ok(scaled.stats.maxElevation > scaled.stats.minElevation,
      `${reference.scenicPreset} must keep relief at ${mapSizeKm} km`);
  }
}

// The architecture, asserted rather than assumed. A reference that is built from discrete features —
// columns, buttes, islands — must be a data row on the shared landform model, not another bespoke
// function: that is what keeps irregular spacing, individual feature shapes and a shared summit level
// in one place instead of four.
{
  const dedicated = [
    "grand_canyon", "yosemite_valley", "mount_fuji", "guilin_lijiang", "ha_long_bay",
    "wulingyuan_quartz_sandstone", "zhangjiajie", "monument_valley", "namib_sossusvlei", "salar_de_uyuni",
    "iceland_fjord", "geirangerfjord"
  ];
  for (const id of dedicated) {
    const landform = scenicLandform(id);
    assert.ok(landform, `${id} must resolve to a landform model`);
    assert.equal(landform.replacesGenericField, true,
      `${id} must declare that it builds the field, which is the only reason the geomorphology delta is skipped`);
  }
  const plateau = ["guilin_lijiang", "ha_long_bay", "wulingyuan_quartz_sandstone", "zhangjiajie", "monument_valley"];
  assert.equal(new Set(plateau.map(id => scenicLandform(id).id)).size, 1,
    "one dissected-plateau model must serve every column, butte and island reference");
  assert.equal(new Set(plateau.map(id => scenicLandform(id).height)).size, 1,
    "and they must share one height function rather than four copies of it");
  for (const id of plateau) {
    const {config} = scenicLandform(id);
    assert.ok(config && typeof config === "object", `${id} must carry its landform as data`);
    for (const key of ["spacingKm", "radius", "aspect", "riseM", "absenceBase", "base", "top"]) {
      assert.ok(config[key] !== undefined, `${id} configuration is missing ${key}`);
    }
  }
  // The rows must differ where the landforms differ, or one model would be reproducing one place.
  const spacing = new Set(plateau.map(id => scenicLandform(id).config.spacingKm));
  assert.equal(spacing.size, plateau.length, "each plateau reference needs its own feature spacing");
  assert.equal(scenicLandform("guilin_lijiang").config.top.sharedM, null,
    "Guilin's towers carry their own summits");
  assert.ok(Number.isFinite(scenicLandform("wulingyuan_quartz_sandstone").config.top.sharedM),
    "Wulingyuan's columns share one plateau level");
  assert.equal(scenicLandform("guilin_lijiang").config.profile, "rounded");
  assert.equal(scenicLandform("wulingyuan_quartz_sandstone").config.profile, "stepped");
  assert.equal(scenicLandform("monument_valley").config.profile, "capped");
  assert.ok(scenicLandform("guilin_lijiang").config.corridor, "the Li River corridor is part of the Guilin row");
  assert.ok(scenicLandform("wulingyuan_quartz_sandstone").config.intact, "the undissected plateau is part of the Wulingyuan row");
  // A reference the model does not describe stays parametric.
  assert.equal(scenicLandform("bryce_canyon_hoodoos"), null);
  assert.equal(scenicLandform("none"), null);
  assert.equal(scenicLandform(""), null);
}

console.log("scenic preset: passed");
