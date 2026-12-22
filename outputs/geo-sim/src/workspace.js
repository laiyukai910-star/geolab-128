import * as icons from "../vendor/maps/icons.js";
import {scenicWindow} from "./scenicRegions.js";

const $ = id => document.getElementById(id);
import { phrase } from "./interfaceLanguages.js";
const local = pair => phrase(pair.split("|")[globalThis.__geoLabLocale?.locale === "zh-CN" ? 0 : 1]);
const glyph = name => icons.createElement(icons[name], {width:18,height:18,"stroke-width":1.8,"aria-hidden":"true"});
const jumpGroups = {
  data:[["aoiLat","坐标|Location"],["demFile","文件|Files"],["surfacePatchType","地表编辑|Surface"],["infraType","设施|Facilities"],["loadDataLayers","加载|Load"]],
  analysis:[["worldView","视图|View"],["analysisCanvas","探针|Probe"],["wildlifeEnabled","动物|Wildlife"],["specimenKind","物种|Species"],["block3DEnabled","区块|Blocks"],["brushMode","画笔|Brush"]],
  export:[["exportScenarioSynthesis","情景|Scenario"],["exportTerrainProcessAudit","地貌|Terrain"],["exportInfrastructureAtlas","设施|Facilities"],["exportSettings","设置|Settings"]]
};

function jump(el) {
  const tab = el.closest("[data-drawer]")?.dataset.drawer;
  const shell = $("appShell");
  if(tab && (!shell.classList.contains("drawer-open") || shell.dataset.activeDrawer !== tab))
    document.querySelector('[data-drawer-target="'+tab+'"]').click();
  if(el.closest("details")) el.closest("details").open=true;
  const target = el.closest("label") || el;
  requestAnimationFrame(()=>{
    target.scrollIntoView({block:"center",behavior:"instant"});
    el.focus({preventScroll:true});
    target.animate([{outline:"2px solid #52dcbb"},{outline:"2px solid transparent"}],{duration:1500});
  });
}

export function setupWorkspace({renderer,apply,canApply}) {
  for(const i of document.querySelectorAll("[data-symbol]")) i.replaceWith(glyph(i.dataset.symbol));
  const rail = {terrain:"Mountain",data:"Database",weather:"CloudSun",hydrology:"Waves",hazards:"Activity",analysis:"Layers",export:"Download"};
  for(const tab of document.querySelectorAll("[data-drawer-target]")) tab.prepend(glyph(rail[tab.dataset.drawerTarget]));
  $("languageSlot").append($("localeSelect"));
  $("randomSeedButton").replaceChildren(glyph("RefreshCw"));
  $("seed").after($("randomSeedButton"));
  $("layerSlot").append($("viewMode"));
  $("viewMode").setAttribute("aria-label","Map layer");
  for(const button of document.querySelectorAll("[data-dismiss]")) button.onclick=()=>button.closest("dialog").close();
  $("closeControlDrawer").replaceChildren(glyph("PanelRightClose"));
  $("runNow").onclick=()=>$("runModel").click();
  $("goFacilities").onclick=()=>jump($("infraType"));
  $("goWildlife").onclick=()=>jump($("wildlifeReleaseSpecies"));
  $("homeCamera").onclick=()=>$("resetCamera").click();
  for(const [id,scale] of [["zoomOut",1.35],["zoomIn",1/1.35]]) $(id).onclick=()=>{
    const {camera,controls}=renderer;
    camera.position.sub(controls.target).multiplyScalar(scale).add(controls.target);
    controls.update();
  };
  const modes = document.querySelectorAll("[data-mode]");
  function syncView(){
    for(const el of modes)el.setAttribute("aria-pressed",String(el.dataset.mode===$("worldView").value));
    renderer.syncImagery?.();
  }
  for(const el of modes) el.onclick=()=>{
    if($("worldView").value===el.dataset.mode)return;
    $("worldView").value=el.dataset.mode;
    $("worldView").dispatchEvent(new Event("change",{bubbles:true}));
  };
  for(const id of ["worldView","viewMode"])$(id).addEventListener("change",syncView);
  $("photoToggle").onclick=()=>renderer.showImagery(!renderer.photoEnabled);
  for(const [panel,items] of Object.entries(jumpGroups)){
    const nav=document.createElement("nav");
    nav.className="jump-links";
    nav.setAttribute("data-i18n-skip","");
    for(const [id,label] of items){
      const anchor=$(id);
      if(!anchor)continue;
      const button=document.createElement("button");
      button.dataset.label=label;
      button.onclick=()=>jump(id==="demFile"?document.querySelector("[data-file-picker-for=demFile]"):anchor);
      nav.append(button);
    }
    $("drawer-"+panel).prepend(nav);
  }

  const dialog=$("commandPalette"),input=$("commandQuery"),matches=$("matches");
  const controls=Array.from(document.querySelectorAll("[data-drawer] :is(input,button,select,textarea)[id],#viewMode,#openImagery,#homeCamera,#runNow"))
    .filter(el=>el.type!=="file" && el.type!=="hidden");
  const aliases={
    infraType:"建设 建筑 城市 设施 房屋 infrastructure city buildings",
    viewMode:"高程 海拔 气候 河流 地图 图层 layers maps elevation",
    openDaily:"日流量 测站 留出 检验 对照 discharge hydrograph gauge validation KGE NSE",
    openImagery:"卫星地图 谷歌 实景 地图取图 google satellite imagery",
    probeDepth:"地下 探针 岩层 地下水 subsurface probe",
    wildlifeEnabled:"动物 生物 生态 animals wildlife",
    worldView:"剖面 水下 地表 洞穴 section underwater cave",
    mapSizeKm:"沙盘 面积 尺寸 地图大小 map size"
  };
  function search(){
    const query=input.value.trim().toLowerCase();
    const results=[];
    const emit=(el,label,option,priority)=>{
      const key=(label+" "+el.id+" "+(option?.value||"")+" "+(!option?aliases[el.id]||"":"")).toLowerCase();
      if(!key.includes(query))return;
      const tab=el.closest("[data-drawer]")?.dataset.drawer;
      const category=tab?document.querySelector('[data-drawer-target="'+tab+'"] span').textContent:"GeoLab";
      results.push({el,label,option,category,rank:priority+(label.toLowerCase().startsWith(query)?0:2)});
    };
    const favorites=["openImagery","mapSizeKm","baseTemperature","riverThreshold","infraType","wildlifeEnabled","probeDepth","brushMode","exportSettings"];
    for(const el of controls){
      if(!el.isConnected || (!query && !favorites.includes(el.id)))continue;
      const wrap=el.closest("label");
      const label=wrap?Array.from(wrap.childNodes).filter(n=>n.nodeType===3).map(n=>n.textContent).join(" ").trim()
        :el.tagName==="BUTTON"?el.textContent.trim():"";
      emit(el,label||el.title||el.getAttribute("aria-label")||el.id,null,query?0:favorites.indexOf(el.id));
      if(query && el.tagName==="SELECT")for(const option of el.options)emit(el,option.textContent,option,1);
    }
    matches.replaceChildren();
    for(const {el,label,option,category} of results.sort((a,b)=>a.rank-b.rank).slice(0,40)){
      const button=document.createElement("button"),scope=document.createElement("small");
      scope.textContent=category;
      button.append(document.createTextNode(label),scope);
      button.onclick=()=>{
        dialog.close();
        if(option && !el.disabled){
          el.value=option.value;el.dispatchEvent(new Event("change",{bubbles:true}));
        }
        if(el=== $("openImagery") || el=== $("homeCamera"))el.click();
        else jump(el);
      };
      matches.append(button);
    }
    if(!matches.children.length) matches.textContent=local("未找到匹配项|No matches");
  }
  $("findAction").onclick=()=>{input.value="";search();dialog.showModal();input.focus();};
  input.oninput=search;
  dialog.onkeydown=e=>{
    const active=document.activeElement;
    if(e.key==="Enter" && active===input)matches.firstElementChild?.click();
    if(["ArrowDown","ArrowUp"].includes(e.key)){
      e.preventDefault();
      (active===input ? matches.firstElementChild : e.key==="ArrowDown"?active.nextElementSibling:active.previousElementSibling||input)?.focus();
    }
  };
  document.addEventListener("keydown",e=>{
    if((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==="k" && !$("mapPicker").open){
      e.preventDefault();if(!dialog.open)$("findAction").click();
    }
  });
  let picker;
  const syncSite=()=>{$("scenicCapture").disabled=!scenicWindow($("scenicPreset").value);};
  $("scenicPreset").addEventListener("change",syncSite);
  syncSite();
  $("openImagery").onclick=()=>openPicker(null);
  $("scenicCapture").onclick=()=>openPicker(scenicWindow($("scenicPreset").value));
  async function openPicker(region){
    $("openImagery").disabled=$("scenicCapture").disabled=true;
    try {
      picker ??= (await import("./satellitePicker.js")).createPicker({apply,canApply,renderer,local});
      picker.open(region);
    } catch(e){$("status").textContent=e.message;}
    finally{$("openImagery").disabled=false;syncSite();}
  }
  function language(){
    for(const el of document.querySelectorAll("[data-label]"))el.textContent=local(el.dataset.label);
    for(const el of document.querySelectorAll("[data-hint]")){
      el.title=local(el.dataset.hint);
      el.setAttribute("aria-label",el.title);
    }
    input.placeholder=local("搜索参数、图层、预设或导出项|Search settings, layers, presets and exports");
    input.setAttribute("aria-label",input.placeholder);
    $("openImagery").title=local("卫星取图|Satellite map");
    $("viewMode").setAttribute("aria-label",local("地图图层|Map layer"));
    // The selector lives in the workbar, which is a skip region, so its accessible name is set here.
    $("localeSelect")?.setAttribute("aria-label",local("界面语言|Application language"));
    // The map picker is a skip region (its options are source names and its labels come from data-label
    // pairs), so its placeholder and source selector's accessible name are set here.
    $("photoSource")?.setAttribute("aria-label",local("影像来源|Imagery"));
    const locationInput=$("locationQuery");
    if(locationInput)locationInput.placeholder=local("优胜美地|Yosemite");
    for(const id of ["findAction","runNow","openImagery"])$(id).setAttribute("aria-label",$(id).querySelector("span").textContent);
    syncView();
  }
  language();
  window.addEventListener("geolab:localechange",language);
}
