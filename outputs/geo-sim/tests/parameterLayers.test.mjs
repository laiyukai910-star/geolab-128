import assert from "node:assert/strict";
import {registerHooks} from "node:module";
registerHooks({resolve(s,c,next){return next(s==="three"?new URL("../vendor/three/three.module.js",import.meta.url).href:s.startsWith("three/addons/")?new URL(`../vendor/three/addons/${s.slice(13)}`,import.meta.url).href:s,c)}});
const {buildModel, createDefaultParams, colorForValue, LAYER_LEGENDS} = await import("../src/geoEngine.js");
const {
  PARAMETER_LAYERS, PARAMETER_GROUPS, parameterLayer, parameterValue, parameterLayerColor,
  parameterLayerLegend, parameterLayersByGroup
} = await import("../src/parameterLayers.js");
const {translate} = await import("../src/localization.js");

// The catalogue exists because the model computed far more than the workspace showed. Its value is
// coverage and honesty: every entry has to name a real field, carry the unit that field is in, and be
// readable — a layer whose colours cannot be decoded, or whose ramp does not match its data, is worse
// than no layer because it looks like information.
assert.ok(PARAMETER_LAYERS.length >= 30, `the catalogue should be substantial, found ${PARAMETER_LAYERS.length}`);
assert.equal(new Set(PARAMETER_LAYERS.map(entry => entry.id)).size, PARAMETER_LAYERS.length, "layer ids must be unique");
// One layer per field. A field that already had a picker entry stays out of the catalogue, because two
// layers reading the same array with two different ramps is worse than either one alone.
assert.equal(new Set(PARAMETER_LAYERS.map(entry => entry.path)).size, PARAMETER_LAYERS.length,
  "two catalogue layers must not read the same field");
const ALREADY_SHOWN = ["surface.rootCohesion", "surface.canopyRoughnessLengthM", "wind.shelter",
  "rainShadow", "surface.hydraulicConductivityMmHr", "surface.availableWaterCapacityMm",
  "subsurface.columnAquiferPotential"];
for (const path of ALREADY_SHOWN) {
  const duplicates = PARAMETER_LAYERS.filter(entry => entry.path === path);
  assert.equal(duplicates.length, 0, `${path} is already a picker layer and must not be catalogued twice`);
}

const params = {...createDefaultParams(), resolution: 96, mapSizeKm: 64, wildlifeEnabled: true};
const model = buildModel(params);
assert.ok(model.n >= 64);

for (const entry of PARAMETER_LAYERS) {
  assert.ok(entry.path && entry.path.length >= 3, `${entry.id} has no field path`);
  assert.ok(entry.labelZh && entry.labelZh.length >= 2, `${entry.id} has no label`);
  assert.ok(entry.unitZh && entry.unitZh.length >= 1, `${entry.id} has no unit`);
  assert.ok(PARAMETER_GROUPS.some(group => group.id === entry.group), `${entry.id} has unknown group ${entry.group}`);
  assert.doesNotMatch(translate(entry.labelZh), /[\u3400-\u9fff]/,
    `layer "${entry.labelZh}" (${entry.id}) still reads as Chinese in an English interface`);
  assert.ok(["linear", "log", "circular"].includes(entry.scale), `${entry.id} has unknown scale ${entry.scale}`);
  assert.equal(entry.domain.length, 2);
  assert.ok(Number.isFinite(entry.domain[0]) && Number.isFinite(entry.domain[1]) && entry.domain[0] < entry.domain[1],
    `${entry.id} needs an ascending domain`);
  if (entry.scale === "circular") continue;
  assert.ok(entry.ramp.length >= 2, `${entry.id} needs a ramp`);
  for (const stop of entry.ramp) {
    assert.equal(stop.length, 3, `${entry.id} stop must be an RGB triple`);
    assert.ok(stop.every(channel => Number.isInteger(channel) && channel >= 0 && channel <= 255), `${entry.id} has an out-of-range stop`);
  }
  // The field has to exist in the model: a path that resolves to nothing is a layer drawn as no-data.
  const values = [];
  for (let i = 0; i < model.n * model.n; i += 7) values.push(parameterValue(model, entry, i));
  assert.ok(values.some(value => value !== null), `${entry.id} points at a field the model does not have (${entry.path})`);
  const finite = values.filter(value => value !== null).sort((a, b) => a - b);
  const percentile = fraction => finite[Math.min(finite.length - 1, Math.floor(finite.length * fraction))];
  const low = percentile(0.05), high = percentile(0.95);
  if (entry.scale === "log") {
    const positive = finite.filter(value => value > 0);
    assert.ok(positive.length > finite.length * 0.5, `${entry.id} is drawn on a log scale but is mostly zero`);
    // A logarithmic ramp has to bracket the data in decades, not in absolute units.
    const decades = Math.log10(entry.domain[1]) - Math.log10(entry.domain[0]);
    const dataDecades = Math.log10(positive[positive.length - 1]) - Math.log10(positive[0]);
    assert.ok(decades <= dataDecades * 2.5 + 0.6, `${entry.id} spans ${decades.toFixed(2)} decades for data spanning ${dataDecades.toFixed(2)}`);
  } else {
    // A ramp narrower than its data saturates, and one far wider wastes its span. The tolerance covers a
    // skewed distribution whose tail sits outside the 5-95% band.
    assert.ok(entry.domain[0] <= high && entry.domain[1] >= low,
      `${entry.id} domain ${entry.domain.join("..")} misses the data's 5-95% range ${low}..${high}`);
  }
  assert.ok(LAYER_LEGENDS[entry.id], `${entry.id} is not readable: no key`);
  assert.deepEqual(parameterLayerLegend(entry.id).titleZh, entry.labelZh);
}

// Every catalogue layer renders, and on a real scenario it shows structure rather than one colour.
// Valley- and channel-concentrated quantities are the stated exception: flood depth is zero over most
// of a map by construction, and what has to be true of those is that the concentrated part is drawn.
const CONCENTRATED = new Map([
  ["floodDepthDimensional", "flood depth is defined on the flood-screening surface and is zero elsewhere"],
  ["sedimentTransport", "sediment transport is a channel quantity"],
  ["channelDepth", "channel depth is defined inside the channel"],
  ["channelWidth", "channel width is defined inside the channel"],
  ["flowPrimaryFraction", "the primary receiver fraction is only defined on routed cells"],
  ["flowSecondaryFraction", "the secondary receiver fraction is only defined where flow splits"]
]);
const distinct = new Map();
for (const entry of PARAMETER_LAYERS) {
  const counts = new Map();
  let samples = 0;
  for (let i = 0; i < model.n * model.n; i += 5) {
    const color = colorForValue(model, params, entry.id, i);
    assert.ok(Array.isArray(color) && color.length === 3, `${entry.id} must return three channels`);
    assert.ok(color.every(channel => Number.isFinite(channel) && channel >= 0 && channel <= 255),
      `${entry.id} returned a channel outside 0-255: ${color}`);
    // The model's own colour function and the catalogue's must agree, or the key explains a map that was
    // drawn by something else.
    assert.deepEqual(color, parameterLayerColor(model, entry.id, i), `${entry.id} colour disagrees with the catalogue`);
    counts.set(color.join(","), (counts.get(color.join(",")) ?? 0) + 1);
    samples += 1;
  }
  const modal = Math.max(...counts.values()) / samples;
  distinct.set(entry.id, counts.size);
  if (CONCENTRATED.has(entry.id)) {
    assert.ok((1 - modal) > 0.0005, `${entry.id} draws nothing (${(modal * 100).toFixed(2)}% one colour)`);
    continue;
  }
  assert.ok(counts.size >= 5 && modal < 0.95,
    `${entry.id} renders ${counts.size} colour(s) at ${(modal * 100).toFixed(1)}% modal, so the layer shows nothing`);
}
for (const id of CONCENTRATED.keys()) {
  assert.ok(parameterLayer(id), `${id} is exempted from the structure rule but is no longer a catalogue layer`);
}
assert.ok(distinct.get("factorOfSafety") >= 20, "the safety-factor layer must use its range");
assert.ok(distinct.get("flowAngle") >= 20, "the flow bearing is circular and must use the wheel");

// The groups cover the catalogue exactly, so nothing can be added without appearing in the picker.
const grouped = parameterLayersByGroup().flatMap(group => group.layers.map(entry => entry.id));
assert.deepEqual(grouped.sort(), PARAMETER_LAYERS.map(entry => entry.id).sort());
for (const group of PARAMETER_GROUPS) {
  assert.doesNotMatch(translate(group.labelZh), /[\u3400-\u9fff]/, `group "${group.labelZh}" has no English label`);
}

// Unknown layers are answered, not guessed: the registry returns null rather than a colour.
assert.equal(parameterLayer("not-a-layer"), null);
assert.equal(parameterLayerColor(model, "not-a-layer", 0), null);

console.log(`parameter catalogue: ${PARAMETER_LAYERS.length} layers across ${PARAMETER_GROUPS.length} groups, all readable and matched to their data`);
