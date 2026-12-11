import assert from "node:assert/strict";
import {registerHooks} from "node:module";
registerHooks({resolve(s,c,next){return next(s==="three"?new URL("../vendor/three/three.module.js",import.meta.url).href:s.startsWith("three/addons/")?new URL(`../vendor/three/addons/${s.slice(13)}`,import.meta.url).href:s,c)}});
const THREE = await import("three");
const {
  ASSET_SURFACE_CLASSES, ASSET_SURFACE_VERSION, ASSET_SURFACE_FEATURES,
  applyAssetSurfaceFinish, assetSurfacePattern, assetSurfaceDiagnostics
} = await import("../src/assetSurfaceFinish.js");
const {proceduralMaterialProfile, proceduralMaterialClass, PROCEDURAL_ASSET_KINDS} = await import("../src/assetPipeline.js")
  .then(async assetPipeline => ({...assetPipeline, ...(await import("../src/proceduralAssets.js"))}));
const {supportsAssetSurfaceFinish} = await import("../src/proceduralAssets.js");

// The shader a material would compile, taken from the same chunk source three uses, so a pattern that
// no longer finds its hook fails here instead of silently rendering a flat asset.
function compile(material, source = THREE.ShaderLib.standard) {
  const shader = {uniforms:{}, vertexShader:source.vertexShader, fragmentShader:source.fragmentShader};
  material.onBeforeCompile(shader);
  return shader;
}
const HOOKS = ["#include <color_fragment>","#include <roughnessmap_fragment>","#include <metalnessmap_fragment>","#include <normal_fragment_maps>"];

// 1. Coverage: every class the pipeline can assign resolves to a real pattern, and the variants a kind
//    can select resolve too. A class that fell back would draw one asset family with another's finish.
for (const materialClass of ASSET_SURFACE_CLASSES) {
  const pattern = assetSurfacePattern(materialClass, "");
  assert.ok(pattern.source, `material class ${materialClass} must have a finish pattern`);
  assert.match(pattern.source, /diffuseColor|finishRoughnessDelta|finishRelief/, `${materialClass} must write a shading result`);
}
for (const kind of PROCEDURAL_ASSET_KINDS) {
  const materialClass = proceduralMaterialClass(kind);
  assert.ok(ASSET_SURFACE_CLASSES.includes(materialClass), `${kind} resolved to unhandled class ${materialClass}`);
  const pattern = assetSurfacePattern(materialClass, kind);
  assert.ok(pattern.source, `asset kind ${kind} (${materialClass}) must resolve to a pattern`);
  for (const match of pattern.source.matchAll(/smoothstep\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,/g)) {
    assert.ok(Number(match[1]) < Number(match[2]), `${kind}: smoothstep literal edges must increase`);
  }
  // The renderer only attaches a finish to a kind it recognises. A one-word slug such as `levee` or
  // `bioswale` was rejected by an earlier hyphen-requiring test and drew a flat material in the live
  // sandbox while every test still passed; this is that regression, asserted per kind.
  assert.ok(supportsAssetSurfaceFinish(kind), `${kind} must be recognised as an asset family that carries a finish`);
}
assert.equal(supportsAssetSurfaceFinish("基础风险裙边"), false, "a Chinese diagnostic overlay name is not an asset family");
assert.equal(supportsAssetSurfaceFinish(""), false);
assert.equal(supportsAssetSurfaceFinish(null), false);
assert.equal(supportsAssetSurfaceFinish("levee"), true, "a one-word asset kind must still carry a finish");
assert.deepEqual(assetSurfacePattern("mineral","snow-drift").variant, "snow");
assert.deepEqual(assetSurfacePattern("mineral","talus-cluster").variant, "rock");
assert.deepEqual(assetSurfacePattern("mineral","levee").variant, "earth");
assert.deepEqual(assetSurfacePattern("mineral","stone-retaining-wall").variant, "masonry-stone");
assert.deepEqual(assetSurfacePattern("mineral","unlisted-mineral").variant, "rock", "an unnamed mineral asset is rock");
assert.deepEqual(assetSurfacePattern("organic","layered-conifer").variant, "canopy");
assert.deepEqual(assetSurfacePattern("organic","crossed-grass").variant, "grass");
assert.deepEqual(assetSurfacePattern("organic","irregular-shrub").variant, "shrub");
assert.deepEqual(assetSurfacePattern("organic","fluted-trunk").variant, "bark");
// A paved surface, a roof, a sports field, a timber and a woven screen each had the wrong finish
// before: paved kinds and sleepers were drawing courses of brick.
assert.equal(proceduralMaterialClass("crowned-road"), "masonry");
assert.deepEqual(assetSurfacePattern("masonry","crowned-road").variant, "pavement");
assert.deepEqual(assetSurfacePattern("masonry","grooved-runway").variant, "pavement");
assert.deepEqual(assetSurfacePattern("masonry","station-platform").variant, "pavement");
assert.equal(proceduralMaterialClass("hipped-roof"), "mineral", "a roof is fired or cut mineral, not a wall");
assert.deepEqual(assetSurfacePattern("mineral","hipped-roof").variant, "roof");
assert.equal(proceduralMaterialClass("rail-sleeper"), "organic", "a sleeper is timber");
assert.deepEqual(assetSurfacePattern("organic","rail-sleeper").variant, "timber");
assert.equal(proceduralMaterialClass("stadium-field"), "organic", "a pitch is turf");
assert.deepEqual(assetSurfacePattern("organic","stadium-field").variant, "turf");
assert.equal(proceduralMaterialClass("windbreak-screen"), "organic", "a screen is woven textile");
assert.deepEqual(assetSurfacePattern("organic","windbreak-screen").variant, "fabric");
assert.deepEqual(assetSurfacePattern("organic","market-awning").variant, "fabric");
const newVariants = ["masonry:pavement","mineral:roof","organic:turf","organic:timber","organic:fabric"];
const variantSources = new Set(newVariants.map(key => assetSurfacePattern(key.split(":")[0], {
  pavement:"crowned-road", roof:"hipped-roof", turf:"stadium-field", timber:"rail-sleeper", fabric:"windbreak-screen"
}[key.split(":")[1]]).source));
assert.equal(variantSources.size, newVariants.length, "each new surface must be its own pattern body");
// The four mineral variants must be different bodies, not one body under four names.
assert.equal(new Set(["rock","snow","earth","masonry-stone"].map(v=>assetSurfacePattern("mineral",v==="rock"?"fractured-rock":v==="snow"?"snow-drift":v==="earth"?"levee":"stone-retaining-wall").source)).size,4);
assert.deepEqual(ASSET_SURFACE_FEATURES.masonryCourse,0.035);
assert.ok(Object.values(ASSET_SURFACE_FEATURES).every(value=>value>0&&value<1),"feature proportions are fractions of the instance");

// 2. Every class compiles against the real chunk source, keeps its hooks, and writes only the three
//    quantities the finish owns plus the shaded colour.
const specimens = {
  masonry:"courtyard-midrise", metal:"process-tank", glass:"curtain-wall", technical:"beveled-marking",
  organic:"broadleaf-canopy", wildlife:"wildlife-torso", water:"rippled-water", mineral:"fractured-rock"
};
const keys = new Set();
for (const [materialClass,kind] of Object.entries(specimens)) {
  const material = new THREE.MeshPhysicalMaterial({vertexColors:true});
  const returned = applyAssetSurfaceFinish(material, materialClass, {kind});
  assert.equal(returned, material, "the finish must modify and return the material it was given");
  assert.equal(material.userData.surfaceFinish.version, ASSET_SURFACE_VERSION);
  assert.equal(material.userData.surfaceFinish.materialClass, materialClass);
  assert.equal(material.userData.surfaceFinish.fallback, false, `${materialClass} must not use the fallback pattern`);
  assert.deepEqual(material.userData.surfaceFinish.heightRange, [-0.5,0.5], "procedural assets keep the unit-envelope default");
  const key = material.customProgramCacheKey();
  assert.match(key, new RegExp(`geolab-asset-surface-v${ASSET_SURFACE_VERSION}:${materialClass}:`));
  keys.add(key);
  const shader = compile(material);
  for (const hook of HOOKS) {
    assert.equal(shader.fragmentShader.split(hook).length - 1, 1, `${materialClass} must keep exactly one ${hook} include`);
  }
  assert.match(shader.vertexShader, /#include <begin_vertex>\n\s*mat4 finishWorld = modelMatrix;/);
  assert.match(shader.vertexShader, /finishWorld = modelMatrix \* instanceMatrix;/, "instanced copies must carry their own transform");
  assert.match(shader.vertexShader, /finishHeight = clamp\(\(position\.y - finishHeightMin\) \/ finishHeightSpan, 0\.0, 1\.0\)/);
  assert.match(shader.fragmentShader, /vec3 fs = finishMetres \/ finishRefM;/, "patterns are written in instance proportions");
  assert.match(shader.fragmentShader, /float fp = max\(length\(dFdx\(fs\)\), length\(dFdy\(fs\)\)\);/);
  assert.match(shader.fragmentShader, /finishSeedN = vec3\(/, "identical copies must be decorrelated");
  assert.match(shader.fragmentShader, /roughnessFactor = clamp\(roughnessFactor \+ finishRoughnessDelta, 0\.02, 0\.99\);/);
  assert.match(shader.fragmentShader, /metalnessFactor = clamp\(metalnessFactor \* finishMetalnessScale, 0\.0, 1\.0\);/);
  assert.match(shader.fragmentShader, /normal = finishPerturbNormal\(normal, finishRelief\);/);
  assert.doesNotMatch(shader.fragmentShader, /if \(finishRelief !=/, "derivatives must run in uniform control flow");
  assert.match(shader.vertexShader, /finishMetres = position \* finishSizeM;/, "patterns rotate with object axes");
  assert.match(shader.vertexShader, /normal \/ max\(finishSizeM/, "nonuniform scales require inverse normal scaling");
  assert.match(shader.fragmentShader, /materialFilteredRoughness\(roughnessFactor, finishBaseNormal, normal\)/);
  // The finish is a display layer: it must not reach for an attribute a scan or a template may lack.
  assert.doesNotMatch(shader.vertexShader, /attribute vec[234] (?!constructionResponse)/, `${materialClass} must not require a new attribute`);
  assert.doesNotMatch(shader.fragmentShader, /\$\{/, `${materialClass} must not ship an unsubstituted template`);
  // three declares the vColor varying in <color_pars_fragment>, which is included after <common>. A
  // finish that reads it any earlier compiles to "undeclared identifier" and the asset disappears.
  const vColorUse = shader.fragmentShader.indexOf("vColor");
  if (vColorUse >= 0) {
    const declaration = shader.fragmentShader.indexOf("#include <color_pars_fragment>");
    assert.ok(declaration >= 0 && vColorUse > declaration,
      `${materialClass} must read vColor only after three has declared it`);
  }
  // The finish perturbs the authored physical response instead of replacing it with a constant.
  assert.doesNotMatch(shader.fragmentShader, /roughnessFactor\s*=\s*[0-9]/, `${materialClass} must not hard-code a roughness`);
  assert.doesNotMatch(shader.fragmentShader, /metalnessFactor\s*=\s*[0-9]/, `${materialClass} must not hard-code a metalness`);
}
assert.equal(keys.size, Object.keys(specimens).length, "each class must own a distinct program");

// 3. Class and variant detail: the pattern that distinguishes an asset family has to be in its shader.
const shaderFor = (materialClass,kind,options={}) => compile(applyAssetSurfaceFinish(new THREE.MeshPhysicalMaterial(),materialClass,{kind,...options})).fragmentShader;
assert.match(shaderFor("masonry","courtyard-midrise"), /masonryBed=finishLines/);
assert.match(shaderFor("masonry","courtyard-midrise"), /masonryWarp=/, "courses must not be a ruled grid");
assert.match(shaderFor("metal","process-tank"), /metalSeam=max\(finishLines/);
assert.match(shaderFor("metal","process-tank"), /finishMetalnessScale\*=\(1\.0-metalOxide/);
assert.match(shaderFor("glass","curtain-wall"), /glassPanel=finishHash/);
assert.match(shaderFor("technical","beveled-marking"), /technicalWear=/);
assert.match(shaderFor("water","rippled-water"), /waterFoam=/);
assert.match(shaderFor("mineral","snow-drift"), /snowSparkle=/);
assert.match(shaderFor("mineral","fractured-rock"), /rockMoss=/);
assert.match(shaderFor("mineral","levee"), /earthRill=/);
assert.match(shaderFor("mineral","stone-retaining-wall"), /stoneJoint=max\(finishLines/);
const canopy = shaderFor("organic","broadleaf-canopy");
assert.match(canopy, /finishFoliage=clamp\(smoothstep\(-0\.02,0\.09,vColor\.g-vColor\.r\)/, "foliage and wood are separated by the vertex colour the reader sees");
assert.match(canopy, /mix\(canopyTimber,canopyFoliage\*canopyDepth,finishFoliage\)/, "a complete tree carries both its crown and its trunk");
assert.match(shaderFor("organic","fluted-trunk"), /barkCrack=smoothstep/);
assert.match(shaderFor("organic","crossed-grass"), /grassTip=smoothstep/);
assert.match(shaderFor("organic","irregular-shrub"), /shrubClump=/);
assert.match(shaderFor("wildlife","wildlife-torso"), /wildlifeFleece=/);

// 5b. Nature, not just family. A material class says which family a surface belongs to; a variant says
//     what it is made of. Twenty-one metal kinds shared one brushed sheet pattern and thirty-nine
//     masonry kinds shared one brick course, which drew the same surface on a cable, a lattice tower,
//     a painted mast, a gel-coated blade, a bridge pier and a tunnel lining.
const NATURES = {
  "metal:structural": ["rail-profile", /steelRoll=finishWave/, /steelRusting=/],
  "metal:galvanised": ["electrical-gantry", /zincSpangle=finishWave/, /zincStain=/],
  "metal:painted": ["streetlight", /paintChip=smoothstep/, /paintBleed=/],
  "metal:strand": ["braided-cable", /strandCos=cos\(strandTwist\)/, /strandGroove=/],
  "metal:composite": ["turbine-blade", /compositeWeave=finishWave/, /finishMetalnessScale\*=0\.12/],
  "masonry:concrete": ["bridge-pier", /boardMark=finishLines/, /tieHole=smoothstep/],
  "masonry:render": ["evacuation-shelter", /trowelSwirl=finishWave/, /crackLine=/],
  "technical:paving": ["patterned-plaza", /slabJoint=max\(finishLines/, /paveRef|pavingRef|slabPolish/],
  "glass:horticultural": ["greenhouse-bay", /condBand=smoothstep/, /algalFilm=/]
};
const natureBodies = new Set();
for (const [nature, [kind, first, second]] of Object.entries(NATURES)) {
  const [materialClass, variant] = nature.split(":");
  const pattern = assetSurfacePattern(materialClass, kind);
  assert.equal(pattern.variant, variant, `${kind} must resolve to the ${variant} surface, not "${pattern.variant}"`);
  const shader = shaderFor(materialClass, kind);
  assert.match(shader, first, `${nature} is missing its defining feature`);
  assert.match(shader, second, `${nature} is missing its second defining feature`);
  natureBodies.add(pattern.source);
}
assert.equal(natureBodies.size, Object.keys(NATURES).length, "each nature must be its own pattern body");
// The two that shared one pattern before must no longer share it, in either direction.
assert.notEqual(assetSurfacePattern("metal","rail-profile").source, assetSurfacePattern("metal","braided-cable").source,
  "a rolled section and a stranded cable must not draw the same surface");
assert.notEqual(assetSurfacePattern("metal","process-tank").source, assetSurfacePattern("metal","tapered-mast").source,
  "a plate-steel tank and a painted mast must not draw the same surface");
assert.notEqual(assetSurfacePattern("masonry","courtyard-midrise").source, assetSurfacePattern("masonry","bridge-pier").source,
  "brickwork and cast concrete must not draw the same surface");
assert.notEqual(assetSurfacePattern("masonry","bridge-pier").source, assetSurfacePattern("masonry","evacuation-shelter").source,
  "cast concrete and render must not draw the same surface");
assert.notEqual(assetSurfacePattern("technical","beveled-marking").source, assetSurfacePattern("technical","patterned-plaza").source,
  "a painted marking and a paved plaza must not draw the same surface");
// A dome is a painted shell, not glazing: the class has to follow the nature as well as the surface.
assert.equal(proceduralMaterialClass("observatory-dome"), "metal");
assert.equal(proceduralMaterialClass("curtain-wall"), "glass");

assert.match(shaderFor("masonry","crowned-road"), /paveJoint=max\(finishLines/, "a road is cast in slabs, not laid in courses");
assert.match(shaderFor("masonry","crowned-road"), /paveRef=max\(max\(finishSizeM\.x,finishSizeM\.z\),1e-3\)/, "a thin pavement must be measured across its width");
assert.match(shaderFor("mineral","hipped-roof"), /roofStep=fract/, "roofing is overlapping courses");
assert.match(shaderFor("mineral","hipped-roof"), /roofMoss=smoothstep/);
assert.match(shaderFor("organic","stadium-field"), /turfStripe=0\.5\+0\.5\*sin\(ts\.x\*36\.0\)/, "a mown field reads by its stripes");
assert.match(shaderFor("organic","rail-sleeper"), /timberGrain=finishWave/);
assert.match(shaderFor("organic","rail-sleeper"), /timberSplit=/);
assert.match(shaderFor("organic","windbreak-screen"), /fabricWeft=finishWave/);
assert.match(shaderFor("organic","windbreak-screen"), /fabricWarp=finishWave/);
// A pavement or a field is metres wide and centimetres thick, so its pattern may not be scaled by the
// instance's height the way a wall's is.
for (const [materialClass,kind] of [["masonry","crowned-road"],["organic","stadium-field"],["organic","rail-sleeper"]]) {
  assert.match(shaderFor(materialClass,kind), /max\(max\(finishSizeM\.x,finishSizeM\.z\),1e-3\)/,
    `${kind} must size its pattern by the surface it covers, not by its thickness`);
}

// 4. Options: the authored per-vertex response still wins over the profile, and a geometry that is not
//    normalized to the unit envelope supplies its own height range.
const authored = shaderFor("masonry","courtyard-midrise",{authoredResponse:true});
assert.match(authored, /roughnessFactor = finishResponse\.x;/);
assert.match(authored, /metalnessFactor = finishResponse\.y;/);
assert.match(authored, /finishGlassMember/);
assert.match(authored, /finishUncoatedColor/,'glazing restores its own colour rather than inheriting wall joints');
assert.match(authored, /finishRelief = mix\(finishRelief/,'smooth members suppress wall relief');
const authoredShader = compile(applyAssetSurfaceFinish(new THREE.MeshPhysicalMaterial(),"masonry",{kind:"courtyard-midrise",authoredResponse:true}));
assert.match(authoredShader.vertexShader, /attribute vec2 constructionResponse;/);
assert.match(authoredShader.vertexShader, /finishResponse = constructionResponse;/);
assert.doesNotMatch(compile(applyAssetSurfaceFinish(new THREE.MeshPhysicalMaterial(),"masonry",{kind:"courtyard-midrise"})).vertexShader, /constructionResponse/,
  "a material without an authored response must not declare one");
const authoredMaterial = applyAssetSurfaceFinish(new THREE.MeshPhysicalMaterial(),"masonry",{authoredResponse:true});
assert.notEqual(authoredMaterial.customProgramCacheKey(), keys.values().next().value);
const scanned = compile(applyAssetSurfaceFinish(new THREE.MeshPhysicalMaterial(),"mineral",{
  kind:"fractured-rock", bounds:new THREE.Box3(new THREE.Vector3(-0.04,-0.072,-0.017),new THREE.Vector3(0.04,0.072,0.017))
}));
assert.equal(scanned.uniforms.finishHeightMin.value, -0.072);
assert.ok(Math.abs(scanned.uniforms.finishHeightSpan.value-0.144)<1e-9, "a scanned asset supplies its own measured height");

// 5. Diagnostics: what a rendered scene reports about its own finishes.
const finished = new THREE.MeshPhysicalMaterial();
applyAssetSurfaceFinish(finished,"masonry",{kind:"courtyard-midrise"});
const diagnostics = assetSurfaceDiagnostics([finished,new THREE.MeshPhysicalMaterial()]);
assert.equal(diagnostics.version, ASSET_SURFACE_VERSION);
assert.equal(diagnostics.finished, 1);
assert.equal(diagnostics.fellBack, 0);
assert.deepEqual(diagnostics.classes, ["masonry"]);
assert.deepEqual(diagnostics.supportedClasses, [...ASSET_SURFACE_CLASSES]);
assert.deepEqual(diagnostics.missingClasses, ASSET_SURFACE_CLASSES.filter(name=>name!=="masonry"));

// 6. Integration: terrain detail materials produced by the real renderer path carry the finish, and the
//    rock, talus and snow families that an earlier construction-only pass skipped are now covered.
const {TerrainRenderer} = await import("../src/terrainRenderer.js");
const n = 9;
const model = {n, sizeKm:0.08, cellSizeKm:0.01,
  height:Float32Array.from({length:n*n},(_,i)=>150+(i%n)*5),
  slope:new Float32Array(n*n).fill(40), temperature:new Float32Array(n*n).fill(-3),
  terrainDiagnostics:{roughness:new Float32Array(n*n).fill(12)}, wetnessIndex:new Float32Array(n*n).fill(11)};
const snapshot = structuredClone(model);
const terrain = Object.create(TerrainRenderer.prototype);
Object.assign(terrain,{model,params:{terrainDetail3DEnabled:true,seed:42,seaLevel:0,verticalScale:1},
  terrainDetailGroup:new THREE.Group(),activeDetailBudgetPlan:{quality:"high",terrainDetailStep:1,maxTerrainDetailInstances:200}});
terrain.buildTerrainDetails();
const seen = new Map();
terrain.terrainDetailGroup.traverse(object=>{
  const record = object.material?.userData?.surfaceFinish;
  if (record) seen.set(object.userData.assetKind, record.materialClass);
});
for (const kind of ["fractured-rock","talus-cluster","snow-drift"]) {
  assert.ok(seen.has(kind), `${kind} must carry a finish; an earlier pass skipped the rock family entirely`);
}
assert.equal(seen.get("snow-drift"), "mineral");
assert.deepEqual(terrain.terrainDetailGroup.children.length>0, true);
assert.deepEqual(model, snapshot, "the finish must not touch a scientific field");
const detailDiagnostics = assetSurfaceDiagnostics(
  terrain.terrainDetailGroup.children.flatMap(child=>[child.material,child.fallbackMaterial]).filter(Boolean));
assert.equal(detailDiagnostics.fellBack, 0, "no shipped asset may render with the fallback pattern");
terrain.terrainDetailGroup.traverse(object=>{object.disposeReference?.();object.geometry?.dispose();object.material?.dispose();object.fallbackMaterial?.dispose();});
assert.ok(Object.keys(proceduralMaterialProfile("snow-drift")).length>0);
console.log("Asset surface finish coverage, shader hooks, class detail, variants, options and renderer integration tests passed");
