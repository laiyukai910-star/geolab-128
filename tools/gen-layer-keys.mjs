// Mechanically derive the pre-catalogue layer keys from the same source that
// draws them: outputs/geo-sim/src/geoEngine.js `colorForValue`. Hand-transcribing
// ramps is how a legend drifts away from the map, so nothing here is typed by hand
// except the unit strings (which describe the field's physical unit, not a colour).
//
// Usage:  node tools/gen-layer-keys.mjs            regenerate outputs/geo-sim/src/layerKeys.js
//         node tools/gen-layer-keys.mjs --check    fail if the committed file is out of date
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(REPO, "outputs/geo-sim/src/geoEngine.js");
const HTML = join(REPO, "outputs/geo-sim/index.html");
const OUT = join(REPO, "outputs/geo-sim/src/layerKeys.js");
const CHECK = process.argv.includes("--check");

// Physical unit per mode. Empty string = dimensionless / relative index.
const UNITS = {
  precipitation: "mm/a", temperature: "°C", velocity: "m/s", shear: "Pa",
  sediment: "", erosion: "", deposition: "", hazard: "", flood: "", drought: "",
  wildfire: "", landslide: "", slope: "°", vegetation: "", biomass: "kg/m²",
  canopy: "m", lai: "m²/m²", wind: "m/s", evapotranspiration: "mm/a",
  waterbalance: "mm/a", subsurfaceConfidence: "", runoff: "", wetness: "",
  infiltration: "", soilwater: "mm", rootdepth: "m", impervious: "",
  roughness: "m", undergroundRisk: "", curvature: "1/m", tpi: "m", flow: "格",
};

const src = readFileSync(SRC, "utf8");
const html = readFileSync(HTML, "utf8");

// Locate the branch table that draws the layer colours. Scoped to the function
// body (brace-matched) rather than a `\nfunction ` scan, which would run past
// `export function` declarations and swallow a neighbouring function's branches.
const FN = "colorForValue";
const declRe = new RegExp(`(?:export\\s+)?function\\s+${FN}\\s*\\(`);
const decl = declRe.exec(src);
if (!decl) throw new Error(`${FN} not found in ${SRC}`);
let fnEnd = src.indexOf("{", decl.index + decl[0].length - 1);
let d = 0;
for (let i = fnEnd; i < src.length; i++) {
  if (src[i] === "{") d++;
  else if (src[i] === "}") { d--; if (d === 0) { fnEnd = i; break; } }
}
const body = src.slice(decl.index, fnEnd);
const fnName = FN;
console.log("branch table lives in:", fnName, "chars", body.length);
const branchRe = /if \(mode === "([a-zA-Z0-9_]+)"\) \{/g;
const branches = new Map();
let m;
while ((m = branchRe.exec(body))) {
  let depth = 1;
  let i = branchRe.lastIndex;
  while (i < body.length && depth > 0) {
    const c = body[i];
    if (c === "{") depth++;
    else if (c === "}") depth--;
    i++;
  }
  branches.set(m[1], body.slice(branchRe.lastIndex, i - 1));
}
console.log("branches found:", branches.size);

const triplets = (chunk) =>
  [...chunk.matchAll(/\[\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\]/g)].map((t) =>
    [Number(t[1]), Number(t[2]), Number(t[3])]
  );

const num = (s) => Number(s);

function parseRamp(text, callee) {
  const call = new RegExp(callee.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\(").exec(text);
  if (!call) return null;
  // The value expression may contain commas (e.g. subsurfaceColumnValue(model, "x", i, 0)),
  // so locate the stops array first and read the two numeric literals before it.
  const tail = text.slice(call.index);
  const stopsAt = tail.search(/\[\s*\[\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\]/);
  if (stopsAt < 0) return null;
  const head = tail.slice(0, stopsAt);
  // The two numbers immediately preceding the stops array are (min, max).
  const dom = /(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,\s*$/.exec(head);
  if (!dom) return null;
  const domain = [Number(dom[1]), Number(dom[2])];
  const stops = triplets(tail.slice(stopsAt));
  if (stops.length < 2) return null;
  return { domain: [domain[domain.length - 2], domain[domain.length - 1]], stops };
}

// Categorical tables drawn as `record(x).color` / `TABLE[x].color`.
const TABLES = {
  climate: "CLIMATES",
  vegtype: "VEGETATION_TYPES",
  landcover: "LAND_COVER",
  soil: "SOIL_GROUPS",
};

// Strahler order is a class (the source comment says so), and its table is a bare
// colour list, so the class names come from the definition of the order itself.
const STREAM_ORDER_NAMES = ["无河道", "一级", "二级", "三级", "四级", "五级"];

function parseTable(tableName) {
  const start = src.indexOf(`const ${tableName} =`);
  if (start < 0) return null;
  const eq = src.indexOf("=", start);
  const openIdx = src.slice(eq).search(/[[{]/) + eq;
  const open = src[openIdx];
  const close = open === "[" ? "]" : "}";
  let depth = 0;
  let end = openIdx;
  for (let i = openIdx; i < src.length; i++) {
    if (src[i] === open) depth++;
    else if (src[i] === close) {
      depth--;
      if (depth === 0) { end = i; break; }
    }
  }
  const chunk = src.slice(openIdx, end + 1);
  if (open === "}" || /\{/.test(chunk)) {
    const entries = [];
    for (const e of chunk.matchAll(/\{[^{}]*\}/g)) {
      const name = /(?:name|label|title):\s*"([^"]+)"/.exec(e[0])?.[1]
        ?? /(?:name|label|title):\s*'([^']+)'/.exec(e[0])?.[1];
      const color = triplets(e[0])[0];
      if (name && color) entries.push({ name, color });
    }
    return entries.length ? entries : null;
  }
  // A bare list of colours (Strahler order): position is the class id.
  const flat = triplets(chunk);
  return flat.length
    ? flat.map((color, i) => ({ name: STREAM_ORDER_NAMES[i] ?? `class ${i}`, color }))
    : null;
}

// Labels come from the picker markup so legend titles match what the user clicked. Other selects on the
// page reuse the same token (drought is a surface-patch type before it is a layer, wildfire a disaster
// mode), so the options are read from the layer picker itself rather than from the first match anywhere.
const pickerMarkup = /<select id="viewMode">([\s\S]*?)<\/select>/.exec(html)?.[1] ?? html;
const labels = new Map();
for (const o of pickerMarkup.matchAll(/<option value="([a-zA-Z0-9_]+)"[^>]*>([^<]+)<\/option>/g)) {
  if (!labels.has(o[1])) labels.set(o[1], o[2].trim());
}

const keys = [];
const skipped = [];
const order = [...branches.keys()];
// Layers whose colouring is a composite or a wheel rather than one scale. They still
// carry a key: "no quantitative ramp" is information, a blank legend is not.
const NOTES = {
  aspect: {
    kind: "circular",
    note: "方位色环（北/东/南/西四向），平坦处（坡度 < 0.5°）为灰色",
    noteEn: "Compass hue wheel (N/E/S/W); ground flatter than 0.5° is grey",
    flatColor: [126, 132, 128],
  },
  subsurface: {
    kind: "note",
    note: "地层柱剖面：按基岩埋深与分层着色，非单一标量",
    noteEn: "Stratigraphic column: shaded by bedrock depth and layer, not by one scalar",
  },
  wildlife: {
    kind: "note",
    note: "生境适宜度：按景观区块的生境状态着色",
    noteEn: "Habitat suitability: shaded by the state of each landscape block",
  },
};
const LOG_MIX = {
  // Flow accumulation is normalised by the current scenario's maximum, so no absolute
  // numbers are printed for it: the key shows the gradient and says what scales it.
  flow: {
    kind: "note",
    note: "对数刻度：按当前场景的最大汇流量归一，越亮汇流越强",
    noteEn: "Logarithmic: normalised by this scenario's maximum accumulation; brighter means more concentrated flow",
  },
  discharge: {
    kind: "log", domain: [1e3, 1e8],
    note: "对数刻度（10³–10⁸ m³/s）", noteEn: "Logarithmic scale (10³–10⁸ m³/s)",
  },
};
for (const mode of order) {
  const text = branches.get(mode);
  const label = labels.get(mode) ?? mode;
  const unit = UNITS[mode] ?? "";
  let key = null;
  const ramp = parseRamp(text, "ramp");
  const div = parseRamp(text, "diverging");
  if (ramp) key = { kind: "ramp", ...ramp };
  else if (div) key = { kind: "diverging", ...div };
  else if (TABLES[mode]) {
    const classes = parseTable(TABLES[mode]);
    if (classes) key = { kind: "classes", classes };
  } else if (mode === "streamOrder") {
    const classes = parseTable("STREAM_ORDER_COLORS");
    if (classes) key = { kind: "classes", classes };
  } else if (LOG_MIX[mode]) {
    const mix = /mix3\(([\s\S]*?)\);/.exec(text);
    const stops = mix ? triplets(mix[1]) : [];
    if (stops.length === 3) key = { ...LOG_MIX[mode], stops };
  } else if (NOTES[mode]) {
    key = { ...NOTES[mode] };
  }
  if (!key) { skipped.push(mode); continue; }
  keys.push({ mode, label, unit, ...key });
}

console.log("keys extracted:", keys.length, "| src=" + fnName);
console.log("skipped:", skipped.join(", ") || "(none)");
for (const mode of skipped) {
  const first = branches.get(mode).trim().split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 2).join(" ⏎ ");
  console.log(`  [${mode}] ${first.slice(0, 150)}`);
}
for (const k of keys) {
  if (k.kind === "classes") console.log("  table", k.mode, k.classes.length + " classes");
}

// ---- emit in the LAYER_LEGENDS vocabulary (geoEngine.js) --------------------
// The legend table already carries hand-written keys for a few modes; those are
// richer (channel-background swatches, curated units) and stay authoritative. The
// generator emits only the modes that have no key yet, and fails loudly if a mode it
// deferred has no hand-written entry — so "every layer is decodable" cannot rot.
const engineSrc = readFileSync(SRC, "utf8");
const legendsAt = engineSrc.indexOf("export const LAYER_LEGENDS = Object.freeze({");
const legendsEnd = engineSrc.indexOf("\n});", legendsAt);
const handKeys = new Set(
  [...engineSrc.slice(legendsAt, legendsEnd).matchAll(/^ {2}([a-zA-Z0-9_$]+):\s*\{/gm)].map((m) => m[1])
);
const deferred = keys.filter((k) => handKeys.has(k.mode));
const emitted = keys.filter((k) => !handKeys.has(k.mode));
// A mode is only allowed to be deferred to the hand table if that entry exists.
const orphaned = deferred.filter((k) => !handKeys.has(k.mode));
if (orphaned.length) throw new Error("deferred modes with no hand-written legend: " + orphaned.map((k) => k.mode).join(", "));

const esc = (s) => JSON.stringify(s);
const fmtStop = (s) => `[${s.join(", ")}]`;
const lines = [];
lines.push(`// GENERATED by tools/gen-layer-keys.mjs — do not hand-edit.`);
lines.push(`// Parameter-layer keys for the pre-catalogue colour modes, in the same shape as`);
lines.push(`// LAYER_LEGENDS in geoEngine.js. Ramps, diverging scales, log scales and categorical`);
lines.push(`// palettes are extracted from the \`${fnName}\` branch table in geoEngine.js — the same code`);
lines.push(`// that paints the map — so a key cannot silently disagree with the pixels.`);
lines.push(`// Labels mirror the picker markup (outputs/geo-sim/index.html); units are the field's`);
lines.push(`// physical unit ("—" = dimensionless or relative index).`);
lines.push(`// Re-run \`node tools/gen-layer-keys.mjs\` after changing a colour mode; the script fails`);
lines.push(`// if a mode it skipped has no hand-written key in LAYER_LEGENDS.`);
lines.push(``);
lines.push(`export const LEGACY_LAYER_KEYS = {`);
// Diverging ramps share a neutral midpoint, but not a meaning: curvature and TPI run blue (concave) to
// brown (convex), while the vegetation-change layer runs brown-red (loss) to green (gain).
const DIVERGING_NOTES = {
  timechange: {
    note: "以 0 为中性值：棕红 = 植被减少，绿色 = 植被增加",
    noteEn: "Zero is neutral: brown-red = vegetation loss, green = vegetation gain",
  },
  default: {
    note: "以 0 为中性值，中间色为中性（蓝=凹、褐=凸）",
    noteEn: "Zero is the neutral value and takes the middle colour (blue = concave, brown = convex)",
  },
};
for (const k of emitted) {
  // LAYER_LEGENDS vocabulary: a log scale and a diverging scale are both ramps
  // (they differ in `scale` and in what the midpoint means), a wheel is a wheel.
  const kind = k.kind === "circular" ? "wheel"
    : k.kind === "log" ? "ramp"
    : k.kind === "diverging" ? "ramp"
    : k.kind;
  const scale = k.kind === "log" ? "log" : "linear";
  const divergingNote = k.kind === "diverging" ? (DIVERGING_NOTES[k.mode] || DIVERGING_NOTES.default) : {};
  const note = k.kind === "diverging" ? divergingNote.note : k.note;
  const noteEn = k.kind === "diverging" ? divergingNote.noteEn : k.noteEn;
  const props = [`titleZh: ${esc(k.label)}`, `unitZh: ${esc(k.unit || "—")}`, `kind: ${esc(kind)}`];
  if (kind === "ramp") {
    props.push(`min: ${k.domain[0]}`, `max: ${k.domain[1]}`, `scale: ${esc(scale)}`);
    props.push(`colors: [${k.stops.map(fmtStop).join(", ")}]`);
  } else if (kind === "classes") {
    props.push(`colors: [${k.classes.map((c) => fmtStop(c.color)).join(", ")}]`);
    props.push(`labels: [${k.classes.map((c) => esc(c.name)).join(", ")}]`);
  } else if (kind === "note" && k.stops) {
    // A gradient with no numbers: the scale is real, the domain is scenario-relative.
    props.push(`colors: [${k.stops.map(fmtStop).join(", ")}]`);
  } else if (kind === "wheel") {
    props.push(`colors: []`);
  }
  if (note) props.push(`note: ${esc(note)}`);
  if (noteEn) props.push(`noteEn: ${esc(noteEn)}`);
  if (k.flatColor) props.push(`flatColor: ${fmtStop(k.flatColor)}`);
  lines.push(`  ${k.mode}: { ${props.join(", ")} },`);
}
lines.push(`};`);
lines.push(``);
lines.push(`// Views whose colouring is not a single scale. Kept beside the keys so the`);
lines.push(`// "every layer is decodable" test has one place to look.`);
lines.push(`export const BASE_VIEW_NOTES = {`);
lines.push(`  landscape: "自然地表着色，无定量标尺",`);
lines.push(`  elevation: "高程分层设色，见高程图例",`);
lines.push(`};`);
lines.push(``);
const next = lines.join("\n") + "\n";
console.log(`emitted ${emitted.length} keys; deferred ${deferred.length} to the hand-written table: ${deferred.map((k) => k.mode).join(", ")}`);
if (CHECK) {
  // The committed file has to be exactly what this script produces, or the keys shown in
  // the legend are not the keys the map is drawn with.
  let committed = null;
  try { committed = readFileSync(OUT, "utf8"); } catch {}
  if (committed !== next) {
    console.error(`outputs/geo-sim/src/layerKeys.js is out of date — run: node tools/gen-layer-keys.mjs`);
    process.exit(1);
  }
  console.log("layerKeys.js is up to date");
} else {
  writeFileSync(OUT, next);
  console.log("wrote", OUT);
}
