import { parameterLayer } from "./parameterLayers.js";
import { nodeAreaFactor } from "./continuousGrid.js";

const fields = {
  shadedRelief:"height", hillshade:"hillshade",
  elevation: "height", precipitation: "precipitation", temperature: "temperature", flow: "flowAccumulation",
  velocity: "hydraulics.flowVelocity", shear: "hydraulics.shearStressPa", sediment: "hydraulics.sedimentTransportIndex",
  erosion: "hydraulics.erosionRisk", deposition: "hydraulics.depositionRisk", streamPower: "hydraulics.streamPowerWm2",
  hazard: "hazards.currentHazardIndex", flood: "hazards.currentFloodHazard", drought: "hazards.currentDroughtStress",
  wildfire: "hazards.currentWildfireRisk", landslide: "hazards.currentLandslideRisk", builtDamage: "builtResilience.currentDamageIndex",
  subsurface: "subsurface.columnBedrockDepthM", aquifer: "subsurface.columnAquiferPotential",
  undergroundRisk: "subsurface.columnEngineeringRisk", confidence: "dataConfidence.observedSupport",
  slope: "slope", curvature: "terrainDiagnostics.curvature", tpi: "terrainDiagnostics.tpi", roughness: "terrainDiagnostics.roughness",
  vegetation: "surface.vegetation", biomass: "surface.biomassCarbonKgM2", canopy: "surface.canopyHeight",
  lai: "surface.leafAreaIndex", infiltration: "surface.infiltrationCapacity", soilwater: "surface.availableWaterCapacityMm",
  rootdepth: "surface.rootDepthM", impervious: "surface.imperviousFraction", runoff: "runoffCoefficient",
  wetness: "wetnessIndex", wind: "windSpeed", evapotranspiration: "surface.actualEvapotranspiration",
  waterbalance: "surface.waterBalance", eventRunoff: "hydroBudget.nrcsEventRunoffRatio", curveNumber: "surface.curveNumber",
  groundwaterRecharge: "hydroBudget.groundwaterRechargeMm", soilStorage: "hydroBudget.soilStorageChangeMm",
  hydraulicConductivity: "surface.hydraulicConductivityMmHr", canopyRoughness: "surface.canopyRoughnessLengthM",
  rootCohesion: "surface.rootCohesion", windShelter: "wind.shelter", rainShadow: "rainShadow"
};
const palettes = {
  shadedRelief: [[24,88,86],[62,130,97],[136,169,108],[203,199,134],[220,171,110],[180,116,83],[135,89,80],[174,157,150],[239,223,169]],
  hillshade: [[17,26,39],[55,71,83],[102,119,124],[165,176,173],[201,199,163],[252,231,164]],
  slope: [[26,58,83],[30,114,129],[86,168,141],[203,207,123],[247,173,80],[205,85,48],[114,38,56]],
  water: [[32,34,84],[42,76,164],[18,136,177],[32,187,164],[143,219,144],[253,222,83]],
  risk: [[42,28,78],[101,44,134],[174,45,115],[225,78,70],[249,146,50],[252,223,112]],
  plants: [[69,37,61],[113,70,65],[160,116,68],[173,172,68],[66,177,94],[11,100,88]],
  earth: [[33,44,89],[35,100,125],[66,146,111],[185,178,99],[216,130,61],[149,54,51]],
  signed: [[54,147,221],[57,191,195],[47,49,66],[241,152,62],[215,64,64]]
};
const dry = [46,52,64], sea = [18,48,68], missing = [133,128,138];
const signed = new Set(["curvature", "tpi", "timechange", "waterbalance", "soilStorage", "waterDeficitDimensional"]);
const logarithmic = new Set(["flow","velocity","shear","sediment","channelWidth","floodDepthDimensional"]);
const lut = colors => Array.from({length: 512}, (_, i) => {
  const p = i / 511 * (colors.length - 1), j = Math.min(colors.length - 2, Math.floor(p));
  return colors[j].map((v,k) => Math.round(v + (colors[j+1][k] - v) * (p-j)));
});
const tables = Object.fromEntries(Object.entries(palettes).map(([k,v]) => [k,lut(v)]));
export const reliefPalettes = {hillshade:palettes.hillshade,shadedRelief:palettes.shadedRelief};
export function shadeElevation(base,light) {
  if(!Number.isFinite(light))return missing;
  // Contrast is centred on the illumination of a horizontal surface.
  const contrast=Math.tanh((light-Math.SQRT1_2)*11);
  const gain=1+.38*contrast;
  return [Math.min(255,Math.round(base[0]*gain)),Math.min(255,Math.round(base[1]*gain)),
    Math.min(255,Math.round(base[2]*gain-contrast*9))];
}
function palette(mode) {
  if (["shadedRelief","hillshade","slope"].includes(mode)) return mode;
  if (/temperature|risk|hazard|damage|stress|drought|wildfire|landslide|erosion|impervious|deficit|shear|geostress|^flood$/i.test(mode)) return "risk";
  if (/veg|biomass|canopy|lai|root|moisture|interception|resilience|wildlife|connectivity/i.test(mode)) return "plants";
  if (/elevation|slope|roughness|terrain|bedrock|wind|factorOfSafety|^subsurface$/i.test(mode)) return "earth";
  return "water";
}

function reader(model, mode, { column, block, secondsPerYear }) {
  if (mode === "discharge") return i => model.discharge?.[i] / secondsPerYear;
  if (mode === "landscapeConnectivity") return i => block(model,i)?.meanNeighborConnectivity;
  if (mode === "wildlife") return i => model.wildlife?.blockStates?.[block(model,i)?.blockId]?.richness;
  if (mode === "timechange") return i => (model.hazards?.currentProjectedVegetation?.[i] ??
    model.hazards?.projectedVegetation?.[i]) - model.surface?.vegetation?.[i];
  if (mode === "geostress") return i => Math.max(column(model,"columnFractureRisk",i,NaN),
    column(model,"columnLiquefactionRisk",i,NaN));
  if (mode === "subsurfaceConfidence") return i => 0.7 * column(model,"columnVoxelObservedSupport",i,NaN)
    + 0.3 * column(model,"columnInferenceReliability",i,NaN);
  const path = fields[mode] ?? parameterLayer(mode)?.path;
  if (!path) return null;
  const [group,key] = path.split(".");
  if (group === "subsurface") return i => column(model,key,i,NaN);
  const data = path.split(".").reduce((o,k) => o?.[k],model);
  return i => data?.[i];
}

// Survey the actual display domain, using a bounded, deterministic reservoir for quantiles.
// Extrema, valid counts, integrated area and threshold statistics always use every node.
export function buildLayerDisplay(model, params, mode, legend, options = {}, accessors = {}) {
  if (!legend || ["wheel","classes"].includes(legend.kind)) return null;
  const read = reader(model,mode,accessors);
  if (!read) return null;
  const {n,height,cellSizeKm} = model;
  const size = n*n, sample = new Float64Array(Math.min(size,32768));
  let count = 0, nodata = 0, water = 0, zeros = 0, random = 2654435769;
  let min = Infinity, max = -Infinity, minPositive = Infinity, sum = 0, weight = 0;
  const mask = i => height[i] <= params.seaLevel;
  for (let i=0; i<size; i++) {
    if (mask(i)) { water++; continue; }
    const v = read(i);
    if (!Number.isFinite(v) || !Number.isFinite(height[i])) { nodata++; continue; }
    min = Math.min(v,min);
    max = Math.max(v,max);
    if (v>0) minPositive = Math.min(v,minPositive);
    if (v===0) zeros++;
    const w = nodeAreaFactor(i,n);
    weight += w;
    sum += w*v;
    count++;
    if (count <= sample.length) sample[count-1] = v;
    else {
      random = (Math.imul(1664525,random) + 1013904223) >>> 0;
      const j = Math.floor(random / 4294967296 * count);
      if (j < sample.length) sample[j] = v;
    }
  }
  const sorted = sample.subarray(0,Math.min(count,sample.length)).sort();
  const q = (f,start=0) => sorted[start + Math.floor(f*(sorted.length-start-1))] ?? null;
  const stats = { count, nodata, water, zeros, min:count?min:null, max:count?max:null, mean: count?sum/weight:null,
    km2: weight*cellSizeKm**2, sampled:sorted.length, p02:q(.02), p50:q(.5), p98:q(.98) };
  const domain = options?.[mode];
  const locked = Number.isFinite(domain?.min) && Number.isFinite(domain?.max) && domain.min < domain.max;
  const fixed = domain === "fixed" && Number.isFinite(legend.min) && Number.isFinite(legend.max);
  const full = domain === "full";
  const constant = count > 0 && min === max;
  let log = locked ? domain.scale === "log" : (legend.scale === "log" || (!fixed && logarithmic.has(mode))) && min >= 0 && max > 0;
  const separateZero = locked ? domain.separateZero : mode!=="hillshade" && mode!=="slope" && min===0 && max>0 && (log || (!fixed && zeros/count >= .1));
  let first = 0;
  if (separateZero) while (first < sorted.length && sorted[first]===0) first++;
  let lo = q(.02,first), hi = q(.98,first);
  if (full || lo==null || !(hi > lo)) { lo = separateZero ? minPositive : min; hi = max; }
  // Do not spend most of a flood-depth colour ramp on sub-millimetre numerical tails.
  if (!locked && !full && !fixed && mode==="floodDepthDimensional" && hi>.001) lo=Math.max(lo,.001);
  const centered = locked ? domain.centered : signed.has(mode) &&
    (fixed ? legend.min===-legend.max : min<0 && max>0);
  if (centered) {
    hi = Math.max(Math.abs(lo),Math.abs(hi));
    lo = -hi;
    log = false;
  }
  if (fixed || locked) { lo = fixed ? legend.min : domain.min; hi = fixed ? legend.max : domain.max; }
  if (log && !(lo>0)) log = false;
  const name = centered ? "signed" : palette(mode);
  const colors = palettes[name], table = tables[name];
  const scale = log ? "log" : "linear";
  const start = log ? Math.log(lo) : lo;
  const span = (log ? Math.log(hi) : hi) - start;
  const position = v => span > 0 ? Math.min(1, Math.max(0, ((log ? Math.log(Math.max(lo,v)) : v)-start)/span)) : .5;
  const color = i => {
    if (mask(i)) return sea;
    const v = read(i);
    if (!Number.isFinite(v) || !Number.isFinite(height[i])) return missing;
    if (separateZero && v===0) return dry;
    const base=table[Math.round(511*position(v))];
    if (mode!=="shadedRelief") return base;
    return shadeElevation(base,model.hillshade?.[i]);
  };
  const histogram = Array(32).fill(0);
  for (const v of sorted) if (!separateZero || v!==0) histogram[Math.round(position(v)*31)]++;
  const keepNote = (legend.kind==="ramp" && !signed.has(mode)) || mode==="waterDeficitDimensional";
  const key = { titleZh:legend.titleZh, unitZh:legend.unitZh, kind:"ramp", min: count ? lo : null,
    note:keepNote ? legend.note : "", noteEn:keepNote ? legend.noteEn : "",
    max: count ? hi : null, scale, colors, centered, separateZero, histogram, stats, constant,
    method: locked?"locked":fixed?"fixed":full?"full":"auto", fixedAvailable:Number.isFinite(legend.min),
    masks:{sea,missing,dry}, constantColor:count ? table[Math.round(position(min)*511)] : missing };
  if (mode==="shadedRelief" && count && hi>lo && !constant) {
    const target=(hi-lo)/24, decade=10**Math.floor(Math.log10(target));
    key.contourM=Math.max(.01,Number((decade*[1,2,5,10].find(k=>k*decade>=target)).toPrecision(6)));
  }
  function exceedance(threshold) {
    if (!Number.isFinite(threshold) || !count) return null;
    let nodes = 0, area = 0;
    for (let i=0; i<size; i++) {
      if (mask(i) || !Number.isFinite(height[i])) continue;
      const v = read(i);
      if (Number.isFinite(v) && v >= threshold) { nodes++; area += nodeAreaFactor(i,n); }
    }
    return { threshold, nodes, km2:area*cellSizeKm**2, fraction:area/weight };
  }
  return { mode, legend:key, color, exceedance, value:i=>mask(i)||!Number.isFinite(height[i])?null:read(i) };
}

// Grid nodes are sample centres. The outer half-pixels lie outside the integrated footprint.
// Emit short chunks so the largest grids never require one enormous JS string.
export async function layerAsciiGrid(model,display,threshold=null) {
  if (threshold!==null && !Number.isFinite(threshold)) throw new RangeError("Invalid threshold");
  const n=model.n, spacing=model.cellSizeKm*1000;
  const noData=-3.4028234663852886e38;
  const chunks=["NCOLS "+n+"\nNROWS "+n+"\nXLLCORNER "+(-spacing/2)+"\nYLLCORNER "+(-spacing/2)
    +"\nCELLSIZE "+spacing+"\nNODATA_VALUE "+noData+"\n"];
  const row=Array(n);
  let lines=[];
  for (let y=0;y<n;y++) {
    for (let x=0;x<n;x++) {
      const v=display.value(y*n+x);
      row[x]=!Number.isFinite(v)?noData:threshold===null?v:Number(v>=threshold);
    }
    lines.push(row.join(" "));
    if (lines.length===64 || y===n-1) {
      chunks.push(new Blob([lines.join("\n"),"\n"]));
      lines=[];
      if (n>=1024) await new Promise(resolve=>setTimeout(resolve,0));
    }
  }
  return new Blob(chunks,{type:"text/plain"});
}
