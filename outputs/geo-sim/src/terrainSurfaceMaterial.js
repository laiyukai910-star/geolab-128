import * as THREE from "three";
import { attenuation } from "./waterColumn.js";
import { MATERIAL_FILTERING_GLSL } from "./materialFiltering.js";
import { terrainPresetProcessProfile } from "./geoEngine.js";

const VARYINGS = /* glsl */`
varying vec3 vGeoPositionM;
varying vec4 vGeoSurface;
varying vec4 vGeoStructure;
varying vec4 vGeoFacies;
uniform float geoSurfaceEnabled;
uniform float geoContourM;
uniform float geoSeaLevel;
uniform float geoKd;
uniform sampler2D geoImage;
uniform float geoImageSpan;
uniform sampler2D geoRiverInk;
uniform float geoRiverSpan;
uniform float geoHeadAudit;
uniform float geoSeaTime;
varying float geoMarine;
uniform float geoPlayaFloorM;
uniform float geoVerticalScale;
// The landform processes the model declares for the current scenario. Each is a weight in 0..1, and a
// reference that does not declare one leaves it at zero, so a dune field never draws solution flutes.
// See TERRAIN_PROCESS_NUMERIC_KEYS in geoEngine.js for the full set these are drawn from.
uniform vec4 geoProcessA; // aeolian, karst, glacial, evaporite
uniform vec4 geoProcessB; // badlands, volcanic, travertine, fluvial
uniform vec4 geoProcessC; // banded strata, columnar jointing, frost shattering, cut terraces
uniform vec2 geoWind;     // unit vector along the prevailing wind, world xz
// Structure bytes are logarithmic. See TERRAIN_STRUCTURE_RANGES in terrainAppearance.js.
const vec2 GEO_JOINT_SPACING_RANGE_M = vec2(0.02, 20.0);
const vec2 GEO_BED_THICKNESS_RANGE_M = vec2(0.01, 50.0);
float geoUnpackLog(float byte, vec2 range) {
  return range.x * pow(range.y / range.x, byte);
}
`;

/**
 * True ground slope and aspect, recovered from the shading normal.
 *
 * The mesh normal describes the *displayed* surface, which is vertically exaggerated by up to twenty
 * times, so using it directly would call a gentle slope a cliff and switch every slope-driven pattern
 * on at once. Dividing the horizontal components by the exaggeration returns the surface the model
 * actually solved, and it needs no extra vertex attribute: the exaggeration is already a uniform.
 */
const SLOPE_FUNCTIONS = /* glsl */`
vec3 geoTrueNormal(vec3 viewNormal) {
  vec3 worldNormal = normalize(viewNormal * mat3(viewMatrix));
  float k = max(0.05, geoVerticalScale);
  return normalize(vec3(worldNormal.x / k, worldNormal.y, worldNormal.z / k));
}
`;

const SURFACE_FUNCTIONS = /* glsl */`
float geoHash(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float geoNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(geoHash(i), geoHash(i + vec3(1,0,0)), f.x),
        mix(geoHash(i + vec3(0,1,0)), geoHash(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(geoHash(i + vec3(0,0,1)), geoHash(i + vec3(1,0,1)), f.x),
        mix(geoHash(i + vec3(0,1,1)), geoHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float geoFilteredNoise(vec3 p, float wavelength, float footprint) {
  float fade = 1.0 - smoothstep(wavelength * 0.2, wavelength, footprint);
  if (fade < 0.001) return 0.5;
  return mix(0.5, geoNoise(p / wavelength), fade);
}
vec3 geoHash3(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}
// Distance gaps produce bounded bevels and joints without a UV projection seam.
vec2 geoStoneCell(vec3 p) {
  vec3 cell = floor(p), local = fract(p);
  float first = 8.0, second = 8.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 offset = vec3(float(x), float(y), float(z));
    vec3 delta = offset + geoHash3(cell + offset) - local;
    float distanceSq = dot(delta, delta);
    second = min(second, max(first, distanceSq));
    first = min(first, distanceSq);
  }
  return vec2(sqrt(first), sqrt(second) - sqrt(first));
}
vec3 geoPerturbNormal(vec3 n, float height) {
  vec3 dx = dFdx(-vViewPosition) * 1000.0;
  vec3 dy = dFdy(-vViewPosition) * 1000.0;
  vec3 rx = cross(dy, n), ry = cross(n, dx);
  float determinant = dot(dx, rx);
  vec2 heightGradient = vec2(dFdx(height), dFdy(height));
  if (abs(determinant) < 1e-12) return n;
  vec3 gradient = sign(determinant) * (heightGradient.x * rx + heightGradient.y * ry);
  return normalize(abs(determinant) * n - gradient);
}
`;

const SURFACE_COLOR = /* glsl */`
float geoHeight = 0.0;
// Accumulate the process-specific offsets before applying the material baseline.
float geoRoughness = 0.0;
vec3 p = vGeoPositionM;
float footprint = max(length(dFdx(p)), length(dFdy(p)));
if (geoSurfaceEnabled > 0.5 && geoImageSpan > 0.0) {
  vec2 uv = vec2(p.x,-p.z)/geoImageSpan + 0.5;
  diffuseColor.rgb=texture2D(geoImage,uv).rgb;
  geoRoughness=.91;
} else if (geoSurfaceEnabled > 0.5 && (geoMarine <= 0.0 || vGeoPositionM.y > geoSeaLevel)) {
  // Joint and bed spacings come from the lithology and bed thickness under this cell, so a
  // sparsely jointed granite and a closely fractured mudstone no longer share one cell size. The
  // fourth byte says which scale the first byte holds: a joint spacing in a rock mass, or an
  // aggregate scale in a loose material that has no joints at all.
  float jointSpacingM = geoUnpackLog(vGeoStructure.x, GEO_JOINT_SPACING_RANGE_M);
  float bedThicknessM = geoUnpackLog(vGeoStructure.y, GEO_BED_THICKNESS_RANGE_M);
  float competence = vGeoStructure.z;
  // 1.0 means a jointed rock mass; a loose material and an unresolved column both fall below it and
  // are drawn granular, so an unclassified cell never invents bedding or blocky joints.
  float rockMass = step(0.8, vGeoStructure.w);
  float macro = geoFilteredNoise(p, 160.0, footprint);
  float meadow = geoFilteredNoise(p + vec3(271.0, 0.0, 91.0), 48.0, footprint);
  float blocks = geoFilteredNoise(p + 37.0, 14.0, footprint);
  float chips = geoFilteredNoise(p + 71.0, 2.2, footprint);
  float grain = geoFilteredNoise(p, 0.18, footprint);
  float grit = geoFilteredNoise(p + 103.0, 0.045, footprint);
  float particles = geoFilteredNoise(p + 191.0, 0.008, footprint);
  float pores = geoFilteredNoise(p + 233.0, 0.002, footprint);
  float vegetation = clamp(vGeoSurface.y + (macro - 0.5) * 0.18, 0.0, 1.0);
  float rock = clamp(vGeoSurface.x + (blocks - 0.5) * 0.24, 0.0, 1.0);
  float wet = vGeoSurface.z, sealed = vGeoSurface.w;
  // One banding cycle per bed, so a thin-bedded unit reads as laminae and a thick unit as massive
  // beds. Surface relief also grows with joint spacing, which is what makes widely jointed rock
  // stand in bigger blocks. Loose material is not a fractured mass, so it carries neither bedding
  // nor blocky joints: only its aggregate scale survives.
  float bedPhase = (p.y + geoFilteredNoise(p, 36.0, footprint) * 7.0) * 6.2831853 / max(0.05, bedThicknessM);
  float layers = sin(bedPhase) * (1.0 - smoothstep(1.0, 3.141593, fwidth(bedPhase))) * rockMass;
  float fracture = (1.0 - smoothstep(0.025, 0.12, abs(blocks - 0.5)))
    * (1.0 - smoothstep(1.0, 5.0, footprint)) * rockMass;
  float beddingRatio = bedThicknessM / max(0.05, jointSpacingM);
  float verticalSquash = mix(1.0, clamp(0.55 / max(0.08, beddingRatio), 1.0, 2.6), rockMass);
  vec3 warp = vec3(chips, geoFilteredNoise(p + 28.6, 2.2, footprint), geoFilteredNoise(p + 63.8, 2.2, footprint));
  vec3 stoneCoord = (p + warp * min(1.2, jointSpacingM * 0.35))
    * vec3(1.0, verticalSquash, 1.0) / max(0.02, jointSpacingM);
  float stoneFootprint = max(length(dFdx(stoneCoord)), length(dFdy(stoneCoord)));
  float cellFade = 1.0 - smoothstep(0.08, 0.35, stoneFootprint);
  vec2 stone = vec2(0.5, 0.18);
  if (cellFade > 0.001 && rock > 0.04) {
    // How squat a block is follows the rock. A bed is cut more closely across its thickness than
    // along the bedding, so the vertical squash is bed thickness against joint spacing rather than
    // one constant: thinly bedded rock breaks into flat slabs, a thick massive unit into blocks.
    // Loose material has no joints to be squat about, so it stays isotropic.
    stone = geoStoneCell(stoneCoord);
  }
  float weathering = smoothstep(0.3, 0.7, blocks + (chips - 0.5) * 0.45);
  float jointAA = min(0.12, stoneFootprint * 0.7);
  float joint = (1.0 - smoothstep(0.025 - jointAA, 0.12 + jointAA, stone.y)) * cellFade * weathering;
  float bevel = smoothstep(0.0, 0.17, stone.y) * cellFade * weathering;
  float stoneTone = 0.75 + chips * 0.26 + layers * 0.15 - fracture * 0.16
    + (grain - 0.5) * 0.48 + (grit - 0.5) * 0.22 - joint * 0.28 + (stone.x - 0.5) * cellFade * 0.3;
  float earthTone = 0.84 + blocks * 0.16 + grain * 0.16 + (grit - 0.5) * 0.14;
  float aggregate = smoothstep(0.38, 0.65, grain) - 0.5;
  float looseSoil = (1.0 - rock) * (1.0 - vegetation) * (1.0 - sealed);
  earthTone += aggregate * 0.12 + (particles - 0.5) * 0.22;
  stoneTone += (particles - 0.5) * 0.16 + (pores - 0.5) * 0.08;
  float coverPatch = smoothstep(0.31, 0.68, macro * 0.57 + meadow * 0.43);
  float turfTone = 0.73 + macro * 0.19 + meadow * 0.17 + blocks * 0.12 + chips * 0.045;
  float tone = mix(mix(earthTone, turfTone, vegetation), stoneTone, rock);
  diffuseColor.rgb *= mix(tone, 0.94 + grain * 0.1, sealed);
  // Broad, filtered patches remain continuous across source-grid cells. Local pigment is
  // constrained by the classified surface weights rather than inventing a new land cover.
  vec3 grassPigment = mix(vec3(0.91, 0.97, 0.79), vec3(1.04, 1.02, 0.89), coverPatch);
  vec3 soilPigment = mix(vec3(0.89, 0.94, 0.95), vec3(1.08, 0.98, 0.82), meadow);
  vec3 stonePigment = mix(vec3(0.88, 0.94, 1.02), vec3(1.06, 1.02, 0.93), macro);
  diffuseColor.rgb *= mix(mix(soilPigment, grassPigment, vegetation), stonePigment, rock)
    * (1.0 - sealed) + vec3(sealed);
  diffuseColor.rgb += rock * (chips - 0.5) * vec3(0.022, 0.026, 0.03);
  diffuseColor.rgb += looseSoil * (grit - 0.5) * vec3(0.035, 0.021, 0.008);
  diffuseColor.rgb = max(diffuseColor.rgb, vec3(0.0));
  geoHeight = mix(mix(0.035 * grain + 0.07 * chips + 0.008 * grit,
    0.012 * grain + 0.022 * chips + 0.018 * blocks,vegetation),
    (0.32 * blocks + 0.12 * chips + layers * 0.035 - fracture * 0.09
    + bevel * 0.07 + grain * 0.06 + grit * 0.008) * (0.55 + 0.45 * competence), rock) * (1.0 - sealed * 0.85);  geoHeight += (particles * 0.00065 + pores * 0.00012) * (1.0 - sealed)
    + looseSoil * aggregate * 0.006;
  // ---------------------------------------------------------------------------------------------
  // Landform processes.
  //
  // The generator already decides which processes shaped this scenario, and until now the surface drew
  // the same rock-and-soil treatment whatever they were: a dune field, a limestone tower karst, a
  // glacier-scoured trough and a salt pan all showed the same grain. Each block below is gated by its
  // own process weight, so a scenario that declares none draws exactly what it drew before.
  //
  // These are shading patterns at the scale a reader inspects, not new elevations. The raster, the
  // collision surface and the exported heights are unchanged, exactly as for every other relief term
  // in this file.
  // ---------------------------------------------------------------------------------------------
  vec3 geoTrueN = geoTrueNormal(vNormal);
  float geoSlope = clamp(1.0 - geoTrueN.y, 0.0, 1.0);
  float geoSteep = smoothstep(0.32, 0.72, geoSlope);
  float geoFlatF = 1.0 - smoothstep(0.05, 0.28, geoSlope);
  vec2 geoAspect = geoTrueN.xz / max(0.15, length(geoTrueN.xz));
  vec2 geoAcross = vec2(-geoAspect.y, geoAspect.x);

  // Slope is the one process every scenario shares, and it is the one the raster cannot resolve: a face
  // sheds its cover and its grains travel down it, so chutes appear on ground the 100 m grid calls flat.
  float chute = geoFilteredNoise(vec3(dot(p.xz, geoAcross) * 7.0, 0.0, dot(p.xz, geoAspect) * 3.0), 4.0, footprint);
  float chuteMask = geoSteep * (1.0 - rockMass * 0.35);
  diffuseColor.rgb *= 1.0 + (chute - 0.5) * 0.13 * chuteMask;
  geoHeight += (chute - 0.5) * 0.05 * chuteMask;
  geoRoughness += (chute - 0.5) * 0.06 * chuteMask;

  // Wind-blown sand: ripples run across the wind, not along it, and the crests are coarser than the
  // troughs because the fines are winnowed out of them.
  if (geoProcessA.x > 0.01) {
    float ripplePhase = dot(p.xz, geoWind) * 19.0 + (geoNoise(p / 3.0) - 0.5) * 5.0;
    float ripple = sin(ripplePhase) * (1.0 - smoothstep(0.3, 1.4, footprint));
    float winnow = geoFilteredNoise(p + 61.0, 0.09, footprint);
    float streakWarp = geoFilteredNoise(p * 0.6 + 11.0, 4.0, footprint);
    float streak = geoFilteredNoise(vec3(dot(p.xz, geoWind) * 0.22, (streakWarp - 0.5) * 2.0, dot(p.xz, geoAcross) * 0.35), 6.0, footprint);
    diffuseColor.rgb *= 1.0 + ripple * 0.05 * geoProcessA.x + (winnow - 0.5) * 0.1 * geoProcessA.x + (streak - 0.5) * 0.22 * geoProcessA.x;
    geoHeight += (streak - 0.5) * 0.16 * geoProcessA.x * geoFlatF;
    geoRoughness += (streak - 0.5) * 0.08 * geoProcessA.x;
    geoHeight += ripple * 0.02 * geoProcessA.x * geoFlatF;
    geoRoughness += ripple * 0.03 * geoProcessA.x;
  }

  // Karst dissolution: rillenkarren flute the steep faces along the fall line, rundkarren round the flat
  // ground between them, and a dissolved surface is smoother than the jointed rock around it.
  if (geoProcessA.y > 0.01) {
    float flute = geoFilteredNoise(vec3(dot(p.xz, geoAcross) * 24.0, p.y * 0.8, 0.0), 1.2, footprint);
    float clint = geoStoneCell(p / 0.9).x;
    float fluteCut = (1.0 - smoothstep(0.04, 0.18, abs(flute - 0.5))) * geoSteep;
    float clintCut = (1.0 - smoothstep(0.05, 0.3, clint)) * geoFlatF;
    float runnel = geoFilteredNoise(vec3(dot(p.xz, geoAcross) * 3.4, p.y * 0.22, 0.0), 4.5, footprint);
    float solution = fluteCut + clintCut + (1.0 - smoothstep(0.16, 0.42, abs(runnel - 0.5))) * 0.7;
    diffuseColor.rgb *= 1.0 - solution * 0.15 * geoProcessA.y;
    geoRoughness -= solution * 0.12 * geoProcessA.y;
    geoHeight += ((flute - 0.5) * 0.05 * geoSteep + (clint - 0.5) * 0.03 * geoFlatF) * geoProcessA.y;
  }

  // Ice: striations run along the flow and polish what they cross, so the rock reads smooth rather than
  // rough wherever the ice passed, with the scratches surviving in the hollows.
  if (geoProcessA.z > 0.01) {
    float along = dot(p.xz, geoAspect);
    float striation = geoFilteredNoise(vec3(dot(p.xz, geoAcross) * 30.0, along * 0.5, 0.0), 0.7, footprint);
    float polish = (1.0 - smoothstep(0.12, 0.5, geoSlope)) * geoProcessA.z;
    diffuseColor.rgb *= 1.0 - (1.0 - striation) * 0.1 * geoProcessA.z * geoSteep;
    geoRoughness -= polish * 0.1;
    geoHeight += (striation - 0.5) * 0.02 * geoProcessA.z * geoSteep;
  }

  // An evaporite crust cracks into polygons as it dries, and the raised edges of those polygons are the
  // only relief on an otherwise flat pan.
  if (geoProcessA.w > 0.01) {
    float crustWeight = geoProcessA.w * (1.0 - smoothstep(3.0, 18.0, p.y - geoPlayaFloorM)) * geoFlatF;
    if (crustWeight > 0.01) {
      float crustFade = 1.0 - smoothstep(0.25, 0.9, footprint);
      vec2 crust = geoStoneCell(p / 1.6);
      float crustRidge = (1.0 - smoothstep(0.02, 0.14, crust.y)) * crustFade;
      diffuseColor.rgb *= 1.0 + ((crust.x - 0.5) * 0.09 - crustRidge * 0.1) * crustWeight;
      geoRoughness += ((crust.x - 0.5) * 0.1 - crustRidge * 0.06) * crustWeight;
      geoHeight += ((crust.x - 0.5) * 0.03 - crustRidge * 0.02) * crustWeight * crustFade;
    }
  }

  // Badlands: the same fall line, cut far harder. Close-set rills incise the steep ground and leave the
  // sharp-edged ridges that make this landform read as recently eroded.
  if (geoProcessB.x > 0.01) {
    float rill = geoFilteredNoise(vec3(dot(p.xz, geoAcross) * 20.0, p.y * 0.5, 0.0), 1.6, footprint);
    float rillCut = (1.0 - smoothstep(0.07, 0.24, abs(rill - 0.5))) * geoSteep;
    float gully = geoFilteredNoise(vec3(dot(p.xz, geoAcross) * 3.0, p.y * 0.14, 0.0), 9.0, footprint);
    float gullyCut = (1.0 - smoothstep(0.12, 0.34, abs(gully - 0.5))) * geoSteep;
    diffuseColor.rgb *= 1.0 - (rillCut * 0.17 + gullyCut * 0.14) * geoProcessB.x;
    geoRoughness += (rillCut * 0.06 + gullyCut * 0.05) * geoProcessB.x;
    geoHeight -= (rillCut * 0.07 + gullyCut * 0.3) * geoProcessB.x;
  }

  // Volcanic ground is either clinker, which is angular and rough, or rope, which is smooth and lies on
  // the gentle ground where the flow ponded.
  if (geoProcessB.y > 0.01) {
    float clinker = geoFilteredNoise(p + 17.0, 0.35, footprint);
    float rope = sin(p.y * 3.2 + (geoNoise(p / 2.5) - 0.5) * 6.0) * geoFlatF;
    float clinkerMask = geoSteep * smoothstep(0.45, 0.78, clinker);
    diffuseColor.rgb *= 1.0 - clinkerMask * 0.15 * geoProcessB.y + rope * 0.03 * geoProcessB.y;
    geoRoughness += clinkerMask * 0.12 * geoProcessB.y;
    geoHeight += ((clinker - 0.5) * 0.09 * geoSteep + rope * 0.01) * geoProcessB.y;
  }

  // Travertine is deposited by the water that crosses it, so it cements the rims it spills over and
  // leaves the pools behind them smooth.
  if (geoProcessB.z > 0.01) {
    float rim = 1.0 - smoothstep(0.04, 0.18, abs(geoFilteredNoise(p, 2.2, footprint) - 0.5));
    float pool = 1.0 - smoothstep(0.03, 0.14, geoSlope);
    float cement = rim * smoothstep(0.3, 0.6, geoSlope) + pool * 0.4;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, 1.1, 1.04), clamp(cement, 0.0, 1.0) * geoProcessB.z);
    geoRoughness -= clamp(cement, 0.0, 1.0) * 0.12 * geoProcessB.z;
    geoHeight += (rim - 0.5) * 0.05 * geoProcessB.z;
  }

  // Running water scours what it crosses: bedload polishes the valley floor and leaves a bed that is
  // smoother and slightly darker than the slopes above it.
  if (geoProcessB.w > 0.01) {
    float scour = geoFilteredNoise(p * 2.0 + 41.0, 0.8, footprint);
    float bed = geoFlatF * smoothstep(0.35, 0.72, scour);
    diffuseColor.rgb *= 1.0 - bed * 0.09 * geoProcessB.w;
    geoRoughness -= bed * 0.15 * geoProcessB.w;
    geoHeight += (scour - 0.5) * 0.02 * geoProcessB.w * geoFlatF;
  }

  // Banded strata: a stack of beds of different hardness weathers into ledges and recesses, so the
  // banding shows as relief and as tone rather than as colour alone. This is what reads as Danxia.
  if (geoProcessC.x > 0.01) {
    float bandM = max(0.4, bedThicknessM);
    float bandPhase = (p.y + geoFilteredNoise(p, 12.0, footprint) * 4.0) / bandM;
    float ledge = smoothstep(0.35, 0.5, abs(fract(bandPhase) - 0.5) * 2.0);
    float bedTone = geoNoise(vec3(0.0, floor(bandPhase) * 1.7, 0.0)) - 0.5;
    float bandFade = 1.0 - smoothstep(0.6, 4.0, footprint);
    diffuseColor.rgb *= 1.0 + bedTone * 0.28 * geoProcessC.x * bandFade - ledge * 0.1 * geoProcessC.x;
    geoRoughness += (bedTone * 0.16 - ledge * 0.05) * geoProcessC.x * bandFade;
    geoHeight += (ledge * 0.5 - 0.5) * 0.05 * geoProcessC.x * bandFade * geoSteep;
  }

  // Columnar jointing: a lava flow cools into polygonal columns, so the surface is a field of prisms
  // rather than a bedded rock. The columns stand vertically, which is why the pattern is in plan.
  if (geoProcessC.y > 0.01) {
    float columnFade = 1.0 - smoothstep(0.3, 1.6, footprint);
    vec2 column = geoStoneCell(p / 1.1);
    float columnEdge = (1.0 - smoothstep(0.015, 0.08, column.y)) * columnFade;
    float columnFace = geoHash(vec3(floor(p.x / 1.1), 0.0, floor(p.z / 1.1))) - 0.5;
    diffuseColor.rgb *= 1.0 + columnFace * 0.16 * geoProcessC.y - columnEdge * 0.24 * geoProcessC.y;
    geoRoughness += (columnFace * 0.14 - columnEdge * 0.08) * geoProcessC.y;
    geoHeight += ((column.x - 0.5) * 0.02 - columnEdge * 0.05) * geoProcessC.y * columnFade;
  }

  // Frost shattering: repeated freeze-thaw breaks rock into angular debris that then moves downslope,
  // leaving shattered faces above and a scatter of blocks below.
  if (geoProcessC.z > 0.01) {
    float shard = geoFilteredNoise(p * 3.2 + 83.0, 0.3, footprint);
    float shardEdge = smoothstep(0.55, 0.85, shard) * geoSteep;
    float blockField = smoothstep(0.6, 0.9, geoFilteredNoise(p + 127.0, 0.6, footprint)) * (1.0 - geoSteep);
    float debrisField = smoothstep(0.52, 0.86, geoFilteredNoise(p * 0.8 + 211.0, 5.0, footprint));
    float angular = 1.0 - abs(shard - 0.5) * 2.0;
    diffuseColor.rgb *= 1.0 + angular * 0.1 * geoProcessC.z - blockField * 0.08 * geoProcessC.z;
    geoRoughness += (shardEdge * 0.16 + blockField * 0.1 + debrisField * 0.12) * geoProcessC.z;
    geoHeight += ((shard - 0.5) * 0.07 * shardEdge + (angular - 0.3) * 0.03 * blockField + (debrisField - 0.5) * 0.24) * geoProcessC.z;
  }

  // Cut terraces: an engineered or structural bench is level across its tread and steps sharply at its
  // riser, which is a different shape from a natural bed edge however similar the spacing looks.
  if (geoProcessC.w > 0.01) {
    float benchM = max(0.5, bedThicknessM * 1.6);
    float benchPhase = fract(p.y / benchM);
    float riser = 1.0 - smoothstep(0.02, 0.12, benchPhase);
    float tread = smoothstep(0.08, 0.3, benchPhase);
    diffuseColor.rgb *= 1.0 - riser * 0.12 * geoProcessC.w + (tread - 0.6) * 0.07 * geoProcessC.w;
    geoRoughness += ((1.0 - tread) * 0.1 - riser * 0.06) * geoProcessC.w;
    geoHeight += ((0.5 - riser) * 0.06 + (tread - 0.5) * 0.02) * geoProcessC.w;
  }

  // Kilometre-scale weathering survives overview filtering. Ripple and pebble
  // relief fades independently when its wavelength falls below a screen pixel.
  float province = geoFilteredNoise(p + 517.0, 1750.0, footprint);
  float wash = (province-.5)*.6 + (macro-.5)*.4;
  vec3 soilWash = mix(vec3(.72,.54,.41),vec3(1.27,1.11,.8),smoothstep(-.26,.3,wash));
  diffuseColor.rgb *= mix(vec3(1.),soilWash,looseSoil*(1.-vGeoFacies.w));
  diffuseColor.rgb *= 1. + (coverPatch-.5)*.22*vegetation + wash*.33*(1.-sealed);
  float gravelCover=vGeoFacies.x, sandCover=vGeoFacies.y;
  float marshCover=vGeoFacies.z, frostCover=vGeoFacies.w;
  float ripplePhase=dot(p.xz,geoWind)*31.416+6.*chips+2.*blocks;
  float rippleAA=1.-smoothstep(.6,3.,fwidth(ripplePhase));
  float bedRipple=sin(ripplePhase)*rippleAA;
  float pebbles=smoothstep(.33,.72,grain+.22*(grit-.5))-.5;
  float litter=(chips-.5)*.65+(meadow-.5)*.35;
  float iceCrust=(grit-.5)*.65+(blocks-.5)*.35;
  diffuseColor.rgb *= 1.+gravelCover*(.39*pebbles+.18*(chips-.5))
    +sandCover*(.095*bedRipple+.23*wash)+marshCover*.42*litter+frostCover*.17*iceCrust;
  geoHeight += gravelCover*.055*pebbles + sandCover*.008*bedRipple
    + marshCover*.027*litter + frostCover*.013*iceCrust;
  geoRoughness += gravelCover*.055 + sandCover*.049 - marshCover*.14 - frostCover*.07;
  float mineralSpark = smoothstep(0.61, 0.78, particles) * rock;
  float dampPores = wet * (1.0 - smoothstep(0.35, 0.65, grain)) * (1.0 - sealed);
  diffuseColor.rgb *= 1.0 - dampPores * 0.09;
  geoRoughness = clamp(geoRoughness + mix(0.94, 0.79, rock) + (grain - 0.5) * 0.1 - wet * 0.27
    - mineralSpark * 0.12 - dampPores * 0.06, 0.42, 0.99);
  if(geoRiverSpan>0.0){
    vec2 mapUv=vec2(p.x,-p.z)/geoRiverSpan+.5;
    vec4 ink=texture2D(geoRiverInk,mapUv);
    float pixels=footprint*2048.0/geoRiverSpan;
    float fade=smoothstep(.10,.68,pixels);
    float water=clamp(ink.a*(1.0+.35*min(pixels,3.0)),0.0,1.0)*fade;
    vec3 riverColor=vec3(.041,.29,.36);
    if(geoHeadAudit>.5){
      vec3 warning=ink.r>ink.g?vec3(1.,.33,.02):vec3(.98,.04,.38);
      float strength=smoothstep(.01,.32,ink.r+ink.g);
      riverColor=mix(riverColor,warning,strength);
      water=max(water,strength*fade);
    }
    diffuseColor.rgb=mix(diffuseColor.rgb,riverColor,water*.9);
    geoRoughness=mix(geoRoughness,.44,water);
  }
} else if (geoSurfaceEnabled > 0.5) {
  float sediment = geoFilteredNoise(p, 0.18, footprint);
  float sand = geoFilteredNoise(p + 191.0, 0.032, max(footprint,.010));
  float warp = geoFilteredNoise(p, 2.2, footprint);
  float phase = dot(p.xz, geoWind)*17.0 + 7.0*warp + 1.7*sin(dot(p.xz,geoWind.yx)*1.7);
  float ripple = (sin(phase)+.22*sin(phase*2.0))*(1.0-smoothstep(.8,3.14,fwidth(phase)));
  float reef = smoothstep(.42,.79, .46*vGeoStructure.w + .4*warp +
    1.6*(1.0-clamp(geoTrueNormal(vNormal).y,0.0,1.0)));
  float light = exp(-geoKd*max(0.0,geoSeaLevel-p.y));
  float gravel = smoothstep(.38,.69,sediment);
  vec3 bottom = mix(vec3(.51,.44,.29),vec3(.13,.17,.14),reef);
  bottom *= .8 + .26*gravel + .15*ripple*(1.0-reef) + .2*(sand-.5);
  // Filter the moving refraction pattern out at regional scale.
  vec2 uv = p.xz*4.2 + vec2(1.9*warp,2.7*warp);
  float phaseA=sin(uv.x+geoSeaTime*.77)+sin(uv.y-geoSeaTime*.49);
  float phaseB=sin(dot(uv,vec2(.71,.94))+.63*geoSeaTime)+cos(uv.y*1.6+.4*phaseA);
  float caustic=1.0-smoothstep(.0,.24,abs(phaseA+.68*phaseB));
  caustic*=light*(1.0-smoothstep(.016,.24,footprint));
  diffuseColor.rgb = mix(diffuseColor.rgb,bottom*vec3(.44,.87,1.07),.22+.65*light)*(.48+.52*light);
  diffuseColor.rgb *= .94 + .36*caustic;
  geoHeight = mix(.004*ripple,.018*gravel,reef)+sediment*.003;
  geoRoughness = mix(.81,.58,reef);
}
`;

export function createTerrainSurfaceMaterial() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.02 });
  const uniforms = {
    geoSurfaceEnabled: { value: 0 },
    geoContourM: { value: 0 },
    geoSeaLevel: { value: 0 },
    geoKd: { value: .1 },
    geoImage: { value: null },
    geoImageSpan: { value: 0 },
    geoRiverInk: { value: null },
    geoRiverSpan: { value: 0 },
    geoHeadAudit: { value: 0 },
    geoSeaTime: { value: 0 },
    geoPlayaFloorM: { value: -2000 },
    geoVerticalScale: { value: 1 },
    geoProcessA: { value: new THREE.Vector4(0, 0, 0, 0) },
    geoProcessB: { value: new THREE.Vector4(0, 0, 0, 0) },
    geoProcessC: { value: new THREE.Vector4(0, 0, 0, 0) },
    geoWind: { value: new THREE.Vector2(1, 0) }
  };
  material.userData.terrainSurface = {
    version: 6,
    representation: "illustrative procedural surface, not surveyed microtopography",
    coordinates: "unexaggerated local metres",
    wavelengthsM: [160, 48, 36, 14, 4, 2.2, 1.6, 1.2, 0.9, 0.18, 0.09, 0.045, 0.008, 0.002],
    jointSpacingSource: "lithology and bed thickness, see geoLithology.js",
    structureRangesM: { jointSpacing: [0.02, 20], bedThickness: [0.01, 50] },
    processes: {
      source: "terrainPresetProcessProfile, see geoEngine.js",
      names: ["aeolian", "karst", "glacial", "evaporite", "badlands", "volcanic", "travertine", "fluvial",
        "banded strata", "columnar jointing", "frost shattering", "cut terraces"],
      slopeFrom: "true ground slope, recovered from the shading normal with the vertical exaggeration removed"
    },
    uniforms
  };
  material.customProgramCacheKey = () => "geolab-terrain-surface-v6";
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${VARYINGS}\nattribute vec4 terrainSurface;\nattribute vec4 terrainStructure;\nattribute vec4 terrainFacies;\nattribute float marineMask;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vec3 geoWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        vGeoPositionM = vec3(geoWorld.x, geoWorld.y / geoVerticalScale, geoWorld.z) * 1000.0;
        vGeoSurface = terrainSurface;
        vGeoFacies = terrainFacies;
        geoMarine = marineMask;
        vGeoStructure = terrainStructure;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${VARYINGS}\n${SLOPE_FUNCTIONS}\n${SURFACE_FUNCTIONS}\n${MATERIAL_FILTERING_GLSL}`)
      // Analytical swatches are calibrated sRGB, independent of sun, fog and filmic exposure.
      .replace("#include <color_fragment>", `#include <color_fragment>
        if (geoSurfaceEnabled < 0.5 && geoContourM > 0.0) {
            float level = vGeoPositionM.y / geoContourM;
            float pixel = max(fwidth(level), 0.00001);
            float major = abs(fract(level * 0.2 + 0.5) - 0.5) * 5.0;
            float minor = abs(fract(level + 0.5) - 0.5);
            float ink = max(0.23 * (1.0 - smoothstep(0.05, 0.82, minor / pixel)) * (1.0 - smoothstep(0.12,0.42,pixel)),
                            0.48 * (1.0 - smoothstep(0.20, 1.15, major / pixel)) * (1.0 - smoothstep(0.65,1.6,pixel)));
            if (vGeoPositionM.y > geoSeaLevel && pixel > 0.00002)
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.028,0.041,0.042), ink);
        }
        if (geoSurfaceEnabled < 0.5) {
          gl_FragColor = diffuseColor;
          #include <colorspace_fragment>
          return;
        }
        ${SURFACE_COLOR}`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\nif (geoSurfaceEnabled > 0.5) roughnessFactor = geoRoughness;`)
      .replace("#include <metalnessmap_fragment>", `#include <metalnessmap_fragment>\nif (geoSurfaceEnabled > 0.5) metalnessFactor = 0.0;`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        vec3 geoBaseNormal = normal;
        if (geoSurfaceEnabled > 0.5) normal = geoPerturbNormal(normal, geoHeight);
        roughnessFactor = materialFilteredRoughness(roughnessFactor, geoBaseNormal, normal);`);
  };
  return material;
}

export function updateTerrainSurfaceMaterial(material, params, viewMode, process = terrainPresetProcessProfile(params), playaFloorM = null) {
  const uniforms = material.userData.terrainSurface.uniforms;
  uniforms.geoSurfaceEnabled.value = viewMode === "landscape" ? 1 : 0;
  uniforms.geoSeaLevel.value = Number(params?.seaLevel) || 0;
  uniforms.geoKd.value = attenuation(params);
  uniforms.geoPlayaFloorM.value = playaFloorM ?? -2000;
  uniforms.geoVerticalScale.value = Number(params?.verticalScale) || 1;
  const weight = value => Math.max(0, Math.min(1, Number(value) || 0));
  uniforms.geoProcessA.value.set(
    weight(process?.duneField), weight(process?.karstDissolution),
    weight(process?.glacialTrough), weight(process?.evaporiteCrust)
  );
  uniforms.geoProcessB.value.set(
    weight(process?.badlandsRill), weight(process?.volcanicCone),
    Math.max(weight(process?.travertineTerrace), weight(process?.carbonatePool)),
    weight(process?.hydrologyCoupling)
  );
  uniforms.geoProcessC.value.set(
    Math.max(weight(process?.danxiaStrata), weight(process?.loessGully) * 0.6),
    weight(process?.columnarJointing),
    Math.max(weight(process?.frostWedging), weight(process?.amphitheaterErosion)),
    Math.max(weight(process?.engineeredTerrace), weight(process?.terraceFrequency))
  );
  const bearing = Number(process?.aeolianAlignmentDeg ?? params?.windDirection);
  const radians = (Number.isFinite(bearing) ? bearing : 0) * Math.PI / 180;
  uniforms.geoWind.value.set(Math.cos(radians), Math.sin(radians));
}
