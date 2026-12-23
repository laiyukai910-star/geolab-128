import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { FloodFrontier, drainageOrder } from "../src/flowGrid.js";
import { cutColumns, sectionCsv } from "../src/cutProfile.js";
import { surfaceFacies } from "../src/terrainAppearance.js";
import { LAYER_LEGENDS } from "../src/geoEngine.js";
import { parameterLayersByGroup } from "../src/parameterLayers.js";
import { localize } from "../src/localization.js";

test("radix ordering preserves ties and zero signs in an offset view",()=>{
  const grid=new Float32Array(8200).subarray(4,8199);
  for(let i=0;i<grid.length;i++) grid[i]=i%6===1?-0:i%43-21;
  const expected=Array.from(grid.keys()).sort((a,b)=>grid[b]-grid[a]);
  assert.deepEqual(Array.from(drainageOrder(grid)),expected);
  const queue=new FloodFrontier(1);
  for(let i=150;i>=0;i--)queue.push(i,4+i*1e-11);
  for(let i=0;i<=150;i++)assert.equal(queue.popIndex(),i);
});

test("dry, marsh, gravel, frost and sealed surfaces",()=>{
  const sample=(temp,rain,wet=0,sealed=0,seeded=false)=>surfaceFacies(
    {temperature:[temp],precipitation:[rain]},0,{seeded},[0,0,wet,sealed]);
  assert.ok(sample(30,90)[1]>.9);
  assert.ok(sample(15,1500,1)[2]>.9);
  assert.ok(sample(-10,700)[3]>.9);
  assert.ok(sample(15,900,0,0,true)[0]>.9);
  assert.deepEqual(sample(-10,700,1,1),[0,0,0,0]);
});

test("section samples north to south; CSV and cursor use the same layer boundaries",()=>{
  const model={n:3,sizeKm:2,height:[0,1,2,3,4,5,6,7,8],subsurface:{
    gridN:2,columnCellCount:4,layerCount:2,depthEdgesM:[0,3,6],
    columnWaterTableDepthM:[1,3,3,5],lithologyCode:[1,1,2,2,4,4,5,5]}};
  const config={sizeKm:2,cutIndex:1,cutX:0,seaLevel:-1};
  const section=cutColumns(model,config);
  assert.deepEqual(section.map(c=>[c.km,c.water,c.elevation]),[[0,2,1],[2,4,7]]);
  const rows=sectionCsv(section,config).split("\r\n");
  assert.equal(rows.length,5);
  assert.match(rows[4],/^1,1,2,7,4,2,3,6,BEDROCK,/);
});

test("all layer, parameter and group titles resolve in Japanese and Russian",()=>{
  const titles=Object.values(LAYER_LEGENDS).map(l=>l.titleZh)
    .concat(parameterLayersByGroup().flatMap(g=>[g.labelZh,...g.layers.map(l=>l.labelZh)]));
  for(const title of titles){
    assert.match(localize(title,"ru"),/[а-яё]/i,title);
    assert.match(localize(title,"ja"),/[ぁ-んァ-ヿ一-龯]/,title);
    assert.equal(localize(title,"zh-CN"),title);
  }
});

test("the ecology catalogue only points at local, standalone GLBs",async()=>{
  registerHooks({resolve(s,c,next){return next(s==="three"?new URL("../vendor/three/three.module.js",import.meta.url).href:s,c);}});
  const {wildlifeModels,standModel,facilityModels}=await import("../src/lifeAssets.js");
  const root=new URL("../assets/life/",import.meta.url);
  const rows=JSON.parse(readFileSync(new URL("catalog.json",root)));
  const ids=new Set(rows.map(r=>r[0]));
  assert.equal(ids.size,rows.length);
  assert.ok(ids.size>=614);
  for(const id of Object.values(facilityModels))assert.ok(ids.has(id),id);
  for(const id of Object.values(wildlifeModels))assert.ok(ids.has(id),id);
  for(const form of ["oak","maple","birch","willow","pine","cedar","umbrella","palm","fan-palm","heath","reed","grass","flower","rosette"]){
    for(let v=0;v<5;v++)assert.ok(ids.has(standModel("",{form},v)),form);
  }
  for(const [id,pack,zh,en,source] of rows){
    assert.ok(pack && zh && en && source.startsWith("https://"),id);
    const b=readFileSync(new URL(id+".glb",root));
    assert.equal(b.readUInt32LE(8),b.length,id);
    assert.equal(b.toString("ascii",0,4),"glTF");
    const gltf=JSON.parse(b.toString("utf8",20,20+b.readUInt32LE(12)));
    assert.ok(gltf.meshes.length && ![...gltf.buffers,...(gltf.images??[])].some(x=>x.uri),id);
  }
});
