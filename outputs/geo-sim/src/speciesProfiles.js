import { PLANT_SPECIES_ROWS } from "./plantSpeciesData.js";
import { ANIMAL_SPECIES_ROWS } from "./animalSpeciesData.js";

const taxonId = (name) => name.toLowerCase().replaceAll(/[^a-z]+/g, "-");
const limits = (min, max) => Object.freeze([min, max]);
const centered = (min, max) => limits((min + max) / 2, (max - min) / 2);
const inRange = (value, [min, max]) => Number.isFinite(value) && value >= min && value <= max;
const TREE_FORMS = new Set(["oak", "maple", "birch", "willow", "cedar", "pine", "umbrella",
  "palm", "fan-palm", "ground-palm", "bamboo", "running-bamboo"]);

export const PLANT_SPECIES = Object.freeze(Object.entries(PLANT_SPECIES_ROWS).flatMap(([region, rows]) =>
  rows.map(([scientificName, labelEn, labelZh, form, habitat, loC, hiC, loRain, hiRain, maxElevationM,
    heightM, crownRatio, leafColor, barkColor, leafScale]) => Object.freeze({
    id: `plant:${taxonId(scientificName)}`, scientificName, labelEn, labelZh, form, habitat, region,
    temperatureC: limits(loC, hiC), precipitationMm: limits(loRain, hiRain), maxElevationM,
    heightM, crownRatio, leafColor, barkColor, leafScale, woody: TREE_FORMS.has(form)
  }))));

const NICHE = Object.freeze({
  forest: { vegetation: [.71, .41], wetness: [.49, .48], slope: [.26, .68] },
  open: { vegetation: [.35, .48], wetness: [.35, .45], slope: [.16, .59] },
  dry: { vegetation: [.24, .38], wetness: [.23, .46], slope: [.18, .65] },
  wet: { vegetation: [.52, .48], wetness: [.80, .38], slope: [.13, .61] },
  rock: { vegetation: [.38, .49], wetness: [.36, .46], slope: [.58, .65] },
  alpine: { vegetation: [.30, .43], wetness: [.41, .52], slope: [.36, .70] },
  shore: { vegetation: [.19, .41], wetness: [.68, .49], slope: [.12, .59] }
});

const DIET = new Map(Object.entries({
  "prionailurus-bengalensis": "mesopredator", "vulpes-corsac": "mesopredator",
  "otocolobus-manul": "mesopredator", "prionailurus-viverrinus": "riparian-predator",
  "martes-martes": "mesopredator", "bubo-bubo": "aerial-predator",
  "canis-latrans": "mesopredator", "lynx-rufus": "mesopredator", "haliaeetus-leucocephalus": "aerial-predator",
  "leopardus-pardalis": "mesopredator", "pteronura-brasiliensis": "riparian-predator",
  "acinonyx-jubatus": "apex-predator", "crocuta-crocuta": "apex-predator",
  "dasyurus-maculatus": "mesopredator", "ornithorhynchus-anatinus": "riparian-predator",
  "vulpes-rueppellii": "mesopredator", "felis-margarita": "mesopredator",
  "lycalopex-culpaeus": "mesopredator", "leopardus-geoffroyi": "mesopredator",
  "vulpes-lagopus": "mesopredator", "gulo-gulo": "mesopredator", "bubo-scandiacus": "aerial-predator",
  "pygoscelis-adeliae": "marine-bird", "leptonychotes-weddellii": "marine-predator",
  "plecoglossus-altivelis": "aquatic-omnivore", "labeo-rohita": "aquatic-omnivore",
  "siganus-guttatus": "aquatic-omnivore", "colossoma-macropomum": "aquatic-omnivore",
  "oreochromis-niloticus": "aquatic-omnivore", "garra-rufa": "aquatic-omnivore",
  "acanthurus-triostegus": "aquatic-omnivore", "amphiprion-percula": "aquatic-omnivore"
}));
const GRAZERS = new Set(["ungulate", "giraffe", "bovine", "rhino", "tapir", "marsupial", "camelid", "red-panda"]);

export const ANIMAL_SPECIES = Object.freeze(Object.entries(ANIMAL_SPECIES_ROWS).flatMap(([region, rows]) =>
  rows.map(([scientificName, labelEn, labelZh, geometryClass, habitat, loC, hiC, heightOrDepth,
    adultBodyMassKg, density, movementKmPerDay, bodyScale, colorHex, shape, morphotypeIndex = 0]) => {
    const id = taxonId(scientificName);
    const water = habitat === "freshwater" || habitat === "marine";
    const niche = NICHE[habitat] ?? NICHE.wet;
    const guild = DIET.get(id) ?? (water ? "aquatic-predator"
      : GRAZERS.has(geometryClass) ? "large-herbivore" : "omnivore");
    return Object.freeze({
      id, scientificName, labelEn, labelZh, geometryClass, habitat, regions: Object.freeze([region]),
      temperatureC: limits(loC, hiC), temperature: centered(loC, hiC), density, movementKmPerDay, bodyScale,
      colorHex, shape: Object.freeze(shape), morphotypeIndex, adultBodyMassKg, guild, growth: adultBodyMassKg > 150 ? .095 : .21,
      maxElevationM: water ? null : heightOrDepth, elevation: water ? limits(0, 200) : limits(heightOrDepth * .32, heightOrDepth * .75),
      ...niche, roughness: habitat === "rock" ? limits(.55, .6) : limits(.30, .62),
      humanTolerance: habitat === "open" ? .30 : .15,
      aquaticAffinity: water ? 1 : habitat === "wet" || habitat === "shore" ? .52 : .06,
      ...(water ? {
        aquaticEnvironment: habitat, depthRangeM: Object.freeze(heightOrDepth),
        salinityRange: habitat === "marine" ? limits(25, 40) : limits(0, 1)
      } : {})
    });
  })));

export const SPECIMEN_PROFILES = Object.freeze([...PLANT_SPECIES, ...ANIMAL_SPECIES]);
export const SPECIMEN_BY_ID = new Map(SPECIMEN_PROFILES.map(profile => [profile.id, profile]));

export function nativeToTemplate(profile, template) {
  return !template || template === "global_custom" || profile.region === template || profile.regions?.includes(template);
}

export function plantSpeciesFit(profile, site, template) {
  if (site.landFraction === 0 || !nativeToTemplate(profile, template) || !inRange(site.temperatureC, profile.temperatureC) ||
      !inRange(site.precipitationMm, profile.precipitationMm) || !(site.elevationM <= profile.maxElevationM)) return 0;
  if (profile.habitat === "wet" && !site.wet || profile.habitat === "shore" && !site.shore) return 0;
  if (profile.habitat === "forest" && !site.forest || profile.habitat === "dry" && site.wet) return 0;
  if (profile.habitat === "alpine" && site.temperatureC > 7 && site.elevationM < profile.maxElevationM * .38) return 0;
  if (profile.woody && profile.habitat === "forest" && !site.tree && profile.heightM > 6) return 0;
  const needles = profile.form === "cedar" || profile.form === "pine";
  if (profile.woody && (site.needleOnly && !needles || site.broadleafOnly && needles)) return 0;
  if (!profile.woody && site.tree && profile.heightM < 0.9) return 0;
  const climateFit = ([lo, hi], v) => 1 - .65 * Math.abs(2 * (v - lo) / (hi - lo) - 1);
  const standingTree = profile.woody && !site.tree && profile.heightM > 6 ? .16 : 1;
  return climateFit(profile.temperatureC, site.temperatureC) * climateFit(profile.precipitationMm, site.precipitationMm) * standingTree;
}

export function animalLandFit(profile, site) {
  if (!inRange(site.temperatureC, profile.temperatureC) || !(site.elevationM <= profile.maxElevationM)
      || !(site.landFraction >= .2)) return false;
  switch (profile.habitat) {
    case "forest": return site.vegetation >= .34 && site.canopyM >= 3.5;
    case "open": return site.canopyM <= 9 && site.vegetation >= .1 && site.vegetation <= .78;
    case "dry": return site.aridity <= .68 && site.canopyM <= 6 && site.vegetation <= .57;
    case "wet": return site.wet;
    case "rock": return site.slopeDeg >= 12 || site.elevationM >= profile.maxElevationM * .32;
    case "alpine": return site.canopyM <= 5 && (site.temperatureC <= 7 || site.elevationM >= profile.maxElevationM * .39);
    case "shore": return site.shore;
    default: return false;
  }
}

export function speciesCellSite(model, index, seaLevel, network = model.landscapeNetwork) {
  const elevationM = model.height[index];
  const landFraction = elevationM > seaLevel ? 1 : 0;
  const temperatureC = model.temperature?.[index];
  const precipitationMm = model.precipitation?.[index];
  const canopyM = model.surface?.canopyHeight?.[index] ?? 0;
  const cover = model.surface?.landCover?.[index];
  const potentialEt = model.surface?.potentialEvapotranspiration?.[index];
  const block = network?.blocks?.[
    Math.floor(Math.floor(index / model.n) / network.blockCellSize) * network.gridSize
      + Math.floor((index % model.n) / network.blockCellSize)
  ];
  const water = block?.aquaticAreaKm2;
  return {
    elevationM, landFraction, temperatureC, precipitationMm, canopyM,
    vegetation: model.surface?.vegetation?.[index] ?? 0,
    slopeDeg: model.slope?.[index] ?? 0,
    impervious: model.surface?.imperviousFraction?.[index] ?? 0,
    aridity: potentialEt > 0 ? precipitationMm / potentialEt : block?.aridityIndex ?? Infinity,
    wet: cover === 90 || cover === 95 || model.surface?.vegetationType?.[index] === 7 ||
      (water?.freshwater > 0 && model.wetnessIndex?.[index] >= 9),
    shore: landFraction === 1 && elevationM <= seaLevel + 35 && water?.marine > 0
  };
}
