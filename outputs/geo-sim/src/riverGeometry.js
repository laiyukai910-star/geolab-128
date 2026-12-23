import * as THREE from "three";
import { sampleTerrainHeight } from "./terrainVolume.js";
import { buildRiverNetwork } from "./riverNetwork.js";
import { fitRiverTriangles } from "./riverContact.js";
import { detailAt, RIVER_COLUMN_LADDER, RIVER_SUBDIVISION_LADDER } from "./assetDetail.js";

export function buildRiverGeometry(model,params,onReach=null) {
  const network=buildRiverNetwork(model),positions=[],colors=[],indices=[],flow=[],directions=[],metrics=[],coverage=[];
  const sea=Number(params.seaLevel)||0,vertical=Number(params.verticalScale)||1;
  const quality=params.renderDetailQuality;
  const subdivisions=detailAt(RIVER_SUBDIVISION_LADDER,quality);
  const columns=detailAt(RIVER_COLUMN_LADDER,quality);
  const hydraulic=(field,id,fallback)=>Number.isFinite(field?.[id])&&field[id]>=0?field[id]:fallback;
  const point=id=>new THREE.Vector3((id%model.n)/(model.n-1)*model.sizeKm-model.sizeKm/2,0,Math.floor(id/model.n)/(model.n-1)*model.sizeKm-model.sizeKm/2);
  const riverineKarst=params.scenicPreset==="guilin_lijiang";
  const centerColor=new THREE.Color(riverineKarst?0x4b9eaa:0x417e86),edgeColor=new THREE.Color(riverineKarst?0x8abeb7:0x668d88),nodeRows=new Map(),states=new Map(),junctions=new Map();
  const priority=e=>hydraulic(model.discharge,e.from,0);
  const main=edges=>edges.slice().sort((a,b)=>priority(b)-priority(a)||a.from-b.from||a.to-b.to)[0];
  for(const node of network.nodes.values()){
    const p=point(node.id),incoming=main(node.incoming),outgoing=main(node.outgoing);
    const before=incoming?point(incoming.from):p,after=outgoing?point(outgoing.to):p;
    const tangent=after.clone().sub(before).normalize();if(tangent.lengthSq()<1e-9)tangent.set(1,0,0);
    states.set(node.id,{p,tangent,width:Math.min(model.sizeKm,Math.max(0.1,hydraulic(model.hydraulics?.channelWidthM,node.id,2))/1000),
      depth:hydraulic(model.hydraulics?.channelDepthM,node.id,0.1),speed:hydraulic(model.hydraulics?.flowVelocity,node.id,0),distance:node.distanceM});
  }
  for(const [id,state] of states)state.level=Math.max(sea,model.height[id]+state.depth);
  // Relax single-channel staircase bends only. Keep hydraulic stations, junctions
  // and shore crossings fixed and screen each offset against the actual TIN.
  let roundedNodes=0;
  for (const {id,incoming,outgoing} of network.nodes.values()) {
    if(incoming.length!==1 || outgoing.length!==1) continue;
    const u=incoming[0].from, v=outgoing[0].to, state=states.get(id);
    if(model.height[id]<=sea || model.height[u]<=sea || model.height[v]<=sea || !state.depth) continue;
    const midpoint=point(u).lerp(point(v),.5);
    if(midpoint.distanceToSquared(state.p)<1e-16) continue;
    const shift=midpoint.sub(state.p).clampLength(0,model.sizeKm/(model.n-1)*.55);
    for(const weight of [.5,.25,.125,.0625]){
      const p=state.p.clone().addScaledVector(shift,weight);
      const h=sampleTerrainHeight(model,p.x,p.z);
      if(h>sea && Math.abs(h-model.height[id])<=Math.max(.02,state.depth*.45)){
        state.p=p;
        roundedNodes++;
        break;
      }
    }
  }
  for(const node of network.nodes.values()){
    const a=main(node.incoming), b=main(node.outgoing), s=states.get(node.id);
    const d=(b?states.get(b.to):s).p.clone().sub((a?states.get(a.from):s).p);
    if(d.lengthSq()>1e-14) s.tangent=d.normalize();
  }
  // Sea cells have no channel hydraulics. Continue the incoming display section
  // into the receiving water instead of tapering to the zero-filled array value.
  for(const id of network.order)if(model.height[id]<=sea){
    const state=states.get(id),incoming=main(network.nodes.get(id).incoming);
    state.level=sea;state.depth=Math.max(0,sea-model.height[id]);
    if(incoming){state.width=states.get(incoming.from).width;state.speed=states.get(incoming.from).speed;}
  }
  for(const node of network.nodes.values())if(node.incoming.length+node.outgoing.length>2){
    const center=states.get(node.id).p;
    const arms=[...node.incoming.map(e=>e.from),...node.outgoing.map(e=>e.to)].map(id=>point(id).sub(center));
    const radius=Math.min(...arms.map(a=>a.length()*0.28),states.get(node.id).width*1.5);
    let angle=Math.PI;
    for(let a=0;a<arms.length;a++)for(let b=a+1;b<arms.length;b++)angle=Math.min(angle,arms[a].angleTo(arms[b]));
    junctions.set(node.id,{radius,widthLimit:1.8*radius*Math.tan(Math.max(0.01,angle)*0.5),rows:[]});
  }
  const contacts=[],sediment=[];
  function bedSignal(p) {
    const x=Math.round((p.x/model.sizeKm+.5)*(model.n-1));
    const y=Math.round((p.z/model.sizeKm+.5)*(model.n-1));
    const i=y*model.n+x;
    return [Math.min(1,hydraulic(model.hydraulics?.sedimentTransportIndex,i,0)/3),
      Math.min(1,hydraulic(model.hydraulics?.depositionRisk,i,0))];
  }
  let bankClippedSections=0,terrainConflictSections=0,straightenedEdges=0,groundedSections=0,confinedSections=0;
  function row(p,tangent,width,depth,speed,distance,level,opacity=1){
    const start=positions.length/3,normal=new THREE.Vector3(-tangent.z,0,tangent.x);
    const stage=Math.max(sea,level),centerBed=sampleTerrainHeight(model,p.x,p.z);
    if(centerBed!==null && centerBed>stage+0.02)terrainConflictSections++;
    // Stop at the first dry bank, not a farther low spot across a levee or ridge.
    let dryBanks=0;
    const bank=sign=>{
      let wet=0;
      for(let step=1;step<=8;step++) {
        const offset=width*0.5*step/8;
        const height=sampleTerrainHeight(model,p.x+normal.x*offset*sign,p.z+normal.z*offset*sign);
        if(height===null || height>stage) {
          if(height!==null)dryBanks++;
          let dry=offset;
          for(let iteration=0;iteration<10;iteration++) {
            const mid=(wet+dry)/2,h=sampleTerrainHeight(model,p.x+normal.x*mid*sign,p.z+normal.z*mid*sign);
            if(h===null || h>stage)dry=mid;else wet=mid;
          }
          return wet;
        }
        wet=offset;
      }
      return wet;
    };
    const left=bank(-1),right=bank(1);
    const signal=bedSignal(p);
    const confined=dryBanks===2 && centerBed!==null && stage-centerBed<=depth+.02 && stage>sea;
    if(confined)confinedSections++;else groundedSections++;
    if(left+right<width*0.999)bankClippedSections++;
    for(let k=0;k<columns;k++){
      const side=Math.sin((k/(columns-1)-0.5)*Math.PI),color=centerColor.clone().lerp(edgeColor,Math.abs(side));
      const offset=side*(side<0?left:right);
      const x=p.x+normal.x*offset,z=p.z+normal.z*offset,bed=sampleTerrainHeight(model,x,z);
      positions.push(x,(stage+0.02)*vertical/1000,z);
      const optical=bed===null?depth:Math.max(0,stage-bed);
      contacts.push(confined?0:1);
      sediment.push(signal[0],signal[1]);
      colors.push(color.r,color.g,color.b);flow.push(side,confined?optical:Math.min(depth,optical),speed);directions.push(tangent.x,tangent.z);metrics.push(distance,width*500);coverage.push(opacity);
    }
    return start;
  }
  function endpoint(id,other,outgoing){
    const s=states.get(id),junction=junctions.get(id);
    if(!junction)return s;
    const arm=states.get(other).p.clone().sub(s.p).normalize();
    // A tributary does not carry the combined downstream flow before the merge.
    const approach=outgoing?s.width:Math.min(s.width,states.get(other).width);
    return {...s,p:s.p.clone().addScaledVector(arm,junction.radius),tangent:arm.multiplyScalar(outgoing?1:-1),
      level:THREE.MathUtils.lerp(s.level,states.get(other).level,junction.radius/s.p.distanceTo(states.get(other).p)),
      width:Math.min(approach,junction.widthLimit),distance:s.distance+(outgoing?1:-1)*junction.radius*1000};
  }
  function nodeRow(id,s,other){
    const key=junctions.has(id)?`${id}:${other}`:id;
    if(!nodeRows.has(key)){
      const start=row(s.p,s.tangent,s.width,s.depth,s.speed,s.distance,s.level,model.height[id]<=sea?0:1);
      nodeRows.set(key,start);junctions.get(id)?.rows.push(start);
    }
    return nodeRows.get(key);
  }
  let dryEdges=0,submergedEdges=0,omittedCurves=0,risingHeadEdges=0,risingWaterSurfaceEdges=0,terrainBlockedEdges=0,coastalEdges=0;
  let filledHeadEdges=0;
  for(const edge of network.edges){
    const a=endpoint(edge.from,edge.to,true),b=endpoint(edge.to,edge.from,false);
    const coastal=model.height[edge.from]>sea&&model.height[edge.to]<=sea;
    if((a.depth===0&&b.depth===0)||(coastal&&a.depth===0)){dryEdges++;continue;}
    if(model.height[edge.from]<=sea&&model.height[edge.to]<=sea){submergedEdges++;continue;}
    const waterA=Math.max(sea,model.height[edge.from]+a.depth),waterB=Math.max(sea,model.height[edge.to]+b.depth);
    if(waterB>waterA+0.01)risingWaterSurfaceEdges++;
    // With alpha=1, total head includes velocity head: a rising stage alone is not an energy violation.
    const rising=!coastal&&waterB+b.speed*b.speed/(2*9.80665)>waterA+a.speed*a.speed/(2*9.80665)+0.01;
    const filled=rising && (model.filledHeight?.[edge.from]>model.height[edge.from]+.01 ||
      model.filledHeight?.[edge.to]>model.height[edge.to]+.01);
    if(rising)risingHeadEdges++;
    if(filled)filledHeadEdges++;
    const direction=b.p.clone().sub(a.p).normalize(),distance=a.p.distanceTo(b.p);
    const ta=a.tangent.dot(direction)>0.15?a.tangent:direction,tb=b.tangent.dot(direction)>0.15?b.tangent:direction;
    const curve=new THREE.CubicBezierCurve3(a.p,a.p.clone(),b.p.clone(),b.p);
    const stageA=a.level,stageB=b.level;
    const samplePath=strength=>{
      const straight=strength===0;
      curve.v1.copy(a.p).addScaledVector(direction,(1-strength)*distance/3).addScaledVector(ta,strength*distance/3);
      curve.v2.copy(b.p).addScaledVector(direction,-(1-strength)*distance/3).addScaledVector(tb,-strength*distance/3);
      const result=[];
      const at=t=>straight?a.p.clone().lerp(b.p,t):curve.getPoint(t);
      for(let j=1;j<subdivisions;j++){
        const t=j/subdivisions,p=at(t),bed=sampleTerrainHeight(model,p.x,p.z);
        if(!Number.isFinite(bed))return null;
        result.push({t,p,bed,level:THREE.MathUtils.lerp(stageA,stageB,t),direction:straight?direction:curve.getTangent(t),opacity:1});
      }
      if(coastal){
        // Intersect the sampled coastline explicitly so a long final grid edge
        // cannot leave an elevated water ribbon hanging above the sea.
        const nodes=[{t:0,bed:sampleTerrainHeight(model,a.p.x,a.p.z)},...result,{t:1,bed:sampleTerrainHeight(model,b.p.x,b.p.z)}];
        const wet=nodes.findIndex(s=>s.bed!==null&&s.bed<=sea);
        if(wet>0){
          let lo=nodes[wet-1].t,hi=nodes[wet].t;
          for(let k=0;k<24;k++){
            const mid=(lo+hi)/2,p=at(mid),bed=sampleTerrainHeight(model,p.x,p.z);
            if(bed===null)return null;
            if(bed<=sea)hi=mid;else lo=mid;
          }
          const shore=(lo+hi)/2,p=at(shore);
          if(!result.some(s=>Math.abs(s.t-shore)<1e-8))result.push({t:shore,p,bed:sampleTerrainHeight(model,p.x,p.z),direction:straight?direction:curve.getTangent(shore)});
          const fadeEnd=Math.min(1,shore+2*Math.max(a.width,b.width)/Math.max(distance,1e-12));
          if(fadeEnd<1&&!result.some(s=>Math.abs(s.t-fadeEnd)<1e-8)){
            const p=at(fadeEnd),bed=sampleTerrainHeight(model,p.x,p.z);
            if(bed===null)return null;
            result.push({t:fadeEnd,p,bed,direction:straight?direction:curve.getTangent(fadeEnd)});
          }
          result.sort((a,b)=>a.t-b.t);
          for(const s of result){
            s.level=THREE.MathUtils.lerp(stageA,sea,Math.min(1,s.t/Math.max(shore,1e-12)));
            s.opacity=1-THREE.MathUtils.smoothstep(s.t,shore,fadeEnd);
          }
        }
      }
      return result;
    };
    let samples=samplePath(1);
    if(!samples || samples.some(s=>s.bed>s.level+0.02)) {
      for(const strength of [.5,.2,0]){
        samples=samplePath(strength);
        if(!strength)straightenedEdges++;
        if(samples && samples.every(s=>s.bed<=s.level+.02))break;
      }
    }
    if(!samples){omittedCurves++;continue;}
    const blocked=samples.some(s=>s.bed>s.level+0.02) || [[a,stageA],[b,stageB]].some(([s,level])=>{
      const bed=sampleTerrainHeight(model,s.p.x,s.p.z);
      return bed===null || bed>level+0.02;
    });
    if(blocked){terrainBlockedEdges++;continue;}
    if(coastal)coastalEdges++;
    const rows=[nodeRow(edge.from,a,edge.to)];
    for(const s of samples)rows.push(row(s.p,s.direction,THREE.MathUtils.lerp(a.width,b.width,s.t),
      THREE.MathUtils.lerp(a.depth,b.depth,s.t),THREE.MathUtils.lerp(a.speed,b.speed,s.t),THREE.MathUtils.lerp(a.distance,b.distance,s.t),s.level,s.opacity));
    rows.push(nodeRow(edge.to,b,edge.from));
    if(onReach)onReach(edge,rows,positions,columns,a,b,coastal,rising,filled);
    for(let j=0;j<rows.length-1;j++)for(let k=0;k<columns-1;k++){
      const x=rows[j]+k,y=rows[j+1]+k;indices.push(x,x+1,y,y,x+1,y+1);
    }
  }
  // Separate branch mouths surround a star-shaped junction patch. Sharing one
  // cross-section among three reaches would create non-manifold triangle edges.
  let junctionPatches=0;
  for(const [id,junction] of junctions){
    if(junction.rows.length<2)continue;
    const s=states.get(id),center=positions.length/3;
    contacts.push(1);
    sediment.push(...bedSignal(s.p));
    positions.push(s.p.x,(Math.max(sea,model.height[id]+s.depth)+0.02)*vertical/1000,s.p.z);
    colors.push(centerColor.r,centerColor.g,centerColor.b);flow.push(0,s.depth,s.speed);directions.push(s.tangent.x,s.tangent.z);metrics.push(s.distance,s.width*500);
    coverage.push(model.height[id]<=sea?0:1);
    const boundary=junction.rows.flatMap(start=>Array.from({length:columns},(_,k)=>start+k));
    boundary.sort((a,b)=>Math.atan2(positions[b*3+2]-s.p.z,positions[b*3]-s.p.x)-Math.atan2(positions[a*3+2]-s.p.z,positions[a*3]-s.p.x));
    for(let k=0;k<boundary.length;k++)indices.push(center,boundary[k],boundary[(k+1)%boundary.length]);
    junctionPatches++;
  }
  const geometry=new THREE.BufferGeometry();
  const attributes=[["position",positions,3],["color",colors,3],["riverData",flow,3],["riverDirection",directions,2],["riverMetric",metrics,2],["riverCoverage",coverage,1]];
  attributes.push(["riverSediment",sediment,2]);
  const fit=fitRiverTriangles(model,attributes,indices,contacts,vertical,sea);
  for(const [name,array,size] of attributes)geometry.setAttribute(name,new THREE.Float32BufferAttribute(array,size));
  geometry.setIndex(fit.indices);geometry.computeVertexNormals();geometry.computeBoundingSphere();
  geometry.userData.representation="Connected hydraulic display sections, not surveyed bathymetry or a backwater solution";
  geometry.userData.riverNetwork={...network.diagnostics,nodes:network.nodes.size,edges:network.edges.length,sharedSections:nodeRows.size,junctionPatches,columns,dryEdges,submergedEdges,omittedCurves,risingHeadEdges,risingWaterSurfaceEdges,bankClippedSections,terrainConflictSections,straightenedEdges,terrainBlockedEdges,coastalEdges,
    roundedNodes,filledHeadEdges,groundedSections,confinedSections,insertedVertices:fit.insertedVertices,largestCorrectionM:fit.largestCorrectionM};
  return geometry;
}
