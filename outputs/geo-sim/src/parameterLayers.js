/*
 * The parameter catalogue.
 *
 * The model computes about a hundred and thirty raster fields and the workspace exposed fifty-eight of
 * them, which leaves the tool reading as an illustration rather than an instrument: the quantities a
 * reader would actually ask for — how deep the water is in metres, what the factor of safety is, how
 * far down the bedrock is — were computed and then not shown.
 *
 * This is one table, and it drives three things at once: the colour of a layer, the key that explains
 * it, and the picker that offers it. They cannot disagree, because they read the same numbers.
 *
 * A domain is the range the field reaches in a default scenario, with the unit the field is in metres,
 * millimetres, cubic metres per second or a plain index. Deciding a scale and a domain per field by
 * hand is the point: a shared normalisation would make two layers look comparable when they are not.
 */

/** Shared ramps. One ramp per meaning keeps the maps readable across layers. */
const RAMPS = Object.freeze({
  // Water quantity: a channel carrying more water is darker and bluer.
  water: [[214, 231, 235], [150, 200, 214], [88, 158, 190], [46, 108, 158], [26, 66, 116]],
  // Depth below a surface: shallow is pale, deep is dark.
  depth: [[236, 231, 220], [198, 190, 172], [146, 146, 138], [92, 104, 112], [44, 60, 78]],
  // Ground and rock: nothing here is water, so the blue channel stays low.
  earth: [[226, 210, 182], [198, 172, 132], [166, 132, 92], [124, 94, 66], [78, 58, 44]],
  // Hazard: green through amber to red, the convention a reader already knows.
  risk: [[86, 148, 96], [176, 196, 104], [232, 200, 96], [222, 140, 72], [188, 66, 58]],
  // Factor of safety is inverted: a low number is the dangerous end, so the ramp runs red to green.
  safety: [[186, 62, 54], [222, 138, 70], [232, 202, 98], [166, 196, 104], [78, 146, 92]],
  // A water deficit runs from surplus (wet) to deficit (dry) through a neutral middle.
  deficit: [[46, 108, 158], [128, 178, 196], [232, 232, 222], [214, 176, 118], [168, 96, 62]],
  // Speed and stress: a neutral sequential ramp that does not imply a hazard judgement.
  slate: [[228, 230, 228], [178, 190, 194], [124, 146, 158], [74, 100, 120], [38, 60, 78]],
  // A fraction of something: white to saturated.
  fraction: [[240, 240, 236], [196, 214, 200], [140, 186, 168], [80, 148, 140], [36, 96, 108]],
  // Vegetation and soil properties: the green family, distinct from the water ramps.
  growth: [[232, 232, 214], [196, 214, 164], [146, 186, 122], [94, 148, 96], [52, 104, 76]]
});

// `note` is the Chinese key sentence the legend prints; `noteEn` is its English counterpart. Both are
// optional because most layers are readable from their scale alone.
const layer = (id, path, labelZh, unitZh, group, ramp, domain, scale = "linear", note = "", noteEn = "") =>
  Object.freeze({ id, path, labelZh, unitZh, group, ramp, domain, scale, note, noteEn });

/*
 * Every entry below was checked against the field's measured distribution before it was added: a layer
 * whose field is constant, or that varies across a few percent of its range, is drawn flat and tells a
 * reader nothing. Fields that failed that check are not here.
 */
export const PARAMETER_LAYERS = Object.freeze([
  // --- Hazard, in physical units -----------------------------------------------------------------
  // These are the counterparts of the 0-1 hazard indices: the same assessment expressed as a depth of
  // water, a velocity, a safety factor or a moisture content, which is what makes it checkable.
  layer("floodDepthDimensional", "hazards.dimensional.floodDepthM", "洪水淹没深度", "m", "hazard", RAMPS.water, [0, 1.2], "linear",
    "洪水风险模型估算的淹没深度，不代表实测淹没范围",
    "modelled depth on the flood-screening surface, not a surveyed flood extent"),
  layer("floodVelocity", "hazards.dimensional.floodVelocityMs", "洪水流速", "m/s", "hazard", RAMPS.slate, [0.005, 2.4], "log",
    "风险筛查估算值，非水动力模拟结果",
    "screening velocity, not a hydraulic solution"),
  layer("factorOfSafety", "hazards.dimensional.factorOfSafety", "边坡安全系数", "—", "hazard", RAMPS.safety, [1, 200], "log",
    "1 表示极限平衡，高值仅表示未识别到明显失稳因素",
    "limit-equilibrium screening factor; 1.0 is limiting equilibrium, and a high value means the screen found no driver"),
  layer("waterDeficitDimensional", "hazards.dimensional.waterDeficitMm", "水分盈亏", "mm", "hazard", RAMPS.deficit, [-1300, 320], "linear",
    "降水量减去潜在蒸散量，负值表示缺水",
    "precipitation minus potential evapotranspiration; negative is a deficit"),
  layer("fineFuelMoisture", "hazards.dimensional.fineFuelMoisture", "细小可燃物含水率", "—", "hazard", RAMPS.water, [0.25, 0.29], "linear",
    "水分质量与可燃物干重之比，估算值接近平衡含水率",
    "fraction of dry mass; the range is narrow because the screen keeps it near the fuel's equilibrium"),
  // --- Hazard, as the current simulation time -----------------------------------------------------
  layer("currentFloodHazard", "hazards.currentFloodHazard", "当前时刻洪水风险", "—", "hazardTime", RAMPS.risk, [0, 1], "linear"),
  layer("currentDroughtStress", "hazards.currentDroughtStress", "当前时刻干旱胁迫", "—", "hazardTime", RAMPS.risk, [0, 1], "linear"),
  layer("currentWildfireRisk", "hazards.currentWildfireRisk", "当前时刻野火风险", "—", "hazardTime", RAMPS.risk, [0, 1], "linear"),
  layer("currentLandslideRisk", "hazards.currentLandslideRisk", "当前时刻滑坡风险", "—", "hazardTime", RAMPS.risk, [0, 1], "linear"),
  layer("currentHazardIndex", "hazards.currentHazardIndex", "当前时刻综合危险度", "—", "hazardTime", RAMPS.risk, [0, 1], "linear"),
  layer("currentProjectedVegetation", "hazards.currentProjectedVegetation", "当前植被覆盖估算", "—", "hazardTime", RAMPS.growth, [0, 1], "linear"),
  layer("projectedVegetation", "hazards.projectedVegetation", "期末植被覆盖预测", "—", "hazardTime", RAMPS.growth, [0, 1], "linear",
    "模拟结束时的植被覆盖预测",
    "vegetation the scenario projects at the end of its simulation time"),
  // --- Channel and hillslope hydraulics, in physical units ----------------------------------------
  layer("channelDepth", "hydraulics.channelDepthM", "河道水深", "m", "hydraulics", RAMPS.water, [0.05, 4], "log",
    "有限宽河道的正常水深估算，未考虑回水效应",
    "normal-depth estimate for a finite-width channel, not a backwater solution"),
  layer("channelWidth", "hydraulics.channelWidthM", "河道宽度", "m", "hydraulics", RAMPS.water, [0, 40], "linear",
    "根据流量、坡降、河谷约束和根系估算，非实测断面",
    "width estimated from discharge, slope, confinement and roots; not a surveyed cross section"),
  layer("shearStress", "hydraulics.shearStressPa", "床面剪切应力", "Pa", "hydraulics", RAMPS.slate, [0.05, 250], "log"),
  layer("sedimentTransport", "hydraulics.sedimentTransportIndex", "输沙强度指标", "—", "hydraulics", RAMPS.earth, [0, 12], "linear"),
  layer("runoffDepth", "hydroBudget.localRunoffDepthMm", "年径流深", "mm/a", "hydraulics", RAMPS.water, [60, 500], "linear"),
  layer("runoffVolume", "localRunoffAnnualM3", "年径流总量", "m³/a", "hydraulics", RAMPS.water, [2e4, 5e5], "log"),
  // Hydrologically filled elevation: the surface the router actually sees, with closed depressions
  // raised to their spill point. The difference from the raw height is what shows where they were.
  layer("filledElevation", "filledHeight", "填洼后高程", "m", "hydraulics", RAMPS.earth, [400, 1400], "linear",
    "汇流计算中将洼地填至溢流点后的高程，非实测水位",
    "depressions raised to their spill point for routing; not a surveyed water surface"),
  // --- Flow direction ----------------------------------------------------------------------------
  layer("flowAngle", "dInfinityAngleDeg", "D∞ 流向方位角", "°", "flow", null, [0, 360], "circular"),
  layer("flowPrimaryFraction", "dInfinityPrimaryFraction", "主流向分配比例", "—", "flow", RAMPS.fraction, [0.5, 1], "linear"),
  layer("flowSecondaryFraction", "dInfinitySecondaryFraction", "次流向分配比例", "—", "flow", RAMPS.fraction, [0, 0.5], "linear"),
  // --- Subsurface --------------------------------------------------------------------------------
  layer("bedrockDepth", "subsurface.columnBedrockDepthM", "基岩埋深", "m", "subsurface", RAMPS.earth, [5, 60], "linear"),
  layer("waterTableDepth", "subsurface.columnWaterTableDepthM", "地下水位埋深", "m", "subsurface", RAMPS.water, [10, 90], "linear"),
  layer("columnStorage", "subsurface.columnStorageMm", "地下储水量", "mm", "subsurface", RAMPS.water, [8000, 40000], "linear"),
  layer("fractureRisk", "subsurface.columnFractureRisk", "岩体破裂风险", "—", "subsurface", RAMPS.risk, [0.2, 0.75], "linear"),
  layer("liquefactionRisk", "subsurface.columnLiquefactionRisk", "液化风险", "—", "subsurface", RAMPS.risk, [0, 0.5], "linear"),
  layer("inferenceReliability", "subsurface.columnInferenceReliability", "地下推断可信度", "—", "subsurface", RAMPS.growth, [0.4, 0.6], "linear",
    "反映地下剖面中依赖推断而非观测的程度",
    "how much of the column rests on inference rather than observation"),
  // --- Surface properties ------------------------------------------------------------------------
  layer("interceptionCapacity", "surface.interceptionCapacity", "冠层截留容量", "mm", "surface", RAMPS.growth, [1, 8], "linear"),
  layer("vegetationResilience", "surface.vegetationResilience", "植被恢复力", "—", "surface", RAMPS.growth, [0.45, 0.7], "linear"),
  layer("windExposure", "wind.exposure", "风暴露度", "—", "surface", RAMPS.slate, [0, 1.1], "linear")
]);

const BY_ID = new Map(PARAMETER_LAYERS.map(entry => [entry.id, entry]));

export function parameterLayer(id) {
  return BY_ID.get(String(id)) || null;
}

/** Read a registry layer's field out of a model, following the dotted path. */
export function parameterValue(model, entry, index) {
  const value = String(entry.path).split(".").reduce((node, key) => node?.[key], model);
  const numeric = Number(value?.[index]);
  return Number.isFinite(numeric) ? numeric : null;
}

/** Mix a ramp at t in 0..1. */
function sampleRamp(ramp, t) {
  const clamped = Math.max(0, Math.min(1, t));
  const scaled = clamped * (ramp.length - 1);
  const lower = ramp[Math.floor(scaled)];
  const upper = ramp[Math.min(ramp.length - 1, Math.floor(scaled) + 1)];
  const blend = scaled - Math.floor(scaled);
  return lower.map((channel, index) => Math.round(channel + (upper[index] - channel) * blend));
}

/** Aspect-style hue wheel for a bearing in degrees, used by the flow-direction layer. */
function bearingColor(degrees) {
  const hue = ((((Number(degrees) || 0) % 360) + 360) % 360) / 360;
  const chroma = (1 - Math.abs(2 * 0.54 - 1)) * 0.58;
  const second = chroma * (1 - Math.abs(((hue * 6) % 2) - 1));
  const offset = 0.54 - chroma / 2;
  const sector = Math.floor(hue * 6) % 6;
  const rgb = [[chroma, second, 0], [second, chroma, 0], [0, chroma, second],
    [0, second, chroma], [second, 0, chroma], [chroma, 0, second]][sector];
  return rgb.map(channel => Math.round((channel + offset) * 255));
}

/** The colour of one cell of a registry layer, or null when the cell carries no value. */
export function parameterLayerColor(model, id, index, noData = [122, 128, 124]) {
  const entry = BY_ID.get(String(id));
  if (!entry) return null;
  const value = parameterValue(model, entry, index);
  if (value === null) return noData;
  if (entry.scale === "circular") return bearingColor(value);
  const [low, high] = entry.domain;
  if (entry.scale === "log") {
    if (value <= 0) return noData;
    const span = Math.log10(high) - Math.log10(Math.max(low, 1e-6));
    return sampleRamp(entry.ramp, span > 0 ? (Math.log10(value) - Math.log10(Math.max(low, 1e-6))) / span : 0);
  }
  const span = high - low;
  return sampleRamp(entry.ramp, span > 0 ? (value - low) / span : 0);
}

/**
 * The key for a registry layer, in the shape the analysis legend already reads.
 * A circular layer is drawn as a wheel, and a logarithmic one says so.
 */
export function parameterLayerLegend(id) {
  const entry = BY_ID.get(String(id));
  if (!entry) return null;
  return {
    titleZh: entry.labelZh,
    unitZh: entry.unitZh,
    kind: entry.scale === "circular" ? "wheel" : "ramp",
    colors: entry.ramp || [],
    min: entry.domain[0],
    max: entry.domain[1],
    scale: entry.scale === "log" ? "log" : "linear",
    note: entry.note || "",
    noteEn: entry.noteEn || ""
  };
}

/** The picker's view: registry layers grouped by theme, with the group labels a reader sees. */
export const PARAMETER_GROUPS = Object.freeze([
  { id: "hazard", labelZh: "危险性（物理量）" },
  { id: "hazardTime", labelZh: "危险性（当前时刻）" },
  { id: "hydraulics", labelZh: "水文与水力" },
  { id: "flow", labelZh: "流向" },
  { id: "subsurface", labelZh: "地下" },
  { id: "surface", labelZh: "地表属性" }
]);

export function parameterLayersByGroup() {
  return PARAMETER_GROUPS.map(group => ({
    ...group,
    layers: PARAMETER_LAYERS.filter(entry => entry.group === group.id)
  })).filter(group => group.layers.length);
}
