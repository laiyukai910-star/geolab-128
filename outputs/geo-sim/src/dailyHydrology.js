const DAY = 86400000;
const dateOf = day => new Date(day*DAY).toISOString().slice(0,10);
function dayOf(value) {
  const date = /^(\d{4}-\d\d-\d\d)(?:$|T\d\d:\d\d)/.exec(String(value))?.[1];
  const day = date ? Date.parse(date+"T00:00:00Z")/DAY : NaN;
  return Number.isInteger(day) && dateOf(day)===date ? day : null;
}
const numeric = v => typeof v==="number" || (typeof v==="string" && v.trim()) ? Number(v) : NaN;
const mean = (rows,get) => rows.length ? rows.reduce((sum,r)=>sum+get(r),0)/rows.length : null;

export function difficultRunInput({metadata,rows}) {
  const dailySeries=[], samples=[];
  for (const [date,precipitationMm,min,max,cfs,flags,trace] of rows) {
    dailySeries.push({date,precipitationMm,temperatureC:min==null||max==null?null:(min+max)/2,trace});
    if (cfs!=null && flags==="A") samples.push({date,dischargeM3s:cfs*0.028316846592});
  }
  return {observedSeries:{samples},metSummaries:[{dailySeries}],areaKm2:metadata.areaSqMi*2.589988110336,
    validationStart:metadata.validationStart, provenance:{...metadata,excludedEstimated:rows.filter(r=>r[5].includes("e")).length,
      traceDays:dailySeries.filter(r=>r.trace).length}};
}

export function dailyInputFromLayers(layers={}) {
  const gauge=layers?.calibration;
  return {observedSeries:gauge?.observedSeries,metSummaries:layers?.metSummary,
    areaKm2:gauge?.contributingDrainageAreaKm2>0 ? gauge.contributingDrainageAreaKm2 : gauge?.drainageAreaKm2,
    provenance:{site:gauge?.siteCode, name:gauge?.siteName, observations:gauge?.observedSeries?.sourceName,
      weather:[layers?.metSummary].flat().map(s=>s?.sourceName).filter(Boolean)}};
}

// Reject conflicting duplicates within a station. Between forcings each source has one vote per day.
function collect(input,qc) {
  const observed=new Map(), met=new Map(), sites=new Set();
  for (const site of input.observedSeries?.sites||[]) if (site.siteCode) sites.add(site.siteCode);
  for (const r of input.observedSeries?.samples||[]) {
    if (r.siteCode) sites.add(r.siteCode);
    const day=dayOf(r.date), q=numeric(r.dischargeM3s ?? r.flowM3s ?? r.value);
    if (day==null || !Number.isFinite(q) || q<0) { qc.invalidObservations++; continue; }
    if (observed.has(day)) {
      qc.duplicateObservations++;
      if (observed.get(day)!==q) observed.set(day,null);
    } else observed.set(day,q);
  }
  for (const source of [input.metSummaries].flat()) {
    const local=new Map();
    for (const r of source?.dailySeries||[]) {
      const day=dayOf(r.date), p=numeric(r.precipitationMm), t=numeric(r.temperatureC);
      if (day==null || !Number.isFinite(p) || p<0 || !(t>=-100 && t<=65)) { qc.invalidForcings++; continue; }
      if (local.has(day)) {
        qc.duplicateForcings++;
        if (local.get(day)?.p!==p || local.get(day)?.t!==t) local.set(day,null);
      } else local.set(day,{p,t});
    }
    for (const [day,row] of local) {
      if (!row) continue;
      const f=met.get(day) || {p:0,t:0,n:0};
      f.p+=row.p; f.t+=row.t; f.n++;
      met.set(day,f);
    }
  }
  for (const f of met.values()) {
    if (f.n>1) qc.multiSourceDays++;
    f.p/=f.n; f.t/=f.n;
  }
  return {met,observed,mixed:sites.size>1 || input.observedSeries?.sites?.length>1};
}

// A fixed, lumped diagnostic model. No gauge values, fitted means or future inputs enter this step.
const modelParameters=Object.freeze({capacityMm:150,initialSoilMm:75,meltMmPerC:3,etMmPerC:.15,
  quickTimeDays:1.25,baseTimeDays:32,percolationFraction:.025});
function step(s,p,t,area) {
  const c=modelParameters;
  const prior=s.snow+s.soil+s.quick+s.base;
  const snowfall=t<=0?p:0;
  s.snow+=snowfall;
  const melt=Math.min(s.snow,c.meltMmPerC*Math.max(0,t));
  s.snow-=melt;
  const liquid=p-snowfall+melt;
  const quick=Math.max(liquid*(s.soil/c.capacityMm)**3,liquid+s.soil-c.capacityMm);
  s.soil+=liquid-quick;
  const et=Math.min(s.soil,c.etMmPerC*Math.max(0,t+3)*Math.min(1,2*s.soil/c.capacityMm));
  s.soil-=et;
  const drainage=c.percolationFraction*s.soil**2/c.capacityMm;
  s.soil-=drainage;
  s.base+=drainage;
  s.quick+=quick;
  const base=s.base*(-Math.expm1(-1/c.baseTimeDays)), fast=s.quick*(-Math.expm1(-1/c.quickTimeDays));
  s.base-=base;
  s.quick-=fast;
  const runoffMm=base+fast, storageMm=s.snow+s.soil+s.quick+s.base;
  return {precipitationMm:p,temperatureC:t,snowMm:s.snow,soilMm:s.soil,etMm:et,runoffMm,storageMm,
    deltaStorageMm:storageMm-prior,residualMm:p-et-runoffMm-(storageMm-prior),simulatedM3s:runoffMm*area*1000/86400};
}

export function dailyMetrics(rows,baseline=null) {
  const pairs=rows.filter(r=>Number.isFinite(r.observedM3s)&&Number.isFinite(r.simulatedM3s));
  const n=pairs.length;
  if (!n) return null;
  const x=mean(pairs,r=>r.observedM3s), y=mean(pairs,r=>r.simulatedM3s);
  let xx=0,yy=0,xy=0,sse=0,abs=0,reference=0;
  let xVaries=false,yVaries=false;
  for (const {observedM3s:o,simulatedM3s:s} of pairs) {
    xVaries ||= o!==pairs[0].observedM3s;
    yVaries ||= s!==pairs[0].simulatedM3s;
    xx+=(o-x)**2; yy+=(s-y)**2; xy+=(s-y)*(o-x);
    sse+=(s-o)**2; abs+=Math.abs(s-o);
    if (Number.isFinite(baseline)) reference+=(o-baseline)**2;
  }
  const r=xVaries && yVaries && xx*yy>0 ? Math.max(-1,Math.min(1,xy/Math.sqrt(xx*yy))) : null;
  const alpha=xVaries && xx>0 ? Math.sqrt(yy/xx) : null, beta=x>0 ? y/x : null;
  const rmse=Math.sqrt(sse/n);
  return {pairedCount:n,meanObservedM3s:x,meanSimulatedM3s:y,biasPct:x>0?100*(y-x)/x:null,
    rmseM3s:rmse,rmsePctOfMean:x>0?100*rmse/x:null,maeM3s:abs/n,correlation:r,variabilityRatio:alpha,biasRatio:beta,
    kge:r==null || beta==null ? null : 1-Math.hypot(r-1,alpha-1,beta-1),nse:xVaries&&xx>0?1-sse/xx:null,
    baselineM3s:baseline,baselineRmseM3s:baseline==null?null:Math.sqrt(reference/n),
    skillVsBaseline:reference>0?1-sse/reference:null};
}

export function evaluateDailyFlow(input={},includeSeries=false) {
  const area=numeric(input.areaKm2), warmup=input.warmupDays??30;
  const qc={invalidObservations:0,invalidForcings:0,duplicateObservations:0,duplicateForcings:0,
    multiSourceDays:0,gapDays:0,segments:0,warmupDays:0};
  const report={method:"lumped-daily-v1",parameters:modelParameters,areaKm2:area,warmupDays:warmup,
    provenance:input.provenance,qc,warnings:[],metrics:null};
  const stop=status=>({...report,status});
  if (!Number.isInteger(warmup) || warmup<0 || warmup>3650) return stop("invalid-warmup");
  const {met,observed,mixed}=collect(input,qc);
  if (mixed) return stop("multiple-stations");
  if (!observed.size) return stop("insufficient-observed-series");
  if (!(area>0 && Number.isFinite(area))) return stop("missing-drainage-area");
  if (!met.size) return stop("missing-daily-forcing");
  const dates=Array.from(met.keys()).sort((a,b)=>a-b);
  const first=dates[0],last=dates.at(-1),days=last-first+1;
  if (days>73050) return stop("invalid-date-range");
  const split=input.validationStart ? dayOf(input.validationStart) : first+Math.floor(days*.7);
  report.period={startDate:dateOf(first),endDate:dateOf(last),days,validationStart:split==null?null:dateOf(split)};
  if (split==null || split<=first || split>last) return stop("invalid-split");
  const rows=[],train=[],test=[];
  const budget={precipitationMm:0,etMm:0,runoffMm:0,deltaStorageMm:0,residualMm:0,maxDailyResidualMm:0};
  let state=null,age=0;
  for (let day=first;day<=last;day++) {
    const f=met.get(day),obs=observed.get(day)??null;
    const row={date:dateOf(day),period:day<split?"reference":"holdout",observedM3s:obs,sources:f?.n??0};
    if (!f) {
      state=null; qc.gapDays++; row.status="forcing-gap";
    } else {
      if (!state) {
        state={snow:0,soil:modelParameters.initialSoilMm,base:0,quick:0};
        qc.segments++; age=0;
      }
      Object.assign(row,step(state,f.p,f.t,area));
      for (const k of ["precipitationMm","etMm","runoffMm","deltaStorageMm","residualMm"]) budget[k]+=row[k];
      budget.maxDailyResidualMm=Math.max(budget.maxDailyResidualMm,Math.abs(row.residualMm));
      if (age++<warmup) { qc.warmupDays++; row.status="warmup"; }
      else if (obs==null) row.status="missing-observation";
      else {
        row.status="paired";
        row.errorM3s=row.simulatedM3s-obs;
        (day<split ? train : test).push(row);
      }
    }
    rows.push(row);
  }
  function period(pairs,start,end,baseline) {
    const totalDays=end-start+1;
    return {startDate:dateOf(start),endDate:dateOf(end),totalDays,pairedCount:pairs.length,
      coverage:totalDays>0 ? pairs.length/totalDays : 0, metrics:dailyMetrics(pairs,baseline)};
  }
  report.reference=period(train,first,split-1,null);
  report.validation=period(test,split,last,report.reference.metrics?.meanObservedM3s??null);
  report.forcing={recordCount:met.size,pairedCount:train.length+test.length};
  report.waterBalance=budget;
  if (includeSeries) report.rows=rows;
  report.samplePreview=rows.slice(0,12);
  if (qc.gapDays) report.warnings.push("State restarted after missing forcing; segment balances exclude the reset.");
  if (!train.length && !test.length) return stop("no-overlap");
  if ([report.reference,report.validation].some(p=>p.pairedCount<30 || p.coverage<.8)) return stop("sparse-record");
  const skill=report.validation.metrics;
  if (![skill.kge,skill.nse,skill.skillVsBaseline].every(Number.isFinite)) return stop("undefined-skill");
  if (skill.skillVsBaseline<=0) report.warnings.push("Held-out squared error does not improve on the reference-period mean.");
  report.metrics=skill;
  return stop("ready");
}

export function dailyRowsCsv(rows) {
  const columns=["date","period","status","sources","precipitationMm","temperatureC","snowMm","soilMm",
    "etMm","runoffMm","storageMm","deltaStorageMm","residualMm","simulatedM3s","observedM3s","errorM3s"];
  return [columns.join(","),...rows.map(row=>columns.map(k=>row[k]??"").join(","))].join("\r\n")+"\r\n";
}
