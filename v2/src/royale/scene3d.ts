import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { ArenaDef, CardDef, RoyaleState } from './types.ts';
import { clampToPlayerDeploy, getRiverHalfWidth, getWalkableBounds, isPlayerPocketUnlocked } from './engine.ts';
import {
  animateFighterRig,
  animateTowerRig,
  buildCardModelClone,
  createFighterRig,
  createTowerRig,
  getFactionPalette,
  getWoodMaps,
} from './models3d.ts';
import type { FighterRig3D, TowerRig3D } from './models3d.ts';
import {
  createArenaTerrainTexture,
  createBridgeCobbleMaps,
  createRoofStripedMap,
  createStoneMasonryMaps,
  createStylizedWaterMaterial,
  getCannaeRiverOffsetZ,
  getSoftContactShadowTexture,
} from './textures3d.ts';
import {
  buildClashCypress,
  buildClashOliveTree,
  buildClashShrubCluster,
  buildClashUmbrellaPine,
  buildMossyBoulder,
  clashMetalMat,
  clashVinylMat,
  createPropAoDisc,
  createRoundedBox,
  createSculptedLathe,
  createTaperedSplineGeo,
  ensureVinylColors,
  getCrescentSlashTexture,
  getDustPuffTexture,
  getLanceFlashTexture,
  getSmokePuffTexture,
  getStarburstTexture,
  getTorchGlowTexture,
  paintVinylGradient,
} from './sculpt3d.ts';

const ARENA_SCALE = 0.05; // 480x760 -> 24x38 Three.js world units

export function arenaToWorldX(lx: number): number {
  return (lx - 240) * ARENA_SCALE;
}

export function arenaToWorldZ(ly: number): number {
  return (ly - 380) * ARENA_SCALE;
}

export interface SceneDeployPreview {
  card: CardDef;
  x: number;
  y: number;
  valid: boolean;
}

export class RoyaleScene3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;

  private envGroup = new THREE.Group();
  private zoneGroup = new THREE.Group();
  private actorGroup = new THREE.Group();
  private vfxGroup = new THREE.Group();
  private previewGroup = new THREE.Group();
  private atmoGroup = new THREE.Group();

  private fighterRigs = new Map<number, FighterRig3D>();
  private towerRigs = new Map<string, TowerRig3D>();
  private dyingMeshes = new Map<number, { rig: FighterRig3D; soul: THREE.Mesh }>();

  private terrainTex: THREE.CanvasTexture | null = null;
  private bridgeStoneTex: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null = null;
  private waterMat: THREE.ShaderMaterial | null = null;

  private wheatSway: THREE.Object3D[] = [];
  private treeSway: THREE.Object3D[] = [];
  private campFlames: THREE.Mesh[] = [];
  private cloudShadows: THREE.Mesh[] = [];
  private soaringBirds: Array<{ root: THREE.Group; wingL: THREE.Mesh; wingR: THREE.Mesh; speed: number; offsetZ: number }> = [];

  private deployMainPlane: THREE.Mesh;
  private deployIsCurved = false;
  private deployPocketL: THREE.Mesh;
  private deployPocketR: THREE.Mesh;
  private previewSpellRing: THREE.Mesh;
  private previewSpellFill: THREE.Mesh;
  private previewRangeRing: THREE.Mesh;
  private previewDropRing: THREE.Mesh;
  private previewDropFill: THREE.Mesh;
  private previewGhostCardKey = '';
  private previewGhostRigs: FighterRig3D[] = [];

  private baseCamPos = new THREE.Vector3(0, 34, 31);
  private lookTarget = new THREE.Vector3(0, 0, 0.7);
  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private rayHit = new THREE.Vector3();

  private currentArenaId = '';
  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private viewW = 480;
  private viewH = 760;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x529c34);
    this.scene.fog = new THREE.Fog(0x7ac7d6, 95, 185);

    // Balanced Studio PBR IBL so metallics glint cleanly without washing out rich colors!
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    this.scene.environmentIntensity = 0.22;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(34, 480 / 760, 1, 180);

    // 3-Point Clash Diorama Lighting: Cool Mediterranean Sky + Warm Golden Key Sun + Golden Rim
    this.hemiLight = new THREE.HemisphereLight(0x8dd6ff, 0x22463a, 0.5);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffeec2, 2.3);
    this.sunLight.position.set(-24, 22, 10);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.left = -16;
    this.sunLight.shadow.camera.right = 16;
    this.sunLight.shadow.camera.top = 22;
    this.sunLight.shadow.camera.bottom = -22;
    this.sunLight.shadow.camera.near = 6;
    this.sunLight.shadow.camera.far = 90;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.035;
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0xffe2a8, 0.55);
    this.rimLight.position.set(16, 14, -22);
    this.scene.add(this.rimLight);

    this.scene.add(
      this.envGroup,
      this.zoneGroup,
      this.actorGroup,
      this.vfxGroup,
      this.previewGroup,
      this.atmoGroup,
    );

    const deployMat = new THREE.MeshBasicMaterial({
      color: 0x6ef7a2,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    const pocketMat = new THREE.MeshBasicMaterial({
      color: 0xffdf6b,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    this.deployMainPlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), deployMat);
    this.deployMainPlane.rotation.x = -Math.PI / 2;
    this.deployMainPlane.position.y = 0.05;

    this.deployPocketL = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), pocketMat);
    this.deployPocketL.rotation.x = -Math.PI / 2;
    this.deployPocketL.position.y = 0.055;

    this.deployPocketR = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), pocketMat);
    this.deployPocketR.rotation.x = -Math.PI / 2;
    this.deployPocketR.position.y = 0.055;

    this.previewSpellRing = new THREE.Mesh(
      new THREE.RingGeometry(0.84, 1.0, 32),
      new THREE.MeshBasicMaterial({
        color: 0xffd24d,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    );
    this.previewSpellRing.rotation.x = -Math.PI / 2;
    this.previewSpellRing.position.y = 0.09;
    this.previewSpellRing.visible = false;

    this.previewSpellFill = new THREE.Mesh(
      new THREE.CircleGeometry(0.84, 32),
      new THREE.MeshBasicMaterial({
        color: 0xffd24d,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      }),
    );
    this.previewSpellFill.rotation.x = -Math.PI / 2;
    this.previewSpellFill.position.y = 0.085;
    this.previewSpellFill.visible = false;

    this.previewRangeRing = new THREE.Mesh(
      new THREE.RingGeometry(0.93, 1.0, 40),
      new THREE.MeshBasicMaterial({
        color: 0x8ef5b2,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
      }),
    );
    this.previewRangeRing.rotation.x = -Math.PI / 2;
    this.previewRangeRing.position.y = 0.08;
    this.previewRangeRing.visible = false;

    this.previewDropRing = new THREE.Mesh(
      new THREE.RingGeometry(0.76, 0.96, 28),
      new THREE.MeshBasicMaterial({
        color: 0x82ffae,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.86,
        depthWrite: false,
      }),
    );
    this.previewDropRing.rotation.x = -Math.PI / 2;
    this.previewDropRing.position.y = 0.085;
    this.previewDropRing.visible = false;

    this.previewDropFill = new THREE.Mesh(
      new THREE.CircleGeometry(0.76, 28),
      new THREE.MeshBasicMaterial({
        color: 0x82ffae,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      }),
    );
    this.previewDropFill.rotation.x = -Math.PI / 2;
    this.previewDropFill.position.y = 0.08;
    this.previewDropFill.visible = false;

    this.previewGroup.add(
      this.deployMainPlane,
      this.deployPocketL,
      this.deployPocketR,
      this.previewSpellFill,
      this.previewSpellRing,
      this.previewRangeRing,
      this.previewDropFill,
      this.previewDropRing,
    );
  }

  resize(width: number, height: number): void {
    this.viewW = Math.max(240, width);
    this.viewH = Math.max(320, height);
    const aspect = this.viewW / this.viewH;
    this.renderer.setSize(this.viewW, this.viewH, false);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();

    // Heroic 47-deg Clash Isometric Elevation! (~25% closer & larger miniatures/castles on iPhone!)
    const halfV = THREE.MathUtils.degToRad(this.camera.fov * 0.5);
    const tanV = Math.tan(halfV);
    const tanH = tanV * Math.max(0.55, aspect);
    const dist = Math.max(40, 12.1 / tanH);
    const pitch = THREE.MathUtils.degToRad(47);
    const lookZ = 0.6;

    this.lookTarget.set(0, 0, lookZ);
    this.baseCamPos.set(0, dist * Math.sin(pitch), lookZ + dist * Math.cos(pitch));
    this.camera.position.copy(this.baseCamPos);
    this.camera.lookAt(this.lookTarget);
  }

  screenToArena(clientX: number, clientY: number): { x: number; y: number; inside: boolean } {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const inside =
      clientX >= rect.left &&
      clientX <= rect.left + rect.width &&
      clientY >= rect.top &&
      clientY <= rect.top + rect.height;
    const ndcX = ((clientX - rect.left) / (rect.width || 1)) * 2 - 1;
    const ndcY = -(((clientY - rect.top) / (rect.height || 1)) * 2 - 1);

    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const hit = this.raycaster.ray.intersectPlane(this.groundPlane, this.rayHit);
    if (!hit) return { x: 240, y: 540, inside: false };

    const lx = hit.x / ARENA_SCALE + 240;
    const ly = hit.z / ARENA_SCALE + 380;
    return { x: lx, y: ly, inside };
  }

  projectToScreen(lx: number, ly: number, worldY = 0): { x: number; y: number } {
    const v = new THREE.Vector3(arenaToWorldX(lx), worldY, arenaToWorldZ(ly));
    v.project(this.camera);
    return {
      x: (v.x * 0.5 + 0.5) * this.viewW,
      y: (-v.y * 0.5 + 0.5) * this.viewH,
    };
  }

  private clearGroup(g: THREE.Group): void {
    while (g.children.length > 0) {
      const child = g.children[0];
      g.remove(child);
      child.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry && !(obj as THREE.Sprite).isSprite) mesh.geometry.dispose();
        if (mesh.material) {
          if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
          else mesh.material.dispose();
        }
      });
    }
  }

  rebuildArena(state: RoyaleState): void {
    const a = state.arena;
    this.currentArenaId = a.id;

    for (const r of this.fighterRigs.values()) {
      this.actorGroup.remove(r.root);
      r.dispose();
    }
    this.fighterRigs.clear();

    for (const d of this.dyingMeshes.values()) {
      this.actorGroup.remove(d.rig.root);
      this.actorGroup.remove(d.soul);
      d.rig.dispose();
      d.soul.geometry.dispose();
      (d.soul.material as THREE.Material).dispose();
    }
    this.dyingMeshes.clear();

    for (const tr of this.towerRigs.values()) {
      this.actorGroup.remove(tr.root);
      tr.dispose();
    }
    this.towerRigs.clear();

    this.clearGhostPreview();
    this.clearGroup(this.envGroup);
    this.clearGroup(this.zoneGroup);
    this.clearGroup(this.atmoGroup);

    // Fit deploy highlight cleanly to Cannae's curved south riverbank
    this.deployMainPlane.geometry.dispose();
    if (a.id === 'cannae') {
      const b = getWalkableBounds(a);
      const minWX = arenaToWorldX(b.minX);
      const maxWX = arenaToWorldX(b.maxX);
      const botWZ = arenaToWorldZ(b.maxY);
      const halfWZ = (getRiverHalfWidth(a) + 8) * ARENA_SCALE;
      const riverCenterZ = arenaToWorldZ(a.riverY);
      const shape = new THREE.Shape();
      for (let i = 0; i <= 48; i++) {
        const wx = minWX + (i / 48) * (maxWX - minWX);
        const topWZ = riverCenterZ + getCannaeRiverOffsetZ(wx) + halfWZ;
        if (i === 0) shape.moveTo(wx, -topWZ);
        else shape.lineTo(wx, -topWZ);
      }
      shape.lineTo(maxWX, -botWZ);
      shape.lineTo(minWX, -botWZ);
      shape.closePath();
      this.deployMainPlane.geometry = new THREE.ShapeGeometry(shape);
      this.deployMainPlane.scale.set(1, 1, 1);
      this.deployMainPlane.position.set(0, 0.055, 0);
      this.deployIsCurved = true;
    } else {
      this.deployMainPlane.geometry = new THREE.PlaneGeometry(1, 1);
      this.deployIsCurved = false;
    }

    if (this.terrainTex) {
      this.terrainTex.dispose();
      this.terrainTex = null;
    }
    if (this.bridgeStoneTex) {
      this.bridgeStoneTex.map.dispose();
      this.bridgeStoneTex.bumpMap.dispose();
      this.bridgeStoneTex = null;
    }
    if (this.waterMat) {
      this.waterMat.dispose();
      this.waterMat = null;
    }

    this.wheatSway = [];
    this.treeSway = [];
    this.campFlames = [];
    this.cloudShadows = [];
    this.soaringBirds = [];

    if (a.id === 'agincourt') {
      this.scene.background = new THREE.Color(0x417e2d);
      this.scene.fog = new THREE.Fog(0x527885, 92, 180);
      this.sunLight.color.setHex(0xdcebff);
      this.sunLight.intensity = 1.95;
      this.hemiLight.color.setHex(0xcbe2ff);
    } else if (a.id === 'thermopylae') {
      this.scene.background = new THREE.Color(0x8b9c43);
      this.scene.fog = new THREE.Fog(0x88cde0, 95, 185);
      this.sunLight.color.setHex(0xfff0c4);
      this.sunLight.intensity = 2.35;
      this.hemiLight.color.setHex(0xbbeeff);
    } else {
      this.scene.background = new THREE.Color(0x589438);
      this.scene.fog = new THREE.Fog(0x7dc6d8, 110, 210);
      this.sunLight.color.setHex(0xffeec2);
      this.sunLight.intensity = 2.3;
      this.hemiLight.color.setHex(0x8dd6ff);
    }

    // 1. Outer Endless Meadow Apron + Exact Bespoke 1024x1536 Painted Terrain Plane (48x72)!
    const apronMat = new THREE.MeshStandardMaterial({
      color: a.id === 'agincourt' ? 0x4b892e : a.id === 'thermopylae' ? 0x99a646 : 0x589438,
      roughness: 0.9,
    });
    const apron = new THREE.Mesh(new THREE.PlaneGeometry(110, 140), apronMat);
    apron.rotation.x = -Math.PI / 2;
    apron.position.y = -0.02;
    this.envGroup.add(apron);

    this.terrainTex = createArenaTerrainTexture(a);
    const groundMat = new THREE.MeshStandardMaterial({
      map: this.terrainTex,
      roughness: 0.88,
      metalness: 0.0,
    });
    const terrain = new THREE.Mesh(new THREE.PlaneGeometry(48, 72), groundMat);
    terrain.rotation.x = -Math.PI / 2;
    terrain.position.y = 0.0;
    terrain.receiveShadow = true;
    this.envGroup.add(terrain);

    // 2. Custom GLSL Stylized Animated Water River / Coastal Aegean Sea!
    const riverZ = arenaToWorldZ(a.riverY);
    const riverD = a.riverHeight * ARENA_SCALE + 0.55;
    const b0X = arenaToWorldX(a.bridges[0].x);
    const b1X = arenaToWorldX(a.bridges[1].x);
    this.waterMat = createStylizedWaterMaterial(b0X, b1X, a.id === 'thermopylae');

    if (a.id !== 'thermopylae') {
      const riverGeo = new THREE.PlaneGeometry(76, a.id === 'cannae' ? riverD + 0.3 : riverD, a.id === 'cannae' ? 64 : 1, 1);
      riverGeo.rotateX(-Math.PI / 2);
      if (a.id === 'cannae') {
        const pos = riverGeo.getAttribute('position');
        for (let i = 0; i < pos.count; i++) {
          const wx = pos.getX(i);
          pos.setZ(i, pos.getZ(i) + getCannaeRiverOffsetZ(wx));
        }
        riverGeo.computeVertexNormals();
      }
      const riverMesh = new THREE.Mesh(riverGeo, this.waterMat);
      riverMesh.position.set(0, 0.035, riverZ);
      this.envGroup.add(riverMesh);

      if (a.id === 'cannae') {
        // Tuck smooth sculpted riverbank mossy boulders along the curved Aufidus banks
        const bankXs = [-10.4, -8.8, -3.9, -2.0, 1.8, 3.8, 8.9, 10.6];
        for (let i = 0; i < bankXs.length; i++) {
          const wx = bankXs[i];
          const side = i % 2 === 0 ? -1 : 1;
          const b = buildMossyBoulder(0.62 + (i % 3) * 0.14, 101 + i);
          b.position.set(wx, 0.14, riverZ + getCannaeRiverOffsetZ(wx) + side * (riverD * 0.56));
          this.envGroup.add(b);
        }
      }
    } else {
      const seaW = 16;
      const seaX = arenaToWorldX(a.seaLeftWidth ?? 74) - seaW * 0.5 - 0.3;
      const seaMesh = new THREE.Mesh(new THREE.PlaneGeometry(seaW, 108), this.waterMat);
      seaMesh.rotation.x = -Math.PI / 2;
      seaMesh.position.set(seaX, 0.035, 0);
      this.envGroup.add(seaMesh);

      // Thermopylae rocky cliff wall & Sea Gate masonry choke wall
      const cliffStone = createStoneMasonryMaps('#d4ac74', '#9c784a');
      const cliffMat = new THREE.MeshStandardMaterial({
        map: cliffStone.map,
        bumpMap: cliffStone.bumpMap,
        bumpScale: 0.08,
        roughness: 0.88,
      });
      const cliff = new THREE.Mesh(new THREE.BoxGeometry(9, 2.3, 108), cliffMat);
      cliff.position.set(16.2, 1.05, 0);
      cliff.castShadow = true;
      cliff.receiveShadow = true;
      this.envGroup.add(cliff);

      const passWall = new THREE.Mesh(
        new THREE.BoxGeometry(7.2, 0.95, 0.95),
        new THREE.MeshStandardMaterial({ map: cliffStone.map, bumpMap: cliffStone.bumpMap, bumpScale: 0.07, roughness: 0.85 }),
      );
      passWall.position.set(arenaToWorldX(255), 0.48, riverZ);
      passWall.castShadow = true;
      passWall.receiveShadow = true;
      this.envGroup.add(passWall);
    }

    // 3. Sculpted 3D Arched Masonry Bridges with Travertine Cobbles & Soft Glow Lanterns!
    this.bridgeStoneTex =
      a.id === 'cannae'
        ? createBridgeCobbleMaps()
        : createStoneMasonryMaps(
            a.id === 'agincourt' ? '#aba496' : '#eee0bd',
            a.id === 'agincourt' ? '#736c60' : '#b8a378',
          );
    const woodMaps = getWoodMaps();
    const deckMat =
      a.id === 'agincourt'
        ? clashVinylMat(0xffffff, { map: woodMaps.map, bumpMap: woodMaps.bumpMap, bumpScale: 0.06, roughness: 0.72 })
        : clashVinylMat(0xffffff, { map: this.bridgeStoneTex.map, bumpMap: this.bridgeStoneTex.bumpMap, bumpScale: 0.06, roughness: 0.74 });
    const stoneTrimMat = clashVinylMat(a.id === 'agincourt' ? 0x6b645a : 0xd0ba8e, {
      bumpMap: this.bridgeStoneTex.bumpMap,
      bumpScale: 0.05,
      roughness: 0.78,
    });
    const darkArchMat = new THREE.MeshStandardMaterial({ color: 0x1a2c38, roughness: 0.9 });
    const lanternMat = new THREE.MeshBasicMaterial({ color: 0xffdf78 });
    const bridgeHaloMat = new THREE.SpriteMaterial({
      map: getTorchGlowTexture(),
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    for (const br of a.bridges) {
      const bx = arenaToWorldX(br.x);
      const bw = br.w * ARENA_SCALE;
      const bd = br.h * ARENA_SCALE + 0.55;
      const brGrp = new THREE.Group();
      const brZ = riverZ + (a.id === 'cannae' ? getCannaeRiverOffsetZ(bx) : 0);
      brGrp.position.set(bx, 0, brZ);

      // Cambered beveled stepped approach deck + raised arched center span
      const baseSpan = new THREE.Mesh(ensureVinylColors(createRoundedBox(bw, 0.26, bd, 0.07, 2)), deckMat);
      baseSpan.position.y = 0.14;
      baseSpan.castShadow = true;
      baseSpan.receiveShadow = true;
      brGrp.add(baseSpan);

      const hump = new THREE.Mesh(ensureVinylColors(createRoundedBox(bw * 0.92, 0.22, bd * 0.58, 0.08, 2)), deckMat);
      hump.position.y = 0.27;
      hump.castShadow = true;
      hump.receiveShadow = true;
      brGrp.add(hump);

      // Clean recessed stone arch underbridge
      const underArch = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.94, 0.16, bd * 0.72), darkArchMat);
      underArch.position.y = 0.05;
      brGrp.add(underArch);

      for (const sx of [-bw * 0.48, bw * 0.48]) {
        const wall = new THREE.Mesh(ensureVinylColors(createRoundedBox(0.32, 0.44, bd, 0.06, 2)), stoneTrimMat);
        wall.position.set(sx, 0.4, 0);
        wall.castShadow = true;
        wall.receiveShadow = true;
        brGrp.add(wall);

        const cap = new THREE.Mesh(ensureVinylColors(createRoundedBox(0.38, 0.13, bd + 0.12, 0.04, 2)), stoneTrimMat);
        cap.position.set(sx, 0.63, 0);
        brGrp.add(cap);

        const midPost = new THREE.Mesh(ensureVinylColors(createRoundedBox(0.42, 0.58, 0.48, 0.07, 2)), stoneTrimMat);
        midPost.position.set(sx, 0.36, 0);
        midPost.castShadow = true;
        brGrp.add(midPost);

        if (a.id === 'cannae') {
          for (const kz of [-bd * 0.23, bd * 0.23]) {
            const keystone = new THREE.Mesh(ensureVinylColors(createRoundedBox(0.38, 0.2, 0.34, 0.05, 2)), stoneTrimMat);
            keystone.position.set(sx, 0.66, kz);
            brGrp.add(keystone);
          }
        }

        for (const sz of [-bd * 0.44, bd * 0.44]) {
          const pier = new THREE.Mesh(ensureVinylColors(createRoundedBox(0.48, 0.74, 0.48, 0.08, 2)), stoneTrimMat);
          pier.position.set(sx, 0.46, sz);
          pier.castShadow = true;
          brGrp.add(pier);

          const orb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), lanternMat);
          orb.position.set(sx, 0.92, sz);
          const capTop = new THREE.Mesh(ensureVinylColors(createSculptedLathe([[0.18, -0.08], [0.1, 0.04], [0.01, 0.1]], 4)), stoneTrimMat);
          capTop.position.set(sx, 1.04, sz);
          capTop.rotation.y = Math.PI / 4;
          const halo = new THREE.Sprite(bridgeHaloMat);
          halo.position.set(sx, 0.92, sz);
          halo.scale.setScalar(0.72);
          brGrp.add(orb, capTop, halo);
        }
      }
      this.envGroup.add(brGrp);
    }

    // 4. Sculpted Organic High Ground Knoll & Graceful Swaying Wheat Stalks!
    for (const z of a.zones) {
      const zx = arenaToWorldX(z.x + z.w * 0.5);
      const zz = arenaToWorldZ(z.y + z.h * 0.5);
      const zw = z.w * ARENA_SCALE;
      const zd = z.h * ARENA_SCALE;

      if (z.kind === 'highground') {
        if (a.id === 'cannae') {
          const knollShape = new THREE.Shape();
          const pts = 24;
          for (let i = 0; i <= pts; i++) {
            const ang = (i / pts) * Math.PI * 2;
            const lobe = 1 + 0.08 * Math.sin(ang * 3 + 0.5) + 0.04 * Math.cos(ang * 5);
            const px = Math.cos(ang) * zw * 0.5 * lobe;
            const pz = Math.sin(ang) * zd * 0.5 * lobe;
            if (i === 0) knollShape.moveTo(px, pz);
            else knollShape.lineTo(px, pz);
          }
          const rockGeo = paintVinylGradient(
            new THREE.ExtrudeGeometry(knollShape, {
              depth: 0.24,
              bevelEnabled: true,
              bevelThickness: 0.08,
              bevelSize: 0.16,
              bevelSegments: 2,
            }),
            0xf6e6c4,
            0xc8ae7c,
            0x6e6c54,
          );
          rockGeo.rotateX(Math.PI / 2);
          rockGeo.computeVertexNormals();
          const knollRock = new THREE.Mesh(
            rockGeo,
            clashVinylMat(0xc4a874, { roughness: 0.86, rimStrength: 0.14 }),
          );
          knollRock.position.set(zx, 0.24, zz);
          knollRock.castShadow = true;
          knollRock.receiveShadow = true;

          const capGeo = paintVinylGradient(
            new THREE.ExtrudeGeometry(knollShape, {
              depth: 0.12,
              bevelEnabled: true,
              bevelThickness: 0.06,
              bevelSize: 0.04,
              bevelSegments: 2,
            }),
            0xa8df60,
            0x79c644,
            0x458038,
          );
          capGeo.rotateX(Math.PI / 2);
          capGeo.computeVertexNormals();
          const knollCap = new THREE.Mesh(
            capGeo,
            clashVinylMat(0xffffff, { roughness: 0.78, rimStrength: 0.2 }),
          );
          knollCap.scale.set(0.92, 1, 0.92);
          knollCap.position.set(zx, 0.38, zz);
          knollCap.receiveShadow = true;

          this.zoneGroup.add(knollRock, knollCap);

          // Skirt limestone boulders + shrub accents cleanly along the west/outer rim
          const b1 = buildMossyBoulder(0.68, 301);
          b1.position.set(zx - zw * 0.45, 0.16, zz - zd * 0.18);
          const b2 = buildMossyBoulder(0.56, 302);
          b2.position.set(zx - zw * 0.38, 0.15, zz + zd * 0.3);
          const b3 = buildMossyBoulder(0.52, 303);
          b3.position.set(zx + zw * 0.42, 0.14, zz + zd * 0.28);
          const s1 = buildClashShrubCluster(0.74, 304);
          s1.position.set(zx - zw * 0.48, 0.06, zz + zd * 0.05);
          const s2 = buildClashShrubCluster(0.64, 305);
          s2.position.set(zx - zw * 0.16, 0.06, zz + zd * 0.45);
          this.zoneGroup.add(b1, b2, b3, s1, s2);
        } else {
          const hillBase = new THREE.Mesh(
            new THREE.CylinderGeometry(zw * 0.5, zw * 0.6, 0.16, 16),
            new THREE.MeshStandardMaterial({ color: 0xa68c56, roughness: 0.88 }),
          );
          hillBase.scale.set(1, 1, zd / Math.max(1, zw));
          hillBase.position.set(zx, 0.08, zz);
          hillBase.receiveShadow = true;

          const hillTop = new THREE.Mesh(
            new THREE.CylinderGeometry(zw * 0.46, zw * 0.52, 0.14, 16),
            new THREE.MeshStandardMaterial({ color: 0x7ac744, roughness: 0.85 }),
          );
          hillTop.scale.set(1, 1, zd / Math.max(1, zw));
          hillTop.position.set(zx, 0.2, zz);
          hillTop.receiveShadow = true;

          this.zoneGroup.add(hillBase, hillTop);
        }
      } else if (z.kind === 'speed_flank') {
        const bladeGeo = createTaperedSplineGeo(
          [
            [0, 0, 0],
            [0.03, 0.32, 0.02],
            [0.08, 0.58, 0.03],
          ],
          0.055,
          0.012,
          6,
          5,
          0xfff49a,
          0xf2c844,
          0x9c782a,
        );
        const stalkMat = clashVinylMat(0xffffff, { roughness: 0.66, rimStrength: 0.2 });
        for (let i = 0; i < 16; i++) {
          const pz = zz - zd * 0.42 + (i / 15) * zd * 0.84;
          if (Math.abs(pz - riverZ) < 2.8) continue;
          const clump = new THREE.Group();
          const px = zx + zw * 0.44 + (i % 2) * 0.42;
          clump.position.set(px, 0, pz);
          for (let k = -1; k <= 1; k++) {
            const st = new THREE.Mesh(bladeGeo, stalkMat);
            st.position.set(k * 0.11, 0.02, (k % 2) * 0.08);
            st.rotation.set((k % 2) * 0.12, k * 1.1, k * 0.14);
            st.castShadow = true;
            clump.add(st);
          }
          this.zoneGroup.add(clump);
          this.wheatSway.push(clump);
        }
      }
    }

    // 5. Layered Terraced Cliffs, Mediterranean Umbrella Pines, Camp Tents & Living Atmosphere!
    this.buildValleySceneryAndCamps(a);
    this.buildAtmosphericLife();

    // 6. Living Bump-Mapped 3D Castles!
    for (const tw of state.towers) {
      const rig = createTowerRig(tw, a);
      this.actorGroup.add(rig.root);
      this.towerRigs.set(tw.id, rig);
    }
  }

  private buildValleySceneryAndCamps(a: ArenaDef): void {
    const cliffMaps = createStoneMasonryMaps('#b59260', '#7c6038');
    const isCannae = a.id === 'cannae';
    const rockWallMat = clashVinylMat(0xffffff, {
      map: cliffMaps.map,
      bumpMap: cliffMaps.bumpMap,
      bumpScale: 0.08,
      roughness: 0.84,
      rimStrength: 0.16,
    });
    const grassCapMat = clashVinylMat(
      a.id === 'agincourt' ? 0x4b872a : a.id === 'thermopylae' ? 0xa3ad46 : 0x62a43c,
      { roughness: 0.78, rimStrength: 0.18 },
    );

    if (isCannae) {
      // Unified U-shaped Mediterranean hillside amphitheater with organic cove contours (zero corner seams!)
      const rimShape = new THREE.Shape();
      rimShape.moveTo(-24, 40);
      rimShape.lineTo(-11.4, 40);

      // West bank bottom-to-top
      const zSteps = 26;
      for (let i = 0; i <= zSteps; i++) {
        const z = 38 - (i / zSteps) * 54; // 38 -> -16
        const x = -11.4 + Math.sin(z * 0.22 - 1) * 0.68 + Math.cos(z * 0.11) * 0.32;
        rimShape.lineTo(x, z);
      }
      // Curved NW cove corner transition
      rimShape.quadraticCurveTo(-11.0, -19.2, -8.4, -19.4);

      // North horizon undulating crest
      const xSteps = 20;
      for (let i = 0; i <= xSteps; i++) {
        const x = -8.4 + (i / xSteps) * 16.8;
        const z = -19.4 + Math.sin(x * 0.28) * 0.62;
        rimShape.lineTo(x, z);
      }
      // Curved NE cove corner transition
      rimShape.quadraticCurveTo(11.0, -19.2, 11.4, -16);

      // East bank top-to-bottom
      for (let i = 0; i <= zSteps; i++) {
        const z = -16 + (i / zSteps) * 54; // -16 -> 38
        const x = 11.4 - Math.sin(z * 0.22 + 1) * 0.68 - Math.cos(z * 0.11) * 0.32;
        rimShape.lineTo(x, z);
      }
      rimShape.lineTo(11.4, 40);
      rimShape.lineTo(24, 40);
      rimShape.lineTo(24, -46);
      rimShape.lineTo(-24, -46);
      rimShape.closePath();

      const limestoneMat = clashVinylMat(0xb99662, { roughness: 0.86, rimStrength: 0.14 });
      const hillGeo = paintVinylGradient(
        new THREE.ExtrudeGeometry(rimShape, {
          depth: 0.74,
          bevelEnabled: true,
          bevelThickness: 0.14,
          bevelSize: 0.16,
          bevelSegments: 2,
        }),
        0xfff6dc,
        0xffffff,
        0x526a62,
      );
      hillGeo.rotateX(Math.PI / 2);
      hillGeo.computeVertexNormals();
      const hill = new THREE.Mesh(hillGeo, limestoneMat);
      hill.position.y = 0.76;
      hill.castShadow = true;
      hill.receiveShadow = true;

      const sodGeo = paintVinylGradient(
        new THREE.ExtrudeGeometry(rimShape, {
          depth: 0.22,
          bevelEnabled: true,
          bevelThickness: 0.08,
          bevelSize: 0.24,
          bevelSegments: 2,
        }),
        0xfff8c8,
        0xffffff,
        0x3a6a46,
      );
      sodGeo.rotateX(Math.PI / 2);
      sodGeo.computeVertexNormals();
      const sod = new THREE.Mesh(sodGeo, grassCapMat);
      sod.position.y = 0.98;
      sod.castShadow = true;
      sod.receiveShadow = true;

      this.envGroup.add(hill, sod);

      // Low Mediterranean shrub clusters softening valley base bends
      const shrubSpots: Array<[number, number, number]> = [
        [-10.8, -14.2, 0.82],
        [10.8, -14.0, 0.85],
        [-10.7, -5.8, 0.78],
        [10.7, 5.4, 0.82],
        [-10.8, 12.6, 0.86],
        [10.8, 13.0, 0.8],
        [-7.2, -18.5, 0.76],
        [7.4, -18.6, 0.78],
      ];
      shrubSpots.forEach(([sx, sz, sc], idx) => {
        const sh = buildClashShrubCluster(sc, 210 + idx);
        sh.position.set(sx, 0.06, sz);
        this.envGroup.add(sh);
      });
    } else {
      const rockGeo = ensureVinylColors(createRoundedBox(8, 0.72, 108, 0.1, 2));
      const capGeo = ensureVinylColors(createRoundedBox(8.3, 0.24, 108, 0.08, 2));
      const buildCliffSide = (x: number) => {
        const rock = new THREE.Mesh(rockGeo, rockWallMat);
        rock.position.set(x, 0.36, 0);
        rock.receiveShadow = true;
        rock.castShadow = true;
        const cap = new THREE.Mesh(capGeo, grassCapMat);
        cap.position.set(x, 0.82, 0);
        cap.receiveShadow = true;
        cap.castShadow = true;
        this.envGroup.add(rock, cap);
      };
      buildCliffSide(15.3);
      if (a.id !== 'thermopylae') buildCliffSide(-15.3);
    }

    const addTree = (x: number, yBase: number, z: number, kind: 'oak' | 'cypress' | 'pine', scale = 1, seed = 1) => {
      const grp =
        kind === 'cypress'
          ? buildClashCypress(scale, seed)
          : kind === 'pine'
            ? buildClashUmbrellaPine(scale, seed)
            : buildClashOliveTree(scale, seed);
      grp.position.set(x, yBase, z);
      this.envGroup.add(grp);
      this.treeSway.push(grp);
    };

    const treeY = isCannae ? 1.04 : 0.94;
    const boulderY = isCannae ? 1.12 : 1.06;
    const zSpots = [-19, -15.5, -11.5, -7.8, -4.5, 4.5, 8.2, 12.0, 15.8, 19.5];
    for (let i = 0; i < zSpots.length; i++) {
      const z = zSpots[i];
      const kind: 'oak' | 'cypress' | 'pine' =
        a.id === 'agincourt' ? 'oak' : i % 3 === 0 ? 'pine' : i % 3 === 1 ? 'cypress' : 'oak';
      addTree(12.2 + (i % 2) * 0.75, treeY, z, kind, 0.96 + (i % 3) * 0.08, i + 10);
      if (i % 2 === 0) {
        const bldr = buildMossyBoulder(0.85, i + 20);
        bldr.position.set(11.65, boulderY, z + 1.15);
        this.envGroup.add(bldr);
      }
      if (a.id !== 'thermopylae') {
        addTree(-12.2 - ((i + 1) % 2) * 0.75, treeY, z + 0.5, kind, 0.96 + ((i + 1) % 3) * 0.08, i + 40);
        if (i % 2 === 1) {
          const bldr = buildMossyBoulder(0.85, i + 50);
          bldr.position.set(-11.65, boulderY, z - 0.95);
          this.envGroup.add(bldr);
        }
      }
    }

    // Storytelling Faction Sculpted Striped War Pavilions & Glowing Campfires!
    const pCol = getFactionPalette(a.id, 'player');
    const eCol = getFactionPalette(a.id, 'enemy');
    const woodMat = clashVinylMat(0x9a6534, { map: getWoodMaps().map, roughness: 0.76 });
    const fOut = new THREE.MeshBasicMaterial({ color: 0xff8c24 });
    const fIn = new THREE.MeshBasicMaterial({ color: 0xfff08a });
    const flapMat = clashVinylMat(0x161f2c, { roughness: 0.9, rimStrength: 0.05 });
    const fireGlowMat = new THREE.SpriteMaterial({
      map: getTorchGlowTexture(),
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const addWarTent = (x: number, z: number, colorHex: number, trimHex: number, primaryHex: string, trimHexStr: string) => {
      const grp = new THREE.Group();
      grp.position.set(x, 0, z);
      grp.add(createPropAoDisc(1.38));

      const tentTex = isCannae ? createRoofStripedMap(primaryHex, trimHexStr) : undefined;
      const tMat = clashVinylMat(tentTex ? 0xffffff : colorHex, { map: tentTex, roughness: 0.56 });
      const trMat = clashMetalMat(trimHex, { roughness: 0.25 });
      const bodyGeo = createSculptedLathe(
        [
          [1.14, 0],
          [0.74, 0.52],
          [0.34, 1.04],
          [0.01, 1.44],
        ],
        8,
      );
      const body = new THREE.Mesh(bodyGeo, tMat);
      body.castShadow = true;
      body.receiveShadow = true;
      const fin = new THREE.Mesh(ensureVinylColors(new THREE.SphereGeometry(0.15, 8, 8)), trMat);
      fin.position.y = 1.48;
      // Recessed front entrance flap facing inward toward arena center
      const flapAngle = Math.atan2(-x, -z);
      const flap = new THREE.Mesh(ensureVinylColors(createRoundedBox(0.38, 0.64, 0.14, 0.04, 2)), flapMat);
      flap.position.set(Math.sin(flapAngle) * 0.92, 0.34, Math.cos(flapAngle) * 0.92);
      flap.rotation.y = flapAngle;

      const crate = new THREE.Mesh(ensureVinylColors(createRoundedBox(0.46, 0.44, 0.46, 0.06, 2)), woodMat);
      crate.position.set(0.84, 0.22, 0.52);
      crate.castShadow = true;
      const log = new THREE.Mesh(ensureVinylColors(createSculptedLathe([[0.13, -0.25], [0.13, 0.25]], 8)), woodMat);
      log.rotation.z = Math.PI / 2;
      log.position.set(-0.9, 0.1, 0.58);
      const fl1 = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.34, 6), fOut);
      fl1.position.set(-0.9, 0.26, 0.58);
      const fl2 = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 6), fIn);
      fl2.position.set(-0.9, 0.24, 0.58);
      const fglow = new THREE.Sprite(fireGlowMat);
      fglow.position.set(-0.9, 0.3, 0.58);
      fglow.scale.setScalar(0.88);
      this.campFlames.push(fl1, fl2);
      grp.add(body, fin, flap, crate, log, fl1, fl2, fglow);
      this.envGroup.add(grp);
    };

    const botTentX = isCannae ? 8.8 : 9.6;
    const botTentZ = isCannae ? 14.4 : 16.2;
    const topTentX = isCannae ? 9.2 : 9.6;
    if (a.id !== 'thermopylae') {
      addWarTent(-botTentX, botTentZ, pCol.primary, pCol.trim, pCol.primaryHex, pCol.trimHex);
      addWarTent(-topTentX, -15.4, eCol.primary, eCol.trim, eCol.primaryHex, eCol.trimHex);
    }
    const eastBotX = a.id === 'thermopylae' ? 8.4 : botTentX;
    const eastTopX = a.id === 'thermopylae' ? 8.4 : topTentX;
    addWarTent(eastBotX, botTentZ, pCol.primary, pCol.trim, pCol.primaryHex, pCol.trimHex);
    addWarTent(eastTopX, -15.4, eCol.primary, eCol.trim, eCol.primaryHex, eCol.trimHex);

    // Seamless Terraced Northern Woodland Bluff & Sculpted Multi-Cluster Grove
    const isThermo = a.id === 'thermopylae';
    if (!isCannae) {
      const terraceCX = isThermo ? 1.9 : 0;
      const terraceW = isThermo ? 19.4 : 23.4;
      const northRock = new THREE.Mesh(
        ensureVinylColors(createRoundedBox(terraceW, 0.74, 24, 0.18, 2)),
        rockWallMat,
      );
      northRock.position.set(terraceCX, 0.36, -31.2);
      northRock.castShadow = true;
      northRock.receiveShadow = true;
      const northCap = new THREE.Mesh(
        ensureVinylColors(createRoundedBox(terraceW + (isThermo ? 0.4 : 0.6), 0.26, 24.3, 0.14, 2)),
        grassCapMat,
      );
      northCap.position.set(terraceCX, 0.84, -31.2);
      northCap.castShadow = true;
      northCap.receiveShadow = true;
      this.envGroup.add(northRock, northCap);
    }

    const horizonSpots: Array<[number, number, 'pine' | 'cypress' | 'oak', number, boolean]> = [
      [-11.0, -20.2, 'pine', 1.04, true],
      [-8.5, -20.6, 'oak', 1.0, false],
      [-5.8, -20.4, 'cypress', 1.12, true],
      [-3.1, -20.8, 'pine', 1.05, false],
      [-0.4, -20.3, 'oak', 0.98, true],
      [2.5, -20.7, 'cypress', 1.14, false],
      [5.3, -20.3, 'pine', 1.06, true],
      [8.0, -20.8, 'oak', 1.02, false],
      [10.8, -20.2, 'pine', 1.08, true],
      [-10.2, -23.6, 'cypress', 1.24, false],
      [-7.3, -24.8, 'pine', 1.28, false],
      [-4.4, -23.9, 'oak', 1.2, false],
      [-1.7, -25.6, 'pine', 1.32, false],
      [1.0, -24.2, 'cypress', 1.26, false],
      [3.9, -25.8, 'oak', 1.22, false],
      [6.7, -24.1, 'cypress', 1.28, false],
      [9.5, -25.2, 'pine', 1.25, false],
      [11.2, -26.8, 'oak', 1.3, false],
    ];
    for (let i = 0; i < horizonSpots.length; i++) {
      const [hx, hz, baseKind, sc, withBoulder] = horizonSpots[i];
      if (isThermo && hx < -6.5) continue;
      const kind: 'pine' | 'cypress' | 'oak' = a.id === 'agincourt' && i % 2 === 0 ? 'oak' : baseKind;
      addTree(hx, treeY, hz, kind, sc, 70 + i);
      if (withBoulder) {
        const hb = buildMossyBoulder(0.86, 150 + i);
        hb.position.set(hx + 0.95, boulderY, hz + 0.45);
        this.envGroup.add(hb);
      }
    }
  }

  private buildAtmosphericLife(): void {
    // 2 Soft Drifting Cloud Shadows Gliding Over the Meadow!
    const shTex = getSoftContactShadowTexture();
    for (let i = 0; i < 2; i++) {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(14, 9),
        new THREE.MeshBasicMaterial({
          map: shTex,
          transparent: true,
          opacity: 0.22,
          depthWrite: false,
        }),
      );
      m.rotation.x = -Math.PI / 2;
      m.position.set(-14 + i * 24, 0.03, -6 + i * 14);
      this.atmoGroup.add(m);
      this.cloudShadows.push(m);
    }

    // 2 Flapping Sunlit Sculpted White Gull Silhouettes Overhead!
    const bMat = new THREE.MeshBasicMaterial({ color: 0xfffdf2, side: THREE.DoubleSide });
    const wShape = new THREE.Shape();
    wShape.moveTo(0, 0.09);
    wShape.quadraticCurveTo(0.26, 0.05, 0.62, -0.14);
    wShape.lineTo(0.28, -0.05);
    wShape.quadraticCurveTo(0.1, -0.07, 0, -0.09);
    wShape.closePath();
    const wGeo = new THREE.ExtrudeGeometry(wShape, { depth: 0.025, bevelEnabled: false });
    wGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 2; i++) {
      const grp = new THREE.Group();
      const wingL = new THREE.Mesh(wGeo, bMat);
      wingL.rotation.y = Math.PI;
      const wingR = new THREE.Mesh(wGeo, bMat);
      grp.add(wingL, wingR);
      grp.position.set(-12 + i * 16, 8.2 + i * 1.1, -4 + i * 10);
      this.atmoGroup.add(grp);
      this.soaringBirds.push({ root: grp, wingL, wingR, speed: 2.2 + i * 0.5, offsetZ: -4 + i * 9 });
    }
  }

  private clearGhostPreview(): void {
    for (const r of this.previewGhostRigs) {
      this.previewGroup.remove(r.root);
      r.dispose();
    }
    this.previewGhostRigs = [];
    this.previewGhostCardKey = '';
  }

  private syncDeployPreview(state: RoyaleState, visualTime: number, preview: SceneDeployPreview | null): void {
    if (!preview) {
      this.deployMainPlane.visible = false;
      this.deployPocketL.visible = false;
      this.deployPocketR.visible = false;
      this.previewSpellRing.visible = false;
      this.previewSpellFill.visible = false;
      this.previewRangeRing.visible = false;
      this.previewDropRing.visible = false;
      this.previewDropFill.visible = false;
      this.clearGhostPreview();
      return;
    }

    const a = state.arena;
    const b = getWalkableBounds(a);
    const riverBotY = a.riverY + getRiverHalfWidth(a) + 8;

    const isSpell = preview.card.kind === 'spell';
    if (!isSpell) {
      this.deployMainPlane.visible = true;
      if (!this.deployIsCurved) {
        const w = (b.maxX - b.minX) * ARENA_SCALE;
        const d = (b.maxY - riverBotY) * ARENA_SCALE;
        this.deployMainPlane.scale.set(w, d, 1);
        this.deployMainPlane.position.set(
          arenaToWorldX((b.minX + b.maxX) * 0.5),
          0.055,
          arenaToWorldZ((riverBotY + b.maxY) * 0.5),
        );
      }
      (this.deployMainPlane.material as THREE.MeshBasicMaterial).opacity =
        0.18 + Math.sin(visualTime * 5.5) * 0.04;

      const midX = a.width * 0.5;
      const pTop = 226;
      const pBot = a.riverY - 26;
      const pd = (pBot - pTop) * ARENA_SCALE;

      if (isPlayerPocketUnlocked(state, 'left')) {
        this.deployPocketL.visible = true;
        this.deployPocketL.scale.set((midX - b.minX - 6) * ARENA_SCALE, pd, 1);
        this.deployPocketL.position.set(arenaToWorldX((b.minX + midX - 6) * 0.5), 0.06, arenaToWorldZ((pTop + pBot) * 0.5));
      } else {
        this.deployPocketL.visible = false;
      }

      if (isPlayerPocketUnlocked(state, 'right')) {
        this.deployPocketR.visible = true;
        this.deployPocketR.scale.set((b.maxX - midX - 6) * ARENA_SCALE, pd, 1);
        this.deployPocketR.position.set(arenaToWorldX((midX + 6 + b.maxX) * 0.5), 0.06, arenaToWorldZ((pTop + pBot) * 0.5));
      } else {
        this.deployPocketR.visible = false;
      }
    } else {
      this.deployMainPlane.visible = false;
      this.deployPocketL.visible = false;
      this.deployPocketR.visible = false;
    }

    const pt = clampToPlayerDeploy(state, preview.card, preview.x, preview.y);
    const ptWX = arenaToWorldX(pt.x);
    const ptWZ = arenaToWorldZ(pt.y);

    if (isSpell && preview.card.spell) {
      this.clearGhostPreview();
      this.previewRangeRing.visible = false;
      this.previewDropRing.visible = false;
      this.previewDropFill.visible = false;
      this.previewSpellRing.visible = true;
      this.previewSpellFill.visible = true;
      const rad = preview.card.spell.radius * ARENA_SCALE * (1 + Math.sin(visualTime * 7) * 0.04);
      this.previewSpellRing.scale.setScalar(rad);
      this.previewSpellRing.position.set(ptWX, 0.085, ptWZ);
      this.previewSpellFill.scale.setScalar(rad);
      this.previewSpellFill.position.set(ptWX, 0.08, ptWZ);
    } else if (preview.card.unit) {
      this.previewSpellRing.visible = false;
      this.previewSpellFill.visible = false;

      const reticleCol = preview.valid ? 0x82ffae : 0xffc857;
      const footRad = Math.max(1.05, (preview.card.unit.radius + (preview.card.unit.count > 1 ? 16 : 4)) * ARENA_SCALE);
      const pulse = 1 + Math.sin(visualTime * 6) * 0.05;
      this.previewDropRing.visible = true;
      this.previewDropFill.visible = true;
      (this.previewDropRing.material as THREE.MeshBasicMaterial).color.setHex(reticleCol);
      (this.previewDropFill.material as THREE.MeshBasicMaterial).color.setHex(reticleCol);
      this.previewDropRing.scale.setScalar(footRad * pulse);
      this.previewDropFill.scale.setScalar(footRad * pulse);
      this.previewDropRing.position.set(ptWX, 0.085, ptWZ);
      this.previewDropFill.position.set(ptWX, 0.08, ptWZ);

      if (preview.card.unit.weapon === 'bow') {
        this.previewRangeRing.visible = true;
        this.previewRangeRing.scale.setScalar(preview.card.unit.range * ARENA_SCALE);
        this.previewRangeRing.position.set(ptWX, 0.08, ptWZ);
      } else {
        this.previewRangeRing.visible = false;
      }

      const cnt = preview.card.unit.count;
      const key = `${a.id}:${preview.card.id}:${cnt}`;
      if (this.previewGhostCardKey !== key) {
        this.clearGhostPreview();
        this.previewGhostCardKey = key;
        for (let i = 0; i < cnt; i++) {
          const rig = buildCardModelClone(preview.card, 'player', a.id, true);
          this.previewGroup.add(rig.root);
          this.previewGhostRigs.push(rig);
        }
      }
      const offs: Array<[number, number]> =
        cnt === 1 ? [[0, 0]] : cnt === 2 ? [[-20, 0], [20, 0]] : [[-24, 10], [24, 10], [0, -14]];
      const bob = 0.25 + Math.abs(Math.sin(visualTime * 5)) * 0.22;
      for (let i = 0; i < this.previewGhostRigs.length; i++) {
        const [ox, oy] = offs[i % offs.length];
        const rig = this.previewGhostRigs[i];
        rig.root.position.set(arenaToWorldX(pt.x + ox), 0, arenaToWorldZ(pt.y + oy));
        rig.root.rotation.y = Math.PI;
        rig.bodyPivot.position.y = bob;
      }
    }
  }

  private syncEphemeralVfx(state: RoyaleState, alpha = 1): void {
    this.clearGroup(this.vfxGroup);

    // 1. 3D Wooden Stakes
    if (state.stakes.length > 0) {
      const mOak = new THREE.MeshStandardMaterial({ map: getWoodMaps().map, roughness: 0.78 });
      const mTip = new THREE.MeshStandardMaterial({ color: 0xf7e1b0, roughness: 0.65 });
      const shaftG = new THREE.CylinderGeometry(0.08, 0.11, 0.85, 6);
      const tipG = new THREE.ConeGeometry(0.09, 0.34, 6);
      for (const st of state.stakes) {
        const count = 7;
        const startX = st.x - st.w * 0.44;
        const stepX = (st.w * 0.88) / (count - 1);
        for (let i = 0; i < count; i++) {
          const sx = arenaToWorldX(startX + i * stepX);
          const sz = arenaToWorldZ(st.y);
          const g = new THREE.Group();
          g.position.set(sx, 0.3, sz);
          g.rotation.x = -0.58;
          g.rotation.z = (i - 3) * 0.05;
          const s = new THREE.Mesh(shaftG, mOak);
          s.castShadow = true;
          const t = new THREE.Mesh(tipG, mTip);
          t.position.y = 0.56;
          g.add(s, t);
          this.vfxGroup.add(g);
        }
      }
    }

    // 2. Flying 3D Parabolic Arrows with Glowing Luminous Tail Trails + Real Shadows!
    if (state.projectiles.length > 0) {
      const mWhite = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const mGold = new THREE.MeshBasicMaterial({ color: 0xffe484 });
      const mTrail = new THREE.MeshBasicMaterial({ color: 0xfff4c4, transparent: true, opacity: 0.55 });
      const mShadow = new THREE.MeshBasicMaterial({ color: 0x0c140c, transparent: true, opacity: 0.32 });
      const arrowG = new THREE.ConeGeometry(0.09, 0.55, 6);
      const trailG = new THREE.CylinderGeometry(0.035, 0.008, 1.35, 5);
      trailG.translate(0, -0.75, 0);
      const stoneG = new THREE.SphereGeometry(0.16, 7, 7);
      const shadG = new THREE.CircleGeometry(0.24, 10);
      shadG.rotateX(-Math.PI / 2);

      for (const p of state.projectiles) {
        const px = p.prevX + (p.x - p.prevX) * alpha;
        const py = p.prevY + (p.y - p.prevY) * alpha;
        const pt = p.prevT + (p.t - p.prevT) * alpha;
        const wx = arenaToWorldX(px);
        const wz = arenaToWorldZ(py);
        const wy = 0.7 + Math.sin(pt * Math.PI) * p.arcHeight * ARENA_SCALE * 1.45;

        const sh = new THREE.Mesh(shadG, mShadow);
        sh.position.set(wx, 0.04, wz);
        this.vfxGroup.add(sh);

        const prevT = Math.max(0, pt - 0.08);
        const pwX = arenaToWorldX(p.startX + (p.targetX - p.startX) * prevT);
        const pwZ = arenaToWorldZ(p.startY + (p.targetY - p.startY) * prevT);
        const pwY = 0.7 + Math.sin(prevT * Math.PI) * p.arcHeight * ARENA_SCALE * 1.45;

        const mesh = new THREE.Mesh(
          p.kind === 'stone' ? stoneG : arrowG,
          p.kind === 'tower_arrow' ? mGold : mWhite,
        );
        mesh.position.set(wx, wy, wz);
        if (p.kind !== 'stone') {
          const dir = new THREE.Vector3(wx - pwX, wy - pwY, wz - pwZ).normalize();
          mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
          const trail = new THREE.Mesh(trailG, mTrail);
          trail.position.copy(mesh.position);
          trail.quaternion.copy(mesh.quaternion);
          this.vfxGroup.add(trail);
        }
        this.vfxGroup.add(mesh);
      }
    }

    // 3. Quivering Stuck Arrows planted in turf!
    if (state.stuckArrows.length > 0) {
      const mShaft = new THREE.MeshStandardMaterial({ color: 0x5c3618, roughness: 0.8 });
      const sGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.55, 5);
      for (const sa of state.stuckArrows) {
        const m = new THREE.Mesh(sGeo, mShaft);
        const twang = Math.sin(sa.age * 52) * Math.max(0, 1 - sa.age / 0.25) * 0.2;
        m.position.set(arenaToWorldX(sa.x), 0.24, arenaToWorldZ(sa.y));
        m.rotation.set(0.65 + twang, Math.atan2(Math.cos(sa.angle), Math.sin(sa.angle)), 0);
        this.vfxGroup.add(m);
      }
    }

    // 4. Layered 2D Flash Crescent Sword Smears & Directional Lance Flashes (High-Contrast Daylight)
    const slashTex = getCrescentSlashTexture();
    const lanceTex = getLanceFlashTexture();
    const slashGeo = new THREE.PlaneGeometry(1, 1);
    for (const sl of state.slashes) {
      const t = sl.age / sl.duration;
      const snapScale = 0.78 + Math.min(1, t * 2.4) * 0.56;
      const r = sl.radius * ARENA_SCALE * 1.85 * snapScale;
      const isThrust = sl.weapon === 'lance' || sl.weapon === 'spear';
      const tex = isThrust ? lanceTex : slashTex;
      const m = new THREE.Mesh(
        slashGeo,
        new THREE.MeshBasicMaterial({
          map: tex,
          color: sl.heavy ? 0xffe46b : sl.color,
          transparent: true,
          opacity: (1 - t * t) * 0.98,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      m.position.set(arenaToWorldX(sl.x), 1.25, arenaToWorldZ(sl.y));
      m.scale.set(isThrust ? r * 1.4 : r, isThrust ? r * 0.72 : r, 1);
      m.rotation.order = 'YXZ';
      m.rotation.y = Math.atan2(Math.cos(sl.angle), Math.sin(sl.angle)) - Math.PI / 2;
      m.rotation.x = -Math.PI / 2 + 0.44;
      this.vfxGroup.add(m);
    }

    // 5. Expanding Ground Rings
    for (const r of state.rings) {
      const t = r.age / r.duration;
      const rad = (r.radius + (r.maxRadius - r.radius) * t) * ARENA_SCALE;
      const geo = new THREE.RingGeometry(rad * 0.76, rad, 24);
      geo.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({
          color: r.color,
          transparent: true,
          opacity: (1 - t) * 0.86,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      m.position.set(arenaToWorldX(r.x), 0.07, arenaToWorldZ(r.y));
      this.vfxGroup.add(m);
    }

    // 6. Volley Spell Rain + Target Circle
    for (const sp of state.spells) {
      const t = sp.age / sp.duration;
      const rad = sp.radius * ARENA_SCALE;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(rad * 0.88, rad, 28),
        new THREE.MeshBasicMaterial({
          color: sp.side === 'player' ? 0xffe066 : 0xff6e62,
          transparent: true,
          opacity: (1 - t) * 0.88,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(arenaToWorldX(sp.x), 0.08, arenaToWorldZ(sp.y));
      this.vfxGroup.add(ring);

      if (t < 0.72) {
        const fall = t / 0.72;
        const arrMat = new THREE.MeshBasicMaterial({ color: 0xffe896 });
        const arrG = new THREE.CylinderGeometry(0.04, 0.04, 0.9, 5);
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2 + i * 0.7;
          const dr = (((i * 37) % 100) / 100) * rad * 0.85;
          const drop = Math.max(0, 1 - fall * 1.35 + (i % 4) * 0.08);
          const am = new THREE.Mesh(arrG, arrMat);
          am.position.set(
            arenaToWorldX(sp.x) + Math.cos(a) * dr + drop * 1.4,
            0.3 + drop * 6.5,
            arenaToWorldZ(sp.y) + Math.sin(a) * dr,
          );
          am.rotation.z = 0.22;
          this.vfxGroup.add(am);
        }
      }
    }

    // 7. Painterly 2D Flash Dust Cloud Puffs + Sculpted Stone/Timber Chips!
    if (state.debris.length > 0) {
      const dustTex = getDustPuffTexture();
      const chipG = new THREE.BoxGeometry(0.28, 0.22, 0.28);
      for (const db of state.debris) {
        const t = db.age / db.duration;
        if (db.kind === 'dust') {
          const sp = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: dustTex,
              color: db.color,
              transparent: true,
              opacity: (1 - t) * 0.88,
              depthWrite: false,
            }),
          );
          sp.position.set(arenaToWorldX(db.x), 0.28 + db.z * ARENA_SCALE, arenaToWorldZ(db.y));
          sp.scale.setScalar((db.w / 5.4) * (0.72 + t * 0.9));
          this.vfxGroup.add(sp);
        } else {
          const m = new THREE.Mesh(
            chipG,
            new THREE.MeshStandardMaterial({
              color: db.color,
              roughness: 0.82,
              transparent: true,
              opacity: t < 0.75 ? 1 : (1 - t) / 0.25,
            }),
          );
          m.position.set(arenaToWorldX(db.x), 0.12 + db.z * ARENA_SCALE, arenaToWorldZ(db.y));
          m.rotation.set(db.rot, db.rot * 0.7, 0);
          m.scale.set(db.w / 6.5, db.h / 6.5, db.w / 6.5);
          m.castShadow = true;
          this.vfxGroup.add(m);
        }
      }
    }

    // 8. Painted 2D Flash Impact Starburst Sprites (Crisp Daylight Contrast!)
    if (state.hitSparks.length > 0) {
      const starTex = getStarburstTexture();
      for (const hs of state.hitSparks) {
        const t = hs.age / hs.duration;
        const pop = t < 0.28 ? 0.58 + (t / 0.28) * 0.82 : Math.max(0.18, 1.4 - ((t - 0.28) / 0.72) * 1.22);
        const alpha = t < 0.58 ? 1 : Math.max(0, (1 - t) / 0.42);
        const sp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: starTex,
            color: hs.color,
            transparent: true,
            opacity: alpha,
            rotation: hs.rot + t * 1.4,
            depthWrite: false,
          }),
        );
        sp.position.set(arenaToWorldX(hs.x), 1.18, arenaToWorldZ(hs.y));
        sp.scale.setScalar((hs.size / 7.2) * pop);
        this.vfxGroup.add(sp);
      }
    }

    // 9. Bold Progressive Tower Damage Smoke & Burning Embers + Destroyed Crater Plumes!
    const smokeTex = getSmokePuffTexture();
    const emberTex = getTorchGlowTexture();
    const vt = performance.now() * 0.001;
    for (const tw of state.towers) {
      const ratio = tw.destroyed ? 0 : tw.hp / Math.max(1, tw.maxHp);
      const count = tw.destroyed ? 3 : ratio < 0.35 ? 3 : ratio < 0.65 ? 2 : 0;
      if (count === 0) continue;
      const wx = arenaToWorldX(tw.x);
      const wz = arenaToWorldZ(tw.y);
      const baseH = tw.destroyed ? 0.55 : tw.slot === 'king' ? 2.65 : 2.25;
      for (let i = 0; i < count; i++) {
        const phase = (vt * (0.62 + i * 0.14) + tw.x * 0.01 + i * 0.34) % 1;
        const sp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: smokeTex,
            color: tw.destroyed ? 0x464852 : ratio < 0.35 ? 0x4a423e : 0x62666e,
            transparent: true,
            opacity: Math.sin(phase * Math.PI) * 0.85,
            depthWrite: false,
          }),
        );
        sp.position.set(
          wx + Math.sin(vt * 2 + i * 2) * 0.32,
          baseH + phase * 2.1,
          wz + Math.cos(vt * 1.6 + i) * 0.25,
        );
        sp.scale.setScalar(0.95 + phase * 1.45);
        this.vfxGroup.add(sp);
      }
      if (tw.destroyed || ratio < 0.35) {
        for (let e = 0; e < 2; e++) {
          const ePhase = (vt * (0.95 + e * 0.25) + tw.x * 0.02 + e * 0.5) % 1;
          const esp = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: emberTex,
              color: 0xff9828,
              transparent: true,
              opacity: Math.sin(ePhase * Math.PI) * 0.85,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            }),
          );
          esp.position.set(
            wx + Math.cos(vt * 3 + e * 3) * 0.45,
            baseH + ePhase * 1.5,
            wz + Math.sin(vt * 2.4 + e) * 0.35,
          );
          esp.scale.setScalar(0.42 + (1 - ePhase) * 0.38);
          this.vfxGroup.add(esp);
        }
      }
    }
  }

  render(
    state: RoyaleState,
    visualTime: number,
    preview: SceneDeployPreview | null,
    shakeOffset: { x: number; y: number },
    alpha = 1,
  ): void {
    if (state.arena.id !== this.currentArenaId || this.towerRigs.size === 0) {
      this.rebuildArena(state);
    }

    if (this.waterMat) {
      this.waterMat.uniforms.uTime.value = visualTime;
    }
    for (let i = 0; i < this.wheatSway.length; i++) {
      this.wheatSway[i].rotation.z = Math.sin(visualTime * 3.1 + i * 0.6) * 0.14;
    }
    for (let i = 0; i < this.treeSway.length; i++) {
      this.treeSway[i].rotation.z = Math.sin(visualTime * 1.8 + i * 0.9) * 0.035;
    }
    for (let i = 0; i < this.campFlames.length; i++) {
      const p = 0.85 + Math.sin(visualTime * 15 + i * 1.8) * 0.25;
      this.campFlames[i].scale.set(p, 0.9 + Math.cos(visualTime * 19 + i) * 0.28, p);
    }
    for (let i = 0; i < this.cloudShadows.length; i++) {
      const c = this.cloudShadows[i];
      const cx = (((visualTime * (1.2 + i * 0.4) + i * 22 + 22) % 44) + 44) % 44 - 22;
      c.position.x = cx;
    }
    for (let i = 0; i < this.soaringBirds.length; i++) {
      const b = this.soaringBirds[i];
      const bx = (((visualTime * b.speed + i * 24 + 24) % 48) + 48) % 48 - 24;
      b.root.position.set(bx, 8.2 + Math.sin(visualTime * 1.5 + i) * 0.5, b.offsetZ + Math.sin(visualTime * 0.8 + i) * 2.2);
      const flap = Math.sin(visualTime * 10 + i * 2) * 0.45;
      b.wingL.rotation.z = -flap;
      b.wingR.rotation.z = flap;
    }

    for (const tw of state.towers) {
      const rig = this.towerRigs.get(tw.id);
      if (rig) animateTowerRig(rig, tw, visualTime);
    }

    const aliveIds = new Set<number>();
    const pwrId = state.arena.commanderPower.id;
    const pwrActive = state.powerActiveTimer > 0;
    for (const f of state.fighters) {
      if (f.hp <= 0) continue;
      aliveIds.add(f.id);
      let rig = this.fighterRigs.get(f.id);
      if (!rig) {
        rig = createFighterRig(f.cardId, f.spriteKey, f.side, state.arena.id, false);
        this.actorGroup.add(rig.root);
        this.fighterRigs.set(f.id, rig);
      }
      animateFighterRig(rig, f, visualTime, pwrId, pwrActive, alpha);
    }
    for (const [id, rig] of this.fighterRigs.entries()) {
      if (!aliveIds.has(id)) {
        this.actorGroup.remove(rig.root);
        rig.dispose();
        this.fighterRigs.delete(id);
      }
    }

    const dyingIds = new Set<number>();
    for (const df of state.dyingFighters) {
      dyingIds.add(df.id);
      let entry = this.dyingMeshes.get(df.id);
      if (!entry) {
        const rig = createFighterRig(df.cardId, df.spriteKey, df.side, state.arena.id, false);
        rig.teamRing.visible = false;
        this.actorGroup.add(rig.root);
        const soul = new THREE.Mesh(
          new THREE.SphereGeometry(0.28, 8, 8),
          new THREE.MeshBasicMaterial({
            color: df.side === 'enemy' ? 0xffe478 : 0x8ad4ff,
            transparent: true,
            opacity: 0.9,
          }),
        );
        this.actorGroup.add(soul);
        entry = { rig, soul };
        this.dyingMeshes.set(df.id, entry);
      }
      const t = df.age / df.duration;
      const dx = df.prevX + (df.x - df.prevX) * alpha;
      const dy = df.prevY + (df.y - df.prevY) * alpha;
      entry.rig.root.position.set(arenaToWorldX(dx), 0, arenaToWorldZ(dy));
      entry.rig.root.rotation.y = Math.atan2(Math.cos(df.facing), Math.sin(df.facing));
      entry.rig.bodyPivot.position.y = Math.sin(Math.min(1, t * 1.4) * Math.PI) * 0.95;
      entry.rig.bodyPivot.rotation.x = -t * 1.65;
      entry.rig.bodyPivot.rotation.z = t * 0.7;
      const sc = entry.rig.baseScale * Math.max(0.05, 1 - t * 0.9);
      entry.rig.bodyPivot.scale.setScalar(sc);

      entry.soul.position.set(arenaToWorldX(dx), 0.7 + t * 2.8, arenaToWorldZ(dy));
      entry.soul.scale.setScalar(Math.max(0.1, 1 - t * 0.7));
      (entry.soul.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t);
    }
    for (const [id, entry] of this.dyingMeshes.entries()) {
      if (!dyingIds.has(id)) {
        this.actorGroup.remove(entry.rig.root);
        this.actorGroup.remove(entry.soul);
        entry.rig.dispose();
        entry.soul.geometry.dispose();
        (entry.soul.material as THREE.Material).dispose();
        this.dyingMeshes.delete(id);
      }
    }

    this.syncDeployPreview(state, visualTime, preview);
    this.syncEphemeralVfx(state, alpha);

    this.camera.position.set(
      this.baseCamPos.x + shakeOffset.x * ARENA_SCALE * 1.8,
      this.baseCamPos.y,
      this.baseCamPos.z + shakeOffset.y * ARENA_SCALE * 1.8,
    );
    this.camera.lookAt(
      this.lookTarget.x + shakeOffset.x * ARENA_SCALE,
      this.lookTarget.y,
      this.lookTarget.z + shakeOffset.y * ARENA_SCALE,
    );

    this.renderer.render(this.scene, this.camera);
  }
}
