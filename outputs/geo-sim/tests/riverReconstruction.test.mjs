import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
registerHooks({resolve(s,c,next){return next(s==='three'?new URL('../vendor/three/three.module.js',import.meta.url).href:s,c)}});
const {solveRectangularNormalDepth}=await import('../src/channelHydraulics.js');
const {buildRiverNetwork}=await import('../src/riverNetwork.js');
const {buildRiverGeometry}=await import('../src/riverGeometry.js');
const {surfaceDetailSuitability,terrainSurfaceWeights}=await import('../src/terrainAppearance.js');
for(const width of [0.5,2,20,200])for(const depth of [0.001,0.1,1,10,100]){
  const slope=0.003,n=0.035,area=width*depth,radius=area/(width+2*depth);
  const q=area*Math.pow(radius,2/3)*Math.sqrt(slope)/n;
  const result=solveRectangularNormalDepth(q,width,slope,n);
  assert.equal(result.status,'solved');assert.ok(Math.abs(result.depthM/depth-1)<2e-8);
  assert.ok(result.relativeResidual<1e-8);
  assert.ok(Math.abs(result.areaM2*result.velocityMps/q-1)<1e-12);
}
assert.equal(solveRectangularNormalDepth(0,2,0.001,0.03).status,'dry');
assert.equal(solveRectangularNormalDepth(1,2,0,0.03).status,'zero-slope');
assert.equal(solveRectangularNormalDepth(1000,1,0.001,0.03,0.5).status,'depth-limit');
for(const args of [[-1,1,.01,.03],[1,0,.01,.03],[1,1,-.01,.03],[1,1,.01,0],[NaN,1,.01,.03]])assert.throws(()=>solveRectangularNormalDepth(...args),RangeError);
const model={n:5,sizeKm:0.1,height:new Float32Array(25).fill(20),riverSegments:[{from:6,to:12},{from:8,to:12},{from:12,to:18},{from:18,to:23}],
  hydraulics:{channelWidthM:new Float32Array(25).fill(4),channelDepthM:new Float32Array(25).fill(1),flowVelocity:new Float32Array(25).fill(1)}};
const before=structuredClone(model),params={seaLevel:0,verticalScale:1,renderDetailQuality:'high'};
const bend=buildRiverGeometry({...model,riverSegments:[{from:6,to:7},{from:7,to:12}]},params);
assert.equal(bend.userData.riverNetwork.roundedNodes,1,'round the interior right angle, not its endpoints');
bend.dispose();
const mesh=buildRiverGeometry(model,params),reordered=buildRiverGeometry({...model,riverSegments:model.riverSegments.slice().reverse()},params);
assert.deepEqual(mesh.attributes.position.array,reordered.attributes.position.array,'input ordering must not change confluences');
assert.deepEqual(mesh.index.array,reordered.index.array);
assert.equal(mesh.userData.riverNetwork.confluences,1);
assert.equal(mesh.userData.riverNetwork.junctionPatches,1);
const edgeUses=new Map();
for(let i=0;i<mesh.index.count;i+=3)for(let k=0;k<3;k++){
  const a=mesh.index.array[i+k],b=mesh.index.array[i+(k+1)%3],key=a<b?`${a}:${b}`:`${b}:${a}`;
  edgeUses.set(key,(edgeUses.get(key)||0)+1);
}
assert.ok([...edgeUses.values()].every(count=>count<=2),'junction triangles must not create non-manifold shared edges');
for(const attribute of Object.values(mesh.attributes))assert.ok(attribute.array.every(Number.isFinite));
const empty=buildRiverGeometry({...model,hydraulics:{...model.hydraulics,channelDepthM:new Float32Array(25)}},params);
assert.equal(empty.index.count,0);assert.equal(empty.userData.riverNetwork.dryEdges,4);
const malformed=buildRiverNetwork({...model,riverSegments:[...model.riverSegments,null,{from:6,to:12},{from:-1,to:3},{from:4,to:4}]});
assert.equal(malformed.diagnostics.duplicateEdges,1);assert.equal(malformed.diagnostics.invalidEdges,3);
const cyclic=buildRiverNetwork({...model,riverSegments:[{from:6,to:12},{from:12,to:6},{from:12,to:18}]});
assert.equal(cyclic.edges.length,0);assert.equal(cyclic.diagnostics.cyclicEdges,3);
assert.throws(()=>buildRiverGeometry({...model,sizeKm:NaN},params),RangeError);
const narrowGrid=buildRiverGeometry({...model,sizeKm:0.01},params);
assert.ok(Math.abs(narrowGrid.attributes.riverMetric.getY(0)-2)<1e-6,'valid four-metre channel width must not be capped to a smaller grid cell');
narrowGrid.dispose();
const banks=structuredClone(model);
banks.riverSegments=[{from:11,to:13}];
for(let i=0;i<25;i++)banks.height[i]=20+Math.abs(Math.floor(i/5)-2)*20;
const fitted=buildRiverGeometry(banks,params);
assert.ok(fitted.userData.riverNetwork.bankClippedSections>0);
assert.ok(fitted.attributes.riverData.getY(0)<0.002,'bank optical depth must approach zero at the terrain intersection');
assert.ok(Math.abs(fitted.attributes.riverData.getY(2)-1)<1e-6,'center optical depth must equal stage minus terrain');
for(let i=0;i<fitted.attributes.position.count;i++) {
  assert.ok(Math.abs(fitted.attributes.position.getZ(i))<=0.001251,'water must stop at first dry bank');
  assert.ok(Math.abs(fitted.attributes.position.getY(i)-0.02102)<1e-7,'cross-section water level is horizontal');
}
const ridge=structuredClone(model);ridge.riverSegments=[{from:6,to:8}];ridge.height[7]=100;
const saddle=structuredClone(model);saddle.riverSegments=[{from:6,to:12}];saddle.height[7]=100;saddle.height[11]=100;
const saddleGeometry=buildRiverGeometry(saddle,params);
assert.equal(saddleGeometry.userData.riverNetwork.terrainBlockedEdges,0,'a diagonal drainage link must not intersect an artificial triangulation ridge');
assert.ok(saddleGeometry.index.count>0);
saddleGeometry.dispose();
const blocked=buildRiverGeometry(ridge,params);
assert.equal(blocked.userData.riverNetwork.terrainBlockedEdges,1);
assert.equal(blocked.index.count,0,'a conflicting reach must not be draped up an intervening ridge');
const coast=buildRiverGeometry({...model,height:new Float32Array(25).fill(-2)},params);
assert.equal(coast.index.count,0,'submerged river reaches belong to the receiving water surface');
for(const g of [fitted,blocked,coast])g.dispose();
for(const seaLevel of [-10,0,10]){
  const mouth=structuredClone(model);mouth.riverSegments=[{from:11,to:12}];
  for(let i=0;i<25;i++)mouth.height[i]=seaLevel+20-(i%5-1)*40;
  mouth.hydraulics.channelWidthM[12]=0;mouth.hydraulics.channelDepthM[12]=0;mouth.hydraulics.flowVelocity[12]=0;
  const snapshot=structuredClone(mouth);
  const g=buildRiverGeometry(mouth,{...params,seaLevel,verticalScale:2});
  assert.equal(g.userData.riverNetwork.coastalEdges,1);
  assert.equal(g.userData.riverNetwork.terrainBlockedEdges,0);
  let shoreFound=false,faded=false;
  for(let i=0;i<g.attributes.position.count;i++){
    assert.ok(Math.abs(g.attributes.riverMetric.getY(i)-2)<1e-6,'zero-filled sea hydraulics must not pinch a four-metre mouth');
    const x=g.attributes.position.getX(i);
    if(x>=-0.0125+1e-7)assert.ok(Math.abs(g.attributes.position.getY(i)-(seaLevel+0.02)*0.002)<1e-7,'river must join sea level at the shoreline, not at the far sea grid node');
    if(x>=-0.0045+1e-7)assert.equal(g.attributes.riverCoverage.getX(i),0,'river overlay must disappear within two channel widths beyond the shore');
    if(Math.abs(x+0.0125)<1e-7)shoreFound=true;
    if(g.attributes.riverCoverage.getX(i)===0)faded=true;
  }
  assert.ok(shoreFound&&faded,'coastline intersection and receiving-water blend must be explicit');
  assert.deepEqual(mouth,snapshot,'sea boundary reconstruction must not invent scientific hydraulics');
  g.dispose();
  mouth.hydraulics.channelDepthM[11]=0;
  const dryMouth=buildRiverGeometry(mouth,{...params,seaLevel});
  assert.equal(dryMouth.index.count,0,'sea depth must not turn a dry inflow into a flowing river');dryMouth.dispose();
}
const backwater=structuredClone(model);backwater.riverSegments=[{from:6,to:7}];
backwater.hydraulics.channelDepthM[7]=1.1;
backwater.hydraulics.flowVelocity[6]=2;
backwater.hydraulics.flowVelocity[7]=0.5;
const backwaterGeometry=buildRiverGeometry(backwater,params);
assert.equal(backwaterGeometry.userData.riverNetwork.risingWaterSurfaceEdges,1);
assert.equal(backwaterGeometry.userData.riverNetwork.risingHeadEdges,0,'decelerating flow can gain stage while losing total energy');
backwaterGeometry.dispose();
const inclined=structuredClone(model);
for(let i=0;i<25;i++)inclined.height[i]=100-Math.floor(i/5)*10;
const inclinedGeometry=buildRiverGeometry(inclined,params);
assert.equal(inclinedGeometry.userData.riverNetwork.terrainBlockedEdges,0,'trimmed junction mouths must interpolate stage on a planar descending reach');
assert.equal(inclinedGeometry.userData.riverNetwork.junctionPatches,1);
inclinedGeometry.dispose();
const terrain={height:[100],slope:[50],wetnessIndex:[4],surface:{vegetation:[0],imperviousFraction:[0]}};
const wet={...terrain,wetnessIndex:[14]},sealed={...terrain,surface:{imperviousFraction:[1]}};
assert.ok(surfaceDetailSuitability(wet,0).scree<surfaceDetailSuitability(terrain,0).scree);
assert.deepEqual(surfaceDetailSuitability(sealed,0),{rock:0,scree:0});
assert.deepEqual(surfaceDetailSuitability({...terrain,hydraulics:{channelMask:[1],channelDepthM:[1]}},0),{rock:0,scree:0});
assert.ok(terrainSurfaceWeights({...terrain,hydraulics:{depositionRisk:[1]}},params,0)[0]<terrainSurfaceWeights(terrain,params,0)[0]);
assert.deepEqual(model,before,'display reconstruction must leave scientific arrays untouched');
for(const geometry of [mesh,reordered,empty])geometry.dispose();
const {buildModel,createDefaultParams}=await import('../src/geoEngine.js');
const scenario=buildModel({...createDefaultParams(),resolution:32,mapSizeKm:32,landscapeBlockGrid:8,wildlifeMaxAgents:10,riverThreshold:2});
const diagnostics=scenario.stats.hydraulicDiagnostics.normalDepth;
assert.equal(diagnostics.method,'finite-width-rectangular-manning');assert.ok(diagnostics.solvedCells>0);
assert.ok(diagnostics.maximumRelativeResidual<1e-8);assert.equal(diagnostics.depthLimitedCells,0);
for(let i=0;i<scenario.height.length;i++)if(scenario.hydraulics.channelMask[i]){
  const q=scenario.discharge[i]/31557600*2.35;
  const computed=scenario.hydraulics.channelWidthM[i]*scenario.hydraulics.channelDepthM[i]*scenario.hydraulics.flowVelocity[i];
  assert.ok(Math.abs(computed-q)<=Math.max(1e-7,q*3e-7),'stored width/depth/velocity must conserve modeled channel discharge');
}
for(const flowRouting of ['d8','mfd','dinf'])for(const seed of [17,83,291]){
  const p={...createDefaultParams(),resolution:32,mapSizeKm:32,landscapeBlockGrid:8,wildlifeMaxAgents:10,riverThreshold:2,seed,flowRouting};
  const m=buildModel(p),g=buildRiverGeometry(m,p),stats=g.userData.riverNetwork;
  assert.ok(stats.edges>0);
  assert.equal(stats.terrainBlockedEdges,0,`${flowRouting}/${seed}: generated drainage must remain visible`);
  assert.equal(stats.terrainConflictSections,0);
  for(const attribute of Object.values(g.attributes))assert.ok(attribute.array.every(Number.isFinite));
  assert.equal(g.attributes.riverCoverage.count,g.attributes.position.count);
  g.dispose();
}
console.log('Normal-depth inversion, continuity, dry/limited flow, connected river topology and process-conditioned detail tests passed');
