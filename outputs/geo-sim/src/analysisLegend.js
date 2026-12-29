import { LAYER_LEGENDS, CLIMATES, aspectColor } from "./geoEngine.js";
import { localize as translate } from "./localization.js";
import { phrase } from "./interfaceLanguages.js";
import { layerAsciiGrid } from "./layerScale.js";

let current = null;
const renderKeys = new WeakMap();
const climateNames = {
  SEA: "Water", Af: "Tropical rainforest", "Am/Aw": "Monsoon / savanna", BWh: "Hot desert",
  BSh: "Hot semi-arid", BWk: "Cold desert", BSk: "Cold semi-arid", Cfa: "Humid subtropical",
  Cfb: "Temperate oceanic", "Csa/Csb": "Mediterranean", "Dfa/Dfb": "Humid continental",
  ET: "Tundra / alpine", EF: "Ice cap", H: "Highland"
};
const rgb = color => `rgb(${color.join(",")})`;
const element = (tag, className, text) => {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

export function legendDescription(model, mode) {
  if (mode !== "climate") return LAYER_LEGENDS[mode] || null;
  const used = new Set(model?.climate || []);
  const entries = CLIMATES.filter(item => used.has(item.id));
  return entries.length ? { titleZh: "气候带", kind: "classes",
    colors: entries.map(item => item.color), labels: entries.map(item => `${item.code} ${item.name}`),
    labelsEn: entries.map(item => `${item.code} ${climateNames[item.code] || item.code}`) } : null;
}

export function updateAnalysisLegend(canvas, model, mode, display) {
  current = [canvas, model, mode, display];
  let root = canvas.parentElement.nextElementSibling;
  if (!root?.classList.contains("analysis-legend")) {
    root = element("section", "analysis-legend");
    root.setAttribute("data-i18n-skip", "");
    canvas.parentElement.after(root);
  }
  renderLegend(root, display?.legend ?? legendDescription(model,mode));
}

function renderLegend(root, legend) {
  const chinese = globalThis.__geoLabLocale?.locale === "zh-CN";
  const key = JSON.stringify([legend, globalThis.__geoLabLocale?.locale]);
  if (renderKeys.get(root) === key) return;
  renderKeys.set(root, key);
  root.hidden = !legend;
  root.replaceChildren();
  if (!legend) return;
  const text = source => {
    if (chinese) return source;
    const translated = source === "级" ? "Order" : translate(source);
    return translated.charAt(0).toUpperCase() + translated.slice(1);
  };
  // Unit symbols are case-sensitive — mm/a is millimetres a year and Mm/a is megametres a year — so a
  // unit is translated but never re-cased, unlike a title or a class name.
  const unitText = source => (chinese ? source : (source === "级" ? "Order" : translate(source)));
  root.setAttribute("aria-label", local("图例","Legend"));
  const header = element("div", "analysis-legend-heading");
  header.append(element("strong", "analysis-legend-title", text(legend.titleZh)));
  if (legend.unitZh && legend.unitZh !== "—") {
    header.append(element("span", "analysis-legend-unit", unitText(legend.unitZh)));
  }
  root.append(header);
  const row = (color, label) => {
    const item = element("div", "analysis-legend-item");
    const swatch = element("span", "analysis-legend-swatch");
    swatch.style.backgroundColor = rgb(color);
    swatch.setAttribute("aria-hidden", "true");
    item.append(swatch, element("span", "analysis-legend-label", label));
    return item;
  };
  if (legend.stats && (!legend.stats.count || legend.constant && legend.method !== "locked" && legend.method !== "fixed")) {
    root.append(row(legend.constantColor, legend.stats.count
      ? local("全区一致 ","Uniform ") + format(legend.stats.min) : local("无有效陆地数据","No valid land values")));
  } else if (legend.kind === "classes") {
    const list = element("div", "analysis-legend-classes");
    list.tabIndex = 0;
    list.setAttribute("role", "list");
    list.setAttribute("aria-label", text(legend.titleZh));
    legend.colors.forEach((color, index) => {
      const label = !chinese && legend.labelsEn ? phrase(legend.labelsEn[index]) : text(legend.labels?.[index] ?? String(index));
      const item = row(color, label);
      item.setAttribute("role", "listitem");
      list.append(item);
    });
    root.append(list);
  } else if (legend.kind === "note") {
    // A layer can be real and readable while having no single scale to print: flow
    // accumulation is normalised per scenario, and a stratigraphic column is a
    // composite. Those keys carry the gradient where there is one and always carry the
    // sentence that says what the colours mean, because a blank key is not a key.
    if (Array.isArray(legend.colors) && legend.colors.length >= 2) {
      const bar = element("div", "analysis-legend-ramp");
      bar.style.backgroundImage = `linear-gradient(to right, ${legend.colors.map(rgb).join(",")})`;
      bar.setAttribute("aria-hidden", "true");
      root.append(bar);
    }
  } else {
    const wheel = legend.kind === "wheel";
    const colors = wheel ? Array.from({ length: 49 }, (_, i) => aspectColor(i / 48 * 360)) : legend.colors;
    const bar = element("div", "analysis-legend-ramp");
    const gradient = `linear-gradient(to right, ${colors.map(rgb).join(",")})`;
    bar.style.backgroundImage = gradient;
    if (legend.histogram) {
      const plot = element("div", "layer-histogram");
      const peak = Math.max(...legend.histogram,1);
      for (const count of legend.histogram) {
        const bin = element("i", "");
        bin.style.height = (100*count/peak)+"%";
        bin.title = count.toLocaleString();
        plot.append(bin);
      }
      plot.title = local("分布样本数 ","Histogram sample ") + legend.stats.sampled;
      root.append(plot);
    }
    bar.setAttribute("aria-hidden", "true");
    const ticks = element("div", "analysis-legend-ticks");
    const number = new Intl.NumberFormat(globalThis.__geoLabLocale?.locale || "en", { maximumSignificantDigits: 3,
      notation: Math.max(Math.abs(legend.min || 0), Math.abs(legend.max || 0)) >= 10000 ? "compact" : "standard" });
    const labels = wheel ? ({"zh-CN":["北","东","南","西","北"],ru:["С","В","Ю","З","С"],ja:["北","東","南","西","北"]}[globalThis.__geoLabLocale?.locale] ?? ["N","E","S","W","N"])
      : [legend.min, legend.scale === "log" ? Math.sqrt(legend.min * legend.max) : (legend.min + legend.max) / 2, legend.max]
        .map(value => legend.stats ? format(value, legend.max-legend.min) : number.format(value));
    labels.forEach((label, index) => {
      const tick = element("span", "", label);
      tick.style.left = `${index / (labels.length - 1) * 100}%`;
      ticks.append(tick);
    });
    root.append(bar, ticks);
    if (legend.stats) {
      const label = [scaleName(legend.method), legend.scale === "log" ? local("对数","Log") : local("线性","Linear")];
      if (legend.stats.min < legend.min || legend.stats.max > legend.max) label.push(local("端点截色","Clipped"));
      root.append(element("div","analysis-legend-scale",label.join(" · ")));
      if(legend.contourM)root.append(element("div","analysis-legend-scale",
        local("等高距","Contour interval")+" "+legend.contourM+" m · "+local("计曲线","Index")+" "+Number((5*legend.contourM).toPrecision(6))+" m"));
    } else if (legend.scale === "log") root.append(element("div", "analysis-legend-scale", local("对数刻度","Logarithmic scale")));
  }
  // Any key may carry a sentence as well as a scale: which end means "more", or why the
  // domain is scenario-relative rather than fixed.
  if (legend.note && root.id!=="mapKeyScale") {
    root.append(element("p", "analysis-legend-note", chinese ? legend.note : (legend.noteEn || legend.note)));
  }
  if (legend.background) root.append(row(legend.background, local("无河道","No channel")));
  if (legend.stats) {
    const keys = element("div","layer-masks");
    if (legend.separateZero) keys.append(row(legend.masks.dry,"0"));
    if (legend.stats.water) keys.append(row(legend.masks.sea,local("水域","Water")));
    if (legend.stats.nodata) keys.append(row(legend.masks.missing,local("缺测","No data")));
    if (keys.childElementCount) root.append(keys);
  }
}

window.addEventListener("geolab:localechange", () => {
  if (current) updateAnalysisLegend(...current);
  if (mapState) updateMapKey(...mapState);
});

let mapState, lastDisplay;
const byId = id => document.getElementById(id);
const local = (zh,en) => globalThis.__geoLabLocale?.locale==="zh-CN" ? zh : phrase(en);
function format(v,span) {
  if (!Number.isFinite(v)) return "—";
  const digits = span>0 ? Math.min(8,Math.max(3,Math.ceil(Math.log10(Math.abs(v)/span))+2)) : 4;
  return Math.abs(v)>=1e5 || (v!==0 && Math.abs(v)<.001) ? v.toExponential(2) : String(+v.toPrecision(digits));
}
function scaleName(method) {
  return { auto:local("自适应","Adaptive"), fixed:local("参考量程","Reference range"),
    full:local("全值域","Full range"), locked:local("锁定色阶","Locked scale") }[method];
}
function thresholdResult() {
  const display = mapState?.[2];
  const result = display?.exceedance(byId("layerThreshold").valueAsNumber);
  byId("saveLayerMask").disabled=!result;
  byId("thresholdResult").textContent = !result ? "—"
    : format(result.km2)+" km² · "+(100*result.fraction).toFixed(2)+"% "+local("有效区","of valid area");
  return result;
}
export function updateMapKey(model,mode,display) {
  mapState = [model,mode,display];
  const key = display?.legend ?? legendDescription(model,mode);
  const root = byId("mapKey"), details = byId("mapStats");
  root.hidden = !key;
  renderLegend(byId("mapKeyScale"),key);
  details.hidden = !display || !key?.stats?.count;
  if (details.hidden) { lastDisplay=null; return; }
  const {stats} = key;
  const range = byId("layerRange");
  range.setAttribute("aria-label",local("色阶范围","Colour range"));
  range.replaceChildren(...["auto","full","fixed","locked"].map(name=>{
    const option = new Option(scaleName(name),name);
    option.disabled = name==="fixed" && !key.fixedAvailable || name==="locked" && !(key.min<key.max);
    return option;
  }));
  range.value=key.method;
  const input = byId("layerThreshold");
  input.setAttribute("aria-label",local("面积统计下限","Area threshold"));
  if (display.mode!==lastDisplay?.mode) input.value = +stats.p50.toPrecision(6);
  lastDisplay = display;
  const summary=byId("layerSummary");
  summary.replaceChildren();
  for (const [title,v] of [[local("最低","Min"),stats.min],[local("中位","P50"),stats.p50],
    [local("最高","Max"),stats.max],[local("面均值","Area mean"),stats.mean],
    [local("有效区","Area")+" km²",stats.km2],[local("有效点","Nodes"),stats.count]]) {
    const item = element("div","",title);
    item.append(element("strong","",title===local("有效点","Nodes") ? String(v) : format(v)));
    item.title=String(v);
    summary.append(item);
  }
  if (details.open) thresholdResult();
}

export function setupMapKey(renderer,download,repaint) {
  renderer.layerSettings = {};
  byId("layerRange").onchange = e => {
    const [,mode,display] = mapState;
    const {min,max,scale,separateZero,centered} = display.legend;
    renderer.layerSettings[mode] = e.target.value==="locked" ? {min,max,scale,separateZero,centered} : e.target.value;
    repaint();
  };
  byId("layerThreshold").onchange = thresholdResult;
  byId("layerThreshold").oninput = () => {
    byId("saveLayerMask").disabled=!Number.isFinite(byId("layerThreshold").valueAsNumber);
    byId("thresholdResult").textContent="…";
  };
  byId("mapStats").ontoggle = () => { if (byId("mapStats").open) thresholdResult(); };
  for(const id of ["saveLayerGrid","saveLayerMask"]) {
    const btn=byId(id);
    btn.onclick=async()=>{
      const [model,mode,display]=mapState;
      const cutoff=id==="saveLayerMask"?byId("layerThreshold").valueAsNumber:null;
      if (!display || cutoff!==null && !Number.isFinite(cutoff)) return;
      btn.disabled=true;
      try {
        const blob=await layerAsciiGrid(model,display,cutoff);
        download("geolab-"+mode+(cutoff===null?"":"-gte-"+cutoff)+".asc",blob.type,blob);
      } finally { btn.disabled=false; }
    };
  }
  byId("saveLayerStats").onclick = () => {
    const [model,mode,display] = mapState;
    download("geolab-"+mode+"-statistics.json","application/json",JSON.stringify({
      layer:mode, n:model.n, spacingKm:model.cellSizeKm, seaLevelM:renderer.params.seaLevel,
      seed:renderer.params.seed, legend:display.legend, exceedance:thresholdResult(),
      method:"Finite land nodes >= threshold. Half edges, quarter corners. Quantiles and histogram use a deterministic reservoir; area and extrema use all nodes."
    },null,2));
  };
}
