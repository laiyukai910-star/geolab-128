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
    transparent:true,opacity:0.94,depthWrite:false,side:THREE.DoubleSide,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  const uniforms = {riverTime:{value:0}};
  material.userData.riverUniforms = uniforms;
  material.userData.representation = "Directional surface animation driven by modeled mean velocity, not a fluid solver";
  material.userData.surfaceDetail = {
    waves: "two downstream wave trains at different wavelengths and speeds",
    broken: "shallow and fast water breaks into brighter, rougher patches",
    gloss: "roughness follows modeled depth: deeper water reads smoother"
  };
  material.customProgramCacheKey = () => "geolab-river-surface-v6";
  material.forceSinglePass = true;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,uniforms);
    const varying = "varying vec3 riverPoint; varying vec3 riverState; varying vec2 riverFlow; varying vec2 riverCoordinates; varying float riverOpacity; varying vec2 bedSignal;";
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>",`#include <common>\n${varying}\nattribute vec3 riverData; attribute vec2 riverDirection; attribute vec2 riverMetric; attribute float riverCoverage;`)
      .replace("#include <begin_vertex>",`#include <begin_vertex>
        bedSignal=riverSediment;
        riverPoint=(modelMatrix*vec4(position,1.0)).xyz*1000.0;riverState=riverData;riverFlow=riverDirection;riverCoordinates=riverMetric;riverOpacity=riverCoverage;`);
    shader.vertexShader="attribute vec2 riverSediment;\n"+shader.vertexShader;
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
        vec3 bedPoint=vec3(riverPoint.x,0.0,riverPoint.z);
        float halfWidth=max(.2,riverCoordinates.y);
        float bar=riverDetail(bedPoint,halfWidth*1.75,footprint);
        float cobble=riverDetail(bedPoint,.27,footprint);
        float shelf=riverDetail(bedPoint,1.4,footprint);
        float side=abs(riverState.x);
        float boundary=side+(bar-.5)*.32+(shelf-.5)*.115+(cobble-.5)*.043;
        float barExtent=.11+.24*bedSignal.y;
        float gravel=smoothstep(.92-barExtent,.94-barExtent,boundary);
        float edge=1.0-smoothstep(.90,1.0,max(side,boundary));
        vec3 movingWater=bedPoint-vec3(flowDirection.x,0.,flowDirection.y)*mod(riverTime,2048.)*speed;
        float drift=riverDetail(movingWater,1.4,footprint);
        float eddy=riverDetail(movingWater,.36,footprint);
        float phase=riverCoordinates.x*4.0-riverTime*speed*4.0+drift*6.0+eddy*2.8;
        // A second, longer train travels at a different rate, so the two interference patterns keep
        // the surface from repeating one obvious sine period along the channel.
        float swellPhase=riverCoordinates.x*1.35-riverTime*speed*1.5+riverCoordinates.y*2.1+bar*5.0+drift*2.5;
        float crossPhase=riverState.x*riverCoordinates.y*31.0+sin(phase)*0.4;
        float wave=sin(phase)*waveFade;
        float swell=sin(swellPhase)*waveFade;
        float depthShade=1.0-exp(-depth/0.65);
        float froude=speed*inversesqrt(9.80665*max(depth,0.015));
        float shallow=1.0-smoothstep(0.12,0.85,depth);
        float bankFade=1.0-smoothstep(0.78,1.0,abs(riverState.x));
        // Broken water: noise elongated along the flow, admitted where the channel is shallow or the
        // modelled velocity is high. It is a readability cue for moving water, not a turbulence model.
        float broach=riverDetail(vec3(riverCoordinates.x*.4-riverTime*speed*.7,riverState.x*halfWidth*2.3,eddy),.9,footprint);
        riverBroken=smoothstep(0.56,0.9,broach)*broachFade*bankFade*smoothstep(0.15,1.25,froude)*smoothstep(0.05,0.45,speed);
        // Relative transport and deposition are display proxies, not measured turbidity.
        vec3 bedTint=mix(vec3(.105,.101,.082),vec3(.38,.303,.187),shelf*.56+bedSignal.y*.44);
        bedTint*=.56+.8*cobble+.26*(riverDetail(bedPoint,.08,footprint)-.5);
        vec3 waterTint=mix(vec3(.024,.129,.143),vec3(.125,.155,.099),bedSignal.x);
        float shoal=smoothstep(.36,.89,boundary)*(.35+.5*bar);
        waterTint=mix(waterTint,vec3(.103,.232,.196),shoal+.19*shallow);
        waterTint*=.94+wave*.035+swell*.022+(drift-.5)*.15;
        waterTint+=vec3(.37,.44,.43)*riverBroken;
        diffuseColor.rgb=mix(waterTint,bedTint,gravel);
        diffuseColor.a*=mix(clamp(.29+depthShade+riverBroken*.35,0.,1.),.93,gravel)*edge*clamp(riverOpacity,0.,1.)*smoothstep(0.,.02,depth);
        riverRippleHeight=mix(wave*.004+swell*.003+(eddy-.5)*.005
          +sin(crossPhase)*capillaryFade*.0008+riverBroken*.006,(cobble-.5)*.042,gravel);`)
      .replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
        // Moving water is not uniformly glossy: a deep pool is smooth, a shallow riffle is not, and
        // broken water scatters. This follows the modelled depth rather than a fixed constant.
        roughnessFactor=mix(clamp(0.30-depthShade*0.2+riverBroken*.45,.08,.7),.81,gravel);`)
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
