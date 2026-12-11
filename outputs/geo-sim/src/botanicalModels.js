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

export function speciesBotanicalKind(profile) {
  const kind = {
    oak: "plant-oak", maple: "plant-oak", birch: "plant-birch", willow: "plant-birch",
    pine: "plant-cedar", cedar: "plant-cedar", umbrella: "plant-oak", palm: "plant-cedar",
    "fan-palm": "plant-cedar", "ground-palm": "plant-cedar",
    bamboo: "plant-birch", "running-bamboo": "plant-birch",
    heath: "plant-heath", reed: "plant-cattail", grass: "plant-bunchgrass",
    flower: "plant-bunchgrass", rosette: "plant-bunchgrass"
  }[profile.form];
  return kind ?? "plant-heath";
}

export function createBotanicalGeometry(kind, quality, variant = 0, profile = null) {
  const tier = quality === "distant" ? 0 : quality === "closeup" ? 4 : quality === "exhaustive" ? 3 : quality === "ultra" ? 2 : 1;
  const form = profile?.form;
  const close = !profile || tier >= 2;
  const positions = [], colors = [], uvs = [], leafMask = [], indices = [];
  let parts = 0;
  const phase = (variant * GOLDEN_ANGLE + (profile?.leafScale ?? 1) * 1.7) % TAU;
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
    const rings = 2 + tier * (close ? 2 : 1);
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
  const bandedStem = (curve, radiusAt, color, bands, ridge) => {
    const rows = bands * 4;
    const frames = curve.computeFrenetFrames(rows);
    surface(rows, 6 + tier * 2, (t, v) => {
      const i = Math.round(t * rows), a = v * TAU;
      const ring = i % 4 === 0;
      const radius = radiusAt(t) * (ring ? 1 + ridge : 1);
      const p = curve.getPointAt(t)
        .addScaledVector(frames.normals[i], radius * Math.cos(a))
        .addScaledVector(frames.binormals[i], radius * Math.sin(a));
      push(p, color, t, v, ring ? 1.12 : (i % 4 === 1 ? .79 : .94));
    });
  };
  const blade = (a, middle, b, width, color, shape) => {
    const curve = new THREE.QuadraticBezierCurve3(a, middle, b);
    const direction = b.clone().sub(a).normalize();
    const side = new THREE.Vector3().crossVectors(direction, Math.abs(direction.y) > 0.95 ? point(1, 0, 0) : up).normalize();
    const normal = new THREE.Vector3().crossVectors(side, direction).normalize();
    const rows = (close ? 4 : 3) + tier * (close ? 3 : 1);
    surface(rows, tier ? 4 : 2, (t, v) => {
      const edge = 2 * v - 1;
      const lobes = shape === "oak" ? 1 + 0.16 * Math.sin(t * 7 * Math.PI)
        : shape === "maple" ? 1 + .32 * Math.cos(t * 5 * Math.PI) : 1;
      const envelope = Math.max(0.006, Math.sin(t * Math.PI) ** (shape === "strap" ? 0.53 : 0.83));
      const p = curve.getPoint(t).addScaledVector(side, edge * width * envelope * lobes)
        .addScaledVector(normal, (1 - edge * edge) * width * 0.29 * envelope);
      push(p, color, t, v, 0.84 + 0.16 * (1 - Math.abs(edge)) + 0.07 * Math.sin(t * 6), 1);
    });
  };

  const woody = WOODY[kind];
  if (form === "bamboo" || form === "running-bamboo") {
    const bark = new THREE.Color(profile.barkColor), leaf = new THREE.Color(profile.leafColor);
    const runner = form === "running-bamboo";
    const stems = 3 + (tier >= 2 ? 1 : 0);
    for (let stem = 0; stem < stems; stem++) {
      const heading = phase + stem * GOLDEN_ANGLE;
      const radial = point(Math.cos(heading), 0, Math.sin(heading));
      const start = radial.clone().multiplyScalar((runner ? .082 : .028) * (1 + stem * .32));
      const tip = start.clone().addScaledVector(up, 1 - stem * .087).addScaledVector(radial, runner ? .042 : .14);
      const culm = new THREE.QuadraticBezierCurve3(start, start.clone().lerp(tip, .58)
        .addScaledVector(radial, -.04), tip);
      const nodes = 14 + tier * 6;
      bandedStem(culm, t => .011 * (1 - .37 * t - .51 * t ** 8), bark, nodes, .19);
      const firstBranch = Math.round(nodes * (runner ? .51 : .38));
      for (let joint = firstBranch; joint < nodes; joint += tier ? 2 : 3) {
        const t = joint / nodes, root = culm.getPointAt(t);
        const bearing = heading + (joint % 2) * Math.PI + joint * .26;
        const arms = tier ? (runner ? 2 : 3) : 1;
        for (let arm = 0; arm < arms; arm++) {
          const a = bearing + arm * .71;
          const direction = point(Math.cos(a), 0, Math.sin(a));
          const length = (.09 + .36 * Math.sin((1 - t) * Math.PI)) / (1 + .52 * arm);
          const end = root.clone().addScaledVector(direction, length).addScaledVector(up, length * .42);
          const mid = root.clone().lerp(end, .50).addScaledVector(up, length * .27);
          const branch = new THREE.QuadraticBezierCurve3(root, mid, end);
          if (tier) tube(root, mid, end, .0032, .0007, bark);
          for (let spray = 0; spray < (tier ? 3 : 2); spray++) {
            const origin = branch.getPoint(.47 + spray * .21);
            const roll = a + (spray % 2 ? -.95 : 1.04);
            const shoot = point(Math.cos(roll), .34, Math.sin(roll));
            const reach = length * (.31 + .10 * spray);
            const endlet = origin.clone().addScaledVector(shoot, reach);
            if (tier > 1) tube(origin, origin.clone().lerp(endlet, .5), endlet, .0014, .0005, leaf);
            for (let bladeIndex = 0; bladeIndex < (tier ? 4 : 3); bladeIndex++) {
              const base = origin.clone().lerp(endlet, .27 + bladeIndex * .23);
              const angle = roll + (bladeIndex % 2 ? -.60 : .73);
              const size = profile.leafScale * (.047 + .011 * Math.cos(bladeIndex * 7 + joint));
              const edge = base.clone().add(point(Math.cos(angle)*size, -.38*size, Math.sin(angle)*size));
              blade(base, base.clone().lerp(edge,.4).addScaledVector(up,size*.24),edge,size*.164,leaf,"strap");
            }
          }
        }
      }
    }
  } else if (form === "palm" || form === "fan-palm" || form === "ground-palm") {
    const bark = new THREE.Color(profile.barkColor), leaf = new THREE.Color(profile.leafColor);
    const ground = form === "ground-palm", fan = form === "fan-palm";
    const crown = point(.047, ground ? .04 : .79, -.031);
    if (!ground) {
      const trunk = new THREE.QuadraticBezierCurve3(point(0,0,0),point(-.019,.42,.027),crown);
      bandedStem(trunk, t => fan ? .043 + .019 * Math.exp(-((t - .66) ** 2) / .038)
        : .033 * (1 - .39*t) + .009 * (1 - t) ** 5, bark, 15 + tier * 6, fan ? .042 : .10);
    }
    for (let frond = 0; frond < 9 + 3 * tier; frond++) {
      const angle = frond * GOLDEN_ANGLE + phase;
      const radial = point(Math.cos(angle), 0, Math.sin(angle));
      const side = point(-radial.z, 0, radial.x);
      const lift = .5 + .5 * Math.sin(frond * 2.17 + phase);
      const root = crown.clone().addScaledVector(radial, .024 + lift * .025).addScaledVector(up, lift * .06);
      const tip = root.clone().addScaledVector(radial, (fan ? .32 : ground ? .57 : .45) + .14 * (1 - lift))
        .addScaledVector(up, ground ? .30 + lift * .24 : -.28 + .49 * lift);
      const arch = root.clone().lerp(tip, .47).addScaledVector(up, ground ? .48 : .13 + .11 * lift);
      tube(root, arch, tip, .012, .001, leaf);
      if (fan) {
        const axis = radial.clone().addScaledVector(up, .21 + .24 * lift).normalize();
        const normal = side.clone().cross(axis);
        const segments = 12 + tier * 7, span = 2.77 / segments;
        const radius = .29 + .046 * lift;
        for (let i = 0; i < segments; i++) surface(3 + tier, 3, (t, v) => {
          const theta = -1.385 + span * (i + .5 + (v - .5) * (t < .55 ? 1 : .78));
          const r = (.001 + t * radius) * (.88 + .12 * Math.cos(theta)) * (1 - t ** 6 * Math.abs(v - .5) * .24);
          const p = tip.clone().addScaledVector(axis, r * Math.cos(theta)).addScaledVector(side, r * Math.sin(theta))
            .addScaledVector(normal, Math.sin(v * Math.PI) * (.015 * t) - .095 * t * t);
          push(p, leaf, t, v, .83 + .23 * Math.sin(v * Math.PI), 1);
        });
        continue;
      }
      const curve = new THREE.QuadraticBezierCurve3(root, arch, tip);
      const pairs = 9 + tier * 7;
      for (let i = 1; i <= pairs; i++) for (const sign of [-1, 1]) {
        const t = .20 + (i + .17 * sign) / (pairs + 1) * .78, start = curve.getPoint(t);
        const reach = Math.sin(Math.PI * (t - .1) / .91) * (.16 + .04 * lift);
        const edge = start.clone().addScaledVector(side, reach * sign)
          .addScaledVector(radial, reach * .52).addScaledVector(up, -reach * (.4 + .42 * (1 - lift)));
        blade(start, start.clone().lerp(edge, .5).addScaledVector(up, .039), edge,
          (tier ? .0075 : .012) * profile.leafScale, leaf, "strap");
      }
    }
  } else if (woody) {
    const bark = new THREE.Color(profile?.barkColor ?? woody.trunk), leaf = new THREE.Color(profile?.leafColor ?? woody.leaf);
    const cedar = kind === "plant-cedar", birch = kind === "plant-birch", heath = kind === "plant-heath";
    const stems = heath ? 6 : birch ? 3 : 1;
    for (let stem = 0; stem < stems; stem++) {
      const heading = phase + stem * GOLDEN_ANGLE;
      const lean = stem === 0 ? 0.04 : heath ? 0.34 : 0.16;
      const start = point(0, 0, 0);
      const tip = point(Math.cos(heading) * lean, woody.tip * (stem ? 0.83 : 1), Math.sin(heading) * lean);
      tube(start, tip.clone().multiplyScalar(0.5), tip, heath ? 0.013 : 0.055 / Math.sqrt(stems), 0.005, bark, birch);
      for (let layer = 0; layer < woody.levels; layer++) {
        const layerPosition = (layer + 1) / (woody.levels + 1);
        const t = form === "umbrella" ? .34 + .66 * layerPosition : layerPosition;
        const arms = stems > 1 ? 2 : close ? 5 : 4;
        for (let i = 0; i < arms; i++) {
          const variation = Math.sin(phase + layer * 13.3 + i * 7.1 + stem);
          const angle = heading + layer * GOLDEN_ANGLE + i * TAU / arms + variation * 0.36;
          const out = point(Math.cos(angle), 0, Math.sin(angle));
          const lateral = point(-out.z, 0, out.x);
          const crown = form === "umbrella" ? .86 + .42 * t : cedar ? 1.03 - .92 * t : Math.sin(t * Math.PI) * .68;
          const reach = (0.88 + variation * 0.22) * woody.spread * crown / Math.sqrt(stems);
          const root = tip.clone().multiplyScalar(t);
          const rise = form === "umbrella" ? .08 : cedar ? -.025 : (heath ? .18 : .31) * (1 - t * .52);
          const end = root.clone().addScaledVector(out, reach).addScaledVector(up, rise + variation * 0.065);
          tube(root, root.clone().lerp(end, 0.52).addScaledVector(up, cedar ? -0.06 : -0.04), end, 0.023 * (1 - t), 0.002, bark);
          const sprays = 3 + tier * (close ? 2 : 1);
          for (let j = 0; j < sprays; j++) {
            const side = j % 2 ? 1 : -1;
            const anchor = root.clone().lerp(end, 0.34 + 0.66 * j / (sprays - 1));
            const twig = anchor.clone().addScaledVector(lateral, side * woody.foliage).addScaledVector(out, woody.foliage * 0.45)
              .addScaledVector(up, form === "willow" ? -.19 : cedar ? .028 : .14);
            if (tier) tube(anchor, anchor.clone().lerp(twig, 0.5), twig, 0.004, 0.001, bark);
            const leaves = cedar ? 4 + tier * (close ? 3 : 1) : 3 + tier * (close ? 2 : 1);
            for (let k = 0; k < leaves; k++) {
              const origin = anchor.clone().lerp(twig, (k + 1) / (leaves + 1));
              const bearing = angle + k * GOLDEN_ANGLE + j * 1.3;
              const leafDirection = cedar ? lateral.clone().multiplyScalar(k % 2 ? 1 : -1).addScaledVector(out, 0.62)
                : point(Math.cos(bearing), 0, Math.sin(bearing));
              const reach = woody.foliage * (0.35 + 0.28 * (0.5 + 0.5 * Math.cos(k * 7 + j + variation)));
              const leafScale = profile?.leafScale ?? 1;
              const edge = origin.clone().addScaledVector(leafDirection, reach * leafScale)
                .addScaledVector(up, form === "willow" ? -.04 : cedar ? .02 : .035 + .047 * Math.sin(bearing));
              blade(origin, origin.clone().lerp(edge, 0.5).addScaledVector(up, 0.018), edge,
                woody.foliage * (cedar ? .10 : .17) * leafScale, leaf,
                form === "maple" ? "maple" : kind === "plant-oak" ? "oak" : "blade");
            }
          }
        }
      }
    }
  } else {
    const cattail = kind === "plant-cattail";
    const green = new THREE.Color(profile?.leafColor ?? (cattail ? 0x668746 : 0x8c994e));
    const head = new THREE.Color(profile?.barkColor ?? (cattail ? 0x755339 : 0xb1a768));
    const blades = (cattail ? 10 : 18) + tier * 5;
    for (let i = 0; i < blades; i++) {
      const a = phase + i * GOLDEN_ANGLE;
      const radial = point(Math.cos(a), 0, Math.sin(a));
      const length = 0.42 + 0.43 * (0.5 + 0.5 * Math.sin(i * 11.7));
      const start = radial.clone().multiplyScalar(0.035);
      const mid = radial.clone().multiplyScalar(0.11).addScaledVector(up, length);
      const end = radial.clone().multiplyScalar(form === "rosette" ? .51 : cattail ? .23 : .48).addScaledVector(up, length * .62);
      blade(start, mid, end, (form === "rosette" ? .084 : cattail ? .032 : .021) * (profile?.leafScale ?? 1), green, "strap");
    }
    for (let i = 0; i < (cattail ? 4 : 6); i++) {
      const a = phase + i * GOLDEN_ANGLE;
      const stalk = point(Math.cos(a) * 0.18, 0.79 + 0.06 * Math.cos(i), Math.sin(a) * 0.18);
      tube(point(0, 0, 0), stalk.clone().multiplyScalar(0.42), stalk, 0.012, 0.007, green);
      if (form === "flower" || form === "rosette") {
        for (let k = 0; k < 5 + tier; k++) {
          const angle = a + k * TAU / (5 + tier);
          const tip = stalk.clone().add(point(Math.cos(angle)*.083,.052,Math.sin(angle)*.083));
          blade(stalk, stalk.clone().lerp(tip,.42).addScaledVector(up,.034),tip,.034,head,"blade");
        }
      } else {
        const spike = stalk.clone().addScaledVector(up, cattail ? .16 : .11);
        tube(stalk, stalk.clone().lerp(spike, .5), spike, cattail ? .036 : .019, .008, head);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute("botanicalLeaf", new THREE.Float32BufferAttribute(leafMask, 1));
  geometry.setIndex(indices);
  geometry.computeBoundingBox();
  if (profile) {
    const dimensions = geometry.boundingBox.getSize(new THREE.Vector3());
    const diameter = Math.max(dimensions.x, dimensions.z);
    geometry.scale(1 / diameter, 1 / dimensions.y, 1 / diameter);
  }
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
      .replace("#include <common>", "#include <common>\nattribute float botanicalLeaf; varying float vPlantLeaf; varying vec3 vPlantPoint; varying vec2 vBotanicalUV;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPlantLeaf=botanicalLeaf; vPlantPoint=position; vBotanicalUV=uv;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vPlantLeaf; varying vec3 vPlantPoint; varying vec2 vBotanicalUV;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        float footprint=max(length(dFdx(vPlantPoint)),length(dFdy(vPlantPoint)));
        float bark=sin(vPlantPoint.x*285.0 + vPlantPoint.z*217.0 + sin(vPlantPoint.y*26.0)*0.8);
        float fade=1.0-smoothstep(0.004,0.02,footprint);
        diffuseColor.rgb*=1.0+bark*fade*0.095*(1.0-vPlantLeaf);
        float midrib=1.0-smoothstep(.025,.105,abs(vBotanicalUV.y-.5));
        float ribs=1.0-smoothstep(.05,.18,abs(fract(vBotanicalUV.x*8.0-abs(vBotanicalUV.y-.5)*2.6)-.5));
        float bladeFade=1.0-smoothstep(.03,.16,max(length(dFdx(vBotanicalUV)),length(dFdy(vBotanicalUV))));
        diffuseColor.rgb*=1.0+(.10*midrib+.045*ribs)*vPlantLeaf*bladeFade;
      `)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor=mix(0.88,0.58,vPlantLeaf);");
  };
  return material;
}
