import type { RoyaleState } from './types.ts';
import type { RoyaleScene3D, SceneDeployPreview } from './scene3d.ts';
import {
  clampToPlayerDeploy,
  getPredictedMarchPath,
  getRiverCenterY,
  getRiverHalfWidth,
  getWalkableBounds,
} from './engine.ts';

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** Crisp Retina 2D HUD Overlay projected cleanly from True 3D World Coordinates! */
export function renderHudOverlay(
  ctx: CanvasRenderingContext2D,
  scene3d: RoyaleScene3D,
  state: RoyaleState,
  cssW: number,
  cssH: number,
  visualTime: number,
  preview: SceneDeployPreview | null,
  alpha = 1,
): void {
  ctx.clearRect(0, 0, cssW, cssH);

  // 1. Living Tower Glossy Supercell HP Bars + Crown/Shield Medallions
  const towerBarRects: Array<{ cx: number; cy: number; hw: number; hh: number }> = [];
  for (const tw of state.towers) {
    if (tw.destroyed) continue;
    const isPlayer = tw.side === 'player';
    const isKing = tw.slot === 'king';
    // Enemy King bar projects just below keep base; Player King & Outposts project cleanly!
    const anchor = isKing && !isPlayer
      ? scene3d.projectToScreen(tw.x, tw.y + 38, 0.2)
      : isKing
        ? scene3d.projectToScreen(tw.x, tw.y - 16, 4.35)
        : scene3d.projectToScreen(tw.x, tw.y + 24, 0.25);

    const hpRatio = clamp01(tw.hp / tw.maxHp);
    const trailRatio = clamp01(Math.max(tw.hp, tw.trailHp) / tw.maxHp);
    const bw = isKing ? 72 : 58;
    const bh = 11.5;
    const bx = anchor.x - bw * 0.5;
    const by = anchor.y - bh * 0.5;
    towerBarRects.push({ cx: anchor.x, cy: anchor.y, hw: bw * 0.5 + 10, hh: bh * 0.5 + 8 });
    const pct = Math.round(hpRatio * 100);

    ctx.save();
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

    if (trailRatio > hpRatio + 0.005) {
      ctx.fillStyle = '#fff1b8';
      ctx.beginPath();
      ctx.roundRect(bx, by, bw * trailRatio, bh, 4);
      ctx.fill();
    }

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

    ctx.font = '400 10px "Lilita One", Inter, sans-serif';
    ctx.lineJoin = 'round';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = '#101720';
    ctx.lineWidth = 2.6;
    ctx.strokeText(`${pct}%`, anchor.x, anchor.y + 0.5);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${pct}%`, anchor.x, anchor.y + 0.5);

    // Crown / Shield Medallion on left edge of HP bar
    const cx = bx - 2;
    const cy = anchor.y;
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
    ctx.restore();
  }

  // 2. Active Fighter Glossy HP Bars + Stakes Bar
  for (const st of state.stakes) {
    const pos = scene3d.projectToScreen(st.x, st.y + 12, 0.2);
    const ratio = clamp01(st.hp / st.maxHp);
    const bw = 44;
    ctx.fillStyle = '#111822';
    ctx.beginPath();
    ctx.roundRect(pos.x - bw * 0.5, pos.y, bw, 5, 2.5);
    ctx.fill();
    ctx.fillStyle = '#8ef5a8';
    ctx.beginPath();
    ctx.roundRect(pos.x - bw * 0.5 + 0.5, pos.y + 0.5, (bw - 1) * ratio, 4, 2);
    ctx.fill();
  }

  const placedHpBars: Array<{ x: number; y: number }> = [];
  for (const f of state.fighters) {
    if (f.hp <= 0) continue;
    const isPlayer = f.side === 'player';
    const isElephant = f.spriteKey === 'c-elephant';
    const hpRatio = clamp01(f.hp / f.maxHp);
    const trailRatio = clamp01(Math.max(f.hp, f.trailHp) / f.maxHp);

    if (hpRatio < 0.99 || f.cardId === 'champion' || f.isMounted) {
      const ix = f.prevX + (f.x - f.prevX) * alpha;
      const iy = f.prevY + (f.y - f.prevY) * alpha;
      const headH = isElephant ? 3.4 : f.isMounted ? 2.5 : f.cardId === 'champion' ? 2.6 : 1.9;
      const pos = scene3d.projectToScreen(ix + f.knockX, iy + f.knockY, headH);
      const bw = isElephant ? 46 : f.isMounted || f.cardId === 'champion' ? 36 : 28;
      const bh = 5.5;
      const bx = pos.x - bw * 0.5;
      let by = pos.y - 6;
      for (let s = 0; s < 5; s++) {
        const hitBar = placedHpBars.some((p) => Math.abs(p.x - bx) < 28 && Math.abs(p.y - by) < 9);
        const hitTower = towerBarRects.some(
          (t) => Math.abs(t.cx - pos.x) < t.hw + bw * 0.5 - 6 && Math.abs(t.cy - (by + bh * 0.5)) < t.hh + bh * 0.5,
        );
        if (!hitBar && !hitTower) break;
        by -= 9;
      }
      placedHpBars.push({ x: bx, y: by });

      ctx.fillStyle = '#111822';
      ctx.beginPath();
      ctx.roundRect(bx - 1.5, by - 1.5, bw + 3, bh + 3, 3);
      ctx.fill();

      ctx.fillStyle = '#243144';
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
  }

  // 3. Elastic Overshoot Supercell Damage & Charge Popups (de-clumped & tower-bar safe)
  const placedPopups: Array<{ x: number; y: number }> = [];
  for (const pop of state.popups) {
    const cleanTxt = pop.text.replace(/[\u{1F300}-\u{1FAFF}⚡⚔👑🪵🏹🛡🔥]/gu, '').trim() || pop.text;
    const isCrit = cleanTxt.length > 4;
    const pt = scene3d.projectToScreen(pop.x, pop.y, 2.35);
    let px = pt.x;
    let py = pt.y;
    for (let k = 0; k < 6; k++) {
      const clashPop = placedPopups.some((p) => Math.abs(p.x - px) < 40 && Math.abs(p.y - py) < 20);
      const clashTower = towerBarRects.some((t) => Math.abs(t.cx - px) < t.hw + 16 && Math.abs(t.cy - py) < t.hh + 9);
      if (!clashPop && !clashTower) break;
      py -= 20;
      if (k === 1) px += pop.x > 240 ? -22 : 22;
      if (k === 3) px -= pop.x > 240 ? -38 : 38;
    }
    placedPopups.push({ x: px, y: py });

    const t = pop.age / pop.duration;
    const popScale =
      t < 0.16
        ? 0.42 + (t / 0.16) * 0.86
        : t < 0.3
          ? 1.28 - ((t - 0.16) / 0.14) * 0.28
          : 1.0;

    ctx.save();
    ctx.globalAlpha = t < 0.68 ? 1 : Math.max(0, (1 - t) / 0.32);
    ctx.translate(px, py);
    ctx.scale(popScale, popScale);
    ctx.font = `400 ${Math.round(pop.size + (isCrit ? 2 : 0.5))}px "Lilita One", Inter, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.fillStyle = '#101720';
    ctx.fillText(cleanTxt, 0, 2);
    ctx.strokeStyle = '#101720';
    ctx.lineWidth = isCrit ? 3.8 : 3.2;
    ctx.strokeText(cleanTxt, 0, 0);
    ctx.fillStyle = pop.color;
    ctx.fillText(cleanTxt, 0, 0);
    ctx.restore();
  }

  // 4. Clean Biome Zone Callouts (ONLY visible before match starts or while aiming a card!)
  if (!state.started || preview) {
    ctx.save();
    let previewClamped = preview ? clampToPlayerDeploy(state, preview.card, preview.x, preview.y) : null;
    let activeZoneId = '';
    let activeZoneLabel = '';
    if (preview && previewClamped && preview.card.unit) {
      for (const z of state.arena.zones) {
        if (
          previewClamped.x >= z.x &&
          previewClamped.x <= z.x + z.w &&
          previewClamped.y >= z.y &&
          previewClamped.y <= z.y + z.h
        ) {
          if (
            (z.kind === 'highground' && preview.card.unit.weapon === 'bow') ||
            (z.kind === 'speed_flank' && (preview.card.unit.isMounted || !preview.card.unit.isHeavy))
          ) {
            activeZoneId = z.id;
            activeZoneLabel = z.label;
            break;
          }
        }
      }
    }

    for (const z of state.arena.zones) {
      if (z.id === activeZoneId) continue;
      const cx = z.labelX ?? z.x + z.w * 0.5;
      const cy = z.labelY ?? z.y + z.h * 0.5;
      const pt = scene3d.projectToScreen(cx, cy, 0.3);
      const txt = z.label;
      ctx.font = '700 10px Fredoka, Inter, sans-serif';
      const tw = ctx.measureText(txt).width + 18;
      ctx.fillStyle = 'rgba(20, 30, 44, 0.86)';
      ctx.strokeStyle = z.kind === 'mud' ? '#e8b974' : '#ffe078';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(pt.x - tw * 0.5, pt.y - 10, tw, 20, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f5f8fc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, pt.x, pt.y);
    }

    if (!state.started && !preview) {
      const a = state.arena;
      const b = getWalkableBounds(a);
      const pulse = 0.5 + 0.5 * Math.sin(visualTime * 3.5);

      // Clean subtle curved frontline along south bank instead of flat green box wash
      ctx.save();
      ctx.strokeStyle = `rgba(255, 228, 122, ${(0.42 + pulse * 0.22).toFixed(2)})`;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([7, 7]);
      ctx.lineDashOffset = -visualTime * 18;
      ctx.beginPath();
      const segs = 24;
      for (let i = 0; i <= segs; i++) {
        const lx = b.minX + (i / segs) * (b.maxX - b.minX);
        const ly = getRiverCenterY(a, lx) + getRiverHalfWidth(a) + 8;
        const sp = scene3d.projectToScreen(lx, ly, 0.14);
        if (i === 0) ctx.moveTo(sp.x, sp.y);
        else ctx.lineTo(sp.x, sp.y);
      }
      ctx.stroke();
      ctx.restore();

      const tipPos = scene3d.projectToScreen(a.width * 0.5, a.riverY + 62, 0.3);
      const txt = 'DRAG OR TAP A CARD TO DEPLOY';
      ctx.font = '700 11px Fredoka, Inter, sans-serif';
      const tw = ctx.measureText(txt).width + 20;
      ctx.fillStyle = `rgba(18, 28, 42, ${(0.84 + pulse * 0.08).toFixed(2)})`;
      ctx.strokeStyle = '#ffd564';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(tipPos.x - tw * 0.5, tipPos.y - 12, tw, 24, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff6d6';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, tipPos.x, tipPos.y);
    }

    if (preview && previewClamped) {
      const clamped = previewClamped;

      // Snap guide line if aiming beyond deploy frontline into locked river/enemy ground
      if (!preview.valid && preview.card.kind !== 'spell' && Math.hypot(preview.x - clamped.x, preview.y - clamped.y) > 10) {
        const rawPt = scene3d.projectToScreen(preview.x, preview.y, 0.16);
        const clPt = scene3d.projectToScreen(clamped.x, clamped.y, 0.16);
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 200, 87, 0.6)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(rawPt.x, rawPt.y);
        ctx.lineTo(clPt.x, clPt.y);
        ctx.stroke();
        ctx.restore();
      }

      // Predicted Animated March Path across Bridge -> Base of Target Tower
      if (preview.card.kind !== 'spell') {
        const pathPts = getPredictedMarchPath(state, preview.card, clamped.x, clamped.y);
        if (pathPts.length >= 2) {
          const endIdx = pathPts.length - 1;
          const pLast = pathPts[endIdx];
          const pPrev = pathPts[endIdx - 1];
          const segLen = Math.hypot(pLast.x - pPrev.x, pLast.y - pPrev.y);
          if (segLen > 34) {
            const trim = 28 / segLen;
            pathPts[endIdx] = {
              x: pLast.x - (pLast.x - pPrev.x) * trim,
              y: pLast.y - (pLast.y - pPrev.y) * trim,
            };
          }
          const scrPts = pathPts.map((pt) => scene3d.projectToScreen(pt.x, pt.y, 0.16));
          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.setLineDash([7, 7]);
          ctx.lineDashOffset = -visualTime * 28;
          ctx.strokeStyle = 'rgba(14, 22, 34, 0.55)';
          ctx.lineWidth = 4.6;
          ctx.beginPath();
          ctx.moveTo(scrPts[0].x, scrPts[0].y);
          for (let i = 1; i < scrPts.length; i++) ctx.lineTo(scrPts[i].x, scrPts[i].y);
          ctx.stroke();

          ctx.strokeStyle = '#ffe57a';
          ctx.lineWidth = 2.6;
          ctx.stroke();

          const last = scrPts[scrPts.length - 1];
          const prev = scrPts[scrPts.length - 2];
          const ang = Math.atan2(last.y - prev.y, last.x - prev.x);
          ctx.setLineDash([]);
          ctx.fillStyle = '#ffe57a';
          ctx.strokeStyle = '#111822';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(last.x, last.y);
          ctx.lineTo(last.x - Math.cos(ang - 0.5) * 9, last.y - Math.sin(ang - 0.5) * 9);
          ctx.lineTo(last.x - Math.cos(ang + 0.5) * 9, last.y - Math.sin(ang + 0.5) * 9);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      const aimPos = scene3d.projectToScreen(clamped.x, clamped.y, 2.5);
      let tag = `${preview.card.roleLabel.toUpperCase()} · ${preview.card.cost} GOLD`;
      if (preview.card.kind === 'spell' && preview.card.spell) {
        const sRad = preview.card.spell.radius;
        let hitCnt = 0;
        for (const f of state.fighters) {
          if (f.side === 'enemy' && f.hp > 0 && Math.hypot(f.x - clamped.x, f.y - clamped.y) <= sRad + f.radius) {
            hitCnt++;
          }
        }
        for (const tw of state.towers) {
          if (tw.side === 'enemy' && !tw.destroyed && Math.hypot(tw.x - clamped.x, tw.y - clamped.y) <= sRad + tw.radius) {
            hitCnt++;
          }
        }
        if (hitCnt > 0) tag += ` · ${hitCnt} HIT`;
      }

      ctx.font = '400 11px "Lilita One", Inter, sans-serif';
      const tw = ctx.measureText(tag).width + 18;
      ctx.fillStyle = 'rgba(18, 28, 42, 0.92)';
      ctx.strokeStyle = preview.valid ? '#ffd564' : '#ffb84d';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(aimPos.x - tw * 0.5, aimPos.y - 12, tw, 22, 11);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff8df';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, aimPos.x, aimPos.y - 1);

      // Terrain Synergy Highlight Chip when standing on High Ground or Fast Flank
      if (activeZoneLabel) {
        ctx.font = '700 9.5px Fredoka, Inter, sans-serif';
        const bw = ctx.measureText(activeZoneLabel).width + 16;
        ctx.fillStyle = 'rgba(18, 56, 36, 0.92)';
        ctx.strokeStyle = '#8effb2';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.roundRect(aimPos.x - bw * 0.5, aimPos.y + 13, bw, 17, 8.5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#b4ffd0';
        ctx.fillText(activeZoneLabel, aimPos.x, aimPos.y + 21.5);
      }
    }
    ctx.restore();
  }

  // 5. Live Active Historical Strategy Callout Pill below Top Crest
  if (state.strategyCallout && !state.outcome) {
    const sc = state.strategyCallout;
    const cleanLabel = sc.label.replace(/[\u{1F300}-\u{1FAFF}⚔🏹🛡]/gu, '').trim();
    const txt = `${cleanLabel} · ${sc.sub}`;
    ctx.save();
    ctx.font = '700 10px Fredoka, Inter, sans-serif';
    const tw = Math.min(cssW - 24, ctx.measureText(txt).width + 20);
    const py = 74;
    ctx.fillStyle = 'rgba(18, 28, 42, 0.88)';
    ctx.strokeStyle = sc.color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(cssW * 0.5 - tw * 0.5, py - 10, tw, 20, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = sc.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, cssW * 0.5, py + 0.5, tw - 14);
    ctx.restore();
  }

  // 6. Supercell Glossy Notched War-Ribbon Announcement Banner
  if (state.announcement) {
    const ann = state.announcement;
    const cleanHead = ann.text.replace(/[\u{1F300}-\u{1FAFF}⚡⚔★⚠🎺🪵🛡]/gu, '').trim() || ann.text;
    const alpha = Math.min(1, ann.timer * 1.6);
    const bx = Math.max(18, cssW * 0.06);
    const bw = cssW - bx * 2;
    const by = cssH * 0.43;

    ctx.save();
    ctx.globalAlpha = alpha;

    ctx.font = '700 11px Fredoka, Inter, sans-serif';
    const maxSubW = bw - 26;
    let subLines: string[] = ann.sub ? [ann.sub] : [];
    if (ann.sub && ctx.measureText(ann.sub).width > maxSubW) {
      const words = ann.sub.split(' ');
      if (words.length > 1) {
        let bestK = 1;
        let bestMax = Infinity;
        for (let k = 1; k < words.length; k++) {
          const w1 = ctx.measureText(words.slice(0, k).join(' ')).width;
          const w2 = ctx.measureText(words.slice(k).join(' ')).width;
          const mx = Math.max(w1, w2);
          if (mx < bestMax) {
            bestMax = mx;
            bestK = k;
          }
        }
        subLines = [words.slice(0, bestK).join(' '), words.slice(bestK).join(' ')];
      }
    }
    const extraH = subLines.length > 1 ? 14 : 0;

    for (const sideDir of [-1, 1]) {
      const rx = sideDir < 0 ? bx : bx + bw;
      const notchX = rx + sideDir * 10;
      ctx.fillStyle = '#141d29';
      ctx.strokeStyle = '#111822';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rx, by - 20);
      ctx.lineTo(rx + sideDir * 15, by - 20);
      ctx.lineTo(notchX, by + 2 + extraH * 0.5);
      ctx.lineTo(rx + sideDir * 15, by + 24 + extraH);
      ctx.lineTo(rx, by + 24 + extraH);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(8, 14, 24, 0.52)';
    ctx.beginPath();
    ctx.roundRect(bx - 2, by - 28, bw + 4, 66 + extraH, 14);
    ctx.fill();

    const banGrad = ctx.createLinearGradient(0, by - 30, 0, by + 34 + extraH);
    banGrad.addColorStop(0, '#364d68');
    banGrad.addColorStop(0.55, '#1e2c3e');
    banGrad.addColorStop(1, '#141e2b');
    ctx.fillStyle = banGrad;
    ctx.strokeStyle = '#111822';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(bx, by - 30, bw, 64 + extraH, 13);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = ann.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(bx + 2, by - 28, bw - 4, 60 + extraH, 11);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.roundRect(bx + 6, by - 26, bw - 12, 22, 8);
    ctx.fill();

    ctx.font = '400 19px "Lilita One", Cinzel, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.fillStyle = '#101720';
    ctx.fillText(cleanHead, cssW * 0.5, by - 6, bw - 24);
    ctx.strokeStyle = '#101720';
    ctx.lineWidth = 3.8;
    ctx.strokeText(cleanHead, cssW * 0.5, by - 8, bw - 24);
    ctx.fillStyle = ann.color;
    ctx.fillText(cleanHead, cssW * 0.5, by - 8, bw - 24);

    ctx.font = '700 11px Fredoka, Inter, sans-serif';
    ctx.fillStyle = '#edf3fa';
    if (subLines.length > 0) {
      ctx.fillText(subLines[0], cssW * 0.5, by + (subLines.length > 1 ? 13 : 16), maxSubW);
    }
    if (subLines.length > 1) {
      ctx.fillText(subLines[1], cssW * 0.5, by + 28, maxSubW);
    }
    ctx.restore();
  }
}
