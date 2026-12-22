import assert from "node:assert/strict";
import { registerHooks } from "node:module";
registerHooks({ resolve(s, c, next) { return next(s === "three" ? new URL("../vendor/three/three.module.js", import.meta.url).href : s, c); } });
const { buildTerrainVolume, volumeDisplayConfig, sampleTerrainHeight, containsTerrainPoint, constrainTerrainCamera, constrainTerrainOrbit } = await import("../src/terrainVolume.js");
const { createGeologyMaterial } = await import("../src/geologyMaterial.js");
const model = {
  n: 5, sizeKm: 0.4, cellSizeKm: 0.1,
  height: Float32Array.from({ length: 25 }, (_, i) => 10 + (i % 5) * 10),
  subsurface: { gridN: 5, columnCellCount: 25, layerCount: 2, depthEdgesM: new Float32Array([0, 5, 20]),
    lithologyCode: new Uint8Array(50).fill(3), groundwaterSaturation: new Float32Array(50).fill(0.7) }
};
const before = structuredClone(model);
for (const worldView of ["solid", "section"]) {
  const config = volumeDisplayConfig(model, { worldView, sectionPosition: 50, subsurfaceDisplayScale: 10, verticalScale: 2, seaLevel: 30 });
  const volume = buildTerrainVolume(model, config);
  const edges = new Map();
  const recordTriangle = (a, b, c) => {
    const ab = b.map((v, i) => v - a[i]), ac = c.map((v, i) => v - a[i]);
    const area = Math.hypot(ab[1]*ac[2]-ab[2]*ac[1], ab[2]*ac[0]-ab[0]*ac[2], ab[0]*ac[1]-ab[1]*ac[0]);
    if (area < 1e-10) return;
    const keys = [a, b, c].map(p => p.map(v => v.toFixed(5)).join(','));
    for (let j = 0; j < 3; j++) {
      const key = [keys[j], keys[(j + 1) % 3]].sort().join('|');
      edges.set(key, (edges.get(key) || 0) + 1);
    }
  };
  const position = volume.solid.getAttribute('position');
  const indices = volume.solid.index.array;
  for (let i = 0; i < indices.length; i += 3) recordTriangle(...Array.from(indices.slice(i, i + 3), index =>
    [position.getX(index), position.getY(index), position.getZ(index)]));
  const top = (x, y) => [(x / 4 - 0.5) * 0.4, model.height[y * 5 + x] * 2 / 1000, (y / 4 - 0.5) * 0.4];
  for (let y = 0; y < 4; y++) for (let x = 0; x < config.cutIndex; x++) {
    recordTriangle(top(x,y),top(x,y+1),top(x+1,y));
    recordTriangle(top(x,y+1),top(x+1,y+1),top(x+1,y));
  }
  assert.ok([...edges.values()].every(count => count === 2), 'terrain top, walls, section and floor must form a closed boundary');
  assert.equal(config.cutIndex, worldView === "section" ? 2 : 4);
  assert.ok(volume.solid.getAttribute("position").count > 0);
  assert.ok(volume.waterSides.getAttribute("position").count > 0);
  for (const geometry of [volume.solid, volume.waterSides]) {
    for (const value of geometry.getAttribute("position").array) assert.ok(Number.isFinite(value));
    geometry.computeBoundingBox();
    assert.ok(geometry.boundingBox.max.x <= config.cutX + 1e-7);
    geometry.dispose();
  }
  assert.equal(volume.baseY, (10 - 20 * 10) * 2 / 1000);
  assert.equal(volume.solid.index.count / 3, volume.boundarySamples * 3,
    'each rim segment needs only two wall triangles and one floor triangle, independent of layer count');
  volume.profile.texture.dispose();
}
assert.ok(Math.abs(sampleTerrainHeight(model, -0.15, 0) - 15) < 1e-10);
assert.equal(sampleTerrainHeight(model, 0.3, 0), null);
assert.deepEqual(model, before);
const THREE = await import('three');
const { SceneVolume } = await import('../src/sceneVolume.js');
const scene = new THREE.Scene(), manager = new SceneVolume(scene);
assert.equal(manager.sky.geometry.getAttribute('position').count, 3, 'sky must use a full-screen primitive independent of near/far clipping');
const borrowed = new THREE.PlaneGeometry(0.4, 0.4, 4, 4);
borrowed.rotateX(-Math.PI/2);
const terrain = new THREE.Mesh(borrowed, new THREE.MeshStandardMaterial());
let sourceDisposed = false;
borrowed.addEventListener('dispose', () => { sourceDisposed = true; });
const params = { seaLevel: 30, worldView: 'section', verticalScale: 1, subsurfaceDisplayScale: 10 };
manager.rebuild(model, params, [{mesh: terrain}], 'landscape');
manager.applyClipping([terrain]);
assert.equal(terrain.material.clippingPlanes[0].distanceToPoint(new THREE.Vector3(0.2, 0, 0)) < 0, true);
manager.rebuild(model, {...params, worldView:'solid'}, [{mesh: terrain}], 'landscape');
assert.equal(manager.habitatDisplay,null,'regional startup must not build underwater specimen geometry');
assert.equal(manager.stats.sessileLife.deferred,true);
const rock = manager.group.children.find(mesh => mesh.name === 'modeled columns and unclassified closure');
assert.ok(rock.material.userData.inspectionFill > 0, 'underside needs a geological inspection fill');
let profileDisposed = false;
rock.material.userData.stratumProfile.texture.addEventListener('dispose', () => { profileDisposed = true; });
manager.applyClipping([terrain]);
assert.equal(terrain.material.clippingPlanes, null);
const camera = new THREE.PerspectiveCamera(50, 1, 0.00001, 10);
camera.position.set(-0.15, 0.025, 0);
manager.update(camera, 1);
assert.equal(manager.stats.underwater, true);
assert.equal(manager.stats.sessileLife.deferred,false);
assert.equal(manager.habitatDisplay.visible,true);
assert.equal(manager.sky.visible, false);
assert.equal(manager.waterMeshes[0].material.userData.waterUniforms.waterTime.value, 1);
camera.position.y = 0.04;
manager.update(camera, 2);
assert.equal(manager.stats.underwater, false);
assert.equal(manager.habitatDisplay.visible,false,'meter-scale benthos must not be drawn in regional views');
assert.equal(manager.sky.visible, true);
camera.lookAt(0, 0.2, 0);
camera.updateMatrixWorld();
manager.sky.onBeforeRender(null, scene, camera);
assert.deepEqual(manager.sky.material.uniforms.skyProjectionInverse.value, camera.projectionMatrixInverse);
assert.deepEqual(manager.sky.material.uniforms.skyRotation.value, new THREE.Matrix3().setFromMatrix4(camera.matrixWorld));
assert.equal(manager.sky.material.depthTest, false);
assert.equal(manager.sky.material.depthWrite, false);
const config = manager.config;
const base = manager.baseY;
for (const [position, target] of [
  [[0,0,0],[0,0.08,0]], [[0,0,0],[-0.1,0,0]], [[0,-0.1,0],[0,-0.2,0]], [[0,0,0],[0,0,0]]
]) {
  camera.position.fromArray(position);
  camera.lookAt(...target);
  const orbitTarget = new THREE.Vector3(...target);
  const oldTarget = orbitTarget.clone();
  assert.equal(containsTerrainPoint(model, config, base, camera.position), true);
  assert.equal(constrainTerrainCamera(model, config, base, camera, orbitTarget), true);
  assert.equal(camera.position.x, position[0], 'collision correction must not move sideways to the map edge');
  assert.equal(camera.position.z, position[2], 'collision correction must preserve the inspected location');
  const surfaceY = sampleTerrainHeight(model, position[0], position[2]) * config.verticalScale / 1000;
  assert.ok(camera.position.y > surfaceY && camera.position.y <= surfaceY + 0.021, 'correction must end just above local terrain');
  assert.equal(containsTerrainPoint(model, config, base, camera.position), false, 'camera cannot remain inside opaque rock');
  assert.equal(constrainTerrainCamera(model, config, base, camera, orbitTarget), false, 'camera correction must settle without oscillation');
  assert.deepEqual(orbitTarget, oldTarget);
  const expectedDirection = orbitTarget.clone().sub(camera.position).normalize();
  assert.ok(camera.getWorldDirection(new THREE.Vector3()).dot(expectedDirection) > 0.999999, 'the corrected frame must already face the unchanged orbit target');
}
{
  const pivot = new THREE.Vector3(0, sampleTerrainHeight(model,0,0)*config.verticalScale/1000, 0);
  const radius = 0.003;
  let collisions = 0;
  for (let i = 0; i < 240; i++) {
    const angle = Math.sin(i/30)*1.35;
    camera.position.copy(pivot).add(new THREE.Vector3(radius*Math.cos(angle), -radius*Math.sin(angle), 0));
    if (constrainTerrainOrbit(model, config, base, camera, pivot)) collisions++;
    assert.ok(Math.abs(camera.position.distanceTo(pivot)-radius)<1e-10);
    assert.equal(pivot.x,0);
    assert.equal(pivot.z,0);
  }
  assert.ok(collisions>0);
}
for (const [x, z] of [[-0.05, 0.07], [0.12, -0.11]]) {
  const surfaceY = sampleTerrainHeight(model, x, z) * config.verticalScale / 1000;
  camera.position.set(x, surfaceY - 0.000001, z);
  const origin = camera.position.clone();
  const target = origin.clone().add(new THREE.Vector3(0.1, 0, 0));
  assert.equal(constrainTerrainCamera(model, config, base, camera, target), true);
  assert.equal(camera.position.x, x);
  assert.equal(camera.position.z, z);
  assert.ok(camera.position.distanceTo(origin) < 0.001, 'shallow penetration requires only a small local correction');
}
// The subsurface lamination period must follow the modelled bed thicknesses instead of the fixed
// period it used before, and the shader must be the one carrying it.
const beddingExpected = 2 / (1 / 5 + 1 / 15);
assert.ok(Math.abs(config.beddingSpacingM - beddingExpected) < 1e-9,
  `bedding spacing must be the column harmonic mean, got ${config.beddingSpacingM}`);
const geologyMaterial = createGeologyMaterial(null, 0.8, config.beddingSpacingM);
const geologyShader = { vertexShader: "void main(){}", fragmentShader: "#include <common>\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n#include <emissivemap_fragment>" };
geologyMaterial.onBeforeCompile(geologyShader);
assert.ok(geologyShader.fragmentShader.includes((2 * Math.PI / config.beddingSpacingM).toFixed(8)),
  "the strata shader must carry the modelled bedding period");
assert.ok(!geologyShader.fragmentShader.includes("rockCoord.y*4.0"),
  "the fixed bedding period must not return");
assert.equal(volumeDisplayConfig({ n: 3, sizeKm: 2, height: new Float32Array(9).fill(10) }, {}).beddingSpacingM, 1.571,
  "a model with no subsurface must keep the previous bedding period");
geologyMaterial.dispose();

const cutConfig = volumeDisplayConfig(model, {...params, worldView:'section'});
assert.equal(containsTerrainPoint(model, cutConfig, base, new THREE.Vector3(0.1, 0, 0)), false, 'cut-away air must remain navigable');
assert.equal(containsTerrainPoint(model, config, base, new THREE.Vector3(-0.15, 0.025, 0)), false, 'water above the seabed is not rock');
assert.equal(containsTerrainPoint(model, config, base, new THREE.Vector3(0, base - 0.05, 0)), false);
for (const [safeConfig, position] of [
  [cutConfig, new THREE.Vector3(0.1, 0, 0)],
  [config, new THREE.Vector3(-0.15, 0.025, 0)],
  [config, new THREE.Vector3(0, base - 0.05, 0)]
]) {
  camera.position.copy(position);
  assert.equal(constrainTerrainCamera(model, safeConfig, base, camera), false);
  assert.deepEqual(camera.position, position, 'valid section, underwater and below-base views must not be repositioned');
}
assert.deepEqual(model, before);
manager.setVisibility(params, 'slope');
assert.equal(manager.waterMeshes[0].visible, false);
manager.dispose();
assert.equal(profileDisposed, true, 'rebuilding or disposing the volume must release its profile texture');
assert.equal(sourceDisposed, false, 'water disposal must not release shared terrain buffers');
assert.equal(scene.children.length, 0);
borrowed.dispose(); terrain.material.dispose();

// A coarse, noisy subsurface must reconstruct ordered contacts without nearest-column jumps.
const coarse = structuredClone(model);
coarse.brushStamp = 0;
coarse.subsurface = {gridN:3,columnCellCount:9,layerCount:3,depthEdgesM:new Float32Array([0,5,12,20]),
  columnBedrockDepthM:Float32Array.from([10,80,12,70,10,70,12,80,10]),
  lithologyCode:Uint8Array.from({length:27},(_,i)=>Math.floor(i/9)+1)};
const original = structuredClone(coarse);
for (const worldView of ['solid','section']) {
  const config=volumeDisplayConfig(coarse,{worldView,subsurfaceDisplayScale:20});
  const volume=buildTerrainVolume(coarse,config), {texture,width,layerCount}=volume.profile;
  const pixel=(side,column,layer)=>Array.from(texture.image.data.slice(((side*layerCount+layer)*width+column)*4,((side*layerCount+layer)*width+column)*4+4));
  for(let side=0;side<4;side++)for(let x=0;x<width;x++) {
    let previous=0;
    for(let layer=0;layer<layerCount;layer++) {
      const values=pixel(side,x,layer);
      assert.ok(values.every(Number.isFinite));
      assert.ok(values[3]>=previous && values[3]<=20,'display contacts must not invert or escape the modelled depth');
      previous=values[3];
    }
  }
  for(let side=0;side<4;side++)for(let layer=0;layer<layerCount;layer++) {
    assert.deepEqual(pixel(side,width-1,layer),pixel((side+1)%4,0,layer),
      'adjacent wall faces must share exactly the same corner colour and contact depth');
  }
  const enlarged=buildTerrainVolume(coarse,volumeDisplayConfig(coarse,{worldView,subsurfaceDisplayScale:100}));
  assert.deepEqual(enlarged.profile.texture.image.data,texture.image.data,
    'visual depth exaggeration must not alter the stratigraphic data');
  for(const result of [volume,enlarged]) {result.solid.dispose();result.waterSides.dispose();result.profile.texture.dispose();}
}
assert.deepEqual(coarse,original,'reconstructing the boundary must not modify scientific columns');
const noisy={n:17,sizeKm:4,height:new Float32Array(289).fill(100),subsurface:{
  gridN:17,columnCellCount:289,layerCount:2,depthEdgesM:new Float32Array([0,5,20]),
  columnBedrockDepthM:Float32Array.from({length:289},(_,i)=>(i%17)%2?30:10),lithologyCode:new Uint8Array(578).fill(3)}};
const smoothVolume=buildTerrainVolume(noisy,volumeDisplayConfig(noisy,{}));
const contacts=Array.from({length:9},(_,i)=>smoothVolume.profile.texture.image.data[(i+4)*4+3]);
assert.ok(Math.max(...contacts)-Math.min(...contacts)<1,
  'alternating column-scale depth noise must not survive as sawteeth in the displayed contacts');
smoothVolume.solid.dispose();smoothVolume.waterSides.dispose();smoothVolume.profile.texture.dispose();
const bare={n:3,sizeKm:1,height:new Float32Array(9).fill(10)};
const bareVolume=buildTerrainVolume(bare,volumeDisplayConfig(bare,{}));
assert.equal(bareVolume.profile,null);
assert.ok(Array.from(bareVolume.solid.attributes.position.array).every(Number.isFinite),
  'a model without subsurface data must still have finite closed walls');
bareVolume.solid.dispose();bareVolume.waterSides.dispose();
console.log("Closed volume, clipping, water boundaries, immersion, disposal and data isolation passed");
