import {nodeAreaFactor} from "./continuousGrid.js";

export function bedCsvParts(model){
  const {n,bedNetM3:net,cellSizeKm}=model;
  const parts=["column,row,x_from_west_km,y_from_north_km,fluvial_bulk_change_m3,node_mean_change_mm\r\n"];
  let chunk="";
  for(let i=0;i<net.length;i++){
    if(!net[i])continue;
    const x=i%n,y=Math.floor(i/n);
    const mm=net[i]/(cellSizeKm**2*1000*nodeAreaFactor(i,n));
    chunk+=[x,y,x*cellSizeKm,y*cellSizeKm,net[i],mm].join(",")+"\r\n";
    if(chunk.length>65536){parts.push(chunk);chunk="";}
  }
  parts.push(chunk);
  return parts;
}

let previous;
export function updateBedPanel(model,download){
  const panel=document.getElementById("bedPanel"),canvas=document.getElementById("bedRaster");
  const net=model?.bedNetM3;
  panel.hidden=!net;
  if(!net){
    previous=null;
    canvas.onpointermove=document.getElementById("bedCsv").onclick=null;
    return;
  }
  const n=model.n,side=Math.min(n,640);
  const zh=globalThis.__geoLabLocale?.locale==="zh-CN";
  const sample=document.getElementById("bedSample");
  if(net!==previous){
    previous=net;
    const peak=new Float32Array(side*side);
    let max=0;
    // Retain the strongest signed change per display pixel at large grid sizes.
    for(let i=0;i<net.length;i++){
      if(!net[i])continue;
      const j=Math.floor(Math.floor(i/n)*side/n)*side+Math.floor((i%n)*side/n);
      if(Math.abs(net[i])>Math.abs(peak[j]))peak[j]=net[i];
      max=Math.max(max,Math.abs(net[i]));
    }
    canvas.width=canvas.height=side;
    const ctx=canvas.getContext("2d"),img=ctx.createImageData(side,side);
    for(let i=0;i<peak.length;i++){
      const t=peak[i]?Math.pow(Math.abs(peak[i])/max,.24):0;
      const cut=peak[i]<0;
      img.data[4*i]=16+t*(cut?94:239);
      img.data[4*i+1]=31+t*(cut?184:146);
      img.data[4*i+2]=38+t*(cut?217:58);
      img.data[4*i+3]=255;
    }
    ctx.putImageData(img,0,0);
    canvas.dataset.max=max.toPrecision(3);
    sample.textContent="";
    canvas.onpointermove=e=>{
      const box=canvas.getBoundingClientRect();
      const pixel=(v,len)=>Math.max(0,Math.min(side-1,Math.floor(v*side/len)));
      const x=pixel(e.clientX-box.left,box.width),y=pixel(e.clientY-box.top,box.height);
      sample.textContent="["+x+", "+y+"] "+peak[y*side+x].toPrecision(4)+" m³";
    };
    document.getElementById("bedCsv").onclick=()=>download("geolab-bed.csv","text/csv",
      new Blob(bedCsvParts(model)));
  }
  const key=document.getElementById("bedKey");
  key.replaceChildren();
  for(const text of [zh?"冲刷":"Erosion","±"+canvas.dataset.max+" m³",zh?"淤积":"Deposition"]){
    const item=document.createElement("span");item.textContent=text;key.append(item);
  }
  canvas.setAttribute("aria-label",zh?"河床净冲淤量，每像素最大绝对值":"Bed volume change, peak magnitude per pixel");
}
