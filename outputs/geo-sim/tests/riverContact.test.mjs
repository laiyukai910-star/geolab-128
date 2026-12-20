import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {sampleTerrainHeight} from "../src/continuousGrid.js";
import {widthEstimate,valleyConfinement} from "../src/channelForm.js";
registerHooks({resolve(s,c,next){return next(s==="three"?new URL("../vendor/three/three.module.js",import.meta.url).href:s,c)}});
const {buildRiverGeometry}=await import("../src/riverGeometry.js");
const {buildModel,createDefaultParams,runModel}=await import("../src/geoEngine.js");

const n=9, field=value=>new Float32Array(n*n).fill(value);
const model={
  n,sizeKm:.08,cellSizeKm:.01,
  height:Float32Array.from({length:n*n},(_,i)=>35+Math.abs(i%n-4)*2+Math.floor(i/n)*.18+.09*Math.sin(i)),
  riverSegments:[{from:4*n+1,to:4*n+7}],
  hydraulics:{channelWidthM:field(4),channelDepthM:field(1),flowVelocity:field(1)}
};
const before=structuredClone(model);
for(const verticalScale of [.6,1,3.2]){
  const mesh=buildRiverGeometry(model,{verticalScale,seaLevel:0,renderDetailQuality:"high"});
  const stats=mesh.userData.riverNetwork;
  assert.ok(stats.groundedSections>0 && stats.confinedSections===0);
  assert.ok(stats.insertedVertices>0 && stats.largestCorrectionM>4);
  for(const attr of Object.values(mesh.attributes))assert.ok(attr.array.every(Number.isFinite));
  const p=mesh.attributes.position, idx=mesh.index.array;
  assert.ok(idx.length>0);
  // Endpoints alone cannot detect bridges across a valley.
  for(let k=0;k<idx.length;k+=3){
    for(const weights of [[1/3,1/3,1/3],[.2,.7,.1]]){
      const sample=axis=>weights.reduce((sum,w,j)=>sum+w*p.array[3*idx[k+j]+axis],0);
      const clearance=sample(1)*1000/verticalScale-sampleTerrainHeight(model,sample(0),sample(2));
      assert.ok(Math.abs(clearance-.02)<1e-4,"unexpected clearance (m): "+clearance);
    }
  }
  mesh.dispose();
}
assert.deepEqual(model,before);
const uphill={...model,height:field(30),riverSegments:[{from:40,to:41}]};
uphill.height[41]=31;
for(const filled of [false,true]){
  const mesh=buildRiverGeometry({...uphill,filledHeight:filled?field(32):uphill.height},{seaLevel:0});
  assert.equal(mesh.userData.riverNetwork.risingHeadEdges,1);
  assert.equal(mesh.userData.riverNetwork.filledHeadEdges,Number(filled));
  mesh.dispose();
}
assert.equal(widthEstimate(0,1,.01,0,0),0);
const reference=widthEstimate(10,1,.001,0,0);
assert.equal(widthEstimate(40,1,.001,0,0),2*reference);
assert.ok(widthEstimate(10,1,.08,0,0)<reference);
assert.ok(widthEstimate(10,1,.001,.7,1)<reference);
assert.ok(valleyConfinement(model,40,49)>.6);
assert.equal(valleyConfinement(model,40,41),0);
assert.equal(valleyConfinement(model,36,45),0);

const params={...createDefaultParams(),flowRouting:"mfd",resolution:32,mapSizeKm:32,riverThreshold:2,wildlifeEnabled:false};
const run=channelFlowFactor=>buildModel({...params,channelFlowFactor});
const low=run(.4), high=run(3.4);
assert.deepEqual(low.discharge,high.discharge,"flow scenario changed annual discharge");
for(const m of [low,high]){
  const h=m.hydraulics,d=h.normalDepthDiagnostics;
  let count=0;
  for(let i=0;i<m.discharge.length;i++){
    if(!h.channelMask[i] || !m.discharge[i])continue;
    const q=m.discharge[i]/31557600*d.channelFlowFactor;
    assert.ok(Math.abs(h.channelWidthM[i]*h.channelDepthM[i]*h.flowVelocity[i]/q-1)<1e-5);
    assert.ok(high.hydraulics.channelWidthM[i]>low.hydraulics.channelWidthM[i]);
    count++;
  }
  assert.ok(count>0);
  assert.equal(count,d.solvedCells);
}
assert.equal(high.flowRouting,"mfd");
for(const flowRouting of ["dinf","d8"]){
  high.rustFlowTargets={offsets:[0]};
  high.rustAuthoritative={status:"applied"};
  runModel(high,{...params,flowRouting});
  assert.equal(high.rustAuthoritative,undefined);
  assert.equal(high.rustFlowTargets,undefined);
  assert.equal(high.stats.flowRouting,flowRouting);
}
