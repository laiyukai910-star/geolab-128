/*
 * Guild headings for the wildlife release picker and species readouts.
 *
 * Optgroup labels are attributes rather than text nodes, so the DOM translator never reaches them: a
 * guild heading has to carry both names itself. The table covers every guild in WILDLIFE_SPECIES —
 * including the aquatic, benthic, filter-feeding and plankton guilds that the first table missed, which
 * is why the release picker showed raw tokens such as `aquatic-omnivore`.
 */
export const WILDLIFE_GUILD_LABELS = Object.freeze({
  "large-herbivore": Object.freeze(["大型草食动物", "Large herbivore"]),
  "mountain-herbivore": Object.freeze(["山地草食动物", "Mountain herbivore"]),
  "small-herbivore": Object.freeze(["小型草食动物", "Small herbivore"]),
  "specialist-herbivore": Object.freeze(["专食性草食动物", "Specialist herbivore"]),
  "riparian-herbivore": Object.freeze(["滨岸草食动物", "Riparian herbivore"]),
  grazer: Object.freeze(["食草动物", "Grazer"]),
  browser: Object.freeze(["食叶动物", "Browser"]),
  megaherbivore: Object.freeze(["巨型草食动物", "Megaherbivore"]),
  omnivore: Object.freeze(["杂食动物", "Omnivore"]),
  "large-omnivore": Object.freeze(["大型杂食动物", "Large omnivore"]),
  "apex-predator": Object.freeze(["顶级捕食者", "Apex predator"]),
  mesopredator: Object.freeze(["中型捕食者", "Mesopredator"]),
  "riparian-predator": Object.freeze(["滨岸捕食者", "Riparian predator"]),
  "aerial-predator": Object.freeze(["猛禽", "Aerial predator"]),
  "aerial-scavenger": Object.freeze(["空中食腐动物", "Aerial scavenger"]),
  "marine-predator": Object.freeze(["海洋捕食者", "Marine predator"]),
  "wetland-bird": Object.freeze(["湿地鸟类", "Wetland bird"]),
  "marine-bird": Object.freeze(["海鸟", "Marine bird"]),
  frugivore: Object.freeze(["果食与种子扩散者", "Frugivore"]),
  "ecosystem-engineer": Object.freeze(["生态系统工程师", "Ecosystem engineer"]),
  "aquatic-omnivore": Object.freeze(["水生杂食动物", "Aquatic omnivore"]),
  "aquatic-predator": Object.freeze(["水生捕食者", "Aquatic predator"]),
  "benthic-omnivore": Object.freeze(["底栖杂食动物", "Benthic omnivore"]),
  "benthic-predator": Object.freeze(["底栖捕食者", "Benthic predator"]),
  "filter-feeder": Object.freeze(["滤食动物", "Filter feeder"]),
  "plankton-predator": Object.freeze(["浮游生物捕食者", "Plankton predator"])
});

/** The guild heading in the requested interface language; unknown guilds fall back to the token. */
export function wildlifeGuildLabel(guild, chinese = true) {
  const pair = WILDLIFE_GUILD_LABELS[guild];
  return pair ? pair[chinese ? 0 : 1] : guild;
}
