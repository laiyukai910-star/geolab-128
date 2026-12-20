// Node-centred grid; x east, y south. Meteorological bearings point upwind.
export function blendBearing(base, observed, weight) {
  if (!Number.isFinite(observed) || weight <= 0) return base;
  const arc = ((observed - base) % 360 + 540) % 360 - 180;
  return ((base + arc * weight) % 360 + 360) % 360;
}

export function terrainAt(model,x,y,sea){
  const {n,height}=model;
  x=Math.max(0,Math.min(n-1,x));
  y=Math.max(0,Math.min(n-1,y));
  const a=Math.min(n-2,Math.floor(x)),b=Math.min(n-2,Math.floor(y));
  const u=x-a,v=y-b,i=b*n+a;
  // Use the water surface, never submarine relief, for atmospheric forcing.
  return (1-v)*((1-u)*Math.max(sea,height[i])+u*Math.max(sea,height[i+1]))+
    v*((1-u)*Math.max(sea,height[i+n])+u*Math.max(sea,height[i+n+1]));
}

export function upstreamBarrier(model,x,y,wx,wy,height,sea,fetchKm){
  const pitch=model.cellSizeKm, last=model.n-1;
  const bound=(p,d)=>Math.abs(d)<1e-12?Infinity:(d>0?p:last-p)/Math.abs(d);
  const reach=Math.min(fetchKm/pitch,bound(x,wx),bound(y,wy));
  if(reach<=0)return 0;
  const count=Math.min(18,Math.ceil(reach));
  let peak=0;
  for(let k=1;k<=count;k++){
    const distance=reach<=count?Math.min(k,reach):1+(reach-1)*((k-1)/(count-1))**1.5;
    const excess=terrainAt(model,x-wx*distance,y-wy*distance,sea)-height;
    if(excess>peak)peak=Math.max(peak,excess*Math.exp(-distance*pitch/fetchKm));
  }
  return peak;
}
