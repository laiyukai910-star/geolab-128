/**
 * One place where a detail tier becomes a number.
 *
 * The interface offers four tiers — high, ultra, exhaustive and closeup — and calls them a precision
 * level, so the ladder each consumer walks has to be stated once. It was stated five times: an
 * eight-parameter profile in the asset pipeline, a 0/1/2 rank written out again inside the facility and
 * foliage factories, an 18/32/48 chord ladder in the anatomy builder, and a pair of 4/8/12 subdivision
 * ladders in the river geometry — each ordered differently and each with its own idea of what an unknown
 * tier means.
 *
 * The ladders themselves differ on purpose: an organism is read as a silhouette, a river ribbon covers more
 * screen, and foliage thresholds count down because a higher tier means "keep detail down to fewer pixels".
 * What should not differ is where they live. `src-ts/assetPipeline.ts` still owns the eight-parameter base
 * ladder because it is generated from the typed layer; this module owns the convention on top of it and every
 * other family's ladder, so adding a tier is one edit per ladder in one file.
 */
import {
  foliageDetailProfile as foliageScreenProfile,
  normalizeRenderDetailQuality,
  proceduralDetailProfile
} from "./assetPipeline.js";

/** The canonical order, low to high. `tests/assetDetail.test.mjs` holds it to the pipeline's own tiers. */
export const DETAIL_TIERS = Object.freeze(["high", "ultra", "exhaustive", "closeup"]);
export { proceduralDetailProfile };

/** The pipeline's normaliser, which falls back to `ultra`: an unknown tier builds the model the app shows. */
export const normalizeDetailTier = normalizeRenderDetailQuality;

export function detailRank(value) {
  return Math.max(0, DETAIL_TIERS.indexOf(normalizeDetailTier(value)));
}

/** Index a ladder by tier. Ladders ascend except the foliage thresholds, which count down. */
export function detailAt(ladder, value) {
  const rank = detailRank(value);
  return ladder[rank] ?? ladder[ladder.length - 1];
}

/** Chords around an anatomical cross-section. An organism is read as a silhouette in the viewer. */
export const ORGANISM_CHORD_LADDER = Object.freeze([18, 32, 48, 64]);

/** River ribbon tessellation: subdivisions along the reach, columns across it. */
export const RIVER_SUBDIVISION_LADDER = Object.freeze([4, 8, 12, 16]);
export const RIVER_COLUMN_LADDER = Object.freeze([5, 9, 13, 17]);

/** Displacement gain: how much relief or surface irregularity a tier lets a part show, as a fraction. */
export const DETAIL_GAIN_LADDER = Object.freeze([0.45, 0.72, 1, 1]);

/** Screen-size thresholds for foliage, from the pipeline's own profile. */
export function foliageDetailProfile(value) {
  return foliageScreenProfile(value);
}

/**
 * A count that differs per tier and is not part of a named ladder. The close-up rung is derived from the
 * exhaustive one rather than passed at 29 call sites: a part that refined by 1.6x between ultra and
 * exhaustive refines by the same factor again at the new rung, and a part with a bespoke close-up count can
 * still pass it.
 */
export function detailCount(value, high, ultra, exhaustive, closeup) {
  const ladder = [high, ultra, exhaustive, closeup ?? Math.max(exhaustive + 1, Math.round(exhaustive * 1.6))];
  return ladder[detailRank(value)] ?? ladder[ladder.length - 1];
}

/**
 * Radial segments for a part, by how the camera reads it: a silhouette takes the full ladder, a thin rod
 * takes half of it, with a floor of six where a cylinder stops reading as a polygon.
 */
export function detailRadial(value, role = "silhouette") {
  const radial = proceduralDetailProfile(value).radial;
  return role === "rod" ? Math.max(6, Math.round(radial * 0.5)) : radial;
}

/** Chord count for an organism cross-section at this tier. */
export function organismDetailChords(value) {
  return detailAt(ORGANISM_CHORD_LADDER, value);
}
