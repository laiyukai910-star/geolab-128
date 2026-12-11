import assert from 'node:assert/strict';
import {auditRoutingNetwork} from '../src/routingAudit.js';
import {buildModel,createDefaultParams} from '../src/geoEngine.js';
function fixture(){
  return {n:2,cellSizeKm:1,cellSupportAreaKm2:1,flowRouting:'d8',height:new Float32Array(4).fill(10),
    filledHeight:new Float32Array([4,3,2,1]),receiver:new Int32Array([1,3,3,-1]),flowAccumulation:new Float64Array([1,2,1,4])};
}
const good=auditRoutingNetwork(fixture());
assert.equal(good.topologyStatus,'pass');assert.equal(good.areaStatus,'pass');
assert.equal(good.outletResidualKm2,0);
{
  const m=fixture();m.flowAccumulation[3]=5;
  const r=auditRoutingNetwork(m);
  assert.equal(r.areaStatus,'fail','an inflated outlet must not pass merely because it exceeds upstream area');
  assert.equal(r.failedAreaCellCount,1);assert.equal(r.examples[0].index,3);
}
{
  const m=fixture();m.receiver.set([1,0,3,-1]);m.filledHeight.fill(1);
  const r=auditRoutingNetwork(m);
  assert.equal(r.reason,'directed-cycle');assert.equal(r.topologyStatus,'fail');
  assert.equal(r.unresolvedNodeCount,2);
}
{
  const m=fixture();m.height[3]=-1;
  // Sea cells receive area but do not add a local terrestrial source in the JS solver.
  m.flowAccumulation[3]=3;
  const r=auditRoutingNetwork(m);
  assert.equal(r.sourceAreaKm2,3);assert.equal(r.areaStatus,'pass');
}
{
  const m=fixture();m.height[3]=-1;m.rustAuthoritative={status:'applied'};
  m.rustFlowTargets={offsets:new Uint32Array([0,1,2,3,3]),indices:new Uint32Array([1,3,3]),fractions:new Float32Array([1,1,1])};
  const r=auditRoutingNetwork(m);
  assert.equal(r.sourceAreaKm2,4);assert.equal(r.areaConvention,'all-grid-cell-support');assert.equal(r.areaStatus,'pass');
  m.rustFlowTargets.indices[0]=999;
  assert.equal(auditRoutingNetwork(m).topologyStatus,'fail');
}
{
  const m=fixture();delete m.cellSupportAreaKm2;
  assert.equal(auditRoutingNetwork(m).areaStatus,'not-evaluated');
}
{
  const r=auditRoutingNetwork({n:513,height:new Float32Array(513*513)});
  assert.equal(r.topologyStatus,'not-evaluated');assert.equal(r.reason,'full-network-check-size-limit');
}
for(const flowRouting of ['d8','dinf','mfd']){
  const p={...createDefaultParams(),resolution:64,mapSizeKm:128,flowRouting,landscapeBlockGrid:12,wildlifeMaxAgents:60};
  const m=buildModel(p),r=m.physicalCoupling.routingNetwork;
  assert.equal(r.topologyStatus,'pass',flowRouting);
  assert.equal(r.areaStatus,'pass',`${flowRouting}: ${JSON.stringify(r.examples)}`);
  if(flowRouting==='dinf'){
    const tiny=Array.from(m.dInfinitySecondaryFraction).filter(f=>f>0&&f<=0.001);
    assert.ok(tiny.length>0,'fixture must exercise formerly discarded branches');
    assert.ok(Math.abs(r.outletResidualKm2)<0.001,'tiny branch contributions must reach outlets');
  }
}
console.log('Full routing checks: acyclicity, inflated area, ocean support conventions, authoritative edges, bounded coverage and tiny D-infinity branches passed');
