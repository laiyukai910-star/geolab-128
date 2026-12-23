import * as THREE from "three";
import { GLTFLoader } from "../vendor/three/addons/loaders/GLTFLoader.js";

const root = new URL("../assets/life/",import.meta.url);
const names = {
  "underwater-reef-worlds":"珊瑚礁与海藻",
  "city-kit-commercial":"商业建筑","city-kit-suburban":"住宅",
  "airport-terminal-and-ground-operations":"机场","cozy-farm-and-homestead":"农场",
  "ferry-terminal-and-harbour-crossing":"港口","hydroelectric-dam-infiltration":"水坝",
  "modern-rail-and-metro-network":"轨道交通","nuclear-power-station-and-control-room":"电力设施",
  "ore-processing-and-haulage-plant":"工业设施","wind-and-solar-energy-farm":"风电与光伏",
  "birds-and-flying-creatures":"鸟类与飞行动物", "dense-temperate-forest-flora":"温带密林",
  "farm-livestock-and-barnyard":"家畜与家禽", "ocean-giants-kit":"海洋巨兽",
  "open-ocean-and-deep-sea-life":"远洋与深海", "outback-and-australian-wildlife":"澳洲内陆",
  "quiet-lake-fishing":"淡水湖泊", "rainforest-and-jungle-fauna":"热带雨林",
  "reptiles-amphibians-and-minibeasts":"爬行、两栖与无脊椎动物", "savanna-wildlife":"热带稀树草原",
  "stylized-trees-and-rocks-kit":"林木形态", "temperate-forest-ecology":"温带森林生态",
  animals_pack:"哺乳动物", fish_pack:"海洋动物", cute_fish_pack:"观赏鱼",
  simple_nature_pack:"低面数植被", nature_pack:"自然植被", "nature-kit":"植被扩展"
};

let manifest;
export async function lifeEntries() {
  manifest ??= fetch(new URL("catalog.json",root)).then(r => {
    if (!r.ok) throw Error("Life catalogue: "+r.status);
    return r.json();
  }).catch(e=>{manifest=null;throw e;});
  return (await manifest).map(([id,pack,zh,en,source]) => {
    const group=pack.replace(/[-_]/g," ");
    const facility = /^(city-|airport-|cozy-|ferry-|hydroelectric-|modern-|nuclear-|ore-|wind-)/.test(pack);
    return {id, family:facility?"facilities":"life", pack, labelZh:zh, labelEn:en, groupZh:names[pack], groupEn:group,
      descriptionZh:names[pack]+" · "+zh, descriptionEn:group+" · "+en,
      source, licence:"CC0-1.0", tiered:false, materialClass:facility?"mineral":"organic"};
  });
}

// Only change the representation. Habitat, agent size and travel still come from the simulation.
export const wildlifeModels = Object.freeze({
  red_deer:"q-Stag", gray_wolf:"q-Wolf", red_fox:"q-Fox", golden_eagle:"20587",
  great_hornbill:"20624", capybara:"21668", jaguar:"21667", african_lion:"6531",
  african_elephant:"6528", zebra:"6547", giraffe:"6535", red_kangaroo:"5903",
  cassowary:"5919", emperor_penguin:"39348", albatross:"20603",
  river_trout:"22414", river_perch:"22416", reef_fish:"q-ButterflyFish",
  coastal_ray:"5877", reef_octopus:"5884", moon_jelly:"5889",
  "pavo-cristatus":"20648","tapirus-indicus":"21664","dicerorhinus-sumatrensis":"21663",
  "haliaeetus-leucocephalus":"20643","leopardus-pardalis":"21670","ara-macao":"21687",
  "ceratotherium-simum":"6537","syncerus-caffer":"6539","aepyceros-melampus":"6549",
  "acinonyx-jubatus":"6543","crocuta-crocuta":"6544","amphiprion-percula":"q-Clownfish",
  "pygoscelis-adeliae":"39350"
});
const forms = {
  oak:["3776","3777","q-CommonTree_3"], maple:["3780","3775"], birch:["3790","3791","q-BirchTree_2"],
  willow:["3792","28336"], pine:["3805","3806","q-PineTree_4"], cedar:["3801","3804","3802"],
  umbrella:["6559"], palm:["q-PalmTree_1","q-PalmTree_2","q-PalmTree_3"], "fan-palm":["q-PalmTree_4"],
  heath:["3842","28383"], reed:["22417","3848"], grass:["3847","28386","28385","q-Grass_2"],
  flower:["3853","3854","28379","28381"], rosette:["q-Plant_2","q-Plant_4"]
};
export function standModel(kind,profile,variant) {
  const form = profile?.form ?? kind.slice(6).replace("bunchgrass","grass").replace("cattail","reed");
  const choices=forms[form] ?? forms[kind.slice(6)];
  if (!choices) return null;
  let seed=variant || 0;
  for (const c of profile?.id ?? "") seed=(seed*31+c.charCodeAt(0))>>>0;
  return choices[seed%choices.length];
}

// Bake node transforms before joining. Quantized positions cannot be transformed in place:
// a normalized 16-bit attribute would clamp the transformed coordinates to [-1,1].
export async function loadLifeGeometry(id, legacy=false, bytes=null) {
  if (!/^[a-z0-9_-]+$/i.test(id)) throw Error("Invalid model ID");
  const base=legacy?new URL("../vendor/cc0/nature-kit/models/",import.meta.url):root;
  const loader=new GLTFLoader();
  const url=new URL(id+".glb",base).href;
  const {scene}=await (bytes ? loader.parseAsync(bytes,base.href) : loader.loadAsync(url).catch(async error=>{
    // A burst of local GLBs can exhaust the browser's network buffers.
    // Retry transport errors once; never retry a bad mesh or an HTTP error.
    if(!(error instanceof TypeError) || !/fetch|network/i.test(error.message))throw error;
    await new Promise(resolve=>setTimeout(resolve,300));
    return loader.loadAsync(url);
  }));
  scene.updateMatrixWorld(true);
  const parts=[], textures=new Set(), materials=new Set();
  let count=0, indexCount=0;
  scene.traverse(node=>{
    if(!node.isMesh) return;
    parts.push(node);
    const geometry=node.geometry;
    count+=geometry.attributes.position.count;
    indexCount+=geometry.index?.count ?? geometry.attributes.position.count;
    materials.add(node.material);
    for(const v of Object.values(node.material)) if(v?.isTexture) textures.add(v);
  });
  const xyz=new Float32Array(count*3), colors=new Float32Array(count*3);
  const indices=count>65535?new Uint32Array(indexCount):new Uint16Array(indexCount);
  const point=new THREE.Vector3(), rgb=new THREE.Color();
  const palettes=new Map(), texel=new THREE.Color(), uv=new THREE.Vector2();
  let start=0, offset=0;
  for (const node of parts) {
    const {attributes:a,index}=node.geometry;
    const map=node.material.map;
    if(map && a.uv && !palettes.has(map)){
      const canvas=document.createElement("canvas");
      canvas.width=map.image.width;canvas.height=map.image.height;
      const ctx=canvas.getContext("2d");
      ctx.drawImage(map.image,0,0);
      palettes.set(map,ctx.getImageData(0,0,canvas.width,canvas.height));
    }
    const pixels=palettes.get(map);
    for(let i=0;i<a.position.count;i++){
      point.fromBufferAttribute(a.position,i).applyMatrix4(node.matrixWorld).toArray(xyz,(start+i)*3);
      rgb.copy(node.material.color);
      if(pixels && a.uv){
        map.transformUv(uv.fromBufferAttribute(a.uv,i));
        const x=THREE.MathUtils.clamp(Math.floor(uv.x*pixels.width),0,pixels.width-1);
        const y=THREE.MathUtils.clamp(Math.floor(uv.y*pixels.height),0,pixels.height-1);
        const j=4*(y*pixels.width+x), p=pixels.data;
        rgb.multiply(texel.setRGB(p[j]/255,p[j+1]/255,p[j+2]/255,THREE.SRGBColorSpace));
      }
      if(a.color){rgb.r*=a.color.getX(i);rgb.g*=a.color.getY(i);rgb.b*=a.color.getZ(i);}
      rgb.toArray(colors,(start+i)*3);
    }
    const n=index?.count ?? a.position.count;
    for(let i=0;i<n;i++) indices[offset++]=start+(index?index.getX(i):i);
    start+=a.position.count;
    node.geometry.dispose();
    node.skeleton?.dispose();
  }
  for(const m of materials) m.dispose();
  for(const t of textures){t.dispose();t.image?.close?.();}
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.BufferAttribute(xyz,3));
  geometry.setAttribute("color",new THREE.BufferAttribute(colors,3));
  geometry.setIndex(new THREE.BufferAttribute(indices,1));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  if(!count || !(geometry.boundingSphere.radius>0) || !Number.isFinite(geometry.boundingSphere.radius)) throw Error("Invalid geometry: "+id);
  geometry.userData.lifeId=id;
  geometry.userData.license="CC0-1.0";
  return geometry;
}

const pending = new WeakMap();

// Start loading on attachment, never from onBeforeRender: an empty or occluded
// placeholder cannot trigger a draw and used to leave entire stands invisible.
export function addCc0Batch(renderer,group,id,count,kind,write) {
  if(!id || !count) return;
  const cache=renderer.sharedGeometryCache;
  const key="cc0:"+kind+":"+id;
  const holder=new THREE.Group();
  holder.name=key;
  group.add(holder);
  function attach(geometry) {
    if(renderer.disposed || !holder.parent || !group.parent) return;
    cache.set(key,geometry);
    const material=new THREE.MeshPhysicalMaterial({color:0xffffff,vertexColors:true,
      roughness:kind==="building"?.75:.88,side:THREE.DoubleSide});
    const mesh=new THREE.InstancedMesh(geometry,material,count);
    mesh.name=key;
    mesh.userData.lifeId=id;
    write(mesh);
    holder.add(mesh);
    renderer.sceneVolume?.applyClipping([holder]);
    renderer.sceneDiagnosticsDirty=true;
  }
  if(cache.has(key)){queueMicrotask(()=>attach(cache.get(key)));return;}
  if(!pending.has(cache)) pending.set(cache,new Map());
  const tasks=pending.get(cache);
  if(!tasks.has(key))tasks.set(key,loadLifeGeometry(id).then(g=>{
    const size=g.boundingBox.getSize(new THREE.Vector3());
    g.center();
    if(kind==="animal"){
      if(size.z>size.x) g.rotateY(Math.PI/2);
      const unit=1.55/Math.max(size.x,size.y,size.z);
      g.scale(unit,unit,unit);
    }else{
      const span=Math.max(size.x,size.z,1e-6);
      g.scale(1/span,1/Math.max(size.y,1e-6),1/span);
    }
    g.userData.sharedGeometryCacheOwned=true;
    return g;
  }).finally(()=>tasks.delete(key)));
  tasks.get(key).then(attach).catch(error=>{
    holder.removeFromParent();
    console.warn("CC0 load failed",id,error.message);
  });
}

export const facilityModels={
  highrise:"building-skyscraper-a",office_tower:"building-skyscraper-b",hotel:"building-skyscraper-c",
  apartment:"building-f",commercial:"building-a",residential:"building-type-a",village:"building-type-b",
  villa:"building-type-c",urban:"building-b",civic:"building-c",hospital:"building-d",school:"building-e",
  industrial:"13452",logistics:"13456",airport:"26087",port:"35643",powerplant:"36935",
  wastewater:"13402",greenhouse:"19369",quarry:"13418",market:"19367",fire_station:"36944",
  police_station:"13462",data_center:"13452",substation:"36935",metro_station:"13725",
  windfarm:"34048",solar:"34058",solar_farm:"34058",wind_farm:"34048",dam:"29327",
  flood_pump_station:"13438",desalination_plant:"13402",hydropower_plant:"29336",
  geothermal_plant:"13438",water_treatment_plant:"13402",mountain_refuge:"building-type-e",
  visitor_center:"26090",fire_watch_tower:"34054",ferry_terminal:"35643",
  ranger_station:"building-type-d",gauging_station:"34054",evacuation_shelter:"13462",
  river_hatchery:"13456",farm:"19367",weather_station:"34054"
};
