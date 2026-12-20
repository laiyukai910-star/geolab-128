const rad = Math.PI / 180;
const clip = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const tileRoot = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium";
const credits = "Mapzen Terrain Tiles / AWS Open Data · https://github.com/tilezen/joerd/blob/master/docs/attribution.md";
const mercatorY = lat => (1 - Math.asinh(Math.tan(lat * rad)) / Math.PI) / 2;

// Same local tangent approximation as the engine. Reject unsupported extents, never wrap a tile silently.
export function capturePlan({lat, lon, sizeKm}, resolution) {
  if (![lat,lon,sizeKm,resolution].every(Number.isFinite) || sizeKm < 4 || sizeKm > 512 ||
      Math.abs(lat) > 78 || resolution < 2) throw new RangeError("Invalid AOI (4–512 km, latitude ±78°)");
  const dy = sizeKm / (2 * 110.574), dx = sizeKm / (2 * 111.32 * Math.cos(lat * rad));
  if (Math.abs(lon) + dx >= 180) throw new RangeError("AOI crosses the date line");
  const bounds = [lon-dx, lat-dy, lon+dx, lat+dy];
  const n = Math.min(1024, Math.round(resolution));
  for (let z = 15; z >= 0; z--) {
    const world = 256 * 2 ** z;
    const left = (bounds[0]+180)/360*world-.5, right = (bounds[2]+180)/360*world-.5;
    const top = mercatorY(bounds[3])*world-.5, bottom = mercatorY(bounds[1])*world-.5;
    if (left < 0 || right+1 >= world || top < 0 || bottom+1 >= world) continue;
    if (right-left > n*2) continue;
    const x0 = Math.floor(left/256), y0 = Math.floor(top/256);
    const cols = Math.floor((right+1)/256)-x0+1, rows = Math.floor((bottom+1)/256)-y0+1;
    if (rows*cols > 25) continue;
    return { bounds, lat, lon, sizeKm, n, world, z, x0, y0, rows, cols, left, right,
      tileSpacingM: sizeKm*1000/(right-left) };
  }
  throw new RangeError("AOI too large");
}

export function decodeTerrainTile(rgba) {
  if (rgba.length !== 256*256*4) throw new Error("Invalid terrain tile dimensions");
  const out = new Float32Array(256*256);
  for (let i=0; i<out.length; i++) {
    const k = i*4;
    if (rgba[k+3] !== 255) throw new Error("Incomplete terrain tile");
    out[i] = rgba[k]*256 + rgba[k+1] + rgba[k+2]/256 - 32768;
  }
  return out;
}

async function fetchTile(url, signal) {
  const response = await fetch(url, {signal, credentials:"omit", referrerPolicy:"no-referrer"});
  if (!response.ok) throw new Error("Terrain tile HTTP " + response.status);
  const bitmap = await createImageBitmap(await response.blob(), {colorSpaceConversion:"none"});
  try {
    if (bitmap.width !== 256 || bitmap.height !== 256) throw new Error("Invalid terrain tile");
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(bitmap,0,0);
    return decodeTerrainTile(ctx.getImageData(0,0,256,256).data);
  } finally { bitmap.close(); }
}

export async function captureTerrain(plan, signal, load = fetchTile) {
  const {n, rows, cols, z, x0, y0, left, right, bounds, world} = plan;
  const tiles = [], urls = [];
  for (let j=0; j<rows; j++) for (let i=0; i<cols; i++) {
    urls.push([tileRoot,z,x0+i,y0+j].join("/")+".png");
  }
  let next = 0;
  async function worker() {
    while (next < urls.length) {
      signal.throwIfAborted();
      const i = next++;
      tiles[i] = await load(urls[i],signal);
    }
  }
  await Promise.all(Array.from({length: Math.min(4,urls.length)}, worker));
  signal.throwIfAborted();
  const read = (x,y) => tiles[(y>>8)*cols+(x>>8)][(y&255)*256+(x&255)];
  const dem = new Float32Array(n*n);
  for (let j=0; j<n; j++) {
    const sy = mercatorY(bounds[3]-(bounds[3]-bounds[1])*j/(n-1))*world-.5-y0*256;
    const y = Math.floor(sy), v = sy-y;
    for (let i=0; i<n; i++) {
      const sx = left+(right-left)*i/(n-1)-x0*256;
      const x = Math.floor(sx), u = sx-x;
      const h = (1-v)*((1-u)*read(x,y)+u*read(x+1,y))+v*((1-u)*read(x,y+1)+u*read(x+1,y+1));
      if (!Number.isFinite(h)) throw new Error("Missing terrain pixel");
      dem[j*n+i] = h;
    }
  }
  return {width:n,height:n,dem,crs:"EPSG:4326",bounds,nodeRegistered:true,verticalUnit:"m",
    sourceFormat:"Terrarium",nativeCellSizeM:plan.tileSpacingM,urls,credits,
    capture:{lat:plan.lat,lon:plan.lon,sizeKm:plan.sizeKm}};
}

function reliefImage(ctx, grid) {
  const {width:n,dem} = grid;
  const pixels = ctx.createImageData(n,n), step = grid.capture.sizeKm*1000/(n-1);
  let min = Infinity, max = -Infinity;
  for (const h of dem) { min = Math.min(min,h); max = Math.max(max,h); }
  for (let i=0; i<dem.length; i++) {
    const x = i%n;
    const east = (dem[x===n-1?i:i+1]-dem[x?i-1:i])/(step*(x===0||x===n-1?1:2));
    const south = (dem[i+n>=dem.length?i:i+n]-dem[i<n?i:i-n])/(step*(i<n||i+n>=dem.length?1:2));
    const light = .44 + .79 * Math.max(0,(1.35*east+1.35*south+.72)/Math.hypot(2*east,2*south,1));
    const t = (dem[i]-min)/Math.max(1,max-min);
    const rgb = dem[i] < 0 ? [46,114,151] : [68+169*t,119+107*t,92+111*t*t];
    pixels.data.set([...rgb.map(c=>c*light),255],i*4);
  }
  return {pixels,min,max};
}

export function bindTerrainCapture(apply, save) {
  const byId = id => document.getElementById(id);
  const canvas = byId("terrainPreview"), ctx = canvas.getContext("2d");
  const status = byId("captureStatus"), fetchBtn = byId("capturePreview");
  const use = byId("applyCapture"), offline = byId("saveCapture");
  const controls = ["aoiLat","aoiLon","aoiSizeKm"].map(byId);
  const local = (zh,en) => globalThis.__geoLabLocale?.locale === "zh-CN" ? zh : en;
  let grid, image, request, anchor;
  const reset = () => {
    request?.abort();
    grid = image = anchor = null;
    canvas.hidden = use.disabled = offline.disabled = true;
    status.textContent = "";
  };
  controls.forEach(input=>input.addEventListener("input",reset));
  byId("mapSizeKm").addEventListener("change",reset);
  byId("resolution").addEventListener("change",reset);
  fetchBtn.onclick = async () => {
    if (request) { request.abort(); return; }
    reset();
    const controller = request = new AbortController();
    const timeout = setTimeout(()=>controller.abort(new Error("Tile request timeout")),45000);
    try {
      const [lat,lon,sizeKm] = controls.map(input=>input.valueAsNumber);
      const plan = capturePlan({lat,lon,sizeKm},Number(byId("resolution").value));
      fetchBtn.textContent = local("取消取图","Cancel");
      status.textContent = "Mapzen · z"+plan.z+" · "+plan.cols*plan.rows+local(" 张瓦片"," tiles");
      grid = await captureTerrain(plan,controller.signal);
      canvas.width = canvas.height = plan.n;
      image = reliefImage(ctx,grid);
      ctx.putImageData(image.pixels,0,0);
      canvas.hidden = use.disabled = offline.disabled = false;
      status.textContent = plan.n+"² · "+Math.round(image.min)+" … "+Math.round(image.max)+" m · "+
        local("瓦片间距 ","Tile spacing ")+plan.tileSpacingM.toFixed(1)+" m";
    } catch(error) {
      status.textContent = error.name === "AbortError" ? "" : local("取图失败：","Capture failed: ")+error.message;
      controller.abort();
    } finally {
      clearTimeout(timeout);
      request = null;
      fetchBtn.textContent = local("地图取图","Fetch relief");
    }
  };
  const xy = e => {
    const r = canvas.getBoundingClientRect();
    return [clip((e.clientX-r.left)/r.width,0,1),clip((e.clientY-r.top)/r.height,0,1)];
  };
  canvas.onpointerdown = e => {
    if (grid && e.isPrimary) { anchor = xy(e); canvas.setPointerCapture(e.pointerId); }
  };
  const box = e => {
    const [x,y] = xy(e), [a,b] = anchor;
    const side = Math.min(Math.abs(x-a),Math.abs(y-b));
    return [x<a?a-side:a,y<b?b-side:b,side];
  };
  canvas.onpointermove = e => {
    if (!anchor) return;
    ctx.putImageData(image.pixels,0,0);
    ctx.strokeStyle = "white";
    ctx.lineWidth = canvas.width/150;
    const [x,y,w] = box(e);
    ctx.strokeRect(x*canvas.width,y*canvas.width,w*canvas.width,w*canvas.width);
  };
  canvas.onpointercancel = () => { anchor = null; if(image) ctx.putImageData(image.pixels,0,0); };
  canvas.onpointerup = e => {
    if (!anchor) return;
    const [x,y,w] = box(e);
    canvas.onpointercancel();
    if (w*grid.capture.sizeKm < 4 || w < .04) return;
    const [west,south,east,north] = grid.bounds;
    controls[0].value = (north-(y+w/2)*(north-south)).toFixed(6);
    controls[1].value = (west+(x+w/2)*(east-west)).toFixed(6);
    controls[2].value = (w*grid.capture.sizeKm).toFixed(3);
    fetchBtn.click();
  };
  offline.onclick = () => { if(grid) save("geolab-dem.json","application/json",JSON.stringify({...grid,dem:Array.from(grid.dem)})); };
  use.onclick = async () => {
    if (!grid) return;
    use.disabled = true;
    try { await apply(grid); }
    catch(error) { status.textContent = error.message; }
    finally { use.disabled = !grid; }
  };
}
