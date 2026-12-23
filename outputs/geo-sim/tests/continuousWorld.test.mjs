import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {surfacePlane,probeColumn,nodeAreaFactor,measureTerrain} from "../src/continuousGrid.js";
import {capturePlan,decodeTerrainTile,captureTerrain} from "../src/terrainCapture.js";
import {waterColumn,benthicCommunity,resourceWeight} from "../src/waterColumn.js";
import {WATER_MARINE} from "../src/wasmAbi.js";

const close=(actual,expected,tolerance=1e-8)=>assert.ok(Math.abs(actual-expected)<=tolerance,
  actual+" differs from "+expected);
const slope={n:2,sizeKm:1,height:[-100,100,-100,100]};
assert.deepEqual(surfacePlane(slope,.25,.8),{elevationM:-50,dx:200,dy:0});
assert.equal(surfacePlane(slope,-.01,.2),null);
assert.equal(surfacePlane({...slope,height:[0,7,5,0]},.5,.5).elevationM,0);
assert.equal(surfacePlane({...slope,height:[8,1,1,4]},.5,.5).elevationM,1);
const area=measureTerrain(slope,0);
close(area.surfaceKm2,Math.sqrt(1.04));
close(area.marineKm2,.5);
close(area.seabedKm2,.5*Math.sqrt(1.04));
close(area.marineVolumeM3,25e6);
assert.equal(measureTerrain({...slope,landscapeNetwork:{waterFlags:new Uint8Array(4)}},0).marineKm2,0);
const saddle={...slope,height:[-1,1,1,-1],landscapeNetwork:{waterFlags:[WATER_MARINE,0,0,0]}};
close(measureTerrain(saddle,0).marineKm2,.375);
close(measureTerrain(saddle,0).marineVolumeM3,1e6*5/24);
assert.equal(probeColumn(slope,1,1,0).aspectDeg,270);
const underground={...slope,subsurface:{gridN:2,columnCellCount:4,layerCount:2,depthEdgesM:[0,5,10],
  lithologyCode:[1,2,3,4,5,6,7,8],temperatureC:[0,0,0,0,1,2,3,4]}};
assert.equal(probeColumn(underground,.25,.75,5).lithology,7);
assert.equal(probeColumn(underground,.25,.75,5).temperatureC,2.75);
assert.equal(probeColumn(underground,1,1,10).temperatureC,4);
assert.equal(probeColumn(underground,1,1,11).layer,undefined);
for(const n of [2,5,32])close(Array.from({length:n*n},(_,i)=>nodeAreaFactor(i,n)).reduce((a,b)=>a+b),(n-1)**2);

const rgba=new Uint8Array(256*256*4);
assert.throws(()=>decodeTerrainTile(rgba),/Incomplete/);
for(let i=3;i<rgba.length;i+=4)rgba[i]=255;
rgba.set([127,255,128,255,128,10,64,255]);
assert.deepEqual([...decodeTerrainTile(rgba).slice(0,2)],[-.5,10.25]);
assert.throws(()=>capturePlan({lat:0,lon:179.999,sizeKm:64},128),/date line/);
const plan=capturePlan({lat:0,lon:0,sizeKm:34.625},128);
assert.ok(plan.cols*plan.rows<=25&&plan.cols>=2&&plan.rows>=2);
const signal=new AbortController().signal;
const load=async url=>{
  const [,x,y]=url.match(/\/(\d+)\/(\d+)\.png$/);
  return Float32Array.from({length:65536},(_,i)=>100+(x-plan.x0)*256+i%256+2*((y-plan.y0)*256+(i>>8)));
};
await assert.rejects(captureTerrain(plan,AbortSignal.abort(),load),{name:"AbortError"});
await assert.rejects(captureTerrain(plan,signal,async()=>[]),/Missing/);
const raster=await captureTerrain(plan,signal,load);
const dem=raster.dem;
assert.ok(dem[0]<dem[127]&&dem[127]<dem.at(-1));
close(dem[127]-dem[0],plan.right-plan.left,.0002);
close(dem.at(-1)-dem[0],dem[127]-dem[0]+dem.at(-128)-dem[0],.0002);

registerHooks({resolve(s,c,next){
  if(s==="three")return next(new URL("../vendor/three/three.module.js",import.meta.url).href,c);
  if(s.startsWith("three/addons/"))return next(new URL("../vendor/three/addons/"+s.slice(13),import.meta.url).href,c);
  return next(s,c);
}});
const {readLayerObject}=await import("../src/dataAdapters.js");
const {buildModel,createDefaultParams}=await import("../src/geoEngine.js");
const offline=JSON.parse(JSON.stringify({...raster,dem:[...dem]}));
const layers=readLayerObject(offline,"dem","geolab-dem.json");
assert.deepEqual(layers.dem.capture,raster.capture);
assert.deepEqual(layers.dem.data,readLayerObject(raster,"dem","live.json").dem.data);
const model=buildModel({...createDefaultParams(),resolution:32,mapSizeKm:plan.sizeKm,aoi:raster.capture,
  externalDataWeight:1,externalLayers:layers,wildlifeEnabled:false});
for(const i of [0,31,992,1023]){
  const j=(i%32?127:0)+(i>=992?127*128:0);
  close(model.height[i],dem[j],.0001);
}
const vol=model.subsurface;
close(vol.stats.totalGrossVolumeM3/(plan.sizeKm**2*1e6),vol.depthEdgesM[vol.layerCount],.0001);

const ocean={index:0,environment:"marine",temperatureC:24,salinityPSU:35,bedM:-8,depthM:8};
const bed={n:2,slope:[5],subsurface:{gridN:2,columnBedrockDepthM:[.5]}};
const clear={...ocean,...waterColumn(bed,ocean,{lightAttenuation:.08})};
assert.equal(benthicCommunity(clear),"coral");
assert.equal(benthicCommunity({...clear,hardBed:null}),null);
assert.equal(benthicCommunity({...clear,temperatureC:14}),"kelp");
assert.equal(benthicCommunity({...clear,hardBed:false}),"seagrass");
assert.equal(benthicCommunity({...clear,salinityPSU:2}),null);
assert.equal(benthicCommunity({...ocean,...waterColumn(bed,ocean,{lightAttenuation:.5})}),null);
assert.equal(resourceWeight({id:"reef_fish"},{...clear,community:"coral"}),1);
const river={...ocean,environment:"freshwater",depthM:1,salinityPSU:.3};
const marsh={...river,...waterColumn({...bed,subsurface:{gridN:2,columnBedrockDepthM:[6]},
  hydraulics:{flowVelocity:[.24],sedimentTransportIndex:[1]}},river,{lightAttenuation:.08})};
assert.equal(benthicCommunity(marsh),"pondweed");
assert.equal(benthicCommunity({...marsh,velocity:2}),null);
assert.ok(marsh.kd>clear.kd);
const {createHabitatAssemblies}=await import("../src/habitatAssemblies.js");
const {terrainSurfaceWeights}=await import("../src/terrainAppearance.js");
const land={n:2,height:[12],subsurface:{gridN:2,columnCellCount:4,columnWaterTableDepthM:[.1]}};
const skin={rock:.3,vegetation:.5,wet:.2,sealed:0};
assert.ok(terrainSurfaceWeights(land,{},0,undefined,skin)[2]>.2);
assert.equal(terrainSurfaceWeights(land,{},0,undefined,{...skin,sealed:1})[2],.2);
const {buildTerrainVolume,volumeDisplayConfig}=await import("../src/terrainVolume.js");
const section=buildTerrainVolume(model,volumeDisplayConfig(model,{worldView:"section"}));
const table=section.solid.attributes.tableDepth;
close(table.getX(0),vol.columnWaterTableDepthM[0]);
assert.equal(table.getX(4),-1,"unclassified closure has no water table");
section.solid.dispose();section.waterSides.dispose();section.profile.texture.dispose();
const sea={n:3,sizeKm:1,height:new Float32Array(9).fill(-8),landscapeNetwork:{blocks:[
  {aquaticSites:{marine:[{...clear,hardBed:false,index:4,community:"seagrass"}]}}]}};
const {loadLifeGeometry}=await import("../src/lifeAssets.js");
const group=createHabitatAssemblies(sea,{},null,{x:0,z:0},async id=>{
  const bytes=await (await import("node:fs/promises")).readFile(new URL("../assets/life/"+id+".glb",import.meta.url));
  return loadLifeGeometry(id,false,bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
});
assert.equal(group.userData.habitat.instances,64);
for(const mesh of group.children) {
  await mesh.userData.ready;
  assert.ok(mesh.visible && mesh.geometry.userData.license==="CC0-1.0");
  assert.ok(Math.abs(mesh.geometry.boundingBox.min.y)<1e-6);
  assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
  assert.ok(mesh.geometry.attributes.normal.array.every(Number.isFinite));
  mesh.geometry.dispose();mesh.material.dispose();
}
console.log("Continuous terrain, shoreline integrals, column volumes, offline DEM registration and benthic habitats passed");
