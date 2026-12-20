import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(specifier === "three"
      ? new URL("../vendor/three/three.module.js", import.meta.url).href
      : specifier.startsWith("three/addons/")
        ? new URL(`../vendor/three/addons/${specifier.slice(13)}`, import.meta.url).href
        : specifier, context);
  }
});

const { localize, translate } = await import("../src/localization.js");
const { PARAMETER_LAYERS, parameterLayerLegend } = await import("../src/parameterLayers.js");
const { WILDLIFE_GUILD_LABELS, wildlifeGuildLabel } = await import("../src/wildlifeLabels.js");
const { WILDLIFE_SPECIES } = await import("../src/landscapeEcology.js");

const HAN = /[\u3400-\u9fff]/;

// The interface is authored in Chinese and translated to English. The DOM translator only reaches text
// nodes and a few attributes, so a label that is authored in English (or translated unconditionally with
// `translate`) stays English in the Chinese interface. These checks hold the static markup and the
// dynamic tables to the same two-language contract.

// 1. The labels that used to be English in the Chinese interface are now Chinese sources with an English
// translation. Each pair is asserted in both directions: the source reads Chinese, and `translate` is
// the English text the English interface showed before.
const STATIC_LABELS = {
  "语言": "Language",
  "界面语言": "Application language",
  "简体中文": "简体中文",
  "X 坐标 (km)": "X km",
  "Y 坐标 (km)": "Y km",
  "水文土壤组 (HSG)": "HSG",
  "叶面积指数 (LAI)": "LAI",
  "饱和导水率 Ksat (mm/hr)": "Ksat mm/hr",
  "有效含水量 AWC (mm)": "AWC mm",
  "地形位置指数 (TPI)": "TPI",
  "前 1 名": "Top 1",
  "前 2 名": "Top 2",
  "前 3 名": "Top 3",
  "Mapzen 地形瓦片 · AWS 开放数据 · 数据来源": "Mapzen Terrain Tiles · AWS Open Data · Credits",
  "优胜美地": "Yosemite",
  "DEM 预览": "DEM preview",
  "影像来源": "Imagery",
  "应急避难中心": "Evacuation shelter",
  "河流育苗设施": "River hatchery",
  "海底水深 m，可多选": "Sea depth (m) · multiple files",
  "地下水埋深 m，可多选": "Water-table depth (m) · multiple files",
  "自动最适区": "Automatic best block",
  "待执行": "Pending",
  "已执行": "Applied"
};
for (const [zh, en] of Object.entries(STATIC_LABELS)) {
  assert.match(zh, HAN, `the source label "${zh}" must be Chinese`);
  assert.equal(translate(zh), en, `"${zh}" must read "${en}" in the English interface`);
  if (en !== "简体中文") assert.doesNotMatch(en, HAN, `the English label for "${zh}" still contains Han characters`);
}

// 2. Those English labels must no longer be authored as English in the markup: a text node or attribute
// in English would be shown as-is in the Chinese interface.
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
for (const pattern of [
  />\s*Top 1\s*</, />\s*AWC mm\s*</, />\s*Ksat mm\/hr\s*</, />\s*X km\s*</, />\s*Y km\s*</,
  />\s*HSG\s*</, />\s*LAI\s*</, />\s*TPI\s*</, />\s*Language\s*</, />\s*Credits\s*</,
  /aria-label="Application language"/, /aria-label="Imagery"/, /aria-label="DEM"/, /placeholder="Yosemite"/
]) {
  assert.doesNotMatch(html, pattern, `index.html still authors an English label: ${pattern}`);
}
for (const source of ["X 坐标 (km)", "Y 坐标 (km)", "水文土壤组 (HSG)", "叶面积指数 (LAI)", "饱和导水率 Ksat (mm/hr)", "有效含水量 AWC (mm)", "地形位置指数 (TPI)", "前 1 名", "前 2 名", "前 3 名", "DEM 预览", "界面语言", "优胜美地"]) {
  assert.ok(html.includes(source), `index.html is missing the Chinese source label "${source}"`);
}

// 3. `localize` follows the active interface language both ways. In Node there is no document, so the
// default English interface applies; a Chinese document must return the source unchanged.
assert.equal(localize("模型目录共"), "Model catalogue:", "without a document the default English interface applies");
globalThis.document = { documentElement: { lang: "zh-CN" } };
try {
  assert.equal(localize("模型目录共"), "模型目录共", "a Chinese interface must keep the Chinese source");
  assert.equal(localize("正在运行驱动扰动审计…"), "正在运行驱动扰动审计…");
} finally {
  delete globalThis.document;
}
assert.equal(localize("正在运行驱动扰动审计…"), "Running driver-perturbation audit…");

// 4. Every parameter layer that carries a key sentence carries it in both languages, and the legend
// exposes the pair the analysis legend chooses from.
for (const entry of PARAMETER_LAYERS) {
  if (entry.note) {
    assert.match(entry.note, HAN, `${entry.id} Chinese note must be Chinese`);
    assert.ok(entry.noteEn && !HAN.test(entry.noteEn), `${entry.id} needs an English note`);
    const legend = parameterLayerLegend(entry.id);
    assert.equal(legend.note, entry.note);
    assert.equal(legend.noteEn, entry.noteEn);
  } else {
    assert.equal(entry.noteEn, "", `${entry.id} has an English note without a Chinese one`);
  }
}

// 5. Every guild the release picker groups by has a Chinese and an English heading; a missing entry
// shows the raw token (`aquatic-omnivore`) in both interfaces.
const guilds = [...new Set(WILDLIFE_SPECIES.map((species) => species.guild))].sort();
assert.ok(guilds.length >= 20, `expected the species list to use many guilds, found ${guilds.length}`);
for (const guild of guilds) {
  assert.ok(WILDLIFE_GUILD_LABELS[guild], `guild ${guild} has no heading`);
  const zh = wildlifeGuildLabel(guild, true);
  const en = wildlifeGuildLabel(guild, false);
  assert.match(zh, HAN, `guild ${guild} has no Chinese heading`);
  assert.ok(en && en !== guild && !HAN.test(en), `guild ${guild} has no readable English heading`);
}
assert.equal(wildlifeGuildLabel("no-such-guild", true), "no-such-guild", "an unknown guild falls back to its token");

console.log(`localization: ${Object.keys(STATIC_LABELS).length} static labels, ${PARAMETER_LAYERS.filter((entry) => entry.note).length} bilingual layer notes, ${guilds.length} guild headings`);
