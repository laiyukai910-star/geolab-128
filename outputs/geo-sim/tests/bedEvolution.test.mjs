import assert from "node:assert/strict";
import {evolveBed} from "../src/bedEvolution.js";
import {bedCsvParts} from "../src/bedPanel.js";
import {channelCandidate} from "../src/channelForm.js";
import {createDefaultParams,buildModel,erodeModel,SCENIC_REPRODUCTION_PRESETS} from "../src/geoEngine.js";
import {capturePlan} from "../src/terrainCapture.js";
import {scenicWindow} from "../src/scenicRegions.js";

const field=x=>new Float32Array(25).fill(x);
function bend(){
  const height=field(30),receiver=new Int32Array(25).fill(-1);
  receiver[11]=12;receiver[12]=17;receiver[17]=22;
  height[11]=31;height[12]=30;height[17]=29;height[22]=28;
  height[8]=30.5;height[16]=30.1;
  const channelMask=field(0),channelWidthM=field(0);
  for(const i of [11,12,17]){channelMask[i]=1;channelWidthM[i]=6;}
  return {n:5,cellSizeKm:.01,height,receiver,flowRouting:"d8",discharge:field(1000),
    sortedByHeight:[11,12,17,22],surface:{rootCohesion:field(0)},
    hydraulics:{channelMask,channelWidthM,channelDepthM:field(2),streamPowerWm2:field(90),
      shearStressPa:field(100),depositionRisk:field(0)}};
}
const opts={seaLevel:0,erosionStrength:1};
const stream=bend();
stream.hydraulics.streamPowerWm2[11]=0;
const ledger=evolveBed(stream,opts);
assert.ok(ledger.bankErosionM3>0 && stream.height[8]<30.5);
assert.ok(ledger.exportedM3>0);
const bar=bend();
bar.hydraulics.streamPowerWm2[12]=0;
const trapped=evolveBed(bar,opts);
assert.ok(trapped.barM3>0 && bar.height[16]>30.1);
assert.ok(bar.height[12]>30);
const stable=bend();
stable.surface.rootCohesion.fill(1);
stable.hydraulics.shearStressPa.fill(15);
assert.equal(evolveBed(stable,opts).incisedM3,0);
const dry={flowAccumulation:[100],precipitation:[50],surface:{potentialEvapotranspiration:[1000]},discharge:[100]};
assert.equal(channelCandidate(dry,0,10),false);
assert.equal(channelCandidate(dry,0,10,[1]),true);
dry.discharge[0]=2e6;
assert.equal(channelCandidate(dry,0,10),true);

for(const flowRouting of ["d8","dinf","mfd"]){
  const params={...createDefaultParams(),resolution:64,mapSizeKm:32,riverThreshold:1,wildlifeEnabled:false,flowRouting};
  const m=buildModel(params),original=m.height.slice();
  erodeModel(m,{...params,erosionStrength:0},1);
  assert.deepEqual(m.height,original);
  erodeModel(m,params,3);
  const s=m.bedEvolution;
  assert.equal(s.passes,3);
  assert.ok(s.incisedM3>0&&s.depositedM3>0);
  assert.ok(Math.abs(s.incisedM3+s.bankErosionM3-s.depositedM3-s.exportedM3)<1e-6);
  assert.ok(Math.abs(s.residualM3)<1e-6*s.incisedM3);
  assert.ok(m.height.every(Number.isFinite));
  assert.ok(m.height.some((z,i)=>z!==original[i]));
  assert.ok(Math.abs(m.bedNetM3.reduce((a,b)=>a+b,0)+s.exportedM3)<1e-5*s.incisedM3);
  assert.equal(bedCsvParts(m).join("").trim().split("\n").length,1+m.bedNetM3.filter(Boolean).length);
}
for(const {id} of SCENIC_REPRODUCTION_PRESETS){
  if(id==="none")continue;
  const region=scenicWindow(id);
  assert.ok(region,id);
  const plan=capturePlan(region,512);
  assert.ok(plan.rows*plan.cols<=25);
}
assert.equal(scenicWindow("none"),null);
