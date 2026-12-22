// Parallel buffers keep the frontier proportional to active cells. Store priority
// in double precision: quantizing the spill height at each step drifts on long flats.
export class FloodFrontier {
  constructor(capacity = 256) {
    capacity = Math.max(1,capacity);
    this.length=0;
    this.indices=new Uint32Array(capacity);
    this.levels=new Float64Array(capacity);
  }
  push(index,priority) {
    let {indices,levels,length:i}=this;
    if (i===indices.length) {
      this.indices=new Uint32Array(i*2);
      this.levels=new Float64Array(i*2);
      this.indices.set(indices);
      this.levels.set(levels);
      indices=this.indices;
      levels=this.levels;
    }
    this.length++;
    while(i>0) {
      const p=(i-1)>>>1;
      if(levels[p]<=priority) break;
      levels[i]=levels[p]; indices[i]=indices[p]; i=p;
    }
    levels[i]=priority; indices[i]=index;
  }
  popIndex() {
    const {indices,levels}=this;
    const top=indices[0], n=--this.length, last=levels[n];
    let i=0;
    for(let j=1;j<n;j=2*i+1) {
      if(j+1<n && levels[j+1]<levels[j]) j++;
      if(levels[j]>=last) break;
      levels[i]=levels[j]; indices[i]=indices[j]; i=j;
    }
    levels[i]=last; indices[i]=indices[n];
    return top;
  }
}

// Stable descending Float32 radix order. Negative elevations and both zeros
// compare as in numeric sort. Equal-height donors stay in row-major order.
export function drainageOrder(height) {
  const n=height.length;
  const order=new Uint32Array(n);
  if(!(height instanceof Float32Array) || n<4096) {
    for(let i=0;i<n;i++) order[i]=i;
    return order.sort((a,b)=>height[b]-height[a]);
  }
  const bits=new Uint32Array(height.buffer,height.byteOffset,n);
  const low=new Uint32Array(65536), high=new Uint32Array(65536);
  const temp=new Uint32Array(n);
  const key=i=>{
    const b=bits[i];
    return b===0x80000000 ? 0x7fffffff : (b&0x80000000) ? b : b^0x7fffffff;
  };
  for(let i=0;i<n;i++){
    const k=key(i);
    low[k&65535]++; high[k>>>16]++;
  }
  let l=0,h=0;
  for(let i=0;i<65536;i++){
    const a=low[i], b=high[i];
    low[i]=l;high[i]=h;
    l+=a;h+=b;
  }
  for(let i=0;i<n;i++) temp[low[key(i)&65535]++]=i;
  for(let j=0;j<n;j++){
    const i=temp[j];
    order[high[key(i)>>>16]++]=i;
  }
  return order;
}
