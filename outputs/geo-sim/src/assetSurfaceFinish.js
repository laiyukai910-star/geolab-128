/*
 * Procedural surface finishes for display assets.
 *
 * The workspace builds its facilities, vegetation, organisms and rocks as untextured procedural
 * meshes carrying only vertex colour. A vertex colour cannot show a mortar joint, a brushed metal
 * panel, bark fissures or a rain streak, so without a finish layer every asset of one class reads as
 * the same flat shell however good its geometry is. This module adds that layer as a shader
 * modification rather than as image maps: no texture is downloaded, none is stored, and every
 * pattern is evaluated from the fragment's own position.
 *
 * Coordinate space. Patterns are anchored to the instance, not to the world. `finishMetres` is the
 * fragment's offset from its own instance origin in metres, so a building keeps its courses
 * horizontal and its rain streaks vertical when the instance is rotated on a slope, and two
 * neighbouring copies of one model do not share a pattern; `finishSeed` decorrelates them. The offset
 * uses the lengths of the instance's axes in object space. Rotation therefore carries the pattern
 * with the object; non-uniform scale is accounted for in both coordinates and projection normals.
 *
 * Scale. The workspace draws a 128 km sandbox, so a displayed facility is a hundred metres or more
 * across and a wall is hundreds of screen pixels wide. A real 0.36 m brick course would be a fifth of
 * a pixel and would be filtered away, which is why the patterns here are proportions of the instance
 * rather than fixed dimensions: `fs` is the fragment's position measured in instance heights, and
 * every wavelength below is written as a fraction of that. A course is one thirty-fifth of a
 * building's height whatever size the building is drawn at, so the finish reads the same on a
 * landmark tower as on a kiosk, and it is honest about being a proportion rather than a dimension.
 * The pixel-footprint filter still suppresses any pattern the screen cannot resolve.
 *
 * Budget. Every pattern is a function of quantities the shader already has; the finish adds no
 * attribute, no texture unit and no draw call, and reuses the material's program through a versioned
 * cache key.
 *
 * What this is NOT. These are illustrative finishes, not surveyed materials: rust, lichen, staining
 * and wear are synthesised rather than simulated, and a joint spacing is a display proportion, not a
 * measured brick dimension. The finish writes only to `diffuseColor`, `roughnessFactor`,
 * `metalnessFactor` and the shading normal. It never reads or writes a scientific array, it does not
 * displace geometry, and it does not alter collision surfaces or silhouettes.
 */

import { MATERIAL_FILTERING_GLSL } from "./materialFiltering.js";

export const ASSET_SURFACE_VERSION = 4;

/** Every material class the asset pipeline can assign. Each one must resolve to a pattern. */
export const ASSET_SURFACE_CLASSES = Object.freeze([
  "mineral", "organic", "water", "glass", "metal", "masonry", "wildlife", "technical"
]);

/*
 * Feature proportions, as a fraction of the instance's own height, listed here rather than buried in
 * the shader so a reader can check what a finish claims to draw. A 150 m building therefore shows
 * courses about 4 m apart: a display proportion chosen to read as masonry at inspection range, not
 * the 0.2 m of a real brick wall.
 */
export const ASSET_SURFACE_FEATURES = Object.freeze({
  masonryCourse: 0.035, masonryHeadJoint: 0.085, masonryStreak: 0.022,
  stoneCourse: 0.03, stoneBlock: 0.07,
  metalPanel: 0.11, metalSubPanel: 0.075, metalBrush: 0.03,
  glassPanel: 0.12, glassGrain: 0.004,
  technicalEdge: 0.06, technicalWear: 0.035,
  barkGroove: 0.005, barkPlate: 0.025, barkLichen: 0.06,
  canopyClump: 0.12, canopyLeaf: 0.022, canopyFine: 0.007,
  grassBlade: 0.05, shrubClump: 0.05,
  rockFissure: 0.25, rockGrain: 0.02, rockSpeckle: 0.004,
  snowGrain: 0.012, snowSinter: 0.09,
  earthAggregate: 0.02, earthClod: 0.09,
  furStreak: 0.006, furDapple: 0.05,
  waterRipple: 0.16, waterCapillary: 0.01
});

/*
 * Sub-variants. A material class is too coarse for two assets as different as a stone wall and a snow
 * drift, both of which the pipeline files under `mineral`. A variant selects the pattern set within a
 * class, and is recorded on the material so a rendered scene can still say what it drew.
 */
const KIND_VARIANTS = Object.freeze({
  // Metal is separated by what the metal is: a rolled section, a galvanised lattice, a painted mast, a
  // stranded cable or a moulded composite. They corrode, reflect and fail differently, and one brushed
  // sheet pattern was drawing all five.
  "rail-profile": "structural", "crane-boom": "structural", "crane-tower": "structural",
  "truss-tower": "structural", "telescope-mount": "structural",
  "electrical-gantry": "galvanised", "antenna-array": "galvanised", "sensor-mast": "galvanised",
  "solar-rack": "galvanised", "cooling-rack": "galvanised", "louver-screen": "galvanised",
  "railing": "galvanised",
  "tapered-mast": "painted", "streetlight": "painted", "sluice-gate": "painted",
  "facade-fin": "painted", "solar-panel-frame": "painted",
  "braided-cable": "strand",
  "turbine-blade": "composite",
  // A dome is a painted shell with one slit, so it takes the painted-metal surface rather than glazing.
  "observatory-dome": "painted",
  // Masonry is separated the same way: cast concrete has formwork and tie holes, render has a trowel
  // and patches, and only brickwork has courses. Thirty-two kinds were sharing the courses.
  "bridge-pier": "concrete", "buttress-dam": "concrete", "stepped-spillway": "concrete",
  "chamfered-slab": "concrete", "flood-resilient-base": "concrete", "intake-gate": "concrete",
  "intake-gallery": "concrete", "tunnel-portal": "concrete", "utility-gallery": "concrete",
  "observation-deck": "concrete", "stadium-bowl": "concrete", "water-treatment-works": "concrete",
  "ferry-terminal": "concrete", "service-core": "concrete", "entrance-canopy": "concrete",
  "evacuation-shelter": "render", "river-hatchery": "render", "fire-watch-tower": "render",
  "trailhead-kiosk": "render",
  // A plaza or a court is paved, not painted: slab joints and joint sand, not marking wear.
  "patterned-plaza": "paving", "sports-court": "paving", "security-forecourt": "paving",
  // A greenhouse is read by its condensation and its glazing-bar dirt.
  "greenhouse-bay": "horticultural",

  "snow-drift": "snow",
  "fractured-rock": "rock", "talus-cluster": "rock", "quarry-bench": "rock",
  "stone-retaining-wall": "masonry-stone",
  "levee": "earth", "canal-bank": "earth",
  "hipped-roof": "roof",
  // Paved surfaces are slabs and asphalt, not walls: they carry expansion joints, polished wheel
  // paths and edge dirt instead of courses of brick.
  "crowned-road": "pavement", "grooved-runway": "pavement", "station-platform": "pavement",
  "port-apron": "pavement", "curbed-bay": "pavement", "service-yard": "pavement", "trail-strip": "pavement",
  "fluted-trunk": "bark",
  "broadleaf-canopy": "canopy", "layered-conifer": "canopy",
  "crossed-grass": "grass", "crop-row": "grass", "reed-cluster": "grass",
  "understory-cluster": "shrub", "irregular-shrub": "shrub",
  "stadium-field": "turf",
  "rail-sleeper": "timber",
  "windbreak-screen": "fabric", "market-awning": "fabric"
});

const SHARED_FUNCTIONS = /* glsl */`
float finishHash(vec3 p){p=fract(p*0.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float finishNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
  return mix(mix(mix(finishHash(i),finishHash(i+vec3(1,0,0)),f.x),mix(finishHash(i+vec3(0,1,0)),finishHash(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(finishHash(i+vec3(0,0,1)),finishHash(i+vec3(1,0,1)),f.x),mix(finishHash(i+vec3(0,1,1)),finishHash(i+1.0),f.x),f.y),f.z);}
// One octave, band-limited to the pixel footprint: below a wavelength the screen cannot resolve, the
// pattern fades toward its mean instead of being sampled into aliasing. Wavelengths are instance
// proportions, so the footprint is converted into the same units before it is compared.
float finishWave(vec3 p,float wavelength,float footprint){
  float fade=1.0-smoothstep(wavelength*0.25,wavelength*1.6,footprint);
  if(fade<0.002)return 0.5;
  return mix(0.5,finishNoise(p/wavelength),fade);}
// Distance fade for a periodic line set: 1 on the line, 0 away from it, softened by the footprint.
float finishLines(float coordinate,float period,float width){
  float phase=fract(coordinate/period);
  return 1.0-smoothstep(width*0.3,width,min(phase,1.0-phase)*period);}
// Screen-space normal perturbation, the construction the terrain surface uses: the relief is
// differentiated on screen, so no tangent frame and no tangent attribute are needed.
vec3 finishPerturbNormal(vec3 n,float heightM){
  vec3 dx=dFdx(-vViewPosition)*1000.0,dy=dFdy(-vViewPosition)*1000.0;
  vec3 rx=cross(dy,n),ry=cross(n,dx);
  float determinant=dot(dx,rx);
  if(abs(determinant)<1e-12)return n;
  vec3 gradient=sign(determinant)*(dFdx(heightM)*rx+dFdy(heightM)*ry);
  return normalize(abs(determinant)*n-gradient);}
// Faces looking up collect dust and hold water; walls shed both. finishUpward is 0 down, 1 up.
float finishUpward(vec3 normalMetres){return clamp(normalMetres.y*0.5+0.5,0.0,1.0);}
`;

/*
 * Class pattern sets. Each body runs once per fragment with these in scope:
 *   fs              vec3  position in instance heights, the unit every proportion is written in
 *   fp              float screen footprint in the same unit
 *   finishPanel     vec2  that position projected onto the fragment's dominant face plane
 *   finishNormal    vec3  the fragment's normal in metres space, unit length
 *   finishHeight    float height within the instance, 0 at its base and 1 at its top
 *   finishSeedN     vec3  per-instance offset that decorrelates identical copies
 *   finishRefM      float the instance's own height in metres, which turns a proportion into relief
 *   diffuseColor    vec4  the shaded colour, already carrying vertex colour and instance colour
 * and leaves its results in `finishRelief` (metres of relief), `finishRoughnessDelta` and
 * `finishMetalnessScale`, which are applied after the chunks that own those quantities.
 */
const CLASS_PATTERNS = {
  masonry: /* glsl */`
    // Bed joints are not ruled lines: a slow warp keeps the courses from reading as a printed grid.
    float masonryWarp=(finishNoise(vec3(fs.x*1.7,fs.y*2.3,fs.z*1.7)+finishSeedN)-0.5)*0.006;
    float masonryRow=floor((fs.y+masonryWarp)/0.035);
    float masonryBed=finishLines(fs.y+masonryWarp+finishSeedN.y,0.035,0.0035);
    float masonryHead=finishLines(finishPanel.x+finishSeedN.x+masonryRow*0.042,0.085,0.005);
    float masonryFade=1.0-smoothstep(0.012,0.05,fp);
    float masonryWeather=finishWave(fs*0.5+finishSeedN,0.5,fp);
    // Joints are recessed and dirt collects in them, so a joint reads as a cut, not as a drawn line.
    float masonryJoint=max(masonryBed,masonryHead)*masonryFade*(0.55+0.45*masonryWeather);
    float masonryBlock=finishHash(vec3(masonryRow,floor((finishPanel.x+finishSeedN.x)/0.085),7.0));
    float masonryGrain=finishWave(fs,0.006,fp);
    float masonryPatch=finishWave(fs*0.28+finishSeedN,0.22,fp);
    // Rain runs down a wall, so its streaks are long in y and narrow in x.
    float masonryStreak=finishWave(vec3((finishPanel.x+finishSeedN.x)*2.2,fs.y*0.05,0.0),0.09,fp);
    float masonryRise=smoothstep(0.5,0.86,masonryStreak)*(1.0-smoothstep(0.35,1.0,finishHeight));
    float masonrySplash=1.0-smoothstep(0.03,0.22,finishHeight);
    float masonryUp=finishUpward(finishNormal);
    diffuseColor.rgb*=1.0+(masonryBlock-0.5)*0.075*masonryFade+(masonryGrain-0.5)*0.09
      +(masonryPatch-0.5)*0.1+(masonryUp-0.5)*0.05;
    diffuseColor.rgb*=1.0-masonryJoint*0.28-masonryRise*0.14-masonrySplash*0.16;
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.06,1.02,0.94),masonrySplash*0.35);
    finishRoughnessDelta+=masonryJoint*0.07+(masonryGrain-0.5)*0.05+masonrySplash*0.07-masonryPatch*0.03;
    finishRelief=(masonryJoint*-0.0016+(masonryGrain-0.5)*0.0002+(masonryPatch-0.5)*0.0007)*finishRefM;`,

  metal: /* glsl */`
    float metalFade=1.0-smoothstep(0.005,0.02,fp);
    // Sheet is rolled and brushed along one axis, which is what separates it from painted stone.
    float metalBrush=finishWave(vec3(fs.x*12.0,fs.y*0.6,fs.z*12.0),0.35,fp);
    float metalSeam=max(finishLines(finishPanel.x+finishSeedN.x,0.11,0.004),
      finishLines(finishPanel.y+finishSeedN.y,0.075,0.003))*metalFade;
    float metalSoiling=finishWave(vec3(fs.x*3.0,fs.y*0.12,fs.z*3.0)+finishSeedN,0.14,fp);
    float metalOxide=smoothstep(0.6,0.84,finishWave(fs*1.6+finishSeedN*2.0,0.09,fp))*(1.0-smoothstep(0.25,1.0,finishHeight));
    float metalDust=finishWave(fs,0.004,fp);
    diffuseColor.rgb*=1.0+(metalBrush-0.5)*0.14+(metalDust-0.5)*0.05-metalSeam*0.14;
    diffuseColor.rgb*=mix(vec3(1.0),vec3(1.12,0.86,0.66),metalOxide*0.55);
    diffuseColor.rgb*=1.0-smoothstep(0.62,0.9,metalSoiling)*0.06;
    finishRoughnessDelta+=(metalBrush-0.5)*0.22+metalSeam*0.09+metalOxide*0.3+(metalDust-0.5)*0.04;
    finishMetalnessScale*=(1.0-metalOxide*0.45);
    finishRelief=((metalBrush-0.5)*0.00008-metalSeam*0.0006+(metalOxide-0.5)*0.0003)*finishRefM;`,

  glass: /* glsl */`
    float glassFade=1.0-smoothstep(0.01,0.05,fp);
    // Glazing arrives by the panel, so panel-to-panel reflection differences are the honest detail; a
    // single mirrored sheet across a whole facade is what makes procedural glass read as foil.
    float glassPanel=finishHash(vec3(floor((finishPanel.x+finishSeedN.x)/0.12),floor(fs.y/0.12),11.0));
    float glassGrid=max(finishLines(finishPanel.x+finishSeedN.x,0.12,0.005),
      finishLines(fs.y+finishSeedN.y,0.12,0.005))*glassFade;
    float glassFilm=finishWave(fs*0.7+finishSeedN,0.2,fp);
    float glassRain=finishWave(vec3((finishPanel.x+finishSeedN.x)*2.6,fs.y*0.04,0.0),0.08,fp);
    float glassHaze=smoothstep(0.55,0.88,glassFilm)*0.5+smoothstep(0.7,0.95,glassRain)*0.5;
    float glassGrain=finishWave(fs,0.004,fp);
    diffuseColor.rgb*=1.0+(glassPanel-0.5)*0.05+(glassGrain-0.5)*0.02-glassGrid*0.18-glassHaze*0.07;
    finishRoughnessDelta+=(glassPanel-0.5)*0.06+glassHaze*0.16+glassGrid*0.05;
    finishRelief=(-glassGrid*0.0007+(glassPanel-0.5)*0.00006)*finishRefM;`,

  technical: /* glsl */`
    float technicalFade=1.0-smoothstep(0.006,0.03,fp);
    // Paint on a marked surface wears through in patches and holds dirt at the edge of the marking.
    float technicalWear=smoothstep(0.52,0.82,finishWave(fs+finishSeedN,0.045,fp));
    float technicalEdge=finishLines(finishPanel.x+finishSeedN.x,0.06,0.006)
      *finishLines(finishPanel.y+finishSeedN.y,0.06,0.006)*technicalFade;
    float technicalAggregate=finishWave(fs,0.004,fp);
    float technicalFilm=finishWave(fs*0.45+finishSeedN,0.3,fp);
    diffuseColor.rgb*=1.0+(technicalAggregate-0.5)*0.15-technicalWear*0.16-technicalEdge*0.14+(technicalFilm-0.5)*0.09;
    finishRoughnessDelta+=technicalWear*0.16+(technicalAggregate-0.5)*0.12+(technicalFilm-0.5)*0.08;
    finishRelief=((technicalAggregate-0.5)*0.0002-technicalEdge*0.0003)*finishRefM;`,

  water: /* glsl */`
    float waterFade=1.0-smoothstep(0.02,0.2,fp);
    float waterCapillary=1.0-smoothstep(0.002,0.02,fp);
    float waterPhase=fs.x*26.0+finishNoise(fs*2.0+finishSeedN)*6.0;
    float waterCross=fs.z*38.0+sin(waterPhase)*0.5;
    float waterRipple=sin(waterPhase)*waterFade+sin(waterCross)*waterCapillary*0.35;
    float waterShallow=1.0-smoothstep(0.02,0.35,finishHeight);
    float waterFoam=smoothstep(0.55,0.95,finishWave(fs*3.0+finishSeedN,0.06,fp))*waterShallow;
    diffuseColor.rgb*=1.0+waterRipple*0.05+waterFoam*0.22-waterShallow*0.05;
    diffuseColor.a*=clamp(0.86+waterFoam*0.4+finishHeight*0.14,0.0,1.0);
    finishRoughnessDelta+=-waterFoam*0.18+waterShallow*0.12;
    finishRelief=(waterRipple*0.0016+waterFoam*0.0008)*finishRefM;`,

  organic: /* glsl */`
    float organicBark=finishWave(vec3(fs.x*20.0,fs.y*0.4,fs.z*20.0)+finishSeedN,0.1,fp);
    float organicFissure=finishWave(vec3(fs.x*50.0,fs.y*1.0,fs.z*50.0)+finishSeedN,0.15,fp);
    float organicLichen=smoothstep(0.62,0.86,finishWave(fs+finishSeedN,0.05,fp))*(1.0-smoothstep(0.3,1.0,finishHeight));
    float organicLeafMottle=finishWave(fs+finishSeedN,0.022,fp);
    float organicLeafFine=finishWave(fs+finishSeedN*2.0,0.007,fp);
    // Light reaches the top of a plant and not the inside of it, so height drives the base tone.
    float organicDepth=mix(0.80,1.06,finishHeight)+(finishWave(fs*0.35+finishSeedN,0.2,fp)-0.5)*0.16;
    diffuseColor.rgb*=(1.0+(organicBark-0.5)*0.24+(organicFissure-0.5)*0.14)*organicDepth;
    // Wood sits well below foliage in tone, which is what separates a trunk from its canopy at a
    // glance; the green-dominant test above decides which of the two a fragment belongs to.
    diffuseColor.rgb=mix(diffuseColor.rgb*vec3(0.72,0.66,0.58),diffuseColor.rgb*vec3(0.93,1.05,0.88)*organicDepth,finishFoliage);
    diffuseColor.rgb*=1.0+(organicLeafMottle-0.5)*0.22+(organicLeafFine-0.5)*0.1;
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(0.86,0.95,0.8),organicLichen*0.4);
    finishRoughnessDelta+=mix((organicBark-0.5)*0.16,-0.06+(organicLeafMottle-0.5)*0.12,finishFoliage);
    finishRelief=(mix((organicBark-0.5)*0.0008+(organicFissure-0.5)*0.0004,(organicLeafMottle-0.5)*0.0006,finishFoliage))*finishRefM;`,

  wildlife: /* glsl */`
    float wildlifeFleece=finishWave(vec3(fs.x*30.0,fs.y*30.0,fs.z*5.0)+finishSeedN,0.18,fp);
    float wildlifeDapple=finishWave(fs*1.4+finishSeedN,0.05,fp);
    float wildlifeGuard=finishWave(vec3(fs.x*60.0,fs.y*60.0,fs.z*12.0),0.09,fp);
    float wildlifeDamp=1.0-smoothstep(0.02,0.2,finishHeight);
    diffuseColor.rgb*=1.0+(wildlifeFleece-0.5)*0.15+(wildlifeGuard-0.5)*0.07+(wildlifeDapple-0.5)*0.13;
    diffuseColor.rgb*=mix(1.0,0.88,wildlifeDamp);
    finishRoughnessDelta+=(wildlifeFleece-0.5)*0.18-wildlifeDamp*0.14;
    finishRelief=((wildlifeFleece-0.5)*0.0004+(wildlifeGuard-0.5)*0.0002)*finishRefM;`
};

/*
 * Mineral and organic cover are too varied for one pattern each, so a variant swaps the body while
 * the shared preamble, parameters and tail stay identical.
 */
const VARIANT_PATTERNS = {
  "mineral:rock": /* glsl */`
    float rockFissure=finishWave(vec3(fs.x*1.6,fs.y*5.0,fs.z*1.6)+finishSeedN,0.28,fp);
    float rockGrain=finishWave(fs,0.02,fp);
    float rockSpeck=finishWave(fs+finishSeedN*3.0,0.004,fp);
    float rockDust=finishWave(fs*0.6+finishSeedN,0.11,fp);
    float rockUp=finishUpward(finishNormal);
    float rockMoss=smoothstep(0.66,0.9,finishWave(fs*0.9+finishSeedN,0.17,fp))*(1.0-smoothstep(0.35,0.75,finishHeight));
    float rockCrack=1.0-smoothstep(0.03,0.16,abs(rockFissure-0.5));
    diffuseColor.rgb*=1.0+(rockGrain-0.5)*0.22+(rockSpeck-0.5)*0.15+(rockDust-0.5)*0.11-rockCrack*0.18;
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.06,1.02,0.92),rockUp*0.18);
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(0.8,0.94,0.72),rockMoss*0.35);
    finishRoughnessDelta+=(rockGrain-0.5)*0.16+(rockSpeck-0.5)*0.1+rockMoss*0.06;
    finishRelief=((rockGrain-0.5)*0.003+(rockSpeck-0.5)*0.0006-rockCrack*0.003)*finishRefM;`,

  "mineral:snow": /* glsl */`
    float snowGrain=finishWave(fs+finishSeedN,0.012,fp);
    float snowSinter=finishWave(fs*1.5+finishSeedN,0.06,fp);
    float snowWind=finishWave(vec3(fs.x*0.7,fs.y*6.0,fs.z*0.7)+finishSeedN,0.2,fp);
    float snowSparkle=step(0.982,finishHash(floor(fs*70.0)));
    float snowDirty=smoothstep(0.7,0.95,finishWave(fs*0.8+finishSeedN,0.13,fp));
    diffuseColor.rgb*=1.0+(snowGrain-0.5)*0.08+(snowSinter-0.5)*0.05-snowDirty*0.06;
    diffuseColor.rgb+=vec3(snowSparkle)*0.06;
    finishRoughnessDelta+=(snowGrain-0.5)*0.1-snowSinter*0.06;
    finishRelief=((snowWind-0.5)*0.004+(snowSinter-0.5)*0.0008+snowSparkle*0.0001)*finishRefM;`,

  "mineral:earth": /* glsl */`
    float earthAggregate=finishWave(fs+finishSeedN,0.02,fp);
    float earthClod=finishWave(fs*1.3+finishSeedN,0.09,fp);
    float earthRill=finishWave(vec3(fs.x*2.4,fs.y*0.08,fs.z*2.4)+finishSeedN,0.1,fp);
    float earthCrack=smoothstep(0.62,0.88,finishWave(fs*1.1+finishSeedN,0.08,fp));
    diffuseColor.rgb*=1.0+(earthAggregate-0.5)*0.24+(earthClod-0.5)*0.15-smoothstep(0.55,0.85,earthRill)*0.1;
    finishRoughnessDelta+=(earthAggregate-0.5)*0.16;
    finishRelief=((earthClod-0.5)*0.004+(earthAggregate-0.5)*0.001-earthCrack*0.0015)*finishRefM;`,

  "mineral:masonry-stone": /* glsl */`
    float stoneRow=floor(fs.y/0.03);
    float stoneFade=1.0-smoothstep(0.01,0.04,fp);
    float stoneJoint=max(finishLines(fs.y+finishSeedN.y,0.03,0.003),
      finishLines(finishPanel.x+finishSeedN.x+stoneRow*0.022,0.07,0.004))*stoneFade;
    float stoneBlock=finishHash(vec3(stoneRow,floor((finishPanel.x+finishSeedN.x)/0.07),3.0));
    float stoneGrain=finishWave(fs,0.006,fp);
    float stoneMoss=smoothstep(0.6,0.88,finishWave(fs*0.8+finishSeedN,0.14,fp))*(1.0-smoothstep(0.25,1.0,finishHeight));
    diffuseColor.rgb*=1.0+(stoneBlock-0.5)*0.14+(stoneGrain-0.5)*0.13-stoneJoint*0.32;
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(0.82,0.95,0.74),stoneMoss*0.4);
    finishRoughnessDelta+=stoneJoint*0.07+(stoneGrain-0.5)*0.07;
    finishRelief=(-stoneJoint*0.0018+(stoneGrain-0.5)*0.0003)*finishRefM;`,

  "mineral:roof": /* glsl */`
    // Roofing is laid in overlapping courses, so the pattern is a repeating lip rather than a joint:
    // each course steps out over the one below it. Moss gathers on the lower courses, which stay damp
    // longest, and a ridge cap closes the top.
    float roofWarp=(finishNoise(vec3(fs.x*2.2,fs.y*2.6,fs.z*2.2)+finishSeedN)-0.5)*0.008;
    float roofCourse=floor((fs.y+roofWarp)/0.05);
    float roofFade=1.0-smoothstep(0.012,0.05,fp);
    float roofLip=finishLines(fs.y+roofWarp+finishSeedN.y,0.05,0.005)*roofFade;
    float roofTile=finishLines(finishPanel.x+finishSeedN.x+roofCourse*0.025,0.055,0.004)*roofFade;
    float roofTone=finishHash(vec3(roofCourse,floor((finishPanel.x+finishSeedN.x)/0.055),5.0));
    float roofStep=fract((fs.y+roofWarp)/0.05);
    float roofStreak=finishWave(vec3((finishPanel.x+finishSeedN.x)*2.4,fs.y*0.06,0.0),0.09,fp);
    float roofMoss=smoothstep(0.58,0.88,finishWave(fs*0.9+finishSeedN,0.07,fp))*(1.0-smoothstep(0.02,0.55,finishHeight));
    float roofRidge=smoothstep(0.94,1.0,finishHeight);
    diffuseColor.rgb*=1.0+(roofTone-0.5)*0.13+(roofStep-0.5)*0.09-roofLip*0.2-roofTile*0.1;
    diffuseColor.rgb*=1.0-smoothstep(0.62,0.92,roofStreak)*0.12+roofRidge*0.05;
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(0.84,0.94,0.76),roofMoss*0.45);
    finishRoughnessDelta+=roofLip*0.05+(roofTone-0.5)*0.06+roofMoss*0.08;
    finishRelief=((roofStep-0.5)*0.0022-roofLip*0.0012+roofRidge*0.002)*finishRefM;`,

  "masonry:pavement": /* glsl */`
    // A road or apron is cast in slabs, so it is measured across its own width rather than its
    // thickness: a pavement slab is metres wide and centimetres thick, and a height-relative pattern
    // would be invisible on it.
    float paveRef=max(max(finishSizeM.x,finishSizeM.z),1e-3);
    vec3 ps=finishMetres/paveRef;
    float pfp=max(length(dFdx(ps)),length(dFdy(ps)));
    float paveFade=1.0-smoothstep(0.004,0.018,pfp);
    float paveJoint=max(finishLines(ps.x+finishSeedN.x,0.19,0.003),
      finishLines(ps.z+finishSeedN.z,0.23,0.003))*paveFade;
    float paveAggregate=finishWave(ps,0.005,pfp);
    float pavePatch=finishWave(ps*1.3+finishSeedN,0.07,pfp);
    // Traffic polishes two bands along the direction of travel and leaves grit at the edges.
    float paveWheel=1.0-smoothstep(0.03,0.13,abs(abs(ps.z)-0.19));
    float paveEdge=1.0-smoothstep(0.36,0.5,abs(ps.z));
    float paveCrack=smoothstep(0.72,0.94,pavePatch)*(1.0-smoothstep(0.02,0.08,pfp));
    diffuseColor.rgb*=1.0+(paveAggregate-0.5)*0.2+(pavePatch-0.5)*0.13-paveJoint*0.2-paveCrack*0.1;
    diffuseColor.rgb*=1.0-paveWheel*0.07+paveEdge*0.06;
    finishRoughnessDelta+=(paveAggregate-0.5)*0.16-paveWheel*0.09+paveEdge*0.06+paveCrack*0.05;
    finishRelief=((paveAggregate-0.5)*0.0006-paveJoint*0.0016+paveCrack*0.001)*paveRef;`,

  "organic:bark": /* glsl */`
    float barkGroove=finishWave(vec3(fs.x*20.0,fs.y*0.4,fs.z*20.0)+finishSeedN,0.1,fp);
    float barkPlate=finishWave(vec3(fs.x*4.0,fs.y*0.9,fs.z*4.0)+finishSeedN,0.12,fp);
    float barkLichen=smoothstep(0.64,0.88,finishWave(fs*0.9+finishSeedN,0.06,fp))*(1.0-smoothstep(0.3,1.0,finishHeight));
    float barkGrain=finishWave(fs,0.004,fp);
    float barkCrack=smoothstep(0.66,0.92,barkGroove);
    diffuseColor.rgb*=1.0+(barkPlate-0.5)*0.22+(barkGrain-0.5)*0.1-barkCrack*0.24;
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(0.88,0.96,0.82),barkLichen*0.45);
    finishRoughnessDelta+=(barkPlate-0.5)*0.14+barkCrack*0.04;
    finishRelief=((barkPlate-0.5)*0.0012-barkCrack*0.0015+(barkGrain-0.5)*0.0002)*finishRefM;`,

  "organic:canopy": /* glsl */`
    float canopyClump=finishWave(vec3(fs.x*1.6,fs.y*3.2,fs.z*1.6)+finishSeedN,0.12,fp);
    float canopyLeaf=finishWave(fs+finishSeedN*2.0,0.022,fp);
    float canopyFine=finishWave(fs+finishSeedN*3.0,0.007,fp);
    float canopyDepth=mix(0.78,1.08,finishHeight);
    float canopyGap=smoothstep(0.68,0.94,canopyClump);
    // A complete tree carries its trunk in the same mesh as its crown, so the crown pattern is laid
    // over the bark pattern the same way the two are built: one is chosen per fragment by finishFoliage.
    float canopyBark=finishWave(vec3(fs.x*20.0,fs.y*0.4,fs.z*20.0)+finishSeedN,0.1,fp);
    float canopyCrack=smoothstep(0.66,0.92,canopyBark);
    float canopyWood=finishWave(vec3(fs.x*4.0,fs.y*0.9,fs.z*4.0)+finishSeedN,0.12,fp);
    vec3 canopyFoliage=vec3(1.0+(canopyLeaf-0.5)*0.26+(canopyFine-0.5)*0.1+canopyGap*0.14+(canopyClump-0.5)*0.2);
    vec3 canopyTimber=vec3(0.74,0.68,0.60)*(1.0+(canopyWood-0.5)*0.22-canopyCrack*0.24);
    diffuseColor.rgb*=mix(canopyTimber,canopyFoliage*canopyDepth,finishFoliage);
    finishRoughnessDelta+=mix((canopyWood-0.5)*0.12+canopyCrack*0.04,-0.04+(canopyLeaf-0.5)*0.14,finishFoliage);
    finishRelief=(mix((canopyWood-0.5)*0.0012-canopyCrack*0.0015,(canopyLeaf-0.5)*0.001+(canopyClump-0.5)*0.0008,finishFoliage))*finishRefM;`,

  "organic:grass": /* glsl */`
    float grassBlade=finishWave(vec3(fs.x*5.0,fs.y*0.5,fs.z*5.0)+finishSeedN,0.12,fp);
    float grassTone=finishWave(fs*1.2+finishSeedN,0.08,fp);
    float grassTip=smoothstep(0.3,0.95,finishHeight);
    diffuseColor.rgb*=1.0+(grassBlade-0.5)*0.2+(grassTone-0.5)*0.16+grassTip*0.1;
    finishRoughnessDelta+=(grassBlade-0.5)*0.12;
    finishRelief=((grassBlade-0.5)*0.0008)*finishRefM;`,

  "organic:shrub": /* glsl */`
    float shrubClump=finishWave(fs*2.2+finishSeedN,0.06,fp);
    float shrubLeaf=finishWave(fs+finishSeedN*2.0,0.016,fp);
    float shrubDepth=mix(0.8,1.06,finishHeight);
    diffuseColor.rgb*=shrubDepth*(1.0+(shrubClump-0.5)*0.22+(shrubLeaf-0.5)*0.16);
    finishRoughnessDelta+=-0.03+(shrubLeaf-0.5)*0.12;
    finishRelief=((shrubClump-0.5)*0.0009)*finishRefM;`,

  "wildlife:fur": /* glsl */`
    float furStreak=finishWave(vec3(fs.x*30.0,fs.y*30.0,fs.z*5.0)+finishSeedN,0.18,fp);
    float furDapple=finishWave(fs*1.4+finishSeedN,0.05,fp);
    float furGuard=finishWave(vec3(fs.x*60.0,fs.y*60.0,fs.z*12.0),0.09,fp);
    float furDamp=1.0-smoothstep(0.02,0.2,finishHeight);
    diffuseColor.rgb*=1.0+(furStreak-0.5)*0.15+(furGuard-0.5)*0.07+(furDapple-0.5)*0.13;
    diffuseColor.rgb*=mix(1.0,0.88,furDamp);
    finishRoughnessDelta+=(furStreak-0.5)*0.18-furDamp*0.14;
    finishRelief=((furStreak-0.5)*0.0004+(furGuard-0.5)*0.0002)*finishRefM;`,

  "organic:turf": /* glsl */`
    // A sports field is mown, so the readable detail is the mowing stripe and the wear on the pitch,
    // not the height of the grass: a height-relative pattern would vanish on a flat field.
    float turfRef=max(max(finishSizeM.x,finishSizeM.z),1e-3);
    vec3 ts=finishMetres/turfRef;
    float tfp=max(length(dFdx(ts)),length(dFdy(ts)));
    float turfBlade=finishWave(vec3(ts.x*1.0,ts.y*0.3,ts.z*1.0)+finishSeedN,0.006,tfp);
    float turfStripe=0.5+0.5*sin(ts.x*36.0);
    float turfPatch=finishWave(ts*0.9+finishSeedN,0.11,tfp);
    float turfWorn=smoothstep(0.6,0.9,finishWave(ts*1.7+finishSeedN,0.06,tfp));
    diffuseColor.rgb*=1.0+(turfBlade-0.5)*0.16+(turfPatch-0.5)*0.18+(turfStripe-0.5)*0.07;
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.08,0.98,0.78),turfWorn*0.4);
    finishRoughnessDelta+=(turfBlade-0.5)*0.1+(turfPatch-0.5)*0.08;
    finishRelief=((turfBlade-0.5)*0.0006+(turfPatch-0.5)*0.0004)*turfRef;`,

  "organic:timber": /* glsl */`
    // Sawn timber is read by its grain: long fibres along the length of the piece, growth rings across
    // it, shakes that open along the fibres, and the grey it turns once it has been outside for years.
    float timberRef=max(max(finishSizeM.x,finishSizeM.z),1e-3);
    vec3 ws=finishMetres/timberRef;
    float wfp=max(length(dFdx(ws)),length(dFdy(ws)));
    float timberGrain=finishWave(vec3(ws.x*2.5,ws.y*24.0,ws.z*24.0)+finishSeedN,0.22,wfp);
    float timberRing=finishWave(vec3(ws.x*1.8,ws.y*9.0,ws.z*9.0)+finishSeedN,0.4,wfp);
    float timberFibre=finishWave(vec3(ws.x*3.0,ws.y*70.0,ws.z*70.0),0.3,wfp);
    float timberSplit=1.0-smoothstep(0.02,0.1,abs(finishWave(vec3(ws.x*0.9,ws.z*8.0,ws.y*8.0)+finishSeedN,0.45,wfp)-0.5));
    float timberGrey=smoothstep(0.55,0.86,finishWave(ws+finishSeedN,0.3,wfp));
    diffuseColor.rgb*=1.0+(timberGrain-0.5)*0.26+(timberRing-0.5)*0.16+(timberFibre-0.5)*0.08-timberSplit*0.22;
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(0.92,0.94,0.94),timberGrey*0.4);
    finishRoughnessDelta+=(timberGrain-0.5)*0.14+timberSplit*0.06+timberGrey*0.05;
    finishRelief=((timberGrain-0.5)*0.0018-timberSplit*0.002)*timberRef;`,

  "organic:fabric": /* glsl */`
    // A screen or awning is woven, so it reads by its two thread directions, by the slack between its
    // fixings, and by the dirt it holds along its lower edge.
    float fabricWeft=finishWave(vec3(fs.x*110.0,fs.y*5.0,fs.z*5.0)+finishSeedN,0.4,fp);
    float fabricWarp=finishWave(vec3(fs.x*5.0,fs.y*110.0,fs.z*5.0)+finishSeedN,0.4,fp);
    float fabricSlack=finishWave(fs*0.8+finishSeedN,0.3,fp);
    float fabricEdge=1.0-smoothstep(0.06,0.4,finishHeight);
    diffuseColor.rgb*=1.0+(fabricWeft-0.5)*0.14+(fabricWarp-0.5)*0.14+(fabricSlack-0.5)*0.16-fabricEdge*0.14;
    finishRoughnessDelta+=(fabricSlack-0.5)*0.12-fabricEdge*0.06;
    finishRelief=((fabricWeft-0.5)*0.0005+(fabricWarp-0.5)*0.0005)*finishRefM;`,


    // Rolled sections: a mill-scale finish along the rolling direction, with rust gathering where water
    // stands, which on a member is its upper face and its ends rather than its whole length.
    "metal:structural": /* glsl */`
      float steelRoll=finishWave(vec3(fs.x*1.6,fs.y*4.5,fs.z*1.6)+finishSeedN,0.06,fp);
      float steelScale=finishWave(vec3(fs.x*7.0,fs.y*1.1,fs.z*7.0)+finishSeedN,0.16,fp);
      float steelEdgeWear=smoothstep(0.55,0.85,finishUpward(finishNormal));
      float steelRust=smoothstep(0.60,0.86,finishWave(fs*1.2+finishSeedN*2.0,0.05,fp));
      float steelStain=finishWave(vec3((finishPanel.x+finishSeedN.x)*2.0,fs.y*0.06,0.0),0.1,fp);
      float steelRusting=steelRust*(0.35+0.65*steelEdgeWear)*(1.0-smoothstep(0.25,1.0,finishHeight));
      float steelBleed=smoothstep(0.62,0.9,steelStain)*(1.0-smoothstep(0.35,0.85,finishHeight));
      diffuseColor.rgb*=1.0+(steelRoll-0.5)*0.16+(steelScale-0.5)*0.1;
      diffuseColor.rgb*=mix(vec3(1.0),vec3(1.18,0.84,0.6),steelRusting*0.6);
      diffuseColor.rgb*=1.0-steelBleed*0.12;
      finishRoughnessDelta+=(steelRoll-0.5)*0.26+(steelScale-0.5)*0.12+steelRusting*0.32+steelBleed*0.08;
      finishMetalnessScale*=(1.0-steelRusting*0.5);
      finishRelief=((steelRoll-0.5)*0.0004+(steelScale-0.5)*0.0002)*finishRefM;`,

    // Hot-dip galvanising: a crystalline zinc spangle that reads as large flat facets, matte rather than
    // shiny, with white zinc-oxide staining running down from wherever water leaves the surface.
    "metal:galvanised": /* glsl */`
      float zincSpangle=finishWave(vec3(fs.x*26.0,fs.y*26.0,fs.z*26.0)+finishSeedN,0.9,fp);
      float zincFacet=smoothstep(0.42,0.58,zincSpangle);
      float zincDull=finishWave(fs*0.8+finishSeedN,0.2,fp);
      float zincRun=finishWave(vec3((finishPanel.x+finishSeedN.x)*2.4,fs.y*0.05,0.0),0.09,fp);
      float zincStain=smoothstep(0.66,0.92,zincRun)*(1.0-smoothstep(0.4,0.95,finishHeight));
      float zincGrit=finishWave(fs,0.02,fp);
      diffuseColor.rgb*=1.0+(zincFacet-0.5)*0.13+(zincDull-0.5)*0.1+(zincGrit-0.5)*0.06;
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.1,1.11,1.12),zincStain*0.5);
      finishRoughnessDelta+=(zincFacet-0.5)*0.3+(zincDull-0.5)*0.12+zincStain*0.08;
      finishMetalnessScale*=(0.72+zincFacet*0.2);
      finishRelief=((zincFacet-0.5)*0.0005)*finishRefM;`,

    // Painted steel: the coating is the surface, so what reads is the paint film — chalking, chipping
    // down to primer, and rust bleeding out of the chips rather than covering the whole plate.
    "metal:painted": /* glsl */`
      float paintFade=finishWave(fs*0.9+finishSeedN,0.18,fp);
      float paintChalk=mix(0.5,finishWave(fs+finishSeedN*2.0,0.02,fp),1.0-smoothstep(0.01,0.05,fp));
      float paintChip=smoothstep(0.80,0.93,finishWave(fs*1.5+finishSeedN*3.0,0.035,fp));
      float paintEdge=1.0-smoothstep(0.06,0.2,abs(finishHeight-0.5)*2.0);
      float paintBleed=smoothstep(0.5,0.85,finishWave(vec3((finishPanel.x+finishSeedN.x)*2.0,fs.y*0.06,0.0),0.08,fp));
      float paintWear=paintChip*(0.45+0.55*paintEdge);
      diffuseColor.rgb*=1.0+(paintFade-0.5)*0.14+(paintChalk-0.5)*0.07;
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(0.82,0.8,0.76),paintWear*0.7);
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.2,0.8,0.55),paintWear*paintBleed*0.8);
      finishRoughnessDelta+=(paintChalk-0.5)*0.14+paintWear*0.28;
      finishMetalnessScale*=(1.0-paintWear*0.55);
      finishRelief=-paintWear*0.0004*finishRefM;`,

    // A stranded cable: the strand lay is a helix, so the pattern rotates with height rather than being
    // stretched along it. That rotation is what separates a cable from a smooth bar of the same size.
    "metal:strand": /* glsl */`
      float strandTwist=fs.y*26.0;
      float strandCos=cos(strandTwist),strandSin=sin(strandTwist);
      vec3 strandSpace=vec3(fs.x*strandCos-fs.z*strandSin,fs.y*0.6,fs.x*strandSin+fs.z*strandCos);
      float strandLay=finishWave(strandSpace*8.0+finishSeedN,0.5,fp);
      float strandGroove=1.0-smoothstep(0.06,0.3,abs(strandLay-0.5));
      float strandDirt=smoothstep(0.55,0.9,finishWave(fs*0.7+finishSeedN,0.1,fp));
      diffuseColor.rgb*=1.0+(strandLay-0.5)*0.24-strandGroove*0.18;
      finishRoughnessDelta+=(strandLay-0.5)*0.2-strandGroove*0.12+strandDirt*0.1;
      finishMetalnessScale*=(1.0-strandDirt*0.25);
      finishRelief=((strandLay-0.5)*0.0012-strandGroove*0.0008)*finishRefM;`,

    // A gel-coated composite: smooth and non-metallic, with a faint mould weave and no rust at all. It
    // is the one metal-class surface that is neither metal nor corroding.
    "metal:composite": /* glsl */`
      float compositeWeave=finishWave(vec3(fs.x*14.0,fs.y*14.0,fs.z*3.0)+finishSeedN,0.4,fp);
      float compositeResin=finishWave(fs*0.6+finishSeedN,0.16,fp);
      float compositeScuff=smoothstep(0.68,0.92,finishWave(fs*1.3+finishSeedN*2.0,0.05,fp));
      float compositeBloom=smoothstep(0.6,0.9,finishWave(fs*0.4+finishSeedN,0.3,fp))*smoothstep(0.6,1.0,finishHeight);
      diffuseColor.rgb*=1.0+(compositeWeave-0.5)*0.05+(compositeResin-0.5)*0.08-compositeBloom*0.05;
      diffuseColor.rgb*=1.0-compositeScuff*0.07;
      finishRoughnessDelta+=(compositeResin-0.5)*0.1+compositeScuff*0.14+compositeBloom*0.1;
      finishMetalnessScale*=0.12;
      finishRelief=((compositeWeave-0.5)*0.0002)*finishRefM;`,

    // Cast concrete: no courses at all. What reads is the formwork it was poured against — board marks,
    // the tie holes that held the form, aggregate at the surface, and lime running out of the joints.
    "masonry:concrete": /* glsl */`
      float shutterFade=1.0-smoothstep(0.02,0.09,fp);
      float boardMark=finishLines(finishPanel.y+finishSeedN.y,0.16,0.006)*shutterFade;
      float tieRow=floor(fs.y/0.16);
      float tieColumn=floor((finishPanel.x+finishSeedN.x)/0.24);
      float tieHole=smoothstep(0.86,1.0,finishHash(vec3(tieColumn,tieRow,17.0)));
      float tieRing=1.0-smoothstep(0.004,0.014,abs(length(fract(vec2((finishPanel.x+finishSeedN.x)/0.24,fs.y/0.16))-0.5)-0.5));
      float concreteAggregate=finishWave(fs,0.022,fp);
      float concreteBlotch=finishWave(fs*0.5+finishSeedN,0.22,fp);
      float limeRun=finishWave(vec3((finishPanel.x+finishSeedN.x)*2.6,fs.y*0.05,0.0),0.08,fp);
      float lime=smoothstep(0.7,0.94,limeRun)*(1.0-smoothstep(0.35,0.95,finishHeight));
      float concreteStain=smoothstep(0.62,0.9,finishWave(fs*0.9+finishSeedN*2.0,0.1,fp))*(1.0-smoothstep(0.2,1.0,finishHeight));
      diffuseColor.rgb*=1.0+(concreteAggregate-0.5)*0.16+(concreteBlotch-0.5)*0.14
        -boardMark*0.07-tieHole*0.16-tieRing*0.1-concreteStain*0.1;
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.08,1.08,1.04),lime*0.4);
      finishRoughnessDelta+=(concreteAggregate-0.5)*0.1+(concreteBlotch-0.5)*0.06-tieHole*0.1+lime*0.06;
      finishRelief=(-boardMark*0.0016-tieHole*0.002+(concreteAggregate-0.5)*0.0004)*finishRefM;`,

    // Rendered and plastered walls: a trowel finish, patched in places, with hairline cracks that follow
    // the render rather than the masonry under it.
    "masonry:render": /* glsl */`
      float trowelSwirl=finishWave(vec3(fs.x*3.2,fs.y*3.2,fs.z*3.2)+finishSeedN,0.09,fp);
      float trowelFine=finishWave(fs+finishSeedN*2.0,0.014,fp);
      float renderPatch=smoothstep(0.58,0.88,finishWave(fs*0.6+finishSeedN*3.0,0.14,fp));
      float crackLine=1.0-smoothstep(0.03,0.14,abs(finishWave(fs*1.1+finishSeedN,0.5,fp)-0.5));
      float renderGrime=smoothstep(0.6,0.92,finishWave(fs*0.8+finishSeedN*2.0,0.12,fp))*(1.0-smoothstep(0.25,1.0,finishHeight));
      float splash=1.0-smoothstep(0.03,0.2,finishHeight);
      diffuseColor.rgb*=1.0+(trowelSwirl-0.5)*0.13+(trowelFine-0.5)*0.07-(renderPatch-0.5)*0.09;
      diffuseColor.rgb*=1.0-crackLine*0.3-renderGrime*0.12-splash*0.14;
      finishRoughnessDelta+=(trowelSwirl-0.5)*0.1-crackLine*0.06+splash*0.07;
      finishRelief=((trowelSwirl-0.5)*0.0006-crackLine*0.0012)*finishRefM;`,

    // Paved plazas and courts: slab paving with joint sand, tyre and foot polish along the routes people
    // actually take, and moss in the joints that hold water. Not painted markings.
    "technical:paving": /* glsl */`
      float pavingRef=max(max(finishSizeM.x,finishSizeM.z),1e-3);
      vec3 pv=finishMetres/pavingRef;
      float pvf=max(length(dFdx(pv)),length(dFdy(pv)));
      float slabFade=1.0-smoothstep(0.004,0.02,pvf);
      float slabJoint=max(finishLines(pv.x+finishSeedN.x,0.11,0.0035),
        finishLines(pv.z+finishSeedN.z,0.11,0.0035))*slabFade;
      float slabTone=finishHash(vec3(floor((pv.x+finishSeedN.x)/0.11),floor((pv.z+finishSeedN.z)/0.11),9.0));
      float slabAggregate=finishWave(pv,0.004,pvf);
      float slabPolish=1.0-smoothstep(0.02,0.12,abs(pv.z-0.0))*0.6+ (1.0-smoothstep(0.02,0.12,abs(pv.x)))*0.4;
      float jointMoss=smoothstep(0.62,0.9,finishWave(pv*3.0+finishSeedN,0.05,pvf));
      diffuseColor.rgb*=1.0+(slabTone-0.5)*0.1+(slabAggregate-0.5)*0.16-slabJoint*0.22;
      diffuseColor.rgb*=1.0-slabPolish*0.05;
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(0.84,0.94,0.78),slabJoint*jointMoss*0.5);
      finishRoughnessDelta+=(slabAggregate-0.5)*0.12-slabPolish*0.1+slabJoint*jointMoss*0.1;
      finishRelief=((slabAggregate-0.5)*0.0004-slabJoint*0.0014)*pavingRef;`,

    // Horticultural glazing: a greenhouse is read by its condensation, which bands at the height the
    // water runs to, and by the dirt that collects along the glazing bars rather than across the panes.
    "glass:horticultural": /* glsl */`
      float paneGrid=max(finishLines(finishPanel.x+finishSeedN.x,0.09,0.004),
        finishLines(fs.y+finishSeedN.y,0.14,0.004))*(1.0-smoothstep(0.01,0.05,fp));
      float condensation=finishWave(vec3(fs.x*3.0,fs.y*1.4,fs.z*3.0)+finishSeedN,0.05,fp);
      float condBand=smoothstep(0.45,0.75,condensation)*(1.0-smoothstep(0.2,0.8,finishHeight));
      float paneDirt=(1.0-paneGrid)*smoothstep(0.6,0.9,finishWave(fs*0.9+finishSeedN,0.07,fp));
      float algalFilm=smoothstep(0.7,0.95,finishWave(fs*0.6+finishSeedN*2.0,0.2,fp))*(1.0-smoothstep(0.15,0.5,finishHeight));
      diffuseColor.rgb*=1.0-paneGrid*0.1-paneDirt*0.08;
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(0.9,1.0,0.86),algalFilm*0.35);
      diffuseColor.a*=clamp(0.94-condBand*0.16-algalFilm*0.2,0.4,1.0);
      finishRoughnessDelta+=condBand*0.22+paneDirt*0.12+paneGrid*0.05;
      finishRelief=-paneGrid*0.0006*finishRefM;`
};

/** The pattern a class and asset kind resolve to. Exported so a test can prove the coverage. */
export function assetSurfacePattern(materialClass, kind = "") {
  const variant = KIND_VARIANTS[String(kind || "").toLowerCase()] || "";
  // Mineral cover is always drawn as one of its variants, so an unnamed mineral asset is rock rather
  // than a fallback: the class has no generic body of its own.
  const resolved = variant || (materialClass === "mineral" ? "rock" : "");
  return {
    materialClass,
    variant: resolved,
    source: VARIANT_PATTERNS[`${materialClass}:${resolved}`] || CLASS_PATTERNS[materialClass] || null
  };
}

function resolvePattern(materialClass, kind) {
  const pattern = assetSurfacePattern(materialClass, kind);
  if (pattern.source) return pattern;
  // A class with no pattern is a wiring error, not a reason to draw a flat asset: fall back to the
  // generic grain so the asset still receives a finish, and record that it did.
  return { ...pattern, source: CLASS_PATTERNS.masonry, fellBack: true };
}

/**
 * Apply a procedural finish to an asset material.
 *
 * @param {object} material        a three material, modified in place and returned
 * @param {string} materialClass   one of ASSET_SURFACE_CLASSES
 * @param {object} [options]
 * @param {boolean} [options.authoredResponse]  the material carries a per-vertex vec2 physical response
 * @param {string}  [options.kind]              the asset kind, which selects a sub-variant
 * @param {object}  [options.bounds]            the geometry's local bounding box, for an asset whose
 *   geometry is not normalized to the unit envelope the procedural templates use
 */
export function applyAssetSurfaceFinish(material, materialClass, options = {}) {
  const { authoredResponse = false, kind = "", bounds = null } = options;
  const minY = Number.isFinite(bounds?.min?.y) ? bounds.min.y : -0.5;
  const maxY = Number.isFinite(bounds?.max?.y) ? bounds.max.y : 0.5;
  const spanY = Math.abs(maxY - minY) > 1e-9 ? maxY - minY : 1;
  const pattern = resolvePattern(materialClass, kind);
  material.customProgramCacheKey = () =>
    `geolab-asset-surface-v${ASSET_SURFACE_VERSION}:${materialClass}:${pattern.variant}:${authoredResponse ? 1 : 0}`;
  material.userData.surfaceFinish = {
    version: ASSET_SURFACE_VERSION,
    materialClass,
    variant: pattern.variant,
    representation: "illustrative procedural finish, not a surveyed material",
    coordinateSpace: "instance-anchored metres, written in proportions of the instance's own height",
    featureProportions: ASSET_SURFACE_FEATURES,
    heightRange: [minY, maxY],
    fallback: Boolean(pattern.fellBack)
  };
  material.onBeforeCompile = shader => {
    shader.uniforms.finishHeightMin = { value: minY };
    shader.uniforms.finishHeightSpan = { value: spanY };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>
        varying vec3 finishMetres;
        varying vec3 finishAnchor;
        varying vec3 finishNormalMetres;
        varying vec3 finishSizeM;
        varying float finishHeight;
        uniform float finishHeightMin;
        uniform float finishHeightSpan;
        ${authoredResponse ? "attribute vec2 constructionResponse; varying vec2 finishResponse;" : ""}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        mat4 finishWorld = modelMatrix;
        #ifdef USE_INSTANCING
          finishWorld = modelMatrix * instanceMatrix;
        #endif
        // The instance transform is carried in metres, so a pattern keeps its proportions whatever
        // the instance scale is, and both the offset and the anchor travel with the instance.
        finishSizeM = vec3(length(finishWorld[0].xyz), length(finishWorld[1].xyz), length(finishWorld[2].xyz)) * 1000.0;
        finishAnchor = (finishWorld * vec4(0.0, 0.0, 0.0, 1.0)).xyz * 1000.0;
        // Object axes keep courses and panels attached when an instance rotates.
        finishMetres = position * finishSizeM;
        vec3 finishNormalRaw = normal / max(finishSizeM, vec3(1e-6));
        finishNormalMetres = dot(finishNormalRaw, finishNormalRaw) > 1e-12 ? normalize(finishNormalRaw) : vec3(0.0, 1.0, 0.0);
        // The object's own bounding box, so height within the object is right for any geometry, not
        // only for the templates that are normalized to a unit envelope.
        finishHeight = clamp((position.y - finishHeightMin) / finishHeightSpan, 0.0, 1.0);
        ${authoredResponse ? "finishResponse = constructionResponse;" : ""}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 finishMetres;
        varying vec3 finishAnchor;
        varying vec3 finishNormalMetres;
        varying vec3 finishSizeM;
        varying float finishHeight;
        ${authoredResponse ? "varying vec2 finishResponse;" : ""}
        float finishRelief = 0.0;
        float finishRoughnessDelta = 0.0;
        float finishMetalnessScale = 1.0;
        ${SHARED_FUNCTIONS}
        ${MATERIAL_FILTERING_GLSL}`)
      // The colour and height tests below run here rather than in the shared preamble above: three
      // declares the vColor varying in a chunk that is included after <common>, so a reference to it
      // any earlier than this point does not compile.
      .replace("#include <color_fragment>", `#include <color_fragment>
        #ifdef USE_COLOR
          // Foliage and wood are built into one mesh and drawn in one call, so a finish has to tell
          // them apart from the same vertex colour the reader sees: leaves are green-dominant, wood
          // and stems are red-dominant. finishFoliage is 1 on foliage, 0 on wood.
          float finishFoliage=clamp(smoothstep(-0.02,0.09,vColor.g-vColor.r)+smoothstep(0.0,0.06,vColor.b-vColor.r)*0.3,0.0,1.0);
        #else
          float finishFoliage=0.5;
        #endif
        // Everything below is measured in instance heights: the finish keeps its proportions on a
        // landmark tower and on a kiosk, and the footprint is converted into the same unit.
        float finishRefM = max(finishSizeM.y, 1e-3);
        vec3 fs = finishMetres / finishRefM;
        float fp = max(length(dFdx(fs)), length(dFdy(fs)));
        vec3 finishNormal = normalize(finishNormalMetres);
        vec3 finishAxis = abs(finishNormal);
        // Identical copies are separated by a decorrelating offset, so a hundred instances of one tree
        // do not share a single bark pattern. The anchor is folded into a small range, which keeps the
        // seed inside the precision a fragment shader can actually resolve.
        vec3 finishSeedN = vec3(
          fract(finishAnchor.x * 0.0131 + finishAnchor.z * 0.0077),
          fract(finishAnchor.z * 0.0173 + finishAnchor.y * 0.0031),
          fract(finishAnchor.y * 0.0119 + finishAnchor.x * 0.0053));
        vec2 finishPanel = finishAxis.y > max(finishAxis.x, finishAxis.z) ? fs.xz
          : (finishAxis.x > finishAxis.z ? fs.zy : fs.xy);
        ${authoredResponse ? "vec3 finishUncoatedColor = diffuseColor.rgb;" : ""}
        ${pattern.source}
        ${authoredResponse ? `
          // Merged buildings retain per-member responses from facilityGeometry. Wall joints must
          // never cross their glazing and metal frames, even though they share one draw call.
          float finishMetalMember = smoothstep(0.3,0.5,finishResponse.y);
          float finishGlassMember = (1.0-smoothstep(0.24,0.34,finishResponse.x))*(1.0-finishMetalMember);
          float finishCoating = max(finishMetalMember,finishGlassMember);
          vec3 finishBrushCoord = fs*vec3(12.0,0.6,12.0)+finishSeedN;
          float finishBrushFootprint = max(length(dFdx(finishBrushCoord)),length(dFdy(finishBrushCoord)));
          float finishBrush = finishWave(finishBrushCoord,0.35,finishBrushFootprint)-0.5;
          float finishFilm = finishWave(fs+finishSeedN,0.12,fp)-0.5;
          diffuseColor.rgb = mix(diffuseColor.rgb,finishUncoatedColor*
            (1.0+finishBrush*0.05*finishMetalMember+finishFilm*0.025*finishGlassMember),finishCoating);
          finishRelief = mix(finishRelief,finishBrush*0.000015*finishRefM*finishMetalMember,finishCoating);
          finishRoughnessDelta = mix(finishRoughnessDelta,finishFilm*0.025+finishBrush*0.035*finishMetalMember,finishCoating);
          finishMetalnessScale = mix(finishMetalnessScale,1.0,finishCoating);
        ` : ""}`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        ${authoredResponse ? "roughnessFactor = finishResponse.x;" : ""}
        roughnessFactor = clamp(roughnessFactor + finishRoughnessDelta, 0.02, 0.99);`)
      .replace("#include <metalnessmap_fragment>", `#include <metalnessmap_fragment>
        ${authoredResponse ? "metalnessFactor = finishResponse.y;" : ""}
        metalnessFactor = clamp(metalnessFactor * finishMetalnessScale, 0.0, 1.0);`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        vec3 finishBaseNormal = normal;
        normal = finishPerturbNormal(normal, finishRelief);
        roughnessFactor = materialFilteredRoughness(roughnessFactor, finishBaseNormal, normal);`);
  };
  return material;
}

/** Diagnostics for a rendered scene: which classes carry a finish, at which version, and how. */
export function assetSurfaceDiagnostics(materials = []) {
  const classes = new Set();
  let finished = 0, fellBack = 0;
  for (const material of materials) {
    const record = material?.userData?.surfaceFinish;
    if (!record) continue;
    finished++;
    if (record.fallback) fellBack++;
    classes.add(record.materialClass);
  }
  return {
    version: ASSET_SURFACE_VERSION,
    supportedClasses: [...ASSET_SURFACE_CLASSES],
    finished,
    fellBack,
    classes: [...classes].sort(),
    missingClasses: ASSET_SURFACE_CLASSES.filter(name => !classes.has(name)),
    variants: Object.keys(VARIANT_PATTERNS)
  };
}
