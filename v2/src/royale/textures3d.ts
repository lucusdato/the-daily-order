import * as THREE from 'three';
import type { ArenaDef, ArenaId } from './types.ts';

const TEX_W = 1024;
const TEX_H = 1536;
const PLANE_W = 48;
const PLANE_H = 72;
const ARENA_SCALE = 0.05;

function lxToTexX(lx: number): number {
  const wx = (lx - 240) * ARENA_SCALE;
  return (wx / PLANE_W + 0.5) * TEX_W;
}

function lyToTexY(ly: number): number {
  const wz = (ly - 380) * ARENA_SCALE;
  return (wz / PLANE_H + 0.5) * TEX_H;
}

function pxPerLogical(): number {
  return (ARENA_SCALE / PLANE_W) * TEX_W; // ~1.0667
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  srgb = true,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = repeatX > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  if (repeatX > 1 || repeatY > 1) tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function seededRand(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s * 1664525 + 1013904223) | 0;
    return ((s >>> 0) % 10000) / 10000;
  };
}

export function getCannaeRiverOffsetZ(worldX: number): number {
  return Math.sin((worldX / 6.4) * Math.PI) * 0.52;
}

/**
 * 1024x1536 Bespoke Stylized Painted Battlefield Map:
 * For Cannae: calm painterly sunlit Apulian turf (zero harsh checkerboard!),
 * curved Aufidus riverbed & pebble banks, grounded castle/hill AO skirts!
 */
export function createArenaTerrainTexture(arena: ArenaDef): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(TEX_W, TEX_H);
  const rand = seededRand(arena.id === 'cannae' ? 216 : arena.id === 'agincourt' ? 1415 : 480);
  const s = pxPerLogical();
  const isCannae = arena.id === 'cannae';

  if (isCannae) {
    // Calm, cohesive sunlit Apulian sage meadow so colorful units & castles pop cleanly!
    const bg = ctx.createRadialGradient(TEX_W * 0.5, TEX_H * 0.48, 80, TEX_W * 0.5, TEX_H * 0.48, TEX_H * 0.62);
    bg.addColorStop(0, '#74b648');
    bg.addColorStop(0.55, '#68a63f');
    bg.addColorStop(1, '#589438');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, TEX_W, TEX_H);

    // Subtle, low-contrast painterly brushwork & warm sunlight dappling (no harsh tiles!)
    for (let i = 0; i < 180; i++) {
      const x = rand() * TEX_W;
      const y = rand() * TEX_H;
      const rx = (28 + rand() * 52) * s;
      const ry = (14 + rand() * 28) * s;
      ctx.fillStyle = rand() > 0.48 ? 'rgba(255, 246, 184, 0.042)' : 'rgba(26, 68, 42, 0.048)';
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, (rand() - 0.5) * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Curved Mediterranean Amphitheater AO Shading (smooth organic corners with no hard dark bands)
    const northEdgeY = lyToTexY(380 - 19.2 / ARENA_SCALE);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(TEX_W, 0);
    ctx.lineTo(TEX_W, northEdgeY + 60);
    ctx.quadraticCurveTo(TEX_W * 0.5, northEdgeY + 34, 0, northEdgeY + 60);
    ctx.closePath();
    ctx.clip();
    const northGrad = ctx.createLinearGradient(0, northEdgeY - 12, 0, northEdgeY + 46);
    northGrad.addColorStop(0, 'rgba(18, 44, 34, 0.36)');
    northGrad.addColorStop(0.55, 'rgba(18, 44, 34, 0.14)');
    northGrad.addColorStop(1, 'rgba(18, 44, 34, 0)');
    ctx.fillStyle = northGrad;
    ctx.fillRect(0, Math.max(0, northEdgeY - 16), TEX_W, 76);
    ctx.restore();
  } else {
    // 1. Base Turf Gradient & Mowed Clash Tabletop Alternating Stripes
    const baseA =
      arena.id === 'agincourt' ? '#589b37' : '#a6b350';
    const baseB =
      arena.id === 'agincourt' ? '#4d8d2f' : '#99a646';

    ctx.fillStyle = baseA;
    ctx.fillRect(0, 0, TEX_W, TEX_H);

    const tile = 44 * s;
    ctx.fillStyle = baseB;
    for (let gx = -2; gx < TEX_W / tile + 2; gx++) {
      for (let gy = -2; gy < TEX_H / tile + 2; gy++) {
        if ((gx + gy) % 2 === 0) {
          ctx.fillRect(gx * tile, gy * tile, tile, tile);
        }
      }
    }

    for (let i = 0; i < 240; i++) {
      const x = rand() * TEX_W;
      const y = rand() * TEX_H;
      const r = (14 + rand() * 34) * s;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255, 248, 196, 0.045)' : 'rgba(22, 54, 14, 0.045)';
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * (0.65 + rand() * 0.4), rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 2. Feathered Organic Biome Terrain Zones!
  for (const z of arena.zones) {
    const cx = lxToTexX(z.x + z.w * 0.5);
    const cy = lyToTexY(z.y + z.h * 0.5);
    const rx = (z.w * 0.55) * s;
    const ry = (z.h * 0.55) * s;

    if (z.kind === 'speed_flank') {
      // Softly feathered warm Apulian sandy steppe along East flank!
      const grad = ctx.createRadialGradient(cx, cy, rx * 0.18, cx, cy, Math.max(rx, ry));
      grad.addColorStop(0, 'rgba(224, 194, 108, 0.92)');
      grad.addColorStop(0.65, 'rgba(214, 178, 92, 0.72)');
      grad.addColorStop(1, 'rgba(204, 168, 86, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx * 1.15, ry * 1.08, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (z.kind === 'mud') {
      // Organically curved Agincourt mud wallows + glossy sky puddles
      const grad = ctx.createRadialGradient(cx, cy, rx * 0.25, cx, cy, Math.max(rx, ry));
      grad.addColorStop(0, 'rgba(84, 58, 34, 0.94)');
      grad.addColorStop(0.7, 'rgba(98, 70, 42, 0.78)');
      grad.addColorStop(1, 'rgba(98, 70, 42, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx * 1.05, ry * 0.98, 0.08, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(138, 194, 224, 0.42)';
      for (let k = 0; k < 9; k++) {
        const px = cx + (rand() - 0.5) * rx * 1.15;
        const py = cy + (rand() - 0.5) * ry * 1.15;
        if (Math.abs(py - lyToTexY(arena.riverY)) < 28 * s) continue;
        ctx.beginPath();
        ctx.ellipse(px, py, (12 + rand() * 14) * s, (6 + rand() * 8) * s, rand() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (z.kind === 'highground') {
      // Warm sunlit ridge contour tint!
      const grad = ctx.createRadialGradient(cx, cy, rx * 0.2, cx, cy, Math.max(rx, ry));
      grad.addColorStop(0, 'rgba(154, 222, 86, 0.52)');
      grad.addColorStop(0.8, 'rgba(116, 186, 56, 0.2)');
      grad.addColorStop(1, 'rgba(116, 186, 56, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx * 1.08, ry * 1.08, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 3. Hand-Painted Curved Sandy-Ochre Battle Roads & Flagstone Pavers!
  const b0X = lxToTexX(arena.bridges[0].x);
  const b1X = lxToTexX(arena.bridges[1].x);
  const pTop = lyToTexY(175);
  const pBot = lyToTexY(arena.height - 150);
  const kTop = lyToTexY(128);
  const kBot = lyToTexY(arena.height - 82);
  const kCenter = lxToTexX((arena.bridges[0].x + arena.bridges[1].x) * 0.5);

  const traceRoadNetwork = () => {
    ctx.beginPath();
    // Main dual lane roads
    ctx.moveTo(b0X, pTop);
    ctx.lineTo(b0X, pBot);
    ctx.moveTo(b1X, pTop);
    ctx.lineTo(b1X, pBot);
    // Gentle curves up to Enemy King & down to Player King!
    ctx.moveTo(b0X, pTop + 10);
    ctx.quadraticCurveTo((b0X + kCenter) * 0.5, kTop + 8, kCenter, kTop + 12);
    ctx.quadraticCurveTo((b1X + kCenter) * 0.5, kTop + 8, b1X, pTop + 10);
    ctx.moveTo(b0X, pBot - 10);
    ctx.quadraticCurveTo((b0X + kCenter) * 0.5, kBot - 8, kCenter, kBot - 12);
    ctx.quadraticCurveTo((b1X + kCenter) * 0.5, kBot - 8, b1X, pBot - 10);
  };

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Outer soft grass-to-sand blend
  ctx.strokeStyle = isCannae ? 'rgba(116, 94, 46, 0.26)' : 'rgba(122, 98, 48, 0.34)';
  ctx.lineWidth = (isCannae ? 48 : 44) * s;
  traceRoadNetwork();
  ctx.stroke();

  // Warm worn Apulian earthen road core
  ctx.strokeStyle = arena.id === 'agincourt' ? '#b39e74' : arena.id === 'thermopylae' ? '#dcd1ad' : isCannae ? '#d4b876' : '#e0c079';
  ctx.lineWidth = 34 * s;
  traceRoadNetwork();
  ctx.stroke();

  // Bright center footpath highlight
  ctx.strokeStyle = isCannae ? 'rgba(255, 244, 208, 0.2)' : 'rgba(255, 245, 210, 0.28)';
  ctx.lineWidth = 18 * s;
  traceRoadNetwork();
  ctx.stroke();
  ctx.restore();

  // Hand-painted Weathered Limestone Flagstones scattered naturally along lanes!
  const drawPaver = (x: number, y: number, w: number, h: number, rot: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    if (isCannae) {
      const stoneCols = ['#e6d9b8', '#dcd0aa', '#d2c298'];
      ctx.fillStyle = stoneCols[Math.floor(rand() * stoneCols.length)];
      ctx.strokeStyle = 'rgba(112, 90, 54, 0.24)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(-w * 0.5, -h * 0.5, w, h, 3.5);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = arena.id === 'agincourt' ? '#b7b0a0' : '#ece0bf';
      ctx.strokeStyle = 'rgba(110, 88, 52, 0.45)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-w * 0.5, -h * 0.5, w, h, 4);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  };
  for (const laneX of [b0X, b1X]) {
    for (let ly = 195; ly <= 595; ly += (isCannae ? 22 : 26)) {
      if (Math.abs(ly - arena.riverY) < 42) continue;
      if (isCannae && rand() < 0.22) continue;
      const py = lyToTexY(ly) + (rand() - 0.5) * 7;
      const px = laneX + (rand() - 0.5) * 16 * s;
      const pw = (isCannae ? 7 + rand() * 8 : 11 + rand() * 8) * s;
      const ph = (isCannae ? 5 + rand() * 5 : 7 + rand() * 5) * s;
      drawPaver(px, py, pw, ph, (rand() - 0.5) * 0.55);
    }
  }

  // 4. Sculpted Circular Cobblestone Plazas Under All 6 Castles!
  const towerPositions = [
    { x: arena.bridges[0].x, y: 186, r: 34 },
    { x: arena.bridges[1].x, y: 186, r: 34 },
    { x: (arena.bridges[0].x + arena.bridges[1].x) * 0.5, y: 128, r: 46 },
    { x: arena.bridges[0].x, y: arena.height - 162, r: 34 },
    { x: arena.bridges[1].x, y: arena.height - 162, r: 34 },
    { x: (arena.bridges[0].x + arena.bridges[1].x) * 0.5, y: arena.height - 82, r: 46 },
  ];
  for (const tp of towerPositions) {
    const px = lxToTexX(tp.x);
    const py = lyToTexY(tp.y);
    const rad = tp.r * s;
    // Soft ambient occlusion halo under plaza
    const occ = ctx.createRadialGradient(px, py, rad * 0.65, px, py, rad * 1.38);
    occ.addColorStop(0, 'rgba(18, 28, 12, 0.45)');
    occ.addColorStop(1, 'rgba(18, 28, 12, 0)');
    ctx.fillStyle = occ;
    ctx.beginPath();
    ctx.arc(px, py, rad * 1.38, 0, Math.PI * 2);
    ctx.fill();

    // Rim & stone plaza slab
    ctx.fillStyle = '#c4b494';
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(72, 58, 36, 0.52)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Inner masonry ring
    ctx.fillStyle = '#dfd0af';
    ctx.beginPath();
    ctx.arc(px, py, rad * 0.78, 0, Math.PI * 2);
    ctx.fill();
  }

  // 5. Recessed Curved Sandy/Pebble Shorelines + Deep Riverbed Trough!
  const ry = lyToTexY(arena.riverY);
  const rh = (arena.riverHeight + 16) * s;
  if (isCannae) {
    const steps = 96;
    const drawCurvedSwath = (halfH: number, fillStyle: string) => {
      ctx.fillStyle = fillStyle;
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const px = (i / steps) * TEX_W;
        const wx = (px / TEX_W - 0.5) * PLANE_W;
        const rz = getCannaeRiverOffsetZ(wx);
        const cy = lyToTexY(arena.riverY + rz / ARENA_SCALE);
        const wobble = Math.sin(wx * 1.9) * 3.5 + Math.cos(wx * 3.1) * 2.0;
        if (i === 0) ctx.moveTo(px, cy - halfH + wobble);
        else ctx.lineTo(px, cy - halfH + wobble);
      }
      for (let i = steps; i >= 0; i--) {
        const px = (i / steps) * TEX_W;
        const wx = (px / TEX_W - 0.5) * PLANE_W;
        const rz = getCannaeRiverOffsetZ(wx);
        const cy = lyToTexY(arena.riverY + rz / ARENA_SCALE);
        const wobble = Math.sin(wx * 2.2 + 1.1) * 3.5 + Math.cos(wx * 2.9) * 2.0;
        ctx.lineTo(px, cy + halfH + wobble);
      }
      ctx.closePath();
      ctx.fill();
    };

    // Soft grassy bank AO rim -> sandy shore berm -> dark teal riverbed
    drawCurvedSwath(rh * 0.84, 'rgba(18, 44, 34, 0.34)');
    drawCurvedSwath(rh * 0.68, '#d4b375');
    drawCurvedSwath(rh * 0.54, '#a68752');
    drawCurvedSwath(rh * 0.44, '#144c63');

    // Grounded cool AO shadow skirts under both bridge abutments synced to curved riverbank!
    for (const br of arena.bridges) {
      const ax = lxToTexX(br.x);
      const bxWorld = (br.x - 240) * ARENA_SCALE;
      const ryBridge = lyToTexY(arena.riverY + getCannaeRiverOffsetZ(bxWorld) / ARENA_SCALE);
      for (const bankDir of [-1, 1]) {
        const ay = ryBridge + bankDir * rh * 0.48;
        const ao = ctx.createRadialGradient(ax, ay, 8, ax, ay, 44 * s);
        ao.addColorStop(0, 'rgba(14, 34, 24, 0.55)');
        ao.addColorStop(1, 'rgba(14, 34, 24, 0)');
        ctx.fillStyle = ao;
        ctx.beginPath();
        ctx.ellipse(ax, ay, 44 * s, 20 * s, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Tactile smooth rounded riverbank pebbles scattered along both sandy banks
    for (let i = 0; i < 64; i++) {
      const px = rand() * TEX_W;
      const wx = (px / TEX_W - 0.5) * PLANE_W;
      if (Math.abs(wx - (arena.bridges[0].x - 240) * ARENA_SCALE) < 2.2) continue;
      if (Math.abs(wx - (arena.bridges[1].x - 240) * ARENA_SCALE) < 2.2) continue;
      const rz = getCannaeRiverOffsetZ(wx);
      const cy = lyToTexY(arena.riverY + rz / ARENA_SCALE);
      const side = rand() > 0.5 ? 1 : -1;
      const py = cy + side * (rh * 0.49 + rand() * 8 * s);
      ctx.fillStyle = rand() > 0.4 ? '#efe2c2' : '#baa888';
      ctx.beginPath();
      ctx.ellipse(px, py, (2.2 + rand() * 2.5) * s, (1.5 + rand() * 1.6) * s, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (arena.id !== 'thermopylae') {
    const shoreGrad = ctx.createLinearGradient(0, ry - rh * 0.75, 0, ry + rh * 0.75);
    shoreGrad.addColorStop(0, 'rgba(198, 164, 96, 0)');
    shoreGrad.addColorStop(0.2, 'rgba(198, 164, 96, 0.92)');
    shoreGrad.addColorStop(0.32, '#16526e');
    shoreGrad.addColorStop(0.68, '#16526e');
    shoreGrad.addColorStop(0.8, 'rgba(198, 164, 96, 0.92)');
    shoreGrad.addColorStop(1, 'rgba(198, 164, 96, 0)');
    ctx.fillStyle = shoreGrad;
    ctx.fillRect(0, ry - rh * 0.75, TEX_W, rh * 1.5);
  } else {
    // Thermopylae warm sandy Aegean shoreline along West border
    const coastX = lxToTexX(arena.seaLeftWidth ?? 74);
    const coastGrad = ctx.createLinearGradient(coastX - 36 * s, 0, coastX + 26 * s, 0);
    coastGrad.addColorStop(0, '#16526e');
    coastGrad.addColorStop(0.45, '#e8ce92');
    coastGrad.addColorStop(1, 'rgba(232, 206, 146, 0)');
    ctx.fillStyle = coastGrad;
    ctx.fillRect(0, 0, coastX + 28 * s, TEX_H);
  }

  // 6. Delicate Wildflowers & Crisp Grass Tuft Accents Along Flank Meadows
  for (let i = 0; i < (isCannae ? 46 : 65); i++) {
    const fx = rand() * TEX_W;
    const fy = rand() * TEX_H;
    if (Math.abs(fy - ry) < 46 * s) continue;
    if (Math.abs(fx - b0X) < 30 * s || Math.abs(fx - b1X) < 30 * s) continue;
    if (isCannae && rand() > 0.55) {
      ctx.strokeStyle = 'rgba(42, 86, 38, 0.36)';
      ctx.lineWidth = 1.4 * s;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx - 2 * s, fy - 4 * s);
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + 2 * s, fy - 4 * s);
      ctx.stroke();
    } else {
      ctx.fillStyle = rand() > 0.45 ? 'rgba(255, 250, 215, 0.68)' : 'rgba(255, 224, 92, 0.68)';
      ctx.beginPath();
      ctx.arc(fx, fy, (1.5 + rand() * 1.2) * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return finalizeTexture(c, true, 1, 1);
}

/** Warm sculpted Roman travertine cobble deck + worn wheelpath & shadowed curb strips for Cannae bridges! */
export function createBridgeCobbleMaps(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const [colCanvas, colCtx] = makeCanvas(256, 256);
  const [bmpCanvas, bmpCtx] = makeCanvas(256, 256);
  const rand = seededRand(2167);

  colCtx.fillStyle = '#c8b389';
  colCtx.fillRect(0, 0, 256, 256);
  bmpCtx.fillStyle = '#505050';
  bmpCtx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const cols = 6;
  const bh = 256 / rows;
  const bw = 256 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 1 ? bw * 0.5 : 0;
    for (let col = -1; col <= cols; col++) {
      const bx = col * bw + offset;
      const by = r * bh;
      const shade = 0.9 + rand() * 0.2;
      colCtx.fillStyle = shade > 1.0 ? '#efe3c3' : shade > 0.95 ? '#e5d4ac' : '#d8c395';
      colCtx.beginPath();
      colCtx.roundRect(bx + 2, by + 2, bw - 4, bh - 4, 5);
      colCtx.fill();

      colCtx.fillStyle = 'rgba(255, 252, 232, 0.28)';
      colCtx.fillRect(bx + 4, by + 2.5, bw - 8, 2.5);
      colCtx.strokeStyle = 'rgba(82, 66, 44, 0.36)';
      colCtx.lineWidth = 1.6;
      colCtx.stroke();

      bmpCtx.fillStyle = '#d4d4d4';
      bmpCtx.beginPath();
      bmpCtx.roundRect(bx + 2, by + 2, bw - 4, bh - 4, 5);
      bmpCtx.fill();
    }
  }

  // Worn sunlit sandy travel wear along bridge center
  const centerPath = colCtx.createLinearGradient(0, 0, 256, 0);
  centerPath.addColorStop(0, 'rgba(18, 28, 36, 0.16)');
  centerPath.addColorStop(0.16, 'rgba(0, 0, 0, 0)');
  centerPath.addColorStop(0.5, 'rgba(255, 245, 212, 0.22)');
  centerPath.addColorStop(0.84, 'rgba(0, 0, 0, 0)');
  centerPath.addColorStop(1, 'rgba(18, 28, 36, 0.16)');
  colCtx.fillStyle = centerPath;
  colCtx.fillRect(0, 0, 256, 256);

  return {
    map: finalizeTexture(colCanvas, true, 1, 1),
    bumpMap: finalizeTexture(bmpCanvas, false, 1, 1),
  };
}

/** Running-bond hand-painted carved castle stone texture + matching grayscale bump map! */
export function createStoneMasonryMaps(
  lightHex: string,
  darkHex: string,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const [colCanvas, colCtx] = makeCanvas(256, 256);
  const [bmpCanvas, bmpCtx] = makeCanvas(256, 256);
  const rand = seededRand(lightHex.charCodeAt(1) * 97);

  colCtx.fillStyle = darkHex;
  colCtx.fillRect(0, 0, 256, 256);
  bmpCtx.fillStyle = '#383838';
  bmpCtx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const cols = 4;
  const bh = 256 / rows;
  const bw = 256 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 1 ? bw * 0.5 : 0;
    for (let col = -1; col <= cols; col++) {
      const bx = col * bw + offset;
      const by = r * bh;
      const tone = 0.88 + rand() * 0.22;

      colCtx.save();
      colCtx.fillStyle = lightHex;
      colCtx.beginPath();
      colCtx.roundRect(bx + 2, by + 2, bw - 4, bh - 4, 4);
      colCtx.fill();
      colCtx.fillStyle = tone > 1 ? `rgba(255,252,230,${((tone - 1) * 0.48).toFixed(2)})` : `rgba(42,36,24,${((1 - tone) * 0.45).toFixed(2)})`;
      colCtx.fill();
      // Warm sunlit rounded bevel + soft taupe mortar edge (not harsh black grid!)
      colCtx.fillStyle = 'rgba(255, 252, 232, 0.28)';
      colCtx.fillRect(bx + 4, by + 2.5, bw - 8, 3);
      colCtx.strokeStyle = 'rgba(58, 48, 36, 0.34)';
      colCtx.lineWidth = 1.8;
      colCtx.stroke();
      colCtx.restore();

      bmpCtx.fillStyle = '#cfcfcf';
      bmpCtx.beginPath();
      bmpCtx.roundRect(bx + 2, by + 2, bw - 4, bh - 4, 4);
      bmpCtx.fill();
      bmpCtx.fillStyle = '#ffffff';
      bmpCtx.fillRect(bx + 4, by + 3, bw - 8, 4);
    }
  }

  // Subtle vertical cool crevice shading gradient toward bottom
  const aoGrad = colCtx.createLinearGradient(0, 0, 0, 256);
  aoGrad.addColorStop(0, 'rgba(255, 250, 230, 0.08)');
  aoGrad.addColorStop(0.65, 'rgba(0, 0, 0, 0)');
  aoGrad.addColorStop(1, 'rgba(24, 38, 48, 0.24)');
  colCtx.fillStyle = aoGrad;
  colCtx.fillRect(0, 0, 256, 256);

  return {
    map: finalizeTexture(colCanvas, true, 2, 2),
    bumpMap: finalizeTexture(bmpCanvas, false, 2, 2),
  };
}

/** Rich warm oak planks texture + bump map for gates, wooden bridges, and siege decks */
export function createWoodPlankMaps(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const [colCanvas, colCtx] = makeCanvas(256, 256);
  const [bmpCanvas, bmpCtx] = makeCanvas(256, 256);
  const rand = seededRand(881);

  colCtx.fillStyle = '#472a12';
  colCtx.fillRect(0, 0, 256, 256);
  bmpCtx.fillStyle = '#2c2c2c';
  bmpCtx.fillRect(0, 0, 256, 256);

  const planks = 6;
  const pw = 256 / planks;
  for (let p = 0; p < planks; p++) {
    const px = p * pw;
    colCtx.fillStyle = p % 2 === 0 ? '#8c5a2f' : '#7d4f27';
    colCtx.fillRect(px + 2, 0, pw - 4, 256);

    colCtx.fillStyle = 'rgba(255, 224, 178, 0.14)';
    colCtx.fillRect(px + 3, 0, 5, 256);

    colCtx.strokeStyle = 'rgba(54, 30, 12, 0.35)';
    colCtx.lineWidth = 1.4;
    for (let g = 0; g < 6; g++) {
      const gx = px + 6 + rand() * (pw - 12);
      colCtx.beginPath();
      colCtx.moveTo(gx, 0);
      colCtx.bezierCurveTo(gx + 3, 85, gx - 3, 170, gx, 256);
      colCtx.stroke();
    }

    bmpCtx.fillStyle = '#c8c8c8';
    bmpCtx.fillRect(px + 2, 0, pw - 4, 256);
  }

  // Iron stud rivets at plank ends
  for (let p = 0; p < planks; p++) {
    const cx = p * pw + pw * 0.5;
    for (const ry of [18, 238]) {
      colCtx.fillStyle = '#2d3540';
      colCtx.beginPath();
      colCtx.arc(cx, ry, 4, 0, Math.PI * 2);
      colCtx.fill();
    }
  }

  return {
    map: finalizeTexture(colCanvas, true, 1, 1),
    bumpMap: finalizeTexture(bmpCanvas, false, 1, 1),
  };
}

/** Striped royal pavilion fabric / scalloped golden trim texture for King Keep roofs */
export function createRoofStripedMap(primaryHex: string, trimHex: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, 256, 256);
  const stripes = 8;
  const sw = 256 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 1 ? 'rgba(255, 250, 224, 0.2)' : 'rgba(20, 32, 52, 0.14)';
    ctx.fillRect(i * sw, 0, sw, 256);
  }
  const crown = ctx.createLinearGradient(0, 0, 0, 256);
  crown.addColorStop(0, 'rgba(255, 248, 212, 0.28)');
  crown.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
  crown.addColorStop(1, 'rgba(18, 28, 48, 0.28)');
  ctx.fillStyle = crown;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = trimHex;
  ctx.fillRect(0, 222, 256, 34);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
  ctx.fillRect(0, 225, 256, 5);
  return finalizeTexture(c, true, 1, 1);
}

/** Crisp emblem painted shield texture for warriors & castle banners */
export function createShieldEmblemTexture(
  primaryHex: string,
  trimHex: string,
  emblem: ArenaId,
  isPlayer: boolean,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, 128, 128);

  // Glossy radial shading highlight
  const g = ctx.createRadialGradient(48, 42, 6, 64, 64, 62);
  g.addColorStop(0, 'rgba(255, 255, 255, 0.25)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0.28)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);

  // Golden rim border ring
  ctx.strokeStyle = trimHex;
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.arc(64, 64, 56, 0, Math.PI * 2);
  ctx.stroke();

  // Faction emblem in center
  ctx.fillStyle = trimHex;
  ctx.strokeStyle = '#181e28';
  ctx.lineWidth = 3;
  if (emblem === 'thermopylae' && isPlayer) {
    // Bold Spartan Lambda Λ
    ctx.beginPath();
    ctx.moveTo(38, 92);
    ctx.lineTo(64, 30);
    ctx.lineTo(90, 92);
    ctx.lineTo(76, 92);
    ctx.lineTo(64, 58);
    ctx.lineTo(52, 92);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (emblem === 'agincourt') {
    // Crisp cross / royal crest bars
    ctx.fillRect(56, 26, 16, 76);
    ctx.fillRect(26, 56, 76, 16);
  } else {
    // Mediterranean Sunburst Star / Crescent Emblem
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const r = i % 2 === 0 ? 30 : 12;
      const px = 64 + Math.cos(a) * r;
      const py = 64 + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  return finalizeTexture(c, true, 1, 1);
}

let cachedContactTex: THREE.CanvasTexture | null = null;
export function getSoftContactShadowTexture(): THREE.CanvasTexture {
  if (cachedContactTex) return cachedContactTex;
  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 12, 64, 64, 62);
  g.addColorStop(0, 'rgba(14, 34, 24, 0.62)');
  g.addColorStop(0.58, 'rgba(14, 34, 24, 0.28)');
  g.addColorStop(1, 'rgba(14, 34, 24, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  cachedContactTex = finalizeTexture(c, true, 1, 1);
  return cachedContactTex;
}

/** Custom GLSL Clash-Style Flowing River & Coastal Shader (elongated flow ribbons, curved bank surf & cool bridge shadow!) */
export function createStylizedWaterMaterial(
  bridgeWorldX0: number,
  bridgeWorldX1: number,
  isSea: boolean,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uBridgeX0: { value: bridgeWorldX0 },
      uBridgeX1: { value: bridgeWorldX1 },
      uIsSea: { value: isSea ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uBridgeX0;
      uniform float uBridgeX1;
      uniform float uIsSea;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      void main() {
        vec2 wp = vWorldPos.xz;
        float t = uTime;

        float edgeDist = uIsSea > 0.5
          ? clamp((1.0 - vUv.x) * 3.8, 0.0, 1.0)
          : min(vUv.y, 1.0 - vUv.y) * 2.0;

        vec3 deepCol = vec3(0.06, 0.44, 0.68);
        vec3 midCol  = vec3(0.14, 0.68, 0.84);
        vec3 shallow = vec3(0.42, 0.90, 0.90);

        vec3 base = mix(shallow, mix(midCol, deepCol, smoothstep(0.16, 0.86, edgeDist)), smoothstep(0.03, 0.42, edgeDist));

        // Stretched flowing watercolor current ribbons moving downstream (NO polka dots!)
        float flow1 = sin(wp.x * 0.42 - t * 1.35 + sin(wp.y * 2.2 + wp.x * 0.55) * 1.4);
        float flow2 = cos(wp.x * 0.68 - t * 1.85 - sin(wp.y * 3.1 - wp.x * 0.35) * 1.2);
        float ribbon1 = smoothstep(0.66, 0.92, flow1 * 0.5 + 0.5);
        float ribbon2 = smoothstep(0.74, 0.95, flow2 * 0.5 + 0.5);
        float flowBand = smoothstep(0.18, 0.45, edgeDist);
        base += vec3(0.16, 0.34, 0.36) * (ribbon1 * 0.48 + ribbon2 * 0.36) * flowBand;

        // Crisp double-line stylized bank surf foam
        float shoreWave = sin((uIsSea > 0.5 ? wp.y : wp.x) * 1.65 - t * 2.4) * 0.035;
        float foamMain = smoothstep(0.16 + shoreWave, 0.04, edgeDist);
        float foamThin = smoothstep(0.28 + shoreWave, 0.25 + shoreWave, edgeDist) * smoothstep(0.20 + shoreWave, 0.24 + shoreWave, edgeDist);
        float foamEdge = clamp(foamMain * 0.85 + foamThin * 0.55, 0.0, 1.0);

        // V-shaped whitewater wake curls trailing downstream around both bridges
        float dx0 = wp.x - uBridgeX0;
        float dx1 = wp.x - uBridgeX1;
        float bWake0 = smoothstep(2.55, 1.55, abs(dx0)) * smoothstep(1.32, 2.25, abs(dx0));
        float bWake1 = smoothstep(2.55, 1.55, abs(dx1)) * smoothstep(1.32, 2.25, abs(dx1));
        float wakeRipple = smoothstep(0.35, 0.88, sin(wp.x * 2.1 - t * 3.6 + abs(vUv.y - 0.5) * 5.0));
        float bridgeFoam = max(bWake0, bWake1) * wakeRipple * 0.72;

        // Subtle sparse pinpoint sunlight glints (never uniform dots)
        float gSeed = sin(wp.x * 1.73 - t * 1.9 + sin(wp.y * 4.1)) * cos(wp.y * 6.3 + wp.x * 0.8 - t * 2.1);
        float glint = smoothstep(0.92, 0.99, gSeed) * flowBand * 0.65;

        vec3 finalCol = mix(base, vec3(0.96, 0.99, 1.0), clamp(foamEdge * 0.78 + bridgeFoam + glint, 0.0, 1.0));
        float underBridge = max(smoothstep(2.15, 1.62, abs(dx0)), smoothstep(2.15, 1.62, abs(dx1)));
        finalCol *= mix(vec3(1.0), vec3(0.42, 0.58, 0.70), underBridge);
        float alpha = mix(0.84, 0.96, smoothstep(0.0, 0.18, edgeDist));
        gl_FragColor = vec4(finalCol, alpha);
      }
    `,
  });
}
