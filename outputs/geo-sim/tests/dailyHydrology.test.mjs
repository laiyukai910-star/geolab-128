import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {dailyRowsCsv,dailyMetrics,evaluateDailyFlow,difficultRunInput,dailyInputFromLayers} from "../src/dailyHydrology.js";
import {readLayerFile} from "../src/dataAdapters.js";
import {buildModel,createDefaultParams} from "../src/geoEngine.js";

const date=i=>new Date(Date.UTC(2020,0,1+i)).toISOString().slice(0,10);
function sample(n=200) {
  const dailySeries=Array.from({length:n},(_,i)=>({date:date(i),precipitationMm:i%5?0:26,temperatureC:i<12?-5:12}));
  const samples=dailySeries.map(({date},i)=>({date,dischargeM3s:i%8+1}));
  return {areaKm2:86.4,observedSeries:{samples},metSummaries:[{dailySeries}],validationStart:date(120),warmupDays:10};
}
const run=input=>evaluateDailyFlow(input,true);
test("observations never enter the state; missing gauge dates do not stop the clock",()=>{
  const input=sample(),original=run(input);
  input.observedSeries.samples.splice(60,1);
  input.observedSeries.samples.at(-1).dischargeM3s=100000;
  const altered=run(input);
  assert.equal(original.status,"ready");
  assert.equal(altered.rows[60].status,"missing-observation");
  assert.deepEqual(altered.rows.map(r=>r.simulatedM3s),original.rows.map(r=>r.simulatedM3s));
  assert.equal(original.rows[10].snowMm,78);
  assert.equal(original.rows[59].date,"2020-02-29");
  assert.ok(original.waterBalance.maxDailyResidualMm<1e-10);
  assert.ok(Math.abs(original.rows[38].runoffMm-original.rows[38].simulatedM3s)<1e-10);
  assert.notEqual(altered.metrics.kge,original.metrics.kge);
});
test("missing forcing resets storage; duplicate sources do not double rainfall",()=>{
  const input=sample(),series=input.metSummaries[0].dailySeries;
  series.push({...series[0]},{...series[1],date:"2020-02-30"});
  series[67].precipitationMm=null;
  input.metSummaries.push(structuredClone(input.metSummaries[0]));
  const result=run(input);
  assert.equal(result.rows[0].precipitationMm,26);
  assert.equal(result.qc.invalidForcings,4);
  assert.equal(result.qc.duplicateForcings,2);
  assert.equal(result.qc.gapDays,1);
  assert.equal(result.qc.segments,2);
  assert.equal(result.rows[67].status,"forcing-gap");
  assert.equal(result.rows[77].status,"warmup");
  assert.equal(result.rows[78].status,"paired");
  assert.equal(result.rows[68].soilMm,run({...input,metSummaries:[{dailySeries:series.slice(68,200)}]}).rows[0].soilMm);
  assert.ok(dailyRowsCsv(result.rows).includes("forcing-gap,0,,,"));
});
test("skill is withheld when data, dates, area or variance are insufficient",()=>{
  const data=sample();
  assert.equal(run({...data,areaKm2:null}).status,"missing-drainage-area");
  assert.equal(run({...data,validationStart:"2020-04-31"}).status,"invalid-split");
  assert.equal(run({...data,validationStart:date(190)}).metrics,null);
  data.observedSeries.samples.forEach(r=>r.dischargeM3s=.1);
  assert.equal(run(data).status,"undefined-skill");
  const perfect=dailyMetrics([1,3,2,7].map(q=>({observedM3s:q,simulatedM3s:q})),2);
  assert.deepEqual([perfect.kge,perfect.nse,perfect.skillVsBaseline],[1,1,1]);
  assert.equal(dailyMetrics([{observedM3s:0,simulatedM3s:1}]).kge,null);
});
test("2019 Difficult Run holdout is reproducible, estimated flows excluded",()=>{
  const raw=JSON.parse(readFileSync(new URL("../examples/difficult-run.json",import.meta.url),"utf8"));
  const data=difficultRunInput(raw),r=run(data);
  assert.equal(r.rows.length,1095);
  assert.equal(r.provenance.excludedEstimated,33);
  assert.equal(r.reference.pairedCount,675);
  assert.equal(r.validation.pairedCount,357);
  assert.ok(Math.abs(r.metrics.kge-.21547228)<1e-7);
  assert.ok(Math.abs(r.metrics.nse-.206672875)<1e-7);
  assert.ok(Math.abs(r.metrics.rmseM3s-4.038887456)<1e-7);
  assert.ok(Math.abs(r.metrics.baselineRmseM3s-4.536575448)<1e-7);
  assert.equal(dailyRowsCsv(r.rows).trim().split("\n").length,1096);
});
test("CSV adapters retain complete daily records and integrate the current gauge with model statistics",async()=>{
  const input=sample(5002);
  const csv=(text,role)=>readLayerFile({name:role+".csv",text:async()=>text},role);
  const a=await csv("date,flow_m3s,drainage_area_km2\n"+input.observedSeries.samples.map(r=>[r.date,r.dischargeM3s,86.4].join()).join("\n"),"calibration");
  const b=await csv("date,prcp,tmean\n"+input.metSummaries[0].dailySeries.map(r=>[r.date,r.precipitationMm,r.temperatureC].join()).join("\n"),"met");
  const layers={...a,...b,metSummary:[b.metSummary]};
  const r=run(dailyInputFromLayers(layers));
  assert.equal(r.status,"ready");
  assert.equal(r.rows.length,5002);
  assert.equal(r.forcing.pairedCount,4972);
  const m=buildModel({...createDefaultParams(),resolution:16,externalLayers:layers,wildlifeEnabled:false});
  assert.equal(m.stats.calibration.hydrograph.metrics.kge,r.metrics.kge);
  assert.equal(m.stats.calibration.hydrograph.rows,undefined);
  assert.equal(m.stats.calibration.advisor.parameterSuggestion,null);
  assert.equal(m.stats.calibration.comparison.automaticUpdateAllowed,false);
  const i=m.stats.calibration.outletIndex;
  assert.notEqual(i,null);
  assert.equal(m.flowDivergence[i],0);
  assert.equal(m.stats.calibration.simulatedOutletAnnualM3,m.discharge[i]);
  assert.equal(m.stats.calibration.drainageArea.modelOutletCatchmentKm2,m.flowAccumulation[i]);
  await assert.rejects(csv("date,flow_m3s,station_id\n2020-01-01,3,A\n2020-01-02,4,B","calibration"),/Multiple gauges/);
});

test("null metadata cannot grant a perfect match or a scalar calibration",()=>{
  const calibration={observedDischargeM3s:1,drainageAreaKm2:null,siteLatitude:null,siteLongitude:null};
  const m=buildModel({...createDefaultParams(),resolution:24,externalLayers:{calibration},wildlifeEnabled:false});
  const c=m.stats.calibration;
  assert.equal(c.drainageArea.comparability,"missing-gage-area");
  assert.equal(c.gageLocation.status,"missing-site-location");
  assert.equal(c.comparison.automaticUpdateAllowed,false);
  assert.equal(c.advisor.parameterSuggestion,null);
});
