import assert from 'node:assert/strict';
import {buildPhysicalCouplingState,makePhysicalCouplingCSV} from '../src/physicalCoupling.js';
import {buildModel,createDefaultParams} from '../src/geoEngine.js';

function fixture(n=3) {
  const values=v=>new Float32Array(n*n).fill(v);
  return {n,height:values(10),filledHeight:values(10),flowAccumulation:values(1),
    receiver:new Int32Array(n*n).fill(-1),precipitation:values(100),
    stats:{rasterAreaClosurePct:100},
    surface:{actualEvapotranspiration:values(40),potentialEvapotranspiration:values(60),netRadiationMjM2Day:values(10)},
    hydroBudget:{allocatedDemandMm:values(0),localRunoffDepthMm:values(30),groundwaterRechargeMm:values(20),
      soilStorageChangeMm:values(10),waterBudgetResidualMm:values(0)}};
}
const gate=(s,id)=>s.gates.find(g=>g.id===id);
const evaluate=m=>buildPhysicalCouplingState(m,{seaLevel:0});
const baseline=evaluate(fixture());
assert.equal(gate(baseline,'water-mass-closure').status,'pass');
assert.equal(gate(baseline,'downslope-routing').status,'not-evaluated');
assert.equal(gate(baseline,'wildlife-capacity').status,'not-evaluated');
assert.equal(baseline.evidence.coverageFraction,1);
{
  const m=fixture();m.wildlife={populations:[{populationEstimate:105,carryingCapacity:100}]};
  assert.equal(gate(evaluate(m),'wildlife-capacity').status,'review','finite ecological overshoot is not numerical corruption');
  m.wildlife.populations[0].populationEstimate=NaN;
  assert.equal(gate(evaluate(m),'numerical-data-integrity').status,'fail');
}

for(const value of [NaN,Infinity,-1]) {
  const m=fixture();m.precipitation[4]=value;
  const result=evaluate(m);
  assert.equal(gate(result,'numerical-data-integrity').status,'fail');
  assert.equal(gate(result,'water-mass-closure').status,'fail');
  assert.equal(result.summary.interpretationClass,'review-required');
  assert.equal(result.evidence.invalidFields.precipitation,1);
  assert.equal(result.evidence.validWaterSampleCount,8);
}
{
  const m=fixture();delete m.surface.actualEvapotranspiration;
  const s=evaluate(m);
  assert.equal(s.evidence.validWaterSampleCount,0);
  assert.equal(s.diagnostics.meanAbsoluteRecomputedWaterResidualMm,null);
  assert.equal(gate(s,'numerical-data-integrity').status,'fail');
  assert.ok(makePhysicalCouplingCSV(s).includes('actualEvapotranspiration.length'));
}
{
  const m=fixture();m.hydroBudget.soilStorageChangeMm.fill(-10);m.hydroBudget.localRunoffDepthMm.fill(50);
  const s=evaluate(m);
  assert.equal(gate(s,'water-mass-closure').status,'pass','signed storage depletion must balance');
  assert.equal(gate(s,'numerical-data-integrity').status,'pass');
}
{
  const m=fixture(32);m.hydroBudget.localRunoffDepthMm[100]+=5;
  const s=evaluate(m);
  assert.equal(gate(s,'water-mass-closure').status,'fail','a local defect must not be hidden by a high mean score');
  assert.equal(s.evidence.waterClosureFailureCount,1);
  assert.equal(s.diagnostics.maximumAbsoluteRecomputedWaterResidualMm,5);
}
function splitFixture(){
  const m=fixture();m.flowRouting='dinf';
  m.dInfinityReceiver=new Int32Array(9).fill(-1);m.dInfinitySecondaryReceiver=new Int32Array(9).fill(-1);
  m.dInfinityPrimaryFraction=new Float32Array(9);m.dInfinitySecondaryFraction=new Float32Array(9);
  m.dInfinityReceiver[4]=5;m.dInfinitySecondaryReceiver[4]=7;
  m.dInfinityPrimaryFraction[4]=0.6;m.dInfinitySecondaryFraction[4]=0.4;
  m.filledHeight[5]=9;m.filledHeight[7]=8;
  m.flowAccumulation[4]=100;m.flowAccumulation[5]=60;m.flowAccumulation[7]=40;
  return m;
}
assert.equal(gate(evaluate(splitFixture()),'accumulation-continuity').status,'pass');
{
  const m=splitFixture();m.filledHeight[7]=11;
  assert.equal(gate(evaluate(m),'downslope-routing').status,'fail','secondary uphill edge must be checked');
}
{
  const m=splitFixture();m.flowAccumulation[7]=1;
  assert.equal(gate(evaluate(m),'accumulation-continuity').status,'fail','secondary allocated area must be checked');
}
for(const receiver of [99,4,0.5]){
  const m=splitFixture();m.dInfinitySecondaryReceiver=new Float32Array(m.dInfinitySecondaryReceiver);m.dInfinitySecondaryReceiver[4]=receiver;
  assert.equal(gate(evaluate(m),'numerical-data-integrity').status,'fail');
}
{
  const m=splitFixture();m.dInfinitySecondaryFraction[4]=0.7;
  assert.equal(gate(evaluate(m),'numerical-data-integrity').status,'fail','fractions must sum to one');
}
{
  const m=fixture(513);m.height.fill(-10);
  const s=evaluate(m);
  assert.equal(s.evidence.scope,'systematic-grid-sample');
  assert.equal(s.evidence.sampledCellCount,Math.ceil(513*513/2));
  assert.equal(gate(s,'water-mass-closure').status,'not-evaluated');
  assert.equal(s.summary.interpretationClass,'review-required');
}
for(const flowRouting of ['d8','dinf','mfd']){
  const m=buildModel({...createDefaultParams(),resolution:32,mapSizeKm:32,flowRouting,landscapeBlockGrid:8,wildlifeMaxAgents:10});
  assert.equal(gate(m.physicalCoupling,'numerical-data-integrity').status,'pass',`${flowRouting} generated data`);
  assert.equal(gate(m.physicalCoupling,'downslope-routing').status,'pass',`${flowRouting} generated routing`);
  assert.equal(gate(m.physicalCoupling,'accumulation-continuity').status,'pass',`${flowRouting} generated area`);
}
{
  const m=splitFixture();m.flowRouting='mfd';m.rustAuthoritative={status:'applied'};
  m.rustFlowTargets={offsets:new Uint32Array([0,0,0,0,0,2,2,2,2,2]),indices:new Uint32Array([5,7]),fractions:new Float32Array([0.6,0.4])};
  const s=evaluate(m);
  assert.equal(s.evidence.routingSource,'rust-authoritative-csr');
  assert.equal(s.evidence.routingEdgeCount,2,'must not reconstruct extra MFD edges');
  assert.equal(gate(s,'accumulation-continuity').status,'pass');
  m.rustFlowTargets.fractions[1]=0.8;
  assert.equal(gate(evaluate(m),'numerical-data-integrity').status,'fail');
  delete m.rustFlowTargets.fractions;
  assert.equal(gate(evaluate(m),'numerical-data-integrity').status,'fail','truncated graph must report invalid evidence instead of crashing');
}
{
  const m=fixture();m.stats.waterBudget={};
  assert.equal(evaluate(m).waterPartition.residualPctOfInput,null,'absent aggregate residual is unknown, not zero');
}
console.log('Evidence checks: missing/nonfinite/negative inputs, signed storage, local defects, both D-infinity branches, sampling and three generated routing modes passed');
