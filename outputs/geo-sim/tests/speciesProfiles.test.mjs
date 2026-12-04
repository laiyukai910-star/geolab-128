import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { SPECIMEN_PROFILES, PLANT_SPECIES, ANIMAL_SPECIES, plantSpeciesFit, animalLandFit, speciesCellSite } from "../src/speciesProfiles.js";
import { CONTINENT_TEMPLATES } from "../src/continentTemplates.js";
import { buildLandscapeBlockNetwork, buildWildlifeState } from "../src/landscapeEcology.js";
import { planLocalVegetationStands } from "../src/localVegetationStands.js";
import { aquaticFit } from "../src/aquaticHabitats.js";

registerHooks({resolve(specifier, context, nextResolve) {
  return nextResolve(specifier === "three" ? new URL("../vendor/three/three.module.js", import.meta.url).href : specifier, context);
}});
const { ORGANISM_KINDS } = await import("../src/organismGeometry.js");
const { createBotanicalGeometry, speciesBotanicalKind } = await import("../src/botanicalModels.js");
const templates = new Set(CONTINENT_TEMPLATES.map(row => row.id));
assert.ok(SPECIMEN_PROFILES.length >= 300);
assert.equal(new Set(SPECIMEN_PROFILES.map(row => row.scientificName)).size, SPECIMEN_PROFILES.length);
assert.equal(new Set(SPECIMEN_PROFILES.map(row => row.id)).size, SPECIMEN_PROFILES.length);

const midpoint = ([a,b]) => (a+b)/2;
const forms = new Set();
for (const plant of PLANT_SPECIES) {
  assert.ok(templates.has(plant.region), plant.id);
  assert.ok(plant.heightM > 0 && plant.crownRatio > 0 && plant.leafScale > 0, plant.id);
  assert.ok(plant.precipitationMm[1] > plant.precipitationMm[0], plant.id);
  const site = {temperatureC:midpoint(plant.temperatureC),precipitationMm:midpoint(plant.precipitationMm),
    elevationM:plant.maxElevationM*.6, kind:plant.woody?"broadleaf":"grass",
    tree:plant.woody, forest:true, wet:plant.habitat==="wet", shore:true};
  assert.ok(plantSpeciesFit(plant,site,plant.region)>0,plant.id);
  assert.equal(plantSpeciesFit(plant,{...site,temperatureC:plant.temperatureC[1]+20},plant.region),0,plant.id);
  assert.equal(plantSpeciesFit(plant,site,plant.region==="antarctica_plateau"?"europe_alpine":"antarctica_plateau"),0,plant.id);
  if (!forms.has(plant.form)) {
    forms.add(plant.form);
    const mesh=createBotanicalGeometry(speciesBotanicalKind(plant),"high",0,plant);
    assert.equal(mesh.getAttribute("botanicalLeaf").count,mesh.getAttribute("position").count);
    assert.ok([...mesh.boundingBox.min,...mesh.boundingBox.max].every(Number.isFinite));
    assert.ok(Math.abs(mesh.boundingBox.max.y - .5) < 1e-6);
    mesh.dispose();
  }
}
for (const animal of ANIMAL_SPECIES) {
  assert.ok(templates.has(animal.regions[0]),animal.id);
  assert.ok(ORGANISM_KINDS.includes(animal.geometryClass),animal.id);
  assert.ok(animal.temperatureC[0]<animal.temperatureC[1] && animal.shape.every(v=>Number.isFinite(v)&&v>0),animal.id);
  if (animal.aquaticEnvironment) {
    const site = {environment:animal.aquaticEnvironment,depthM:midpoint(animal.depthRangeM),
      temperatureC:midpoint(animal.temperatureC),salinityPSU:midpoint(animal.salinityRange)};
    assert.ok(aquaticFit(animal,site)>0,animal.id);
    assert.equal(aquaticFit(animal,{...site,environment:site.environment==="marine"?"freshwater":"marine"}),0,animal.id);
  }
}

const n=24;
const array = v=>new Float32Array(n*n).fill(v);
const height = array(660);
for(let y=0;y<n;y++)for(let x=0;x<6;x++)height[y*n+x]=-10;
const model={n,sizeKm:12,areaKm2:144,cellSizeKm:12/(n-1),height,temperature:array(11),precipitation:array(1020),
  wetnessIndex:array(7),slope:array(15),surface:{landCover:array(43),vegetationType:array(3),
    vegetation:array(.66),canopyHeight:array(16),imperviousFraction:array(.03),potentialEvapotranspiration:array(910)}};
const params={seed:75,seaLevel:0,continentTemplate:"europe_alpine",wildlifeMaxAgents:220};
const network=buildLandscapeBlockNetwork(model,params,{gridSize:8});
model.landscapeNetwork=network;
const stands=planLocalVegetationStands(model,1,0,params);
assert.ok(new Set(stands.map(stand=>stand.speciesId).filter(Boolean)).size>=5);
assert.deepEqual(stands,planLocalVegetationStands(model,1,0,params));
assert.ok(stands.filter(stand=>stand.speciesId).every(stand=>PLANT_SPECIES.find(row=>row.id===stand.speciesId).region==="europe_alpine"));
const incompatible=planLocalVegetationStands(model,1,0,{...params,continentTemplate:"antarctica_plateau"});
assert.ok(incompatible.every(stand=>!stand.speciesId));
const fauna=buildWildlifeState(model,params);
const profileById=new Map(ANIMAL_SPECIES.map(row=>[row.id,row]));
const newAgents=fauna.agents.filter(row=>profileById.has(row.speciesId));
assert.ok(newAgents.length>0);
for(const agent of newAgents){
  const record=profileById.get(agent.speciesId);
  assert.equal(record.regions[0],"europe_alpine");
  if(agent.waterSite)assert.ok(aquaticFit(record,agent.waterSite)>0);
  else{
    const col=Math.round(agent.xKm/model.sizeKm*(n-1)),row=Math.round(agent.yKm/model.sizeKm*(n-1));
    assert.ok(height[row*n+col]>0 && animalLandFit(record,speciesCellSite(model,row*n+col,0)),record.id);
  }
}
const released=buildWildlifeState(model,{...params,wildlifeReleases:[{
  batchId:"invalid-shore",speciesId:"capreolus-capreolus",count:10,targetBlockId:9999
}]});
assert.equal(released.releaseOutcomes[0]?.survivingCount,0);
console.log(`${PLANT_SPECIES.length} plant and ${ANIMAL_SPECIES.length} animal profiles validated across ${forms.size} plant forms`);
