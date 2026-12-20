import {terrainMainDiagonal,surfacePlane} from "./continuousGrid.js";

// Cut the water mesh on the *same* node rows, columns and diagonals as the DEM.
// Snapping just the original vertices leaves long triangles bridging V-shaped gullies.
export function fitRiverTriangles(model,sections,indices,contacts,vertical,sea) {
  const {n,height,sizeKm}=model;
  const last=n-1, scale=last/sizeKm, epsilon=1e-8;
  const position=sections[0][1], output=[];
  const xs=[],ys=[];
  const grid=p=>Math.min(last,Math.max(0,p*scale+last*.5));
  for(let i=0;i<position.length;i+=3){
    xs.push(grid(position[i]));
    ys.push(grid(position[i+2]));
  }
  const original=xs.length;
  // Share inserted vertices so adjacent triangles use identical positions and optics.
  const crossings=new Map();
  function intersection(i,j,t) {
    if(t<1e-10)return i;
    if(t>1-1e-10)return j;
    // A long imported reach may cross several different cuts on the same edge.
    const key=i<j?i+":"+j+":"+Math.round(t*1e9):j+":"+i+":"+Math.round((1-t)*1e9);
    if(crossings.has(key))return crossings.get(key);
    const k=xs.length;
    crossings.set(key,k);
    xs.push(xs[i]+(xs[j]-xs[i])*t);
    ys.push(ys[i]+(ys[j]-ys[i])*t);
    contacts.push(contacts[i]+(contacts[j]-contacts[i])*t);
    for(const [,array,stride] of sections){
      for(let c=0;c<stride;c++){
        const a=array[i*stride+c],b=array[j*stride+c];
        array.push(a+(b-a)*t);
      }
    }
    return k;
  }

  function divide(poly,axis,offset) {
    const lower=[],upper=[];
    let a=poly[poly.length-1], da=axis(a)-offset;
    for(const b of poly){
      const db=axis(b)-offset;
      if((da < -epsilon && db > epsilon)||(da > epsilon && db < -epsilon)){
        const c=intersection(a,b,da/(da-db));
        lower.push(c);
        upper.push(c);
      }
      if(db<=epsilon)lower.push(b);
      if(db>=-epsilon)upper.push(b);
      a=b;da=db;
    }
    return [lower,upper];
  }
  const x=i=>xs[i],y=i=>ys[i],main=i=>xs[i]-ys[i],other=i=>xs[i]+ys[i];
  function emit(poly){
    for(let i=2;i<poly.length;i++)output.push(poly[0],poly[i-1],poly[i]);
  }
  function cut(poly){
    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
    for(const i of poly){
      minX=Math.min(minX,xs[i]);maxX=Math.max(maxX,xs[i]);
      minY=Math.min(minY,ys[i]);maxY=Math.max(maxY,ys[i]);
    }
    const splitX=Math.floor(minX+epsilon)+1,splitY=Math.floor(minY+epsilon)+1;
    if(splitX<maxX-epsilon||splitY<maxY-epsilon){
      const alongX=splitX<maxX-epsilon;
      const mid=alongX?Math.floor((splitX+Math.ceil(maxX-epsilon)-1)/2):Math.floor((splitY+Math.ceil(maxY-epsilon)-1)/2);
      for(const piece of divide(poly,alongX?x:y,mid))cut(piece);
      return;
    }
    const col=Math.min(last-1,splitX-1),row=Math.min(last-1,splitY-1);
    const diagonal=terrainMainDiagonal(height,row*n+col,n);
    const axis=diagonal?main:other,offset=diagonal?col-row:col+row+1;
    let low=false,high=false;
    for(const i of poly){
      const d=axis(i)-offset;
      low ||= d < -epsilon;
      high ||= d > epsilon;
    }
    if(low&&high)for(const piece of divide(poly,axis,offset))emit(piece);
    else emit(poly);
  }
  for(let j=0;j<indices.length;j+=3)cut([indices[j],indices[j+1],indices[j+2]]);

  let largestCorrectionM=0;
  for(let i=0;i<xs.length;i++){
    const bed=surfacePlane(model,xs[i],ys[i]).elevationM;
    const target=Math.max(sea,bed);
    const stage=position[i*3+1]*1000/vertical-.02;
    // Only a section bounded by two dry banks supports an elevated horizontal
    // water level. On unresolved floodplains depth is optical, not a DEM offset.
    const fit=target+Math.max(0,stage-target)*(1-contacts[i]);
    largestCorrectionM=Math.max(largestCorrectionM,Math.abs(stage-fit));
    position[i*3+1]=(fit+.02)*vertical/1000;
  }
  return {indices:output,insertedVertices:xs.length-original,largestCorrectionM};
}
