import * as THREE from "three";

const TAU = 2 * Math.PI;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const up = new THREE.Vector3(0, 1, 0);
const point = (x, y, z) => new THREE.Vector3(x, y, z);

export const BOTANICAL_KINDS = Object.freeze([
  "plant-oak", "plant-birch", "plant-cedar", "plant-heath", "plant-cattail", "plant-bunchgrass"
]);

const WOODY = {
  "plant-oak": { trunk: 0x67503e, leaf: 0x577b37, tip: 0.61, levels: 5, spread: 0.79, foliage: 0.14 },
  "plant-birch": { trunk: 0xc5bdad, leaf: 0x789a4b, tip: 0.87, levels: 7, spread: 0.43, foliage: 0.11 },
  "plant-cedar": { trunk: 0x784f39, leaf: 0x376847, tip: 0.99, levels: 8, spread: 0.58, foliage: 0.16 },
  "plant-heath": { trunk: 0x77575a, leaf: 0x597043, tip: 0.47, levels: 4, spread: 0.59, foliage: 0.19 }
};

export function standBotanicalKind(kind, variant) {
  if (kind === "broadleaf") return variant === 1 ? "plant-birch" : "plant-oak";
  return { conifer: "plant-cedar", shrub: "plant-heath", reed: "plant-cattail", grass: "plant-bunchgrass" }[kind];
}

export function createBotanicalGeometry(kind, quality, variant = 0) {
  const tier = quality === "distant" ? 0 : quality === "exhaustive" ? 3 : quality === "ultra" ? 2 : 1;
  const positions = [], colors = [], uvs = [], leafMask = [], indices = [];
  let parts = 0;
  const phase = (variant * GOLDEN_ANGLE) % TAU;
  const push = (p, color, u, v, tone, leaf = 0) => {
    positions.push(p.x, p.y, p.z);
    colors.push(color.r * tone, color.g * tone, color.b * tone);
    uvs.push(u, v);
    leafMask.push(leaf);
  };
  const surface = (rows, columns, sample) => {
    parts++;
    const start = positions.length / 3;
    for (let j = 0; j <= rows; j++) for (let k = 0; k <= columns; k++) sample(j / rows, k / columns);
    for (let j = 0; j < rows; j++) for (let k = 0; k < columns; k++) {
      const i = start + j * (columns + 1) + k;
      indices.push(i, i + 1, i + columns + 1, i + 1, i + columns + 2, i + columns + 1);
    }
  };
  const tube = (a, middle, b, radius, endRadius, bark, birch = false) => {
    const curve = new THREE.QuadraticBezierCurve3(a, middle, b);
    const rings = 2 + tier * 2;
    const frames = curve.computeFrenetFrames(rings);
    surface(rings, 5 + tier * 2, (t, v) => {
      const i = Math.round(t * rings);
      const angle = v * TAU;
      const barkRidge = 1 + 0.08 * Math.cos(angle * 5 + t * 2);
      const r = THREE.MathUtils.lerp(radius, endRadius, t) * barkRidge;
      const p = curve.getPointAt(t).addScaledVector(frames.normals[i], Math.cos(angle) * r)
        .addScaledVector(frames.binormals[i], Math.sin(angle) * r);
      const lenticel = birch && Math.sin(t * 54) > 0.84 && Math.cos(angle * 3 + t * 5) > 0.24;
      push(p, bark, t, v, lenticel ? 0.27 : 0.8 + 0.18 * barkRidge);
    });
  };
  const blade = (a, middle, b, width, color, shape) => {
    const curve = new THREE.QuadraticBezierCurve3(a, middle, b);
    const direction = b.clone().sub(a).normalize();
    const side = new THREE.Vector3().crossVectors(direction, Math.abs(direction.y) > 0.95 ? point(1, 0, 0) : up).normalize();
    const normal = new THREE.Vector3().crossVectors(side, direction).normalize();
    const rows = 4 + tier * 3;
    surface(rows, tier ? 4 : 2, (t, v) => {
      const edge = 2 * v - 1;
      const lobes = shape === "oak" ? 1 + 0.16 * Math.sin(t * 7 * Math.PI) : 1;
      const envelope = Math.max(0.006, Math.sin(t * Math.PI) ** (shape === "strap" ? 0.53 : 0.83));
      const p = curve.getPoint(t).addScaledVector(side, edge * width * envelope * lobes)
        .addScaledVector(normal, (1 - edge * edge) * width * 0.29 * envelope);
      push(p, color, t, v, 0.84 + 0.16 * (1 - Math.abs(edge)) + 0.07 * Math.sin(t * 6), 1);
    });
  };

  const woody = WOODY[kind];
  if (woody) {
    const bark = new THREE.Color(woody.trunk), leaf = new THREE.Color(woody.leaf);
    const cedar = kind === "plant-cedar", birch = kind === "plant-birch", heath = kind === "plant-heath";
    const stems = heath ? 6 : birch ? 3 : 1;
    for (let stem = 0; stem < stems; stem++) {
      const heading = phase + stem * GOLDEN_ANGLE;
      const lean = stem === 0 ? 0.04 : heath ? 0.34 : 0.16;
      const start = point(0, 0, 0);
      const tip = point(Math.cos(heading) * lean, woody.tip * (stem ? 0.83 : 1), Math.sin(heading) * lean);
      tube(start, tip.clone().multiplyScalar(0.5), tip, heath ? 0.013 : 0.055 / Math.sqrt(stems), 0.005, bark, birch);
      for (let layer = 0; layer < woody.levels; layer++) {
        const t = (layer + 1) / (woody.levels + 1);
        const arms = stems > 1 ? 2 : 5;
        for (let i = 0; i < arms; i++) {
          const variation = Math.sin(phase + layer * 13.3 + i * 7.1 + stem);
          const angle = heading + layer * GOLDEN_ANGLE + i * TAU / arms + variation * 0.36;
          const out = point(Math.cos(angle), 0, Math.sin(angle));
          const lateral = point(-out.z, 0, out.x);
          const reach = (0.88 + variation * 0.22) * woody.spread *
            (cedar ? 1.03 - 0.92 * t : Math.sin(t * Math.PI) * 0.68) / Math.sqrt(stems);
          const root = tip.clone().multiplyScalar(t);
          const rise = cedar ? -0.025 : (heath ? 0.18 : 0.31) * (1 - t * 0.52);
          const end = root.clone().addScaledVector(out, reach).addScaledVector(up, rise + variation * 0.065);
          tube(root, root.clone().lerp(end, 0.52).addScaledVector(up, cedar ? -0.06 : -0.04), end, 0.023 * (1 - t), 0.002, bark);
          const sprays = 3 + tier * 2;
          for (let j = 0; j < sprays; j++) {
            const side = j % 2 ? 1 : -1;
            const anchor = root.clone().lerp(end, 0.34 + 0.66 * j / (sprays - 1));
            const twig = anchor.clone().addScaledVector(lateral, side * woody.foliage).addScaledVector(out, woody.foliage * 0.45)
              .addScaledVector(up, cedar ? 0.028 : 0.14);
            if (tier) tube(anchor, anchor.clone().lerp(twig, 0.5), twig, 0.004, 0.001, bark);
            const leaves = cedar ? 4 + tier * 3 : 3 + tier * 2;
            for (let k = 0; k < leaves; k++) {
              const origin = anchor.clone().lerp(twig, (k + 1) / (leaves + 1));
              const bearing = angle + k * GOLDEN_ANGLE + j * 1.3;
              const leafDirection = cedar ? lateral.clone().multiplyScalar(k % 2 ? 1 : -1).addScaledVector(out, 0.62)
                : point(Math.cos(bearing), 0, Math.sin(bearing));
              const reach = woody.foliage * (0.35 + 0.28 * (0.5 + 0.5 * Math.cos(k * 7 + j + variation)));
              const edge = origin.clone().addScaledVector(leafDirection, reach)
                .addScaledVector(up, cedar ? 0.02 : 0.035 + 0.047 * Math.sin(bearing));
              blade(origin, origin.clone().lerp(edge, 0.5).addScaledVector(up, 0.018), edge,
                woody.foliage * (cedar ? 0.10 : 0.17), leaf, kind === "plant-oak" ? "oak" : "blade");
            }
          }
        }
      }
    }
  } else {
    const cattail = kind === "plant-cattail";
    const green = new THREE.Color(cattail ? 0x668746 : 0x8c994e);
    const head = new THREE.Color(cattail ? 0x755339 : 0xb1a768);
    const blades = (cattail ? 10 : 18) + tier * 5;
    for (let i = 0; i < blades; i++) {
      const a = phase + i * GOLDEN_ANGLE;
      const radial = point(Math.cos(a), 0, Math.sin(a));
      const length = 0.42 + 0.43 * (0.5 + 0.5 * Math.sin(i * 11.7));
      const start = radial.clone().multiplyScalar(0.035);
      const mid = radial.clone().multiplyScalar(0.11).addScaledVector(up, length);
      const end = radial.clone().multiplyScalar(cattail ? 0.23 : 0.48).addScaledVector(up, length * 0.62);
      blade(start, mid, end, cattail ? 0.032 : 0.021, green, "strap");
    }
    for (let i = 0; i < (cattail ? 4 : 6); i++) {
      const a = phase + i * GOLDEN_ANGLE;
      const stalk = point(Math.cos(a) * 0.18, 0.79 + 0.06 * Math.cos(i), Math.sin(a) * 0.18);
      tube(point(0, 0, 0), stalk.clone().multiplyScalar(0.42), stalk, 0.012, 0.007, green);
      const spike = stalk.clone().addScaledVector(up, cattail ? 0.16 : 0.11);
      tube(stalk, stalk.clone().lerp(spike, 0.5), spike, cattail ? 0.036 : 0.019, 0.008, head);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute("botanicalLeaf", new THREE.Float32BufferAttribute(leafMask, 1));
  geometry.setIndex(indices);
  geometry.computeBoundingBox();
  geometry.translate(0, -0.5 - geometry.boundingBox.min.y, 0);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  geometry.userData.anatomy = { kind, quality, parts, variant, representation: "procedural stems and leaves" };
  return geometry;
}

export function createBotanicalMaterial() {
  const material = new THREE.MeshPhysicalMaterial({
    vertexColors: true, side: THREE.DoubleSide, roughness: 0.79, clearcoat: 0.09, clearcoatRoughness: 0.5
  });
  material.customProgramCacheKey = () => "geolab-botanical-surface";
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float botanicalLeaf; varying float vPlantLeaf; varying vec3 vPlantPoint;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPlantLeaf=botanicalLeaf; vPlantPoint=position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vPlantLeaf; varying vec3 vPlantPoint;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        float footprint=max(length(dFdx(vPlantPoint)),length(dFdy(vPlantPoint)));
        float bark=sin(vPlantPoint.x*285.0 + vPlantPoint.z*217.0 + sin(vPlantPoint.y*26.0)*0.8);
        float fade=1.0-smoothstep(0.004,0.02,footprint);
        diffuseColor.rgb*=1.0+bark*fade*0.095*(1.0-vPlantLeaf);
      `)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor=mix(0.88,0.58,vPlantLeaf);");
  };
  return material;
}
