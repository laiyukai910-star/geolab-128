/*
 * Display names for the model catalogue.
 *
 * The catalogue lists every family the workspace can draw. Its entries used to carry raw pipeline ids as
 * their "Chinese" label, so a Chinese reader saw `setback-tower`, `wildlife-organism-bat` and
 * `tree_default_fall` in the picker, and an English reader saw the same ids. The two name tables below
 * give each entry a name in both interface languages; the procedural families reuse the placement
 * vocabulary in `proceduralAssets.js` where one exists, so a tower that the sandbox calls 退台高层塔楼 is
 * called the same thing in the catalogue.
 */

import { semanticAssetLabelZh } from "./proceduralAssets.js";

const pair = (table) => Object.freeze(Object.fromEntries(
  Object.entries(table).map(([key, [zh, en]]) => [key, Object.freeze({ zh, en })])
));

// The 50 organism morphotypes, matching ORGANISM_KINDS. The names follow the specimen picker in the
// landscape drawer; the morphotype entries added after it are named here for the first time.
const ORGANISM_NAMES = pair({
  "fish-trout": ["溪流鳟鱼型", "Trout"],
  "fish-perch": ["淡水鲈鱼型", "Perch"],
  "fish-reef": ["珊瑚礁鱼型", "Reef fish"],
  "fish-pike": ["狗鱼型", "Pike"],
  "fish-mackerel": ["鲭鱼型", "Mackerel"],
  ray: ["近岸鳐鱼型", "Ray"],
  octopus: ["礁栖章鱼型", "Octopus"],
  jelly: ["钵水母型", "Jellyfish"],
  crab: ["近岸蟹型", "Shore crab"],
  mussel: ["淡水蚌型", "Freshwater mussel"],
  bat: ["蝙蝠", "Bat"],
  fern: ["蕨类", "Fern"],
  fungus: ["菌类", "Fungus"],
  coral: ["枝状珊瑚", "Branching coral"],
  kelp: ["海藻", "Kelp"],
  ungulate: ["有蹄类", "Ungulate"],
  canid: ["犬科", "Canid"],
  feline: ["猫科", "Feline"],
  bear: ["熊类", "Bear"],
  boar: ["野猪类", "Boar"],
  bird: ["鸟类", "Bird"],
  raptor: ["猛禽", "Raptor"],
  penguin: ["企鹅", "Penguin"],
  elephant: ["象类", "Elephant"],
  giraffe: ["长颈鹿", "Giraffe"],
  bovine: ["牛科", "Bovine"],
  marsupial: ["有袋类", "Marsupial"],
  "small-mammal": ["小型哺乳类", "Small mammal"],
  human: ["人类", "Human"],
  "semi-aquatic": ["半水栖类", "Semi-aquatic"],
  "red-fox": ["赤狐", "Red fox"],
  "river-otter": ["水獭", "River otter"],
  "european-badger": ["欧洲獾", "European badger"],
  "plant-oak": ["栎树型", "Oak"],
  "plant-birch": ["桦树型", "Birch"],
  "plant-cedar": ["红柏型", "Redcedar"],
  "plant-heath": ["石南灌丛", "Heath shrub"],
  "plant-cattail": ["香蒲", "Cattail"],
  "plant-bunchgrass": ["丛生禾草", "Bunchgrass"],
  squirrel: ["松鼠", "Squirrel"],
  duck: ["鸭类", "Duck"],
  wader: ["涉禽", "Wader"],
  rhino: ["犀类", "Rhino"],
  tapir: ["貘类", "Tapir"],
  hedgehog: ["刺猬", "Hedgehog"],
  platypus: ["鸭嘴兽", "Platypus"],
  ratite: ["平胸鸟类", "Ratite"],
  armadillo: ["犰狳", "Armadillo"],
  camelid: ["骆驼科", "Camelid"],
  "red-panda": ["小熊猫", "Red panda"]
});

// The loose anatomical parts the fallback animal assembly draws (the kinds after `wildlife-`). Some are
// only used by the generic terrestrial assembly; they are still registered procedural families.
const WILDLIFE_PART_NAMES = pair({
  torso: ["躯干", "Torso"],
  head: ["头部", "Head"],
  muzzle: ["口鼻", "Muzzle"],
  ear: ["耳", "Ear"],
  eye: ["眼", "Eye"],
  "leg-cluster": ["腿簇", "Leg cluster"],
  "leg-pair": ["腿对", "Leg pair"],
  wing: ["翼", "Wing"],
  neck: ["颈", "Neck"],
  beak: ["喙", "Beak"],
  talon: ["爪", "Talon"],
  tail: ["尾", "Tail"],
  "flat-tail": ["扁尾", "Flat tail"],
  "feather-tail": ["羽尾", "Feather tail"],
  antler: ["鹿角", "Antler"],
  horn: ["角", "Horn"],
  tusk: ["獠牙", "Tusk"],
  trunk: ["象鼻", "Trunk"],
  mane: ["鬃毛", "Mane"]
});

// A few procedural kinds carry a specific placement label first that reads oddly for the whole family in
// a model list; these overrides keep the family name general.
const PROCEDURAL_NAME_OVERRIDES = pair({
  "truss-tower": ["桁架塔", "Truss tower"],
  "stone-retaining-wall": ["石砌挡墙", "Stone retaining wall"]
});

// Kenney Nature Kit: 32 bundled models. The manifest carries English ids and descriptions; these are the
// Chinese and readable English names for the picker.
const CC0_NAMES = Object.freeze({
  tree_default: { zh: "阔叶树", en: "Broadleaf tree", descriptionZh: "阔叶树冠" },
  tree_default_dark: { zh: "深色阔叶树", en: "Dark broadleaf tree", descriptionZh: "深色阔叶树冠" },
  tree_default_fall: { zh: "秋色阔叶树", en: "Autumn broadleaf tree", descriptionZh: "秋色阔叶树冠" },
  tree_cone: { zh: "针叶树", en: "Conifer", descriptionZh: "针叶树" },
  tree_cone_dark: { zh: "深色针叶树", en: "Dark conifer", descriptionZh: "深色针叶树" },
  tree_cone_fall: { zh: "秋色针叶树", en: "Autumn conifer", descriptionZh: "秋色针叶树" },
  tree_pineDefaultA: { zh: "松树", en: "Pine", descriptionZh: "松树" },
  tree_pineRoundA: { zh: "圆冠松树", en: "Round-crowned pine", descriptionZh: "圆冠松树" },
  tree_thin: { zh: "细干树", en: "Slender-trunk tree", descriptionZh: "细干树" },
  tree_blocks: { zh: "块状树冠", en: "Blocky canopy", descriptionZh: "块状树冠" },
  rock_largeA: { zh: "巨石 A", en: "Boulder A", descriptionZh: "巨石" },
  rock_largeC: { zh: "巨石 C", en: "Boulder C", descriptionZh: "巨石" },
  rock_smallA: { zh: "卵石 A", en: "Cobble A", descriptionZh: "卵石" },
  rock_smallC: { zh: "卵石 C", en: "Cobble C", descriptionZh: "卵石" },
  stone_largeA: { zh: "石块 A", en: "Stone block A", descriptionZh: "石块" },
  stone_smallA: { zh: "石片 A", en: "Stone chip A", descriptionZh: "石片" },
  cliff_block_rock: { zh: "崖壁岩块", en: "Cliff rock block", descriptionZh: "崖壁岩块" },
  cliff_block_stone: { zh: "崖壁石块", en: "Cliff stone block", descriptionZh: "崖壁石块" },
  plant_bush: { zh: "灌木", en: "Shrub", descriptionZh: "灌木" },
  plant_bushDetailed: { zh: "细叶灌木", en: "Detailed shrub", descriptionZh: "细叶灌木" },
  grass: { zh: "草丛", en: "Grass tuft", descriptionZh: "草丛" },
  grass_large: { zh: "大草丛", en: "Large grass tuft", descriptionZh: "大草丛" },
  flower_redA: { zh: "红花", en: "Red flower", descriptionZh: "花" },
  flower_purpleA: { zh: "紫花", en: "Purple flower", descriptionZh: "花" },
  mushroom_red: { zh: "红蘑菇", en: "Red mushroom", descriptionZh: "菌类" },
  stump_round: { zh: "树桩", en: "Round stump", descriptionZh: "树桩" },
  log: { zh: "倒木", en: "Fallen log", descriptionZh: "倒木" },
  tent_detailedOpen: { zh: "营地帐篷", en: "Open camp tent", descriptionZh: "营地帐篷" },
  campfire_logs: { zh: "篝火木柴", en: "Campfire logs", descriptionZh: "篝火" },
  fence_planks: { zh: "木栅栏", en: "Timber fence", descriptionZh: "木栅栏" },
  sign: { zh: "路标牌", en: "Waymark sign", descriptionZh: "路标牌" },
  bridge_wood: { zh: "木桥", en: "Timber bridge", descriptionZh: "木桥" }
});

const CC0_CATEGORY_ZH = Object.freeze({ tree: "树木", rock: "岩石", plant: "植物", human: "人工设施" });

const MATERIAL_CLASS_NAMES = pair({
  mineral: ["矿物", "mineral"],
  organic: ["有机", "organic"],
  water: ["水体", "water"],
  glass: ["玻璃", "glass"],
  metal: ["金属", "metal"],
  masonry: ["砌体", "masonry"],
  wildlife: ["野生动物", "wildlife"],
  technical: ["工程构件", "technical"]
});

const TIER_NAMES = pair({
  high: ["高", "High"],
  ultra: ["超高", "Ultra"],
  exhaustive: ["穷尽", "Exhaustive"],
  closeup: ["特写", "Close-up"]
});

/** The catalogue's description of what its previews are, in both interface languages. */
export const CATALOG_REPRESENTATION = Object.freeze({
  zh: "展示资产，非实测标本",
  en: "display asset, not a surveyed specimen"
});

function titleWords(kind) {
  return String(kind).split("-").map((word, index) =>
    index === 0 ? word.charAt(0).toUpperCase() + word.slice(1) : word
  ).join(" ");
}

/** Names for a procedural family id, including `wildlife-organism-*` and `wildlife-*` part kinds. */
export function proceduralKindNames(kind) {
  const override = PROCEDURAL_NAME_OVERRIDES[kind];
  if (override) return override;
  const semantic = semanticAssetLabelZh(kind);
  if (semantic) return { zh: semantic, en: titleWords(kind) };
  if (kind.startsWith("wildlife-organism-")) {
    const name = ORGANISM_NAMES[kind.slice("wildlife-organism-".length)];
    if (name) return { zh: `野生动物 · ${name.zh}`, en: `Wildlife · ${name.en}` };
  }
  if (kind.startsWith("wildlife-")) {
    const name = WILDLIFE_PART_NAMES[kind.slice("wildlife-".length)];
    if (name) return { zh: `野生动物部件 · ${name.zh}`, en: `Wildlife part · ${name.en}` };
  }
  return { zh: kind, en: titleWords(kind) };
}

export function organismKindNames(kind) {
  return ORGANISM_NAMES[kind] ?? { zh: kind, en: titleWords(kind) };
}

export function catalogMaterialName(materialClass, chinese) {
  const name = MATERIAL_CLASS_NAMES[materialClass];
  return name ? name[chinese ? "zh" : "en"] : String(materialClass ?? "");
}

export function catalogTierName(tier, chinese) {
  const name = TIER_NAMES[tier];
  return name ? name[chinese ? "zh" : "en"] : String(tier ?? "");
}

/** Names and descriptions for a bundled CC0 model from the collection manifest. */
export function cc0ModelNames(model) {
  const name = CC0_NAMES[model.id];
  const categoryZh = CC0_CATEGORY_ZH[model.category] ?? model.category ?? "";
  if (name) {
    return {
      zh: name.zh,
      en: name.en,
      descriptionZh: `${categoryZh} · ${name.descriptionZh}`,
      descriptionEn: `${model.category} · ${model.description ?? ""}`
    };
  }
  return {
    zh: model.id,
    en: model.id,
    descriptionZh: `${categoryZh} · ${model.description ?? ""}`,
    descriptionEn: `${model.category} · ${model.description ?? ""}`
  };
}

export const CATALOG_NAME_TABLES = Object.freeze({
  organisms: Object.keys(ORGANISM_NAMES),
  wildlifeParts: Object.keys(WILDLIFE_PART_NAMES),
  bundled: Object.keys(CC0_NAMES),
  materialClasses: Object.keys(MATERIAL_CLASS_NAMES),
  tiers: Object.keys(TIER_NAMES)
});
