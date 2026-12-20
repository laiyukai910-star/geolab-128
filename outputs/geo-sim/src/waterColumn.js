// Scenario Kd in m^-1. Depth is always physical, never scene-exaggerated.
export function attenuation(params) {
  const k = Number(params?.lightAttenuation ?? .10);
  return Number.isFinite(k) ? Math.max(.02,Math.min(2,k)) : .10;
}

export function waterColumn(model, site, params) {
  const i = site.index;
  const marine = site.environment === "marine";
  const transport = Math.max(0, Math.min(3, model.hydraulics?.sedimentTransportIndex?.[i] ?? 0));
  const velocity = marine ? null : model.hydraulics?.flowVelocity?.[i] ?? 0;
  const kd = attenuation(params) + (marine ? 0 : .12 + .15 * transport);
  const vol = model.subsurface;
  const scale = vol ? (vol.gridN-1)/(model.n-1) : 0;
  const column = vol ? Math.round(i%model.n*scale) + Math.round(Math.floor(i/model.n)*scale)*vol.gridN : 0;
  const bedrock = vol?.columnBedrockDepthM?.[column];
  const slope = model.slope?.[i];
  const hardBed = Number.isFinite(bedrock) && Number.isFinite(slope)
    ? bedrock <= 1.5 || slope > 12 : null;
  return { kd, bottomLight: Math.exp(-kd*site.depthM), lightDepthM: Math.log(100)/kd,
    velocity, hardBed, bedrockDepthM: bedrock ?? null };
}

export function benthicCommunity(site) {
  if (site.environment === "freshwater") {
    return site.salinityPSU <= 1 && site.depthM >= .25 && site.temperatureC >= 5 && site.temperatureC <= 31
      && site.bottomLight >= .12 && site.velocity < .65 && site.hardBed === false ? "pondweed" : null;
  }
  if (site.environment !== "marine" || site.hardBed == null ||
      site.depthM < 1 || site.depthM > 30 || site.salinityPSU < 28 || site.salinityPSU > 40) return null;
  if (site.hardBed === false) {
    return site.bottomLight >= .15 && site.temperatureC >= 8 && site.temperatureC <= 31 ? "seagrass" : null;
  }
  if (site.temperatureC >= 21 && site.temperatureC <= 30 && site.bottomLight >= .08) return "coral";
  return site.temperatureC >= 4 && site.temperatureC <= 20 && site.bottomLight >= .03 ? "kelp" : null;
}

// A habitat modifier, not a population estimate. Unknown substrate must not imply a reef.
export function resourceWeight(species, site) {
  if (!Number.isFinite(site.bottomLight)) return 1;
  if (species.id === "reef_fish" || species.id === "reef_octopus") {
    return site.community === "coral" ? 1 : site.hardBed === true ? .4 : .12;
  }
  if (species.geometryClass === "mussel") return site.velocity > 1.5 ? .15 : .9;
  if (species.guild === "aquatic-omnivore") return .60 + .4 * Math.sqrt(site.bottomLight);
  return 1;
}
