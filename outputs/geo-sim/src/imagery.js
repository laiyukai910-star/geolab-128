export const sources = {
  global: {
    template:"https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg",
    max:14,
    credit:'<a href="https://maps.eox.at/" target="_blank" rel="noopener">EOX Maps</a> · <a href="https://s2maps.eu/" target="_blank" rel="noopener">Sentinel-2 cloudless</a> by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 &amp; 2017) · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>'
  },
  us:{
    template:"https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}",
    max:16,
    credit:'USDA · <a href="https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer" target="_blank" rel="noopener">USGS The National Map: Orthoimagery</a>'
  }
};
const my=lat=>(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2;

// Parse coordinates locally; never resolve arbitrary or shortened URLs.
export function locationPair(value){
  let text=value.trim();
  if(/^https?:/i.test(text)){
    const url=new URL(text);
    if(!/(^|\.)google\.[a-z.]+$/i.test(url.hostname))throw new Error("Google Maps URL");
    text=url.pathname.match(/@(-?[\d.]+,-?[\d.]+)/)?.[1] ||
      url.searchParams.get("center") || url.searchParams.get("query") || url.searchParams.get("q") || "";
    if(!text)throw new Error("lat, lon");
  }
  const match=text.match(/^(-?\d+(?:\.\d+)?)(?:\s*[,，]\s*|\s+)(-?\d+(?:\.\d+)?)$/);
  return match ? [Number(match[1]),Number(match[2])] : null;
}

export function imageryPlan(bounds,key){
  const [w,s,e,n]=bounds,source=sources[key];
  if(key==="us" && (w < -125 || e > -66 || s < 24 || n > 50))throw new RangeError("USGS: contiguous USA only");
  for(let z=source.max;z>=0;z--){
    const world=256*2**z,left=(180+w)/360*world,right=(180+e)/360*world;
    const top=my(n)*world,bottom=my(s)*world;
    const x0=Math.floor(left/256),y0=Math.floor(top/256);
    const cols=Math.ceil(right/256)-x0,rows=Math.ceil(bottom/256)-y0;
    if(cols*rows>49)continue;
    const tiles=[];
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++)tiles.push({
      x:i*256,y:j*256,url:source.template.replace("{z}",z).replace("{y}",y0+j).replace("{x}",x0+i)
    });
    return {cols,rows,tiles,credit:source.credit,width:right-left,x:left-256*x0,
      size:Math.max(256,Math.round(right-left)),row:t=>my(n+(s-n)*t)*world-y0*256};
  }
}

// Keep the bitmap out of DEM data and worker messages. Each scanline matches
// the same north-up latitude interpolation as the height sampler.
export async function composeImagery(plan,signal,progress){
  const mosaic=document.createElement("canvas");
  mosaic.width=plan.cols*256;mosaic.height=plan.rows*256;
  const ctx=mosaic.getContext("2d");
  let next=0,done=0;
  async function worker(){
    while(next<plan.tiles.length){
      signal.throwIfAborted();
      const tile=plan.tiles[next++];
      const response=await fetch(tile.url,{signal,credentials:"omit"});
      if(!response.ok)throw new Error("Imagery HTTP "+response.status);
      const bitmap=await createImageBitmap(await response.blob());
      try{
        if(bitmap.width!==256||bitmap.height!==256)throw new Error("Missing imagery");
        ctx.drawImage(bitmap,tile.x,tile.y);
      }finally{bitmap.close();}
      progress(++done,plan.tiles.length);
    }
  }
  await Promise.all(Array.from({length:4},worker));
  signal.throwIfAborted();
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=plan.size;
  const output=canvas.getContext("2d");
  for(let y=0;y<plan.size;y++){
    const start=plan.row(y/plan.size);
    output.drawImage(mosaic,plan.x,start,plan.width,plan.row((y+1)/plan.size)-start,0,y,plan.size,1);
  }
  mosaic.width=0;
  return {canvas,credit:plan.credit};
}
