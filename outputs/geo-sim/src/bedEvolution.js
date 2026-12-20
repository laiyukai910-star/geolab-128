import {nodeAreaFactor} from "./continuousGrid.js";
import {routesAt} from "./routingAudit.js";

const clamp01 = x => Math.max(0, Math.min(1, x));
const receiver = (m,i) => m.flowRouting==="dinf" && m.dInfinityReceiver[i]>=0 ?
  m.dInfinityReceiver[i] : m.receiver[i];

export function bedLedger(){
  return {passes:0,incisedM3:0,bankErosionM3:0,depositedM3:0,barM3:0,
    exportedM3:0,slopeTransferM3:0,residualM3:0,storedChangeM3:0,pendingChangeM3:0};
}

// Bulk sediment volumes at constant packing. One pass is an experiment, not a time unit.
export function evolveBed(model, params, ledger=bedLedger()){
  const {n,height:z,hydraulics:h,surface,sortedByHeight:order}=model;
  const dx=model.cellSizeKm*1000, sea=Number(params.seaLevel);
  const gain=Math.min(1.4,Math.max(0,Number(params.erosionStrength??.62)));
  if(!Number.isFinite(gain+sea+dx)||dx<=0)throw new RangeError("Invalid erosion settings");
  if(!gain)return ledger;
  const area=i=>nodeAreaFactor(i,n)*dx*dx;
  const roots=i=>clamp01(surface?.rootCohesion?.[i]??0);
  const load=new Float64Array(z.length), delta=new Float64Array(z.length);
  const upstream=new Int32Array(z.length).fill(-1);
  const authoritative=model.rustAuthoritative?.status==="applied";
  const open=i=>i<n||i>=z.length-n||i%n===0||i%n===n-1;
  let cut=0,banks=0,fill=0,bars=0,out=0,creep=0;
  for(const i of order){
    if(!h.channelMask[i]||!h.channelWidthM[i])continue;
    const j=receiver(model,i);
    if(j>=0 && (upstream[j]<0 || model.discharge[i]>model.discharge[upstream[j]]))upstream[j]=i;
  }
  for(const i of order){
    const j=receiver(model,i), incoming=load[i];
    if(z[i]<=sea || (j<0 && open(i))){
      out+=incoming;
      continue;
    }
    const width=h.channelWidthM[i], depth=h.channelDepthM[i];
    if(!incoming && !width)continue;
    const drop=j<0?0:Math.max(0,z[i]-Math.max(sea,z[j]));
    const reach=j<0?dx:dx*Math.hypot(j%n-i%n,Math.floor(j/n)-Math.floor(i/n));
    const footprint=Math.min(area(i),width*reach);
    const energy=h.streamPowerWm2[i], shear=h.shearStressPa[i];
    const resistance=7.5+36*roots(i)+11*(surface?.vegetation?.[i]??0)+7*(surface?.infiltrationCapacity?.[i]??0);
    const mobility=clamp01(1-resistance/Math.max(shear,1e-9));
    // No cutting through a filled depression. Attenuate capacity where the bed flattens.
    const capacity=drop>0 ? gain*footprint*Math.min(depth*.33,drop*.22,1.5)*
      (energy/(energy+30))*(1-h.depositionRisk[i]*.75) : 0;
    const deficit=Math.max(0,capacity-incoming);
    const erosion=deficit*mobility*(1-.55*roots(i));
    const deposit=Math.max(0,incoming-capacity);
    // The dominant inflow and outflow define a signed bend. Only move material
    // laterally if a bank lies within the reach of the channel on this grid.
    let bank=0,bar=0;
    const k=upstream[i];
    if(k>=0 && j>=0 && !open(i) && width>dx*.25 && depth>0){
      const ax=i%n-k%n,ay=Math.floor(i/n)-Math.floor(k/n);
      const bx=j%n-i%n,by=Math.floor(j/n)-Math.floor(i/n);
      const turn=(ax*by-ay*bx)/(Math.hypot(ax,ay)*Math.hypot(bx,by));
      const offset=Math.sign(turn)*(Math.sign(ax+bx)*n-Math.sign(ay+by));
      const inner=i+offset,outer=i-offset;
      if(offset && !h.channelMask[outer] && z[outer]>z[i] && z[outer]-z[i]<depth*4){
        bank=Math.min(.4*erosion*Math.abs(turn)*(1-roots(outer)),(z[outer]-z[i])*area(outer)*.09);
        delta[outer]-=bank;
      }
      if(offset && !h.channelMask[inner] && z[inner]>sea && Math.abs(z[inner]-z[i])<depth){
        bar=Math.min(deposit*.55*Math.abs(turn),area(inner)*depth*.12);
        delta[inner]+=bar;
      }
    }
    delta[i]+=deposit-bar-erosion+bank;
    cut+=erosion-bank;banks+=bank;fill+=deposit;bars+=bar;
    const carried=incoming+erosion-deposit;
    if(carried<=0)continue;
    const routes=routesAt(model,i,authoritative);
    const sum=routes?.reduce((total,r)=>total+r.fraction,0);
    if(!sum || Math.abs(sum-1)>1e-5)throw new Error("Invalid sediment routing weights");
    for(const r of routes)load[r.receiver]+=carried*r.fraction/sum;
  }
  // Keep channel changes separate from subsequent slope relaxation.
  const net=model.bedNetM3??=new Float32Array(z.length);
  for(let i=0;i<z.length;i++)net[i]+=delta[i];
  // Simultaneous pair transfers prevent scan-order bias and lost hillslope mass.
  for(let i=0;i<z.length;i++){
    if(z[i]<=sea)continue;
    const x=i%n,y=Math.floor(i/n);
    for(let v=-1;v<=1;v++)for(let u=-1;u<=1;u++){
      if((!v&&!u)||x+u<0||x+u>=n||y+v<0||y+v>=n)continue;
      const j=i+v*n+u;
      const excess=z[i]-Math.max(sea,z[j])-dx*(u&&v?Math.SQRT2:1)*.58;
      if(excess<=0)continue;
      const volume=excess*.009*gain*(1-.6*roots(i))*Math.min(area(i),area(j));
      delta[i]-=volume;delta[j]+=volume;creep+=volume;
    }
  }
  // Retain sub-ULP bed increments across passes without changing the DEM/worker ABI.
  const pending=model.bedRemainderM??=new Float32Array(z.length);
  let actual=0,remainderChange=0;
  for(let i=0;i<z.length;i++){
    if(!delta[i])continue;
    const before=z[i], prior=pending[i];
    const requested=prior+delta[i]/area(i);
    z[i]+=requested;
    pending[i]=requested-(z[i]-before);
    const change=(z[i]-before)*area(i);
    actual+=change;
    remainderChange+=(pending[i]-prior)*area(i);
  }
  ledger.passes++;
  ledger.incisedM3+=cut;ledger.bankErosionM3+=banks;ledger.depositedM3+=fill;
  ledger.barM3+=bars;ledger.exportedM3+=out;ledger.slopeTransferM3+=creep;
  ledger.residualM3+=actual+out+remainderChange;
  ledger.storedChangeM3+=actual;
  ledger.pendingChangeM3+=remainderChange;
  return ledger;
}
