// Scenario hydraulic geometry in SI units, not a surveyed rating curve.
// Separate downstream scale (mean flow) from within-reach flow variation.
export function widthEstimate(meanQ, factor, slope, confinement, rootStrength) {
  if(meanQ<=0) return 0;
  const reference=4.8*Math.pow(meanQ,.5);
  const steep=Math.min(1,Math.sqrt(slope/.08));
  return Math.max(.12,reference*Math.pow(factor,.26)*
    (1-.4*confinement)*(1-.24*steep)*(1-.16*Math.min(1,Math.max(0,rootStrength))));
}

// Both sides must rise to call a valley confined. A missing boundary
// neighbour provides no evidence, not a synthetic wall.
export function valleyConfinement(model,index,receiver) {
  if(receiver<0)return 0;
  const {n,height:h,cellSizeKm}=model;
  const x=index%n, y=Math.floor(index/n);
  const dx=Math.sign(receiver%n-x),dy=Math.sign(Math.floor(receiver/n)-y);
  if((!dx&&!dy)||x<Math.abs(dy)||y<Math.abs(dx)||x+Math.abs(dy)>=n||y+Math.abs(dx)>=n)return 0;
  const offset=dx*n-dy;
  const rise=Math.max(0,Math.min(h[index+offset],h[index-offset])-h[index]);
  const grade=rise/(Math.hypot(dx,dy)*cellSizeKm*1000);
  return grade/(grade+.08);
}

export function mapStroke(widthM,cellM){
  // Map scale only. A subpixel stream still needs an identifiable line.
  return Math.min(12,Math.max(.45,widthM/cellM,.44+.23*Math.log1p(widthM)));
}

// Area alone can classify every wind-blown hollow as a river. In dry climates
// screen for upstream supply, not just local rain (a river can cross a desert).
export function channelCandidate(model,i,threshold,mask){
  if(mask?.[i]>0)return true;
  if(model.flowAccumulation[i]<threshold)return false;
  const pet=model.surface?.potentialEvapotranspiration?.[i];
  if(!(pet>0))return true;
  const aridity=model.precipitation[i]/pet;
  const minimumMm=100*Math.max(0,Math.min(1,(.2-aridity)/.1));
  return model.discharge[i]>=minimumMm*threshold*1000;
}
