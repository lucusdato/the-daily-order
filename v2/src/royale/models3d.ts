import * as THREE from 'three';
import type { ArenaDef, ArenaId, CardDef, CardId, CommanderPowerDef, FighterState, Side, TowerState } from './types.ts';
import {
  createRoofStripedMap,
  createShieldEmblemTexture,
  createStoneMasonryMaps,
  createWoodPlankMaps,
  getSoftContactShadowTexture,
} from './textures3d.ts';
import {
  buildMossyBoulder,
  clashMetalMat,
  clashVinylMat,
  createCurvedShieldGeo,
  createHelmetCrestGeo,
  createRoundedBox,
  createSculptedLathe,
  createTaperedSplineGeo,
  ensureVinylColors,
  getChargeStreakTexture,
  getCrackDecalTexture,
  getScorchCraterTexture,
  getTorchGlowTexture,
  paintVinylGradient,
} from './sculpt3d.ts';

export interface FactionPalette {
  primary: number;
  primaryHex: string;
  secondary: number;
  trim: number;
  trimHex: string;
  metal: number;
  stoneLight: number;
  stoneLightHex: string;
  stoneDark: number;
  stoneDarkHex: string;
  wood: number;
  skin: number;
  ring: number;
  plume: number;
}

export function getFactionPalette(arenaId: ArenaId, side: Side): FactionPalette {
  const isPlayer = side === 'player';
  if (arenaId === 'agincourt') {
    return isPlayer
      ? {
          primary: 0xd1332c,
          primaryHex: '#d1332c',
          secondary: 0xf4eee0,
          trim: 0xf5c842,
          trimHex: '#f5c842',
          metal: 0xd4dee8,
          stoneLight: 0xc2bcb0,
          stoneLightHex: '#c2bcb0',
          stoneDark: 0x827c72,
          stoneDarkHex: '#827c72',
          wood: 0x7d4f27,
          skin: 0xf7caa4,
          ring: 0x45aaff,
          plume: 0xffe46b,
        }
      : {
          primary: 0x2663cc,
          primaryHex: '#2663cc',
          secondary: 0x1a3f87,
          trim: 0xffd54f,
          trimHex: '#ffd54f',
          metal: 0xd9e3f0,
          stoneLight: 0xdad5c8,
          stoneLightHex: '#dad5c8',
          stoneDark: 0x948f82,
          stoneDarkHex: '#948f82',
          wood: 0x6b4322,
          skin: 0xf7caa4,
          ring: 0xff5248,
          plume: 0xffdf6b,
        };
  }
  if (arenaId === 'thermopylae') {
    return isPlayer
      ? {
          primary: 0xcc2b24,
          primaryHex: '#cc2b24',
          secondary: 0x871b16,
          trim: 0xf5c542,
          trimHex: '#f5c542',
          metal: 0xe3ac4d,
          stoneLight: 0xefe7d5,
          stoneLightHex: '#efe7d5',
          stoneDark: 0xb8aa8e,
          stoneDarkHex: '#b8aa8e',
          wood: 0x784a24,
          skin: 0xf2bfa0,
          ring: 0x45aaff,
          plume: 0xff3b30,
        }
      : {
          primary: 0x852d96,
          primaryHex: '#852d96',
          secondary: 0x268287,
          trim: 0xf7ca48,
          trimHex: '#f7ca48',
          metal: 0xe3b14b,
          stoneLight: 0xe3ca94,
          stoneLightHex: '#e3ca94',
          stoneDark: 0xab8c54,
          stoneDarkHex: '#ab8c54',
          wood: 0x6b4322,
          skin: 0xe8b288,
          ring: 0xff5248,
          plume: 0x45d6cc,
        };
  }
  return isPlayer
    ? {
        primary: 0x267be8,
        primaryHex: '#267be8',
        secondary: 0x174f9e,
        trim: 0xffd04a,
        trimHex: '#ffd04a',
        metal: 0xdfe9f5,
        stoneLight: 0xeedcb4,
        stoneLightHex: '#eedcb4',
        stoneDark: 0xb09362,
        stoneDarkHex: '#b09362',
        wood: 0x85522c,
        skin: 0xf8c89e,
        ring: 0x45aaff,
        plume: 0x2f7ef5,
      }
    : {
        primary: 0xdd332b,
        primaryHex: '#dd332b',
        secondary: 0x8c1e18,
        trim: 0xffca48,
        trimHex: '#ffca48',
        metal: 0xd8e2ee,
        stoneLight: 0xf2ead6,
        stoneLightHex: '#f2ead6',
        stoneDark: 0xb8a88d,
        stoneDarkHex: '#b8a88d',
        wood: 0x7c4c29,
        skin: 0xf8c89e,
        ring: 0xff5248,
        plume: 0xdc2626,
      };
}

const stoneMapCache = new Map<string, { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture }>();
const shieldMapCache = new Map<string, THREE.CanvasTexture>();
const roofMapCache = new Map<string, THREE.CanvasTexture>();
let woodMapCache: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null = null;

function getStoneMaps(lightHex: string, darkHex: string) {
  const key = `${lightHex}:${darkHex}`;
  let m = stoneMapCache.get(key);
  if (!m) {
    m = createStoneMasonryMaps(lightHex, darkHex);
    stoneMapCache.set(key, m);
  }
  return m;
}

export function getWoodMaps() {
  if (!woodMapCache) woodMapCache = createWoodPlankMaps();
  return woodMapCache;
}

function getShieldMap(primaryHex: string, trimHex: string, arenaId: ArenaId, isPlayer: boolean) {
  const key = `${arenaId}:${isPlayer ? 'p' : 'e'}:${primaryHex}`;
  let m = shieldMapCache.get(key);
  if (!m) {
    m = createShieldEmblemTexture(primaryHex, trimHex, arenaId, isPlayer);
    shieldMapCache.set(key, m);
  }
  return m;
}

function getRoofMap(primaryHex: string, trimHex: string) {
  const key = `${primaryHex}:${trimHex}`;
  let m = roofMapCache.get(key);
  if (!m) {
    m = createRoofStripedMap(primaryHex, trimHex);
    roofMapCache.set(key, m);
  }
  return m;
}

function addPart(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0,
  castShadow = true,
): THREE.Mesh {
  ensureVinylColors(geo);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function createGladiusBladeGeo(length = 0.62, width = 0.14): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-width * 0.36, 0);
  s.lineTo(width * 0.36, 0);
  s.lineTo(width * 0.5, length * 0.72);
  s.lineTo(0, length);
  s.lineTo(-width * 0.5, length * 0.72);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.036,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.014,
    bevelSegments: 2,
  });
  geo.center();
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return paintVinylGradient(geo, 0xffffff, 0xeef6ff, 0x8ea4be);
}

function createAxeHeadGeo(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.04, -0.14);
  s.quadraticCurveTo(0.24, -0.26, 0.3, 0);
  s.quadraticCurveTo(0.24, 0.26, -0.04, 0.14);
  s.lineTo(-0.22, 0.18);
  s.quadraticCurveTo(-0.3, 0, -0.22, -0.18);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.016,
    bevelSegments: 2,
  });
  geo.center();
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return paintVinylGradient(geo, 0xfff8dc, 0xffffff, 0x9aa2b2);
}

function createChamfronPlateGeo(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0.28);
  s.quadraticCurveTo(0.32, 0.24, 0.34, 0.02);
  s.lineTo(0.18, -0.04);
  s.lineTo(0.12, -0.28);
  s.lineTo(-0.12, -0.28);
  s.lineTo(-0.18, -0.04);
  s.lineTo(-0.34, 0.02);
  s.quadraticCurveTo(-0.32, 0.24, 0, 0.28);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.1,
    bevelEnabled: true,
    bevelThickness: 0.032,
    bevelSize: 0.024,
    bevelSegments: 2,
  });
  geo.center();
  geo.computeVertexNormals();
  return paintVinylGradient(geo, 0xffffff, 0xe4eef8, 0x7b92ad);
}

function createEarGeo(scale = 1): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0.2);
  s.quadraticCurveTo(0.46 * scale, 0.38 * scale, 0.48 * scale, -0.04 * scale);
  s.quadraticCurveTo(0.44 * scale, -0.34 * scale, 0.14 * scale, -0.34 * scale);
  s.quadraticCurveTo(0, -0.24 * scale, 0, 0.2);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.045 * scale,
    bevelEnabled: true,
    bevelThickness: 0.022 * scale,
    bevelSize: 0.02 * scale,
    bevelSegments: 2,
  });
  geo.computeVertexNormals();
  return paintVinylGradient(geo, 0xf6f6fa, 0xffffff, 0x899bb2);
}

export interface FighterRig3D {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  cape?: THREE.Mesh;
  mountBody?: THREE.Group;
  legsExtra?: THREE.Group[];
  trunkPivot?: THREE.Group;
  trunkTip?: THREE.Group;
  ears?: THREE.Group[];
  chargeRibbon?: THREE.Mesh;
  teamRing: THREE.Mesh;
  auraRing: THREE.Mesh;
  contactShadow: THREE.Mesh;
  materials: THREE.MeshStandardMaterial[];
  baseScale: number;
  dispose: () => void;
}

export function createFighterRig(
  cardId: CardId,
  spriteKey: string,
  side: Side,
  arenaId: ArenaId,
  ghost = false,
): FighterRig3D {
  const isPlayer = side === 'player';
  const p = getFactionPalette(arenaId, side);
  const mats: THREE.MeshStandardMaterial[] = [];
  const extraMats: THREE.Material[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const trackMat = <T extends THREE.MeshStandardMaterial>(m: T): T => {
    if (ghost) {
      m.transparent = true;
      m.opacity = 0.54;
      m.depthWrite = false;
    }
    mats.push(m);
    return m;
  };
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Clean separate soft Clash elliptical ground shadow oval
  const shadowSize = spriteKey === 'c-elephant' ? 2.45 : cardId === 'lancer' ? 1.95 : 1.48;
  const shadowGeo = trackGeo(new THREE.PlaneGeometry(shadowSize, shadowSize * 0.86));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: getSoftContactShadowTexture(),
    transparent: true,
    opacity: ghost ? 0.25 : 0.82,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.025;
  root.add(contactShadow);

  // Team ring hidden in Cannae so battlefield troops have zero debug circle rings!
  const hideRings = arenaId === 'cannae';
  const teamGeo = trackGeo(new THREE.RingGeometry(0.48, 0.6, 24));
  teamGeo.rotateX(-Math.PI / 2);
  const teamMat = new THREE.MeshBasicMaterial({
    color: p.ring,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: ghost ? 0.55 : 0.9,
  });
  const teamRing = new THREE.Mesh(teamGeo, teamMat);
  teamRing.position.y = 0.04;
  teamRing.visible = !hideRings;
  root.add(teamRing);

  const inkRingGeo = trackGeo(new THREE.RingGeometry(0.59, 0.66, 24));
  inkRingGeo.rotateX(-Math.PI / 2);
  const inkRingMat = new THREE.MeshBasicMaterial({
    color: 0x101822,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: ghost ? 0.25 : 0.62,
  });
  const inkRing = new THREE.Mesh(inkRingGeo, inkRingMat);
  inkRing.position.y = 0.036;
  inkRing.visible = !hideRings;
  root.add(inkRing);

  // Soft additive aura glow strictly for commander power / active synergy / active charge!
  const auraGeo = trackGeo(new THREE.RingGeometry(0.54, 0.88, 24));
  auraGeo.rotateX(-Math.PI / 2);
  const auraMat = new THREE.MeshBasicMaterial({
    color: 0xffe46b,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const auraRing = new THREE.Mesh(auraGeo, auraMat);
  auraRing.position.y = 0.045;
  auraRing.visible = false;
  root.add(auraRing);

  const woodMaps = getWoodMaps();
  const shieldTex = getShieldMap(p.primaryHex, p.trimHex, arenaId, isPlayer);

  const mPrimary = trackMat(clashVinylMat(p.primary, { roughness: 0.54, rimStrength: 0.26 }));
  const mSecondary = trackMat(clashVinylMat(p.secondary, { roughness: 0.58 }));
  const mTrim = trackMat(clashMetalMat(p.trim, { roughness: 0.22, rimStrength: 0.38 }));
  const mMetal = trackMat(clashMetalMat(p.metal, { roughness: 0.24, rimStrength: 0.36 }));
  const mBronze = trackMat(clashMetalMat(0xd49b46, { roughness: 0.26, rimStrength: 0.34 }));
  const mLeather = trackMat(clashVinylMat(0x6e4223, { roughness: 0.66 }));
  const mWood = trackMat(clashVinylMat(0x9a6534, { map: woodMaps.map, bumpMap: woodMaps.bumpMap, bumpScale: 0.05, roughness: 0.68 }));
  const mShieldFace = trackMat(clashVinylMat(0xffffff, { map: shieldTex, roughness: 0.44, metalness: 0.1, rimStrength: 0.24 }));
  const mSkin = trackMat(clashVinylMat(p.skin, { roughness: 0.56, rimStrength: 0.2 }));
  const mBeard = trackMat(clashVinylMat(0x4b301f, { roughness: 0.68 }));
  const mPupil = trackMat(clashVinylMat(0x162234, { roughness: 0.32 }));
  const mWhite = trackMat(clashVinylMat(0xfdf8ec, { roughness: 0.42 }));
  const mPlume = trackMat(clashVinylMat(p.plume, { roughness: 0.54, rimStrength: 0.28 }));

  const addEyes = (parent: THREE.Object3D, ex: number, ey: number, ez: number, pupilZ: number, eyeSize = 0.054) => {
    const eyeG = trackGeo(new THREE.SphereGeometry(eyeSize, 10, 8));
    const pupG = trackGeo(new THREE.SphereGeometry(eyeSize * 0.56, 8, 8));
    const specG = trackGeo(new THREE.SphereGeometry(eyeSize * 0.22, 6, 6));
    for (const sx of [-1, 1]) {
      addPart(parent, eyeG, mWhite, sx * ex, ey, ez);
      addPart(parent, pupG, mPupil, sx * ex, ey, pupilZ);
      addPart(parent, specG, mWhite, sx * ex + 0.012, ey + 0.015, pupilZ + eyeSize * 0.44, 0, 0, 0, false);
    }
  };

  const leftArm = new THREE.Group();
  const rightArm = new THREE.Group();
  const leftLeg = new THREE.Group();
  const rightLeg = new THREE.Group();
  let cape: THREE.Mesh | undefined;
  let mountBody: THREE.Group | undefined;
  let legsExtra: THREE.Group[] | undefined;
  let trunkPivot: THREE.Group | undefined;
  let trunkTip: THREE.Group | undefined;
  let ears: THREE.Group[] | undefined;
  let chargeRibbon: THREE.Mesh | undefined;
  let baseScale = 1.24;

  if (spriteKey === 'c-elephant') {
    // Sculpted Carthaginian War Elephant matching c-elephant.png!
    baseScale = 1.34;
    const mElephant = trackMat(clashVinylMat(0x8890a2, { roughness: 0.58, rimStrength: 0.26 }));
    const mInnerEar = trackMat(clashVinylMat(0xdf9ea8, { roughness: 0.64 }));
    const mArmour = trackMat(clashMetalMat(0xcbd9e8, { roughness: 0.22, rimStrength: 0.36 }));

    mountBody = new THREE.Group();
    bodyPivot.add(mountBody);

    // Sculpted curved barrel torso (Lathe rotated along Z)
    const bodyLathe = trackGeo(
      createSculptedLathe(
        [
          [0.01, -0.88],
          [0.44, -0.78],
          [0.64, -0.45],
          [0.7, 0.0],
          [0.66, 0.46],
          [0.48, 0.78],
          [0.01, 0.88],
        ],
        18,
        0xfff8ea,
        0xffffff,
        0x667892,
      ),
    );
    bodyLathe.rotateX(Math.PI / 2);
    bodyLathe.scale(0.95, 0.92, 1.0);
    addPart(mountBody, bodyLathe, mElephant, 0, 1.1, -0.02);

    // Sculpted Elephant Head + Riveted Steel Forehead Chamfron Plate!
    const headGrp = new THREE.Group();
    headGrp.position.set(0, 1.36, 0.78);
    mountBody.add(headGrp);

    const skullGeo = trackGeo(
      createSculptedLathe(
        [
          [0.01, -0.42],
          [0.36, -0.34],
          [0.48, -0.06],
          [0.44, 0.25],
          [0.24, 0.45],
          [0.01, 0.5],
        ],
        16,
        0xfff8ea,
        0xffffff,
        0x6b7c96,
      ),
    );
    addPart(headGrp, skullGeo, mElephant, 0, 0, 0);
    addPart(headGrp, trackGeo(createChamfronPlateGeo()), mArmour, 0, 0.11, 0.38, -0.32, 0, 0);

    // Fierce eyes & furrowed brow
    addEyes(headGrp, 0.25, 0.06, 0.34, 0.39, 0.072);
    addPart(headGrp, trackGeo(createRoundedBox(0.16, 0.05, 0.08, 0.02, 2)), mArmour, -0.25, 0.16, 0.38, 0, 0, -0.22);
    addPart(headGrp, trackGeo(createRoundedBox(0.16, 0.05, 0.08, 0.02, 2)), mArmour, 0.25, 0.16, 0.38, 0, 0, 0.22);

    // Organic Scalloped Flapping Ears!
    const earG = trackGeo(createEarGeo(1.0));
    const earInnerG = trackGeo(createEarGeo(0.76));
    const earL = new THREE.Group();
    earL.position.set(-0.36, 0.05, -0.02);
    earL.rotation.set(0, 0.42, 0.14);
    addPart(earL, earG, mElephant, 0, 0, 0, 0, Math.PI, 0);
    addPart(earL, earInnerG, mInnerEar, -0.04, -0.02, 0.04, 0, Math.PI, 0);
    const earR = new THREE.Group();
    earR.position.set(0.36, 0.05, -0.02);
    earR.rotation.set(0, -0.42, -0.14);
    addPart(earR, earG, mElephant, 0, 0, 0);
    addPart(earR, earInnerG, mInnerEar, 0.04, -0.02, 0.04);
    headGrp.add(earL, earR);
    ears = [earL, earR];

    // Smoothly Sweeping Curved Ivory Tusks with Golden Base Collars
    const tuskL = trackGeo(
      createTaperedSplineGeo(
        [
          [-0.22, -0.12, 0.3],
          [-0.31, -0.18, 0.56],
          [-0.28, 0.08, 0.84],
        ],
        0.095,
        0.015,
        14,
        9,
      ),
    );
    const tuskR = trackGeo(
      createTaperedSplineGeo(
        [
          [0.22, -0.12, 0.3],
          [0.31, -0.18, 0.56],
          [0.28, 0.08, 0.84],
        ],
        0.095,
        0.015,
        14,
        9,
      ),
    );
    addPart(headGrp, tuskL, mWhite, 0, 0, 0);
    addPart(headGrp, tuskR, mWhite, 0, 0, 0);
    addPart(headGrp, trackGeo(new THREE.TorusGeometry(0.095, 0.028, 6, 12)), mTrim, -0.22, -0.12, 0.32, 0.25, 0, 0);
    addPart(headGrp, trackGeo(new THREE.TorusGeometry(0.095, 0.028, 6, 12)), mTrim, 0.22, -0.12, 0.32, 0.25, 0, 0);

    // Organic S-Curved 2-Segment Swinging Trunk
    trunkPivot = new THREE.Group();
    trunkPivot.position.set(0, -0.06, 0.41);
    headGrp.add(trunkPivot);
    const trunkUpper = trackGeo(
      createTaperedSplineGeo(
        [
          [0, 0, 0],
          [0, -0.24, 0.08],
          [0, -0.45, 0.14],
        ],
        0.15,
        0.105,
        10,
        9,
      ),
    );
    addPart(trunkPivot, trunkUpper, mElephant, 0, 0, 0);
    trunkTip = new THREE.Group();
    trunkTip.position.set(0, -0.44, 0.14);
    trunkPivot.add(trunkTip);
    const trunkCurl = trackGeo(
      createTaperedSplineGeo(
        [
          [0, 0, 0],
          [0, -0.18, 0.12],
          [0, -0.14, 0.32],
        ],
        0.105,
        0.055,
        10,
        9,
      ),
    );
    addPart(trunkTip, trunkCurl, mElephant, 0, 0, 0);

    // Contoured Draped Royal-Blue Blanket + Girth Strap + Gold Hem & Corner Tassels!
    addPart(mountBody, trackGeo(createRoundedBox(1.26, 0.44, 1.24, 0.14, 3)), mPrimary, 0, 1.46, -0.04);
    addPart(mountBody, trackGeo(createRoundedBox(1.32, 0.1, 1.3, 0.04, 2)), mTrim, 0, 1.28, -0.04);
    addPart(mountBody, trackGeo(new THREE.TorusGeometry(0.67, 0.055, 8, 20)), mLeather, 0, 1.06, -0.02, 0, Math.PI / 2, 0);
    const tasselG = trackGeo(createSculptedLathe([[0.075, 0], [0.05, 0.15], [0.02, 0.22]], 8));
    for (const [tx, tz] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.54], [0.6, 0.54]]) {
      addPart(mountBody, tasselG, mTrim, tx, 1.08, tz);
    }

    // Chunky Beveled Wooden Howdah Fort + Iron Collar + Battlement Merlons + Mahout!
    addPart(mountBody, trackGeo(createRoundedBox(0.98, 0.56, 0.96, 0.08, 3)), mWood, 0, 1.88, -0.06);
    // Dark recessed arrow slits on left/right & front
    const slitG = trackGeo(createRoundedBox(0.18, 0.26, 0.06, 0.03, 2));
    addPart(mountBody, slitG, mPupil, 0, 1.88, 0.43);
    addPart(mountBody, slitG, mPupil, -0.5, 1.88, -0.06, 0, Math.PI / 2, 0);
    addPart(mountBody, slitG, mPupil, 0.5, 1.88, -0.06, 0, Math.PI / 2, 0);
    addPart(mountBody, trackGeo(createRoundedBox(1.08, 0.14, 1.06, 0.05, 2)), mArmour, 0, 2.18, -0.06);
    const merlonG = trackGeo(createRoundedBox(0.24, 0.18, 0.2, 0.04, 2));
    for (const [mx, mz] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.28], [0.4, 0.28], [0, -0.4], [0, 0.28]]) {
      addPart(mountBody, merlonG, mWood, mx, 2.31, mz);
    }
    // Mahout peeking out of howdah
    addPart(mountBody, trackGeo(createSculptedLathe([[0.22, 0], [0.18, 0.34], [0.1, 0.4]], 10)), mPrimary, 0, 2.26, -0.06);
    addPart(mountBody, trackGeo(new THREE.SphereGeometry(0.19, 10, 8)), mSkin, 0, 2.68, -0.06);
    addPart(mountBody, trackGeo(createSculptedLathe([[0.21, 0], [0.19, 0.14], [0.05, 0.25], [0.01, 0.3]], 10)), mTrim, 0, 2.71, -0.06);

    // Tapered Sculpted Swishing Tail
    const tailG = trackGeo(
      createTaperedSplineGeo(
        [
          [0, 1.15, -0.78],
          [0.04, 0.92, -0.96],
          [0.08, 0.7, -1.04],
        ],
        0.045,
        0.025,
        8,
        6,
      ),
    );
    addPart(mountBody, tailG, mElephant, 0, 0, 0);
    addPart(mountBody, trackGeo(new THREE.ConeGeometry(0.065, 0.16, 6)), mBeard, 0.08, 0.65, -1.05, -0.5, 0, 0);

    // 4 Columnar Tapered Stomp Legs + Toenails
    const legGeo = trackGeo(
      createSculptedLathe(
        [
          [0.24, -0.72],
          [0.21, -0.48],
          [0.19, -0.22],
          [0.22, 0],
        ],
        10,
        0xffffff,
        0xf2f4f8,
        0x5a6a84,
      ),
    );
    const positions: Array<[number, number]> = [
      [-0.38, 0.44],
      [0.38, 0.44],
      [-0.38, -0.46],
      [0.38, -0.46],
    ];
    legsExtra = positions.map(([lx, lz]) => {
      const g = new THREE.Group();
      g.position.set(lx, 0.72, lz);
      addPart(g, legGeo, mElephant, 0, 0, 0);
      addPart(g, trackGeo(createRoundedBox(0.11, 0.09, 0.1, 0.03, 2)), mWhite, -0.07, -0.66, 0.2);
      addPart(g, trackGeo(createRoundedBox(0.11, 0.09, 0.1, 0.03, 2)), mWhite, 0.07, -0.66, 0.2);
      mountBody!.add(g);
      return g;
    });
  } else if (cardId === 'lancer') {
    // Matches c-lancer.png (Chestnut & Royal Caparison) and r-lancer.png (Dappled Grey & Red Harness)
    baseScale = 1.28;
    const isRomanCav = arenaId === 'cannae' && !isPlayer;
    const mHorse = trackMat(clashVinylMat(isRomanCav ? 0xebe6dc : 0xa6582a, { roughness: 0.54, rimStrength: 0.25 }));
    const mMane = trackMat(clashVinylMat(0x4a2914, { roughness: 0.68 }));

    mountBody = new THREE.Group();
    bodyPivot.add(mountBody);

    // Sculpted Barrel Horse Torso
    const hTorso = trackGeo(
      createSculptedLathe(
        [
          [0.01, -0.64],
          [0.29, -0.52],
          [0.36, -0.1],
          [0.37, 0.34],
          [0.24, 0.58],
          [0.01, 0.64],
        ],
        14,
        0xfff6e2,
        0xffffff,
        0x6e5446,
      ),
    );
    hTorso.rotateX(Math.PI / 2);
    addPart(mountBody, hTorso, mHorse, 0, 0.88, 0);
    // Draped scalloped caparison (full cloth on Carthage; sculpted chest strap on Rome)
    addPart(mountBody, trackGeo(createRoundedBox(0.76, 0.34, 0.96, 0.1, 3)), mPrimary, 0, 0.9, -0.04);
    addPart(mountBody, trackGeo(createRoundedBox(0.8, 0.08, 1.0, 0.03, 2)), mTrim, 0, 0.74, -0.04);

    const neck = new THREE.Group();
    neck.position.set(0, 1.06, 0.44);
    mountBody.add(neck);
    addPart(
      neck,
      trackGeo(createSculptedLathe([[0.24, 0], [0.19, 0.3], [0.15, 0.56]], 10)),
      mHorse,
      0,
      0,
      0.04,
      0.44,
      0,
      0,
    );
    addPart(neck, trackGeo(createRoundedBox(0.26, 0.24, 0.46, 0.08, 3)), mHorse, 0, 0.46, 0.34, 0.36, 0, 0);
    addEyes(neck, 0.135, 0.5, 0.32, 0.34, 0.038);
    // Pointed horse ears + bridle boss
    const hEarG = trackGeo(createSculptedLathe([[0.055, 0], [0.02, 0.16]], 6));
    addPart(neck, hEarG, mHorse, -0.09, 0.58, 0.22, 0.15, 0, 0.14);
    addPart(neck, hEarG, mHorse, 0.09, 0.58, 0.22, 0.15, 0, -0.14);
    addPart(neck, trackGeo(new THREE.SphereGeometry(0.052, 7, 7)), mTrim, -0.14, 0.44, 0.42);
    addPart(neck, trackGeo(new THREE.SphereGeometry(0.052, 7, 7)), mTrim, 0.14, 0.44, 0.42);
    addPart(neck, trackGeo(createRoundedBox(0.08, 0.42, 0.14, 0.03, 2)), mMane, 0, 0.32, -0.04, 0.44, 0, 0);

    // Flowing spline tail
    addPart(
      mountBody,
      trackGeo(
        createTaperedSplineGeo(
          [
            [0, 0.96, -0.58],
            [0, 0.84, -0.82],
            [0, 0.56, -0.92],
          ],
          0.11,
          0.03,
          10,
          7,
        ),
      ),
      mMane,
      0,
      0,
      0,
    );

    const hLegGeo = trackGeo(createSculptedLathe([[0.09, 0], [0.07, -0.35], [0.085, -0.62]], 8));
    const legCoords: Array<[number, number]> = [
      [-0.22, 0.42],
      [0.22, 0.42],
      [-0.22, -0.44],
      [0.22, -0.44],
    ];
    legsExtra = legCoords.map(([lx, lz]) => {
      const g = new THREE.Group();
      g.position.set(lx, 0.68, lz);
      addPart(g, hLegGeo, mHorse, 0, 0, 0);
      addPart(g, trackGeo(createRoundedBox(0.14, 0.12, 0.16, 0.04, 2)), mMane, 0, -0.62, 0.02);
      mountBody!.add(g);
      return g;
    });

    // Armored Rider + Expressive Eyes + Sweeping Crest/Plume!
    const rider = new THREE.Group();
    rider.position.set(0, 1.08, 0.04);
    mountBody.add(rider);
    addPart(rider, trackGeo(createSculptedLathe([[0.28, 0], [0.26, 0.3], [0.22, 0.52]], 10)), mMetal, 0, 0, 0);
    addPart(rider, trackGeo(createRoundedBox(0.18, 0.18, 0.24, 0.06, 2)), mMetal, -0.28, 0.42, 0);
    addPart(rider, trackGeo(createRoundedBox(0.18, 0.18, 0.24, 0.06, 2)), mMetal, 0.28, 0.42, 0);
    addPart(rider, trackGeo(new THREE.SphereGeometry(0.24, 12, 10)), mSkin, 0, 0.72, 0);
    addEyes(rider, 0.088, 0.74, 0.2, 0.23, 0.038);
    addPart(
      rider,
      trackGeo(new THREE.SphereGeometry(0.26, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58)),
      isRomanCav ? mMetal : mPrimary,
      0,
      0.77,
      0,
    );
    addPart(rider, trackGeo(createHelmetCrestGeo(0.28, 0.16, 0.068)), mPlume, 0, 0.88, -0.02);

    leftArm.position.set(-0.32, 0.42, 0.04);
    rider.add(leftArm);
    addPart(leftArm, trackGeo(createSculptedLathe([[0.28, 0], [0.3, 0.08]], 14)), mShieldFace, -0.08, -0.06, 0.16, 0, 0, Math.PI / 2);

    rightArm.position.set(0.32, 0.42, 0.04);
    rider.add(rightArm);
    addPart(rightArm, trackGeo(new THREE.CapsuleGeometry(0.085, 0.24, 4, 8)), mMetal, 0, -0.12, 0.06);
    addPart(rightArm, trackGeo(createSculptedLathe([[0.04, -0.8], [0.035, 0.9]], 8)), mWood, 0.04, -0.02, 0.48, Math.PI / 2 - 0.16, 0, 0);
    addPart(rightArm, trackGeo(createGladiusBladeGeo(0.42, 0.13)), mMetal, 0.04, 0.09, 1.48, -0.16, 0, 0);
    addPart(rightArm, trackGeo(new THREE.ConeGeometry(0.11, 0.18, 10)), mTrim, 0.04, -0.12, 0.42, Math.PI / 2 - 0.16, 0, 0);

    cape = addPart(rider, trackGeo(createRoundedBox(0.46, 0.56, 0.06, 0.02, 2)), mPrimary, 0, 0.22, -0.26, 0.34, 0, 0);

    const ribMat = new THREE.MeshBasicMaterial({
      map: getChargeStreakTexture(),
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    extraMats.push(ribMat);
    chargeRibbon = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.84, 1.95)), ribMat);
    chargeRibbon.rotation.x = -Math.PI / 2;
    chargeRibbon.position.set(0, 0.62, -1.25);
    chargeRibbon.visible = false;
    mountBody.add(chargeRibbon);
  } else {
    // Chunky ~2.7-Heads-Tall Sculpted Clash Infantry Matching Card Portraits!
    const isChamp = cardId === 'champion';
    const isArcher = cardId === 'archers';
    const isSpear = cardId === 'spears';
    const isCannaeRoman = arenaId === 'cannae' && !isPlayer;
    const isWolfVelite = isCannaeRoman && isArcher;
    baseScale = isChamp ? 1.5 : isArcher ? 1.16 : 1.26;

    // Chunky Tapered Sandals / Legs
    const legGeo = trackGeo(createSculptedLathe([[0.105, -0.28], [0.12, -0.02], [0.11, 0.08]], 8));
    leftLeg.position.set(-0.18, 0.48, 0);
    rightLeg.position.set(0.18, 0.48, 0);
    bodyPivot.add(leftLeg, rightLeg);
    addPart(leftLeg, legGeo, mSkin, 0, -0.08, 0);
    addPart(leftLeg, trackGeo(createRoundedBox(0.2, 0.14, 0.28, 0.05, 2)), mLeather, 0, -0.36, 0.04);
    addPart(rightLeg, legGeo, mSkin, 0, -0.08, 0);
    addPart(rightLeg, trackGeo(createRoundedBox(0.2, 0.14, 0.28, 0.05, 2)), mLeather, 0, -0.36, 0.04);

    // Flared Sculpted Hero Tunic & Belt + Buckle!
    const tunicMat = isCannaeRoman && !isWolfVelite ? (isChamp ? mTrim : mMetal) : mPrimary;
    const skirtMat = isCannaeRoman && !isWolfVelite ? mPrimary : mPrimary;
    addPart(
      bodyPivot,
      trackGeo(createSculptedLathe([[0.38, 0], [0.33, 0.24], [0.27, 0.34]], 14)),
      skirtMat,
      0,
      0.46,
      0,
    );
    addPart(
      bodyPivot,
      trackGeo(createSculptedLathe([[0.27, 0], [0.33, 0.22], [0.28, 0.38]], 14)),
      tunicMat,
      0,
      0.76,
      0,
    );
    addPart(bodyPivot, trackGeo(createRoundedBox(0.64, 0.11, 0.56, 0.04, 2)), mLeather, 0, 0.75, 0);
    addPart(bodyPivot, trackGeo(createRoundedBox(0.16, 0.14, 0.09, 0.03, 2)), mTrim, 0, 0.75, 0.28);

    // Sculpted Shoulder Pauldrons for Armored Romans & Knights
    if (isChamp || isCannaeRoman || isShieldHeavy(cardId, arenaId, isPlayer)) {
      const shMat = isChamp ? mTrim : isCannaeRoman ? mMetal : mBronze;
      const shG = trackGeo(createRoundedBox(0.22, 0.18, 0.26, 0.06, 2));
      addPart(bodyPivot, shG, shMat, -0.33, 1.07, 0, 0, 0, 0.24);
      addPart(bodyPivot, shG, shMat, 0.33, 1.07, 0, 0, 0, -0.24);
    }

    // Flowing cape (Velites wolf pelt on r-archers; scarlet cape on Roman officers; faction cape on others)
    const capeColMat = isWolfVelite ? trackMat(clashVinylMat(0x9a968e, { roughness: 0.72 })) : mSecondary;
    cape = addPart(bodyPivot, trackGeo(createRoundedBox(0.48, 0.58, 0.06, 0.025, 2)), capeColMat, 0, 0.84, -0.27, 0.2, 0, 0);

    // Big Expressive Stylized Clash Head (~2.7 heads tall silhouette!)
    const headY = 1.38;
    addPart(bodyPivot, trackGeo(new THREE.SphereGeometry(0.3, 14, 12)), mSkin, 0, headY, 0);
    addEyes(bodyPivot, 0.108, headY + 0.02, 0.255, 0.292, 0.048);

    // Chunky Angled Brows + Expressive Nose + Rounded Heroic Beard (Libyan Shields & Roman Triarii!)
    addPart(bodyPivot, trackGeo(createRoundedBox(0.13, 0.045, 0.07, 0.015, 2)), mBeard, -0.108, headY + 0.095, 0.265, 0, 0, -0.24);
    addPart(bodyPivot, trackGeo(createRoundedBox(0.13, 0.045, 0.07, 0.015, 2)), mBeard, 0.108, headY + 0.095, 0.265, 0, 0, 0.24);
    addPart(bodyPivot, trackGeo(new THREE.SphereGeometry(0.056, 8, 8)), mSkin, 0, headY - 0.015, 0.285);

    if ((!isArcher && (isPlayer || isSpear)) || cardId === 'shields' && isPlayer) {
      // Full sculpted rounded beard matching c-shields.png / r-spears.png
      addPart(
        bodyPivot,
        trackGeo(createSculptedLathe([[0.01, -0.2], [0.24, -0.12], [0.27, 0.02]], 12)),
        mBeard,
        0,
        headY - 0.08,
        0.06,
      );
    }

    // Period Headgear Matching Card Portraits!
    if (isWolfVelite) {
      // Wolf-pelt Velites Hood & Ears (matches r-archers.png!)
      const mWolf = trackMat(clashVinylMat(0x9b968c, { roughness: 0.72, rimStrength: 0.24 }));
      addPart(bodyPivot, trackGeo(new THREE.SphereGeometry(0.33, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.64)), mWolf, 0, headY + 0.04, -0.02);
      const wEar = trackGeo(createSculptedLathe([[0.07, 0], [0.02, 0.18]], 6));
      addPart(bodyPivot, wEar, mWolf, -0.19, headY + 0.34, 0.02, 0.18, 0, 0.18);
      addPart(bodyPivot, wEar, mWolf, 0.19, headY + 0.34, 0.02, 0.18, 0, -0.18);
      addPart(bodyPivot, trackGeo(createRoundedBox(0.14, 0.1, 0.14, 0.03, 2)), mWolf, 0, headY + 0.26, 0.24);
      addPart(bodyPivot, trackGeo(new THREE.SphereGeometry(0.04, 6, 6)), mPupil, 0, headY + 0.27, 0.32);
    } else if (isArcher) {
      // Cobalt Balearic Archer Hood + Shoulder Quiver (matches c-archers.png!)
      addPart(bodyPivot, trackGeo(new THREE.SphereGeometry(0.33, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.64)), mPrimary, 0, headY + 0.04, -0.02);
      addPart(bodyPivot, trackGeo(createSculptedLathe([[0.12, 0], [0.04, 0.28]], 8)), mPrimary, 0, headY + 0.14, -0.3, -1.15, 0, 0);
      addPart(bodyPivot, trackGeo(createRoundedBox(0.14, 0.44, 0.14, 0.04, 2)), mLeather, 0.16, 0.98, -0.26, 0, 0, -0.35);
      addPart(bodyPivot, trackGeo(new THREE.SphereGeometry(0.055, 6, 6)), mTrim, 0.25, 1.2, -0.26);
    } else if (isCannaeRoman) {
      // Imperial Roman Galea + Sweeping Extruded Crimson Fan Crest (matches r-shields.png & r-champ.png!)
      const hMat = isChamp ? mTrim : mMetal;
      addPart(bodyPivot, trackGeo(new THREE.SphereGeometry(0.325, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58)), hMat, 0, headY + 0.04, 0);
      addPart(bodyPivot, trackGeo(createRoundedBox(0.12, 0.18, 0.12, 0.03, 2)), hMat, -0.25, headY - 0.04, 0.08);
      addPart(bodyPivot, trackGeo(createRoundedBox(0.12, 0.18, 0.12, 0.03, 2)), hMat, 0.25, headY - 0.04, 0.08);
      addPart(bodyPivot, trackGeo(createHelmetCrestGeo(0.32, 0.18, 0.078)), mPlume, 0, headY + 0.36, -0.01);
    } else {
      // Carthaginian Montefortino Conical Bronze Dome (c-shields) or Smooth Bronze Cap (c-spears)
      const helmGeo = isSpear
        ? trackGeo(createSculptedLathe([[0.32, 0], [0.29, 0.14], [0.16, 0.28], [0.01, 0.34]], 14))
        : trackGeo(createSculptedLathe([[0.32, 0], [0.28, 0.16], [0.14, 0.34], [0.05, 0.44], [0.01, 0.5]], 14));
      addPart(bodyPivot, helmGeo, mBronze, 0, headY + 0.04, 0);
    }

    // Left Arm (Curved Scutum, Domed Emblem Buckler, or Recurve Bow)
    leftArm.position.set(-0.38, 1.04, 0);
    bodyPivot.add(leftArm);
    addPart(leftArm, trackGeo(new THREE.CapsuleGeometry(0.095, 0.24, 4, 8)), mSkin, 0, -0.15, 0.06);
    addPart(leftArm, trackGeo(new THREE.SphereGeometry(0.1, 8, 8)), mSkin, 0, -0.31, 0.09);

    if (isArcher && !isWolfVelite) {
      addPart(leftArm, trackGeo(new THREE.TorusGeometry(0.36, 0.04, 8, 16, Math.PI * 1.12)), mWood, -0.05, -0.24, 0.26, 0, Math.PI / 2, -Math.PI * 0.56);
      addPart(leftArm, trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.66, 4)), mWhite, -0.05, -0.24, 0.14);
    } else if (!isChamp && !isWolfVelite) {
      if (isCannaeRoman && !isSpear) {
        // Curved cylindrical-arc Roman Scutum Tower Shield + Bronze Boss!
        addPart(leftArm, trackGeo(createCurvedShieldGeo(0.42, 0.72, Math.PI * 0.44, 0.055)), mShieldFace, -0.02, -0.22, 0.05, 0, -Math.PI * 0.48, 0);
        addPart(leftArm, trackGeo(new THREE.SphereGeometry(0.095, 10, 8)), mMetal, -0.17, -0.22, 0.22);
      } else {
        const sr = isSpear ? 0.32 : 0.4;
        const domShield = trackGeo(createSculptedLathe([[0.01, -0.04], [sr * 0.6, -0.03], [sr, 0], [sr * 0.6, 0.04], [0.01, 0.06]], 16));
        addPart(leftArm, domShield, mShieldFace, -0.11, -0.22, 0.16, 0, 0, Math.PI / 2);
        addPart(leftArm, trackGeo(new THREE.SphereGeometry(0.095, 8, 8)), mTrim, -0.15, -0.22, 0.16);
      }
    } else if (isChamp) {
      // Centurion carries Curved Bronze-Trimmed Scutum!
      addPart(leftArm, trackGeo(createCurvedShieldGeo(0.45, 0.78, Math.PI * 0.44, 0.06)), mShieldFace, -0.02, -0.22, 0.05, 0, -Math.PI * 0.48, 0);
      addPart(leftArm, trackGeo(new THREE.SphereGeometry(0.1, 10, 8)), mTrim, -0.18, -0.22, 0.23);
    }

    // Right Arm (Extruded Sculpted Gladius, Spear, Javelin, or Double War-Axe!)
    rightArm.position.set(0.38, 1.04, 0);
    bodyPivot.add(rightArm);
    addPart(rightArm, trackGeo(new THREE.CapsuleGeometry(0.095, 0.24, 4, 8)), mSkin, 0, -0.15, 0.06);
    addPart(rightArm, trackGeo(new THREE.SphereGeometry(0.1, 8, 8)), mSkin, 0, -0.31, 0.09);

    if (isWolfVelite) {
      // Throwing Javelin (Pilum)
      addPart(rightArm, trackGeo(createSculptedLathe([[0.03, -0.65], [0.03, 0.65]], 7)), mWood, 0.02, -0.06, 0.24, Math.PI / 2 - 0.32, 0, 0);
      addPart(rightArm, trackGeo(createGladiusBladeGeo(0.32, 0.09)), mMetal, 0.02, 0.16, 0.94, -0.32, 0, 0);
    } else if (isArcher) {
      addPart(rightArm, trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.56, 6)), mTrim, -0.08, -0.22, 0.28, Math.PI / 2, 0, 0);
    } else if (isSpear) {
      addPart(rightArm, trackGeo(createSculptedLathe([[0.032, -0.88], [0.032, 0.88]], 7)), mWood, 0, -0.02, 0.34, Math.PI / 2 - 0.42, 0, 0);
      addPart(rightArm, trackGeo(createGladiusBladeGeo(0.38, 0.12)), mMetal, 0, 0.36, 1.12, -0.42, 0, 0);
    } else if (isChamp) {
      addPart(rightArm, trackGeo(createSculptedLathe([[0.042, -0.52], [0.042, 0.6]], 8)), mWood, 0, -0.14, 0.32, Math.PI / 2 - 0.32, 0, 0);
      addPart(rightArm, trackGeo(createAxeHeadGeo()), mTrim, 0, 0.05, 0.82, 0.32, 0, 0);
    } else {
      addPart(rightArm, trackGeo(createRoundedBox(0.16, 0.06, 0.06, 0.02, 2)), mTrim, 0, -0.29, 0.22);
      addPart(rightArm, trackGeo(createGladiusBladeGeo(0.62, 0.14)), mMetal, 0, -0.27, 0.55, -0.2, 0, 0);
    }
  }

  return {
    root,
    bodyPivot,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    cape,
    mountBody,
    legsExtra,
    trunkPivot,
    trunkTip,
    ears,
    chargeRibbon,
    teamRing,
    auraRing,
    contactShadow,
    materials: mats,
    baseScale,
    dispose: () => {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const em of extraMats) em.dispose();
      shadowMat.dispose();
      teamMat.dispose();
      inkRingMat.dispose();
      auraMat.dispose();
    },
  };
}

function isShieldHeavy(cardId: CardId, arenaId: ArenaId, isPlayer: boolean): boolean {
  return arenaId !== 'cannae' && cardId === 'shields' && isPlayer;
}

function lerpAngleShortest(a: number, b: number, t: number): number {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

/**
 * Clash of Clans "Disney" Pose-to-Pose Fighter Animation:
 * Smooth sub-tick interpolation + contact squash-and-stretch + coiled anticipation -> explosive snap -> rebound settle!
 */
export function animateFighterRig(
  rig: FighterRig3D,
  f: FighterState,
  visualTime: number,
  powerId: CommanderPowerDef['id'],
  powerActive: boolean,
  alpha = 1,
): void {
  const ix = f.prevX + (f.x - f.prevX) * alpha;
  const iy = f.prevY + (f.y - f.prevY) * alpha;
  const iFacing = lerpAngleShortest(f.prevFacing, f.facing, alpha);
  const iStride = f.prevStridePhase + (f.stridePhase - f.prevStridePhase) * alpha;

  const worldX = (ix + f.knockX - 240) * 0.05;
  const worldZ = (iy + f.knockY - 380) * 0.05;

  let dropY = 0;
  let sx = 1;
  let sy = 1;
  if (f.spawnTimer > 0) {
    const t = f.spawnTimer / 0.36;
    if (t > 0.28) {
      const fall = (t - 0.28) / 0.72;
      dropY = fall * fall * 3.4;
      sx = 0.86;
      sy = 1.22;
    } else {
      const land = Math.sin((t / 0.28) * Math.PI);
      sx = 1 + land * 0.28;
      sy = 1 - land * 0.2;
    }
  }

  rig.root.position.set(worldX, 0, worldZ);
  rig.root.rotation.y = Math.atan2(Math.cos(iFacing), Math.sin(iFacing));
  rig.contactShadow.scale.setScalar(Math.max(0.45, 1 - dropY * 0.2));

  let hopY = 0;
  let pitch = 0;
  let roll = 0;
  let yawTwist = 0;
  let fwdZ = 0;
  let leftLegRot = 0;
  let rightLegRot = 0;
  let rightArmRotX = 0;
  let leftArmRotX = 0;
  let trunkX = 0;

  if (f.animState === 'march') {
    const s = Math.sin(iStride);
    const c = Math.cos(iStride);
    const stepArc = Math.abs(s);
    const contact = Math.pow(1 - stepArc, 4);
    hopY = stepArc * (f.isMounted ? 0.34 : f.spriteKey === 'c-elephant' ? 0.14 : 0.22);
    sx *= 1 + contact * 0.08;
    sy *= 1 - contact * 0.07;
    pitch = f.isMounted ? c * 0.13 : 0.07 + s * 0.05;
    roll = s * (f.spriteKey === 'c-elephant' ? 0.07 : 0.11);
    leftLegRot = s * 0.8;
    rightLegRot = -s * 0.8;
    rightArmRotX = -s * 0.52;
    leftArmRotX = s * 0.34;
    trunkX = Math.sin(iStride * 0.5) * 0.22;

    if (rig.legsExtra && rig.legsExtra.length === 4) {
      if (f.spriteKey === 'c-elephant') {
        rig.legsExtra[0].rotation.x = s * 0.45;
        rig.legsExtra[3].rotation.x = s * 0.45;
        rig.legsExtra[1].rotation.x = -s * 0.45;
        rig.legsExtra[2].rotation.x = -s * 0.45;
      } else {
        rig.legsExtra[0].rotation.x = s * 0.88;
        rig.legsExtra[1].rotation.x = Math.sin(iStride + 0.5) * 0.88;
        rig.legsExtra[2].rotation.x = -s * 0.88;
        rig.legsExtra[3].rotation.x = -Math.sin(iStride + 0.5) * 0.88;
      }
    }
  } else if (f.animState === 'windup') {
    const p = 1 - f.animTimer / Math.max(0.01, f.attackWindup);
    // Crisp ease-out coil that holds cleanly in the anticipation keyframe!
    const coil = 1 - Math.pow(1 - Math.min(1, p * 1.65), 2);
    pitch = -0.18 * coil;
    yawTwist = f.weapon === 'bow' ? -0.22 * coil : -0.36 * coil;
    fwdZ = -0.22 * coil;
    rightArmRotX = f.weapon === 'bow' ? -1.05 * coil : -1.68 * coil;
    leftArmRotX = f.weapon === 'bow' ? -1.18 * coil : -0.45 * coil;
    trunkX = -0.78 * coil;
    hopY = f.spriteKey === 'c-elephant' ? coil * 0.22 : 0;
    sx *= 1 + coil * 0.06;
    sy *= 1 - coil * 0.05;
  } else if (f.animState === 'strike') {
    const p = 1 - f.animTimer / Math.max(0.01, f.attackStrike);
    // Explosive 1-2 frame snap across the strike!
    const snap = 1 - Math.pow(1 - Math.min(1, p * 2.5), 3);
    pitch = 0.28 * snap;
    yawTwist = f.weapon === 'bow' ? -0.22 + 0.28 * snap : -0.36 + 0.76 * snap;
    fwdZ = 0.48 * snap;
    rightArmRotX = f.weapon === 'bow' ? -1.05 + 0.35 * snap : -1.68 + 2.75 * snap;
    leftArmRotX = f.weapon === 'bow' ? -1.18 : 0.28 * snap;
    trunkX = -0.78 + 1.42 * snap;
    const punch = Math.sin(Math.min(1, p * 1.55) * Math.PI);
    sx *= 1 + punch * 0.16;
    sy *= 1 - punch * 0.12;
  } else {
    const p = 1 - f.animTimer / Math.max(0.01, f.attackRecover);
    const settle = 1 - Math.pow(p, 0.75);
    fwdZ = 0.3 * settle;
    pitch = 0.14 * settle;
    yawTwist = 0.28 * settle;
    rightArmRotX = 0.9 * settle;
  }

  const hit = f.hitFlash > 0 ? Math.min(1, f.hitFlash / 0.16) : 0;
  if (hit > 0) {
    sx *= 1 + hit * 0.07;
    sy *= 1 - hit * 0.05;
  }

  rig.bodyPivot.position.set(0, dropY + hopY, fwdZ);
  rig.bodyPivot.rotation.set(pitch, yawTwist, roll);
  rig.bodyPivot.scale.set(rig.baseScale * sx, rig.baseScale * sy, rig.baseScale * sx);

  rig.leftLeg.rotation.x = leftLegRot;
  rig.rightLeg.rotation.x = rightLegRot;
  rig.rightArm.rotation.x = rightArmRotX;
  rig.leftArm.rotation.x = leftArmRotX;

  if (rig.trunkPivot && rig.trunkTip) {
    rig.trunkPivot.rotation.x = trunkX;
    rig.trunkTip.rotation.x = -0.38 + trunkX * 0.62;
  }
  if (rig.ears) {
    const flap = Math.sin(visualTime * 5.2 + f.id - 0.35) * 0.16;
    rig.ears[0].rotation.y = 0.42 + flap;
    rig.ears[1].rotation.y = -0.42 - flap;
  }
  if (rig.cape) {
    const lag = Math.sin(iStride - 0.55) * 0.15;
    rig.cape.rotation.x = 0.22 + (f.animState === 'march' ? 0.24 + lag : f.animState === 'strike' ? 0.45 : 0.08);
  }
  if (rig.chargeRibbon) {
    rig.chargeRibbon.visible = f.chargeMult > 1 && f.chargeProgress >= 0.65;
  }

  const showPower = f.side === 'player' && powerActive && f.spawnTimer <= 0;
  const showCoop = f.coopBuffed && f.spawnTimer <= 0;
  const showCharge = f.chargeMult > 1 && f.chargeProgress >= 0.65;
  if (showPower || showCoop || showCharge) {
    rig.auraRing.visible = true;
    const mat = rig.auraRing.material as THREE.MeshBasicMaterial;
    const pulse = 0.6 + 0.4 * Math.sin(visualTime * 8 + f.id);
    if (showPower) {
      mat.color.setHex(powerId === 'spartan_lock' ? 0x7effaf : 0xffe46b);
      mat.opacity = 0.48 + pulse * 0.22;
      rig.auraRing.scale.setScalar(1.06 + pulse * 0.08);
    } else {
      mat.color.setHex(showCharge ? 0xffe878 : 0xffdf78);
      mat.opacity = 0.32 + pulse * 0.16;
      rig.auraRing.scale.setScalar(0.95);
    }
  } else {
    rig.auraRing.visible = false;
  }

  for (const m of rig.materials) {
    m.emissive.setRGB(hit * 0.28, hit * 0.20, hit * 0.10);
  }
}

export interface TowerRig3D {
  root: THREE.Group;
  intactGroup: THREE.Group;
  rubbleGroup: THREE.Group;
  defenderPivot: THREE.Group;
  defenderArm: THREE.Group;
  flagMesh: THREE.Mesh;
  flagTip?: THREE.Mesh;
  flames: THREE.Mesh[];
  damageMarks: THREE.Object3D[];
  materials: THREE.MeshStandardMaterial[];
  isKing: boolean;
  isPlayer: boolean;
  dispose: () => void;
}

export function createTowerRig(tw: TowerState, arena: ArenaDef): TowerRig3D {
  const isPlayer = tw.side === 'player';
  const isKing = tw.slot === 'king';
  const p = getFactionPalette(arena.id, tw.side);

  const mats: THREE.MeshStandardMaterial[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const extraMats: THREE.Material[] = [];
  const trackMat = <T extends THREE.MeshStandardMaterial>(m: T): T => {
    mats.push(m);
    return m;
  };
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };

  const stoneMaps = getStoneMaps(p.stoneLightHex, p.stoneDarkHex);
  const woodMaps = getWoodMaps();
  const roofCol = isPlayer && arena.id === 'cannae' ? '#1c64cf' : p.primaryHex;
  const roofTex = getRoofMap(roofCol, p.trimHex);
  const bannerTex = getShieldMap(p.primaryHex, p.trimHex, arena.id, isPlayer);

  const mStoneL = trackMat(
    clashVinylMat(0xffffff, {
      map: stoneMaps.map,
      bumpMap: stoneMaps.bumpMap,
      bumpScale: 0.08,
      roughness: 0.78,
      rimStrength: 0.2,
    }),
  );
  const mStoneD = trackMat(
    clashVinylMat(p.stoneDark, {
      bumpMap: stoneMaps.bumpMap,
      bumpScale: 0.07,
      roughness: 0.82,
      rimStrength: 0.16,
    }),
  );
  const mPrimary = trackMat(clashVinylMat(p.primary, { roughness: 0.56 }));
  const mRoof = trackMat(clashVinylMat(0xffffff, { map: roofTex, roughness: 0.62, rimStrength: 0.28 }));
  const mBanner = trackMat(clashVinylMat(0xffffff, { map: bannerTex, roughness: 0.48 }));
  const mTrim = trackMat(clashMetalMat(p.trim, { roughness: 0.22, rimStrength: 0.36 }));
  const mWood = trackMat(clashVinylMat(0x9a6534, { map: woodMaps.map, bumpMap: woodMaps.bumpMap, bumpScale: 0.06, roughness: 0.72 }));
  const mMetal = trackMat(clashMetalMat(p.metal, { roughness: 0.26 }));
  const mSkin = trackMat(clashVinylMat(p.skin, { roughness: 0.56 }));
  const mRecess = trackMat(clashVinylMat(0x1b2432, { roughness: 0.85, rimStrength: 0.04 }));

  const root = new THREE.Group();
  root.position.set((tw.x - 240) * 0.05, 0, (tw.y - 380) * 0.05);
  root.rotation.y = isPlayer ? Math.PI : 0;

  const intactGroup = new THREE.Group();
  root.add(intactGroup);

  const flames: THREE.Mesh[] = [];
  const mFlameOuter = new THREE.MeshBasicMaterial({ color: 0xff8c24 });
  const mFlameCore = new THREE.MeshBasicMaterial({ color: 0xfff08a });
  const mTorchHalo = new THREE.SpriteMaterial({
    map: getTorchGlowTexture(),
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  extraMats.push(mFlameOuter, mFlameCore, mTorchHalo);

  const addBrazier = (bx: number, by: number, bz: number) => {
    addPart(intactGroup, trackGeo(createSculptedLathe([[0.09, -0.11], [0.14, 0.06], [0.15, 0.11]], 10)), mTrim, bx, by, bz);
    const fo = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.11, 0.28, 7)), mFlameOuter);
    fo.position.set(bx, by + 0.22, bz);
    const fc = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.06, 0.18, 6)), mFlameCore);
    fc.position.set(bx, by + 0.19, bz);
    const glow = new THREE.Sprite(mTorchHalo);
    glow.position.set(bx, by + 0.24, bz);
    glow.scale.setScalar(1.25);
    intactGroup.add(fo, fc, glow);
    flames.push(fo, fc);
  };

  if (isKing) {
    // Stepped Battered Beveled Clash Fortress + Corner Quoin Turrets!
    addPart(intactGroup, trackGeo(createRoundedBox(3.52, 0.36, 3.52, 0.1, 3)), mStoneD, 0, 0.18, 0);
    addPart(intactGroup, trackGeo(createRoundedBox(2.94, 1.58, 2.94, 0.12, 3)), mStoneL, 0, 1.12, 0);
    addPart(intactGroup, trackGeo(createRoundedBox(3.18, 0.26, 3.18, 0.08, 3)), mStoneD, 0, 1.98, 0);

    const turretGeo = trackGeo(
      createSculptedLathe(
        [
          [0.54, -1.14],
          [0.48, -0.2],
          [0.44, 0.88],
          [0.5, 1.14],
        ],
        12,
      ),
    );
    const capGeo = trackGeo(createSculptedLathe([[0.46, -0.1], [0.54, 0.08], [0.5, 0.16]], 12));
    for (const [cx, cz] of [[-1.34, -1.34], [1.34, -1.34], [-1.34, 1.34], [1.34, 1.34]]) {
      addPart(intactGroup, turretGeo, mStoneL, cx, 1.16, cz);
      addPart(intactGroup, capGeo, mStoneD, cx, 2.38, cz);
      if (arena.id === 'agincourt') {
        addPart(intactGroup, trackGeo(new THREE.ConeGeometry(0.5, 0.72, 10)), mRoof, cx, 2.86, cz);
      }
    }

    if (arena.id === 'thermopylae' && !isPlayer) {
      addPart(intactGroup, trackGeo(new THREE.SphereGeometry(1.18, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55)), mRoof, 0, 2.25, 0);
      addPart(intactGroup, trackGeo(new THREE.SphereGeometry(0.24, 8, 8)), mTrim, 0, 3.48, 0);
    } else if (arena.id === 'thermopylae' && isPlayer) {
      addPart(intactGroup, trackGeo(createRoundedBox(2.35, 0.52, 2.15, 0.08, 2)), mStoneL, 0, 2.3, 0);
      addPart(intactGroup, trackGeo(new THREE.ConeGeometry(1.58, 0.78, 4)), mRoof, 0, 2.92, 0, 0, Math.PI / 4, 0);
    } else {
      // Gently Concave Swooped Clash Pagoda Canopy + Golden Corner Finial Ribs!
      const roofGeo = trackGeo(
        createSculptedLathe(
          [
            [1.82, -0.58],
            [1.22, -0.18],
            [0.64, 0.24],
            [0.14, 0.62],
            [0.01, 0.66],
          ],
          4,
        ),
      );
      addPart(intactGroup, roofGeo, mRoof, 0, 2.74, 0, 0, Math.PI / 4, 0);
      addPart(intactGroup, trackGeo(new THREE.SphereGeometry(0.24, 12, 10)), mTrim, 0, 3.44, 0);
      // Curved tapered hip-ridge caps hugging the exact concave pagoda seam (zero protruding spikes)
      const ribGeo = trackGeo(
        createTaperedSplineGeo(
          [
            [0, 0.62, 0.16],
            [0, 0.24, 0.64],
            [0, -0.17, 1.22],
            [0, -0.56, 1.78],
          ],
          0.048,
          0.072,
          12,
          7,
        ),
      );
      for (let i = 0; i < 4; i++) {
        const ribPivot = new THREE.Group();
        ribPivot.position.set(0, 2.75, 0);
        ribPivot.rotation.y = Math.PI / 4 + i * (Math.PI / 2);
        addPart(ribPivot, ribGeo, mTrim, 0, 0, 0);
        intactGroup.add(ribPivot);
      }
    }

    // Recessed Arched Portal + Beveled Oak Double Doors + Framed Emblem Banners
    addPart(intactGroup, trackGeo(createRoundedBox(1.12, 1.24, 0.14, 0.08, 2)), mRecess, 0, 0.78, 1.44);
    addPart(intactGroup, trackGeo(createRoundedBox(0.94, 1.08, 0.18, 0.05, 2)), mWood, 0, 0.72, 1.46);
    addPart(intactGroup, trackGeo(createRoundedBox(1.22, 0.16, 0.24, 0.05, 2)), mTrim, 0, 1.38, 1.46);
    addPart(intactGroup, trackGeo(createRoundedBox(0.4, 0.96, 0.08, 0.03, 2)), mBanner, -0.84, 1.2, 1.49);
    addPart(intactGroup, trackGeo(createRoundedBox(0.4, 0.96, 0.08, 0.03, 2)), mBanner, 0.84, 1.2, 1.49);

    addBrazier(-0.78, 0.96, 1.56);
    addBrazier(0.78, 0.96, 1.56);
  } else {
    // Sculpted Tapered Watchtower + Corner Quoins + Corbelled Parapet & Merlons!
    addPart(intactGroup, trackGeo(createRoundedBox(2.44, 0.3, 2.44, 0.1, 3)), mStoneD, 0, 0.15, 0);
    addPart(
      intactGroup,
      trackGeo(
        createSculptedLathe(
          [
            [1.24, -1.08],
            [1.14, -0.2],
            [1.04, 0.85],
            [1.12, 1.08],
          ],
          12,
        ),
      ),
      mStoneL,
      0,
      1.34,
      0,
      0,
      Math.PI / 8,
      0,
    );
    addPart(
      intactGroup,
      trackGeo(createSculptedLathe([[1.08, -0.16], [1.22, 0.08], [1.18, 0.18]], 12)),
      mStoneD,
      0,
      2.52,
      0,
      0,
      Math.PI / 8,
      0,
    );
    const merlG = trackGeo(createRoundedBox(0.36, 0.28, 0.24, 0.05, 2));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      addPart(intactGroup, merlG, mStoneL, Math.cos(a) * 1.02, 2.83, Math.sin(a) * 1.02, 0, -a + Math.PI / 2, 0);
    }
    addPart(intactGroup, trackGeo(createRoundedBox(0.76, 0.92, 0.2, 0.06, 2)), mWood, 0, 0.68, 1.01);
    addPart(intactGroup, trackGeo(createRoundedBox(0.48, 0.86, 0.08, 0.03, 2)), mBanner, 0, 1.9, 1.07);
    addPart(intactGroup, trackGeo(createRoundedBox(0.52, 0.1, 0.12, 0.03, 2)), mTrim, 0, 2.34, 1.08);
    addBrazier(0.54, 0.94, 1.14);
  }

  // Painted Branching Stone Fracture Decals on Front & Rear Faces (revealed <65% & <35% HP)
  const damageMarks: THREE.Object3D[] = [];
  const mCrackLight = new THREE.MeshBasicMaterial({
    map: getCrackDecalTexture(false),
    transparent: true,
    opacity: 0.92,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    depthWrite: false,
  });
  const mCrackHeavy = new THREE.MeshBasicMaterial({
    map: getCrackDecalTexture(true),
    transparent: true,
    opacity: 0.96,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    depthWrite: false,
  });
  extraMats.push(mCrackLight, mCrackHeavy);

  const mkCrackStage = (mat: THREE.Material, yPos: number, offsetAngle: number, xOff: number) => {
    const grp = new THREE.Group();
    grp.visible = false;
    if (isKing) {
      const g = trackGeo(new THREE.PlaneGeometry(0.95, 0.95));
      const f = new THREE.Mesh(g, mat);
      f.position.set(xOff * 0.45, 1.56, 1.485);
      const b = new THREE.Mesh(g, mat);
      b.position.set(-xOff * 0.65, yPos, -1.485);
      b.rotation.y = Math.PI;
      grp.add(f, b);
    } else {
      const arcG = trackGeo(new THREE.CylinderGeometry(1.13, 1.19, 1.02, 8, 1, true, -0.45, 0.9));
      const f = new THREE.Mesh(arcG, mat);
      f.position.set(0, yPos, 0);
      f.rotation.y = offsetAngle;
      const b = new THREE.Mesh(arcG, mat);
      b.position.set(0, yPos, 0);
      b.rotation.y = Math.PI - offsetAngle;
      grp.add(f, b);
    }
    intactGroup.add(grp);
    return grp;
  };
  damageMarks.push(mkCrackStage(mCrackLight, 1.38, -0.58, -0.8), mkCrackStage(mCrackHeavy, 1.24, 0.58, 0.8));

  // 2-Segment Waving Pennant Banner!
  const poleX = isKing ? 1.28 : 0.54;
  const poleY = isKing ? 2.82 : 2.9;
  const poleZ = isKing ? 0.9 : 0.0;
  addPart(intactGroup, trackGeo(createSculptedLathe([[0.036, -0.58], [0.028, 0.58]], 7)), mWood, poleX, poleY + 0.52, poleZ);
  addPart(intactGroup, trackGeo(new THREE.SphereGeometry(0.072, 8, 8)), mTrim, poleX, poleY + 1.14, poleZ);
  const flagGeo = trackGeo(createRoundedBox(0.42, 0.34, 0.045, 0.015, 2));
  flagGeo.translate(0.21, 0, 0);
  const flagMesh = addPart(intactGroup, flagGeo, mPrimary, poleX, poleY + 0.9, poleZ);
  const flagTipGeo = trackGeo(createRoundedBox(0.34, 0.28, 0.04, 0.015, 2));
  flagTipGeo.translate(0.17, 0, 0);
  const flagTip = addPart(flagMesh, flagTipGeo, mPrimary, 0.4, 0, 0);

  // Live 3D Battlement Defender!
  const defenderPivot = new THREE.Group();
  defenderPivot.position.set(isKing ? 0 : -0.15, isKing ? 2.18 : 2.68, isKing ? 0.95 : 0.15);
  intactGroup.add(defenderPivot);
  addPart(defenderPivot, trackGeo(createSculptedLathe([[0.21, 0], [0.16, 0.42]], 10)), mPrimary, 0, 0, 0);
  addPart(defenderPivot, trackGeo(new THREE.SphereGeometry(0.19, 10, 8)), mSkin, 0, 0.56, 0);
  addPart(defenderPivot, trackGeo(new THREE.SphereGeometry(0.2, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56)), isKing ? mTrim : mMetal, 0, 0.6, 0);
  const defenderArm = new THREE.Group();
  defenderArm.position.set(0.2, 0.38, 0.05);
  defenderPivot.add(defenderArm);
  if (isKing) {
    addPart(defenderArm, trackGeo(createRoundedBox(0.07, 0.07, 0.54, 0.02, 2)), mTrim, 0, 0, 0.24);
  } else {
    addPart(defenderArm, trackGeo(new THREE.TorusGeometry(0.22, 0.032, 6, 12, Math.PI * 1.1)), mWood, -0.05, 0, 0.2, 0, Math.PI / 2, -Math.PI * 0.55);
  }

  // Charred Scorch Crater + Sculpted Mossy Beveled Rubble Pile!
  const rubbleGroup = new THREE.Group();
  rubbleGroup.visible = false;
  root.add(rubbleGroup);

  const craterSize = isKing ? 5.8 : 4.5;
  const craterGeo = trackGeo(new THREE.PlaneGeometry(craterSize, craterSize));
  craterGeo.rotateX(-Math.PI / 2);
  const craterMat = new THREE.MeshBasicMaterial({
    map: getScorchCraterTexture(),
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });
  extraMats.push(craterMat);
  const crater = new THREE.Mesh(craterGeo, craterMat);
  crater.position.y = 0.035;
  rubbleGroup.add(crater);

  const slabR = isKing ? 1.55 : 1.08;
  addPart(rubbleGroup, trackGeo(createSculptedLathe([[slabR * 1.15, 0], [slabR * 1.05, 0.22], [slabR * 0.78, 0.28]], 12)), mStoneD, 0, 0, 0);
  const rubbleBlocks: Array<[number, number, number, number, number]> = [
    [-0.45, 0.35, 0.32, 0.72, 0.2],
    [0.52, 0.3, -0.25, 0.65, -0.35],
    [-0.18, 0.48, -0.42, 0.58, 0.5],
    [0.12, 0.32, 0.56, 0.54, -0.2],
    [0.35, 0.55, 0.15, 0.44, 0.7],
    [-0.65, 0.24, -0.1, 0.42, 0.3],
  ];
  for (let idx = 0; idx < rubbleBlocks.length; idx++) {
    const [rx, ry, rz, sz, tilt] = rubbleBlocks[idx];
    addPart(
      rubbleGroup,
      trackGeo(createRoundedBox(sz, sz * 0.72, sz * 0.85, 0.08, 2)),
      rx + rz > 0 ? mStoneL : mStoneD,
      rx,
      ry,
      rz,
      tilt,
      tilt * 1.4,
      -tilt * 0.8,
    );
  }
  const mRock1 = buildMossyBoulder(0.85, 11);
  mRock1.position.set(-0.78, 0.22, 0.45);
  const mRock2 = buildMossyBoulder(0.7, 29);
  mRock2.position.set(0.72, 0.18, 0.38);
  rubbleGroup.add(mRock1, mRock2);
  addPart(rubbleGroup, trackGeo(createRoundedBox(1.18, 0.14, 0.16, 0.04, 2)), mWood, -0.22, 0.46, 0.18, 0.25, 0.6, -0.35);
  addPart(rubbleGroup, trackGeo(createRoundedBox(0.65, 0.42, 0.05, 0.02, 2)), mPrimary, 0.24, 0.44, 0.34, -0.75, 0.3, 0.25);

  return {
    root,
    intactGroup,
    rubbleGroup,
    defenderPivot,
    defenderArm,
    flagMesh,
    flagTip,
    flames,
    damageMarks,
    materials: mats,
    isKing,
    isPlayer,
    dispose: () => {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const em of extraMats) em.dispose();
      mRock1.geometry.dispose();
      (mRock1.material as THREE.Material).dispose();
      mRock2.geometry.dispose();
      (mRock2.material as THREE.Material).dispose();
    },
  };
}

export function animateTowerRig(rig: TowerRig3D, tw: TowerState, visualTime: number): void {
  if (tw.destroyed) {
    if (tw.collapseTimer > 0) {
      const collapseFrac = tw.collapseTimer / 0.78;
      if (collapseFrac > 0.38) {
        rig.intactGroup.visible = true;
        rig.rubbleGroup.visible = false;
        const sink = (1 - collapseFrac) * 1.8;
        rig.intactGroup.position.set(
          (Math.random() - 0.5) * 0.22 * collapseFrac,
          -sink,
          (Math.random() - 0.5) * 0.22 * collapseFrac,
        );
        rig.intactGroup.scale.set(1 + (1 - collapseFrac) * 0.16, Math.max(0.38, collapseFrac), 1 + (1 - collapseFrac) * 0.16);
      } else {
        rig.intactGroup.visible = false;
        rig.rubbleGroup.visible = true;
        const settle = 1 + (collapseFrac / 0.38) * 0.18;
        rig.rubbleGroup.scale.set(settle, Math.max(0.75, 2 - settle), settle);
      }
    } else {
      rig.intactGroup.visible = false;
      rig.rubbleGroup.visible = true;
      rig.rubbleGroup.scale.setScalar(1);
    }
    return;
  }

  rig.intactGroup.visible = true;
  rig.rubbleGroup.visible = false;

  const hpRatio = tw.hp / Math.max(1, tw.maxHp);
  if (rig.damageMarks[0]) rig.damageMarks[0].visible = hpRatio < 0.65;
  if (rig.damageMarks[1]) rig.damageMarks[1].visible = hpRatio < 0.35;

  // Elastic damped Clash squash-and-stretch hit wobble!
  const hitPulse = tw.hitFlash > 0 ? tw.hitFlash / 0.16 : 0;
  const elastic = Math.sin((1 - hitPulse) * Math.PI * 2.5) * hitPulse;
  const fireKick = tw.fireFlash > 0 ? tw.fireFlash / 0.2 : 0;
  const sx = 1 + hitPulse * 0.08 + elastic * 0.045 + fireKick * 0.03;
  const sy = 1 - hitPulse * 0.07 - elastic * 0.04 - fireKick * 0.04;
  rig.intactGroup.position.set(0, 0, 0);
  rig.intactGroup.scale.set(sx, sy, sx);

  // 2-Segment Waving Fabric Flag!
  const fWave = Math.sin(visualTime * 6.4 + tw.x * 0.1);
  rig.flagMesh.rotation.y = fWave * 0.32;
  rig.flagMesh.rotation.z = Math.cos(visualTime * 4.8 + tw.y * 0.08) * 0.08;
  if (rig.flagTip) {
    rig.flagTip.rotation.y = Math.sin(visualTime * 6.4 + tw.x * 0.1 - 1.0) * 0.42;
  }

  // Dancing Brazier Torch Flames!
  for (let i = 0; i < rig.flames.length; i++) {
    const fl = rig.flames[i];
    const pulse = 0.88 + Math.sin(visualTime * 17 + i * 2.1 + tw.x) * 0.24;
    fl.scale.set(pulse, 0.9 + Math.cos(visualTime * 21 + i) * 0.26, pulse);
  }

  rig.defenderPivot.visible = !rig.isKing || tw.awake;
  if (tw.fireFlash > 0) {
    rig.defenderArm.rotation.x = -0.85 - fireKick * 0.55;
    rig.defenderPivot.rotation.y = Math.sin(visualTime * 4) * 0.15;
  } else {
    rig.defenderArm.rotation.x = Math.sin(visualTime * 2.5 + tw.x) * 0.15;
    rig.defenderPivot.rotation.y = Math.sin(visualTime * 1.4 + tw.x) * 0.35;
  }

  for (const m of rig.materials) {
    m.emissive.setRGB(hitPulse * 0.24, hitPulse * 0.19, hitPulse * 0.11);
  }
}

export function buildCardModelClone(
  card: CardDef,
  side: Side,
  arenaId: ArenaId,
  ghost = false,
): FighterRig3D {
  return createFighterRig(card.id, card.spriteKey, side, arenaId, ghost);
}
