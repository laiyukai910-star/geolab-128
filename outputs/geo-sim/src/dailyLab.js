import { dailyInputFromLayers, dailyRowsCsv, difficultRunInput, evaluateDailyFlow } from "./dailyHydrology.js";

const $=id=>document.getElementById(id);
import { phrase } from "./interfaceLanguages.js";
const t=(zh,en)=>globalThis.__geoLabLocale?.locale==="zh-CN"?zh:phrase(en);
const fmt=(v,digits=2)=>Number.isFinite(v)?v.toFixed(digits):"—";
const make=(tag,text)=>{
  const node=document.createElement(tag);
  if (text!=null) node.textContent=text;
  return node;
};
function status(message) {
  const notes={
    "missing-daily-forcing":t("缺少逐日降水与气温。","Daily precipitation and temperature required."),
    "missing-drainage-area":t("缺少测站集水面积（km²）。","Gauge drainage area (km²) required."),
    "insufficient-observed-series":t("缺少带日期的实测流量。","Dated gauge discharge required."),
    "multiple-stations":t("请单独导入一个流量测站。","Use a single discharge gauge."),
    "invalid-split":t("留出起点需在气象记录内，且晚于首日。","Holdout must start after the first forcing day and within the record."),
    "invalid-warmup":t("预热期为 0 至 3650 整天。","Warm-up must be 0 to 3650 whole days."),
    "invalid-date-range":t("请核实气象日期跨度。","Check meteorology date span."),
    "no-overlap":t("预热后没有同期有效样本。","No overlapping pairs after warm-up."),
    "sparse-record":t("样本不足：两期各需 30 个配对日，覆盖率至少 80%。","Insufficient support: each period requires 30 pairs and 80% coverage."),
    "undefined-skill":t("序列缺少变化，无法评定技巧。","Insufficient variation for skill assessment.")
  };
  return notes[message]||"";
}

function chart(report) {
  const root=$("dailyChart"), rows=report.rows;
  const canvas=make("canvas"), cursor=make("span"), key=make("div");
  canvas.width=1680; canvas.height=384;
  const c=canvas.getContext("2d");
  c.scale(2,2);
  const x=i=>48+776*i/(rows.length-1);
  const split=report.reference.totalDays;
  const peak=rows.reduce((v,r)=>Math.max(v,r.observedM3s||0,r.simulatedM3s||0),0)||1;
  const y=q=>157-142*q/peak;
  const inspect=i=>{
    const r=rows[i];
    cursor.textContent=r.date+"   "+fmt(r.observedM3s)+" / "+fmt(r.simulatedM3s)+" m³/s";
  };
  const obs=make("b",t("实测","Observed")),sim=make("b",t("集总模拟","Lumped model"));
  obs.style.color="#65d4e4"; sim.style.color="#f6b365";
  key.append(obs,sim,make("b",t("留出期","Holdout")),cursor);
  root.append(key,canvas);
  c.fillStyle="#193b3d"; c.fillRect(x(split),7,824-x(split),150);
  c.font="11px system-ui"; c.textAlign="right";
  for(let k=0;k<=4;k++) {
    const v=peak*k/4;
    c.fillStyle="#9eb7c0"; c.fillText(String(+v.toPrecision(3)),43,y(v)+4);
    c.fillStyle="#43616a"; c.fillRect(48,y(v),776,.6);
  }
  c.textAlign="left"; c.fillStyle="#9eb7c0";
  c.fillText(rows[0].date,48,179);
  c.textAlign="right"; c.fillText(rows.at(-1).date,824,179);
  if (x(split)>185 && x(split)<700) {
    c.textAlign="center"; c.fillText(rows[split].date,x(split),179);
  }
  for(const [field,color] of [["observedM3s",obs.style.color],["simulatedM3s",sim.style.color]]) {
    c.beginPath(); c.lineWidth=1.15; c.strokeStyle=color;
    let down=false;
    rows.forEach((r,i)=>{
      const v=r[field];
      if (!Number.isFinite(v)) { down=false; return; }
      if (!down) c.moveTo(x(i),y(v)); else c.lineTo(x(i),y(v));
      down=true;
    });
    c.stroke();
  }
  inspect(split);
  canvas.onpointermove=e=>inspect(Math.max(0,Math.min(rows.length-1,Math.round((e.offsetX*840/canvas.clientWidth-48)/776*(rows.length-1)))));
}
function table(report) {
  const table=make("table");
  const header=table.createTHead().insertRow();
  for (const text of [t("时段","Period"),t("配对日","Pairs"),t("覆盖率","Coverage"),"KGE","NSE","RMSE · m³/s","MAE · m³/s",t("偏差","Bias"),t("标准差比","SD ratio")]) {
    header.append(make("th",text));
  }
  const body=table.createTBody();
  for(const [title,p] of [[t("参照期","Reference"),report.reference],[t("留出期","Holdout"),report.validation]]) {
    const row=body.insertRow(),m=p.metrics;
    const supported=p.pairedCount>=30 && p.coverage>=.8;
    row.title=p.startDate+" – "+p.endDate;
    for(const v of [title,p.pairedCount+"/"+p.totalDays,fmt(p.coverage*100,1)+"%",
      fmt(supported?m?.kge:null,3),fmt(supported?m?.nse:null,3),fmt(m?.rmseM3s),fmt(m?.maeM3s),
      m?.biasPct!=null?fmt(m.biasPct,1)+"%":"—",fmt(m?.variabilityRatio,3)]) row.insertCell().textContent=v;
  }
  $("dailyScores").append(table);
}
export function setupDailyLab(getLayers,download) {
  const dialog=$("dailyLab"),source=$("dailySource"),start=$("dailyStart"),warmup=$("dailyWarmup");
  let fixture,input,report;
  function render() {
    if (!input) return;
    const r=report=evaluateDailyFlow({...input,validationStart:start.value||input.validationStart,warmupDays:warmup.valueAsNumber},true);
    if (r.period) {
      start.min=r.period.startDate; start.max=r.period.endDate;
      if (!start.value) start.value=r.period.validationStart;
    }
    const example=source.value==="example";
    $("dailyAbout").textContent=[
      example?"USGS 01646000":input.provenance?.site||input.provenance?.observations,
      Number.isFinite(r.areaKm2)?fmt(r.areaKm2,1)+" km²":null,
      example?t("Dulles 单站气象 · 剔除估测流量 "+r.provenance.excludedEstimated+" 日","Dulles point weather · "+r.provenance.excludedEstimated+" estimated flows excluded"):null
    ].filter(Boolean).join(" · ");
    $("dailyState").textContent=status(r.status);
    for (const id of ["dailyScores","dailyChart","dailyAudit"]) $(id).replaceChildren();
    $("dailyCsv").disabled=$("dailyJson").disabled=!r.rows;
    if (!r.rows) return;
    chart(r); table(r);
    const m=r.metrics;
    const info=$("dailyAudit");
    if (m) info.append(make("strong",t("参照期均值基线 RMSE ","Reference-mean RMSE ")+fmt(m.baselineRmseM3s)
      +" m³/s · "+t("均方误差改善 ","MSE skill ")+fmt(100*m.skillVsBaseline,1)+"%"));
    info.append(make("div",t("气象缺日 ","Forcing gaps ")+r.qc.gapDays+t(" · 预热 "," · Warm-up ")+r.qc.warmupDays+
      t(" 日 · 日水量残差最大值 "," d · Max daily residual ")+r.waterBalance.maxDailyResidualMm.toExponential(2)+" mm"));
  }
  async function load() {
    input=null; report=null;
    start.value=""; start.removeAttribute("min"); start.removeAttribute("max");
    for(const id of ["dailyAbout","dailyScores","dailyChart","dailyAudit","dailyState"]) $(id).replaceChildren();
    $("dailyCsv").disabled=$("dailyJson").disabled=true;
    if (source.value==="example") {
      try {
        fixture??=difficultRunInput(await (await fetch(new URL("../examples/difficult-run.json",import.meta.url))).json());
        if(source.value!=="example") return;
        input=fixture;
      } catch {
        $("dailyState").textContent=t("未能加载本地示例。","Local example unavailable.");
        return;
      }
    } else input=dailyInputFromLayers(getLayers());
    render();
  }
  $("openDaily").onclick=()=>{
    source.value=getLayers()?.calibration?.observedSeries?.samples?.length?"current":"example";
    dialog.showModal();
    load();
  };
  start.onchange=warmup.onchange=render;
  source.onchange=load;
  $("dailyCsv").onclick=()=>download("geolab-daily.csv","text/csv;charset=utf-8",dailyRowsCsv(report.rows));
  $("dailyJson").onclick=()=>{
    const {rows,...summary}=report;
    download("geolab-daily.json","application/json",JSON.stringify(summary,null,2));
  };
  window.addEventListener("geolab:localechange",()=>{ if (dialog.open) render(); });
}
