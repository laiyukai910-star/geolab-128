import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildModel, colorForValue, createDefaultParams, LAYER_LEGENDS, aspectColor} from "../src/geoEngine.js";
import {translate} from "../src/localization.js";

// The layer picker is markup, and the rendering is code: nothing tied the two together until this test,
// so an option could exist with no branch behind it, or a field could be drawn with colours no key
// explains. Both are asserted here.
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const select = html.slice(html.indexOf('id="viewMode"'), html.indexOf("</select>", html.indexOf('id="viewMode"')));
// The pattern allows attributes between the value and the closing bracket: the default view carries
// `selected`, and a stricter pattern quietly dropped it from every assertion below.
const options = [...select.matchAll(/value="([a-zA-Z]+)"[^>]*>([^<]+)</g)].map(match => ({value: match[1], label: match[2]}));
assert.ok(options.length >= 55, `the picker should offer the parameter layers, found ${options.length}`);
assert.equal(new Set(options.map(option => option.value)).size, options.length, "layer ids must be unique");
assert.equal(new Set(options.map(option => option.label)).size, options.length, "layer labels must be unique");

// The interface defaults to English, so every layer label has to survive translation. Asking whether
// the translated label still contains Chinese is the property a reader sees; labels that are already
// Latin, such as TPI, pass without needing an entry.
for (const option of options) {
  const english = translate(option.label);
  assert.doesNotMatch(english, /[\u3400-\u9fff]/,
    `layer "${option.label}" (${option.value}) still reads as Chinese in an English interface: ${english}`);
}

// The picker also receives the parameter catalogue at start-up. The two must not offer the same id, or
// one option would shadow the other and a reader could not tell which layer they were looking at.
const {PARAMETER_LAYERS} = await import("../src/parameterLayers.js");
const staticIds = new Set(options.map(option => option.value));
for (const entry of PARAMETER_LAYERS) {
  assert.ok(!staticIds.has(entry.id), `layer id ${entry.id} is offered twice: once as markup, once by the catalogue`);
}
assert.ok(options.length + PARAMETER_LAYERS.length >= 85,
  `the picker should offer the whole parameter set, found ${options.length + PARAMETER_LAYERS.length}`);

const params = {...createDefaultParams(), resolution: 96, mapSizeKm: 32, wildlifeEnabled: false};
const model = buildModel(params);

// Layers that are legitimately uniform without scenario state, each with the reason.
const UNIFORM_WITHOUT_SCENARIO = new Map([
  ["builtDamage", "no facility has been placed yet"],
  ["confidence", "no evidence has been imported, so every cell has the same support"],
  ["climate", "one climate class covers this extent"],
  ["timechange", "no simulation time has been advanced"]
]);

// Channel quantities are defined on the channel: at a 32 km grid the routed network is a fraction of a
// percent of the cells, so these layers are background almost everywhere by construction. What is
// asserted for them is that the network is still drawn, not that the background is small.
const SPARSE_NETWORK = new Map([
  ["streamOrder", "only routed channel cells carry a Strahler order"],
  ["streamPower", "stream power is a channel quantity and is zero on hillslopes"],
  ["sediment", "sediment transport is a channel quantity"],
  ["velocity", "flow velocity is a channel quantity"]
]);

const distinct = new Map();
for (const option of options) {
  const counts = new Map();
  let samples = 0;
  for (let i = 0; i < model.n * model.n; i += 5) {
    const color = colorForValue(model, params, option.value, i);
    assert.ok(Array.isArray(color) && color.length === 3, `${option.value} must return three channels`);
    assert.ok(color.every(channel => Number.isFinite(channel) && channel >= 0 && channel <= 255),
      `${option.value} returned a channel outside 0-255: ${color}`);
    const key = color.join(",");
    counts.set(key, (counts.get(key) ?? 0) + 1);
    samples += 1;
  }
  const modal = Math.max(...counts.values()) / samples;
  distinct.set(option.value, counts.size);
  if (UNIFORM_WITHOUT_SCENARIO.has(option.value)) continue;
  if (SPARSE_NETWORK.has(option.value)) {
    // The bar is "something is drawn", not "enough is drawn to be useful": how much of the map a routed
    // network occupies is a property of the scenario and the grid, and this test is not the place to
    // judge it. A layer that paints nothing at all is what it can and should catch.
    assert.ok(modal < 0.9999, `${option.value} paints the whole map one colour`);
    assert.ok((1 - modal) > 0.0005, `${option.value} draws no visible network`);
    assert.ok(counts.size >= 3, `${option.value} needs a background plus at least two channel levels`);
    continue;
  }
  assert.ok(modal < 0.9, `${option.value} paints ${(modal * 100).toFixed(1)}% of the map one colour`);
  // A categorical layer has as many colours as it has classes; a continuous one has to use its ramp.
  const legend = LAYER_LEGENDS[option.value];
  const continuous = legend?.kind === "ramp" || legend?.kind === "wheel";
  assert.ok(counts.size >= (continuous ? 8 : 3),
    `${option.value} uses ${counts.size} colours, which is too few for a ${continuous ? "continuous" : "class"} layer`);
}
for (const [value, reason] of UNIFORM_WITHOUT_SCENARIO) {
  assert.ok(options.some(option => option.value === value), `${value} is exempted but no longer exists`);
  assert.ok(reason.length > 10, `${value} needs a stated reason`);
}

// The new parameter layers must carry a key, and the key must describe the same range the colours use:
// a ramp narrower than its field saturates, and one much wider wastes most of its span.
const LAYER_FIELDS = {
  discharge: source => Float64Array.from(source.discharge, annual => annual / 31_557_600),
  streamPower: source => source.hydraulics.streamPowerWm2,
  eventRunoff: source => source.hydroBudget.nrcsEventRunoffRatio,
  curveNumber: source => source.surface.curveNumber,
  groundwaterRecharge: source => source.hydroBudget.groundwaterRechargeMm,
  soilStorage: source => source.hydroBudget.soilStorageChangeMm,
  hydraulicConductivity: source => source.surface.hydraulicConductivityMmHr,
  canopyRoughness: source => source.surface.canopyRoughnessLengthM,
  rootCohesion: source => source.surface.rootCohesion,
  windShelter: source => source.wind.shelter,
  rainShadow: source => source.rainShadow
};
const NEW_LAYERS = ["aspect", "discharge", "streamOrder", "streamPower", "eventRunoff", "curveNumber",
  "groundwaterRecharge", "soilStorage", "hydraulicConductivity", "canopyRoughness", "rootCohesion",
  "windShelter", "rainShadow"];
for (const value of NEW_LAYERS) {
  assert.ok(options.some(option => option.value === value), `${value} must appear in the picker`);
  const legend = LAYER_LEGENDS[value];
  assert.ok(legend, `${value} must document how to read its colours`);
  assert.ok(legend.titleZh && legend.unitZh, `${value} needs a title and a unit`);
  assert.ok(["ramp", "classes", "wheel"].includes(legend.kind), `${value} has an unknown legend kind`);
  // A wheel key is generated from the hue function rather than stored as stops, which is why the same
  // colour function draws both the layer and its key.
  if (legend.kind !== "wheel") assert.ok(legend.colors.length >= 2, `${value} needs at least two stops`);
  for (const color of legend.colors) {
    assert.equal(color.length, 3, `${value} stops must be RGB triples`);
    assert.ok(color.every(channel => Number.isInteger(channel) && channel >= 0 && channel <= 255),
      `${value} has a stop outside 0-255: ${color}`);
  }
  if (legend.kind !== "ramp") continue;
  assert.ok(Number.isFinite(legend.min) && Number.isFinite(legend.max) && legend.min < legend.max,
    `${value} ramp bounds must be finite and ascending`);
  const field = LAYER_FIELDS[value];
  assert.ok(field, `${value} must name the field it draws`);
  // A logarithmic layer is read in decades, so its width is compared in decades: a linear comparison
  // would call any log ramp absurdly wide simply because its top end is large.
  const raw = Array.from(field(model)).filter(Number.isFinite);
  const values = (legend.scale === "log" ? raw.filter(entry => entry > 0) : raw).sort((a, b) => a - b);
  assert.ok(values.length > 10, `${value} produced too few finite samples to check its ramp`);
  const percentile = fraction => values[Math.min(values.length - 1, Math.floor(values.length * fraction))];
  const low = percentile(0.05);
  const high = percentile(0.95);
  // Whatever the layer, the top of its ramp has to reach the top of its data, or the strongest cells
  // all come out the same colour.
  assert.ok(legend.max >= high,
    `${value} ramp tops out at ${legend.max}, below the field's 95th percentile ${high.toFixed(3)}`);
  if (SPARSE_NETWORK.has(value)) {
    // A channel layer deliberately ramps over the high tail: most cells are hillslope, and its bottom
    // end says where "the channel starts to matter" rather than where the field starts.
    assert.ok(legend.min > percentile(0.5),
      `${value} is a channel layer, so its ramp should begin in the upper part of the distribution, not at ${legend.min}`);
    continue;
  }
  assert.ok(legend.min <= low,
    `${value} ramp starts at ${legend.min}, above the field's 5th percentile ${low.toFixed(3)}`);
  if (legend.scale === "log") {
    const domainDecades = Math.log10(legend.max) - Math.log10(legend.min);
    const dataDecades = Math.log10(high) - Math.log10(low);
    assert.ok(domainDecades <= dataDecades * 2.5 + 0.5,
      `${value} ramp spans ${domainDecades.toFixed(2)} decades for a field that spans ${dataDecades.toFixed(2)}`);
  } else {
    const span = high - low;
    assert.ok(legend.max - legend.min <= span * 4 + Math.abs(high) * 0.5 + 1e-9,
      `${value} ramp is far wider than the range the field reaches`);
  }
}

// Every layer the picker offers has to be decodable. A coloured map with no key is decoration, and the
// gap this assertion closes was real: 44 of the pre-catalogue modes painted the analysis view while the
// legend panel showed nothing for them. Two entries are views rather than quantities, and they say so
// instead of quietly having no key.
const BASE_VIEWS = new Map([
  ["landscape", "natural-surface shading, drawn from the terrain appearance rather than a field"],
  ["elevation", "hypsometric tint, whose key is the elevation scale"]
]);
const {LEGACY_LAYER_KEYS, BASE_VIEW_NOTES} = await import("../src/layerKeys.js");
const LEGEND_KINDS = ["ramp", "classes", "wheel", "note"];
const offeredIds = [...options.map(option => option.value), ...PARAMETER_LAYERS.map(entry => entry.id)];
// A note for a view the picker no longer offers is dead documentation, and an offered base view with
// no note would be an unexplained exemption, so the two sets are tied together.
for (const id of Object.keys(BASE_VIEW_NOTES)) {
  assert.ok(offeredIds.includes(id), `${id} is noted as a base view but the picker no longer offers it`);
}
let documented = 0;
let exempt = 0;
for (const id of offeredIds) {
  if (BASE_VIEWS.has(id)) { exempt += 1; continue; }
  const legend = LAYER_LEGENDS[id];
  assert.ok(legend, `layer ${id} is offered by the picker but has no key explaining its colours`);
  assert.ok(legend.titleZh, `layer ${id} needs a title`);
  assert.ok(LEGEND_KINDS.includes(legend.kind),
    `layer ${id} uses legend kind "${legend.kind}", which the legend panel cannot draw`);
  if (legend.kind === "ramp") {
    assert.ok(Number.isFinite(legend.min) && Number.isFinite(legend.max) && legend.min < legend.max,
      `layer ${id} ramp bounds must be finite and ascending`);
    assert.ok(legend.colors.length >= 2, `layer ${id} needs at least two ramp stops`);
  }
  if (legend.kind === "classes") {
    assert.equal(legend.labels.length, legend.colors.length, `layer ${id} needs one label per class`);
  }
  if (legend.kind === "note") {
    // A note is the whole key, so it has to say something, and the interface is bilingual.
    assert.ok(legend.note?.length > 8, `layer ${id} is keyed by a note, so the note is the key`);
    assert.ok(legend.noteEn?.length > 8, `layer ${id} needs an English note for the English interface`);
  }
  documented += 1;
}
assert.equal(documented + exempt, offeredIds.length, "every offered layer must be keyed or explicitly a base view");
assert.equal(exempt, Object.keys(BASE_VIEW_NOTES).length, "the exemptions and the documented base views must match");
assert.ok(offeredIds.length >= 85, `the picker should offer the whole parameter set, found ${offeredIds.length}`);
// The generated keys restate the ramp the colour function draws. If a mode's stops change without the
// key being regenerated the two drift apart silently, so the stop count is compared with the branch.
const engineSource = readFileSync(new URL("../src/geoEngine.js", import.meta.url), "utf8");
const branchStops = mode => {
  const at = engineSource.indexOf(`if (mode === "${mode}") {`);
  if (at < 0) return null;
  let depth = 1;
  let end = at;
  for (let i = engineSource.indexOf("{", at) + 1; i < engineSource.length && depth > 0; i++) {
    if (engineSource[i] === "{") depth += 1;
    else if (engineSource[i] === "}") { depth -= 1; end = i; }
  }
  return engineSource.slice(at, end);
};
let rampChecked = 0;
for (const [mode, legend] of Object.entries(LEGACY_LAYER_KEYS)) {
  if (legend.kind !== "ramp") continue;
  const branch = branchStops(mode);
  assert.ok(branch, `generated key ${mode} has no colour branch to come from`);
  const stops = branch.match(/\[\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\]/g) ?? [];
  assert.equal(legend.colors.length, stops.length,
    `key ${mode} states ${legend.colors.length} stops but the map draws ${stops.length}`);
  rampChecked += 1;
}
assert.ok(rampChecked >= 30, `expected the extracted ramps to be checked, checked ${rampChecked}`);

// A circular layer is drawn as a wheel, and the wheel must actually close: north from either side.
const north = aspectColor(359.9);
const northAgain = aspectColor(0.1);
assert.ok(north.every((channel, index) => Math.abs(channel - northAgain[index]) <= 3),
  "aspect must close at north, or the layer shows a false edge");
assert.notDeepEqual(aspectColor(0), aspectColor(90), "aspect must distinguish the cardinal directions");
assert.ok(aspectColor(123).every(channel => channel >= 0 && channel <= 255));
assert.ok(distinct.get("aspect") >= 20, `aspect should use the wheel, found ${distinct.get("aspect")} colours`);
assert.ok(distinct.get("streamOrder") >= 3, "stream order is drawn as discrete classes");
assert.ok(distinct.get("discharge") >= 20, "discharge spans decades and should use them");

console.log(`layer catalog: ${options.length} layers, ${NEW_LAYERS.length} added, all documented and reachable`);
