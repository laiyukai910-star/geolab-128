import { LAYER_LEGENDS, CLIMATES, aspectColor } from "./geoEngine.js";
import { translate } from "./localization.js";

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

export function updateAnalysisLegend(canvas, model, mode) {
  current = [canvas, model, mode];
  let root = canvas.parentElement.nextElementSibling;
  if (!root?.classList.contains("analysis-legend")) {
    root = element("section", "analysis-legend");
    root.setAttribute("data-i18n-skip", "");
    canvas.parentElement.after(root);
  }
  const legend = legendDescription(model, mode);
  const chinese = globalThis.__geoLabLocale?.locale === "zh-CN";
  const key = JSON.stringify([legend, chinese]);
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
  root.setAttribute("aria-label", chinese ? "图例" : "Legend");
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
  if (legend.kind === "classes") {
    const list = element("div", "analysis-legend-classes");
    list.tabIndex = 0;
    list.setAttribute("role", "list");
    list.setAttribute("aria-label", text(legend.titleZh));
    legend.colors.forEach((color, index) => {
      const label = !chinese && legend.labelsEn ? legend.labelsEn[index] : text(legend.labels?.[index] ?? String(index));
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
    bar.style.backgroundImage = `linear-gradient(to right, ${colors.map(rgb).join(",")})`;
    bar.setAttribute("aria-hidden", "true");
    const ticks = element("div", "analysis-legend-ticks");
    const number = new Intl.NumberFormat(chinese ? "zh-CN" : "en", { maximumSignificantDigits: 3,
      notation: Math.max(Math.abs(legend.min || 0), Math.abs(legend.max || 0)) >= 10000 ? "compact" : "standard" });
    const labels = wheel ? (chinese ? ["北", "东", "南", "西", "北"] : ["N", "E", "S", "W", "N"])
      : [legend.min, legend.scale === "log" ? Math.sqrt(legend.min * legend.max) : (legend.min + legend.max) / 2, legend.max].map(value => number.format(value));
    labels.forEach((label, index) => {
      const tick = element("span", "", label);
      tick.style.left = `${index / (labels.length - 1) * 100}%`;
      ticks.append(tick);
    });
    root.append(bar, ticks);
    if (legend.scale === "log") root.append(element("div", "analysis-legend-scale", chinese ? "对数刻度" : "Logarithmic scale"));
  }
  // Any key may carry a sentence as well as a scale: which end means "more", or why the
  // domain is scenario-relative rather than fixed.
  if (legend.note) {
    root.append(element("p", "analysis-legend-note", chinese ? legend.note : (legend.noteEn || legend.note)));
  }
  if (legend.background) root.append(row(legend.background, chinese ? "无河道" : "No channel"));
}

window.addEventListener("geolab:localechange", () => {
  if (current) updateAnalysisLegend(...current);
});
