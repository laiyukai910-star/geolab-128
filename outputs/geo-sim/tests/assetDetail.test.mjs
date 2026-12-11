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

const {
  DETAIL_TIERS, ORGANISM_CHORD_LADDER, RIVER_COLUMN_LADDER, RIVER_SUBDIVISION_LADDER,
  detailAt, detailCount, detailRadial, detailRank, foliageDetailProfile, normalizeDetailTier,
  organismDetailChords, proceduralDetailProfile
} = await import("../src/assetDetail.js");

// The detail tier is a precision claim the interface makes. Five modules used to turn that string into
// numbers on their own — the pipeline's eight parameters, a 0/1/2 rank written twice, an 18/32/48 chord
// ladder, and two 4/8/12 river ladders — so a tier could mean one thing in a building and another in a fish.
// This test holds every ladder to the same four rungs and holds the modules to using the contract.

assert.deepEqual([...DETAIL_TIERS], ["high", "ultra", "exhaustive", "closeup"], "the tier order is low to high");

// One normaliser, and its fallback is the one the pipeline uses: an unknown tier builds what the app shows.
for (const tier of DETAIL_TIERS) assert.equal(normalizeDetailTier(tier), tier);
for (const unknown of [undefined, null, "", "distant", "maximum", 3]) {
  assert.equal(normalizeDetailTier(unknown), "ultra", `an unknown tier (${String(unknown)}) must mean ultra, not the cheapest tier`);
  assert.equal(detailRank(unknown), 1);
}
assert.deepEqual(DETAIL_TIERS.map((tier) => detailRank(tier)), DETAIL_TIERS.map((_, rank) => rank));

// Every ladder has one rung per tier, and no ladder is flat: a tier that changes nothing is not a tier.
const ladders = {
  organismChords: ORGANISM_CHORD_LADDER,
  riverSubdivisions: RIVER_SUBDIVISION_LADDER,
  riverColumns: RIVER_COLUMN_LADDER
};
for (const [name, ladder] of Object.entries(ladders)) {
  assert.equal(ladder.length, DETAIL_TIERS.length, `${name} must have one rung per tier`);
  const values = DETAIL_TIERS.map((tier) => detailAt(ladder, tier));
  assert.deepEqual(values, [...ladder], `${name} must be indexed by tier`);
  for (let rung = 1; rung < values.length; rung += 1) {
    assert.ok(values[rung - 1] < values[rung], `${name} must ascend with the tier: ${values.join(" / ")}`);
  }
}

// The base ladder is the pipeline's, and this test is the link that keeps the two definitions agreeing.
for (const field of ["radial", "curve", "lobes", "bars", "repetitions", "surfaceSegments", "organicSubdivision", "bevelSegments"]) {
  const values = DETAIL_TIERS.map((tier) => proceduralDetailProfile(tier)[field]);
  assert.ok(values.every(Number.isFinite), `base ladder field ${field} must be defined at every tier`);
  for (let rung = 1; rung < values.length; rung += 1) {
    assert.ok(values[rung - 1] < values[rung], `base ladder field ${field} must ascend: ${values.join(" / ")}`);
  }
}
assert.equal(proceduralDetailProfile("distant").quality, "ultra", "an unknown tier must report itself as ultra");

// Foliage thresholds count down on purpose: a higher tier keeps detail down to fewer pixels.
const foliage = DETAIL_TIERS.map((tier) => foliageDetailProfile(tier));
for (let rung = 1; rung < foliage.length; rung += 1) {
  assert.ok(foliage[rung - 1].maximumDetail < foliage[rung].maximumDetail,
    "foliage maximum detail must rise with the tier");
  assert.ok(foliage[rung - 1].pixelThreshold > foliage[rung].pixelThreshold,
    "foliage pixel threshold must fall as the tier rises");
}

// The two counting helpers, at every tier, including the rod convention. The close-up count is derived
// from the exhaustive one when a caller has no bespoke value, so 12 becomes 19 rather than staying 12.
assert.deepEqual(DETAIL_TIERS.map((tier) => detailCount(tier, 5, 8, 12)), [5, 8, 12, 19]);
assert.equal(detailCount("distant", 5, 8, 12), 8, "an unknown tier takes the ultra count");
assert.equal(detailCount("closeup", 5, 8, 12, 40), 40, "a bespoke close-up count must win over the derived one");
assert.deepEqual(DETAIL_TIERS.map((tier) => detailRadial(tier)), [14, 24, 40, 64]);
assert.deepEqual(DETAIL_TIERS.map((tier) => detailRadial(tier, "rod")), [7, 12, 20, 32]);
assert.equal(detailRadial("high", "rod") >= 6, true, "a rod keeps at least six sides");
assert.deepEqual(DETAIL_TIERS.map((tier) => organismDetailChords(tier)), [18, 32, 48, 64]);

// Structural guard: the consumers must ask the contract rather than restate a rung. A hard-coded
// `=== "exhaustive" ?` or a `? 2 : 1 : 0` rank outside this module is the exact duplication this refactor
// removed, and it would come back silently.
const consumers = ["proceduralAssets.js", "facilityGeometry.js", "foliageGeometry.js", "organismGeometry.js", "riverGeometry.js"];
for (const name of consumers) {
  const source = readFileSync(new URL(`../src/${name}`, import.meta.url), "utf8");
  assert.match(source, /from "\.\/assetDetail\.js"/, `${name} must import the detail contract`);
  for (const pattern of [/===\s*"exhaustive"\s*\?/, /\?\s*2\s*:\s*1\s*:\s*0/, /exhaustive"\?\d+:/]) {
    assert.doesNotMatch(source, pattern, `${name} still turns a tier into a number itself: ${pattern}`);
  }
}

// The facility rank is the tier index, so a facility and an organism cannot disagree about what ultra means.
const { createFacilityGeometry, REBUILT_FACILITY_KINDS } = await import("../src/facilityGeometry.js");
const facility = REBUILT_FACILITY_KINDS[0];
const counts = DETAIL_TIERS.map((tier) => {
  const geometry = createFacilityGeometry(facility, tier);
  return geometry.index ? geometry.index.count / 3 : geometry.attributes.position.count / 3;
});
for (let rung = 1; rung < counts.length; rung += 1) {
  assert.ok(counts[rung - 1] < counts[rung], `${facility} must refine with the tier: ${counts.join(" / ")}`);
}

console.log(`asset detail: one contract, ${DETAIL_TIERS.length} tiers, ${Object.keys(ladders).length + 1} ladders, ` +
  `${consumers.length} consumers held to it`);
