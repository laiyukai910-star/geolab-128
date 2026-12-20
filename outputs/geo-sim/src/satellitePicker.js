import * as L from "../vendor/maps/leaflet.js";
import {capturePlan,captureTerrain} from "./terrainCapture.js";
import {sources,imageryPlan,composeImagery,locationPair} from "./imagery.js";

const $=id=>document.getElementById(id);
const sheet=document.createElement("link");
sheet.rel="stylesheet";
sheet.href=new URL("../vendor/maps/leaflet.css",import.meta.url).href;
document.head.append(sheet);

export function createPicker({apply,renderer,local,canApply}){
  const dialog=$("mapPicker"),note=$("mapNote"),source=$("photoSource");
  const lat=$("pickLat"),lon=$("pickLon"),size=$("pickSize"),submit=$("useRegion");
  const map=L.map("satelliteCanvas",{zoomSnap:.25,maxZoom:19,minZoom:2,attributionControl:true});
  // Leaflet writes its own English controls and attribution title. The picker is a skip region, so those
  // are localized here and refreshed when the language selector changes.
  const syncMapChrome=()=>{
    for(const [cls,pair] of [[".leaflet-control-zoom-in","放大|Zoom in"],[".leaflet-control-zoom-out","缩小|Zoom out"]]){
      const control=document.querySelector("#satelliteCanvas "+cls);
      if(!control)continue;
      control.title=local(pair);
      control.setAttribute("aria-label",local(pair));
    }
    map.attributionControl?.setPrefix(`<a href="https://leafletjs.com" title="${local("交互式地图 JavaScript 库|A JavaScript library for interactive maps")}">Leaflet</a>`);
  };
  syncMapChrome();
  window.addEventListener("geolab:localechange",()=>{
    syncMapChrome();
    // The picker is a skip region, so its status line is not translated by the DOM walker; rebuild it in
    // the new language while the dialog is open.
    if(dialog.open)redraw();
  });
  const frame=L.rectangle([[0,0],[1,1]],{interactive:false,color:"#52ffcd",weight:2,fillOpacity:.045});
  let base,request,query,applying=false;
  const changeSource=()=>{
    base?.remove();
    const {template,max,credit}=sources[source.value];
    base=L.tileLayer(template,{attribution:credit,maxNativeZoom:max,maxZoom:19,noWrap:true,
      updateWhenIdle:true,keepBuffer:1,crossOrigin:"anonymous"});
    base.on("tileerror",()=>{if(!request) note.textContent=local("部分影像不可用，可切换来源|Missing tiles. Try another source.");});
    base.addTo(map);
  };
  function current(){
    return capturePlan({lat:lat.valueAsNumber,lon:lon.valueAsNumber,sizeKm:size.valueAsNumber},Number($("resolution").value));
  }
  function redraw(fit=false){
    if(request)return;
    try{
      const plan=current(),[w,s,e,n]=plan.bounds;
      for(const b of dialog.querySelectorAll(".sizes button"))b.setAttribute("aria-pressed",String(Number(b.textContent)===plan.sizeKm));
      if(source.value==="us" && (w < -125 || e > -66 || s < 24 || n > 50)){
        source.value="global";changeSource();
      }
      const bounds=L.latLngBounds([s,w],[n,e]);
      frame.setBounds(bounds).addTo(map);
      if(fit)map.fitBounds(bounds,{padding:[38,38],animate:false});
      $("googleLink").href="https://www.google.com/maps/@?api=1&map_action=map&basemap=satellite&center="+plan.lat+","+plan.lon+"&zoom="+Math.round(map.getZoom());
      const image=$("withImagery").checked?imageryPlan(plan.bounds,source.value):null;
      const spacing=plan.sizeKm*1000/(plan.n-1);
      note.textContent=(image?local("影像 |Imagery ")+image.size+"² · "+(plan.sizeKm*1000/image.size).toFixed(1)+" m/px\n":"")+"DEM "+plan.n+"² · "+spacing.toFixed(1)+" m";
      submit.disabled=false;
    }catch(e){
      submit.disabled=true;
      note.textContent=e.message;
      $("googleLink").removeAttribute("href");
      frame.remove();
    }
  }
  function move(y,x,fit=true){
    if(request)return;
    lat.value=y.toFixed(6);lon.value=x.toFixed(6);
    redraw(fit);
  }
  map.on("dragend",()=>{const center=map.getCenter();move(center.lat,center.lng,false);});
  map.on("click",e=>move(e.latlng.lat,e.latlng.lng,false));
  map.on("zoomend",()=>redraw());
  source.onchange=()=>{changeSource();redraw();};
  $("withImagery").onchange=()=>redraw();
  for(const el of [lat,lon,size])el.onchange=()=>redraw(true);
  $("fitSelection").onclick=()=>redraw(true);
  for(const km of [4,8,16,32,64,128]){
    const b=document.createElement("button");b.textContent=km;
    b.onclick=()=>{size.value=km;redraw(true);};
    dialog.querySelector(".sizes").append(b);
  }
  $("placeSearch").onsubmit=async event=>{
    event.preventDefault();
    query?.abort();
    const results=$("locations"),term=$("locationQuery").value.trim();
    results.replaceChildren();
    try {
      const pair=locationPair(term);
      if(pair){move(...pair);return;}
      if(/^https?:/i.test(term))throw new Error();
    } catch {
      results.textContent=local("请使用含坐标的 Google Maps 长链接|Use a Google Maps URL with coordinates");
      return;
    }
    if(term.length<2)return;
    const controller=query=new AbortController();
    const args=new URLSearchParams({name:term,language:local("zh|en"),count:4});
    try{
      results.textContent=local("搜索中…|Searching…");
      const response=await fetch("https://geocoding-api.open-meteo.com/v1/search?"+args,
        {signal:AbortSignal.any([controller.signal,AbortSignal.timeout(12000)])});
      if(!response.ok)throw new Error("HTTP "+response.status);
      const data=await response.json();
      if(controller.signal.aborted)return;
      results.textContent=data.results?.length?"GeoNames / Open-Meteo":local("没有找到地点|No places found");
      for(const item of data.results||[]){
        const button=document.createElement("button");
        button.textContent=[item.name,item.admin1,item.country].filter(Boolean).join(" · ");
        button.onclick=()=>{move(item.latitude,item.longitude);results.replaceChildren();};
        results.append(button);
      }
    }catch(error){
      if(!controller.signal.aborted)results.textContent=local("地名服务不可用，可输入经纬度|Search unavailable. Enter lat, lon.");
    }
  };
  function busy(value){
    for(const el of dialog.querySelectorAll(".map-options :is(input,select,button),#photoSource")){
      if(el!==submit)el.disabled=value;
    }
    submit.textContent=value?local("取消下载|Cancel download"):local("导入沙盘|Import region");
  }
  submit.onclick=async()=>{
    if(request){request.abort();return;}
    if(!canApply()){note.textContent=local("正在初始化|Workspace loading");return;}
    query?.abort();
    const plan=current();
    const controller=request=new AbortController();
    const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(60000)]);
    busy(true);
    try{
      note.textContent=local("获取高程…|Loading elevation…");
      const photo=$("withImagery").checked ? composeImagery(imageryPlan(plan.bounds,source.value),signal,
        (done,total)=>{if(!signal.aborted)note.textContent=local("影像 |Imagery ")+done+" / "+total;}) : null;
      const [grid,image]=await Promise.all([captureTerrain(plan,signal),photo]);
      signal.throwIfAborted();
      applying=true;
      dialog.querySelector("[data-dismiss]").disabled=submit.disabled=true;
      note.textContent=local("构建地形…|Building terrain…");
      await apply(grid,image);
      dialog.close();
    }catch(error){
      note.textContent=controller.signal.aborted?local("已取消|Cancelled"):local("导入失败：|Import failed: ")+error.message;
      controller.abort();
    }finally{
      applying=false;
      dialog.querySelector("[data-dismiss]").disabled=submit.disabled=false;
      request=null;
      busy(false);
    }
  };
  dialog.oncancel=e=>{if(applying)e.preventDefault();};
  dialog.onclose=()=>{
    request?.abort();query?.abort();
    renderer.mapOpen=false;
    note.textContent="";
  };
  return {open(region){
    lat.value=region?.lat??$("aoiLat").value;lon.value=region?.lon??$("aoiLon").value;
    size.value=region?.sizeKm??$("aoiSizeKm").value;
    source.value=+lon.value>=-124&&+lon.value<=-67&&+lat.value>=25&&+lat.value<=49?"us":"global";
    $("locations").replaceChildren();
    $("locationQuery").value="";
    dialog.showModal();
    renderer.mapOpen=true;
    map.invalidateSize();
    changeSource();
    redraw(true);
    sheet.onload=()=>map.invalidateSize();
  }};
}
