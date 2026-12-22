import * as THREE from "three";
import { GLTFLoader } from "../vendor/three/addons/loaders/GLTFLoader.js";

const root = new URL("../assets/life/",import.meta.url);
const names = {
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
    return {id, family:"life", pack, labelZh:zh, labelEn:en, groupZh:names[pack], groupEn:group,
      descriptionZh:names[pack]+" · "+zh, descriptionEn:group+" · "+en,
      source, licence:"CC0-1.0", tiered:false, materialClass:"organic"};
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
  const choices=forms[form];
  if (!choices) return null;
  let seed=variant || 0;
  for (const c of profile?.id ?? "") seed=(seed*31+c.charCodeAt(0))>>>0;
  return choices[seed%choices.length];
}

// Bake node transforms before joining. Quantized positions cannot be transformed in place:
// a normalized 16-bit attribute would clamp the transformed coordinates to [-1,1].
export async function loadLifeGeometry(id) {
  if (!/^[a-z0-9_-]+$/i.test(id)) throw Error("Invalid model ID");
  const {scene}=await new GLTFLoader().loadAsync(new URL(id+".glb",root).href);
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
  let start=0, offset=0;
  for (const node of parts) {
    const {attributes:a,index}=node.geometry;
    for(let i=0;i<a.position.count;i++){
      point.fromBufferAttribute(a.position,i).applyMatrix4(node.matrixWorld).toArray(xyz,(start+i)*3);
      rgb.copy(node.material.color);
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
  return geometry;
}

const pending = new WeakMap();
export function useLifeModel(mesh, id, cache, plant, ready) {
  if (!id || !cache) return;
  const key="life:"+id;
  const apply=geometry=>{
    if(!mesh.parent || (plant && !mesh.parent.parent)) return;
    mesh.geometry=geometry;
    mesh.userData.lifeId=id;
    mesh.boundingBox=null;
    // The foliage partition owns a sphere covering every possible selection of near instances.
    if(!plant) mesh.boundingSphere=null;
    ready?.();
  };
  // Fetch only once an instance is drawn. Detached batches must never repopulate a disposed cache.
  const before=mesh.onBeforeRender;
  mesh.onBeforeRender=function(...args){
    before.apply(this,args);
    if(!mesh.count) return;
    mesh.onBeforeRender=before;
    if(!pending.has(cache)) pending.set(cache,new Map());
    const tasks=pending.get(cache);
    if(cache.has(key)){queueMicrotask(()=>apply(cache.get(key)));return;}
    if(!tasks.has(key)) tasks.set(key,loadLifeGeometry(id).then(g=>{
      const center=g.boundingBox.getCenter(new THREE.Vector3());
      const size=g.boundingBox.getSize(new THREE.Vector3());
      g.translate(-center.x,-center.y,-center.z);
      if(plant){
        const span=Math.max(size.x,size.z,1e-6);
        g.scale(1/span,1/Math.max(size.y,1e-6),1/span);
        const {position,color}=g.attributes;
        const leaf=new Float32Array(position.count), uv=new Float32Array(position.count*2);
        for(let i=0;i<leaf.length;i++){
          leaf[i]=color.getY(i)>color.getX(i)?1:0;
          uv[2*i]=position.getX(i)+.5;uv[2*i+1]=position.getY(i)+.5;
        }
        g.setAttribute("botanicalLeaf",new THREE.BufferAttribute(leaf,1));
        g.setAttribute("uv",new THREE.BufferAttribute(uv,2));
      }else{
        if(size.z>size.x) g.rotateY(Math.PI/2);
        g.scale(...Array(3).fill(1.55/Math.max(size.x,size.y,size.z)));
      }
      g.userData.sharedGeometryCacheOwned=true;
      return g;
    }).finally(()=>tasks.delete(key)));
    tasks.get(key).then(g=>{
      if(!mesh.parent || (plant && !mesh.parent.parent)) return;
      cache.set(key,g);apply(g);
    }).catch(e=>console.warn("Keeping procedural model",id,e.message));
  };
}
