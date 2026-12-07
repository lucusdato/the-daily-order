import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function seededRand(seed: number): () => number {
  let s = (seed | 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) | 0;
    return ((s >>> 0) % 10000) / 10000;
  };
}

/**
 * Paints warm-top / cool-bottom vertical gradient + base AO directly into vertex colors.
 * Keeps shadowed lower surfaces grounded in cool Mediterranean tones instead of flat black.
 */
export function paintVinylGradient<T extends THREE.BufferGeometry>(
  geo: T,
  topHex = 0xfff8e2,
  midHex = 0xffffff,
  botHex = 0x8ea6c2,
  aoPower = 1.15,
): T {
  geo.computeBoundingBox();
  const box = geo.boundingBox;
  const pos = geo.getAttribute('position');
  if (!box || !pos) return geo;

  const minY = box.min.y;
  const spanY = Math.max(0.0001, box.max.y - minY);

  const cTop = new THREE.Color(topHex);
  const cMid = new THREE.Color(midHex);
  const cBot = new THREE.Color(botHex);
  const tmp = new THREE.Color();

  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const tRaw = clamp((pos.getY(i) - minY) / spanY, 0, 1);
    const t = Math.pow(tRaw, aoPower);
    if (t < 0.48) {
      tmp.copy(cBot).lerp(cMid, t / 0.48);
    } else {
      tmp.copy(cMid).lerp(cTop, (t - 0.48) / 0.52);
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/** Guarantees any geometry used with a vertexColors material has a valid vinyl gradient. */
export function ensureVinylColors<T extends THREE.BufferGeometry>(geo: T): T {
  if (!geo.getAttribute('color')) {
    paintVinylGradient(geo);
  }
  return geo;
}

export function createRoundedBox(
  w: number,
  h: number,
  d: number,
  radius = 0.08,
  segments = 3,
  topHex = 0xfff8e2,
  midHex = 0xffffff,
  botHex = 0x8ea6c2,
): RoundedBoxGeometry {
  const safeR = Math.min(radius, w * 0.42, h * 0.42, d * 0.42);
  const geo = new RoundedBoxGeometry(w, h, d, segments, safeR);
  return paintVinylGradient(geo, topHex, midHex, botHex);
}

export function createSculptedLathe(
  points: Array<[number, number]>,
  segments = 16,
  topHex = 0xfff8e2,
  midHex = 0xffffff,
  botHex = 0x8ea6c2,
): THREE.LatheGeometry {
  const vecs = points.map(([r, y]) => new THREE.Vector2(Math.max(0.0001, r), y));
  const geo = new THREE.LatheGeometry(vecs, segments);
  geo.computeVertexNormals();
  return paintVinylGradient(geo, topHex, midHex, botHex);
}

/** Curved cylindrical-arc Roman Scutum tower shield with beveled thickness. */
export function createCurvedShieldGeo(
  radius = 0.42,
  height = 0.72,
  arc = Math.PI * 0.42,
  thickness = 0.055,
): THREE.BufferGeometry {
  const outerR = radius;
  const innerR = Math.max(0.08, radius - thickness);
  const shape = new THREE.Shape();
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    const a = -arc * 0.5 + (i / steps) * arc;
    const px = Math.sin(a) * outerR;
    const py = Math.cos(a) * outerR;
    if (i === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
  }
  for (let i = steps; i >= 0; i--) {
    const a = -arc * 0.5 + (i / steps) * arc;
    shape.lineTo(Math.sin(a) * innerR, Math.cos(a) * innerR);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geo.center();
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return paintVinylGradient(geo, 0xfff5d4, 0xffffff, 0x8a9eb8);
}

/** Sweeping beveled fan crest for Roman Galea helmets. */
export function createHelmetCrestGeo(
  outerR = 0.34,
  innerR = 0.19,
  thickness = 0.075,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const startA = -Math.PI * 0.12;
  const endA = Math.PI * 1.05;
  const segs = 14;
  for (let i = 0; i <= segs; i++) {
    const a = startA + (i / segs) * (endA - startA);
    const px = Math.cos(a) * outerR;
    const py = Math.sin(a) * outerR;
    if (i === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
  }
  for (let i = segs; i >= 0; i--) {
    const a = startA + (i / segs) * (endA - startA);
    shape.lineTo(Math.cos(a) * innerR, Math.sin(a) * innerR);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.018,
    bevelSegments: 2,
  });
  geo.center();
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return paintVinylGradient(geo, 0xffd2cc, 0xffffff, 0x9b6670);
}

/** Tapered organic TubeGeometry along a smooth 3D spline (tusks, trunks, horns). */
export function createTaperedSplineGeo(
  pts: Array<[number, number, number]>,
  rStart: number,
  rEnd: number,
  tubularSegs = 16,
  radialSegs = 9,
  topHex = 0xfff8e2,
  midHex = 0xffffff,
  botHex = 0x8ea6c2,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const geo = new THREE.TubeGeometry(curve, tubularSegs, 1, radialSegs, false);
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  const cPt = new THREE.Vector3();
  const vPt = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const u = clamp(uv.getX(i), 0, 1);
    curve.getPointAt(u, cPt);
    vPt.fromBufferAttribute(pos, i);
    const r = rStart + (rEnd - rStart) * u;
    vPt.sub(cPt).multiplyScalar(r).add(cPt);
    pos.setXYZ(i, vPt.x, vPt.y, vPt.z);
  }
  geo.computeVertexNormals();
  return paintVinylGradient(geo, topHex, midHex, botHex);
}

/** Injects Clash-of-Clans grazing Fresnel rim + cool Mediterranean shadow bounce lift. */
export function applyClashVinylShader(
  mat: THREE.MeshStandardMaterial,
  rimStrength = 0.24,
  shadowLift = 0.14,
): THREE.MeshStandardMaterial {
  mat.customProgramCacheKey = () => `clash-vinyl-v1-${rimStrength.toFixed(2)}-${shadowLift.toFixed(2)}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uClashRim = { value: rimStrength };
    shader.uniforms.uShadowLift = { value: shadowLift };
    shader.fragmentShader =
      `uniform float uClashRim;\nuniform float uShadowLift;\n` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      vec3 clashWNormal = transformNormalByInverseViewMatrix( geometryNormal, viewMatrix );
      float clashTopMask = smoothstep( -0.35, 0.78, clashWNormal.y );
      float clashFresnel = pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 2.65 );
      outgoingLight += clashFresnel * clashTopMask * uClashRim * vec3( 1.0, 0.94, 0.78 );
      float clashCoolMask = 1.0 - smoothstep( -0.15, 0.68, clashWNormal.y );
      outgoingLight += diffuseColor.rgb * clashCoolMask * uShadowLift * vec3( 0.28, 0.62, 0.88 );
      #include <opaque_fragment>
      `,
    );
  };
  return mat;
}

export function clashVinylMat(
  color: number,
  opts?: {
    metalness?: number;
    roughness?: number;
    vertexColors?: boolean;
    rimStrength?: number;
    shadowLift?: number;
    map?: THREE.Texture;
    bumpMap?: THREE.Texture;
    bumpScale?: number;
  },
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color,
    metalness: opts?.metalness ?? 0.04,
    roughness: opts?.roughness ?? 0.58,
    vertexColors: opts?.vertexColors ?? true,
    map: opts?.map ?? null,
    bumpMap: opts?.bumpMap ?? null,
    bumpScale: opts?.bumpScale ?? 0.05,
  });
  return applyClashVinylShader(mat, opts?.rimStrength ?? 0.22, opts?.shadowLift ?? 0.14);
}

export function clashMetalMat(
  color: number,
  opts?: {
    roughness?: number;
    vertexColors?: boolean;
    rimStrength?: number;
  },
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color,
    metalness: 0.62,
    roughness: opts?.roughness ?? 0.24,
    vertexColors: opts?.vertexColors ?? true,
  });
  return applyClashVinylShader(mat, opts?.rimStrength ?? 0.34, 0.1);
}

/** Displace icosahedron smoothly to avoid raw geometric faceted sphere look on trees & rocks. */
function sculptOrganicBlob(radius: number, seed: number, squashY = 0.82, topHex = 0xfff6c8, botHex = 0x356946): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 2);
  const pos = geo.getAttribute('position');
  const p0 = (seed % 17) * 0.7;
  const p1 = (seed % 23) * 0.9;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const lump =
      1 +
      0.11 * Math.sin(vx * 4.5 + p0) * Math.cos(vz * 4.2 + p1) +
      0.07 * Math.cos(vy * 5.2 - p0);
    pos.setXYZ(i, vx * lump, vy * squashY * (0.94 + lump * 0.06), vz * lump);
  }
  geo.computeVertexNormals();
  return paintVinylGradient(geo, topHex, 0xffffff, botHex, 1.1);
}

let cachedAoDiscTex: THREE.CanvasTexture | null = null;
export function getPropAoDiscTexture(): THREE.CanvasTexture {
  if (cachedAoDiscTex) return cachedAoDiscTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 12, 64, 64, 62);
  g.addColorStop(0, 'rgba(14, 34, 24, 0.54)');
  g.addColorStop(0.6, 'rgba(16, 40, 28, 0.22)');
  g.addColorStop(1, 'rgba(16, 40, 28, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedAoDiscTex = tex;
  return tex;
}

export function createPropAoDisc(radius: number): THREE.Mesh {
  const g = new THREE.PlaneGeometry(radius * 2, radius * 2);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.MeshBasicMaterial({
    map: getPropAoDiscTexture(),
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.position.y = 0.02;
  return mesh;
}

/** Puffed multi-lobe sculpted Clash Mediterranean Olive / Oak Tree. Zero lollipop spheres! */
export function buildClashOliveTree(scale = 1, seed = 1): THREE.Group {
  const rand = seededRand(seed * 313);
  const grp = new THREE.Group();
  grp.scale.setScalar(scale);

  grp.add(createPropAoDisc(1.25));

  const trunkMat = clashVinylMat(0x7c4f2b, { roughness: 0.78 });
  const trunkGeo = createSculptedLathe(
    [
      [0.34, 0.0],
      [0.22, 0.22],
      [0.16, 0.55],
      [0.19, 0.88],
      [0.11, 1.15],
    ],
    10,
    0xffe6c2,
    0xffffff,
    0x4e372e,
  );
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  trunk.rotation.z = (rand() - 0.5) * 0.14;
  grp.add(trunk);

  const leafMain = clashVinylMat(0x6bb842, { roughness: 0.62, rimStrength: 0.2 });
  const leafSun = clashVinylMat(0x8cd14f, { roughness: 0.58, rimStrength: 0.26 });

  const puffs: Array<[number, number, number, number, boolean]> = [
    [0, 1.38, 0, 0.62, true],
    [-0.42, 1.16, 0.24, 0.48, false],
    [0.44, 1.18, 0.18, 0.46, true],
    [0.08, 1.14, 0.42, 0.44, false],
    [-0.22, 1.2, -0.38, 0.45, false],
    [0.28, 1.22, -0.34, 0.43, false],
    [-0.14, 1.54, 0.12, 0.42, true],
  ];
  for (let i = 0; i < puffs.length; i++) {
    const [px, py, pz, r, bright] = puffs[i];
    const puffGeo = sculptOrganicBlob(
      r * (0.94 + rand() * 0.12),
      seed * 19 + i,
      0.74,
      0xfff8c8,
      0x2f633e,
    );
    const mesh = new THREE.Mesh(puffGeo, bright ? leafSun : leafMain);
    mesh.position.set(px, py, pz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    grp.add(mesh);
  }
  return grp;
}

/** Layered Tiered Mediterranean Umbrella Pine — sculpted scalloped parasol pads. */
export function buildClashUmbrellaPine(scale = 1, seed = 2): THREE.Group {
  const rand = seededRand(seed * 197);
  const grp = new THREE.Group();
  grp.scale.setScalar(scale);

  grp.add(createPropAoDisc(1.32));

  const trunkMat = clashVinylMat(0x804f2a, { roughness: 0.78 });
  const trunkGeo = createTaperedSplineGeo(
    [
      [0, 0, 0],
      [(rand() - 0.5) * 0.18, 0.52, (rand() - 0.5) * 0.12],
      [(rand() - 0.5) * 0.16, 1.18, 0.04],
    ],
    0.25,
    0.11,
    10,
    8,
    0xffe6c2,
    0xffffff,
    0x4e372e,
  );
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  grp.add(trunk);

  const canopyMat = clashVinylMat(0x57a638, { roughness: 0.62, rimStrength: 0.22 });
  const canopyBright = clashVinylMat(0x7ac748, { roughness: 0.58, rimStrength: 0.26 });

  const pads: Array<[number, number, number, number, number]> = [
    [-0.18, 1.16, 0.12, 0.88, 0.44],
    [0.24, 1.32, -0.14, 0.72, 0.38],
    [-0.04, 1.54, 0.06, 0.62, 0.34],
  ];
  for (let i = 0; i < pads.length; i++) {
    const [px, py, pz, r, h] = pads[i];
    const padGeo = createSculptedLathe(
      [
        [0.01, 0],
        [r * 0.72, h * 0.12],
        [r * 1.0, h * 0.42],
        [r * 0.92, h * 0.72],
        [r * 0.52, h * 0.96],
        [0.01, h],
      ],
      12,
      0xfff6c4,
      0xffffff,
      0x2c613e,
    );
    const pad = new THREE.Mesh(padGeo, i > 0 ? canopyBright : canopyMat);
    pad.position.set(px, py, pz);
    pad.castShadow = true;
    pad.receiveShadow = true;
    grp.add(pad);
  }
  return grp;
}

/** Fluted Sculpted Italian Cypress — 4-tier undulating teardrop silhouette, zero raw cones! */
export function buildClashCypress(scale = 1, seed = 3): THREE.Group {
  const grp = new THREE.Group();
  grp.scale.setScalar(scale);

  grp.add(createPropAoDisc(0.88));

  const trunkMat = clashVinylMat(0x6e4324, { roughness: 0.8 });
  const trunk = new THREE.Mesh(
    createSculptedLathe(
      [
        [0.24, 0],
        [0.14, 0.32],
        [0.1, 0.6],
      ],
      8,
    ),
    trunkMat,
  );
  trunk.castShadow = true;
  grp.add(trunk);

  const foliageMat = clashVinylMat(0x3a8034, { roughness: 0.64, rimStrength: 0.22 });
  const profile: Array<[number, number]> = [
    [0.01, 0.36],
    [0.54, 0.54],
    [0.58, 0.88],
    [0.44, 1.12],
    [0.50, 1.32],
    [0.36, 1.66],
    [0.40, 1.84],
    [0.24, 2.22],
    [0.26, 2.36],
    [0.08, 2.68],
    [0.01, 2.76],
  ];
  const crownGeo = createSculptedLathe(profile, 12, 0xdcf79e, 0xffffff, 0x1e4c3c);
  // Subtle gentle organic twist per tree seed
  const pos = crownGeo.getAttribute('position');
  const pOffset = (seed % 11) * 0.5;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    const flute = 1 + 0.08 * Math.sin(ang * 5 + y * 2.2 + pOffset);
    pos.setXYZ(i, x * flute, y, z * flute);
  }
  crownGeo.computeVertexNormals();
  const crown = new THREE.Mesh(crownGeo, foliageMat);
  crown.castShadow = true;
  crown.receiveShadow = true;
  grp.add(crown);
  return grp;
}

/** Organic sculpted sunlit Mediterranean limestone boulder with mossy shadow crevices. */
export function buildMossyBoulder(scale = 1, seed = 4): THREE.Mesh {
  const geo = sculptOrganicBlob(0.46, seed * 41, 0.68, 0xfcf2da, 0x4b6e4e);
  const mat = clashVinylMat(0xc5b899, { roughness: 0.82, rimStrength: 0.14 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.scale.setScalar(scale);
  mesh.rotation.y = (seed * 1.1) % (Math.PI * 2);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Low sculpted 3-puff Mediterranean olive bush cluster to ground knolls and hillside transitions. */
export function buildClashShrubCluster(scale = 1, seed = 5): THREE.Group {
  const grp = new THREE.Group();
  grp.scale.setScalar(scale);
  grp.add(createPropAoDisc(0.72));

  const mainMat = clashVinylMat(0x5ba83a, { roughness: 0.64, rimStrength: 0.22 });
  const brightMat = clashVinylMat(0x7cc74a, { roughness: 0.58, rimStrength: 0.26 });
  const puffs: Array<[number, number, number, number, boolean]> = [
    [0, 0.28, 0, 0.34, true],
    [-0.24, 0.21, 0.14, 0.25, false],
    [0.25, 0.22, -0.08, 0.26, true],
  ];
  for (let i = 0; i < puffs.length; i++) {
    const [px, py, pz, r, bright] = puffs[i];
    const geo = sculptOrganicBlob(r, seed * 31 + i, 0.72, 0xf6f8be, 0x2c5d3a);
    const mesh = new THREE.Mesh(geo, bright ? brightMat : mainMat);
    mesh.position.set(px, py, pz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    grp.add(mesh);
  }
  return grp;
}

let cachedLightCrackTex: THREE.CanvasTexture | null = null;
let cachedHeavyCrackTex: THREE.CanvasTexture | null = null;
export function getCrackDecalTexture(heavy: boolean): THREE.CanvasTexture {
  if (heavy && cachedHeavyCrackTex) return cachedHeavyCrackTex;
  if (!heavy && cachedLightCrackTex) return cachedLightCrackTex;

  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const rand = seededRand(heavy ? 918 : 412);

  const drawFissure = (pts: Array<[number, number]>, width: number) => {
    // Sunlit stone chip rim along crack edge
    ctx.strokeStyle = 'rgba(255, 248, 224, 0.34)';
    ctx.lineWidth = width + 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x + 1.5, y + 1.2) : ctx.lineTo(x + 1.5, y + 1.2)));
    ctx.stroke();

    // Deep masonry fissure core
    ctx.strokeStyle = 'rgba(24, 28, 38, 0.88)';
    ctx.lineWidth = width;
    ctx.beginPath();
    pts.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
  };

  drawFissure(
    [
      [48, 16],
      [62, 38],
      [54, 62],
      [70, 88],
      [64, 112],
    ],
    heavy ? 4.4 : 3.4,
  );
  drawFissure(
    [
      [62, 38],
      [82, 46],
      [94, 34],
    ],
    heavy ? 3.2 : 2.3,
  );
  drawFissure(
    [
      [54, 62],
      [34, 72],
      [22, 88],
    ],
    heavy ? 3.0 : 2.1,
  );
  if (heavy) {
    drawFissure(
      [
        [70, 88],
        [94, 96],
        [108, 112],
      ],
      3.0,
    );
    drawFissure(
      [
        [62, 38],
        [44, 28],
        [28, 18],
      ],
      2.4,
    );
  }

  for (let i = 0; i < (heavy ? 12 : 6); i++) {
    ctx.fillStyle = rand() > 0.45 ? 'rgba(26, 30, 40, 0.72)' : 'rgba(245, 232, 200, 0.42)';
    const cx = 30 + rand() * 68;
    const cy = 22 + rand() * 84;
    ctx.fillRect(cx, cy, 2.5 + rand() * 2.5, 2 + rand() * 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (heavy) cachedHeavyCrackTex = tex;
  else cachedLightCrackTex = tex;
  return tex;
}

let cachedChargeStreakTex: THREE.CanvasTexture | null = null;
export function getChargeStreakTexture(): THREE.CanvasTexture {
  if (cachedChargeStreakTex) return cachedChargeStreakTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const drawStreak = (x: number, w: number, topY: number, botY: number) => {
    const g = ctx.createLinearGradient(0, topY, 0, botY);
    g.addColorStop(0, 'rgba(255, 250, 210, 0.92)');
    g.addColorStop(0.45, 'rgba(255, 220, 96, 0.65)');
    g.addColorStop(1, 'rgba(255, 200, 60, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.5, topY + 12);
    ctx.quadraticCurveTo(x, topY - 4, x + w * 0.5, topY + 12);
    ctx.lineTo(x + w * 0.14, botY);
    ctx.lineTo(x - w * 0.14, botY);
    ctx.closePath();
    ctx.fill();
  };

  drawStreak(64, 34, 14, 244);
  drawStreak(30, 18, 36, 224);
  drawStreak(98, 18, 36, 224);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedChargeStreakTex = tex;
  return tex;
}

// ---------- Cached Painted 2D Flash-Style VFX Sprite Textures ----------

let cachedSlashTex: THREE.CanvasTexture | null = null;
export function getCrescentSlashTexture(): THREE.CanvasTexture {
  if (cachedSlashTex) return cachedSlashTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const cx = 128;
  const cy = 128;

  // Wide tapered crescent sword smear arc
  const grad = ctx.createRadialGradient(cx, cy, 42, cx, cy, 118);
  grad.addColorStop(0, 'rgba(255, 224, 102, 0)');
  grad.addColorStop(0.45, 'rgba(255, 212, 86, 0.85)');
  grad.addColorStop(0.75, 'rgba(255, 252, 232, 0.96)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 1)');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 114, -Math.PI * 0.44, Math.PI * 0.44);
  ctx.quadraticCurveTo(cx + 28, cy + 56, cx + Math.cos(-Math.PI * 0.44) * 114, cy + Math.sin(-Math.PI * 0.44) * 114);
  // Crisp crescent cutout curve
  ctx.beginPath();
  const steps = 28;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = -1.25 + t * 2.5;
    const x = cx + Math.cos(a) * 112;
    const y = cy + Math.sin(a) * 112;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  for (let i = steps; i >= 0; i--) {
    const t = i / steps;
    const a = -1.25 + t * 2.5;
    const bulge = Math.sin(t * Math.PI);
    const innerR = 112 - bulge * 54;
    const x = cx + Math.cos(a) * innerR;
    const y = cy + Math.sin(a) * innerR;
    ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();

  // Blazing white razor leading edge line
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.98)';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, 109, -1.18, 1.18);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedSlashTex = tex;
  return tex;
}

let cachedLanceFlashTex: THREE.CanvasTexture | null = null;
export function getLanceFlashTexture(): THREE.CanvasTexture {
  if (cachedLanceFlashTex) return cachedLanceFlashTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(12, 64, 248, 64);
  grad.addColorStop(0, 'rgba(255, 224, 112, 0)');
  grad.addColorStop(0.5, 'rgba(255, 226, 120, 0.86)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 1)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(248, 64);
  ctx.quadraticCurveTo(130, 14, 14, 58);
  ctx.lineTo(54, 64);
  ctx.lineTo(14, 70);
  ctx.quadraticCurveTo(130, 114, 248, 64);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(246, 64);
  ctx.lineTo(84, 52);
  ctx.lineTo(104, 64);
  ctx.lineTo(84, 76);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedLanceFlashTex = tex;
  return tex;
}

let cachedStarburstTex: THREE.CanvasTexture | null = null;
export function getStarburstTexture(): THREE.CanvasTexture {
  if (cachedStarburstTex) return cachedStarburstTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const cx = 128;
  const cy = 128;

  // Soft outer corona
  const glow = ctx.createRadialGradient(cx, cy, 8, cx, cy, 115);
  glow.addColorStop(0, 'rgba(255, 250, 220, 0.95)');
  glow.addColorStop(0.45, 'rgba(255, 198, 72, 0.55)');
  glow.addColorStop(1, 'rgba(255, 160, 40, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 256, 256);

  // Crisp 6-point comic Flash impact star
  const spikes = 6;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = 'rgba(255, 224, 102, 0.9)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i * Math.PI) / spikes - 0.18;
    const r = i % 2 === 0 ? (i % 4 === 0 ? 114 : 88) : 26;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedStarburstTex = tex;
  return tex;
}

let cachedDustPuffTex: THREE.CanvasTexture | null = null;
export function getDustPuffTexture(): THREE.CanvasTexture {
  if (cachedDustPuffTex) return cachedDustPuffTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  // Multi-lobed painterly comic cloud silhouette
  const drawLobe = (x: number, y: number, r: number, gradTop: string, gradBot: string) => {
    const g = ctx.createLinearGradient(0, y - r, 0, y + r);
    g.addColorStop(0, gradTop);
    g.addColorStop(1, gradBot);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };

  drawLobe(46, 68, 28, 'rgba(255, 250, 234, 0.92)', 'rgba(208, 192, 158, 0.85)');
  drawLobe(84, 68, 26, 'rgba(255, 250, 234, 0.92)', 'rgba(208, 192, 158, 0.85)');
  drawLobe(64, 52, 34, 'rgba(255, 253, 242, 0.96)', 'rgba(220, 206, 174, 0.88)');
  drawLobe(64, 74, 30, 'rgba(238, 224, 194, 0.86)', 'rgba(186, 168, 134, 0.72)');

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedDustPuffTex = tex;
  return tex;
}

let cachedSmokePuffTex: THREE.CanvasTexture | null = null;
export function getSmokePuffTexture(): THREE.CanvasTexture {
  if (cachedSmokePuffTex) return cachedSmokePuffTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const lobes: Array<[number, number, number]> = [
    [48, 68, 27],
    [82, 66, 25],
    [64, 50, 32],
    [64, 72, 28],
  ];
  for (const [x, y, r] of lobes) {
    const g = ctx.createRadialGradient(x - 4, y - 6, 4, x, y, r);
    g.addColorStop(0, 'rgba(130, 126, 122, 0.88)');
    g.addColorStop(0.65, 'rgba(72, 74, 82, 0.75)');
    g.addColorStop(1, 'rgba(42, 46, 54, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedSmokePuffTex = tex;
  return tex;
}

let cachedScorchTex: THREE.CanvasTexture | null = null;
export function getScorchCraterTexture(): THREE.CanvasTexture {
  if (cachedScorchTex) return cachedScorchTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const rand = seededRand(2160);

  const grad = ctx.createRadialGradient(128, 128, 16, 128, 128, 122);
  grad.addColorStop(0, 'rgba(18, 16, 14, 0.92)');
  grad.addColorStop(0.45, 'rgba(34, 28, 22, 0.78)');
  grad.addColorStop(0.72, 'rgba(58, 46, 32, 0.38)');
  grad.addColorStop(1, 'rgba(58, 46, 32, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Cracked ember & scorch fissures radiating out
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + (rand() - 0.5) * 0.25;
    const len = 52 + rand() * 48;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(255, 118, 36, 0.55)' : 'rgba(14, 12, 10, 0.75)';
    ctx.lineWidth = 2.5 + rand() * 2;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * 16, 128 + Math.sin(a) * 16);
    ctx.lineTo(
      128 + Math.cos(a + 0.08) * (len * 0.55),
      128 + Math.sin(a + 0.08) * (len * 0.55),
    );
    ctx.lineTo(128 + Math.cos(a) * len, 128 + Math.sin(a) * len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedScorchTex = tex;
  return tex;
}

let cachedTorchTex: THREE.CanvasTexture | null = null;
export function getTorchGlowTexture(): THREE.CanvasTexture {
  if (cachedTorchTex) return cachedTorchTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(255, 232, 138, 0.92)');
  g.addColorStop(0.4, 'rgba(255, 166, 48, 0.45)');
  g.addColorStop(1, 'rgba(255, 120, 24, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedTorchTex = tex;
  return tex;
}
