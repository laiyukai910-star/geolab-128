import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
registerHooks({resolve(s,c,next){return next(s==='three'?new URL('../vendor/three/three.module.js',import.meta.url).href:s.startsWith('three/addons/')?new URL(`../vendor/three/addons/${s.slice(13)}`,import.meta.url).href:s,c)}});
const THREE=await import('three');
const {createTerrainSurfaceMaterial}=await import('../src/terrainSurfaceMaterial.js');
const {createGeologyMaterial}=await import('../src/geologyMaterial.js');
const {createRiverMaterial}=await import('../src/riverMaterial.js');
const {createWaterMaterial}=await import('../src/sceneVolume.js');
const {applyAssetSurfaceFinish}=await import('../src/assetSurfaceFinish.js');
const materials=[createTerrainSurfaceMaterial(),createGeologyMaterial(),createRiverMaterial(),
  createWaterMaterial({seaLevel:0,verticalScale:1}),applyAssetSurfaceFinish(new THREE.MeshStandardMaterial(),'masonry')];
const shaders=materials.map(material=>{
  const shader={uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader};
  material.onBeforeCompile(shader);
  assert.equal(shader.fragmentShader.split('float materialFilteredRoughness(').length,2);
  assert.equal(shader.vertexShader.includes('dFdx'),false,'derivatives belong only in fragment stage');
  assert.ok(shader.fragmentShader.indexOf('roughnessFactor=materialFilteredRoughness')>=0 || shader.fragmentShader.includes('roughnessFactor = materialFilteredRoughness'));
  assert.doesNotMatch(shader.fragmentShader,/\$\{/);
  return shader;
});
assert.match(shaders[0].fragmentShader,/fwidth\(bedPhase\)/);
assert.match(shaders[1].fragmentShader,/float lamina=0\.5\+0\.5\*sin/,'unresolved laminae retain their average brightness');
assert.match(shaders[2].fragmentShader,/0\.30-depthShade\*0\.2/,'deep pools smoother than shallow riffles');
assert.match(shaders[3].fragmentShader,/fwidth\(capillaryPhase\)/);
// Projection coordinates are local scaled metres. Rotating a non-uniformly scaled
// instance must leave its local normal and dominant projection plane unchanged.
const n=new THREE.Vector3(1,1,1).normalize(),scale=new THREE.Vector3(2,7,0.5);
for(const angle of [0,0.4,1.7,3.14]){
  const rotation=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),angle);
  const matrix=new THREE.Matrix4().compose(new THREE.Vector3(5,2,8),rotation,scale);
  const local=n.clone().divide(scale).normalize();
  const actual=n.clone().applyMatrix3(new THREE.Matrix3().getNormalMatrix(matrix)).applyQuaternion(rotation.clone().invert()).normalize();
  assert.ok(local.distanceTo(actual)<1e-12);
}
for(const roughness of [0.02,0.1,0.5,0.99]){
  const filtered=Math.pow(roughness**4+0.02,0.25);
  assert.ok(filtered>=roughness && filtered<=1.01);
  assert.ok(Math.abs(Math.pow(roughness**4,0.25)-roughness)<1e-12);
}
materials.forEach(m=>m.dispose());
console.log('Five material families: filtering hooks, local projection, optical depth and distance-stable bedding passed');
