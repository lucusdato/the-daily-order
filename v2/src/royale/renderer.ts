import type { ArenaId, CardDef, RoyaleState } from './types.ts';
import { clampToPlayerDeploy, getWalkableBounds, isPlayerPocketUnlocked } from './engine.ts';
import { drawDioramaFighter, drawDioramaTower, getUnitPreviewImage } from './art.ts';

export interface RoyaleRenderPreview {
  card: CardDef;
  x: number;
  y: number;
  valid: boolean;
}

const arenaImageCache: Partial<Record<ArenaId, HTMLImageElement>> = {};

export function preloadArenaBackdrops(): void {
  const ids: ArenaId[] = ['cannae', 'agincourt', 'thermopylae'];
  for (const id of ids) {
    if (arenaImageCache[id]) continue;
    const img = new Image();
    img.decoding = 'async';
    img.src = `./assets/arenas/${id}.jpg`;
    arenaImageCache[id] = img;
  }
}

export function renderRoyaleArena(
  ctx: CanvasRenderingContext2D,
  state: RoyaleState,
  visualTime: number,
  preview: RoyaleRenderPreview | null,
  shakeOffset: { x: number; y: number },
): void {
  const arena = state.arena;
  const W = arena.width;
  const H = arena.height;

  ctx.save();
  ctx.translate(shakeOffset.x, shakeOffset.y);

  // 1. Real Sunlit Bad North / Thronefall 3D Diorama Arena Backdrop (Edge-to-Edge Spacious!)
  const bg = arenaImageCache[arena.id];
  if (bg && bg.complete && bg.naturalWidth > 0) {
    ctx.drawImage(bg, 0, 0, W, H);
  } else {
    ctx.fillStyle = '#7ec43b';
    ctx.fillRect(0, 0, W, H);
  }

  // Living Diorama Layer: Animated Flowing Water + Wind-Swaying Foliage & Grass Tufts!
  drawWaterShimmer(ctx, state, visualTime);
  drawSwayingFoliage(ctx, state, visualTime);

  // 2. Subtle Biosphere Zone Callout Badges (only before battle starts OR while aiming a card!)
  if (!state.started || preview) {
    drawCleanZonePills(ctx, state);
  }

  // 3. Deploy Zone & Unlocked Forward Pocket + Ghost Drop Preview!
  if (preview) {
    drawDeployZoneAndPreview(ctx, state, preview, visualTime);
  } else if (!state.started) {
    drawSubtleOpeningZone(ctx, state, visualTime);
  }

  // 4. Expanding Impact Rings & Spell Rain of Arrows!
  for (const r of state.rings) {
    const t = r.age / r.duration;
    const rad = r.radius + (r.maxRadius - r.radius) * t;
    ctx.save();
    ctx.globalAlpha = (1 - t) * 0.85;
    ctx.strokeStyle = r.color;
    ctx.lineWidth = 3.2 * (1 - t * 0.55);
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, rad, rad * 0.68, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  for (const sp of state.spells) {
    drawSpellEffect(ctx, sp);
  }

  // Quivering Stuck Arrows planted briefly in grass & tower stone!
  for (const sa of state.stuckArrows) {
    const t = sa.age / sa.duration;
    const alpha = t < 0.65 ? 0.9 : Math.max(0, (1 - t) / 0.35);
    const twang = Math.sin(sa.age * 52) * Math.max(0, 1 - sa.age / 0.25) * 0.22;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(sa.x, sa.y);
    ctx.rotate(sa.angle + twang);
    ctx.strokeStyle = '#3b2410';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-11, 0);
    ctx.lineTo(0, 0);
    ctx.stroke();

    ctx.strokeStyle = '#f5f8fc';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-9, 0);
    ctx.lineTo(-12.5, -2.5);
    ctx.moveTo(-9, 0);
    ctx.lineTo(-12.5, 2.5);
    ctx.stroke();

    ctx.fillStyle = '#dce6f2';
    ctx.beginPath();
    ctx.moveTo(2.5, 0);
    ctx.lineTo(-1, -1.8);
    ctx.lineTo(-1, 1.8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 5. Depth-Sorted Sculpted 2.5D Towers & Articulated Bad North Fighters!
  type DrawItem = { y: number; draw: () => void };
  const items: DrawItem[] = [];

  for (const tw of state.towers) {
    items.push({
      y: tw.y + 8,
      draw: () => drawDioramaTower(ctx, state, tw, visualTime),
    });
  }

  for (const st of state.stakes) {
    items.push({
      y: st.y,
      draw: () => drawWoodenStakes(ctx, st, visualTime),
    });
  }

  for (const f of state.fighters) {
    items.push({
      y: f.y,
      draw: () => drawDioramaFighter(ctx, state, f, visualTime),
    });
  }

  items.sort((a, b) => a.y - b.y);
  for (const it of items) it.draw();

  // 6. Silky Pure-White Curved Bad North Weapon Slash Ribbons!
  for (const sl of state.slashes) {
    drawBadNorthSlash(ctx, sl);
  }

  // 6a. Crisp 4-Point Cartoon Supercell Impact Starbursts!
  for (const hs of state.hitSparks) {
    const t = hs.age / hs.duration;
    const popScale = t < 0.35 ? 0.5 + (t / 0.35) * 0.65 : Math.max(0.15, 1.15 - ((t - 0.35) / 0.65) * 0.95);
    const alpha = t < 0.6 ? 1 : Math.max(0, (1 - t) / 0.4);
    const outerR = hs.size * popScale;
    const innerR = outerR * 0.28;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(hs.x, hs.y);
    ctx.rotate(hs.rot);

    // Outer colored spiky impact star
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const r = i % 2 === 0 ? outerR : innerR;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = hs.color;
    ctx.strokeStyle = '#18202c';
    ctx.lineWidth = 1.4;
    ctx.lineJoin = 'round';
    ctx.fill();
    ctx.stroke();

    // Crisp pure-white inner diamond
    const coreR = outerR * 0.52;
    const coreInner = coreR * 0.32;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const r = i % 2 === 0 ? coreR : coreInner;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    // 3 tiny radiating cartoon spark pips
    for (let p = 0; p < 3; p++) {
      const pa = (p / 3) * Math.PI * 2 + 0.45;
      const pr = outerR * (0.85 + t * 0.65);
      ctx.fillStyle = '#fff9d6';
      ctx.beginPath();
      ctx.arc(Math.cos(pa) * pr, Math.sin(pa) * pr, Math.max(1.2, 2.5 * (1 - t)), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 6b. Spinning Flying 3D Stone/Timber Debris Chunks & Billowing Collapse Dust Clouds!
  for (const db of state.debris) {
    const t = db.age / db.duration;
    ctx.save();
    if (db.kind === 'dust') {
      ctx.globalAlpha = (1 - t) * 0.72;
      ctx.fillStyle = db.color;
      ctx.beginPath();
      ctx.arc(db.x, db.y - db.z, db.w * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = db.shadeColor;
      ctx.beginPath();
      ctx.arc(db.x + 2, db.y - db.z + 2, db.w * 0.34, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Ground shadow under flying debris
      ctx.globalAlpha = (1 - t) * 0.32;
      ctx.fillStyle = '#141e12';
      ctx.beginPath();
      ctx.ellipse(db.x + 2, db.y + 3, db.w * 0.45, db.h * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();

      // Spinning sunlit 3D stone block / splintered beam / torn banner shard!
      ctx.globalAlpha = t < 0.75 ? 1 : (1 - t) / 0.25;
      ctx.translate(db.x, db.y - db.z);
      ctx.rotate(db.rot);
      ctx.fillStyle = db.color;
      ctx.strokeStyle = db.shadeColor;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(-db.w * 0.5, -db.h * 0.5, db.w, db.h, 1.5);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // 7. Crisp Parabolic White-Trail Arrows (straight out of Vibe 2!)
  for (const p of state.projectiles) {
    const arcZ = Math.sin(p.t * Math.PI) * p.arcHeight;
    const px = p.x;
    const py = p.y - arcZ;
    const prevT = Math.max(0, p.t - 0.18);
    const prevX = p.startX + (p.targetX - p.startX) * prevT;
    const prevY = p.startY + (p.targetY - p.startY) * prevT - Math.sin(prevT * Math.PI) * p.arcHeight;
    const ang = Math.atan2(py - prevY, px - prevX);

    // Moving Ground Shadow directly below flying projectile (gives crisp 3D altitude!)
    ctx.save();
    ctx.fillStyle = `rgba(12, 22, 12, ${Math.max(0.08, 0.28 * (1 - arcZ / 160)).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(
      p.x,
      p.y + 4,
      Math.max(2, 4.5 - arcZ * 0.04),
      Math.max(1.2, 2.4 - arcZ * 0.02),
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.restore();

    ctx.save();
    // Silky tapering white parabolic trail
    const grad = ctx.createLinearGradient(prevX, prevY, px, py);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    grad.addColorStop(1, p.kind === 'tower_arrow' ? 'rgba(255, 240, 172, 0.92)' : 'rgba(255, 255, 255, 0.92)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = p.kind === 'stone' ? 3.2 : 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(prevX, prevY);
    ctx.lineTo(px, py);
    ctx.stroke();

    // Crisp arrow tip / gleaming stone
    ctx.translate(px, py);
    ctx.rotate(ang);
    if (p.kind === 'stone') {
      ctx.fillStyle = '#fff5e0';
      ctx.beginPath();
      ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(6, 0);
      ctx.lineTo(-2, -2.8);
      ctx.lineTo(-2, 2.8);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // 8. Elastic Overshoot Supercell Damage & Charge Popups!
  for (const pop of state.popups) {
    const t = pop.age / pop.duration;
    const popScale =
      t < 0.16
        ? 0.42 + (t / 0.16) * 0.86
        : t < 0.30
          ? 1.28 - ((t - 0.16) / 0.14) * 0.28
          : 1.0;
    ctx.save();
    ctx.globalAlpha = t < 0.68 ? 1 : Math.max(0, (1 - t) / 0.32);
    ctx.translate(pop.x, pop.y);
    ctx.scale(popScale, popScale);
    ctx.font = `400 ${Math.round(pop.size + 1.5)}px "Lilita One", Inter, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.fillStyle = '#101720';
    ctx.fillText(pop.text, 0, 2);
    ctx.strokeStyle = '#101720';
    ctx.lineWidth = 3.6;
    ctx.strokeText(pop.text, 0, 0);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, 0, 0);
    ctx.restore();
  }

  // 9. Living Diorama Atmosphere: Drifting Cloud Shadows + Rain Splash Ripples / Soaring Meadow Birds!
  ctx.save();
  // Soft warm cloud shadows gliding lazily across the battlefield
  for (let c = 0; c < 2; c++) {
    const cx = ((c * 310 + visualTime * 14) % (W + 280)) - 140;
    const cy = 170 + c * 310 + Math.sin(visualTime * 0.18 + c) * 28;
    const grad = ctx.createRadialGradient(cx, cy, 12, cx, cy, 125);
    grad.addColorStop(0, arena.weather === 'rain' ? 'rgba(18, 28, 42, 0.12)' : 'rgba(20, 38, 22, 0.08)');
    grad.addColorStop(1, 'rgba(20, 38, 22, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 130, 68, -0.22, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  if (arena.weather === 'rain') {
    ctx.save();
    ctx.strokeStyle = 'rgba(224, 242, 255, 0.32)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 38; i++) {
      const rx = ((i * 89 + visualTime * 155) % (W + 40)) - 20;
      const ry = ((i * 131 + visualTime * 470) % (H + 40)) - 20;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 5, ry + 16);
      ctx.stroke();
    }
    // Tiny animated rain-splash rings popping across the river & mud puddles!
    for (let s = 0; s < 10; s++) {
      const phase = (visualTime * 1.9 + s * 0.37) % 1;
      const sx = 88 + ((s * 97) % 304);
      const sy = 250 + ((s * 61) % 240);
      ctx.strokeStyle = `rgba(220, 244, 255, ${(1 - phase) * 0.42})`;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(sx, sy, 2 + phase * 8, 1 + phase * 4, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  } else {
    // Gentle sunlit pollen + tiny gliding sunlit birds soaring across the arena!
    ctx.save();
    for (let i = 0; i < 18; i++) {
      const bx = ((i * 73 + visualTime * (20 + (i % 3) * 8)) % (W + 24)) - 12;
      const by = ((i * 119 + Math.sin(visualTime * 1.6 + i) * 18 + visualTime * 6) % (H + 24)) - 12;
      ctx.fillStyle = arena.id === 'cannae' ? 'rgba(255, 246, 198, 0.52)' : 'rgba(255, 252, 232, 0.48)';
      ctx.beginPath();
      ctx.arc(bx, by, 1.8 + (i % 2) * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
    // 2 tiny sunlit birds gliding gracefully across the upper sky
    for (let b = 0; b < 2; b++) {
      const bx = ((b * 260 + visualTime * (34 + b * 8)) % (W + 80)) - 40;
      const by = 115 + b * 290 + Math.sin(visualTime * 1.4 + b * 2) * 24;
      const flap = Math.sin(visualTime * 11 + b * 2.5) * 3.5;
      ctx.strokeStyle = 'rgba(255, 252, 240, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bx - 6, by + flap);
      ctx.quadraticCurveTo(bx - 2, by - 3, bx, by);
      ctx.quadraticCurveTo(bx + 2, by - 3, bx + 6, by + flap);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 9a. Warm Top-Left Golden-Hour Sunlit Bloom & Subtle Jewel-Box Vignette!
  ctx.save();
  const sunGrad = ctx.createRadialGradient(48, 36, 12, 48, 36, 360);
  sunGrad.addColorStop(0, arena.weather === 'rain' ? 'rgba(215, 236, 255, 0.08)' : 'rgba(255, 244, 198, 0.12)');
  sunGrad.addColorStop(1, 'rgba(255, 244, 198, 0)');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(0, 0, W, H);

  const vigGrad = ctx.createRadialGradient(W * 0.5, H * 0.48, W * 0.48, W * 0.5, H * 0.48, H * 0.64);
  vigGrad.addColorStop(0, 'rgba(10, 18, 28, 0)');
  vigGrad.addColorStop(1, 'rgba(10, 18, 28, 0.18)');
  ctx.fillStyle = vigGrad;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  // 9b. Live Historical Strategy Callout & On-Field Tactical Aura!
  if (state.strategyCallout && !state.outcome) {
    drawActiveStrategyOverlay(ctx, state, visualTime);
  }

  // 10. Supercell Glossy War-Ribbon Mid-Screen Banner Announcement
  if (state.announcement) {
    const ann = state.announcement;
    const alpha = Math.min(1, ann.timer * 1.6);
    const bx = 26;
    const bw = W - 52;
    const by = H * 0.43;
    ctx.save();
    ctx.globalAlpha = alpha;

    // Notched banner ribbon tails on left & right!
    ctx.fillStyle = '#141d29';
    ctx.strokeStyle = '#111822';
    ctx.lineWidth = 2;
    for (const sideDir of [-1, 1]) {
      const rx = sideDir < 0 ? bx : bx + bw;
      const notchX = rx + sideDir * 11;
      ctx.beginPath();
      ctx.moveTo(rx, by - 22);
      ctx.lineTo(rx + sideDir * 16, by - 22);
      ctx.lineTo(notchX, by + 2);
      ctx.lineTo(rx + sideDir * 16, by + 26);
      ctx.lineTo(rx, by + 26);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Outer dark ink bevel + drop shadow
    ctx.fillStyle = 'rgba(8, 14, 24, 0.52)';
    ctx.beginPath();
    ctx.roundRect(bx - 2, by - 28, bw + 4, 68, 14);
    ctx.fill();

    const banGrad = ctx.createLinearGradient(0, by - 32, 0, by + 34);
    banGrad.addColorStop(0, '#364d68');
    banGrad.addColorStop(0.55, '#1e2c3e');
    banGrad.addColorStop(1, '#141e2b');
    ctx.fillStyle = banGrad;
    ctx.strokeStyle = '#111822';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(bx, by - 32, bw, 66, 13);
    ctx.fill();
    ctx.stroke();

    // Inner gold bevel frame + glossy top highlight stripe
    ctx.strokeStyle = ann.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(bx + 2, by - 30, bw - 4, 62, 11);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.roundRect(bx + 6, by - 28, bw - 12, 24, 8);
    ctx.fill();

    ctx.font = '400 20px "Lilita One", Cinzel, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.fillStyle = '#101720';
    ctx.fillText(ann.text, W * 0.5, by - 7);
    ctx.strokeStyle = '#101720';
    ctx.lineWidth = 3.8;
    ctx.strokeText(ann.text, W * 0.5, by - 9);
    ctx.fillStyle = ann.color;
    ctx.fillText(ann.text, W * 0.5, by - 9);

    ctx.font = '700 11.5px Fredoka, Inter, sans-serif';
    ctx.fillStyle = '#edf3fa';
    ctx.fillText(ann.sub, W * 0.5, by + 16);
    ctx.restore();
  }

  ctx.restore();
}

/** Animated Flowing River Currents, White Foam Crests & Rolling Aegean Surf! */
function drawWaterShimmer(ctx: CanvasRenderingContext2D, state: RoyaleState, visualTime: number): void {
  const a = state.arena;
  ctx.save();
  ctx.lineCap = 'round';

  if (a.id !== 'thermopylae') {
    const topY = a.riverY - a.riverHeight * 0.5 + 4;
    const botY = a.riverY + a.riverHeight * 0.5 - 4;

    // 1. Continuous flowing turquoise-white current ribbons across river (clipped cleanly around bridges!)
    for (let i = 0; i < 14; i++) {
      const spd = 34 + (i % 3) * 14;
      const rx = ((i * 58 + visualTime * spd) % (a.width + 60)) - 30;
      const ry = topY + ((i * 13) % Math.max(8, botY - topY));
      const len = 18 + (i % 3) * 11;
      if (a.bridges.some((b) => rx + len > b.x - b.w * 0.48 && rx < b.x + b.w * 0.48)) continue;

      const wave = Math.sin(visualTime * 3.5 + i) * 1.8;
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(255, 255, 255, 0.62)' : 'rgba(182, 245, 255, 0.45)';
      ctx.lineWidth = i % 3 === 0 ? 2.4 : 1.8;
      ctx.beginPath();
      ctx.moveTo(rx, ry + wave);
      ctx.quadraticCurveTo(rx + len * 0.5, ry - wave, rx + len, ry + wave);
      ctx.stroke();
    }

    // 2. Animated foam ripples swirling downstream from bridge pilings!
    for (const br of a.bridges) {
      const foamPhase = (visualTime * 1.4) % 1;
      ctx.strokeStyle = `rgba(255, 255, 255, ${(1 - foamPhase) * 0.52})`;
      ctx.lineWidth = 2;
      const fx = br.x + br.w * 0.46 + foamPhase * 24;
      ctx.beginPath();
      ctx.moveTo(fx, a.riverY - 12);
      ctx.quadraticCurveTo(fx + 5, a.riverY, fx, a.riverY + 12);
      ctx.stroke();
    }

    // 3. Twinkling 4-point white diamond water sparkles!
    for (let s = 0; s < 10; s++) {
      const sx = 24 + ((s * 67 + 19) % (a.width - 48));
      const sy = topY + 4 + ((s * 17 + 7) % Math.max(8, botY - topY - 6));
      if (a.bridges.some((b) => sx > b.x - b.w * 0.52 && sx < b.x + b.w * 0.52)) continue;
      const tw = Math.pow(Math.max(0, Math.sin(visualTime * 3.6 + s * 2.17)), 3);
      if (tw > 0.08) drawDiamondGlint(ctx, sx, sy, 2.5 + tw * 3.2, tw * 0.85);
    }
  } else {
    // Thermopylae: Rolling Aegean Sea waves & animated white surf foam lapping the left coast!
    const coastX = (a.seaLeftWidth ?? 74) - 10;
    for (let layer = 0; layer < 2; layer++) {
      const surge = Math.sin(visualTime * 2.2 + layer * 1.8) * 6;
      ctx.strokeStyle = layer === 0 ? 'rgba(255, 255, 255, 0.72)' : 'rgba(205, 248, 255, 0.45)';
      ctx.lineWidth = layer === 0 ? 2.6 : 1.8;
      ctx.beginPath();
      for (let y = 10; y < a.height - 10; y += 18) {
        const sx = coastX - layer * 16 + surge + Math.sin(y * 0.035 + visualTime * 2.4 + layer) * 4.5;
        if (y === 10) ctx.moveTo(sx, y);
        else ctx.lineTo(sx, y);
      }
      ctx.stroke();
    }

    // Sparkling offshore Aegean wave glints + twinkling diamond sparkles
    for (let i = 0; i < 12; i++) {
      const sy = ((i * 68 + visualTime * 16) % (a.height - 20)) + 10;
      const sx = 10 + ((i * 23) % 34) + Math.sin(visualTime * 2.6 + i) * 4;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 10, sy + 5);
      ctx.stroke();
    }
    for (let s = 0; s < 12; s++) {
      const sx = 8 + ((s * 19 + 5) % 58);
      const sy = 26 + ((s * 83 + 11) % (a.height - 52));
      const tw = Math.pow(Math.max(0, Math.sin(visualTime * 3.8 + s * 1.93)), 3);
      if (tw > 0.08) drawDiamondGlint(ctx, sx, sy, 2.5 + tw * 3.4, tw * 0.88);
    }
  }
  ctx.restore();
}

function drawDiamondGlint(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  alpha: number,
): void {
  const ri = r * 0.28;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + ri, y - ri);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x + ri, y + ri);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - ri, y + ri);
  ctx.lineTo(x - r, y);
  ctx.lineTo(x - ri, y - ri);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Wind-Swaying Low-Poly Bushes, Cypress Trees, Grass Tufts & Fluttering Wheat! */
function drawSwayingFoliage(ctx: CanvasRenderingContext2D, state: RoyaleState, visualTime: number): void {
  const a = state.arena;
  ctx.save();

  // Gentle swaying grass blades & meadow tufts across the playable field
  const tuftCoords: Array<[number, number]> =
    a.id === 'cannae'
      ? [[54, 150], [426, 150], [48, 290], [432, 290], [52, 470], [428, 470], [54, 610], [426, 610], [210, 260], [270, 505]]
      : a.id === 'agincourt'
        ? [[68, 175], [412, 175], [64, 560], [416, 560], [235, 195], [245, 585]]
        : [[102, 190], [422, 190], [105, 540], [425, 540], [240, 240], [240, 520]];

  for (let i = 0; i < tuftCoords.length; i++) {
    const [tx, ty] = tuftCoords[i];
    const gust = Math.sin(visualTime * 2.4 + tx * 0.025 + ty * 0.015) * 4.2;

    ctx.save();
    ctx.translate(tx, ty);
    // Tiny sunlit wind-swaying grass cluster
    ctx.strokeStyle = a.id === 'agincourt' ? '#497d26' : '#5f9c28';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    for (const off of [-4, 0, 4]) {
      ctx.beginPath();
      ctx.moveTo(off, 0);
      ctx.quadraticCurveTo(off + gust * 0.5, -6, off + gust, -11);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Wind-swaying sculpted low-poly bushes & cypress accents tucked neatly along outer margins!
  const bushes: Array<{ x: number; y: number; r: number; kind: 'bush' | 'cypress' | 'wheat' }> =
    a.id === 'cannae'
      ? [
          { x: 20, y: 120, r: 10, kind: 'cypress' },
          { x: 460, y: 120, r: 10, kind: 'cypress' },
          { x: 22, y: 205, r: 12, kind: 'wheat' },
          { x: 458, y: 205, r: 12, kind: 'wheat' },
          { x: 22, y: 270, r: 11, kind: 'bush' },
          { x: 458, y: 270, r: 11, kind: 'bush' },
          { x: 22, y: 490, r: 11, kind: 'bush' },
          { x: 458, y: 490, r: 11, kind: 'bush' },
          { x: 22, y: 555, r: 12, kind: 'wheat' },
          { x: 458, y: 555, r: 12, kind: 'wheat' },
          { x: 20, y: 635, r: 10, kind: 'cypress' },
          { x: 460, y: 635, r: 10, kind: 'cypress' },
        ]
      : a.id === 'agincourt'
        ? [
            { x: 28, y: 140, r: 15, kind: 'bush' },
            { x: 452, y: 140, r: 15, kind: 'bush' },
            { x: 26, y: 280, r: 15, kind: 'bush' },
            { x: 454, y: 280, r: 15, kind: 'bush' },
            { x: 26, y: 480, r: 15, kind: 'bush' },
            { x: 454, y: 480, r: 15, kind: 'bush' },
            { x: 28, y: 620, r: 15, kind: 'bush' },
            { x: 452, y: 620, r: 15, kind: 'bush' },
          ]
        : [
            { x: 455, y: 140, r: 11, kind: 'cypress' },
            { x: 458, y: 245, r: 12, kind: 'bush' },
            { x: 456, y: 490, r: 12, kind: 'bush' },
            { x: 455, y: 615, r: 11, kind: 'cypress' },
          ];

  for (let i = 0; i < bushes.length; i++) {
    const b = bushes[i];
    const sway = Math.sin(visualTime * 2.1 + b.y * 0.02 + i) * 3.6;

    ctx.save();
    ctx.translate(b.x, b.y);

    if (b.kind === 'wheat') {
      // Fluttering golden wheat stalks rippling in the Mediterranean breeze!
      for (let k = -8; k <= 8; k += 4) {
        const wSway = Math.sin(visualTime * 3.2 + b.y * 0.04 + k * 0.4) * 3.2;
        ctx.strokeStyle = '#eab83a';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(k, 4);
        ctx.quadraticCurveTo(k + wSway * 0.5, -5, k + wSway, -12);
        ctx.stroke();
        ctx.fillStyle = '#ffe278';
        ctx.beginPath();
        ctx.ellipse(k + wSway, -13, 2, 3.6, wSway * 0.08, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (b.kind === 'cypress') {
      // Swaying Mediterranean cypress spire
      ctx.fillStyle = 'rgba(20, 32, 16, 0.25)';
      ctx.beginPath();
      ctx.ellipse(4, 4, b.r * 0.85, b.r * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#2d5c28';
      ctx.beginPath();
      ctx.moveTo(-b.r * 0.72, 2);
      ctx.quadraticCurveTo(-b.r * 0.5 + sway * 0.5, -b.r * 1.4, sway, -b.r * 2.6);
      ctx.quadraticCurveTo(b.r * 0.5 + sway * 0.5, -b.r * 1.4, b.r * 0.72, 2);
      ctx.closePath();
      ctx.fill();

      // Sunlit left face highlight
      ctx.fillStyle = '#47823a';
      ctx.beginPath();
      ctx.moveTo(-b.r * 0.65, 1);
      ctx.quadraticCurveTo(-b.r * 0.45 + sway * 0.5, -b.r * 1.3, sway, -b.r * 2.5);
      ctx.lineTo(0, 1);
      ctx.closePath();
      ctx.fill();
    } else {
      // Swaying low-poly sunlit foliage bush / oak crown!
      ctx.fillStyle = 'rgba(20, 32, 16, 0.24)';
      ctx.beginPath();
      ctx.ellipse(4, 5, b.r * 0.95, b.r * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#3d782b';
      ctx.beginPath();
      ctx.arc(sway * 0.6, -2, b.r * 0.88, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#64ab3a';
      ctx.beginPath();
      ctx.arc(sway - 3, -5, b.r * 0.62, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#89cc4b';
      ctx.beginPath();
      ctx.arc(sway - 5, -7, b.r * 0.34, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawCleanZonePills(ctx: CanvasRenderingContext2D, state: RoyaleState): void {
  ctx.save();
  for (const z of state.arena.zones) {
    const cx = z.labelX ?? z.x + z.w * 0.5;
    const cy = z.labelY ?? z.y + z.h * 0.5;
    const txt = `${z.icon} ${z.label}`;
    ctx.font = '800 9.5px Inter, sans-serif';
    const tw = ctx.measureText(txt).width + 16;
    ctx.fillStyle = 'rgba(26, 36, 50, 0.82)';
    ctx.strokeStyle = z.kind === 'mud' ? '#e8b974' : '#ffe078';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(cx - tw * 0.5, cy - 10, tw, 20, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f5f8fc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, cx, cy);
  }
  ctx.restore();
}

function drawSubtleOpeningZone(ctx: CanvasRenderingContext2D, state: RoyaleState, visualTime: number): void {
  const b = getWalkableBounds(state.arena);
  const topY = state.arena.riverY + state.arena.riverHeight * 0.5 + 12;
  const pulse = 0.5 + 0.5 * Math.sin(visualTime * 3.5);
  ctx.save();
  ctx.fillStyle = `rgba(104, 240, 160, ${0.06 + pulse * 0.04})`;
  ctx.strokeStyle = `rgba(255, 255, 255, ${0.52 + pulse * 0.25})`;
  ctx.lineWidth = 2;
  ctx.setLineDash([9, 7]);
  ctx.beginPath();
  ctx.roundRect(b.minX, topY, b.maxX - b.minX, b.maxY - topY, 12);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);

  const txt = 'DRAG OR TAP A CARD BELOW TO PLAY';
  ctx.font = '800 10.5px Inter, sans-serif';
  const tw = ctx.measureText(txt).width + 18;
  const cx = state.arena.width * 0.5;
  ctx.fillStyle = 'rgba(26, 36, 50, 0.88)';
  ctx.strokeStyle = '#e8be63';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(cx - tw * 0.5, topY + 12, tw, 22, 11);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fff5d8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(txt, cx, topY + 23);
  ctx.restore();
}

function drawDeployZoneAndPreview(
  ctx: CanvasRenderingContext2D,
  state: RoyaleState,
  preview: RoyaleRenderPreview,
  visualTime: number,
): void {
  const b = getWalkableBounds(state.arena);
  const riverBot = state.arena.riverY + state.arena.riverHeight * 0.5 + 10;
  const pulse = 0.5 + 0.5 * Math.sin(visualTime * 5);

  ctx.save();
  if (preview.card.kind === 'troop') {
    ctx.fillStyle = `rgba(92, 236, 152, ${0.14 + pulse * 0.05})`;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([8, 6]);
    ctx.lineDashOffset = -visualTime * 26;
    ctx.beginPath();
    ctx.roundRect(b.minX, riverBot, b.maxX - b.minX, b.maxY - riverBot, 10);
    ctx.fill();
    ctx.stroke();

    const midX = state.arena.width * 0.5;
    if (isPlayerPocketUnlocked(state, 'left')) {
      ctx.fillStyle = `rgba(255, 224, 108, ${0.18 + pulse * 0.06})`;
      ctx.strokeStyle = '#ffe078';
      ctx.beginPath();
      ctx.roundRect(b.minX, 226, midX - b.minX - 6, state.arena.riverY - 252, 10);
      ctx.fill();
      ctx.stroke();
    }
    if (isPlayerPocketUnlocked(state, 'right')) {
      ctx.fillStyle = `rgba(255, 224, 108, ${0.18 + pulse * 0.06})`;
      ctx.strokeStyle = '#ffe078';
      ctx.beginPath();
      ctx.roundRect(midX + 6, 226, b.maxX - midX - 6, state.arena.riverY - 252, 10);
      ctx.fill();
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  const pt = clampToPlayerDeploy(state, preview.card, preview.x, preview.y);
  if (preview.card.kind === 'spell' && preview.card.spell) {
    const r = preview.card.spell.radius;
    ctx.fillStyle = 'rgba(255, 206, 86, 0.22)';
    ctx.strokeStyle = '#ffe078';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (preview.card.unit) {
    const cnt = preview.card.unit.count;
    const offs: Array<[number, number]> =
      cnt === 1 ? [[0, 0]] : cnt === 2 ? [[-20, 0], [20, 0]] : [[-24, 10], [24, 10], [0, -14]];
    const previewImg = getUnitPreviewImage(preview.card.spriteKey);
    const spriteH = preview.card.id === 'champion' ? 62 : 46;
    const bob = -Math.abs(Math.sin(visualTime * 5)) * 4 - 4;
    const rot = visualTime * 1.4;
    const padR = preview.card.unit.radius + 3;

    for (const [ox, oy] of offs) {
      const px = pt.x + ox;
      const py = pt.y + oy;

      ctx.fillStyle = 'rgba(130, 250, 178, 0.32)';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(px, py + 2, padR, padR * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Rotating 4 corner target-reticle ticks around spawn pad!
      ctx.strokeStyle = '#ffe678';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      for (let c = 0; c < 4; c++) {
        const ca = rot + (c * Math.PI) / 2;
        const r1 = padR + 2;
        const r2 = padR + 6;
        ctx.beginPath();
        ctx.moveTo(px + Math.cos(ca) * r1, py + 2 + Math.sin(ca) * r1 * 0.62);
        ctx.lineTo(px + Math.cos(ca) * r2, py + 2 + Math.sin(ca) * r2 * 0.62);
        ctx.stroke();
      }

      if (previewImg) {
        ctx.save();
        ctx.globalAlpha = 0.78;
        ctx.fillStyle = 'rgba(12, 22, 12, 0.28)';
        ctx.beginPath();
        ctx.ellipse(px, py + 2, padR * 0.75, padR * 0.36, 0, 0, Math.PI * 2);
        ctx.fill();
        const aspect = previewImg.naturalWidth / previewImg.naturalHeight;
        const drawH = spriteH;
        const drawW = drawH * aspect;
        ctx.drawImage(previewImg, px - drawW * 0.5, py + bob - drawH * 0.88, drawW, drawH);
        ctx.restore();
      }
    }
  }

  const lbl = `${preview.card.roleLabel.toUpperCase()} · 🪙${preview.card.cost}`;
  ctx.font = '400 11.5px "Lilita One", Inter, sans-serif';
  const tw = ctx.measureText(lbl).width + 20;
  ctx.fillStyle = '#111822';
  ctx.beginPath();
  ctx.roundRect(pt.x - tw * 0.5 - 2, pt.y - 50, tw + 4, 26, 13);
  ctx.fill();

  ctx.fillStyle = 'rgba(26, 38, 54, 0.94)';
  ctx.strokeStyle = '#ffd564';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(pt.x - tw * 0.5, pt.y - 48, tw, 22, 11);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fff8df';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = '#101720';
  ctx.lineWidth = 2.5;
  ctx.lineJoin = 'round';
  ctx.strokeText(lbl, pt.x, pt.y - 37);
  ctx.fillText(lbl, pt.x, pt.y - 37);
  ctx.restore();
}

function drawBadNorthSlash(
  ctx: CanvasRenderingContext2D,
  sl: { x: number; y: number; angle: number; radius: number; weapon: string; color: string; age: number; duration: number; heavy: boolean },
): void {
  const t = sl.age / sl.duration;
  ctx.save();
  ctx.translate(sl.x, sl.y);
  ctx.rotate(sl.angle);
  ctx.globalAlpha = (1 - t) * 0.96;

  if (sl.weapon === 'spear' || sl.weapon === 'lance') {
    // Sleek tapered white/gold thrust flash!
    const len = sl.radius * (0.85 + t * 0.5);
    ctx.strokeStyle = sl.heavy ? '#ffe684' : '#ffffff';
    ctx.lineWidth = sl.heavy ? 7 * (1 - t * 0.55) : 4.5 * (1 - t * 0.55);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();
  } else {
    // Iconic Bad North pure-white silky curved crescent slash ribbon!
    const rad = sl.radius * (0.85 + t * 0.3);
    ctx.strokeStyle = sl.heavy ? '#ffe88a' : '#ffffff';
    ctx.lineWidth = (sl.heavy ? 9 : 6.5) * (1 - t * 0.5);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, rad, -1.25, 1.25);
    ctx.stroke();

    // Soft outer glow
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = (sl.heavy ? 15 : 11) * (1 - t * 0.5);
    ctx.beginPath();
    ctx.arc(0, 0, rad, -1.0, 1.0);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWoodenStakes(
  ctx: CanvasRenderingContext2D,
  st: { x: number; y: number; w: number; hp: number; maxHp: number; age: number; duration: number; hitFlash: number },
  visualTime: number,
): void {
  const count = 7;
  const startX = st.x - st.w * 0.44;
  const stepX = (st.w * 0.88) / (count - 1);
  const pop = Math.min(1, st.age / 0.22);
  const scaleY = pop < 1 ? 0.4 + pop * 0.6 : 1;

  ctx.save();
  if (st.hitFlash > 0) ctx.filter = 'brightness(1.45)';
  for (let i = 0; i < count; i++) {
    const sx = startX + i * stepX;
    const sy = st.y + (i % 2 === 0 ? -2 : 2);
    const lean = ((i - 3) * 0.045) + Math.sin(visualTime * 4 + i) * 0.01;

    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(1, scaleY);
    // Soft ground shadow
    ctx.fillStyle = 'rgba(18, 28, 14, 0.36)';
    ctx.beginPath();
    ctx.ellipse(2, 3, 6, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Angled sharpened oak stake pointing north toward charging French cavalry!
    ctx.rotate(lean);
    ctx.fillStyle = '#734821';
    ctx.strokeStyle = '#3b210b';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-3.4, 2);
    ctx.lineTo(-2.6, -15);
    ctx.lineTo(0, -23);
    ctx.lineTo(2.6, -15);
    ctx.lineTo(3.4, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Pale freshly-shaved wooden spike tip!
    ctx.fillStyle = '#f2d9a8';
    ctx.beginPath();
    ctx.moveTo(-2.2, -15);
    ctx.lineTo(0, -23);
    ctx.lineTo(2.2, -15);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Mini stake durability bar
  const ratio = Math.max(0, Math.min(1, st.hp / st.maxHp));
  const bw = 44;
  ctx.fillStyle = 'rgba(18, 28, 36, 0.78)';
  ctx.beginPath();
  ctx.roundRect(st.x - bw * 0.5, st.y + 7, bw, 4.5, 2.5);
  ctx.fill();
  ctx.fillStyle = '#8ef5a8';
  ctx.beginPath();
  ctx.roundRect(st.x - bw * 0.5 + 0.5, st.y + 7.5, (bw - 1) * ratio, 3.5, 2);
  ctx.fill();
  ctx.restore();
}

function drawActiveStrategyOverlay(ctx: CanvasRenderingContext2D, state: RoyaleState, visualTime: number): void {
  const sc = state.strategyCallout;
  if (!sc) return;
  const pulse = 0.55 + 0.45 * Math.sin(visualTime * 6);
  const W = state.arena.width;

  ctx.save();
  // On-field tactical visual cues!
  if (sc.id === 'envelop') {
    // Glowing golden pincer arrows curving inward from BOTH flanks on Cannae!
    ctx.strokeStyle = `rgba(255, 224, 102, ${0.38 + pulse * 0.34})`;
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.setLineDash([8, 6]);
    ctx.lineDashOffset = -visualTime * 36;
    ctx.beginPath();
    ctx.moveTo(84, 345);
    ctx.quadraticCurveTo(130, 225, 210, 185);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(W - 84, 345);
    ctx.quadraticCurveTo(W - 130, 225, W - 210, 185);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (sc.id === 'phalanx') {
    // Gleaming golden-bronze Phalanx Shield Wall arc across the Left Sea Gate Choke!
    const bL = state.arena.bridges[0];
    ctx.strokeStyle = `rgba(255, 206, 112, ${0.46 + pulse * 0.38})`;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(bL.x, state.arena.riverY + 26, 38, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  } else if (sc.id === 'mud_snipe') {
    // Crisp emerald target reticles pulsing over mud-bogged armored French foes!
    for (const f of state.fighters) {
      if (f.side === 'enemy' && f.hp > 0 && f.inMud && (f.isHeavy || f.isMounted)) {
        ctx.strokeStyle = `rgba(142, 255, 178, ${0.45 + pulse * 0.38})`;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(f.x, f.y - 16, 17 + pulse * 2.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  // Sleek Floating Strategy-Activated Pill below Top Crest (never blocks Enemy King!)
  const txt = `${sc.label} · ${sc.sub}`;
  ctx.font = '800 9.5px Inter, sans-serif';
  const tw = Math.min(W - 24, ctx.measureText(txt).width + 20);
  const py = 58;
  ctx.fillStyle = 'rgba(20, 30, 44, 0.88)';
  ctx.strokeStyle = sc.color;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(W * 0.5 - tw * 0.5, py - 10, tw, 20, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = sc.color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(txt, W * 0.5, py + 0.5);
  ctx.restore();
}

function drawSpellEffect(
  ctx: CanvasRenderingContext2D,
  sp: { x: number; y: number; radius: number; age: number; duration: number; side: string },
): void {
  const t = sp.age / sp.duration;
  ctx.save();
  ctx.fillStyle = sp.side === 'player' ? `rgba(255, 214, 96, ${(1 - t) * 0.22})` : `rgba(240, 72, 62, ${(1 - t) * 0.22})`;
  ctx.strokeStyle = sp.side === 'player' ? `rgba(255, 232, 140, ${(1 - t) * 0.9})` : `rgba(255, 118, 104, ${(1 - t) * 0.9})`;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(sp.x, sp.y, sp.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (t < 0.72) {
    const fall = t / 0.72;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + i * 0.7;
      const rad = (((i * 37) % 100) / 100) * (sp.radius * 0.86);
      const tx = sp.x + Math.cos(a) * rad;
      const ty = sp.y + Math.sin(a) * rad;
      const drop = Math.max(0, 1 - fall * 1.35 + (i % 4) * 0.08);
      const ax = tx + drop * 28;
      const ay = ty - drop * 115;
      ctx.beginPath();
      ctx.moveTo(ax + 7, ay - 18);
      ctx.lineTo(ax, ay);
      ctx.stroke();
    }
  }
  ctx.restore();
}
