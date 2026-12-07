import type { FighterState, RoyaleState, TowerState } from './types.ts';

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

const towerSprites: Record<string, HTMLImageElement> = {};
const rubbleSprites: Record<string, HTMLImageElement> = {};
const unitSprites: Record<string, HTMLImageElement> = {};
const unitAnimStrips: Record<string, HTMLImageElement> = {};

const TOWER_KEYS = [
  'cannae-p-outpost',
  'cannae-p-king',
  'cannae-e-outpost',
  'cannae-e-king',
  'agincourt-p-outpost',
  'agincourt-p-king',
  'agincourt-e-outpost',
  'agincourt-e-king',
  'thermopylae-p-outpost',
  'thermopylae-p-king',
  'thermopylae-e-outpost',
  'thermopylae-e-king',
];

const RUBBLE_PREFIXES = [
  'cannae-p',
  'cannae-e',
  'agincourt-p',
  'agincourt-e',
  'thermopylae-p',
  'thermopylae-e',
];

const UNIT_KEYS = [
  'c-shields',
  'c-archers',
  'c-lancer',
  'c-spears',
  'c-elephant',
  'c-volley',
  'r-shields',
  'r-archers',
  'r-lancer',
  'r-spears',
  'r-champ',
  'r-volley',
  'e-shields',
  'e-archers',
  'e-lancer',
  'e-spears',
  'f-lancer',
  'f-champ',
  'f-archers',
  'g-spartan',
  'g-archer',
  'g-lancer',
  'p-immortal',
  'p-archer',
  'p-champ',
];

/** Characters that have dedicated 4-frame (walk1, walk2, windup, strike) sprite strips */
const ANIM_KEYS = [
  'c-shields',
  'c-archers',
  'c-lancer',
  'c-spears',
  'c-elephant',
  'r-shields',
  'r-archers',
  'r-lancer',
  'r-spears',
  'r-champ',
  'e-shields',
  'e-archers',
  'e-lancer',
  'e-spears',
  'f-lancer',
  'f-champ',
  'f-archers',
  'g-spartan',
  'g-archer',
  'g-lancer',
  'p-immortal',
  'p-archer',
  'p-champ',
];

function loadSafeImg(url: string): HTMLImageElement {
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  return img;
}

export function preloadRoyaleSprites(): void {
  for (const k of TOWER_KEYS) {
    if (!towerSprites[k]) towerSprites[k] = loadSafeImg(`./assets/royale/towers/${k}.png`);
  }
  for (const pre of RUBBLE_PREFIXES) {
    for (const suf of ['damaged', 'collapse', 'outpost-rubble', 'king-rubble']) {
      const key = `${pre}-${suf}`;
      if (!rubbleSprites[key]) rubbleSprites[key] = loadSafeImg(`./assets/royale/rubble/${key}.png`);
    }
  }
  for (const k of UNIT_KEYS) {
    if (!unitSprites[k]) unitSprites[k] = loadSafeImg(`./assets/royale/units/${k}.png`);
  }
  for (const k of ANIM_KEYS) {
    if (!unitAnimStrips[k]) unitAnimStrips[k] = loadSafeImg(`./assets/royale/anims/${k}.png`);
  }
}

// Kick off eager sprite loading at module init (also keeps HMR refreshes instant!)
if (typeof window !== 'undefined') {
  preloadRoyaleSprites();
}

export function getCardPortraitUrl(portraitKey: string): string {
  return `./assets/royale/units/${portraitKey}.png`;
}

export function getUnitPreviewImage(spriteKey: string): HTMLImageElement | null {
  const img = unitSprites[spriteKey];
  return isImgReady(img) ? img : null;
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rOuter: number,
  rInner: number,
  fill: string,
  stroke?: string,
  lineWidth = 1.2,
): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const r = i % 2 === 0 ? rOuter : rInner;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

function isImgReady(img: HTMLImageElement | undefined): img is HTMLImageElement {
  return Boolean(img && img.complete && img.naturalWidth > 0);
}

/** Period-Accurate 3D Towers with Damaged State, Mid-Collapse Explosion Frame, and Sculpted 3D Rubble Piles! */
export function drawDioramaTower(
  ctx: CanvasRenderingContext2D,
  state: RoyaleState,
  tw: TowerState,
  visualTime: number,
): void {
  const isPlayer = tw.side === 'player';
  const isKing = tw.slot === 'king';
  const sideTag = isPlayer ? 'p' : 'e';
  const pre = `${state.arena.id}-${sideTag}`;
  const healthyImg = towerSprites[`${pre}-${isKing ? 'king' : 'outpost'}`];
  const damagedImg = rubbleSprites[`${pre}-damaged`];
  const collapseImg = rubbleSprites[`${pre}-collapse`];
  const rubbleImg = rubbleSprites[`${pre}-${isKing ? 'king-rubble' : 'outpost-rubble'}`];

  ctx.save();
  ctx.translate(tw.x, tw.y);

  // ==================== DESTROYED: ANIMATED COLLAPSE -> PERMANENT 3D RUBBLE PILE ====================
  if (tw.destroyed) {
    const isCollapsing = tw.collapseTimer > 0;
    const collapseFrac = isCollapsing ? tw.collapseTimer / 0.78 : 0; // 1 -> 0

    // Soft grounded shadow under rubble pile
    ctx.fillStyle = 'rgba(18, 28, 16, 0.36)';
    ctx.beginPath();
    ctx.ellipse(4, 10, isKing ? 44 : 32, isKing ? 20 : 15, 0, 0, Math.PI * 2);
    ctx.fill();

    // 1. Mid-Collapse Burst Frame (first 0.45s of collapse!)
    if (collapseFrac > 0.38 && isImgReady(collapseImg)) {
      const shakeX = (Math.random() - 0.5) * 8 * collapseFrac;
      const shakeY = (1 - collapseFrac) * 14;
      const drawH = isKing ? 104 : 92;
      const drawW = drawH * (collapseImg.naturalWidth / collapseImg.naturalHeight);
      ctx.save();
      ctx.translate(shakeX, shakeY);
      ctx.scale(1 + (1 - collapseFrac) * 0.14, Math.max(0.65, collapseFrac * 1.15));
      ctx.drawImage(collapseImg, -drawW * 0.5, -drawH * 0.78, drawW, drawH);
      ctx.restore();
    } else if (isImgReady(rubbleImg)) {
      // 2. Real 3D Sculpted Period-Accurate Pile of Rubble!
      const settle = isCollapsing ? 1 + (collapseFrac / 0.38) * 0.12 : 1;
      const drawH = isKing ? 68 : 54;
      const drawW = drawH * (rubbleImg.naturalWidth / rubbleImg.naturalHeight);
      ctx.save();
      ctx.scale(settle, 2 - settle);
      ctx.drawImage(rubbleImg, -drawW * 0.5, -drawH * 0.66, drawW, drawH);
      ctx.restore();
    } else {
      // Clean fallback while rubble sprite loads
      ctx.fillStyle = '#c8b694';
      ctx.beginPath();
      ctx.ellipse(0, 2, isKing ? 34 : 24, isKing ? 18 : 13, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Lingering tiny embers/smoke rising gently from the fresh ruins
    ctx.save();
    for (let i = 0; i < 2; i++) {
      const p = (visualTime * 0.45 + i * 0.5) % 1;
      ctx.globalAlpha = (1 - p) * 0.24;
      ctx.fillStyle = '#474038';
      ctx.beginPath();
      ctx.arc(Math.sin(p * 5 + i) * 9, -8 - p * 26, 4 + p * 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();
    return;
  }

  // ==================== LIVING TOWER (HEALTHY -> CRACKED DAMAGED STATE) ====================
  const hpRatio = clamp01(tw.hp / tw.maxHp);
  const trailRatio = clamp01(Math.max(tw.hp, tw.trailHp) / tw.maxHp);
  const hitPulse = tw.hitFlash > 0 ? tw.hitFlash / 0.16 : 0;
  const fireKick = tw.fireFlash > 0 ? tw.fireFlash / 0.2 : 0;
  const sx = 1 + hitPulse * 0.065 + fireKick * 0.035;
  const sy = 1 - hitPulse * 0.055 - fireKick * 0.045;

  // 2-Layer Supercell Directional Contact Shadow & Ground Plinth
  const srx = isKing ? 48 : 34;
  const sry = isKing ? 23 : 16;
  const shGrad = ctx.createRadialGradient(6, 10, 4, 6, 10, srx);
  shGrad.addColorStop(0, 'rgba(12, 22, 12, 0.42)');
  shGrad.addColorStop(1, 'rgba(12, 22, 12, 0)');
  ctx.fillStyle = shGrad;
  ctx.beginPath();
  ctx.ellipse(6, 10, srx, sry, 0.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(12, 20, 12, 0.34)';
  ctx.beginPath();
  ctx.ellipse(1, 4, isKing ? 34 : 23, isKing ? 14 : 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Switch watchtower cleanly to its cracked/chipped 3D Damaged Sprite below 55% HP!
  const activeImg = !isKing && hpRatio < 0.55 && isImgReady(damagedImg) ? damagedImg : healthyImg;
  const targetH = isKing ? 96 : 86;

  ctx.save();
  ctx.scale(sx, sy);
  if (isImgReady(activeImg)) {
    const drawH = targetH;
    const drawW = drawH * (activeImg.naturalWidth / activeImg.naturalHeight);
    if (hitPulse > 0.25) ctx.filter = 'brightness(1.38)';
    ctx.drawImage(activeImg, -drawW * 0.5, -drawH * 0.78, drawW, drawH);
  } else {
    ctx.fillStyle = '#e8dcc0';
    ctx.beginPath();
    ctx.roundRect(-24, -48, 48, 56, 6);
    ctx.fill();
  }
  ctx.restore();

  // Subtle Warm Flickering Torch / Brazier Glow near the fortress entrance!
  const flicker =
    0.2 +
    0.07 * Math.sin(visualTime * 11 + tw.x * 0.2) +
    0.03 * Math.cos(visualTime * 23 + tw.y * 0.15);
  const torchR = isKing ? 24 : 17;
  const torchGrad = ctx.createRadialGradient(0, -targetH * 0.24, 1, 0, -targetH * 0.24, torchR);
  torchGrad.addColorStop(0, `rgba(255, 198, 84, ${flicker.toFixed(3)})`);
  torchGrad.addColorStop(1, 'rgba(255, 160, 40, 0)');
  ctx.fillStyle = torchGrad;
  ctx.beginPath();
  ctx.arc(0, -targetH * 0.24, torchR, 0, Math.PI * 2);
  ctx.fill();

  // Live Animated Wind-Fluttering Castle Pennant!
  {
    const fx = isKing ? 2 : 0;
    const fy = -targetH * (isKing ? 0.76 : 0.78);
    const poleH = isKing ? 14 : 11;
    const len = isKing ? 18 : 14;
    const fh = isKing ? 8 : 6.5;
    const phase = visualTime * 6.5 + tw.x * 0.08;
    const w1 = Math.sin(phase) * 2.1;
    const w2 = Math.sin(phase - 1.4) * 3.2;

    ctx.save();
    ctx.strokeStyle = '#2d2114';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(fx, fy + 2);
    ctx.lineTo(fx, fy - poleH);
    ctx.stroke();

    const flagCol = isPlayer ? state.arena.playerColor : state.arena.enemyColor;
    ctx.fillStyle = flagCol;
    ctx.strokeStyle = '#141b24';
    ctx.lineWidth = 1.2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(fx, fy - poleH + 1);
    ctx.quadraticCurveTo(fx + len * 0.5, fy - poleH + 1 + w1, fx + len, fy - poleH + fh * 0.35 + w2);
    ctx.quadraticCurveTo(fx + len * 0.5, fy - poleH + fh + w1 * 0.8, fx, fy - poleH + fh + 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 224, 112, 0.82)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(fx + 1, fy - poleH + 1.5);
    ctx.quadraticCurveTo(fx + len * 0.5, fy - poleH + 1.5 + w1, fx + len - 1, fy - poleH + fh * 0.35 + w2);
    ctx.stroke();

    ctx.fillStyle = '#ffd85e';
    ctx.beginPath();
    ctx.arc(fx, fy - poleH - 1, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Rising damage smoke wisps below 55% HP
  if (hpRatio < 0.55) {
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const p = (visualTime * 0.85 + i * 0.33) % 1;
      ctx.globalAlpha = (1 - p) * 0.44;
      ctx.fillStyle = '#3c352e';
      ctx.beginPath();
      ctx.arc(Math.sin(p * 6 + i) * 10, -targetH * 0.55 - p * 34, 5 + p * 8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Crisp 4-Point Cartoon Bow-Flash Starburst when firing!
  if (tw.fireFlash > 0) {
    const fScale = 0.55 + (tw.fireFlash / 0.2) * 0.75;
    drawFourPointStar(ctx, 0, -targetH * 0.58, 12 * fScale, 3.2 * fScale, '#ffe66e', '#1a202c', 1.2);
    drawFourPointStar(ctx, 0, -targetH * 0.58, 6.5 * fScale, 1.8 * fScale, '#ffffff');
  }

  // Supercell Glossy Tower HP Bar + Trailing White-Gold Damage Drain + Crown/Shield Medallion!
  const bw = isKing ? 72 : 58;
  const bh = 11.5;
  const by = isKing ? (isPlayer ? -targetH * 0.84 : 20) : 18;
  const bx = -bw * 0.5;
  const pct = Math.round(hpRatio * 100);

  // Drop shadow & thick dark-ink border
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.roundRect(bx - 2, by - 0.5, bw + 4, bh + 4, 6);
  ctx.fill();

  ctx.fillStyle = '#111822';
  ctx.beginPath();
  ctx.roundRect(bx - 2, by - 2, bw + 4, bh + 4, 5.5);
  ctx.fill();

  ctx.fillStyle = '#1b2330';
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 4);
  ctx.fill();

  // Animated trailing damage bar
  if (trailRatio > hpRatio + 0.005) {
    ctx.fillStyle = '#fff1b8';
    ctx.beginPath();
    ctx.roundRect(bx, by, bw * trailRatio, bh, 4);
    ctx.fill();
  }

  // Live HP gradient fill + glossy top specular band
  if (hpRatio > 0.005) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(bx, by, Math.max(4, bw * hpRatio), bh, 4);
    ctx.clip();

    const hpGrad = ctx.createLinearGradient(0, by, 0, by + bh);
    if (isPlayer) {
      hpGrad.addColorStop(0, '#69ccff');
      hpGrad.addColorStop(0.5, '#2998ff');
      hpGrad.addColorStop(1, '#1a78e8');
    } else {
      hpGrad.addColorStop(0, '#ff7369');
      hpGrad.addColorStop(0.5, '#f03830');
      hpGrad.addColorStop(1, '#cc1f19');
    }
    ctx.fillStyle = hpGrad;
    ctx.fillRect(bx, by, bw, bh);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.beginPath();
    ctx.roundRect(bx + 1.5, by + 1, bw - 3, bh * 0.42, 2.5);
    ctx.fill();
    ctx.restore();
  }

  // Bold Lilita One stroked percentage
  ctx.font = '400 10px "Lilita One", Inter, sans-serif';
  ctx.lineJoin = 'round';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = '#101720';
  ctx.lineWidth = 2.6;
  ctx.strokeText(`${pct}%`, 0, by + bh * 0.5 + 0.5);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${pct}%`, 0, by + bh * 0.5 + 0.5);

  // Miniature Crown (King Keep) or Shield (Outpost) Medallion on Left Edge
  {
    const cx = bx - 2;
    const cy = by + bh * 0.5;
    if (isKing) {
      ctx.fillStyle = '#111822';
      ctx.beginPath();
      ctx.arc(cx, cy, 8.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = tw.awake ? '#2a374a' : '#1d2633';
      ctx.strokeStyle = tw.awake ? '#ffd454' : '#8b7a58';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, 6.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = tw.awake ? '#ffe46b' : '#c4b494';
      ctx.beginPath();
      ctx.moveTo(cx - 4.2, cy + 2.6);
      ctx.lineTo(cx - 4.6, cy - 1.8);
      ctx.lineTo(cx - 2.1, cy + 0.4);
      ctx.lineTo(cx, cy - 3.2);
      ctx.lineTo(cx + 2.1, cy + 0.4);
      ctx.lineTo(cx + 4.6, cy - 1.8);
      ctx.lineTo(cx + 4.2, cy + 2.6);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = isPlayer ? '#2b8df7' : '#eb3b34';
      ctx.strokeStyle = '#111822';
      ctx.lineWidth = 1.8;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 5.2, cy - 4.6);
      ctx.lineTo(cx + 5.2, cy - 4.6);
      ctx.lineTo(cx + 5.2, cy + 0.4);
      ctx.quadraticCurveTo(cx + 4.6, cy + 4.6, cx, cy + 6.4);
      ctx.quadraticCurveTo(cx - 4.6, cy + 4.6, cx - 5.2, cy + 0.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = isPlayer ? '#cce8ff' : '#ffd2ce';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  ctx.restore();
}

/** True Multi-Frame 3D Animated Warriors + Sleek Clash Horse/Body Sway + Sky Drop-In Bounce! */
export function drawDioramaFighter(
  ctx: CanvasRenderingContext2D,
  _state: RoyaleState,
  f: FighterState,
  visualTime: number,
): void {
  const isPlayer = f.side === 'player';
  const isElephant = f.spriteKey === 'c-elephant';
  const animStrip = unitAnimStrips[f.spriteKey];
  const staticImg = unitSprites[f.spriteKey];
  const hasAnimStrip = isImgReady(animStrip);

  // 1. Snappy Sky Drop-In Bounce! (0.36s Clash deploy)
  let dropZ = 0;
  let dropSquashX = 1;
  let dropSquashY = 1;
  if (f.spawnTimer > 0) {
    const t = f.spawnTimer / 0.36;
    if (t > 0.28) {
      const fall = (t - 0.28) / 0.72;
      dropZ = fall * fall * 48;
      dropSquashX = 0.9;
      dropSquashY = 1.14;
    } else {
      const land = Math.sin((t / 0.28) * Math.PI);
      dropSquashX = 1 + land * 0.22;
      dropSquashY = 1 - land * 0.18;
    }
  }

  // 2. True Step-by-Step 4-Phase Kinematics [0=walk1, 1=walk2, 2=windup, 3=strike] + Alive Motion!
  let frameIndex = 0;
  let lunge = 0;
  let tilt = 0;
  let hopY = 0;
  let squashX = dropSquashX;
  let squashY = dropSquashY;
  const breath = Math.sin(visualTime * 4.4 + f.id * 1.7) * 0.025;

  if (f.animState === 'march') {
    const s = Math.sin(f.stridePhase);
    const c = Math.cos(f.stridePhase);
    // Crisp arch curve: stays higher in mid-stride, snaps down cleanly on foot plant!
    const bounce = Math.pow(Math.abs(s), 0.72);
    // Alternate walk / gallop frames right at foot contact!
    frameIndex = s >= 0 ? 0 : 1;
    // Unmistakable step-by-step lift, forward push-off surge, and swagger / horse gallop pitch!
    hopY = -bounce * (isElephant ? 5.4 : f.isMounted ? 9.6 : 5.8);
    lunge = Math.sin(f.stridePhase * 2) * (f.isMounted ? 3.2 : isElephant ? 1.8 : 2.4);
    tilt = f.isMounted ? c * 0.14 : s * (isElephant ? 0.068 : 0.095);
    // Heel-strike squash at bottom of each step + airborne stretch at apex!
    const impactSquash = Math.pow(1 - bounce, 2.0);
    squashX *= 1 + impactSquash * (f.isMounted ? 0.11 : 0.085) - bounce * 0.035;
    squashY *= 1 - impactSquash * (f.isMounted ? 0.095 : 0.075) + bounce * 0.045;
  } else if (f.animState === 'windup') {
    const p = 1 - f.animTimer / Math.max(0.01, f.attackWindup);
    frameIndex = 2; // TRUE WINDUP POSE (arm raised / spear drawn back / bow pulled / elephant rearing!)
    lunge = (hasAnimStrip ? -5.5 : -8.5) * p;
    tilt = (hasAnimStrip ? -0.14 : -0.25) * p;
    hopY = isElephant ? -p * 7 : -p * 2.5;
    squashX *= 1 - p * 0.08;
    squashY *= 1 + p * 0.095;
  } else if (f.animState === 'strike') {
    const p = 1 - f.animTimer / Math.max(0.01, f.attackStrike);
    frameIndex = 3; // TRUE STRIKE POSE (full slash / full spear thrust / full lance thrust / trunk slam!)
    const snap = Math.sin(Math.min(1, p * 1.45) * Math.PI * 0.55);
    lunge = hasAnimStrip ? 12.5 * snap : -8 + 24 * p;
    tilt = hasAnimStrip ? 0.15 * snap : -0.22 + 0.48 * p;
    hopY = isElephant ? Math.sin(p * Math.PI) * 3 : -Math.sin(p * Math.PI) * 3.5;
    squashX *= 1 + Math.sin(p * Math.PI) * 0.15;
    squashY *= 1 - Math.sin(p * Math.PI) * 0.11;
  } else if (f.animState === 'recover') {
    const p = 1 - f.animTimer / Math.max(0.01, f.attackRecover);
    frameIndex = p < 0.36 ? 3 : 0; // Hold follow-through briefly before smoothly resetting to guard!
    lunge = (hasAnimStrip ? 7.5 : 14) * (1 - p);
    tilt = (hasAnimStrip ? 0.09 : 0.22) * (1 - p);
    squashX *= 1 + breath;
    squashY *= 1 - breath;
  }

  const drawX = f.x + f.knockX + Math.cos(f.facing) * lunge;
  const drawY = f.y + f.knockY + Math.sin(f.facing) * lunge;
  const faceRight = Math.cos(f.facing) >= -0.05;

  ctx.save();
  ctx.translate(drawX, drawY);

  // Subtle foot-dust / hoof-dust puffs while marching!
  const speedNow = Math.hypot(f.vx, f.vy);
  if (f.animState === 'march' && speedNow > 22 && f.spawnTimer <= 0) {
    const backX = -Math.cos(f.facing);
    const backY = -Math.sin(f.facing);
    const puff = (f.stridePhase * 0.65) % 1;
    ctx.save();
    ctx.globalAlpha = (1 - puff) * (f.isMounted || isElephant ? 0.56 : 0.34);
    ctx.fillStyle = '#f5ecd8';
    ctx.beginPath();
    ctx.arc(backX * (10 + puff * 14), backY * (10 + puff * 14) + 2, 2.5 + puff * (f.isMounted ? 4.8 : 2.8), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Drop-in progress ring (0.36s Clash deploy!)
  if (f.spawnTimer > 0) {
    const t = f.spawnTimer / 0.36;
    ctx.strokeStyle = isPlayer ? '#82f8a8' : '#ff867a';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, f.radius + 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - t));
    ctx.stroke();
  }

  // Co-Op Push Synergy Shimmer Ring (Tank + Ranged/Cavalry combined-arms aura!)
  if (f.coopBuffed && f.spawnTimer <= 0) {
    const pulse = 0.55 + 0.45 * Math.sin(visualTime * 6.5 + f.id);
    ctx.strokeStyle = `rgba(255, 224, 102, ${0.42 + pulse * 0.32})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 1, (f.radius + 4) * (1 + pulse * 0.06), (f.radius + 4) * 0.54, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Sweeping Golden Charge Ribbons behind Galloping Lancers!
  if (f.chargeMult > 1 && f.chargeProgress >= 0.65) {
    const backX = -Math.cos(f.facing);
    const backY = -Math.sin(f.facing);
    const perpX = -backY;
    const perpY = backX;
    const alpha = clamp01((f.chargeProgress - 0.65) / 0.35);
    ctx.save();
    for (const off of [-8, 0, 8]) {
      const grad = ctx.createLinearGradient(0, 0, backX * 52, backY * 52);
      grad.addColorStop(0, `rgba(255, 228, 108, ${0.85 * alpha})`);
      grad.addColorStop(1, 'rgba(255, 228, 108, 0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = off === 0 ? 4.5 : 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(perpX * off, perpY * off);
      ctx.lineTo(backX * 48 + perpX * off, backY * 48 + perpY * off);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Hero Commander Power Aura (Clash of Clans active Hero Ability glow!)
  if (isPlayer && _state.powerActiveTimer > 0 && f.spawnTimer <= 0) {
    const pPulse = 0.65 + 0.35 * Math.sin(visualTime * 9 + f.id);
    if (_state.arena.commanderPower.id === 'hannibal_horn') {
      ctx.strokeStyle = `rgba(255, 224, 96, ${pPulse.toFixed(3)})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(0, 1, f.radius * 1.28, f.radius * 0.68, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (_state.arena.commanderPower.id === 'spartan_lock') {
      ctx.strokeStyle = `rgba(138, 255, 182, ${(0.58 + pPulse * 0.25).toFixed(3)})`;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(0, 1, f.radius * 1.24, f.radius * 0.66, 0, 0, Math.PI);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255, 210, 110, ${(0.48 + pPulse * 0.25).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 1, f.radius * 1.38, f.radius * 0.74, 0, Math.PI * 0.12, Math.PI * 0.88);
      ctx.stroke();
    }
  }

  // Soft Directional Top-Left-Lit Shadow + Crisp Double-Ring Team Marker
  const shadowScale = clamp01(1 - dropZ / 110);
  ctx.fillStyle = 'rgba(12, 22, 12, 0.38)';
  ctx.beginPath();
  ctx.ellipse(3, 4, f.radius * 1.12 * shadowScale, f.radius * 0.58 * shadowScale, 0.08, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(16, 24, 34, 0.62)';
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.ellipse(0, 1, f.radius * 0.96, f.radius * 0.5, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = isPlayer ? 'rgba(66, 168, 255, 0.92)' : 'rgba(246, 74, 64, 0.92)';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.ellipse(0, 1, f.radius * 0.96, f.radius * 0.5, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Draw Foot-Aligned 4-Frame Animated 3D Figurine (or static fallback!)
  const spriteH = isElephant ? 84 : f.cardId === 'champion' ? 70 : f.isMounted ? 68 : 52;
  ctx.save();
  ctx.translate(0, hopY - dropZ);
  ctx.rotate(faceRight ? tilt : -tilt);
  ctx.scale(squashX * (faceRight ? 1 : -1), squashY);

  if (f.hitFlash > 0) {
    ctx.filter = 'brightness(1.85)';
  }

  if (hasAnimStrip) {
    const fw = animStrip.naturalWidth / 4;
    const fh = animStrip.naturalHeight;
    const drawS = spriteH * 1.18;
    // Foot baseline sits at 92% of the square frame!
    ctx.drawImage(
      animStrip,
      frameIndex * fw,
      0,
      fw,
      fh,
      -drawS * 0.5,
      -drawS * 0.92,
      drawS,
      drawS,
    );
  } else if (isImgReady(staticImg)) {
    const aspect = staticImg.naturalWidth / staticImg.naturalHeight;
    const drawH = spriteH;
    const drawW = drawH * aspect;
    ctx.drawImage(staticImg, -drawW * 0.5, -drawH * 0.88, drawW, drawH);
  } else {
    ctx.fillStyle = isPlayer ? '#2979e8' : '#dc342c';
    ctx.beginPath();
    ctx.arc(0, -18, f.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Glossy Supercell Unit HP Bar with Trailing White-Gold Drain + Specular Shine!
  const hpRatio = clamp01(f.hp / f.maxHp);
  const trailRatio = clamp01(Math.max(f.hp, f.trailHp) / f.maxHp);
  if (hpRatio < 0.99 || f.cardId === 'champion' || f.isMounted) {
    const bw = isElephant ? 46 : f.isMounted || f.cardId === 'champion' ? 36 : 28;
    const bh = 5.5;
    const by = -spriteH * 0.96 - dropZ - 7;
    const bx = -bw * 0.5;

    ctx.fillStyle = '#111822';
    ctx.beginPath();
    ctx.roundRect(bx - 1.5, by - 1.5, bw + 3, bh + 3, 3);
    ctx.fill();

    ctx.fillStyle = '#1b2330';
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 2.2);
    ctx.fill();

    if (trailRatio > hpRatio + 0.008) {
      ctx.fillStyle = '#fff1b8';
      ctx.beginPath();
      ctx.roundRect(bx, by, bw * trailRatio, bh, 2.2);
      ctx.fill();
    }

    if (hpRatio > 0.005) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(bx, by, Math.max(3, bw * hpRatio), bh, 2.2);
      ctx.clip();

      const uGrad = ctx.createLinearGradient(0, by, 0, by + bh);
      if (isPlayer) {
        if (hpRatio < 0.35) {
          uGrad.addColorStop(0, '#ffc952');
          uGrad.addColorStop(1, '#e67b12');
        } else {
          uGrad.addColorStop(0, '#66ccff');
          uGrad.addColorStop(1, '#1c78e6');
        }
      } else {
        uGrad.addColorStop(0, '#ff766b');
        uGrad.addColorStop(1, '#cc221c');
      }
      ctx.fillStyle = uGrad;
      ctx.fillRect(bx, by, bw, bh);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.fillRect(bx + 1, by + 0.7, bw - 2, bh * 0.42);
      ctx.restore();
    }
  }

  if (f.inMud && (f.isHeavy || f.isMounted)) {
    const pulse = 0.7 + 0.3 * Math.sin(visualTime * 6);
    ctx.fillStyle = `rgba(255, 224, 168, ${pulse})`;
    ctx.font = '800 8px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MUD', 0, -spriteH * 0.96 - dropZ - 12);
  }

  ctx.restore();
}
