import * as THREE from "three";
import { sampleTerrainHeight, probeColumn } from "./continuousGrid.js";
import { WATER_MARINE } from "./aquaticHabitats.js";
export { terrainMainDiagonal, sampleTerrainHeight } from "./continuousGrid.js";
import { caveContains } from "./caveField.js";
import { lithologyDisplayColor, unclassifiedDisplayColor, wetRockDisplayColor, stratigraphicProfile, cavePassagePlan, columnDepthEdgesM } from "./geoLithology.js";
import { SUBSURFACE_LITHOLOGY } from "./lithologyTable.js";

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
// The bedding period the subsurface lamination used before it was derived from the model.
const DEFAULT_BEDDING_SPACING_M = 1.571;

export function volumeDisplayConfig(model, params = {}) {
  const sizeKm = Number(model.sizeKm) || 128;
  const caveFocus=params.worldView==="cave";
  const mode = caveFocus?"section":["solid", "section", "underwater"].includes(params.worldView) ? params.worldView : "solid";
  const cutIndex = mode === "section" && model.n > 2
    ? clamp(Math.round((Number(params.sectionPosition) || 50) / 100 * (model.n - 1)), 1, model.n - 2)
    : model.n - 1;
  const config = {
    mode, sizeKm, cutIndex, cutX: (cutIndex / (model.n - 1) - 0.5) * sizeKm,
    verticalScale: Number(params.verticalScale) || 1,
    depthScale: clamp(Number(params.subsurfaceDisplayScale) || 20, 1, 100),
    seaLevel: Number(params.seaLevel) || 0,
    depthM: Number(model.subsurface?.depthEdgesM?.[model.subsurface.layerCount]) || Number(params.subsurfaceDepthM) || 240,
    // Replaced by the modelled column's own bed thickness once the volume is built; this is the
    // spacing the subsurface lamination used before it was derived.
    beddingSpacingM: DEFAULT_BEDDING_SPACING_M
  };
  if(caveFocus){
    const span=Math.min(clamp(Number(params.caveLengthM)||480,80,800)/2000,sizeKm*0.08,(config.cutX+sizeKm/2)/1.35);
    const radius=Math.min(clamp(Number(params.caveRadiusM)||12,3,25),config.depthM*0.15)/1000;
    const roofDepth=clamp(Number(params.caveDepthM)||100,Math.min(20,config.depthM*0.4)+radius*1800,config.depthM-radius*1800);
    let h=Infinity;
    for(let z=-1;z<=1;z++)for(let x=-1;x<=1;x++){
      const sample=sampleTerrainHeight(model,config.cutX-span*0.24+x*span,z*radius/0.24);
      if(sample!==null)h=Math.min(h,sample);
    }
    config.caveFocus=true;
    config.cave={center:[config.cutX-span*0.24,(h-roofDepth*config.depthScale)*config.verticalScale/1000,0],
      halfSize:[span,radius/0.24*config.verticalScale*config.depthScale,radius/0.24]};
    // Anchor the passage skeleton to the real layer stack under the cave, so a cave in a thick host
    // spans that host and one in a thin host cannot. Without a dissolved host the fixed outline is
    // kept, because inventing bedding contacts would be worse than an honest generic cavity.
    const caveCellX = Math.round(clamp((config.cutX - span * 0.24) / sizeKm + 0.5, 0, 1) * (model.n - 1));
    const caveCellY = Math.round((model.n - 1) / 2);
    const column = subsurfaceColumnIndex(model, caveCellY * model.n + caveCellX);
    if (column >= 0) {
      try {
        const profile = stratigraphicProfile(model, column, { lithologyTable: SUBSURFACE_LITHOLOGY });
        const plan = cavePassagePlan(profile);
        if (plan) {
          config.cave.passagePlan = plan;
          config.cave.columnIndex = column;
        }
      } catch {
        // A malformed subsurface must leave the generic cavity rather than break the volume view.
      }
    }
  }
  return config;
}

export function subsurfaceColumnIndex(model, surfaceIndex) {
  const volume = model.subsurface;
  if (!volume?.columnCellCount) return -1;
  if (volume.columnCellCount === model.n * model.n) return surfaceIndex;
  const x = surfaceIndex % model.n, y = Math.floor(surfaceIndex / model.n);
  const gx = Math.round(x / (model.n - 1) * (volume.gridN - 1));
  const gy = Math.round(y / (model.n - 1) * (volume.gridN - 1));
  return gy * volume.gridN + gx;
}

// Subsurface tones come from the lithology table through the sRGB-to-linear derivation in
// geoLithology.js, so a material's colour is stated once, where the material is. A voxel whose code
// the table does not carry draws as code 0, the model's own unresolved material, as it already did.
const LITHOLOGY_COLORS = Object.keys(SUBSURFACE_LITHOLOGY)
  .map(code => new THREE.Color(...lithologyDisplayColor(SUBSURFACE_LITHOLOGY[code])));
// How much a saturated voxel darkens toward the wet tone depends on how much pore space it has:
// a saturated gravel changes appearance far more than a saturated granite, whose water sits in
// cracks the eye never sees. Porosity is the table's own property, so the display follows the rock.
const WET_DARKENING_AT_FULL_POROSITY = 0.30;
const WET_DARKENING_REFERENCE_POROSITY = 0.42;
const wetDarkening = porosity => WET_DARKENING_AT_FULL_POROSITY
  * Math.min(1, Math.max(0.25, (Number(porosity) || 0) / WET_DARKENING_REFERENCE_POROSITY));
const UNCLASSIFIED_COLOR = unclassifiedDisplayColor();
const WET_ROCK = new THREE.Color(...wetRockDisplayColor());
const unclassifiedTone = () => new THREE.Color(...UNCLASSIFIED_COLOR);
function splineWeights(t) {
  return [(1-t)**3/6, (3*t**3-6*t*t+4)/6, (-3*t**3+3*t*t+3*t+1)/6, t**3/6];
}

export function sampleStratumColor(model, surfaceX, surfaceY, layer) {
  const volume = model.subsurface;
  if (!volume?.columnCellCount || layer < 0) return unclassifiedTone();
  const grid = volume.columnCellCount === model.n * model.n ? model.n : volume.gridN;
  const x = surfaceX / (model.n - 1) * (grid - 1), y = surfaceY / (model.n - 1) * (grid - 1);
  const ix = Math.floor(x), iy = Math.floor(y), wx = splineWeights(x-ix), wy = splineWeights(y-iy);
  const color = new THREE.Color(0,0,0);
  let saturation = 0, wetDepth = 0;
  // Reconstruct display colors, never interpolate categorical IDs or rewrite scientific columns.
  for (let j=0;j<4;j++) for (let i=0;i<4;i++) {
    const voxel = layer * volume.columnCellCount + clamp(iy+j-1,0,grid-1)*grid + clamp(ix+i-1,0,grid-1);
    const weight = wx[i]*wy[j];
    const tone = LITHOLOGY_COLORS[volume.lithologyCode?.[voxel]] || LITHOLOGY_COLORS[0];
    color.r += tone.r*weight; color.g += tone.g*weight; color.b += tone.b*weight;
    const voxelSaturation = clamp(Number(volume.groundwaterSaturation?.[voxel]) || 0,0,1);
    saturation += voxelSaturation*weight;
    // Weight the darkening by the pore space that can actually hold the water. The volume's own
    // porosity is authoritative where it is present; otherwise the table's value for that code is.
    const porosity = Number.isFinite(volume.porosity?.[voxel])
      ? volume.porosity[voxel]
      : SUBSURFACE_LITHOLOGY[volume.lithologyCode?.[voxel]]?.porosity;
    wetDepth += voxelSaturation*wetDarkening(porosity)*weight;
  }
  return color.lerp(WET_ROCK, Math.min(0.45, wetDepth));
}

function buildStratumProfile(model, config) {
  const volume = model.subsurface;
  const layerCount = Math.max(0, (volume?.depthEdgesM?.length || 1) - 1);
  if (!volume?.columnCellCount || !layerCount) return null;
  const grid = volume.columnCellCount === model.n * model.n ? model.n : volume.gridN;
  const width = Math.max(2, grid), height = 4 * layerCount;
  // A per-build snapshot lets unversioned inputs reuse the median without caching stale edits.
  const depthModel = Number.isFinite(Number(model.brushStamp)) ? model : { ...model, brushStamp: 0 };
  const data = new Float32Array(width * height * 4), cache = new Map(), filteredCache = new Map();
  const kernel = [1, 8, 28, 56, 70, 56, 28, 8, 1];
  const filteredEdges = (x, y) => {
    const key = y * grid + x;
    if (filteredCache.has(key)) return filteredCache.get(key);
    const result = new Float64Array(layerCount + 1);
    // Low-pass column noise for display before magnifying depth; scientific columns stay intact.
    for (let j = 0; j < kernel.length; j++) for (let i = 0; i < kernel.length; i++) {
      const column = clamp(y + j - 4, 0, grid - 1) * grid + clamp(x + i - 4, 0, grid - 1);
      if (!cache.has(column)) cache.set(column, columnDepthEdgesM(depthModel, column, { seaLevel: config.seaLevel }));
      const edges = cache.get(column), weight = kernel[i] * kernel[j] / 65536;
      for (let layer = 0; layer <= layerCount; layer++) result[layer] += edges[layer] * weight;
    }
    filteredCache.set(key, result);
    return result;
  };
  const layerTones = Array.from({ length: layerCount }, (_, layer) => {
    const tone = new THREE.Color(0, 0, 0);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const sample = sampleStratumColor(model, (x + 0.5) / 8 * (model.n - 1), (y + 0.5) / 8 * (model.n - 1), layer);
      tone.r += sample.r / 64; tone.g += sample.g / 64; tone.b += sample.b / 64;
    }
    return tone;
  });
  const sampleEdges = (sx, sy) => {
    const x = sx / (model.n - 1) * (grid - 1), y = sy / (model.n - 1) * (grid - 1);
    const ix = Math.floor(x), iy = Math.floor(y), wx = splineWeights(x - ix), wy = splineWeights(y - iy);
    const result = new Float64Array(layerCount + 1);
    // Positive spline weights keep reconstructed contacts ordered, even where beds pinch out.
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      const edges = filteredEdges(clamp(ix + i - 1, 0, grid - 1), clamp(iy + j - 1, 0, grid - 1));
      const weight = wx[i] * wy[j];
      for (let layer = 0; layer <= layerCount; layer++) result[layer] += edges[layer] * weight;
    }
    return result;
  };
  for (let side = 0; side < 4; side++) for (let column = 0; column < width; column++) {
    const t = column / (width - 1), end = model.n - 1;
    const [x, y] = side === 0 ? [t * config.cutIndex, 0]
      : side === 1 ? [config.cutIndex, t * end]
      : side === 2 ? [(1 - t) * config.cutIndex, end] : [0, (1 - t) * end];
    const edges = sampleEdges(x, y);
    for (let layer = 0; layer < layerCount; layer++) {
      const tone = sampleStratumColor(model, x, y, layer).lerp(layerTones[layer], 0.38);
      const offset = ((side * layerCount + layer) * width + column) * 4;
      data.set([tone.r, tone.g, tone.b, edges[layer + 1]], offset);
    }
  }
  // Nearest filtering works on float textures without requiring float-linear filtering support.
  // The material reconstructs the continuous profile explicitly, including both corner endpoints.
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.FloatType);
  texture.minFilter = texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return { texture, width, height, layerCount, unknownColor: UNCLASSIFIED_COLOR };
}

function geometryBuilder() {
  const positions = [], colors = [], indices = [], depths = [], profileUvs = [], waterTables = [];
  return {
    polygon(points, tones, depthValues = [], profileValues = [], tableValues = []) {
      const start = positions.length / 3;
      points.forEach((point, i) => {
        positions.push(...point); colors.push(tones[i].r, tones[i].g, tones[i].b);
        depths.push(depthValues[i] || 0); profileUvs.push(...(profileValues[i] || [0, -1]));
        waterTables.push(tableValues[i] ?? -1);
      });
      for (let i = 1; i < points.length - 1; i++) indices.push(start, start + i, start + i + 1);
    },
    finish() {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
      geometry.setAttribute("stratumDepth", new THREE.Float32BufferAttribute(depths, 1));
      geometry.setAttribute("stratumUv", new THREE.Float32BufferAttribute(profileUvs, 2));
      geometry.setAttribute("tableDepth", new THREE.Float32BufferAttribute(waterTables, 1));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
      return geometry;
    }
  };
}

export function buildTerrainVolume(model, config) {
  const { sizeKm, cutIndex, verticalScale, depthScale, seaLevel, depthM } = config;
  const n = model.n, rim = [];
  for (let x = 0; x <= cutIndex; x++) rim.push(x);
  for (let y = 1; y < n; y++) rim.push(y * n + cutIndex);
  for (let x = cutIndex - 1; x >= 0; x--) rim.push((n - 1) * n + x);
  for (let y = n - 2; y > 0; y--) rim.push(y * n);
  const point = index => [(index % n) / (n - 1) * sizeKm - sizeKm / 2,
    model.height[index] * verticalScale / 1000,
    Math.floor(index / n) / (n - 1) * sizeKm - sizeKm / 2];
  let minHeight = Infinity;
  // A common floor closes the display solid; extensions below modeled columns are unclassified.
  for (let y = 0; y < n; y++) for (let x = 0; x <= cutIndex; x++) minHeight = Math.min(minHeight, model.height[y * n + x]);
  const baseY = (minHeight - depthM * depthScale) * verticalScale / 1000;
  const edges = model.subsurface?.depthEdgesM || [0, depthM];
  // Characteristic bed thickness of the modelled column, so the subsurface lamination is drawn at
  // the package's own bedding scale instead of one fixed period. Thickness-weighted harmonic mean,
  // matching how the surface shader derives its bedding frequency.
  const modeledThicknesses = [];
  for (let layer = 0; layer < Math.max(0, edges.length - 1); layer += 1) {
    const thickness = Number(edges[layer + 1]) - Number(edges[layer]);
    if (Number.isFinite(thickness) && thickness > 0.02) modeledThicknesses.push(thickness);
  }
  config.beddingSpacingM = modeledThicknesses.length
    ? modeledThicknesses.length / modeledThicknesses.reduce((sum, thickness) => sum + 1 / thickness, 0)
    : DEFAULT_BEDDING_SPACING_M;
  const profile = buildStratumProfile(model, config);
  const solid = geometryBuilder(), water = geometryBuilder();
  const unknown = unclassifiedTone();
  const seaY = seaLevel * verticalScale / 1000;
  const waterTop = new THREE.Color(0x5fa6b3), waterBottom = new THREE.Color(0x145064);
  const wallTone = profile ? new THREE.Color(1, 1, 1) : unknown;
  const tables = model.subsurface?.columnWaterTableDepthM
    ? rim.map(i=>probeColumn(model,i%n,Math.floor(i/n),0)?.waterTableM) : [];
  for (let r = 0; r < rim.length; r++) {
    const ia = rim[r], ib = rim[(r + 1) % rim.length];
    const a = point(ia), b = point(ib);
    const ax = ia % n, ay = Math.floor(ia / n), bx = ib % n, by = Math.floor(ib / n);
    const side = ay === 0 && by === 0 ? 0 : ax === cutIndex && bx === cutIndex ? 1
      : ay === n - 1 && by === n - 1 ? 2 : 3;
    const uv = (x, y) => [side === 0 ? x / cutIndex : side === 1 ? y / (n - 1)
      : side === 2 ? 1 - x / cutIndex : 1 - y / (n - 1), side];
    // One closed wall follows the terrain exactly; contacts are reconstructed per fragment.
    solid.polygon([a, b, [b[0], baseY, b[2]], [a[0], baseY, a[2]]],
      [wallTone, wallTone, wallTone, wallTone],
      [0, 0, (b[1] - baseY) * 1000 / (depthScale * verticalScale), (a[1] - baseY) * 1000 / (depthScale * verticalScale)],
      [uv(ax, ay), uv(bx, by), uv(bx, by), uv(ax, ay)],
      [tables[r],tables[(r+1)%rim.length],tables[(r+1)%rim.length],tables[r]]);
    solid.polygon([[(config.cutX - sizeKm / 2) / 2, baseY, 0], [a[0], baseY, a[2]], [b[0], baseY, b[2]]], [unknown, unknown, unknown]);
    const flags = model.landscapeNetwork?.waterFlags;
    if ((!flags || ((flags[ia] | flags[ib]) & WATER_MARINE)) && (a[1] < seaY || b[1] < seaY)) {
      let wa = a, wb = b;
      if (a[1] >= seaY || b[1] >= seaY) {
        const t = (seaY - a[1]) / (b[1] - a[1]);
        const shore = [a[0] + (b[0] - a[0]) * t, seaY, a[2] + (b[2] - a[2]) * t];
        if (a[1] >= seaY) wa = shore; else wb = shore;
      }
      water.polygon([[wa[0], seaY, wa[2]], [wb[0], seaY, wb[2]], wb, wa], [waterTop, waterTop, waterBottom, waterBottom]);
    }
  }
  return { solid: solid.finish(), waterSides: water.finish(), profile, baseY, boundarySamples: rim.length, modeledLayerCount: profile?.layerCount || 0 };
}

export function containsTerrainPoint(model, config, baseY, point) {
  if(caveContains(config.cave,point,0.015))return false;
  if (point.y <= baseY || (config.mode === "section" && point.x >= config.cutX)) return false;
  const height = sampleTerrainHeight(model, point.x, point.z);
  return height !== null && point.y < height * config.verticalScale / 1000;
}

export function constrainTerrainCamera(model, config, baseY, camera, target = null) {
  if (!containsTerrainPoint(model, config, baseY, camera.position)) return false;
  const surfaceY = sampleTerrainHeight(model, camera.position.x, camera.position.z) * config.verticalScale / 1000;
  const clearance = Math.max(0.00005, Math.min(0.02, config.sizeKm / (model.n - 1) * 0.005));
  // Resolve penetration locally: a shallow viewing ray can otherwise exit at a distant map edge.
  camera.position.y = surfaceY + clearance;
  if (target) camera.lookAt(target);
  return true;
}

// OrbitControls infers the next radius from the eye and pivot every frame.
// A one-sided lift feeds the penetration back into that radius on each drag.
export function constrainTerrainOrbit(model, config, baseY, camera, target) {
  const previousY = camera.position.y;
  if (!constrainTerrainCamera(model, config, baseY, camera)) return false;
  if (target) {
    target.y += camera.position.y - previousY;
    camera.lookAt(target);
  }
  return true;
}

export function underwaterFocus(model, config) {
  let best = null, score = 0;
  for (let i = 0; i < model.height.length; i++) {
    if (model.landscapeNetwork?.waterFlags && !(model.landscapeNetwork.waterFlags[i] & WATER_MARINE)) continue;
    const depthM = config.seaLevel - model.height[i];
    const x = i % model.n, y = Math.floor(i / model.n);
    const centrality = 1 - Math.hypot(x / (model.n - 1) - 0.5, y / (model.n - 1) - 0.5);
    if (depthM > 0.5 && depthM * centrality > score) {
      score = depthM * centrality;
      best = { x: (x / (model.n - 1) - 0.5) * config.sizeKm, z: (y / (model.n - 1) - 0.5) * config.sizeKm,
        y: model.height[i] * config.verticalScale / 1000, depthKm: depthM * config.verticalScale / 1000 };
    }
  }
  return best;
}
