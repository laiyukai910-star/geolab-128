import * as THREE from "three";
import { createOrganismGeometry, createOrganismMaterial } from "./organismGeometry.js";
import { sampleTerrainHeight } from "./continuousGrid.js";
import { benthicCommunity } from "./waterColumn.js";

// Each blade has a raised midrib, a twisting blade plane and a swept, drooping tip.
export function createSeagrassGeometry() {
  const points=[], colors=[], triangles=[];
  for(let blade=0;blade<31;blade++){
    const phase=blade*2.399963, angle=Math.cos(phase), side=Math.sin(phase);
    const length=.65+.32*Math.sin(phase*3), spread=.25+.15*Math.cos(phase*4);
    for(let row=0;row<=12;row++){
      const t=row/12, twist=phase+1.2*t, width=.014*(1-.95*t**4);
      const radius=spread*(.22+t*t), x=angle*radius+.13*t*t, z=side*radius;
      for(let edge=-1;edge<=1;edge++){
        const j=points.length/3, ridge=edge===0?width*.28:0;
        points.push(x+edge*width*Math.sin(twist)+ridge*Math.cos(twist),
          length*t*(1-.23*t**4),z-edge*width*Math.cos(twist)+ridge*Math.sin(twist));
        const light=(.34+.66*t)*(.94+.16*angle)*(edge===0?1.22:1);
        colors.push((.07+.12*t)*light,.34*light,.052*light);
        if(row&&edge>-1)triangles.push(j-4,j-1,j,j-4,j,j-3);
      }
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(points,3));
  geometry.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  return geometry;
}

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

// A single instanced, partly buried gravel batch. Keep the decoration local
// even where a regional grid node represents hundreds of metres of seabed.
function addGravel(group,model,focus,vertical,planes,seaLevel) {
  const geometry=new THREE.IcosahedronGeometry(1,3);
  const p=geometry.attributes.position, rgb=[];
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const grain=Math.sin(7*x+5*z)*Math.cos(4*y-3*x);
    const radius=1+.12*grain+.09*Math.cos(5*z-2*y);
    p.setXYZ(i,x*radius,.56*y*radius+.12*z,.77*z*radius);
    const tone=.15+.07*y+.04*grain;
    rgb.push(tone,tone*.92,tone*.76);
  }
  geometry.computeVertexNormals();
  geometry.setAttribute("color",new THREE.Float32BufferAttribute(rgb,3));
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.64,clippingPlanes:planes});
  const mesh=new THREE.InstancedMesh(geometry,material,480);
  const pose=new THREE.Object3D();
  mesh.name="Seabed gravel";
  let count=0;
  for(let i=0;i<480;i++){
    const groupId=Math.floor(i/12), theta=groupId*2.39996, phase=i*4.179;
    const radius=.00096*Math.sqrt(groupId);
    const x=focus.x+radius*Math.cos(theta)+.00013*(i%12)*Math.sin(phase);
    const z=focus.z+radius*Math.sin(theta)+.00009*(i%12)*Math.cos(phase);
    const bed=sampleTerrainHeight(model,x,z);
    const scale=.000018+.000135*(.5+.5*Math.sin(i*7.13))**4;
    if(bed===null || (seaLevel-bed)*vertical/1000<scale)continue;
    pose.position.set(x,bed*vertical/1000,z);
    pose.rotation.set(.24*Math.cos(i),phase,.16*Math.sin(i));
    pose.scale.set(scale,scale*(.9+.3*Math.sin(i)),scale*(1+.32*Math.cos(i)));
    pose.updateMatrix();
    mesh.setMatrixAt(count++,pose.matrix);
  }
  mesh.count=count;
  group.add(mesh);
}

export function createHabitatAssemblies(model,params,clippingPlanes,focus) {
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
    const material=createOrganismMaterial(kind);material.clippingPlanes=clippingPlanes;
    const geometry=kind==="seagrass"?createSeagrassGeometry():createOrganismGeometry(kind,"high");
    geometry.computeBoundingBox();
    const copies=kind==="seagrass"?64:7;
    const height=geometry.boundingBox.max.y-geometry.boundingBox.min.y;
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
        const scale=Math.min(size*(.79+.34*Math.sin(phase)),depth*vertical*.00065/height);
        dummy.position.set(px,bed*vertical/1000-geometry.boundingBox.min.y*scale,pz);
        dummy.scale.setScalar(scale);dummy.rotation.y=phase;dummy.updateMatrix();mesh.setMatrixAt(instance++,dummy.matrix);
      }
    });
    mesh.count=instance;
    if(kind==="seagrass")for(let i=0;i<instance;i++){
      mesh.setColorAt(i,new THREE.Color().setRGB(.88+.37*Math.cos(i*3),.88+.14*Math.sin(i*4),.85+.25*Math.cos(i)));
    }
    mesh.name=kind;mesh.computeBoundingBox();mesh.computeBoundingSphere();group.add(mesh);count+=selected.length;
  }
  group.userData.habitat={count,instances:group.children.reduce((n,m)=>n+m.count,0),radiusKm,deferred:false,method:"light, substrate, depth, marine connectivity, salinity and air-temperature proxy; not a calibrated benthic habitat model"};
  if(model.height)addGravel(group,model,focus,vertical,clippingPlanes,Number(params.seaLevel)||0);
  return group;
}
