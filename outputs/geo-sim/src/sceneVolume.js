import * as THREE from "three";
import { MATERIAL_FILTERING_GLSL } from "./materialFiltering.js";
import { createGeologyMaterial } from "./geologyMaterial.js";
import { createCaveDisplay, disposeCaveDisplay } from "./caveGeometry.js";
import { createHabitatAssemblies, sessileHabitatSites } from "./habitatAssemblies.js";
import { buildTerrainVolume, volumeDisplayConfig, sampleTerrainHeight, underwaterFocus, constrainTerrainOrbit } from "./terrainVolume.js";
import { createSky } from "./skyEnvironment.js";
import { surfacePlane, marineMask } from "./continuousGrid.js";
import { attenuation } from "./waterColumn.js";
import { showCutProfile } from "./cutProfile.js";

export function createWaterMaterial(config) {
  const uniforms = { waterLevel: { value: config.seaLevel * config.verticalScale / 1000 },
    waterKd: {value: attenuation(config)}, waterVerticalScale: { value: config.verticalScale }, waterTime: { value: 0 } };
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0, roughness: 0.24,
    transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide });
  material.forceSinglePass = true;
  material.userData.waterUniforms = uniforms;
  material.customProgramCacheKey = () => "geolab-water-volume-v3";
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    const shared = `uniform float waterLevel; uniform float waterVerticalScale; uniform float waterTime;
      uniform float waterKd; varying float connectedSea;
      varying float waterDepthM; varying vec3 waterWorld;`;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${shared}\nattribute float marineMask;`)
      .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>\nobjectNormal = vec3(0.0,1.0,0.0);`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        waterDepthM=(waterLevel-position.y)*1000.0/waterVerticalScale;
        connectedSea=marineMask;
        transformed.y=waterLevel;
        waterWorld=(modelMatrix*vec4(transformed,1.0)).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${shared}\n${MATERIAL_FILTERING_GLSL}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        if(waterDepthM<=0.0 || connectedSea<=0.0) discard;
        float attenuation=1.0-exp(-waterDepthM*waterKd*0.6);
        diffuseColor.rgb=mix(vec3(0.10,0.42,0.43),vec3(0.015,0.12,0.20),attenuation);
        vec2 waterP=waterWorld.xz*1000.0;
        float foamPhase=dot(waterP,vec2(0.55,0.37))-waterTime*0.9;
        float foamDetail=1.0-smoothstep(1.0,3.141593,fwidth(foamPhase));
        float foam=(1.0-smoothstep(0.05,1.6,waterDepthM))
          *smoothstep(0.65,0.95,0.5+0.5*sin(foamPhase))*foamDetail*0.20;
        diffuseColor.rgb+=foam;
        diffuseColor.a=mix(0.20,0.88,attenuation)*smoothstep(0.0,0.25,waterDepthM);`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        roughnessFactor=clamp(0.16+(1.0-attenuation)*0.08+foam*0.8,0.12,0.45);`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        vec2 p=waterWorld.xz*1000.0;
        float footprint=max(length(dFdx(p)),length(dFdy(p)));
        float wavePhase=dot(p,vec2(0.34,0.08))-waterTime*1.2;
        float ripplePhase=dot(p,vec2(-0.4,1.05))+waterTime*1.6;
        float capillaryPhase=dot(p,vec2(19.0,27.0))-waterTime*4.0;
        float farFade=1.0-smoothstep(1.0,3.141593,fwidth(wavePhase));
        float fineFade=1.0-smoothstep(1.0,3.141593,fwidth(ripplePhase));
        float capillaryFade=1.0-smoothstep(1.0,3.141593,fwidth(capillaryPhase));
        float wave=sin(wavePhase)*0.12*farFade;
        float ripple=sin(ripplePhase)*0.045*fineFade;
        float capillary=sin(capillaryPhase)*0.018*capillaryFade;
        vec3 waterNormal=normalize(vec3(wave+ripple+capillary,1.0,wave*0.4-ripple+capillary*0.7));
        vec3 waterBaseNormal=normal;
        normal=normalize(mat3(viewMatrix)*waterNormal)*(gl_FrontFacing?1.0:-1.0);
        roughnessFactor=materialFilteredRoughness(roughnessFactor,waterBaseNormal,normal);`);
  };
  return material;
}

export class SceneVolume {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = "closed terrain and water volume";
    this.sky = createSky();
    scene.add(this.group, this.sky);
    this.plane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);
    this.clippingPlanes = [this.plane];
    this.waterMeshes = [];
    this.stats = {};
  }

  clear() {
    disposeCaveDisplay(this.caveDisplay);this.caveDisplay=null;
    disposeCaveDisplay(this.habitatDisplay);this.habitatDisplay=null;
    this.habitatFocus=null;
    for (const mesh of [...this.group.children]) {
      // Water surfaces borrow the exact terrain geometry and must never dispose it.
      if (!mesh.userData.borrowedTerrainGeometry) mesh.geometry.dispose();
      mesh.material.dispose();
      this.group.remove(mesh);
    }
    this.waterMeshes = [];
  }

  rebuild(model, params, terrainTiles, viewMode) {
    this.clear();
    this.model = model;
    this.params = params;
    this.config = volumeDisplayConfig(model, params);
    showCutProfile(model, this.config, params);
    this.config.lightAttenuation = attenuation(params);
    const volume = buildTerrainVolume(model, this.config);
    this.baseY = volume.baseY;
    this.plane.constant = this.config.cutX;
    const solid = new THREE.Mesh(volume.solid, createGeologyMaterial(this.config.cave, 0.8, this.config.beddingSpacingM, volume.profile));
    solid.name = "modeled columns and unclassified closure";
    this.group.add(solid);
    const sides = new THREE.Mesh(volume.waterSides, new THREE.MeshStandardMaterial({ vertexColors: true,
      transparent: true, opacity: 0.65, depthWrite: false, roughness: 0.28, metalness: 0, side: THREE.DoubleSide }));
    sides.name = "water column boundary";
    this.group.add(sides);
    this.waterSides = sides;
    for (const tile of terrainTiles) {
      const geometry = tile.mesh.geometry;
      const mask = geometry.getAttribute("marineMask") ?? new THREE.Int8BufferAttribute(new Int8Array(geometry.attributes.position.count),1);
      const stride = (tile.segX ?? model.n-1)+1;
      let hasSea = false;
      for (let j=0;j<mask.count;j++) {
        const i = ((tile.y0??0)+Math.floor(j/stride))*model.n+(tile.x0??0)+j%stride;
        mask.array[j] = marineMask(model,this.config.seaLevel,i);
        if (mask.array[j]>0) hasSea = true;
      }
      mask.needsUpdate = true;
      geometry.setAttribute("marineMask",mask);
      if (!hasSea) continue;
      const water = new THREE.Mesh(tile.mesh.geometry, createWaterMaterial(this.config));
      const seaClock = tile.mesh.material.userData.terrainSurface?.uniforms.geoSeaTime;
      if (seaClock) water.material.userData.waterUniforms.waterTime = seaClock;
      water.position.copy(tile.mesh.position);
      water.userData.borrowedTerrainGeometry = true;
      water.name = "sea surface";
      water.frustumCulled = false;
      water.renderOrder = 2;
      water.material.clippingPlanes = this.config.mode === "section" ? this.clippingPlanes : null;
      this.group.add(water);
      this.waterMeshes.push(water);
    }
    this.focus = underwaterFocus(model, this.config);
    const edgeDistance=site=>Math.min(site.index%model.n,model.n-1-site.index%model.n,Math.floor(site.index/model.n),model.n-1-Math.floor(site.index/model.n));
    const habitat=sessileHabitatSites(model).map(row=>row.site).sort((a,b)=>edgeDistance(b)-edgeDistance(a))[0];
    if(habitat){
      const x=(habitat.index%model.n)/(model.n-1)*model.sizeKm-model.sizeKm/2;
      const z=Math.floor(habitat.index/model.n)/(model.n-1)*model.sizeKm-model.sizeKm/2;
      this.focus={x,z,y:habitat.bedM*this.config.verticalScale/1000,depthKm:habitat.depthM*this.config.verticalScale/1000,habitat:true};
    }
    this.stats = { mode: this.config.mode, boundarySamples: volume.boundarySamples,
      modeledLayerCount: volume.modeledLayerCount, modeledDepthM: this.config.depthM,
      undergroundDisplayExaggeration: this.config.depthScale, baseYKm: volume.baseY,
      sectionColumn: this.config.cutIndex, cutXKm: this.config.cutX, seaSurfaceTiles: this.waterMeshes.length,
      underwaterAvailable: Boolean(this.focus), underwater: false,
      closure: "unclassified below modeled columns", waterModel: "sea-level surface and optical display; not a 3D fluid solver" };
    this.setVisibility(params, viewMode);
    if(this.config.cave){this.caveDisplay=createCaveDisplay(this.config.cave,this.clippingPlanes);this.scene.add(this.caveDisplay);this.stats.cave=this.caveDisplay.userData.cave;}
    this.stats.sessileLife={count:0,deferred:true};
    this.stats.stratumColors="continuous display reconstruction; categorical scientific columns unchanged";
    globalThis.__geoLabVolumeStats = this.stats;
  }

  setVisibility(params, viewMode) {
    this.params = params;
    this.waterVisible = params.water3DEnabled !== false && viewMode === "landscape";
    for (const mesh of this.waterMeshes) mesh.visible = this.waterVisible;
    if (this.waterSides) this.waterSides.visible = this.waterVisible;
    if(this.habitatDisplay)this.habitatDisplay.visible=this.waterVisible&&this.stats.underwater;
  }

  applyClipping(groups) {
    const planes = this.config?.mode === "section" ? this.clippingPlanes : null;
    for (const group of groups) group?.traverse(object => {
      const materials = object.material ? Array.isArray(object.material) ? object.material : [object.material] : [];
      for (const material of materials) {
        if (material.clippingPlanes !== planes) { material.clippingPlanes = planes; material.needsUpdate = true; }
      }
    });
  }

  update(camera, seconds, orbitTarget = null) {
    if (!this.model) return;
    this.stats.cameraConstrained = this.group.visible && constrainTerrainOrbit(this.model, this.config, this.baseY, camera, orbitTarget);
    const { verticalScale, seaLevel, sizeKm, cutX, mode } = this.config;
    const h = sampleTerrainHeight(this.model, camera.position.x, camera.position.z);
    const submerged = this.waterVisible && h !== null && (mode !== "section" || camera.position.x <= cutX)
      && camera.position.y < seaLevel * verticalScale / 1000 && camera.position.y > h * verticalScale / 1000
      && surfacePlane(this.model,(camera.position.x/sizeKm+.5)*(this.model.n-1),
        (camera.position.z/sizeKm+.5)*(this.model.n-1),i=>marineMask(this.model,seaLevel,i))?.elevationM > 0;
    // Build meter-scale organisms only around an immersed camera, never for a regional overview.
    if(submerged&&(!this.habitatFocus||Math.hypot(camera.position.x-this.habitatFocus.x,camera.position.z-this.habitatFocus.z)>Math.max(0.25,sizeKm/(this.model.n-1))*0.5)){
      disposeCaveDisplay(this.habitatDisplay);
      this.habitatFocus={x:camera.position.x,z:camera.position.z};
      this.habitatDisplay=createHabitatAssemblies(this.model,this.params,mode==="section"?this.clippingPlanes:null,this.habitatFocus);
      this.scene.add(this.habitatDisplay);this.stats.sessileLife=this.habitatDisplay.userData.habitat;
    }
    if(this.habitatDisplay)this.habitatDisplay.visible=submerged;
    this.sky.visible = this.params.sky3DEnabled !== false && !submerged;
    this.sky.material.uniforms.time.value = seconds;
    const sky=this.sky.material.uniforms;
    const bearing=(Number(this.params.windDirection)||0)*Math.PI/180;
    const speed=Math.min(50,Math.max(0,Number(this.params.windSpeed)||0))*.00045;
    sky.windDrift.value.set(Math.sin(bearing)*speed,-Math.cos(bearing)*speed);
    sky.skyHumidity.value=THREE.MathUtils.clamp(Number(this.params.humidity??.75)/1.5,0,1);
    for (const water of this.waterMeshes) water.material.userData.waterUniforms.waterTime.value = seconds;
    for(const mesh of this.habitatDisplay?.children||[])if(mesh.material.userData.organismTime)mesh.material.userData.organismTime.value=seconds;
    for(const mesh of this.caveDisplay?.children||[])if(mesh.material?.userData.organismTime)mesh.material.userData.organismTime.value=seconds;
    if (!this.scene.fog) this.scene.fog = new THREE.FogExp2();
    this.scene.fog.color.set(submerged ? 0x19566a : this.sky.visible ? 0xacc4ce : 0x081210);
    this.scene.fog.density = submerged ? Math.min(220,880*this.config.lightAttenuation) : 0.035 / sizeKm;
    if (submerged) {
      const depth = seaLevel-camera.position.y*1000/verticalScale;
      this.scene.fog.color.multiplyScalar(.24+.76*Math.exp(-this.config.lightAttenuation*depth));
    }
    if (!this.scene.background?.isColor) this.scene.background = new THREE.Color();
    this.scene.background.copy(this.scene.fog.color);
    this.stats.underwater = submerged;
  }

  dispose() {
    this.clear();
    this.sky.geometry.dispose();
    this.sky.material.dispose();
    this.scene.remove(this.group, this.sky);
  }
}
