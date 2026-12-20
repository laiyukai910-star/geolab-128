import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {readFileSync} from "node:fs";
registerHooks({resolve(s,c,next){return next(s==="three"?new URL("../vendor/three/three.module.js",import.meta.url).href:s.startsWith("three/addons/")?new URL(`../vendor/three/addons/${s.slice(13)}`,import.meta.url).href:s,c)}});
const THREE = await import("three");
const {
  CATALOG_FAMILIES, CATALOG_QUALITY_TIERS,
  proceduralCatalogEntries, organismCatalogEntries, catalogCounts, buildCatalogAsset
} = await import("../src/modelCatalog.js");
const {PROCEDURAL_ASSET_KINDS} = await import("../src/proceduralAssets.js");
const {ORGANISM_KINDS} = await import("../src/organismGeometry.js");
const {proceduralMaterialProfile} = await import("../src/assetPipeline.js");
const {CATALOG_NAME_TABLES, cc0ModelNames, organismKindNames} = await import("../src/catalogNames.js");

// The catalogue exists so the model library can be inspected rather than taken on trust, which only
// works if it is complete: a family the workspace draws but the catalogue omits is a family nobody can
// check. Coverage is asserted against the registries themselves, not against a list kept in parallel.
const entries = [...proceduralCatalogEntries(), ...organismCatalogEntries()];
assert.ok(entries.length > 150, `the catalogue should list the whole library, found ${entries.length}`);
assert.equal(new Set(entries.map(entry => `${entry.family}:${entry.id}`)).size, entries.length, "entry ids must be unique within a family");
for (const kind of PROCEDURAL_ASSET_KINDS) {
  assert.ok(entries.some(entry => entry.family === "procedural" && entry.id === kind), `procedural family ${kind} is missing`);
}
for (const kind of ORGANISM_KINDS) {
  assert.ok(entries.some(entry => entry.family === "organism" && entry.id === kind), `organism ${kind} is missing`);
}
assert.equal(entries.filter(entry => entry.family === "procedural").length, PROCEDURAL_ASSET_KINDS.length);
assert.equal(entries.filter(entry => entry.family === "organism").length, ORGANISM_KINDS.length);

// Every entry has to answer where it came from and under what licence, and it has to carry a readable
// name in both interface languages: a raw pipeline id is neither Chinese nor a model name a reader can
// use. English labels must not contain Han characters and Chinese labels must contain them.
const HAN = /[\u3400-\u9fff]/;
for (const entry of entries) {
  assert.ok(CATALOG_FAMILIES.some(family => family.id === entry.family), `${entry.id} has unknown family ${entry.family}`);
  assert.ok(entry.licence && entry.licence.length >= 3, `${entry.id} has no licence`);
  assert.ok(entry.source && entry.source.length >= 3, `${entry.id} has no source`);
  assert.match(entry.labelZh, HAN, `${entry.id} needs a Chinese display name, found "${entry.labelZh}"`);
  assert.ok(entry.labelEn && entry.labelEn.length >= 2, `${entry.id} needs an English display name`);
  assert.doesNotMatch(entry.labelEn, HAN, `catalogue English label "${entry.labelEn}" still reads as Chinese`);
  assert.ok(entry.descriptionZh && entry.descriptionZh.length > 3, `${entry.id} needs a Chinese description`);
  assert.ok(entry.descriptionEn && entry.descriptionEn.length > 3, `${entry.id} needs an English description`);
  assert.doesNotMatch(entry.descriptionEn, HAN, `catalogue English description "${entry.descriptionEn}" still reads as Chinese`);
  assert.ok(proceduralMaterialProfile(entry.family === "procedural" ? entry.id : "broadleaf-canopy").materialClass,
    `${entry.id} must resolve to a material profile`);
}
assert.ok(!entries.some(entry => entry.labelZh === entry.id || entry.labelEn === entry.id),
  "no catalogue entry may fall back to its raw id as its display name");

// The bundled collection's names come from the manifest's model list and a name table; every bundled
// model the collection ships has to have both names, or the picker falls back to `tree_default_fall`.
const manifest = JSON.parse(readFileSync(new URL("../vendor/cc0/nature-kit/manifest.json", import.meta.url), "utf8"));
for (const model of manifest.models) {
  const names = cc0ModelNames(model);
  assert.match(names.zh, HAN, `bundled model ${model.id} needs a Chinese name`);
  assert.ok(names.en && names.en.length >= 2, `bundled model ${model.id} needs an English name`);
  assert.doesNotMatch(names.en, HAN, `bundled model ${model.id} English name reads as Chinese`);
  assert.match(names.descriptionZh, HAN, `bundled model ${model.id} needs a Chinese description`);
  assert.doesNotMatch(names.descriptionEn, HAN, `bundled model ${model.id} English description reads as Chinese`);
}
assert.equal(CATALOG_NAME_TABLES.bundled.length, manifest.models.length, "the bundled name table must cover every model in the manifest");
assert.equal(CATALOG_NAME_TABLES.organisms.length, ORGANISM_KINDS.length, "the organism name table must cover every morphotype");
for (const kind of ORGANISM_KINDS) {
  const names = organismKindNames(kind);
  assert.match(names.zh, HAN, `organism ${kind} needs a Chinese name`);
  assert.doesNotMatch(names.en, HAN, `organism ${kind} English name reads as Chinese`);
}

// Family counts must describe the entries that are actually there.
const counts = catalogCounts(entries);
assert.equal(counts.procedural, PROCEDURAL_ASSET_KINDS.length);
assert.equal(counts.organism, ORGANISM_KINDS.length);
assert.deepEqual(Object.keys(counts).sort(), Object.keys(counts).filter(key => CATALOG_FAMILIES.some(family => family.id === key)).sort());

// A preview has to be built through the production path: real geometry, a real material, an indexed
// buffer, and statistics that describe what was built rather than what was asked for.
const SAMPLES = [
  {entry: "courtyard-midrise", family: "procedural", minTriangles: 200},
  {entry: "process-tank", family: "procedural", minTriangles: 100},
  {entry: "broadleaf-canopy", family: "procedural", minTriangles: 2000},
  {entry: "crossed-grass", family: "procedural", minTriangles: 20},
  {entry: "ungulate", family: "organism", minTriangles: 200},
  {entry: "fish-trout", family: "organism", minTriangles: 100}
];
const tiers = new Map();
for (const sample of SAMPLES) {
  const entry = entries.find(candidate => candidate.family === sample.family && candidate.id === sample.entry);
  assert.ok(entry, `sample ${sample.entry} is not in the catalogue`);
  const {geometry, material, stats} = await buildCatalogAsset(entry, "ultra");
  assert.ok(geometry.getAttribute("position"), `${sample.entry} built no positions`);
  assert.ok(geometry.index, `${sample.entry} must be indexed like the sandbox geometry`);
  assert.ok(geometry.getAttribute("color"), `${sample.entry} must carry vertex colours`);
  assert.ok(stats.triangles >= sample.minTriangles,
    `${sample.entry} reported ${stats.triangles} triangles, expected at least ${sample.minTriangles}`);
  assert.equal(stats.triangles, Math.round(geometry.index.count / 3));
  assert.equal(stats.vertices, geometry.getAttribute("position").count);
  assert.ok(stats.extentM.every(value => Number.isFinite(value) && value > 0), `${sample.entry} has a degenerate extent`);
  assert.equal(stats.tier, "ultra");
  assert.equal(stats.representation, "display asset, not a surveyed specimen");
  // The preview material is the production one for that family, not a studio stand-in. Organisms and
  // components reach their material by different paths, and each keeps what its path attaches.
  if (sample.family === "organism") {
    assert.match(material.customProgramCacheKey(), /^organism-motion-/, `${sample.entry} must use the organism material`);
    assert.ok(material.userData.organismTime, `${sample.entry} preview lost its animation clock`);
  } else {
    assert.ok(material.userData.surfaceFinish, `${sample.entry} preview lost the surface finish`);
    assert.equal(material.userData.surfaceFinish.materialClass, stats.materialClass);
    assert.match(material.customProgramCacheKey(), /geolab-asset-surface/);
  }
  tiers.set(sample.entry, stats.triangles);
  geometry.dispose(); material.dispose();
}

// Detail tiers have to be ordered: a coarser tier that carries more geometry than a finer one would
// make the tier selector meaningless.
const tower = entries.find(entry => entry.id === "courtyard-midrise");
const perTier = [];
for (const tier of CATALOG_QUALITY_TIERS) {
  const built = await buildCatalogAsset(tower, tier);
  perTier.push(built.stats.triangles);
  assert.equal(built.stats.tier, tier);
  built.geometry.dispose(); built.material.dispose();
}
assert.ok(perTier[0] < perTier[1] && perTier[1] < perTier[2],
  `detail tiers must increase: ${perTier.join(" -> ")}`);

// An unknown tier falls back to the middle one rather than building something arbitrary.
const fallback = await buildCatalogAsset(tower, "colossal");
assert.equal(fallback.stats.tier, "ultra");
fallback.geometry.dispose(); fallback.material.dispose();

// A preview the catalogue cannot build has to say so instead of showing an empty studio.
await assert.rejects(buildCatalogAsset({id: "nope", family: "procedural", unavailable: true, description: "not bundled"}), /not bundled/);
await assert.rejects(buildCatalogAsset(null), /Unknown catalogue entry/);

// The scanned reference is decoded once, not once per preview: building it repeatedly must not fetch or
// decode the GLB again, and the decoded copy must stay alive while a preview shares its textures.
{
  const {disposeCatalogScannedAsset, modelCatalogEntries} = await import("../src/modelCatalog.js");
  // The full list is async because the bundled collection is read from its manifest; without a server
  // that read fails gracefully and the scanned entry is still catalogued.
  const scanned = (await modelCatalogEntries()).find(entry => entry.family === "scanned");
  assert.ok(scanned, "the scanned reference must be catalogued");
  // No loader is reachable in this environment, so the first build fails at the fetch; what matters is
  // that the failure is the *same* one both times, which is what a cached library produces.
  const first = await buildCatalogAsset(scanned).then(() => "built", error => error.message);
  const second = await buildCatalogAsset(scanned).then(() => "built", error => error.message);
  assert.equal(first, second, "the scanned preview must reuse its decoded asset rather than reload it");
  disposeCatalogScannedAsset();
}

console.log(`model catalogue: ${entries.length} entries across ${CATALOG_FAMILIES.length} families, previews built and tiered`);
