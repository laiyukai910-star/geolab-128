import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { createOrganismGeometry, createOrganismMaterial } from "./organismGeometry.js";
import { createBotanicalGeometry, createBotanicalMaterial, speciesBotanicalKind } from "./botanicalModels.js";
import { SPECIMEN_BY_ID } from "./speciesProfiles.js";
import { wildlifeMorphotypeIndex } from "./wildlifeMorphotypes.js";
import { applyAssetSurfaceFinish } from "./assetSurfaceFinish.js";

export class OrganismInspector {
  constructor(renderer) {
    this.renderer=renderer;
    this.scene=new THREE.Scene();this.scene.background=new THREE.Color(0xc7cfd0);
    this.scene.add(new THREE.HemisphereLight(0xf0f8ff,0x67615a,1.2));
    const key=new THREE.DirectionalLight(0xffebd0,2.4);key.position.set(3,4,5);key.castShadow=true;
    key.shadow.mapSize.set(2048,2048);key.shadow.camera.left=-2;key.shadow.camera.right=2;key.shadow.camera.top=2;key.shadow.camera.bottom=-2;key.shadow.bias=-0.0002;
    key.shadow.normalBias=0.008;
    this.scene.add(key);
    const rim=new THREE.DirectionalLight(0xc5e6f0,1.4);rim.position.set(-3,2,-2);this.scene.add(rim);
    this.camera=new THREE.PerspectiveCamera(40,1,0.01,50);
    this.controls=new OrbitControls(this.camera,renderer.domElement);
    this.controls.enableDamping=true;this.controls.minDistance=0.3;this.controls.maxDistance=12;
    this.controls.enabled=false;this.active=false;
  }
  show(kind) {
    const profile = SPECIMEN_BY_ID.get(kind);
    let geometry, material;
    if (profile?.form) {
      geometry = createBotanicalGeometry(speciesBotanicalKind(profile),"exhaustive",0,profile);
      geometry.scale(profile.crownRatio,1,profile.crownRatio);
      material = createBotanicalMaterial();
    } else {
      const anatomy = profile?.geometryClass ?? kind;
      geometry = createOrganismGeometry(anatomy,"exhaustive",wildlifeMorphotypeIndex(profile));
      material = createOrganismMaterial(anatomy);
      if (profile) {
        geometry.scale(...profile.shape);
        material.color.setHex(profile.colorHex);
      }
    }
    this.setMesh(new THREE.Mesh(geometry,material));
    globalThis.__geoLabSpecimenStats={...geometry.userData.anatomy,kind,triangles:geometry.index.count/3,
      scientificName:profile?.scientificName,habitat:profile?.habitat};
  }
  showReference(asset) {
    const material=asset.material.clone();material.clippingPlanes=null;
    // A plain clone does not carry onBeforeCompile, so the finish has to be reapplied or the reference
    // would be shown without the mineral surface the sandbox draws it with.
    applyAssetSurfaceFinish(material,"mineral",{kind:"fractured-rock",bounds:asset.geometry.boundingBox});
    this.setMesh(new THREE.Mesh(asset.geometry.clone(),material));
    globalThis.__geoLabSpecimenStats={kind:"rock-09-reference",triangles:this.mesh.geometry.index.count/3,source:asset.source,license:"CC0-1.0"};
  }
  /** Show an asset the model catalogue built, with the statistics that describe it. */
  showAsset(asset) {
    this.setMesh(new THREE.Mesh(asset.geometry, asset.material));
    globalThis.__geoLabSpecimenStats = asset.stats;
  }
  setMesh(mesh) {
    this.mesh?.geometry.dispose();this.mesh?.material.dispose();if(this.mesh)this.scene.remove(this.mesh);
    this.mesh=mesh;
    this.mesh.castShadow=true;this.mesh.receiveShadow=true;
    this.scene.add(this.mesh);this.active=true;this.controls.enabled=true;
    const box=this.mesh.geometry.boundingBox,center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3());
    // Fit the studio lighting and orbit limits without modifying the source geometry or measured extent.
    const fit=1.4/Math.max(size.x,size.y,size.z,1e-8);
    this.mesh.scale.setScalar(fit);
    size.multiplyScalar(fit);
    this.mesh.position.copy(center).multiplyScalar(-fit);
    center.set(0,0,0);
    this.controls.target.copy(center);
    const aspect=this.renderer.domElement.clientWidth/Math.max(1,this.renderer.domElement.clientHeight);
    const distance=Math.max(size.x,size.y,size.z)*1.93/Math.min(1,aspect);
    this.controls.maxDistance=Math.max(12,distance*2);
    this.camera.position.copy(center).add(new THREE.Vector3(0.5,0.35,1).normalize().multiplyScalar(distance));
    this.controls.update();
  }
  hide(){this.active=false;this.controls.enabled=false;}
  render(time){
    this.camera.aspect=this.renderer.domElement.clientWidth/Math.max(1,this.renderer.domElement.clientHeight);
    this.camera.updateProjectionMatrix();this.controls.update();if(this.mesh.material.userData.organismTime)this.mesh.material.userData.organismTime.value=time;
    const shadows=this.renderer.shadowMap.enabled;this.renderer.shadowMap.enabled=true;
    this.renderer.render(this.scene,this.camera);this.renderer.shadowMap.enabled=shadows;
  }
  dispose(){
    this.hide();this.mesh?.geometry.dispose();this.mesh?.material.dispose();this.controls.dispose();
    this.scene.traverse(object=>object.shadow?.dispose());this.scene.clear();this.mesh=null;
  }
}
