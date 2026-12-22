import { applyAssetSurfaceFinish } from "./assetSurfaceFinish.js";

export const ROCK_SCAN_URL = new URL("../assets/scanned/rock-09-detail.glb", import.meta.url).href;
export const ROCK_SCAN_DISTANT_URL = new URL("../assets/scanned/rock-09-distant.glb", import.meta.url).href;
export const ROCK_SCANS = ["rock-09","rock-07","boulder-01"].map(id=>({
  detail:new URL("../assets/scanned/"+id+"-detail.glb",import.meta.url).href,
  distant:new URL("../assets/scanned/"+id+"-distant.glb",import.meta.url).href,
  source:"https://polyhaven.com/a/"+id.replace("-","_")
}));

export function disposeScannedAsset(asset) {
  if (!asset) return;
  const textures = new Set();
  for (const value of Object.values(asset.material)) if (value?.isTexture) textures.add(value);
  for (const texture of textures) { texture.dispose(); texture.source?.data?.close?.(); }
  asset.material.dispose(); asset.geometry.dispose();asset.distantGeometry?.dispose();
}

export class ScannedAssetLibrary {
  constructor(loader = null, options = {}) {
    // Filtering is the one sampled-texture control the pipeline owns: the scan is drawn small and
    // inspected large, and at the grazing angles a close orbit produces, 8x is not enough.
    const requested = Number(options.maxAnisotropy);
    this.maxAnisotropy = Number.isFinite(requested) ? Math.max(1, Math.min(16, Math.floor(requested))) : 8;
    this.loader = loader; this.pending = null; this.asset = null; this.disposed = false;
    this.scan = options.scan || ROCK_SCANS[0];
    this.variants = new Map();
    this.stats = {status:"idle",source:this.scan.source,license:"CC0-1.0",maxAnisotropy:this.maxAnisotropy};
  }
  variant(index) {
    const scan=ROCK_SCANS[index%ROCK_SCANS.length];
    if (scan===this.scan) return this;
    if (this.disposed) throw new Error("Asset library is disposed");
    if (!this.variants.has(scan)) this.variants.set(scan,new ScannedAssetLibrary(this.loader,{scan,maxAnisotropy:this.maxAnisotropy}));
    return this.variants.get(scan);
  }
  async loadRock() {
    if (this.disposed) throw new Error("Asset library is disposed");
    if (this.asset) return this.asset;
    if (this.pending) return this.pending;
    this.stats.status = "loading";
    this.pending = this.load().then(asset => {
      if (this.disposed) { disposeScannedAsset(asset); throw new Error("Asset library was disposed during load"); }
      this.asset = asset; Object.assign(this.stats,{status:"ready",triangles:asset.geometry.index.count/3}); return asset;
    }).catch(error => { this.stats.status = this.disposed ? "disposed" : "failed"; this.pending = null; throw error; });
    return this.pending;
  }
  async load() {
    const load = this.loader || (async url => {
      const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
      return new GLTFLoader().loadAsync(url);
    });
    const gltf = await load(this.scan.detail);
    const meshes = []; gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse(object=>{if(object.isMesh)meshes.push(object)});
    if(meshes.length!==1 || Array.isArray(meshes[0].material)) {
      for(const mesh of meshes){for(const material of [].concat(mesh.material))disposeScannedAsset({geometry:mesh.geometry,material});}
      throw new Error("Invalid rock asset contract");
    }
    const mesh=meshes[0],geometry=mesh.geometry,material=mesh.material;
    geometry.applyMatrix4(mesh.matrixWorld); geometry.computeBoundingBox(); geometry.computeBoundingSphere();
    if(!geometry.index || !geometry.attributes.uv || !material.map || !material.normalMap) {
      disposeScannedAsset({geometry,material});throw new Error("Missing reference geometry or PBR maps");
    }
    geometry.userData.sharedGeometryCacheOwned = true;
    material.userData.scannedLibraryOwned = true;
    material.vertexColors = false; material.color.set(0xffffff);
    for (const key of ["map","normalMap","roughnessMap","metalnessMap","aoMap"]) if(material[key]) material[key].anisotropy=this.maxAnisotropy;
    // The photographed maps carry the rock's own colour, normal and roughness, and nothing here
    // replaces them. The finish adds only what a bare scan cannot know: dust gathering on the upward
    // faces, lichen in the lower crevices, and a mineral grain that survives the 2K maps being
    // minified on a distant instance. Its proportions come from the scan's own measured bounds.
    applyAssetSurfaceFinish(material,"mineral",{kind:"fractured-rock",bounds:geometry.boundingBox});
    try {
      const distant=await load(this.scan.distant);distant.scene.updateMatrixWorld(true);
      const distantMeshes=[];
      distant.scene.traverse(object=>{if(object.isMesh)distantMeshes.push(object)});
      if(distantMeshes.length!==1 || !distantMeshes[0].geometry.index) {
        for(const object of distantMeshes) {
          for(const distantMaterial of [].concat(object.material)) disposeScannedAsset({geometry:object.geometry,material:distantMaterial});
        }
        throw new Error("Invalid distant reference mesh");
      }
      const distantMesh=distantMeshes[0],distantGeometry=distantMesh.geometry;
      distantGeometry.applyMatrix4(distantMesh.matrixWorld);
      for(const distantMaterial of [].concat(distantMesh.material))distantMaterial.dispose();
      distantGeometry.computeBoundingSphere();distantGeometry.userData.sharedGeometryCacheOwned=true;
      return {geometry,distantGeometry,material,source:this.scan.source};
    } catch(error){disposeScannedAsset({geometry,material});throw error;}
  }
  dispose() {
    for(const child of this.variants.values()) child.dispose();
    this.variants.clear();
    this.disposed = true; this.stats.status = "disposed";
    disposeScannedAsset(this.asset); this.asset = null;
  }
}
