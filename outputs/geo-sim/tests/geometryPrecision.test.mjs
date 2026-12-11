import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";

// The application resolves three.js through an import map in index.html; a test resolves it through a
// loader hook, which is the same mapping made explicit.
registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(specifier === "three"
      ? new URL("../vendor/three/three.module.js", import.meta.url).href
      : specifier.startsWith("three/addons/")
        ? new URL(`../vendor/three/addons/${specifier.slice(13)}`, import.meta.url).href
        : specifier, context);
  }
});

const { modelCatalogEntries, buildCatalogAsset } = await import("../src/modelCatalog.js");
const { proceduralDetailProfile } = await import("../src/assetPipeline.js");

// A detail tier is a precision claim: the studio viewer says it is showing a model at ultra or exhaustive
// detail. The claim was false for a third of the catalogue — twenty-eight organism morphotypes collapsed
// ultra onto exhaustive, seven procedural kinds ignored the tier entirely, eleven rock and foliage lumps
// were pinned to the lowest tier wherever they appeared, and twenty-nine thin rods were written with a
// literal five to nine radial segments that no setting could raise. This test asks the tier to change the
// mesh, kind by kind, because that is the only thing that makes the label true.
const TIERS = ["high", "ultra", "exhaustive", "closeup"];
const trianglesOf = (geometry) => {
  const index = geometry?.index;
  if (index?.count) return Math.round(index.count / 3);
  const position = geometry?.attributes?.position;
  return position ? Math.round(position.count / 3) : 0;
};

// The profiles themselves must ascend in every field: a tier that is finer in radial segments and coarser
// in bevel segments would make the ladder meaningless in a way per-kind counts cannot see.
const profileFields = ["radial", "curve", "lobes", "bars", "repetitions", "surfaceSegments", "organicSubdivision", "bevelSegments"];
for (const field of profileFields) {
  const values = TIERS.map(tier => proceduralDetailProfile(tier)[field]);
  assert.ok(values.every(Number.isFinite), `detail profile field ${field} must be defined at every tier`);
  for (let rung = 1; rung < values.length; rung += 1) {
    assert.ok(values[rung - 1] <= values[rung],
      `detail profile field ${field} does not ascend with the tier: ${values.join(" / ")}`);
  }
}
const radialLadder = TIERS.map(tier => proceduralDetailProfile(tier).radial);
assert.ok(radialLadder.every((value, rung) => rung === 0 || radialLadder[rung - 1] < value),
  `the tiers must not all carry the same segment counts: ${radialLadder.join(" / ")}`);

const entries = await modelCatalogEntries();
const families = ["procedural", "organism"];
let checked = 0;
const inert = [];
const regressions = [];
for (const family of families) {
  for (const entry of entries.filter(candidate => candidate.family === family)) {
    const counts = [];
    for (const tier of TIERS) {
      const asset = await buildCatalogAsset(entry, tier);
      const triangles = trianglesOf(asset.geometry);
      assert.ok(triangles > 0, `${entry.id} builds no triangles at ${tier}`);
      counts.push(triangles);
    }
    checked += 1;
    if (!counts.every((value, rung) => rung === 0 || counts[rung - 1] < value)) {
      // A kind may legitimately be flat — a slab has no curvature to refine — but then its counts are equal,
      // and that is exactly the claim this test refuses to accept without a stated reason.
      inert.push(`${entry.id} ${counts.join("/")}`);
    }
    if (!counts.every((value, rung) => rung === 0 || counts[rung - 1] <= value)) regressions.push(`${entry.id} ${counts.join("/")}`);
  }
}
assert.ok(checked >= 170, `expected the whole catalogue to be checked, checked ${checked}`);
assert.deepEqual(inert, [], `these kinds do not refine with the tier: ${inert.join(", ")}`);
assert.deepEqual(regressions, [], `these kinds get coarser as the tier rises: ${regressions.join(", ")}`);

// The catalogue is where the tiers are chosen, so the organism builder has to be handed the tier itself
// rather than a value derived from it.
const catalogSource = readFileSync(new URL("../src/modelCatalog.js", import.meta.url), "utf8");
assert.doesNotMatch(catalogSource, /createOrganismGeometry\([^)]*\?/,
  "the catalogue must pass the tier to the anatomy builder, not collapse two tiers into one");

// And the builders must not pin a tier of their own: a hard-coded "high" or "ultra" inside a geometry
// function is precision the tier control cannot reach.
const builderSource = readFileSync(new URL("../src/proceduralAssets.js", import.meta.url), "utf8");
for (const pattern of [/deformedPolyhedron\("(high|ultra|exhaustive)"/, /leafGeometry\("(high|ultra|exhaustive)"\)/,
  /curvedWedgeGeometry\(\s*\)/, /extrudedShape\([^;\n]*"(high|ultra|exhaustive)"\s*\)/]) {
  assert.doesNotMatch(builderSource, pattern,
    `a builder still pins its own tier: ${pattern}`);
}
// Thin rods scale at half the tier's radial rate, so the literal counts they used to carry cannot return.
const slender = [...builderSource.matchAll(/new THREE\.CylinderGeometry\([^)]*,\s*([5-9])\)/g)].map(match => match[1]);
assert.deepEqual(slender, [], `these cylinder parts carry a literal radial count again: ${slender.join(", ")}`);

console.log(`geometry precision: ${checked} catalogue entries refine across ${TIERS.join(" < ")}`);
