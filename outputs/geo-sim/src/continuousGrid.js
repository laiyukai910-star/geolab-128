import { WATER_MARINE } from "./wasmAbi.js";

// Grid coordinates are node-centred, +x east, +y south. The rendered TIN uses the lower diagonal.
export function terrainMainDiagonal(height, i, n) {
  return height[i] + height[i + n + 1] < height[i + 1] + height[i + n];
}

export function surfacePlane(model, gx, gy, sample = null) {
  const { n, height: h } = model;
  if (!(gx >= 0 && gy >= 0 && gx <= n - 1 && gy <= n - 1)) return null;
  const x = Math.min(n - 2, Math.floor(gx)), y = Math.min(n - 2, Math.floor(gy));
  const u = gx - x, v = gy - y, i = y * n + x;
  const a = sample ? sample(i) : h[i], b = sample ? sample(i+1) : h[i+1];
  const c = sample ? sample(i+n) : h[i+n], d = sample ? sample(i+n+1) : h[i+n+1];
  let dx, dy, origin = a;
  if (terrainMainDiagonal(h, i, n)) {
    dx = v <= u ? b-a : d-c;
    dy = v <= u ? d-b : c-a;
  } else if (u + v <= 1) {
    dx = b-a;
    dy = c-a;
  } else {
    dx = d-c;
    dy = d-b;
    origin = d - dx - dy;
  }
  return { elevationM: origin + u*dx + v*dy, dx, dy };
}

export function sampleTerrainHeight(model, xKm, zKm) {
  const size = Number(model.sizeKm) || 128;
  return surfacePlane(model, (xKm / size + .5) * (model.n-1), (zKm / size + .5) * (model.n-1))?.elevationM ?? null;
}

// Half-width boundary cells and quarter-area corners integrate to the actual square footprint.
export function nodeAreaFactor(column, n) {
  const x = column % n, y = Math.floor(column / n);
  return (x === 0 || x === n-1 ? .5 : 1) * (y === 0 || y === n-1 ? .5 : 1);
}

export function marineMask(model, level, i) {
  const flags = model.landscapeNetwork?.waterFlags;
  if (model.height[i] >= level) return 0;
  return !flags || (flags[i] & WATER_MARINE) ? 1 : -1;
}

// Integrate each unexaggerated face. A level shoreline clips a similar triangle
// from one corner; the integral of linear depth is area times mean corner depth.
export function measureTerrain(model, seaLevel) {
  const {n,height:h,sizeKm}=model;
  const step=sizeKm*1000/(n-1), triangle=step*step/2;
  let surfaceM2=0, marineM2=0, marineM3=0, bedM2=0;
  function wetPart(a,b,c,area,slopeFactor) {
    const lo=Math.min(a,b,c), hi=Math.max(a,b,c);
    if (hi<=0) return;
    const mid=a+b+c-lo-hi;
    let plan=area, volume=area*(a+b+c)/3;
    if (mid<=0) {
      plan=area*hi/(hi-lo)*hi/(hi-mid);
      volume=plan*hi/3;
    } else if (lo<0) {
      const dry=area*lo/(lo-hi)*lo/(lo-mid);
      plan-=dry;
      volume-=dry*lo/3;
    }
    marineM2+=plan;
    bedM2+=plan*slopeFactor;
    marineM3+=volume;
  }
  function face(i,j,k) {
    // i is the right-angle vertex.
    const a=seaLevel-h[i], b=seaLevel-h[j], c=seaLevel-h[k];
    const slopeFactor=Math.sqrt(1+((a-b)**2+(a-c)**2)/(step*step));
    surfaceM2+=triangle*slopeFactor;
    if (a<=0 && b<=0 && c<=0) return;
    const ma=marineMask(model,seaLevel,i), mb=marineMask(model,seaLevel,j), mc=marineMask(model,seaLevel,k);
    if (ma<=0 && mb<=0 && mc<=0) return;
    // Only the diagonal endpoints can belong to disconnected flooded components
    // on a four-neighbour grid. Split there at the same mask zero as the shader.
    if (mb*mc<0) wetPart(a,mb>0?b:c,(b+c)/2,triangle/2,slopeFactor);
    else wetPart(a,b,c,triangle,slopeFactor);
  }
  for(let y=0;y<n-1;y++) for(let x=0;x<n-1;x++){
    const i=y*n+x;
    if(terrainMainDiagonal(h,i,n)){
      face(i+1,i,i+n+1); face(i+n,i,i+n+1);
    }else{
      face(i,i+1,i+n); face(i+n+1,i+1,i+n);
    }
  }
  return {seaLevelM:seaLevel,planKm2:sizeKm**2,surfaceKm2:surfaceM2/1e6,
    marineKm2:marineM2/1e6,seabedKm2:bedM2/1e6,marineVolumeM3:marineM3};
}

export function probeColumn(model, gx, gy, depthM) {
  const plane = surfacePlane(model, gx, gy);
  if (!plane || !Number.isFinite(depthM) || depthM < 0) return null;
  const spacing = model.sizeKm * 1000 / (model.n-1);
  const magnitude = Math.hypot(plane.dx, plane.dy);
  const ground = {
    elevationM: plane.elevationM,
    slopeDeg: Math.atan(magnitude / spacing) * 180 / Math.PI,
    aspectDeg: magnitude ? (Math.atan2(-plane.dx, plane.dy) * 180 / Math.PI + 360) % 360 : null
  };
  const vol = model.subsurface;
  if (!vol?.layerCount || depthM > vol.depthEdgesM[vol.layerCount]) return ground;
  const n = vol.gridN, x = gx * (n-1) / (model.n-1), y = gy * (n-1) / (model.n-1);
  const x0 = Math.min(Math.floor(x),n-2), y0 = Math.min(Math.floor(y),n-2);
  const u = x-x0, v = y-y0, origin = y0*n+x0;
  const columns = [origin,origin+1,origin+n,origin+n+1];
  const weights = [(1-u)*(1-v),u*(1-v),(1-u)*v,u*v];
  const column = Math.round(y)*n+Math.round(x);
  function sample(data, offset = 0) {
    let sum = 0;
    for (let i = 0; i < 4; i++) {
      if (!weights[i]) continue;
      const value = data?.[columns[i]+offset];
      if (!Number.isFinite(value)) return null;
      sum += weights[i]*value;
    }
    return sum;
  }
  const edges = vol.depthEdgesM;
  let layer = 0;
  while (layer < vol.layerCount-1 && depthM >= edges[layer+1]) layer++;
  const offset = layer*vol.columnCellCount;
  return { ...ground, layer, column, depthM, topM: edges[layer], bottomM: edges[layer+1],
    lithology: vol.lithologyCode?.[offset+column], waterTableM: sample(vol.columnWaterTableDepthM),
    bedrockM: sample(vol.columnBedrockDepthM), saturation: sample(vol.groundwaterSaturation,offset),
    pressureKpa: sample(vol.porePressureKpa,offset), porosity: sample(vol.porosity,offset),
    temperatureC: sample(vol.temperatureC,offset), permeabilityMmHr: sample(vol.permeabilityMmHr,offset),
    observedSupport: sample(vol.voxelObservedSupport,offset) };
}
