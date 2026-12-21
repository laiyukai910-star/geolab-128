const MAX_AUDIT_CELLS = 262144;
const AREA_ABSOLUTE_TOLERANCE_KM2 = 1e-7;
const AREA_RELATIVE_TOLERANCE = 2e-6;

// Mirrors the active solver's routing representation, not a second terrain model.
export function routesAt(model, index, authoritative) {
  if (authoritative) {
    const t = model.rustFlowTargets, start = t?.offsets?.[index], end = t?.offsets?.[index + 1];
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start
      || end - start > 8 || end > (t?.indices?.length ?? -1)) return null;
    return Array.from({length:end-start},(_,k)=>({receiver:t.indices[start+k],fraction:t.fractions?.[start+k]}));
  }
  if (model.flowRouting === 'mfd') {
    const n=model.n, x=index%n, y=Math.floor(index/n), routes=[];
    let sum=0;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      if((!dx&&!dy)||x+dx<0||x+dx>=n||y+dy<0||y+dy>=n)continue;
      const receiver=(y+dy)*n+x+dx, drop=model.filledHeight[index]-model.filledHeight[receiver];
      if(drop<=0)continue;
      const weight=Math.pow(drop/Math.max(1,Math.hypot(dx,dy)*model.cellSizeKm*1000),1.1);
      routes.push({receiver,weight});sum+=weight;
    }
    if(routes.length)return routes.map(r=>({receiver:r.receiver,fraction:r.weight/sum}));
  } else if (model.flowRouting === 'dinf' && model.dInfinityReceiver?.[index] >= 0) {
    const a=model.dInfinityPrimaryFraction?.[index], b=model.dInfinitySecondaryFraction?.[index];
    if(!Number.isFinite(a)||!Number.isFinite(b)||a<0||b<0||Math.abs(a+b-1)>1e-6)return null;
    return [{receiver:model.dInfinityReceiver[index],fraction:a},
      {receiver:model.dInfinitySecondaryReceiver?.[index],fraction:b}].filter(r=>r.fraction>0);
  }
  const receiver=model.receiver?.[index];
  return receiver === -1 ? [] : [{receiver,fraction:1}];
}

export function auditRoutingNetwork(model, seaLevel=0) {
  const count=model.height?.length ?? 0;
  const base={method:'directed-graph-and-contributing-area-ledger',totalCellCount:count,
    topologyStatus:'not-evaluated',areaStatus:'not-evaluated',volumeStatus:'not-evaluated',
    tolerances:{absoluteKm2:AREA_ABSOLUTE_TOLERANCE_KM2,relative:AREA_RELATIVE_TOLERANCE,outletRelative:1e-5}};
  if(count>MAX_AUDIT_CELLS)return {...base,reason:'full-network-check-size-limit',maximumCellCount:MAX_AUDIT_CELLS};
  if(!count || !Number.isInteger(model.n) || model.n*model.n!==count)return {...base,topologyStatus:'fail',reason:'invalid-grid-shape'};
  const authoritative=model.rustAuthoritative?.status==='applied';
  if(authoritative){
    const t=model.rustFlowTargets;
    if(t?.offsets?.length!==count+1 || t?.offsets?.[0]!==0 || t?.offsets?.[count]!==t?.indices?.length
      || t?.indices?.length!==t?.fractions?.length)return {...base,topologyStatus:'fail',reason:'invalid-authoritative-graph'};
  }
  const targets=new Int32Array(count*8), degree=new Uint8Array(count), indegree=new Uint8Array(count);
  const incoming=new Float64Array(count), queue=new Uint32Array(count);
  // Replay volume independently of contributing area: a correct graph can carry incorrect fluxes.
  const scale=authoritative ? 1 : (model.hydroBudget?.dischargeScale ?? 1);
  const baseflowDepth=authoritative ? model.hydroBudget?.groundwaterBaseflowMm : null;
  const checkWater=model.discharge?.length===count && model.localRunoffAnnualM3?.length===count &&
    model.retainedFlowAnnualM3?.length===count && Number.isFinite(scale) && scale>=0;
  const incomingWater=checkWater ? new Float64Array(count) : null;
  const failures=[];
  let invalidEdges=0, edges=0, landCells=0;
  const invalid=(index,reason)=>{invalidEdges++;if(failures.length<8)failures.push({index,reason});};
  for(let i=0;i<count;i++){
    if(!Number.isFinite(model.height[i]) || !Number.isFinite(model.filledHeight?.[i])) {invalid(i,'nonfinite-elevation');continue;}
    const land=model.height[i]>seaLevel;
    if(land)landCells++;
    if(!authoritative&&!land)continue;
    const routes=routesAt(model,i,authoritative);
    if(!routes){invalid(i,'invalid-routing-partition');continue;}
    let sum=0;
    for(const route of routes){
      const r=route.receiver, f=route.fraction;
      if(!Number.isInteger(r)||r<0||r>=count||r===i||!Number.isFinite(f)||f<=0||f>1
        ||Math.abs(r%model.n-i%model.n)>1||Math.abs(Math.floor(r/model.n)-Math.floor(i/model.n))>1){invalid(i,'invalid-edge');continue;}
      if(targets.subarray(i*8,i*8+degree[i]).includes(r)){invalid(i,'duplicate-edge');continue;}
      targets[i*8+degree[i]++]=r;indegree[r]++;edges++;
      incoming[r]+=model.flowAccumulation?.[i]*f;sum+=f;
      if(checkWater) incomingWater[r]+=model.discharge[i]*f;
    }
    if(routes.length&&Math.abs(sum-1)>1e-6)invalid(i,'partition-sum');
  }
  if(invalidEdges)return {...base,topologyStatus:'fail',reason:'invalid-network',invalidEdgeCount:invalidEdges,examples:failures};
  let tail=0,head=0;
  for(let i=0;i<count;i++)if(!indegree[i])queue[tail++]=i;
  while(head<tail){const i=queue[head++];for(let k=0;k<degree[i];k++){const r=targets[i*8+k];if(--indegree[r]===0)queue[tail++]=r;}}
  if(tail!==count){
    for(let i=0;i<count&&failures.length<8;i++)if(indegree[i])failures.push({index:i,reason:'cycle-or-downstream-blocked'});
    return {...base,topologyStatus:'fail',reason:'directed-cycle',unresolvedNodeCount:count-tail,edgeCount:edges,examples:failures};
  }
  const result={...base,topologyStatus:'pass',edgeCount:edges,visitedCellCount:tail,unresolvedNodeCount:0,
    areaConvention:authoritative?'all-grid-cell-support':'land-cell-support'};
  if(checkWater){
    let generated=0, retained=0, baseflow=0, delivered=0, maxError=0, failed=0;
    const examples=[];
    for(let i=0;i<count;i++){
      const local=model.localRunoffAnnualM3[i], held=model.retainedFlowAnnualM3[i], actual=model.discharge[i];
      // Rust routes delayed groundwater release separately. Recharge is a transfer into
      // storage, not this year's release; never infer release from the discharge under test.
      const release=authoritative ? baseflowDepth?.[i]*model.cellSupportAreaKm2*1000 : 0;
      const expected=incomingWater[i]+(local-held)*scale+release;
      const error=Math.abs(actual-expected);
      if(!Number.isFinite(error)||actual<0||local<0||held<0||held>local||release<0||
          error>0.001+2e-6*Math.max(actual,expected)){
        failed++;
        if(examples.length<8)examples.push({index:i,expectedM3:expected,actualM3:actual});
      }
      if(Number.isFinite(error))maxError=Math.max(maxError,error);
      generated+=local;retained+=held;baseflow+=release;
      if(!degree[i])delivered+=actual;
    }
    const source=(generated-retained)*scale+baseflow, residual=delivered-source;
    result.volumeStatus=!failed&&Number.isFinite(residual)&&Math.abs(residual)<=0.001+1e-5*source?'pass':'fail';
    result.volume={generatedM3:generated,retainedM3:retained,baseflowM3:baseflow,dischargeScale:scale,
      calibrationAdjustmentM3:(generated-retained)*(scale-1),sourceM3:source,
      terminalDeliveryM3:delivered,residualM3:residual,maximumAbsoluteResidualM3:maxError,
      failedCellCount:failed,examples,absoluteToleranceM3:0.001,relativeTolerance:2e-6,outletRelativeTolerance:1e-5};
  }
  const cellArea=model.cellSupportAreaKm2;
  if(!Number.isFinite(cellArea)||cellArea<=0)return {...result,reason:'cell-support-area-unavailable'};
  let maximumResidual=0,totalResidual=0,areaFailures=0,outletArea=0,outlets=0,finiteResidualCount=0;
  for(let i=0;i<count;i++){
    const local=(authoritative||model.height[i]>seaLevel)?cellArea:0;
    const expected=local+incoming[i], actual=model.flowAccumulation?.[i];
    const residual=actual-expected;
    if(!Number.isFinite(actual)||actual<0||!Number.isFinite(expected)
      ||Math.abs(residual)>AREA_ABSOLUTE_TOLERANCE_KM2+AREA_RELATIVE_TOLERANCE*Math.max(Math.abs(expected),Math.abs(actual))){
      areaFailures++;if(failures.length<8)failures.push({index:i,reason:'contributing-area-ledger',actualKm2:Number.isFinite(actual)?actual:null,expectedKm2:Number.isFinite(expected)?expected:null});
    }
    if(Number.isFinite(residual)){finiteResidualCount++;maximumResidual=Math.max(maximumResidual,Math.abs(residual));totalResidual+=Math.abs(residual);}
    if(!degree[i]){outlets++;outletArea+=actual;}
  }
  const sourceArea=(authoritative?count:landCells)*cellArea;
  const outletResidual=outletArea-sourceArea;
  const outletPass=Number.isFinite(outletResidual)&&Math.abs(outletResidual)<=AREA_ABSOLUTE_TOLERANCE_KM2+sourceArea*1e-5;
  return {...result,areaStatus:areaFailures||!outletPass?'fail':'pass',failedAreaCellCount:areaFailures,
    finiteResidualCellCount:finiteResidualCount,
    maximumAbsoluteResidualKm2:finiteResidualCount?maximumResidual:null,
    meanAbsoluteResidualKm2:finiteResidualCount?totalResidual/finiteResidualCount:null,
    sourceAreaKm2:sourceArea,outletAreaKm2:Number.isFinite(outletArea)?outletArea:null,
    outletResidualKm2:Number.isFinite(outletResidual)?outletResidual:null,outletCount:outlets,examples:failures};
}
