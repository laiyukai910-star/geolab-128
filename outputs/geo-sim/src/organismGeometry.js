import * as THREE from "three";
import { BOTANICAL_KINDS, createBotanicalGeometry, createBotanicalMaterial } from "./botanicalModels.js";
import { mergeGeometries } from "../vendor/three/addons/utils/BufferGeometryUtils.js";
import { ungulateAnatomy } from "./organismAnatomyUngulate.js";
import { carnivoreAnatomy } from "./organismAnatomyCarnivore.js";
import { humanAnatomy, bipedAnatomy, pachydermAnatomy, smallFaunaAnatomy, semiAquaticAnatomy } from "./organismAnatomyHumanoid.js";
import { organismDetailChords } from "./assetDetail.js";

// Aquatic anatomies have one morphotype each; the terrestrial entries select a morphotype through the
// `variant` argument, so `ungulate` is three animals (deer, moose, zebra) rather than one quadruped.
export const ORGANISM_KINDS = Object.freeze([
  "fish-trout","fish-perch","fish-reef","ray","octopus","jelly","crab","mussel","bat","fern","fungus","coral","kelp",
  "ungulate","canid","feline","bear","boar","bird","raptor","penguin","elephant","giraffe","bovine","marsupial","small-mammal","human","semi-aquatic",
  "fish-pike", "fish-mackerel", "red-fox", "river-otter", "european-badger", ...BOTANICAL_KINDS,
  "squirrel", "duck", "wader", "rhino", "tapir", "hedgehog", "platypus", "ratite", "armadillo", "camelid", "red-panda"
]);
// The terrestrial classes that now resolve to a real animal anatomy instead of being assembled from
// generic torso and leg parts. A class absent here still falls back to that part assembly.
export const WILDLIFE_ANATOMY_KINDS = Object.freeze(new Set([
  "ungulate","canid","feline","bear","boar","bird","raptor","penguin",
  "elephant","giraffe","bovine","marsupial","small-mammal","human","semi-aquatic",
  "red-fox","river-otter","european-badger",
  "squirrel","duck","wader","rhino","tapir","hedgehog","platypus","ratite","armadillo","camelid","red-panda"
]));
const TAU=Math.PI*2;
const vec=p=>new THREE.Vector3(...p);

function tint(geometry, hex) {
  const color=new THREE.Color(hex), positions=geometry.getAttribute("position"), colors=new Float32Array(positions.count*3);
  for(let i=0;i<positions.count;i++)color.toArray(colors,i*3);
  geometry.setAttribute("color",new THREE.BufferAttribute(colors,3));
  if(!geometry.getAttribute("uv"))geometry.setAttribute("uv",new THREE.BufferAttribute(new Float32Array(positions.count*2),2));
  return geometry;
}

function skin(n,m,point,color) {
  const positions=[],colors=[],uvs=[],indices=[];
  for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
    const u=i/n,v=j/m,p=point(u,v),c=new THREE.Color(color(u,v,p));
    positions.push(...p);colors.push(c.r,c.g,c.b);uvs.push(u,v);
  }
  for(let i=0;i<n;i++)for(let j=0;j<m;j++){
    const a=i*(m+1)+j,b=a+m+1;
    for(const [p,q,r] of [[a,a+1,b],[b,a+1,b+1]]){
      const ab=new THREE.Vector3().fromArray(positions,q*3).sub(new THREE.Vector3().fromArray(positions,p*3));
      const ac=new THREE.Vector3().fromArray(positions,r*3).sub(new THREE.Vector3().fromArray(positions,p*3));
      if(ab.cross(ac).lengthSq()>1e-20)indices.push(p,q,r);
    }
  }
  const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));g.setAttribute("uv",new THREE.Float32BufferAttribute(uvs,2));
  g.setIndex(indices);g.computeVertexNormals();return g;
}

function tube(points,radius,color,segments=24,radial=8) {
  const curve=new THREE.CatmullRomCurve3(points.map(vec)),g=new THREE.TubeGeometry(curve,segments,radius,radial,false);
  return tint(g,color);
}

function ellipsoid(position,scale,color,segments) {
  const g=new THREE.SphereGeometry(1,segments,Math.max(10,segments/2));g.scale(...scale);g.translate(...position);return tint(g,color);
}

function taperedArm(points,radius,color,detail) {
  const curve=new THREE.CatmullRomCurve3(points.map(vec)),frames=curve.computeFrenetFrames(detail,false);
  return skin(detail,12,(u,v)=>{
    const k=Math.min(detail,Math.round(u*detail)),r=radius*(0.035+Math.pow(1-u,0.85));
    return curve.getPointAt(u).addScaledVector(frames.normals[k],Math.cos(v*TAU)*r).addScaledVector(frames.binormals[k],Math.sin(v*TAU)*r).toArray();
  },(u,v)=>new THREE.Color(color).multiplyScalar(0.8+Math.sin(v*TAU)*0.15+u*0.12));
}

function fin(root,tip1,tip2,color,parts,detail) {
  const a=vec(root),b=vec(tip1),c=vec(tip2);
  parts.push(skin(12,detail,(u,v)=>{
    const edge=b.clone().lerp(c,v);return a.clone().lerp(edge,0.02+u*0.98).add(new THREE.Vector3(0,0,Math.sin(v*Math.PI)*Math.sin(u*Math.PI)*0.018)).toArray();
  },(u,v)=>new THREE.Color(color).multiplyScalar(0.78+u*0.22+Math.sin(v*detail*TAU)*0.06)));
  for(let i=0;i<=detail;i++)parts.push(tube([root,a.clone().lerp(b.clone().lerp(c,i/detail),0.6).toArray(),b.clone().lerp(c,i/detail).toArray()],0.0016,0xb9b699,8,5));
}

function rayedFin(baseA, baseB, edge, color, parts, detail) {
  const curve = new THREE.CatmullRomCurve3(edge.map(vec));
  const a = vec(baseA), b = vec(baseB);
  const rays = Math.max(4, Math.round(detail * 0.55));
  const point = (u, v) => a.clone().lerp(b, v).lerp(curve.getPoint(v), u)
    .add(new THREE.Vector3(0, 0, Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * 0.012));
  parts.push(skin(rays, 2 * rays, (u, v) => point(u, v).toArray(),
    (u, v) => new THREE.Color(color).multiplyScalar(0.72 + u * 0.26 + Math.cos(v * rays * TAU) * 0.07)));
  for (let i = 1; i < rays; i++) {
    const v = i / rays;
    parts.push(tube([0, 0.5, 1].map(u => point(u, v).toArray()), 0.0012, color, 6 + Math.floor(rays / 2), 5));
  }
}

const FISH_PROFILES = {
  "fish-trout": { width: 0.124, depth: 0.171, snout: 0.12, dorsal: -0.08, fork: 0.65, back: 0x658b85, fin: 0x7b9790 },
  "fish-perch": { width: 0.117, depth: 0.231, snout: 0.09, dorsal: 0.08, fork: 0.53, back: 0x71824b, fin: 0xb86735 },
  "fish-reef": { width: 0.083, depth: 0.303, snout: 0.04, dorsal: 0.02, fork: 0.24, back: 0xefba35, fin: 0xeac442 },
  "fish-pike": { width: 0.095, depth: 0.115, snout: 0.27, dorsal: -0.39, fork: 0.50, back: 0x566945, fin: 0x747756 },
  "fish-mackerel": { width: 0.124, depth: 0.151, snout: 0.14, dorsal: -0.03, fork: 0.90, back: 0x3a7375, fin: 0x626f68 }
};

function fish(kind, detail, variant) {
  const parts = [];
  const trout = kind === "fish-trout", reef = kind === "fish-reef", perch = kind === "fish-perch";
  const pike = kind === "fish-pike", mackerel = kind === "fish-mackerel";
  const { width, depth, snout, dorsal, fork, back, fin: finColor } = FISH_PROFILES[kind];
  const smooth = THREE.MathUtils.smoothstep;
  const section = (u, v) => {
    const a = v * TAU;
    const body = Math.sin(Math.PI * u) ** (reef ? 0.93 : 0.58);
    const head = 1 - smooth(u, 1 - snout, 1);
    const peduncle = smooth(u, 0, 0.22);
    const r = (0.16 + 0.84 * peduncle) * body * (0.59 + u * 0.58);
    return [-0.58 + u * 1.13, Math.cos(a) * depth * r * (0.37 + 0.63 * head), Math.sin(a) * width * r * (0.80 + 0.20 * head)];
  };
  const baseAt = (x, v) => section((x + 0.58) / 1.13, v);
  parts.push(skin(detail * 2, detail * 2, section, (u, v) => {
    const top = Math.cos(v * TAU);
    const base = new THREE.Color(mackerel ? 0xc5d2cd : 0xd9d5b7)
      .lerp(new THREE.Color(back), smooth(top, -0.52, 0.7));
    const band = Math.sin(u * (reef ? 7 : 6) * TAU + 0.3 * Math.sin(v * TAU));
    if (reef && band > 0.75) base.set(0x273b44);
    if (perch && band > 0.8 && top > -0.6) base.multiplyScalar(0.45);
    if (trout && Math.abs(top) < 0.4) base.lerp(new THREE.Color(0xb5697c), 0.5);
    const spot = Math.sin(u * 179 + variant) * Math.sin(v * 127 + Math.floor(u * 24) * 2.4);
    if (trout && spot > 0.82 && top > -0.25) base.multiplyScalar(0.3);
    if (pike && spot > 0.55 && top > -0.5) base.lerp(new THREE.Color(0xaab386), 0.52);
    if (mackerel && top > 0.35 && Math.cos(u * 135 + Math.sin(v * 86) * 0.7) > 0.36) base.multiplyScalar(0.36);
    return base;
  }));
  const addFin = (a, b, edge, resolution = detail) => rayedFin(a, b, edge, finColor, parts, resolution);
  const caudal = mackerel ? 0.225 : 0.14 + depth * 0.28;
  addFin([-0.55, 0.016, 0], [-0.55, -0.016, 0],
    [[-0.84, caudal, 0], [-0.79, caudal * .72, 0], [-0.82 + fork * .24, 0, 0], [-0.79, -caudal * .72, 0], [-0.84, -caudal, 0]]);
  const crest = depth + (perch ? 0.15 : 0.08);
  addFin(baseAt(dorsal - .08, 0), baseAt(dorsal + .15, 0),
    [[dorsal - .19, depth * .61, 0], [dorsal - .08, crest * .83, 0], [dorsal + .08, crest, 0], [dorsal + .15, depth * .69, 0]]);
  const anal = pike ? -0.38 : -0.21;
  addFin(baseAt(anal - .07, .5), baseAt(anal + .10, .5),
    [[anal - .19, -depth * .64, 0], [anal - .03, -depth - .07, 0], [anal + .1, -depth * .8, 0]]);
  if (mackerel) for (let i = 0; i < 4; i++) {
    const x = -0.29 - i * .057, y = depth * (.61 - i * .11);
    for (const s of [-1, 1]) {
      addFin(baseAt(x - .045, s > 0 ? 0 : .5), baseAt(x, s > 0 ? 0 : .5),
        [[x - .048, (y + .022) * s, 0], [x - .018, (y + .053) * s, 0], [x, y * s, 0]], 8);
    }
  }
  for (const side of [-1, 1]) {
    addFin([.19, -.014, side * width * .85], [.28, -.047, side * width * .83],
      [[-.1, -.12, side * .23], [-.04, -.15, side * .23], [.28, -.047, side * width * .83]]);
    const eyeX = pike ? .35 : .41;
    parts.push(ellipsoid([eyeX, depth * .25, side * width * .70], [.027, .025, .013], 0x9e9665, detail));
    parts.push(ellipsoid([eyeX + .007, depth * .25, side * (width * .70 + .01)], [.015, .017, .006], 0x102123, detail));
    parts.push(tube([[.28, depth * .65, side * width * .4], [.23, 0, side * width * .97],
      [.3, -depth * .62, side * width * .45]], .0035, 0x435a51, detail, 6));
    parts.push(tube([[.548, 0, 0], [.51, -depth * .16, side * width * .47],
      [pike ? .35 : .46, -depth * .22, side * width * .65]], .0025, 0x344945, 12, 6));
  }
  return parts;
}

function smallCarnivore(detail, kind) {
  const fox = kind === "red-fox", badger = kind === "european-badger";
  const coat = fox ? 0xb56238 : badger ? 0x858177 : 0x574337;
  const pale = fox ? 0xe7d6bd : badger ? 0xdfd6c5 : 0xa28c70;
  const foot = fox || badger ? 0x372e28 : 0x4a3a31;
  const belly = fox ? 0.19 : badger ? 0.22 : 0.155;
  const width = badger ? 0.205 : 0.143;
  const muzzleX = fox ? 0.64 : 0.60;
  // Each station gives the spine height and the vertical and lateral radii.
  const stations = [
    [-.49, .018, .001, .001], [-.37, .034, belly * .69, width * .81],
    [-.19, .019, belly * .96, width], [.12, .012, belly, width],
    [.30, .039, belly * .82, width * .86], [.38, .072, .098, .090], [.47, .090, .105, .096],
    [.54, .061, .062, fox ? .058 : .074], [muzzleX - .025, .047, .035, .043],
    [muzzleX, .051, .016, .018]
  ];
  const profile = new THREE.CubicInterpolant(
    Float32Array.from(stations, row => row[0]), Float32Array.from(stations.flatMap(row => row.slice(1))), 3
  );
  const parts = [skin(detail * 2, detail, (u, v) => {
    const x = -.49 + (muzzleX + .49) * u, a = v * TAU;
    const [y, height, breadth] = profile.evaluate(x);
    return [x, y + Math.cos(a) * Math.max(.001, height), Math.sin(a) * Math.max(.001, breadth)];
  }, (u, v, [x]) => {
    const facing = Math.cos(v * TAU);
    if (badger && x > .37) return new THREE.Color(Math.abs(Math.sin(v * TAU)) > .55 && facing > -.45 ? foot : pale);
    return new THREE.Color(coat).lerp(new THREE.Color(badger ? foot : pale),
      1 - THREE.MathUtils.smoothstep(facing, -.76, -.12));
  })];
  parts.push(ellipsoid([muzzleX, .054, 0], [.024, .022, .035], 0x282522, detail));
  const tail = badger ? [[-.42, .055, 0], [-.49, .05, .01], [-.65, -.045, .035]]
    : [[-.38, .027, 0], [-.57, -.035, .035], [-.81, -.085, .07], [-1.04, fox ? -.045 : -.105, .04]];
  if (fox) {
    const curve = new THREE.CatmullRomCurve3(tail.map(vec));
    const frames = curve.computeFrenetFrames(detail);
    parts.push(skin(detail, detail, (u, v) => {
      const a = v * TAU, k = Math.round(u * detail);
      const r = .014 + .115 * Math.sin(Math.PI * (.1 + u * .9)) ** .75;
      return curve.getPointAt(u).addScaledVector(frames.normals[k], Math.cos(a) * r)
        .addScaledVector(frames.binormals[k], Math.sin(a) * r).toArray();
    }, u => new THREE.Color(coat).lerp(new THREE.Color(pale), THREE.MathUtils.smoothstep(u, .71, .8))));
  } else {
    parts.push(taperedArm(tail, .085, coat, detail * 2));
  }
  for (const side of [-1, 1]) {
    parts.push(ellipsoid([.496, .115, side * .085], [.020, .015, .012], 0x211e1a, detail));
    if (fox) {
      parts.push(skin(detail, Math.ceil(detail / 2), (u, v) => {
        const r = (1 - u ** 1.5) * .064, a = v * TAU;
        return [.415 - .055 * u + Math.cos(a) * r * .42, .157 + u * .151, side * (.069 + .052 * u) + Math.sin(a) * r];
      }, (u, v) => v < .25 || v > .75 ? pale : coat));
    } else {
      parts.push(ellipsoid([.36, .146, side * .069], [.034, .036, .022], coat, detail));
    }
    for (const front of [false, true]) {
      const x = front ? .29 : -.30, z = side * (badger ? .152 : .106), base = fox ? -.41 : badger ? -.31 : -.22;
      parts.push(taperedArm([[x, -.07, z], [x - .055, -.17, z * 1.05],
        [x + .025, base + .028, z * 1.10]], fox ? .054 : .068, fox ? foot : coat, detail));
      parts.push(ellipsoid([x + .052, base + .028, z * 1.10], [.065, .030, fox ? .034 : .053], foot, detail));
      if (!fox) for (let toe = 0; toe < 3; toe++) {
        parts.push(ellipsoid([x + .103, base + .017, z * 1.10 + (toe - 1) * .026], [.026, .017, .016], foot, detail));
      }
    }
    if (kind === "river-otter") for (let i = 0; i < 4; i++) {
      parts.push(tube([[.56, .039 - i * .008, side * .074], [.574, .047 - i * .010, side * .128],
        [.55, .058 - i * .012, side * .165]], .0011, 0xc1ab8f, 8, 4));
    }
  }
  return parts;
}

function platypusAnatomy(detail) {
  // Longitudinal sections carry the same skin from the flattened tail to the bill.
  const sections = [
    [-.93,-.04,0,0], [-.90,-.04,.014,.079], [-.82,-.04,.022,.123], [-.69,-.026,.034,.125],
    [-.53,-.005,.054,.081], [-.39,.008,.113,.128], [-.19,.011,.152,.168], [.077,.020,.140,.156],
    [.243,.034,.106,.114], [.395,.064,.084,.092], [.508,.063,.077,.087], [.585,.039,.049,.080],
    [.643,.025,.023,.104], [.751,.023,.018,.112], [.816,.024,.013,.079], [.846,.024,0,0]
  ];
  const profile = new THREE.CatmullRomCurve3(sections.map(([x,y,r])=>vec([x,y,r])),false,"catmullrom",.36);
  const width = new THREE.CatmullRomCurve3(sections.map(([x,,,r])=>vec([x,r,0])),false,"catmullrom",.36);
  const smooth = THREE.MathUtils.smoothstep;
  const coat = new THREE.Color(0x584333), belly = new THREE.Color(0xbeab8a), bill = new THREE.Color(0x746f6d);
  const parts = [skin(detail * 3, detail, (u, v) => {
    const section = profile.getPoint(u), a = v * TAU;
    const lateral = Math.sin(a) * Math.max(0,width.getPoint(u).y);
    const crease = smooth(section.x,.60,.65) * (1 - smooth(section.x,.81,.846));
    const height = Math.cos(a) * Math.max(0,section.z) * (1 - .16 * crease * Math.abs(Math.sin(a)) ** 12);
    return [section.x,section.y + height,lateral];
  }, (u, v, p) => {
    const a = v * TAU, upper = Math.cos(a), face = smooth(p[0],.574,.651);
    const lip = face * Math.exp(-((upper+.16)**2) / .024) * .42;
    const snout = bill.clone().multiplyScalar(.79 + .17*upper - lip + .046*Math.cos(p[0]*89 + v*60));
    return belly.clone().lerp(coat,smooth(upper,-.73,.37)).lerp(snout,face);
  })];
  for (const side of [-1,1]) {
    parts.push(ellipsoid([.506,.096,side*.069],[.024,.017,.012],0x514234,detail));
    parts.push(ellipsoid([.518,.101,side*.075],[.014,.012,.008],0x181619,detail));
    parts.push(ellipsoid([.718,.040,side*.047],[.011,.003,.006],0x423c38,detail));
    for (const front of [false,true]) {
      const ankleX = front ? .15 : -.46, ankleY = front ? -.136 : -.092, ankleZ = front ? .171 : .118;
      parts.push(taperedArm([[front ? .20 : -.35,.021,side*.041],
        [ankleX-.034,ankleY+.036,side*ankleZ],[ankleX,ankleY,side*(ankleZ+.032)]],
      front ? .061 : .047,0x5c4d41,detail));
      const points = front ? 5 : 4, length = front ? .161 : .119;
      const span = front ? .069 : .041;
      parts.push(skin(detail,detail,(u,v)=>{
        const a = v * TAU, t = Math.sin(u*Math.PI)**.54;
        const digits = .012 * Math.cos(points * a) * smooth(u,.50,.95);
        return [ankleX - .030 + (length + digits)*u,ankleY + Math.cos(a)*.014*t,
          side*(ankleZ+.018+.064*u) + Math.sin(a)*span*t*(.65+.48*u)];
      },(u,v)=>new THREE.Color(0x696360).multiplyScalar(.81+.19*Math.cos(v*TAU)+.11*Math.cos(v*points*TAU)*u)));
    }
  }
  return parts;
}

function regionalMammal(kind, detail) {
  const squirrel = kind === "squirrel", panda = kind === "red-panda";
  const rodent = squirrel || panda;
  const armor = kind === "armadillo", spiny = kind === "hedgehog";
  const rhino = kind === "rhino", tapir = kind === "tapir", camelid = kind === "camelid";
  const tall = rhino || tapir || camelid;
  const coat = rhino ? 0x95918a : tapir ? 0x45443c : camelid ? 0xaa7044
    : rodent ? 0xae7450 : armor || spiny ? 0x897c64 : 0x79604a;
  const pale = tapir ? 0xc9c1ad : 0xd8c8aa;
  const parts = [];
  const shoulder = camelid ? .29 : rhino ? .34 : tapir ? .28 : .20;
  const breadth = rhino ? .23 : tapir ? .19 : .14;
  parts.push(skin(detail * 2, detail, (u, v) => {
    const a = v * TAU, r = Math.sin(Math.PI * u) ** .68;
    const plate = armor ? 1 + .055 * Math.cos(u * 19 * Math.PI) * r : 1;
    return [-.56 + u * 1.06, .03 + Math.cos(a) * r * shoulder * plate,
      Math.sin(a) * r * breadth * plate];
  }, (u, v) => new THREE.Color(tapir && u > .18 && u < .64 ? pale : coat)
    .multiplyScalar(.83 + .17 * Math.cos(v * TAU) + (armor ? .13 * Math.cos(u * 19 * Math.PI) : .06))));
  const head = camelid ? [.56, .70, 0] : [.47, rhino ? .02 : .09, 0];
  if (camelid) parts.push(taperedArm([[.26,.08,0],[.37,.41,0],head],.14,coat,detail));
  parts.push(ellipsoid(head, rhino ? [.24,.17,.135] : [.16,.104,.102], coat, detail));
  const snout = camelid ? [.71,.67,0] : [.62, rhino ? -.02 : .035, 0];
  if (tapir) {
    parts.push(taperedArm([[.52,.09,0],[.66,.052,0],[.71,-.055,0]],.092,coat,detail));
  } else {
    parts.push(ellipsoid(snout, [.116,.063,.073], spiny || panda ? pale : coat, detail));
  }
  if (rhino) {
    parts.push(taperedArm([[.61,.08,0],[.63,.20,0],[.57,.30,0]],.066,0xada298,detail));
    parts.push(taperedArm([[.45,.115,0],[.46,.187,0],[.42,.219,0]],.042,0x9d9587,detail));
  } else {
    parts.push(ellipsoid([snout[0] + .094, snout[1] + .009, 0],[.02,.024,.028],0x302b27,detail));
  }
  for (const side of [-1,1]) {
    parts.push(ellipsoid([head[0] + .064,head[1] + .027,side * .090],[.018,.019,.011],0x262421,detail));
    parts.push(ellipsoid([-.02 + head[0], head[1] + .107, side * .076],
      [.036, camelid ? .105 : rodent ? .054 : .043, .026], panda || tapir ? pale : coat, detail));
    for (const front of [false,true]) {
      const x = front ? .29 : -.34, z = side * breadth * .72;
      const ground = camelid ? -.58 : tall ? -.39 : -.21;
      parts.push(taperedArm([[x,-.05,z],[x-.044,ground*.58,z*1.18],[x+.022,ground+.025,z*1.25]],
        rhino ? .106 : tall ? .073 : .052, coat, detail));
      parts.push(ellipsoid([x+.040,ground+.018,z*1.25],[.069,.033,rhino ? .061 : .043],coat,detail));
    }
  }
  if (rodent) {
    const tail = new THREE.CatmullRomCurve3([vec([-.43,.046,0]),vec([-.66,.14,0]),vec([-.81,.34,.02]),vec([-.69,.59,.10])]);
    const frames = tail.computeFrenetFrames(detail);
    parts.push(skin(detail, detail, (u, v) => {
      const i = Math.round(u * detail), a = v * TAU, r = .012 + .14 * Math.sin(Math.PI * (.12 + .88*u));
      return tail.getPointAt(u).addScaledVector(frames.normals[i],r*Math.cos(a))
        .addScaledVector(frames.binormals[i],r*Math.sin(a)).toArray();
    }, u => panda && Math.cos(u * 44) > .1 ? pale : coat));
  } else parts.push(taperedArm([[-.45,.03,0],[-.55,-.02,.02],[-.68,armor ? -.10 : -.07,.035]],.04,coat,detail));
  if (spiny) {
    const rows = Math.round(detail * .85);
    const count = detail * 9;
    const positions = [], colors = [], triangles = [];
    const body = new THREE.Color(coat), tip = new THREE.Color(0xbeb38c);
    for (let i = 0; i < count; i++) {
      const u = (i + .5) / count, a = -.95 + 1.90 * (i % rows) / (rows - 1);
      const r = Math.sin(Math.PI * u) ** .68;
      const p = [-.55+u*.91,.063+Math.cos(a)*r*.20,Math.sin(a)*r*.13];
      positions.push(...p,p[0]-.012,p[1]-.003,p[2]+.007,p[0]-.043,p[1]+.025,p[2]+.026*Math.sin(a));
      colors.push(body.r,body.g,body.b,body.r,body.g,body.b,tip.r,tip.g,tip.b);
      triangles.push(i*3,i*3+1,i*3+2);
    }
    const spikes = new THREE.BufferGeometry();
    spikes.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
    spikes.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
    spikes.setAttribute("uv",new THREE.Float32BufferAttribute(new Float32Array(count*6),2));
    spikes.setIndex(triangles); spikes.computeVertexNormals(); parts.push(spikes);
  }
  return parts;
}

function regionalBird(kind, detail) {
  const duck = kind === "duck", ratite = kind === "ratite";
  const coat = ratite ? 0x837560 : duck ? 0x968a76 : 0xd8d7ce;
  const legColor = ratite ? 0xb69f8b : 0xd3a36c;
  const parts = [ellipsoid([-.06,.02,0],[.44,duck?.21:.25,.20],coat,detail)];
  const neck = duck ? [[.13,.09,0],[.27,.25,0],[.33,.30,0]]
    : [[.16,.12,0],[.25,.34,0],[.18,.54,0],[.27,ratite?.69:.62,0]];
  parts.push(taperedArm(neck,duck?.107:.084,coat,detail));
  const h = neck[neck.length-1];
  parts.push(ellipsoid(h,[.113,.092,.079],duck?0x718777:coat,detail));
  parts.push(taperedArm([[h[0]+.06,h[1]-.025,0],[h[0]+.13,h[1]-.03,0],[h[0]+(duck?.22:.30),h[1]-.047,0]],
    duck?.053:.038,duck?0xc4a75e:0x696459,detail));
  for (const s of [-1,1]) {
    parts.push(ellipsoid([h[0]+.052,h[1]+.028,s*.060],[.016,.016,.010],0x302625,detail));
    const ground = duck ? -.24 : ratite ? -.58 : -.51;
    parts.push(taperedArm([[-.06,-.13,s*.099],[-.12,ground*.67,s*.108],[-.076,ground,s*.113]],
      ratite?.057:duck?.045:.029,legColor,detail));
    parts.push(ellipsoid([-.025,ground-.009,s*.117],[duck?.125:.093,.023,duck?.067:.033],legColor,detail));
    const feathers = Math.round(detail*.54);
    for (let i = 0; i < feathers; i++) {
      const t = i / feathers;
      const g = ellipsoid([-.05 - t*.31,.095-t*.07,s*(.145+t*.043)],[.154-t*.058,.036,.025],
        i%3?coat:0x777468,Math.max(8,Math.round(detail*.55)));
      g.rotateX(s*.13);parts.push(g);
    }
  }
  return parts;
}

function ray(detail) {
  const parts=[skin(detail*2,detail*2,(u,v)=>{
    const x=(u-0.5)*1.15,z=(v-0.5)*1.65*Math.pow(Math.sin(Math.PI*(u*0.96+0.02)),0.6);
    const y=0.075*Math.exp(-z*z*22)*(0.5+Math.sin(u*Math.PI)*0.5)-Math.abs(z)*0.11+Math.sin(v*TAU)*0.025;
    return [x,y,z];
  },(u,v)=>new THREE.Color(0x827b67).multiplyScalar(0.82+Math.sin(u*130)*Math.sin(v*87)*0.09))];
  parts.push(taperedArm([[-0.48,0,0],[-0.9,0,0.05],[-1.3,0.06,0.18],[-1.6,0.17,0.09]],0.032,0x706e5b,detail*2));
  for(const s of [-1,1]){
    parts.push(ellipsoid([0.23,0.072,s*0.1],[0.055,0.04,0.026],0x99937c,detail));
    parts.push(ellipsoid([0.245,0.094,s*0.1],[0.023,0.014,0.023],0x151f1a,detail));
    for(let i=0;i<5;i++)parts.push(tube([[0.06-i*0.045,-0.015,s*0.07],[0.07-i*0.045,-0.02,s*0.14],[0.1-i*0.045,-0.016,s*0.2]],0.003,0x3f473c,10,5));
  }
  return parts;
}

function octopus(detail) {
  const parts=[ellipsoid([0,0.24,0],[0.22,0.31,0.19],0xb36c50,detail*2)];
  for(let arm=0;arm<8;arm++){
    const a=arm*TAU/8,cs=Math.cos(a),sn=Math.sin(a);
    const points=[[cs*0.1,0.07,sn*0.1],[cs*0.36,-0.07,sn*0.36],[cs*0.7,-0.12,sn*0.7],[cs*0.9+sn*0.18,0.02,sn*0.9-cs*0.18]];
    parts.push(taperedArm(points,0.065,0xb87554,detail*2));
    const curve=new THREE.CatmullRomCurve3(points.map(vec));
    for(let i=0;i<16;i++)for(const side of [-1,1]){
      const u=0.1+i/19,p=curve.getPointAt(u),radius=0.018*(1-u)+0.004;
      p.y-=0.035*(1-u);p.x+=sn*side*radius;p.z-=cs*side*radius;
      const g=new THREE.TorusGeometry(radius,radius*0.3,6,10);g.rotateX(Math.PI/2);g.translate(p.x,p.y,p.z);parts.push(tint(g,0xd2b6a0));
    }
  }
  for(const s of [-1,1]){
    parts.push(ellipsoid([s*0.18,0.13,0.075],[0.058,0.063,0.052],0xbd8659,detail));
    parts.push(ellipsoid([s*0.2,0.14,0.108],[0.041,0.014,0.025],0x162427,detail));
  }
  return parts;
}

function jelly(detail) {
  const parts=[skin(detail,detail*2,(u,v)=>{
    const a=u*Math.PI*0.49,r=Math.sin(a)*0.39;return [Math.cos(v*TAU)*r,Math.cos(a)*0.28,Math.sin(v*TAU)*r];
  },(u,v)=>new THREE.Color(0xb6d0d3).lerp(new THREE.Color(0x977baa),u*0.3+Math.sin(v*8*TAU)*0.06))];
  for(let i=0;i<32;i++){
    const a=i*TAU/32,c=Math.cos(a),s=Math.sin(a);
    parts.push(taperedArm([[c*0.38,0.012,s*0.38],[c*0.4,-0.22,s*0.4],[c*0.36,-0.48,s*0.36],[c*0.28,-0.68,s*0.32]],0.005,0xbc9fbd,detail));
  }
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2;
    parts.push(skin(detail,12,(u,v)=>{
      const r=0.09+Math.sin(u*15+v*TAU)*0.036;
      return [Math.cos(a)*r+Math.sin(a)*(v-0.5)*0.11,-u*0.75,Math.sin(a)*r+Math.cos(a)*(v-0.5)*0.11];
    },()=>0xc2a4c1));
  }
  return parts;
}

function crab(detail) {
  const parts=[ellipsoid([0,0.085,0],[0.27,0.12,0.21],0x9f5e42,detail*2)];
  for(const s of [-1,1]){
    for(let i=0;i<4;i++){
      const z=-0.15+i*0.09,x=s*(0.42+Math.sin(i)*0.06);
      parts.push(taperedArm([[s*0.17,0.07,z],[x,0.12,z-0.07],[x+s*0.12,-0.07,z-0.16]],0.024,0xbb7950,detail));
    }
    parts.push(taperedArm([[s*0.17,0.09,0.14],[s*0.34,0.12,0.26],[s*0.39,0.16,0.43]],0.039,0xb7734a,detail));
    parts.push(ellipsoid([s*0.35,0.17,0.44],[0.092,0.064,0.09],0xc28654,detail));
    for(const p of [-1,1])parts.push(taperedArm([[s*0.35+p*0.055,0.17,0.46],[s*0.35+p*0.06,0.19,0.56],[s*0.35+p*0.02,0.2,0.62]],0.028,0xd4a171,detail));
    parts.push(tube([[s*0.095,0.14,0.16],[s*0.115,0.22,0.21]],0.014,0x9b6b48,12,8));
    parts.push(ellipsoid([s*0.115,0.22,0.21],[0.025,0.025,0.025],0x172424,detail));
  }
  return parts;
}

function mussel(detail) {
  const parts=[];
  for(const side of [-1,1])parts.push(skin(detail*2,detail,(u,v)=>{
    const a=u*TAU,r=Math.sin(v*Math.PI*0.98+0.01),ridge=1+Math.sin(v*120)*0.012;
    return [Math.cos(a)*r*0.35*(0.86+Math.sin(a)*0.12),Math.sin(a)*r*0.2+0.2,side*Math.cos(v*Math.PI/2)*0.1*ridge];
  },(u,v)=>new THREE.Color(0x514f32).lerp(new THREE.Color(0xb0a56c),Math.pow(v,4)).multiplyScalar(0.82+Math.sin(v*120)*0.08)));
  parts.push(tube([[0.24,0.19,0],[0.32,0.22,0],[0.36,0.24,0]],0.021,0xb6a68e,detail,10));return parts;
}

function plant(kind,detail) {
  const parts=[];
  if(kind==="fungus"){
    for(let i=0;i<5;i++){
      const x=Math.sin(i*2.4)*0.25,z=Math.cos(i*2.4)*0.2,h=0.3+i*0.085;
      parts.push(taperedArm([[x,0,z],[x+0.02,h*0.5,z],[x,h,z]],0.025,0xcdbf9d,detail));
      parts.push(skin(detail,detail*2,(u,v)=>{const r=(0.02+u*0.98)*(0.13+i*0.015);return[x+Math.cos(v*TAU)*r,h+Math.cos(u*Math.PI/2)*0.085,z+Math.sin(v*TAU)*r];},(u)=>new THREE.Color(0x95734f).lerp(new THREE.Color(0xd0bf8e),u*0.5)));
      for(let g=0;g<30;g++){const a=g*TAU/30;parts.push(tube([[x,h,z],[x+Math.cos(a)*0.08,h+0.015,z+Math.sin(a)*0.08],[x+Math.cos(a)*(0.13+i*0.015),h,z+Math.sin(a)*(0.13+i*0.015)]],0.0016,0xddd3b3,8,4));}
    }
  } else if(kind==="coral"){
    for(let i=0;i<12;i++){
      const a=i*2.4,x=Math.cos(a)*0.32,z=Math.sin(a)*0.32,h=0.4+(i%4)*0.11;
      parts.push(taperedArm([[0,0,0],[x*0.5,h*0.4,z*0.5],[x,h,z]],0.055,0xbc967e,detail));
      for(let j=0;j<3;j++)parts.push(taperedArm([[x*0.7,h*0.65,z*0.7],[x+(j-1)*0.13,h*0.9,z+0.05],[x+(j-1)*0.18,h+0.18,z+0.09]],0.027,0xdab89a,detail));
    }
  } else if(kind==='kelp'){
    for(let i=0;i<14;i++){
      const a=i*2.4,dx=Math.cos(a),dz=Math.sin(a);
      parts.push(taperedArm([[0,0.06,0],[dx*0.06,0.018,dz*0.06],[dx*0.15,0.006,dz*0.15]],0.009,0x706442,18));
    }
    for(let i=0;i<6;i++){
      const a=i*2.4,dx=Math.cos(a),dz=Math.sin(a),height=0.8+(i%3)*0.19;
      const curve=new THREE.CatmullRomCurve3([[0,0.035,0],[dx*0.12,height*0.4,dz*0.12],[dx*0.32,height,dz*0.32]].map(vec));
      parts.push(tube(curve.points.map(p=>p.toArray()),0.006,0x837743,detail,8));
      for(let j=0;j<9;j++){
        const p=curve.getPoint(0.13+j*0.088),angle=a+j*2.4,direction=new THREE.Vector3(Math.cos(angle),0.26,Math.sin(angle));
        const across=new THREE.Vector3(-direction.z,0,direction.x),length=0.24+(j%4)*0.04;
        const bladder=p.clone().addScaledVector(direction,0.018);
        parts.push(ellipsoid(bladder.toArray(),[0.015,0.024,0.015],0x8b8047,Math.max(12,detail/2)));
        const root=p.clone().addScaledVector(direction,0.035);
        parts.push(skin(Math.max(28,detail),12,(u,v)=>{
          const width=0.045*Math.pow(Math.sin(u*Math.PI),0.75)*(2*v-1);
          const blade=root.clone().addScaledVector(direction,u*length).addScaledVector(across,width);
          blade.y+=0.095*Math.sin(u*Math.PI*0.85)+Math.sin(u*19+j)*Math.abs(width)*0.35;
          blade.z+=Math.sin(u*8+i)*u*u*0.025;
          return blade.toArray();
        },(u,v)=>new THREE.Color(0x887c35).multiplyScalar(0.84+u*0.17+Math.abs(v-0.5)*0.2)));
      }
    }
  } else {
    for(let i=0;i<9;i++){
      const a=i*2.4,dx=Math.cos(a),dz=Math.sin(a),h=0.55;
      const curve=new THREE.CatmullRomCurve3([[0,0,0],[dx*0.16,h*0.48,dz*0.16],[dx*0.48,h*0.9,dz*0.48]].map(vec));
      parts.push(tube(curve.points.map(p=>p.toArray()),0.007,0x58753d,detail,6));
      for(let j=1;j<14;j++)for(const side of [-1,1]){
        const p=curve.getPoint(j/14),length=(1-j/15)*0.16;
        parts.push(skin(10,8,(u,v)=>{
          const along=u*length,width=Math.sin(u*Math.PI)*0.017*(v-0.5)*2;
          return [p.x+side*dz*along+dx*width,p.y+along*0.4+Math.sin(u*9)*width*0.8,p.z-side*dx*along+dz*width];
        },(u,v)=>new THREE.Color(0x386b39).multiplyScalar(0.84+Math.abs(v-0.5)*0.35)));
      }
    }
  }
  return parts;
}

function bat(detail) {
  const parts=[ellipsoid([0,0,0],[0.095,0.12,0.06],0x625044,detail),ellipsoid([0,0.14,0],[0.07,0.067,0.045],0x705b49,detail)];
  for(const s of [-1,1]){
    for(let i=0;i<4;i++){
      const end=[s*(0.66-i*0.1),0.06-i*0.08,-0.06-i*0.045];
      fin([s*0.065,0.05,0],[s*0.36,0.18,0],end,0x866655,parts,5);
      parts.push(tube([[s*0.06,0.07,0],[s*0.36,0.18,0],end],0.006,0xb79a78,detail,6));
    }
    parts.push(ellipsoid([s*0.055,0.21,0],[0.028,0.077,0.012],0x9c7b66,detail));
    parts.push(ellipsoid([s*0.033,0.15,0.039],[0.008,0.009,0.005],0x172420,detail));
  }
  return parts;
}

export function createOrganismGeometry(kind,quality="ultra",variant=0) {
  if(!ORGANISM_KINDS.includes(kind))throw new Error(`Unknown organism anatomy: ${kind}`);
  if (BOTANICAL_KINDS.includes(kind)) return createBotanicalGeometry(kind, quality, variant);
  const detail=organismDetailChords(quality);
  let parts;
  if (kind === "ungulate") parts = ungulateAnatomy(detail,variant);
  else if (["canid","feline","bear"].includes(kind)) parts = carnivoreAnatomy(detail,kind==="canid"?0:kind==="feline"?1:2,{mane:kind==="feline" && variant===2});
  else if (["bird","raptor","penguin"].includes(kind)) parts = bipedAnatomy(detail,kind==="bird"?variant:kind==="raptor"?1:2);
  else if (["elephant","giraffe","bovine"].includes(kind)) parts = pachydermAnatomy(detail,kind==="elephant"?(variant===1?3:0):kind==="giraffe"?1:2);
  else if (["boar","marsupial","small-mammal"].includes(kind)) parts = smallFaunaAnatomy(detail,kind==="boar"?1:kind==="marsupial"?0:2);
  else if (kind === "human") parts = humanAnatomy(detail,variant);
  else if (kind === "semi-aquatic") parts = semiAquaticAnatomy(detail,variant);
  else if (kind.startsWith("fish-")) parts = fish(kind,detail,variant);
  else if (["red-fox", "river-otter", "european-badger"].includes(kind)) parts = smallCarnivore(detail, kind);
  else if (["duck", "wader", "ratite"].includes(kind)) parts = regionalBird(kind, detail);
  else if (kind === "platypus") parts = platypusAnatomy(detail);
  else if (["squirrel", "red-panda", "rhino", "tapir", "hedgehog", "armadillo", "camelid"].includes(kind)) parts = regionalMammal(kind, detail);
  else if (kind === "ray") parts = ray(detail);
  else if (kind === "octopus") parts = octopus(detail);
  else if (kind === "jelly") parts = jelly(detail);
  else if (kind === "crab") parts = crab(detail);
  else if (kind === "mussel") parts = mussel(detail);
  else if (kind === "bat") parts = bat(detail);
  else parts = plant(kind,detail);
  const geometry=mergeGeometries(parts);for(const part of parts)part.dispose();
  geometry.computeBoundingBox();geometry.computeBoundingSphere();
  geometry.userData.anatomy={kind,quality,parts:parts.length,variant,representation:"procedural anatomical morphotype, not a scanned specimen"};
  return geometry;
}

export function createOrganismMaterial(kind) {
  if (BOTANICAL_KINDS.includes(kind)) return createBotanicalMaterial();
  const fishSurface=kind.startsWith("fish-");
  const furSurface=["squirrel","red-panda","camelid","red-fox","river-otter","european-badger","platypus"].includes(kind);
  const material=new THREE.MeshPhysicalMaterial({color:0xffffff,vertexColors:true,side:THREE.DoubleSide,
    roughness:fishSurface?0.40:["mussel","crab"].includes(kind)?0.38:0.69,metalness:0,
    clearcoat:fishSurface?0.32:0.06,clearcoatRoughness:0.35,
    emissive:0x34433e,emissiveIntensity:0.025});
  const time={value:0};material.userData.organismTime=time;
  material.customProgramCacheKey=()=>`organism-motion-${kind}`;
  material.onBeforeCompile=shader=>{
    shader.uniforms.organismTime=time;
    shader.vertexShader=shader.vertexShader.replace("#include <common>","#include <common>\nuniform float organismTime;varying vec3 anatomyPoint;");
    const motion=kind.startsWith("fish-")?"transformed.z+=sin(organismTime*4.0+position.x*7.0)*0.027*(1.0-smoothstep(-0.6,0.25,position.x));"
      :kind==="ray"?"transformed.y+=sin(organismTime*2.3+abs(position.z)*6.0)*position.z*position.z*0.045;"
      :kind==="jelly"?"transformed.xz*=1.0+sin(organismTime*2.0)*0.035;transformed.y+=sin(organismTime*2.0+position.y*7.0)*0.016;"
      :kind==="octopus"?"transformed.y+=sin(organismTime*1.4+position.x*5.0+position.z*4.0)*0.018*(1.0-smoothstep(0.02,0.15,position.y));"
      :kind==="bat"?"transformed.z+=sin(organismTime*4.0)*abs(position.x)*0.12;"
      :["kelp","fern","seagrass"].includes(kind)?"transformed.x+=sin(organismTime*0.8+position.y*3.0)*position.y*0.025;":"";
    shader.vertexShader=shader.vertexShader.replace("#include <begin_vertex>",`#include <begin_vertex>\nanatomyPoint=position;${motion}`);
    shader.fragmentShader=shader.fragmentShader.replace("#include <common>",`#include <common>
      varying vec3 anatomyPoint;
      float tissueHash(vec3 p){p=fract(p*0.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
      float tissueNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(mix(tissueHash(i),tissueHash(i+vec3(1,0,0)),f.x),mix(tissueHash(i+vec3(0,1,0)),tissueHash(i+vec3(1,1,0)),f.x),f.y),mix(mix(tissueHash(i+vec3(0,0,1)),tissueHash(i+vec3(1,0,1)),f.x),mix(tissueHash(i+vec3(0,1,1)),tissueHash(i+1.0),f.x),f.y),f.z);}
    `).replace("#include <color_fragment>",`#include <color_fragment>
      float footprint=max(length(dFdx(anatomyPoint)),length(dFdy(anatomyPoint)));
      float mottling=tissueNoise(anatomyPoint*18.0);
      float micro=mix(0.5,tissueNoise(anatomyPoint*190.0),1.0-smoothstep(0.001,0.008,footprint));
      diffuseColor.rgb*=0.73+mottling*0.36+(micro-0.5)*0.12;
      ${furSurface?`
        vec3 strand=vec3(anatomyPoint.x*38.0,anatomyPoint.y*211.0,anatomyPoint.z*183.0);
        float strandFade=(1.0-smoothstep(0.0016,0.010,footprint))${kind==="platypus"?"*(1.0-smoothstep(0.55,0.63,anatomyPoint.x))":""};
        diffuseColor.rgb*=1.0+(tissueNoise(strand)-0.5)*0.24*strandFade;
      `:""}
      ${fishSurface?`
        float row=atan(anatomyPoint.z,anatomyPoint.y+0.0001)*5.0;
        vec2 scaleCell=fract(vec2(anatomyPoint.x*42.0+mod(floor(row),2.0)*0.5,row))-0.5;
        float scaleEdge=smoothstep(0.35,0.52,length(scaleCell*vec2(1.0,0.78)));
        float scaleFade=(1.0-smoothstep(0.003,0.012,footprint))*smoothstep(-0.55,-0.45,anatomyPoint.x)*
          (1.0-smoothstep(0.28,0.43,anatomyPoint.x));
        diffuseColor.rgb*=1.0-0.12*scaleEdge*scaleFade;
      `:""}
      ${kind==="octopus"?"diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.45,1.32,1.1),smoothstep(0.55,0.8,mottling)*0.6);":""}
    `);
    if (kind==="platypus") shader.fragmentShader=shader.fragmentShader.replace("#include <roughnessmap_fragment>",
      "#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,0.40,smoothstep(0.55,0.63,anatomyPoint.x));");
  };
  return material;
}
