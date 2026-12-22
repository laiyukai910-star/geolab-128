import * as icons from "../vendor/maps/icons.js";

const $=id=>document.getElementById(id);
const zh=()=>globalThis.__geoLabLocale?.locale==="zh-CN";
import { phrase } from "./interfaceLanguages.js";
const label=pair=>phrase(pair.split("|")[zh()?0:1]);
// The calibration comparison reports a source token; the overview shows the name a reader can read.
const COMPARISON_SOURCE_LABELS=Object.freeze({
  "model-outlet":["模型出口","Model outlet"],
  "nearest-modeled-channel":["最近模型河道","Nearest modelled channel"],
  "gage-nearest-channel":["站点最近河道","Gauge nearest channel"]
});
const comparisonSourceName=value=>{
  const pair=COMPARISON_SOURCE_LABELS[value];
  return pair?pair[zh()?0:1]:value;
};

export function bindOverview(getStats){
  const bar=$("overview"),fold=$("metricsFold"),more=$("metricsMore");
  const toggle=shown=>{
    $("metricStrip").hidden=!shown;
    fold.setAttribute("aria-expanded",String(shown));
  };
  fold.onclick=()=>toggle($("metricStrip").hidden);
  more.onclick=()=>{
    const full=$("metricStrip").hidden || !bar.classList.contains("all-metrics");
    toggle(true);
    bar.classList.toggle("all-metrics",full);
    more.setAttribute("aria-expanded",String(full));
    more.querySelector("span").dataset.label=full?"关键数据|Summary":"完整数据|All metrics";
    more.querySelector("span").textContent=label(more.querySelector("span").dataset.label);
    $("metricStrip").scrollTop=0;
  };
  window.addEventListener("geolab:localechange",()=>renderOverview(getStats()));
}

export function renderOverview(s){
  if(!s)return;
  const target=$("metricStrip"),content=document.createDocumentFragment();
  const climate=s.hazards?.seasonalState||s.hazards?.eventDynamics?.seasonalState;
  const hazards=s.hazards,eco=s.landscapeNetwork,wild=s.wildlife,sub=s.subsurface;
  const pulse=hazards?.eventDynamics?.currentYearPulses,cal=s.calibration;
  const hydro=s.hydraulicDiagnostics,budget=s.waterBudget,gpu=globalThis.__geoLabGpuStats;
  const format=(x,d=0,unit="")=>Number.isFinite(x)?(Math.abs(x)<.5*10**(-d)?0:x).toLocaleString(globalThis.__geoLabLocale?.locale || "en-US",
    {maximumFractionDigits:d,minimumFractionDigits:d})+unit:null;
  const pct=x=>Number.isFinite(x)?format(x*100,0,"%"):null;
  const index=x=>format(x,2);
  function group(icon,name,color,rows){
    const part=document.createElement("section"),header=document.createElement("h3");
    header.style.color=color;
    header.append(icons.createElement(icons[icon],{width:15,height:15,"stroke-width":1.9}),label(name));
    part.append(header);
    for(const [key,value] of rows){
      if(value==null||value==="")continue;
      const row=document.createElement("div"),k=document.createElement("span"),v=document.createElement("strong");
      k.textContent=label(key);v.textContent=value;
      row.append(k,v);part.append(row);
    }
    content.append(part);
  }
  group("Mountain","地貌与地层|Terrain","#ffd399",[
    ["最高点|Peak",format(s.maxElevation,0," m")],["最低点|Low",format(s.minElevation,0," m")],
    ["平均坡度|Slope",format(s.meanSlope,1,"°")],["陆地占比|Land",pct(s.landFraction)],
    ["地下分层|Layers",sub&&sub.layerCount+" / "+format(sub.depthM,0," m")],
    ["平均高程|Mean",format(s.meanElevation,0," m")],["粗糙度|Roughness",format(s.meanRoughness,1," m")],
    ["裂隙风险|Fracture",index(sub?.meanFractureRisk)],["工程风险|Engineering",index(sub?.meanEngineeringRisk)],
    ["地下可信|Support",index(sub?.meanVoxelObservedSupport)],["钻孔校准|Boreholes",sub?.externalControl?.matchedObservationCount],
    ["地貌|Landform",s.terrainPreset?.active?(zh()?s.terrainPreset.labelZh:s.terrainPreset.geomorphologyPreset):null],
    ["景区|Scenic site",s.terrainPreset?.scenicPreset!=="none"?(zh()?s.terrainPreset?.scenicLabelZh:s.terrainPreset?.scenicPreset):null]]);
  group("CloudSun","气候与大气|Climate","#b3d3ff",[
    ["平均气温|Temperature",format(s.meanTemperature,1," °C")],["年降水|Rainfall",format(s.meanPrecipitation,0," mm")],
    ["平均风速|Wind",format(s.meanWindSpeed,1," m/s")],["年蒸散|Actual ET",format(s.meanActualEvapotranspiration,0," mm")],
    ["主气候|Climate",$("metricStrip").dataset.climate],
    ["日序|Day",climate?.dayOfYear],["积雪|Snow",format(climate?.meanSnowpackMm,1," mm")],
    ["ET30|ET30",format(climate?.meanPotentialEtMm,1," mm")],
    ["边界年|Boundary year",s.meteorologyBoundary?.selectedYear],["暴雨系数|Storm factor",index(s.meteorologyBoundary?.hazardMultipliers?.flood)]]);
  group("Waves","河流与水文|Hydrology","#78d7ff",[
    ["主河道|Main stem",format(s.mainChannelLengthKm,1," km")],["汇流|Routing",s.flowRouting==="dinf"?"D∞":s.flowRouting?.toUpperCase()],
    ["河道流速|Velocity",format(hydro?.meanChannelVelocityMs,2," m/s")],["最宽估算|Max width",format(hydro?.normalDepth?.maximumWidthM,1," m")],
    ["水位埋深|Water table",format(sub?.meanWaterTableDepthM,1," m")],
    ["径流系数|Runoff",index(s.meanRunoffCoefficient)],["入渗|Infiltration",index(s.meanInfiltrationCapacity)],
    ["含水潜势|Aquifer",index(sub?.meanAquiferPotential)],["Q/P|Q/P",index(budget?.outletRunoffCoefficientByVolume)],
    ["水量余项|Residual",format(budget?.residualPctOfInput,3,"%")],["河网约束|Constraints",s.externalFlowlines?.constrainedCellCount]]);
  group("TreePine","植被与生态|Ecology","#87e2b2",[
    ["叶面积指数|LAI",format(s.meanLeafAreaIndex,1)],["碳储量|Carbon",format(s.meanBiomassCarbonKgM2,1," kg/m²")],
    ["生态区块|Blocks",format(eco?.blockCount)],["区块连通|Connectivity",index(eco?.meanConnectivity)],
    ["生态完整性|Integrity",pct(wild?.ecologicalIntegrityIndex)],
    ["植被韧性|Resilience",index(s.meanVegetationResilience)],["面积闭合|Closure",format(eco?.mapAreaClosurePct,1,"%")],
    ["地表情景|Patches",s.externalSurfacePatches?.affectedCellCount],["人造影响|Built cells",s.externalInfrastructure?.affectedCellCount]]);
  group("Activity","种群与风险|Life & hazards","#ffa99d",[
    ["活跃物种|Species",wild&&wild.activeSpeciesCount+" / "+wild.speciesCount],["种群估算|Population",format(wild?.totalPopulationEstimate)],
    ["迁徙廊道|Corridors",format(wild?.migrationLinkCount)],["综合风险|Risk",index(hazards?.meanCurrentCompositeHazard??hazards?.meanCompositeHazard)],
    ["强侵蚀区|Erosion",format(hydro?.highErosionAreaKm2,1," km²")],
    ["有效物种|Diversity q1",format(wild?.hillNumberQ1,1)],["当年事件|Events",index(hazards?.eventDynamics?.meanCurrentEventComposite)],
    ["洪水脉冲|Flood",index(pulse?.flood)],["干旱脉冲|Drought",index(pulse?.drought)],
    ["野火脉冲|Fire",index(pulse?.wildfire)],["滑坡脉冲|Landslide",index(pulse?.landslide)]]);
  group("Database","数据与验证|Diagnostics","#bfbafa",[
    ["观测支持|Obs. support",pct(s.dataConfidence?.meanObservedSupport)],["物理门控|Checks",pct(s.physicalCoupling?.processIntegrityIndex)],
    ["过程联动|Coupling",pct(s.physicalCoupling?.couplingIntegrityIndex)],
    ["演算年份|Year",s.timeProgression&&format(s.timeProgression.currentYear??s.timeProgression.years)+" / "+format(s.timeProgression.years)],
    ["图形|Graphics",gpu?.webglVersion],["GPU|GPU",gpu&&label(gpu.hardwareAccelerated===false?"兼容|Fallback":"硬件|Hardware")],
    ["校准偏差|Bias",format(cal?.biasPct,1,"%")],["校准评分|Score",index(cal?.advisor?.overallScore)],
    ["留出 KGE|Holdout KGE",index(cal?.hydrograph?.metrics?.kge)],["面积差|Area bias",format(cal?.drainageArea?.areaBiasPct,1,"%")],
    ["站河距|Gauge",format(cal?.gageLocation?.nearestRiverDistanceKm,2," km")],["比对来源|Source",cal?.comparison?.comparisonSource?comparisonSourceName(cal.comparison.comparisonSource):null]]);
  target.replaceChildren(content);
}
