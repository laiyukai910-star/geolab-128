import * as THREE from "three";
import { MATERIAL_FILTERING_GLSL } from "./materialFiltering.js";

/*
 * River display surface.
 *
 * The geometry carries the model's own channel depth, downstream direction and mean velocity; the
 * finish below turns those into the surface cues a reader expects from moving water: wave trains
 * travelling downstream, capillary texture crosswise to the flow, brighter broken water where the
 * channel is shallow or fast, and a gloss that increases with depth.
 *
 * This is a directional display shader, not a fluid solver. It does not compute discharge, it does
 * not conserve mass, and it does not simulate turbulence, standing waves or a hydraulic jump; the
 * wave phase is a function of the modelled mean velocity, not a solution of the shallow-water
 * equations. Real streamflow assessment depends on cross-section and velocity measurements.
 */
export function createRiverMaterial() {
  const material = new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.24,metalness:0,
    transparent:true,opacity:0.94,depthWrite:false,side:THREE.DoubleSide});
  const uniforms = {riverTime:{value:0}};
  material.userData.riverUniforms = uniforms;
  material.userData.representation = "Directional surface animation driven by modeled mean velocity, not a fluid solver";
  material.userData.surfaceDetail = {
    waves: "two downstream wave trains at different wavelengths and speeds",
    broken: "shallow and fast water breaks into brighter, rougher patches",
    gloss: "roughness follows modeled depth: deeper water reads smoother"
  };
  material.customProgramCacheKey = () => "geolab-river-surface-v5";
  material.forceSinglePass = true;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,uniforms);
    const varying = "varying vec3 riverPoint; varying vec3 riverState; varying vec2 riverFlow; varying vec2 riverCoordinates; varying float riverOpacity;";
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>",`#include <common>\n${varying}\nattribute vec3 riverData; attribute vec2 riverDirection; attribute vec2 riverMetric; attribute float riverCoverage;`)
      .replace("#include <begin_vertex>",`#include <begin_vertex>
        riverPoint=(modelMatrix*vec4(position,1.0)).xyz*1000.0;riverState=riverData;riverFlow=riverDirection;riverCoordinates=riverMetric;riverOpacity=riverCoverage;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>",`#include <common>\n${varying}\nuniform float riverTime;
        ${MATERIAL_FILTERING_GLSL}
        float riverHash(vec3 p){p=fract(p*0.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
        float riverNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
          return mix(mix(mix(riverHash(i),riverHash(i+vec3(1,0,0)),f.x),mix(riverHash(i+vec3(0,1,0)),riverHash(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(riverHash(i+vec3(0,0,1)),riverHash(i+vec3(1,0,1)),f.x),mix(riverHash(i+vec3(0,1,1)),riverHash(i+1.0),f.x),f.y),f.z);}
        float riverDetail(vec3 p,float wavelength,float footprint){float fade=1.0-smoothstep(wavelength*0.25,wavelength*1.5,footprint);
          if(fade<0.002)return 0.5;return mix(0.5,riverNoise(p/wavelength),fade);}
        float riverRippleHeight=0.0;
        float riverBroken=0.0;`)
      .replace("#include <color_fragment>",`#include <color_fragment>
        vec2 flowDirection=riverFlow/max(length(riverFlow),0.00001);
        vec2 crossDirection=vec2(-flowDirection.y,flowDirection.x);
        float footprint=max(length(dFdx(riverPoint.xz)),length(dFdy(riverPoint.xz)));
        float waveFade=1.0-smoothstep(0.08,0.7,footprint);
        float capillaryFade=1.0-smoothstep(0.008,0.06,footprint);
        float broachFade=1.0-smoothstep(0.03,0.25,footprint);
        float speed=max(0.0,riverState.z);
        float depth=max(0.0,riverState.y);
        float phase=riverCoordinates.x*4.0-riverTime*speed*4.0;
        // A second, longer train travels at a different rate, so the two interference patterns keep
        // the surface from repeating one obvious sine period along the channel.
        float swellPhase=riverCoordinates.x*1.35-riverTime*speed*1.5+riverCoordinates.y*2.1;
        float crossPhase=riverState.x*riverCoordinates.y*31.0+sin(phase)*0.4;
        float wave=sin(phase)*waveFade;
        float swell=sin(swellPhase)*waveFade;
        float depthShade=1.0-exp(-depth/0.9);
        float shallow=1.0-smoothstep(0.12,0.85,depth);
        float bankFade=1.0-smoothstep(0.78,1.0,abs(riverState.x));
        // Broken water: noise elongated along the flow, admitted where the channel is shallow or the
        // modelled velocity is high. It is a readability cue for moving water, not a turbulence model.
        float broach=riverDetail(vec3(riverCoordinates.x*0.4-riverTime*speed*0.7,riverCoordinates.y*3.2,0.0),0.9,footprint);
        riverBroken=smoothstep(0.56,0.9,broach)*broachFade*bankFade*clamp(shallow*0.75+smoothstep(0.7,1.6,speed)*0.5,0.0,1.0);
        diffuseColor.rgb*=mix(1.1,0.78,depthShade)+wave*0.035+swell*0.022+riverBroken*0.2;
        diffuseColor.rgb*=1.0+(riverDetail(riverPoint,0.5,footprint)-0.5)*0.05;
        // Optical coverage tends to zero at a dry bank, avoiding a painted ribbon edge.
        diffuseColor.a*=clamp(depthShade+riverBroken*0.35,0.0,1.0)*bankFade*clamp(riverOpacity,0.0,1.0);
        riverRippleHeight=sin(phase)*waveFade*0.014+sin(swellPhase)*waveFade*0.009
          +sin(crossPhase)*capillaryFade*0.0008+riverBroken*0.006;`)
      .replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
        // Moving water is not uniformly glossy: a deep pool is smooth, a shallow riffle is not, and
        // broken water scatters. This follows the modelled depth rather than a fixed constant.
        roughnessFactor=clamp(0.30-depthShade*0.2+riverBroken*0.45,0.06,0.7);`)
      .replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
        vec3 riverBaseNormal=normal;
        vec3 dx=dFdx(-vViewPosition)*1000.0,dy=dFdy(-vViewPosition)*1000.0;
        vec3 rx=cross(dy,normal),ry=cross(normal,dx);
        float determinant=dot(dx,rx);
        if(abs(determinant)>1e-12){
          vec3 gradient=sign(determinant)*(dFdx(riverRippleHeight)*rx+dFdy(riverRippleHeight)*ry);
          normal=normalize(abs(determinant)*normal-gradient);
        }
        roughnessFactor=materialFilteredRoughness(roughnessFactor,riverBaseNormal,normal);`);
  };
  return material;
}
