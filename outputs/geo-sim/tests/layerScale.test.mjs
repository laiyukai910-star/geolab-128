import test from "node:test";
import assert from "node:assert/strict";
import { buildModel, createDefaultParams, createLayerDisplay, LAYER_LEGENDS } from "../src/geoEngine.js";
import { layerAsciiGrid } from "../src/layerScale.js";

const land={seaLevel:0};
const grid=(n=3)=>({n,cellSizeKm:1,height:new Float64Array(n*n).fill(1)});

test("relief uses real metres for contours and exported values",()=>{
  const m=grid();
  m.height=Float32Array.from({length:9},(_,i)=>100+125*i);
  m.hillshade=new Float32Array(9).fill(.7);
  const display=createLayerDisplay(m,land,"shadedRelief",{shadedRelief:"full"});
  assert.equal(display.legend.contourM,50);
  const before=display.color(4);
  m.hillshade[4]=.4;
  assert.notDeepEqual(display.color(4),before);
  assert.equal(display.value(4),600);
});

test("all continuous catalogue fields supply a scale; category and compass keys stay discrete",()=>{
  const p={...createDefaultParams(),resolution:96,mapSizeKm:32};
  const m=buildModel(p);
  let count=0;
  for(const [mode,key] of Object.entries({...LAYER_LEGENDS,elevation:{}})) {
    const d=createLayerDisplay(m,p,mode);
    if(["classes","wheel"].includes(key.kind)) { assert.equal(d,null); continue; }
    assert.ok(d?.legend.stats.count>0,mode);
    const s=d.legend.stats;
    assert.equal(s.nodata+s.water+s.count,m.n*m.n,mode);
    assert.ok(d.legend.colors.every(rgb=>Math.min(...rgb)<170),mode);
    for(let i=0;i<m.n*m.n;i+=31) assert.ok(d.color(i).every(Number.isFinite),mode);
    count++;
  }
  assert.ok(count>=82);
  assert.equal(createLayerDisplay(m,p,"landscape"),null);
});

test("robust range resists an outlier; locked scales retain colour between maps",()=>{
  const m=grid(20);
  m.temperature=Float64Array.from(m.height,(_,i)=>i===399?500:12+i/10000);
  const a=createLayerDisplay(m,land,"temperature");
  assert.ok(a.legend.max<12.04);
  assert.equal(a.legend.stats.max,500);
  assert.ok(new Set(Array.from(m.height,(_,i)=>a.color(i).join())).size>300);
  const other=grid(20);
  other.temperature=new Float64Array(400).fill(2);
  other.temperature[10]=m.temperature[190];
  const locked=createLayerDisplay(other,land,"temperature",{temperature:a.legend});
  assert.deepEqual(locked.color(10),a.color(190));
  assert.equal(createLayerDisplay(m,land,"temperature",{temperature:"fixed"}).legend.min,-12);
  assert.equal(createLayerDisplay(m,land,"temperature",{temperature:"full"}).legend.max,500);
});

test("annual volumes become mean SI flow, integrated masks use quarter corners",async()=>{
  const m=grid();
  m.discharge=Float64Array.from([0,0,1,2,3,4,5,6,7],x=>31557600*x);
  m.height[0]=-1; m.discharge[3]=NaN;
  const d=createLayerDisplay(m,land,"discharge");
  assert.equal(d.value(2),1);
  assert.equal(d.legend.stats.km2,3.25);
  assert.equal(d.exceedance(6).km2,.75);
  assert.equal(d.exceedance(0).nodes,7);
  assert.equal(new Set([d.color(0),d.color(1),d.color(3)]).size,3);
  const lines=(await (await layerAsciiGrid(m,d)).text()).trim().split("\n");
  assert.deepEqual(lines.slice(0,5),["NCOLS 3","NROWS 3","XLLCORNER -500","YLLCORNER -500","CELLSIZE 1000"]);
  const missing=lines[5].split(" ")[1];
  assert.equal(lines[6],missing+" 0 1");
  assert.equal(lines[7],missing+" 3 4");
  assert.equal(lines[8],"5 6 7");
  assert.ok((await (await layerAsciiGrid(m,d,6)).text()).endsWith("0 1 1\n"));
});

test("uniform, empty, opposing signs and coarse underground grids have distinct semantics",()=>{
  const m=grid();
  m.slope=new Float32Array(9);
  const uniform=createLayerDisplay(m,land,"slope");
  assert.equal(uniform.legend.constant,true);
  assert.equal(uniform.exceedance(0).km2,4);
  assert.equal(createLayerDisplay(m,land,"temperature").legend.stats.count,0);
  m.terrainDiagnostics={tpi:[-8,-4,-1,0,1,2,3,4,5]};
  const d=createLayerDisplay(m,land,"tpi");
  assert.equal(d.legend.min,-d.legend.max);
  m.subsurface={gridN:2,columnCellCount:4,columnBedrockDepthM:[1,2,3,4]};
  const depth=createLayerDisplay(m,land,"bedrockDepth");
  assert.deepEqual([0,2,6,8].map(depth.value),[1,2,3,4]);
});
