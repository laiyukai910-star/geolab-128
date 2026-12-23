import * as THREE from "three";
import { loadLifeGeometry } from "./lifeAssets.js";
import { sampleTerrainHeight } from "./continuousGrid.js";
import { benthicCommunity } from "./waterColumn.js";

export function sessileHabitatSites(model) {
  const candidates=[];
  for(const block of model.landscapeNetwork?.blocks||[])for(const site of block.aquaticSites?.marine||[]){
    if(site.depthM<1||site.depthM>30||site.salinityPSU<28||block.meanImpervious>0.08)continue;
    // Older snapshots contain marine locations but no substrate or optical fields.
    const kind="community" in site ? site.community : benthicCommunity({
      environment:"marine",hardBed:true,bottomLight:Math.exp(-.1*site.depthM),...site
    });
    if(kind)candidates.push({kind,site});
  }
  return candidates;
}

export function createHabitatAssemblies(model,params,clippingPlanes,focus,load=loadLifeGeometry) {
  const group=new THREE.Group();group.name="Habitat-constrained sessile life";
  const vertical=Number(params.verticalScale)||1,half=model.sizeKm/2;
  const radiusKm=Math.max(0.25,model.sizeKm/(model.n-1));
  const candidates={coral:[],kelp:[],seagrass:[]};
  for(const candidate of sessileHabitatSites(model)){
    const x=(candidate.site.index%model.n)/(model.n-1)*model.sizeKm-half;
    const z=Math.floor(candidate.site.index/model.n)/(model.n-1)*model.sizeKm-half;
    const distance=Math.hypot(x-focus.x,z-focus.z);
    if(distance<=radiusKm)candidates[candidate.kind].push({...candidate,distance});
  }
  const dummy=new THREE.Object3D();let count=0;
  for(const [kind,sites] of Object.entries(candidates)){
    const selected=sites.sort((a,b)=>a.distance-b.distance).slice(0,48);
    if(!selected.length)continue;
    const id={coral:"6994",kelp:"7036",seagrass:"7041"}[kind];
    const material=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,clippingPlanes});
    const geometry=new THREE.BufferGeometry();
    const copies=kind==="seagrass"?64:7;
    const mesh=new THREE.InstancedMesh(geometry,material,selected.length*copies);
    let instance=0;
    selected.forEach(({site})=>{
      const x=(site.index%model.n)/(model.n-1)*model.sizeKm-half,z=Math.floor(site.index/model.n)/(model.n-1)*model.sizeKm-half;
      const size=kind==="coral" ? .0012 : kind==="kelp" ? .003 : .00086;
      for(let k=0;k<(model.height?copies:1);k++){
        const patch=kind==="seagrass"?Math.floor(k/8):k;
        const angle=patch*2.39996+site.index, phase=k*3.72+site.index;
        const spacing=Math.min(size,model.sizeKm/(model.n-1)*.07);
        const radius=Math.sqrt(patch)*spacing*(1.14+.35*Math.sin(angle*5));
        const scatter=kind==="seagrass"?Math.sqrt(k%8)*spacing*.39:0;
        const px=x+radius*Math.cos(angle)+scatter*Math.cos(phase);
        const pz=z+radius*Math.sin(angle)+scatter*Math.sin(phase);
        const bed=k===0?site.bedM:sampleTerrainHeight(model,px,pz);
        const depth=site.depthM+site.bedM-bed;
        if(k && (bed===null || benthicCommunity({...site,depthM:depth,bottomLight:Math.exp(-(site.kd??.1)*depth)})!==kind))continue;
        const scale=Math.min(size*(.79+.34*Math.sin(phase)),depth*vertical*.00065);
        dummy.position.set(px,bed*vertical/1000,pz);
        dummy.scale.setScalar(scale);dummy.rotation.y=phase;dummy.updateMatrix();mesh.setMatrixAt(instance++,dummy.matrix);
      }
    });
    mesh.count=instance;
    if(kind==="seagrass")for(let i=0;i<instance;i++){
      mesh.setColorAt(i,new THREE.Color().setRGB(.88+.37*Math.cos(i*3),.88+.14*Math.sin(i*4),.85+.25*Math.cos(i)));
    }
    mesh.name=kind;mesh.visible=false;group.add(mesh);count+=selected.length;
    mesh.userData.lifeId=id;
    mesh.userData.ready=load(id).then(asset=>{
      if(group.userData.disposed){asset.dispose();return;}
      const box=asset.boundingBox,center=box.getCenter(new THREE.Vector3());
      const unit=1/Math.max(box.max.y-box.min.y,1e-6);
      asset.translate(-center.x,-box.min.y,-center.z);
      asset.scale(unit,unit,unit);
      geometry.dispose();mesh.geometry=asset;
      mesh.computeBoundingBox();mesh.computeBoundingSphere();mesh.visible=true;
    }).catch(error=>{
      if(!group.userData.disposed)console.warn("CC0 load failed",id,error.message);
    });
  }
  group.userData.habitat={count,instances:group.children.reduce((n,m)=>n+m.count,0),radiusKm,deferred:false,method:"light, substrate, depth, marine connectivity, salinity and air-temperature proxy; not a calibrated benthic habitat model"};
  return group;
}
