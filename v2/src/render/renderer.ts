import type { SimState, SoldierState, SquadState, Vec2 } from '../sim/types.ts';
import type { GameAssets } from './assets.ts';
import { IsoCamera, projectIso } from './camera.ts';
import { clamp, getElevation } from '../sim/stats.ts';
import { computeFormationSlots } from '../sim/formation.ts';

export interface RenderUIState {
  selectedIds: Set<string>;
  hoveredSquadId: string | null;
  showLabels: boolean;
  boxSelect: { x1: number; y1: number; x2: number; y2: number } | null;
  lineDrag: { x1: number; y1: number; x2: number; y2: number } | null; // world coords
  visualTime: number;
}

interface SortableItem {
  sortY: number;
  draw: (ctx: CanvasRenderingContext2D) => void;
}

export function renderBattlefield(
  ctx: CanvasRenderingContext2D,
  state: SimState,
  camera: IsoCamera,
  assets: GameAssets,
  ui: RenderUIState,
): void {
  const w = camera.viewW;
  const h = camera.viewH;
  const bw = state.battle.worldWidth;
  const bh = state.battle.worldHeight;
  const z = camera.zoom;

  // Deep warm olive-brown surround outside the map border
  ctx.fillStyle = state.battle.surroundColor || '#2d2618';
  ctx.fillRect(0, 0, w, h);

  // Subtle drop shadow under the isometric map slab
  const c0 = camera.worldToScreen(0, 0);
  const c1 = camera.worldToScreen(bw, 0);
  const c2 = camera.worldToScreen(bw, bh);
  const c3 = camera.worldToScreen(0, bh);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(c0.x, c0.y + 12 * z);
  ctx.lineTo(c1.x, c1.y + 12 * z);
  ctx.lineTo(c2.x, c2.y + 12 * z);
  ctx.lineTo(c3.x, c3.y + 12 * z);
  ctx.closePath();
  ctx.fillStyle = '#18130b';
  ctx.fill();

  // Isometric beveled earth lip along bottom two edges (gives crisp AoE2 diorama feel!)
  const lip = 16 * z;
  ctx.beginPath();
  ctx.moveTo(c3.x, c3.y);
  ctx.lineTo(c2.x, c2.y);
  ctx.lineTo(c2.x, c2.y + lip);
  ctx.lineTo(c3.x, c3.y + lip);
  ctx.closePath();
  ctx.fillStyle = '#5a492e';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(c1.x, c1.y);
  ctx.lineTo(c2.x, c2.y);
  ctx.lineTo(c2.x, c2.y + lip);
  ctx.lineTo(c1.x, c1.y + lip);
  ctx.closePath();
  ctx.fillStyle = '#473923';
  ctx.fill();

  // Clip main battlefield slab
  ctx.beginPath();
  ctx.moveTo(c0.x, c0.y);
  ctx.lineTo(c1.x, c1.y);
  ctx.lineTo(c2.x, c2.y);
  ctx.lineTo(c3.x, c3.y);
  ctx.closePath();
  ctx.save();
  ctx.clip();

  // 1. Painted seamless Mediterranean meadow terrain (anchored cleanly to world iso space!)
  drawTerrain(ctx, state, camera, assets, ui.visualTime);

  // 2. Biome features: woods funnel, ploughed mud, Aufidus river, Aegean sea, Kallidromos cliffs & goat path
  drawWoodsFunnelFloor(ctx, state, camera);
  drawMudFunnel(ctx, state, camera, ui.visualTime);
  drawAufidusRiver(ctx, state, camera, ui.visualTime);
  drawAegeanSea(ctx, state, camera, ui.visualTime);
  drawSouthernCliffs(ctx, state, camera);

  // 3. Subtle terrain elevation tracks & camp roads
  drawCampGround(ctx, state, camera);

  // 4. Weather ribbons (Volturnus dust or subtle ambient drift)
  if (state.battle.weather !== 'rain') {
    drawWindDust(ctx, state, camera, ui.visualTime);
  }

  // 5. Active order paths, commander aura, & ground feedback rings
  drawOrderPathsAndRings(ctx, state, camera, ui);

  // 6. Right-drag ghost formation preview
  if (ui.lineDrag) {
    drawLineDragGhost(ctx, state, camera, ui);
  }

  // 7. Fallen soldiers (subtle flattened corpses left on the dusty plain)
  drawFallenSoldiers(ctx, state, camera, assets);

  // 8. Ground selection rings & subtle faction base pads (drawn beneath feet)
  drawUnitGroundBases(ctx, state, camera, ui);

  // 9. Expanding ground rings (Rally Horn & Historical Beats)
  drawGroundParticles(ctx, state, camera);

  // 10. Depth-sorted living soldiers + isometric props (trees, rocks, tents, reeds)
  const sortables: SortableItem[] = [];

  for (const prop of state.battle.props) {
    const img = assets.props[prop.spriteKey];
    if (!img) continue;
    const elev = getElevation(state.battle, prop.x, prop.y);
    const sp = camera.worldToScreen(prop.x, prop.y, elev);
    const drawW = img.width * prop.scale * z;
    const drawH = img.height * prop.scale * z;
    if (sp.x + drawW < -40 || sp.x - drawW > w + 40 || sp.y < -60 || sp.y - drawH > h + 60) {
      continue;
    }
    sortables.push({
      sortY: sp.y,
      draw: (c) => {
        // Soft grounded oval shadow
        c.fillStyle = 'rgba(38, 29, 14, 0.28)';
        c.beginPath();
        c.ellipse(sp.x + 6 * z, sp.y - 3 * z, drawW * 0.36, drawW * 0.14, 0, 0, Math.PI * 2);
        c.fill();

        c.save();
        c.translate(sp.x, sp.y);
        if (prop.flip) c.scale(-1, 1);
        c.drawImage(img, -drawW * 0.5, -drawH * 0.9, drawW, drawH);
        c.restore();
      },
    });
  }

  // Deployed sharpened wooden stakes (depth-sorted with soldiers!)
  const stakeImg = assets.props['stakes'];
  for (const st of state.stakes) {
    if (st.chargesLeft <= 0) continue;
    const rx = -Math.sin(st.facing);
    const ry = Math.cos(st.facing);
    const count = Math.max(3, Math.round(st.width / 26));
    for (let i = 0; i < count; i++) {
      const frac = count === 1 ? 0 : (i / (count - 1) - 0.5) * st.width * 0.92;
      const sx = st.x + rx * frac;
      const sy = st.y + ry * frac;
      const elev = getElevation(state.battle, sx, sy);
      const sp = camera.worldToScreen(sx, sy, elev);
      if (sp.x < -60 || sp.x > w + 60 || sp.y < -60 || sp.y > h + 60) continue;
      sortables.push({
        sortY: sp.y,
        draw: (c) => {
          c.fillStyle = 'rgba(28, 20, 10, 0.38)';
          c.beginPath();
          c.ellipse(sp.x, sp.y + 1 * z, 15 * z, 5 * z, 0, 0, Math.PI * 2);
          c.fill();
          if (stakeImg) {
            const dh = 26 * z;
            const dw = (stakeImg.width / stakeImg.height) * dh;
            c.drawImage(stakeImg, sp.x - dw * 0.5, sp.y - dh * 0.78, dw, dh);
          } else {
            c.strokeStyle = '#6c4928';
            c.lineWidth = 2.6 * z;
            c.beginPath();
            c.moveTo(sp.x - 10 * z, sp.y + 2 * z);
            c.lineTo(sp.x - 4 * z, sp.y - 12 * z);
            c.moveTo(sp.x, sp.y + 2 * z);
            c.lineTo(sp.x + 4 * z, sp.y - 13 * z);
            c.moveTo(sp.x + 8 * z, sp.y + 2 * z);
            c.lineTo(sp.x + 12 * z, sp.y - 11 * z);
            c.stroke();
          }
        },
      });
    }
  }

  for (const sq of state.squads) {
    if (sq.exited || sq.aliveCount <= 0) continue;
    const img = assets.units[sq.def.spriteKey];
    const isSel = ui.selectedIds.has(sq.id);
    for (const sol of sq.soldiers) {
      if (!sol.alive) continue;
      const elev = getElevation(state.battle, sol.x, sol.y);
      const sp = camera.worldToScreen(sol.x, sol.y, elev);
      if (sp.x < -80 || sp.x > w + 80 || sp.y < -80 || sp.y > h + 80) continue;
      sortables.push({
        sortY: sp.y,
        draw: (c) => drawSoldier(c, sq, sol, sp, z, img, isSel, ui.visualTime),
      });
    }
  }

  sortables.sort((a, b) => a.sortY - b.sortY);
  for (let i = 0; i < sortables.length; i++) {
    sortables[i].draw(ctx);
  }

  // 11. Arcing projectiles (Balearic stones & javelins)
  drawProjectiles(ctx, state, camera);

  // 12. Airborne dust clouds, weapon sparks, floating text
  drawAirParticles(ctx, state, camera);

  // 12b. Overcast rainfall streaks (Agincourt)
  if (state.battle.weather === 'rain') {
    drawRainOverlay(ctx, w, h, ui.visualTime);
  }

  // 13. Atmospheric vignette over battlefield edges
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.45, Math.min(w, h) * 0.25, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  if (state.battle.weather === 'rain') {
    vig.addColorStop(0, 'rgba(182, 198, 212, 0.06)');
    vig.addColorStop(1, 'rgba(18, 24, 28, 0.34)');
  } else {
    vig.addColorStop(0, 'rgba(255, 240, 196, 0.04)');
    vig.addColorStop(1, 'rgba(30, 22, 10, 0.22)');
  }
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  ctx.restore(); // end map slab clip

  // Thin crisp dark-bronze map slab rim
  ctx.beginPath();
  ctx.moveTo(c0.x, c0.y);
  ctx.lineTo(c1.x, c1.y);
  ctx.lineTo(c2.x, c2.y);
  ctx.lineTo(c3.x, c3.y);
  ctx.closePath();
  ctx.strokeStyle = 'rgba(130, 104, 62, 0.65)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.restore();

  // 14. Terrain landmark labels (when toggled on)
  if (ui.showLabels) {
    drawTerrainLabels(ctx, state, camera);
  }

  // 15. Floating crisp squad pennants (count, morale bar, group key, status tags)
  drawSquadBanners(ctx, state, camera, ui);

  // 16. Screen-space drag-box selection rectangle
  if (ui.boxSelect) {
    const { x1, y1, x2, y2 } = ui.boxSelect;
    const rx = Math.min(x1, x2);
    const ry = Math.min(y1, y2);
    const rw = Math.abs(x2 - x1);
    const rh = Math.abs(y2 - y1);
    ctx.fillStyle = 'rgba(110, 185, 255, 0.16)';
    ctx.strokeStyle = '#ffe082';
    ctx.lineWidth = 1.6;
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeRect(rx, ry, rw, rh);
  }
}

function drawTerrain(
  ctx: CanvasRenderingContext2D,
  state: SimState,
  camera: IsoCamera,
  assets: GameAssets,
  _t: number,
): void {
  const w = camera.viewW;
  const h = camera.viewH;
  const tKey = state.battle.terrainKey || 'plain';
  ctx.fillStyle = state.battle.groundTint || '#a79a56';
  ctx.fillRect(0, 0, w, h);

  const tileImg = assets.terrains[tKey] ?? assets.terrains['plain'];
  if (tileImg) {
    if (!assets.terrainPatterns[tKey]) {
      assets.terrainPatterns[tKey] = ctx.createPattern(tileImg, 'repeat');
    }
    const pat = assets.terrainPatterns[tKey];
    if (pat) {
      const origin = camera.worldToScreen(0, 0);
      const tileScale = 0.68 * camera.zoom;
      const m = new DOMMatrix()
        .translate(origin.x, origin.y)
        .scale(tileScale, tileScale * 0.72);
      pat.setTransform(m);
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, w, h);
    }
  }

  const patches = state.battle.terrainPatches ?? [];
  for (const [px, py, rx, ry, col] of patches) {
    const p = camera.worldToScreen(px, py);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rx * camera.zoom, ry * 0.52 * camera.zoom, -0.08, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle painted elevation contour rings on hills
  for (const hz of state.battle.hillZones) {
    const p = camera.worldToScreen(hz.x, hz.y);
    for (let ring = 0; ring < 3; ring++) {
      const f = 1 - ring * 0.28;
      ctx.fillStyle = ring === 0 ? 'rgba(98, 82, 42, 0.14)' : 'rgba(218, 198, 128, 0.11)';
      ctx.beginPath();
      ctx.ellipse(
        p.x,
        p.y - ring * 3.5 * camera.zoom,
        hz.rx * f * camera.zoom,
        hz.ry * f * 0.56 * camera.zoom,
        -0.06,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  }
}

function drawCampGround(ctx: CanvasRenderingContext2D, state: SimState, camera: IsoCamera): void {
  const tracks = state.battle.terrainTracks ?? [];
  for (const tr of tracks) {
    ctx.save();
    ctx.beginPath();
    tr.pts.forEach(([x, y], i) => {
      const p = camera.worldToScreen(x, y);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.strokeStyle = tr.color ?? 'rgba(182, 152, 98, 0.34)';
    ctx.lineWidth = tr.width * camera.zoom;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
  }
}

function drawWoodsFunnelFloor(ctx: CanvasRenderingContext2D, state: SimState, camera: IsoCamera): void {
  const wf = state.battle.woodsFunnel;
  if (!wf) return;
  const bw = state.battle.worldWidth;
  ctx.save();
  // West forest mossy floor
  ctx.beginPath();
  const lt = camera.worldToScreen(-20, wf.yMin);
  ctx.moveTo(lt.x, lt.y);
  for (let y = wf.yMin; y <= wf.yMax; y += 22) {
    const p = camera.worldToScreen(wf.leftEdge(y) + 8, y);
    ctx.lineTo(p.x, p.y);
  }
  const lb = camera.worldToScreen(-20, wf.yMax);
  ctx.lineTo(lb.x, lb.y);
  ctx.closePath();
  ctx.fillStyle = 'rgba(28, 42, 20, 0.56)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(62, 78, 36, 0.45)';
  ctx.lineWidth = 4 * camera.zoom;
  ctx.stroke();

  // East forest mossy floor
  ctx.beginPath();
  const rt = camera.worldToScreen(bw + 20, wf.yMin);
  ctx.moveTo(rt.x, rt.y);
  for (let y = wf.yMin; y <= wf.yMax; y += 22) {
    const p = camera.worldToScreen(wf.rightEdge(y) - 8, y);
    ctx.lineTo(p.x, p.y);
  }
  const rb = camera.worldToScreen(bw + 20, wf.yMax);
  ctx.lineTo(rb.x, rb.y);
  ctx.closePath();
  ctx.fillStyle = 'rgba(28, 42, 20, 0.56)';
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawMudFunnel(ctx: CanvasRenderingContext2D, state: SimState, camera: IsoCamera, t: number): void {
  const poly = state.battle.mudPoly;
  if (!poly || poly.length < 3) return;
  ctx.save();
  const trace = () => {
    ctx.beginPath();
    poly.forEach(([x, y], i) => {
      const p = camera.worldToScreen(x, y);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
  };
  // Soft muddy rim
  trace();
  ctx.strokeStyle = 'rgba(78, 56, 34, 0.42)';
  ctx.lineWidth = 22 * camera.zoom;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // Rich dark wet ploughed earth
  trace();
  ctx.fillStyle = 'rgba(69, 49, 29, 0.72)';
  ctx.fill();
  ctx.clip();

  // Crisp ploughed furrows across the field
  ctx.strokeStyle = 'rgba(42, 29, 16, 0.36)';
  ctx.lineWidth = 3.2 * camera.zoom;
  for (let x = 220; x <= 980; x += 18) {
    const a = camera.worldToScreen(x, 175);
    const b = camera.worldToScreen(x + (600 - x) * 0.24, 705);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  // Overcast rain puddles gleaming in the mud
  const puddles: Array<[number, number, number, number]> = [
    [440, 340, 38, 16], [710, 310, 42, 18], [580, 425, 56, 22],
    [490, 515, 36, 15], [695, 535, 44, 17], [610, 610, 48, 18],
    [375, 435, 28, 12], [810, 450, 30, 14],
  ];
  for (let i = 0; i < puddles.length; i++) {
    const [px, py, rx, ry] = puddles[i];
    const p = camera.worldToScreen(px, py);
    ctx.fillStyle = 'rgba(138, 152, 158, 0.28)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rx * camera.zoom, ry * 0.56 * camera.zoom, 0.08, 0, Math.PI * 2);
    ctx.fill();
    // Subtle raindrop ripple ring
    const rt = (t * 0.9 + i * 0.37) % 1;
    ctx.strokeStyle = `rgba(218, 228, 232, ${(1 - rt) * 0.26})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rx * 0.55 * rt * camera.zoom, ry * 0.32 * rt * camera.zoom, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawAegeanSea(ctx: CanvasRenderingContext2D, state: SimState, camera: IsoCamera, t: number): void {
  const seaY = state.battle.seaNorthEdge;
  if (!seaY) return;
  const bw = state.battle.worldWidth;
  const traceCoast = (offset: number) => {
    ctx.beginPath();
    const tl = camera.worldToScreen(-30, -30);
    const tr = camera.worldToScreen(bw + 30, -30);
    ctx.moveTo(tl.x, tl.y);
    ctx.lineTo(tr.x, tr.y);
    for (let x = bw + 30; x >= -30; x -= 20) {
      const p = camera.worldToScreen(x, seaY(x) + offset);
      ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
  };
  // Warm Aegean sandy shore
  traceCoast(18);
  ctx.fillStyle = '#d9c58e';
  ctx.fill();
  // Wet dark tide line
  traceCoast(5);
  ctx.fillStyle = '#8b8362';
  ctx.fill();
  // Shallow sunlit turquoise sea
  traceCoast(0);
  ctx.fillStyle = '#338da4';
  ctx.fill();
  // Deeper sparkling Gulf of Malis blue
  traceCoast(-42);
  ctx.fillStyle = '#1f5e7c';
  ctx.fill();

  // Animated golden wave glints
  ctx.save();
  traceCoast(-2);
  ctx.clip();
  ctx.strokeStyle = 'rgba(232, 248, 255, 0.32)';
  ctx.lineWidth = 1.6 * camera.zoom;
  for (let i = 0; i < 36; i++) {
    const wx = ((i * 58 + t * 14) % (bw + 60)) - 30;
    const wy = 24 + (i * 37) % 210;
    const p1 = camera.worldToScreen(wx, wy);
    const p2 = camera.worldToScreen(wx + 28, wy + 2);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
  }
  ctx.restore();

  // Crisp white wave foam licking the beach
  ctx.strokeStyle = 'rgba(244, 252, 255, 0.65)';
  ctx.lineWidth = 2.0 * camera.zoom;
  ctx.beginPath();
  for (let x = -20; x <= bw + 20; x += 22) {
    const wob = Math.sin(x * 0.045 + t * 2.4) * 3;
    const p = camera.worldToScreen(x, seaY(x) + wob);
    if (x === -20) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
}

function drawSouthernCliffs(ctx: CanvasRenderingContext2D, state: SimState, camera: IsoCamera): void {
  const cliffY = state.battle.cliffSouthEdge;
  if (!cliffY) return;
  const bw = state.battle.worldWidth;
  const bh = state.battle.worldHeight;
  const traceCliff = (offset: number) => {
    ctx.beginPath();
    const bl = camera.worldToScreen(-30, bh + 30);
    ctx.moveTo(bl.x, bl.y);
    for (let x = -30; x <= bw + 30; x += 20) {
      const p = camera.worldToScreen(x, cliffY(x) + offset);
      ctx.lineTo(p.x, p.y);
    }
    const br = camera.worldToScreen(bw + 30, bh + 30);
    ctx.lineTo(br.x, br.y);
    ctx.closePath();
  };
  // Cliff shadow cast onto pass road
  traceCliff(-16);
  ctx.fillStyle = 'rgba(54, 42, 24, 0.28)';
  ctx.fill();
  // Steep rocky limestone wall lip
  traceCliff(0);
  ctx.fillStyle = '#7c6b4e';
  ctx.fill();
  ctx.strokeStyle = '#4e412c';
  ctx.lineWidth = 3 * camera.zoom;
  ctx.stroke();
  // Upper mountain plateau of Mt. Kallidromos
  traceCliff(24);
  ctx.fillStyle = '#65583f';
  ctx.fill();
  traceCliff(95);
  ctx.fillStyle = '#564b35';
  ctx.fill();

  // Carved sunlit Anopaea Goat Path winding through the mountains!
  if (state.battle.goatPath && state.battle.goatPath.length >= 2) {
    const gp = state.battle.goatPath;
    const pw = (state.battle.goatPathWidth ?? 48) * 1.45;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    gp.forEach(([x, y], i) => {
      const p = camera.worldToScreen(x, y);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    // Rocky track rim
    ctx.strokeStyle = '#3f3524';
    ctx.lineWidth = (pw + 12) * camera.zoom;
    ctx.stroke();
    // Warm walkable limestone dirt track
    ctx.strokeStyle = '#c5ae78';
    ctx.lineWidth = pw * camera.zoom;
    ctx.stroke();
    // Dashed dusty trail center line so players spot the flanking route immediately!
    ctx.strokeStyle = 'rgba(248, 232, 186, 0.65)';
    ctx.lineWidth = 2.2 * camera.zoom;
    ctx.setLineDash([10 * camera.zoom, 10 * camera.zoom]);
    ctx.stroke();
    ctx.restore();
  }
}

function drawRainOverlay(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(210, 224, 236, 0.24)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  for (let i = 0; i < 85; i++) {
    const x = ((i * 97 - t * 145) % (w + 80) + (w + 80)) % (w + 80) - 40;
    const y = ((i * 63 + t * 540) % (h + 80) + (h + 80)) % (h + 80) - 40;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 6, y + 18);
  }
  ctx.stroke();
  ctx.restore();
}

function drawAufidusRiver(
  ctx: CanvasRenderingContext2D,
  state: SimState,
  camera: IsoCamera,
  t: number,
): void {
  const hw = state.battle.riverHalfWidth;
  const rxAt = state.battle.riverCenterX;
  if (!hw || !rxAt) return;
  const bh = state.battle.worldHeight;

  const traceBand = (extraLeft: number, extraRight: number) => {
    ctx.beginPath();
    for (let y = -30; y <= bh + 30; y += 20) {
      const p = camera.worldToScreen(rxAt(y) - hw - extraLeft, y);
      if (y === -30) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    for (let y = bh + 30; y >= -30; y -= 20) {
      const p = camera.worldToScreen(rxAt(y) + hw + extraRight, y);
      ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
  };

  // Outer lush grassy bank fringe
  traceBand(22, 26);
  ctx.fillStyle = 'rgba(116, 126, 62, 0.42)';
  ctx.fill();

  // Warm sandy Mediterranean riverbank
  traceBand(12, 15);
  ctx.fillStyle = '#cfba84';
  ctx.fill();

  // Dark wet bank edge (sunken depth like AoE2)
  traceBand(3, 3);
  ctx.fillStyle = '#4e5b46';
  ctx.fill();

  // Shallow turquoise water
  traceBand(-1, -1);
  ctx.fillStyle = '#3f8a9c';
  ctx.fill();

  // Deep cool river center
  traceBand(-15, -16);
  ctx.fillStyle = '#2d6f86';
  ctx.fill();

  // Subtle sunlit flow shimmer ripples
  ctx.save();
  traceBand(-2, -2);
  ctx.clip();
  ctx.strokeStyle = 'rgba(218, 246, 250, 0.34)';
  ctx.lineWidth = 1.6 * camera.zoom;
  ctx.lineCap = 'round';
  for (let i = 0; i < 34; i++) {
    const baseY = ((i * 34 + t * 22) % (bh + 80)) - 40;
    const lane = ((i * 47) % 76) - 38;
    const p1 = camera.worldToScreen(rxAt(baseY) + lane, baseY);
    const p2 = camera.worldToScreen(rxAt(baseY + 22) + lane + 2, baseY + 22);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
  }
  ctx.restore();

  // Thin crisp foam highlights kissing the east sandy shore
  ctx.strokeStyle = 'rgba(235, 248, 245, 0.45)';
  ctx.lineWidth = 1.4 * camera.zoom;
  ctx.beginPath();
  for (let y = 0; y <= bh; y += 22) {
    const wobble = Math.sin(y * 0.05 + t * 2.2) * 2;
    const p = camera.worldToScreen(rxAt(y) + hw - 2 + wobble, y);
    if (y === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
}

function drawWindDust(
  ctx: CanvasRenderingContext2D,
  state: SimState,
  camera: IsoCamera,
  t: number,
): void {
  // Authentic hot Volturnus wind sweeping lightly from south-east toward Roman faces (north-west)
  ctx.save();
  ctx.strokeStyle = 'rgba(232, 213, 165, 0.13)';
  ctx.lineWidth = 2.2 * camera.zoom;
  ctx.lineCap = 'round';
  for (let i = 0; i < 14; i++) {
    const sx = ((i * 193 - t * 38) % state.battle.worldWidth + state.battle.worldWidth) % state.battle.worldWidth;
    const sy = ((i * 127 - t * 26) % state.battle.worldHeight + state.battle.worldHeight) % state.battle.worldHeight;
    if (sx < 220) continue;
    const p1 = camera.worldToScreen(sx, sy, 8);
    const p2 = camera.worldToScreen(sx - 56, sy - 38, 10);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawOrderPathsAndRings(
  ctx: CanvasRenderingContext2D,
  state: SimState,
  camera: IsoCamera,
  ui: RenderUIState,
): void {
  const z = camera.zoom;

  // Commander aura ring when Hannibal is selected
  for (const sq of state.squads) {
    if (!ui.selectedIds.has(sq.id) || sq.aliveCount <= 0 || sq.exited) continue;
    if (sq.def.archetype === 'commander' && sq.side === 'player') {
      const p = camera.worldToScreen(sq.x, sq.y);
      ctx.save();
      ctx.strokeStyle = 'rgba(245, 206, 98, 0.36)';
      ctx.fillStyle = 'rgba(245, 206, 98, 0.055)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 215 * z, 215 * 0.56 * z, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Ranged firing arc indicator when skirmisher or light cav is selected
    if (sq.stats.range > 0 && sq.side === 'player' && sq.ammo > 0) {
      const p = camera.worldToScreen(sq.x, sq.y);
      ctx.save();
      ctx.strokeStyle = 'rgba(130, 198, 255, 0.28)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, sq.stats.range * z, sq.stats.range * 0.56 * z, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Order path line & destination marker
    if (sq.side !== 'player' || sq.routing) continue;
    const dist = Math.hypot(sq.targetX - sq.x, sq.targetY - sq.y);
    if (dist < 18 && sq.order !== 'attack') continue;

    const from = camera.worldToScreen(sq.x, sq.y);
    const to = camera.worldToScreen(sq.targetX, sq.targetY);
    ctx.save();
    ctx.strokeStyle =
      sq.order === 'attack' || sq.order === 'attackMove'
        ? 'rgba(235, 92, 78, 0.72)'
        : sq.order === 'yield'
          ? 'rgba(238, 197, 88, 0.78)'
          : 'rgba(114, 194, 255, 0.72)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Arrowhead / destination formation bar
    const fx = Math.cos(sq.targetFacing);
    const fy = Math.sin(sq.targetFacing);
    const rx = -fy * sq.lineWidth * 0.48;
    const ry = fx * sq.lineWidth * 0.48;
    const lp = camera.worldToScreen(sq.targetX - rx, sq.targetY - ry);
    const rp = camera.worldToScreen(sq.targetX + rx, sq.targetY + ry);
    ctx.beginPath();
    ctx.moveTo(lp.x, lp.y);
    ctx.lineTo(rp.x, rp.y);
    ctx.lineWidth = 2.6;
    ctx.stroke();

    const tip = camera.worldToScreen(sq.targetX + fx * 18, sq.targetY + fy * 18);
    ctx.beginPath();
    ctx.moveTo(to.x, to.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  // Click ground ripple feedback
  for (const fb of state.orderFeedbacks) {
    const t = fb.age / 0.85;
    const p = camera.worldToScreen(fb.x, fb.y);
    ctx.save();
    ctx.globalAlpha = (1 - t) * 0.85;
    ctx.strokeStyle = fb.color;
    ctx.lineWidth = 2.2 * (1 - t * 0.5);
    const r = (10 + t * 34) * z;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r, r * 0.54, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawLineDragGhost(
  ctx: CanvasRenderingContext2D,
  state: SimState,
  camera: IsoCamera,
  ui: RenderUIState,
): void {
  const drag = ui.lineDrag;
  if (!drag) return;
  const selected = state.squads.filter(
    (s) => ui.selectedIds.has(s.id) && s.side === 'player' && !s.routing && s.aliveCount > 0 && !s.exited,
  );
  if (selected.length === 0) return;

  const dx = drag.x2 - drag.x1;
  const dy = drag.y2 - drag.y1;
  const len = Math.hypot(dx, dy);
  if (len < 16) return;

  const ux = dx / len;
  const uy = dy / len;
  const facing = Math.atan2(-ux, uy);
  const sorted = [...selected].sort((a, b) => (a.x * ux + a.y * uy) - (b.x * ux + b.y * uy));
  const n = sorted.length;
  const gap = n > 1 ? Math.min(26, len * 0.06) : 0;
  const slotW = Math.max(54, (len - gap * (n - 1)) / n);
  const z = camera.zoom;

  ctx.save();
  // Main yellow guide line
  const a = camera.worldToScreen(drag.x1, drag.y1);
  const b = camera.worldToScreen(drag.x2, drag.y2);
  ctx.strokeStyle = 'rgba(255, 218, 108, 0.8)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();

  // Facing arrows & individual soldier ghost dots
  for (let i = 0; i < n; i++) {
    const sq = sorted[i];
    const dist = slotW * (i + 0.5) + gap * i;
    const cx = drag.x1 + ux * dist;
    const cy = drag.y1 + uy * dist;
    const slots = computeFormationSlots(sq.aliveCount, cx, cy, facing, sq.formation, sq.stats, slotW);

    ctx.fillStyle = 'rgba(255, 224, 122, 0.72)';
    for (const pt of slots) {
      const sp = camera.worldToScreen(pt.x, pt.y);
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y, 4.2 * z, 2.3 * z, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const pMid = camera.worldToScreen(cx, cy);
    const pTip = camera.worldToScreen(cx + Math.cos(facing) * 32, cy + Math.sin(facing) * 32);
    ctx.strokeStyle = '#ffd670';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(pMid.x, pMid.y);
    ctx.lineTo(pTip.x, pTip.y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawFallenSoldiers(
  ctx: CanvasRenderingContext2D,
  state: SimState,
  camera: IsoCamera,
  assets: GameAssets,
): void {
  const z = camera.zoom;
  for (const sq of state.squads) {
    const img = assets.units[sq.def.spriteKey];
    for (const sol of sq.soldiers) {
      if (sol.alive) continue;
      const age = state.time - sol.deathTime;
      const fade = clamp(1 - age / 90, 0.22, 0.72);
      const sp = camera.worldToScreen(sol.x, sol.y, getElevation(state.battle, sol.x, sol.y));

      ctx.save();
      ctx.globalAlpha = fade;
      // Subtle dusty crimson patch beneath fallen soldier
      ctx.fillStyle = 'rgba(92, 24, 18, 0.42)';
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y, 8.5 * z, 4.2 * z, 0, 0, Math.PI * 2);
      ctx.fill();

      if (img) {
        const h = sq.stats.spriteScale * 0.56 * z;
        const w = (img.width / img.height) * h;
        ctx.translate(sp.x, sp.y);
        ctx.rotate((sol.id % 2 === 0 ? 1 : -1) * 1.38);
        ctx.scale(1, 0.55);
        ctx.drawImage(img, -w * 0.5, -h * 0.5, w, h);
      }
      ctx.restore();
    }
  }
}

function drawUnitGroundBases(
  ctx: CanvasRenderingContext2D,
  state: SimState,
  camera: IsoCamera,
  ui: RenderUIState,
): void {
  const z = camera.zoom;
  for (const sq of state.squads) {
    if (sq.exited || sq.aliveCount <= 0) continue;
    const isSel = ui.selectedIds.has(sq.id);
    const isHov = ui.hoveredSquadId === sq.id;

    // Soft group halo under entire selected/hovered squad
    if (isSel || isHov) {
      const sp = camera.worldToScreen(sq.x, sq.y, getElevation(state.battle, sq.x, sq.y));
      const rx = Math.max(30, sq.lineWidth * 0.56 + 16) * z;
      const ry = Math.max(18, (sq.formation === 'deep' ? 38 : 26) + sq.lineWidth * 0.14) * z;
      ctx.save();
      ctx.strokeStyle =
        sq.side === 'player'
          ? isSel
            ? 'rgba(255, 221, 112, 0.92)'
            : 'rgba(130, 204, 255, 0.7)'
          : 'rgba(244, 102, 88, 0.85)';
      ctx.fillStyle =
        sq.side === 'player'
          ? isSel
            ? 'rgba(84, 168, 245, 0.14)'
            : 'rgba(84, 168, 245, 0.08)'
          : 'rgba(220, 62, 52, 0.12)';
      ctx.lineWidth = isSel ? 2.2 : 1.5;
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Facing chevron on rim
      const tip = camera.worldToScreen(
        sq.x + Math.cos(sq.facing) * (Math.max(26, ry / z * 1.15)),
        sq.y + Math.sin(sq.facing) * (Math.max(26, ry / z * 1.15)),
      );
      ctx.fillStyle = ctx.strokeStyle;
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 3.5 * z, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Individual soldier contact shadows & crisp subtle faction rings
    const rx = (sq.stats.isMounted ? 11.5 : 7.8) * z;
    const ry = rx * 0.48;
    for (const sol of sq.soldiers) {
      if (!sol.alive) continue;
      const sp = camera.worldToScreen(sol.x, sol.y, getElevation(state.battle, sol.x, sol.y));

      // Ground drop shadow
      ctx.fillStyle = 'rgba(26, 19, 10, 0.34)';
      ctx.beginPath();
      ctx.ellipse(sp.x + 2 * z, sp.y + 1 * z, rx * 1.05, ry * 1.05, 0, 0, Math.PI * 2);
      ctx.fill();

      // Faction readability ring (brighter gold/blue when selected!)
      if (isSel) {
        ctx.strokeStyle = sq.side === 'player' ? 'rgba(98, 212, 255, 0.88)' : 'rgba(255, 118, 104, 0.85)';
        ctx.lineWidth = 1.45;
        ctx.beginPath();
        ctx.ellipse(sp.x, sp.y, rx * 1.08, ry * 1.08, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle =
          sq.routing
            ? 'rgba(255, 255, 255, 0.25)'
            : sq.side === 'player'
              ? 'rgba(46, 114, 184, 0.28)'
              : 'rgba(184, 50, 42, 0.28)';
        ctx.beginPath();
        ctx.ellipse(sp.x, sp.y, rx * 0.92, ry * 0.92, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawSoldier(
  ctx: CanvasRenderingContext2D,
  sq: SquadState,
  sol: SoldierState,
  sp: Vec2,
  z: number,
  img: HTMLImageElement | undefined,
  _isSel: boolean,
  visualTime: number,
): void {
  const spd = Math.hypot(sol.vx, sol.vy);
  const moving = spd > 5;
  const bobAmp = moving ? (sq.stats.isMounted ? 3.2 : 1.9) : 0.35;
  const bob = moving
    ? Math.abs(Math.sin(sol.stridePhase)) * bobAmp * z
    : Math.sin(visualTime * 2.2 + sol.id) * bobAmp * z;

  const tilt = moving
    ? Math.sin(sol.stridePhase) * (sq.stats.isMounted ? 0.055 : 0.045)
    : 0;

  // Determine left/right flip based on projected facing direction (sprites face right by default)
  const dirIso = projectIso(Math.cos(sol.facing), Math.sin(sol.facing));
  const flipX = dirIso.x < -0.05 ? -1 : 1;

  // Lunge toward enemy during strike
  const lunge = sol.lungeTimer > 0 ? Math.sin((sol.lungeTimer / 0.22) * Math.PI) * 5.5 * z : 0;
  const lx = lunge * (dirIso.x === 0 ? flipX : clamp(dirIso.x, -1, 1));
  const ly = lunge * clamp(dirIso.y, -0.6, 0.6);

  const drawH = sq.stats.spriteScale * z;
  const drawW = img ? (img.width / img.height) * drawH : drawH * 0.6;

  ctx.save();
  ctx.translate(sp.x + lx, sp.y + ly - bob);
  ctx.rotate(tilt + (sq.charging ? flipX * 0.08 : 0) + (sol.lungeTimer > 0 ? flipX * 0.14 : 0));
  ctx.scale(flipX, 1);

  if (img) {
    ctx.drawImage(img, -drawW * 0.5, -drawH * 0.94, drawW, drawH);
    if (sol.hitFlash > 0) {
      ctx.fillStyle = 'rgba(255, 240, 200, 0.48)';
      ctx.beginPath();
      ctx.ellipse(0, -drawH * 0.5, drawW * 0.32, drawH * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Fallback crisp shield/tunic token while loading
    ctx.fillStyle = sq.side === 'player' ? '#2e72b8' : '#b8322a';
    ctx.strokeStyle = '#18120c';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, -drawH * 0.45, drawH * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawProjectiles(ctx: CanvasRenderingContext2D, state: SimState, camera: IsoCamera): void {
  const z = camera.zoom;
  for (const p of state.projectiles) {
    const ground = camera.worldToScreen(p.x, p.y, 0);
    const pos = camera.worldToScreen(p.x, p.y, p.z);

    // Tiny ground shadow
    ctx.fillStyle = 'rgba(28, 20, 10, 0.25)';
    ctx.beginPath();
    ctx.ellipse(ground.x, ground.y, 3 * z, 1.5 * z, 0, 0, Math.PI * 2);
    ctx.fill();

    if (p.kind === 'stone') {
      // Sling stone + faint velocity streak
      const prev = camera.worldToScreen(
        p.x - (p.targetX - p.startX) * 0.08,
        p.y - (p.targetY - p.startY) * 0.08,
        Math.max(0, p.z - 2),
      );
      ctx.strokeStyle = 'rgba(255, 244, 214, 0.55)';
      ctx.lineWidth = 1.4 * z;
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
      ctx.fillStyle = '#3f382e';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 2.4 * z, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'arrow') {
      const nextT = Math.min(1, p.t + 0.05);
      const nx = p.startX + (p.targetX - p.startX) * nextT;
      const ny = p.startY + (p.targetY - p.startY) * nextT;
      const nz = 16 * (1 - nextT) + Math.sin(nextT * Math.PI) * p.arcHeight;
      const np = camera.worldToScreen(nx, ny, nz);
      const ang = Math.atan2(np.y - pos.y, np.x - pos.x);
      const len = 10.5 * z;
      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(ang);
      // Faint whistling trail
      ctx.strokeStyle = 'rgba(255, 250, 232, 0.34)';
      ctx.lineWidth = 1.0 * z;
      ctx.beginPath();
      ctx.moveTo(-len * 1.9, 0);
      ctx.lineTo(-len * 0.5, 0);
      ctx.stroke();
      // White goose-feather fletching
      ctx.strokeStyle = '#f4f1e6';
      ctx.lineWidth = 2.0 * z;
      ctx.beginPath();
      ctx.moveTo(-len * 0.65, 0);
      ctx.lineTo(-len * 0.35, 0);
      ctx.stroke();
      // Ash shaft
      ctx.strokeStyle = '#6f4c24';
      ctx.lineWidth = 1.3 * z;
      ctx.beginPath();
      ctx.moveTo(-len * 0.38, 0);
      ctx.lineTo(len * 0.42, 0);
      ctx.stroke();
      // Steel bodkin tip
      ctx.strokeStyle = '#e6eef4';
      ctx.beginPath();
      ctx.moveTo(len * 0.38, 0);
      ctx.lineTo(len * 0.68, 0);
      ctx.stroke();
      ctx.restore();
    } else {
      // Javelin shaft oriented along velocity tangent
      const nextT = Math.min(1, p.t + 0.06);
      const nx = p.startX + (p.targetX - p.startX) * nextT;
      const ny = p.startY + (p.targetY - p.startY) * nextT;
      const nz = 16 * (1 - nextT) + Math.sin(nextT * Math.PI) * p.arcHeight;
      const np = camera.worldToScreen(nx, ny, nz);
      const ang = Math.atan2(np.y - pos.y, np.x - pos.x);
      const len = 11 * z;
      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(ang);
      ctx.strokeStyle = '#5c4123';
      ctx.lineWidth = 1.7 * z;
      ctx.beginPath();
      ctx.moveTo(-len * 0.6, 0);
      ctx.lineTo(len * 0.4, 0);
      ctx.stroke();
      ctx.strokeStyle = '#d7dfe6';
      ctx.beginPath();
      ctx.moveTo(len * 0.35, 0);
      ctx.lineTo(len * 0.68, 0);
      ctx.stroke();
      ctx.restore();
    }
  }
}

function drawGroundParticles(ctx: CanvasRenderingContext2D, state: SimState, camera: IsoCamera): void {
  const z = camera.zoom;
  for (const p of state.particles) {
    if (p.kind !== 'ring') continue;
    const t = p.life / p.maxLife;
    const sp = camera.worldToScreen(p.x, p.y, 2);
    ctx.save();
    ctx.globalAlpha = (1 - t) * p.alpha;
    ctx.strokeStyle = p.color;
    ctx.lineWidth = (4 - t * 2.5) * z;
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y, p.size * z, p.size * 0.56 * z, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawAirParticles(ctx: CanvasRenderingContext2D, state: SimState, camera: IsoCamera): void {
  const z = camera.zoom;
  for (const p of state.particles) {
    if (p.kind === 'ring') continue;
    const t = p.life / p.maxLife;
    const sp = camera.worldToScreen(p.x, p.y, p.z);
    ctx.save();
    ctx.globalAlpha = (1 - t) * p.alpha;
    if (p.kind === 'dust') {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, p.size * z, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'spark') {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, p.size * z, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'text' && p.text) {
      ctx.font = `800 ${Math.round(p.size * Math.max(0.85, z))}px Cinzel, Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(20, 14, 8, 0.9)';
      ctx.lineWidth = 3.5;
      ctx.strokeText(p.text, sp.x, sp.y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, sp.x, sp.y);
    }
    ctx.restore();
  }
}

function drawTerrainLabels(ctx: CanvasRenderingContext2D, state: SimState, camera: IsoCamera): void {
  for (const lbl of state.battle.labels) {
    const sp = camera.worldToScreen(lbl.x, lbl.y, 4);
    ctx.save();
    ctx.font = 'italic 600 11px "Crimson Pro", Georgia, serif';
    const text = lbl.title.toUpperCase();
    const tw = ctx.measureText(text).width;
    ctx.fillStyle = 'rgba(28, 21, 13, 0.56)';
    ctx.strokeStyle = 'rgba(208, 174, 108, 0.42)';
    ctx.lineWidth = 1;
    const px = sp.x - tw * 0.5 - 7;
    const py = sp.y - 10;
    ctx.beginPath();
    ctx.roundRect(px, py, tw + 14, 18, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(248, 236, 206, 0.88)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, sp.x, sp.y - 1);
    ctx.restore();
  }
}

function drawSquadBanners(
  ctx: CanvasRenderingContext2D,
  state: SimState,
  camera: IsoCamera,
  ui: RenderUIState,
): void {
  const z = camera.zoom;
  for (const sq of state.squads) {
    if (sq.exited || sq.aliveCount <= 0) continue;
    const elev = getElevation(state.battle, sq.x, sq.y);
    const sp = camera.worldToScreen(sq.x, sq.y, elev + sq.stats.spriteScale + 14);
    if (sp.x < -80 || sp.x > camera.viewW + 80 || sp.y < 32 || sp.y > camera.viewH - 140) continue;

    const isSel = ui.selectedIds.has(sq.id);
    const isHov = ui.hoveredSquadId === sq.id;
    const isPlayer = sq.side === 'player';

    // Compact badge pill
    const pillW = isSel || isHov ? 66 : 48;
    const pillH = 20;
    const x = sp.x - pillW * 0.5;
    const y = sp.y - pillH;

    ctx.save();
    ctx.save();
    ctx.globalAlpha = sq.routing ? 0.86 : isSel ? 0.97 : 0.88;
    ctx.fillStyle = sq.routing
      ? '#3a342e'
      : isPlayer
        ? state.battle.playerColor
        : state.battle.enemyColor;
    ctx.strokeStyle = isSel ? '#ffd670' : isHov ? '#f5e1ad' : 'rgba(218, 185, 118, 0.65)';
    ctx.lineWidth = isSel ? 1.8 : 1;
    ctx.beginPath();
    ctx.roundRect(x, y, pillW, pillH, 3);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = isSel ? '#ffd670' : isHov ? '#f5e1ad' : 'rgba(218, 185, 118, 0.68)';
    ctx.lineWidth = isSel ? 1.8 : 1;
    ctx.beginPath();
    ctx.roundRect(x, y, pillW, pillH, 3);
    ctx.stroke();

    // Control group chip on left edge
    if (sq.controlGroup !== null) {
      ctx.fillStyle = '#1b140c';
      ctx.strokeStyle = '#c89b44';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(x - 12, y + 2, 13, 15, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffd670';
      ctx.font = '800 9.5px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(sq.controlGroup), x - 5.5, y + 9.5);
    }

    // Alive count + mini icon
    const icon =
      sq.def.archetype === 'commander'
        ? '★'
        : sq.stats.isMounted
          ? '♞'
          : sq.stats.range > 0
            ? '◎'
            : sq.def.archetype === 'heavy_inf' || sq.def.archetype === 'phalanx'
              ? '🛡'
              : '⚔';
    ctx.fillStyle = sq.routing ? '#f0e5d0' : '#fff8e8';
    ctx.font = '700 10.5px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      isSel || isHov ? `${icon} ${sq.aliveCount}/${sq.initialCount}` : `${icon} ${sq.aliveCount}`,
      sp.x,
      y + 7.5,
    );

    // Thin morale bar along bottom of pill
    const barW = pillW - 6;
    const mRatio = clamp(sq.morale / sq.stats.moraleMax, 0, 1);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillRect(x + 3, y + pillH - 4.5, barW, 3);
    ctx.fillStyle = sq.routing
      ? '#dcdcdc'
      : mRatio > 0.55
        ? '#e8c156'
        : mRatio > 0.3
          ? '#eb8d36'
          : '#e54d42';
    ctx.fillRect(x + 3, y + pillH - 4.5, barW * mRatio, 3);

    // Optional short name when zoomed in or selected
    if (isSel || isHov || z > 1.28) {
      ctx.font = '700 9.5px Cinzel, Georgia, serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(15, 11, 6, 0.85)';
      ctx.lineWidth = 2.6;
      ctx.strokeText(sq.def.shortName, sp.x, y - 5);
      ctx.fillStyle = '#fff5dc';
      ctx.fillText(sq.def.shortName, sp.x, y - 5);
    }

    // Crisp tactical status tag above badge (only when active!)
    let tag: { txt: string; bg: string; fg: string } | null = null;
    if (sq.routing) tag = { txt: '🏳 ROUTING', bg: '#f3eee2', fg: '#2b2218' };
    else if (sq.surrounded) tag = { txt: '!! SURROUNDED', bg: '#c92a22', fg: '#fff' };
    else if (sq.rearHit) tag = { txt: '! REAR HIT', bg: '#d44524', fg: '#fff' };
    else if (sq.flanked) tag = { txt: '! FLANKED', bg: '#cf741d', fg: '#fff' };
    else if (sq.order === 'yield' && isPlayer) tag = { txt: '↩ YIELDING', bg: '#785a1a', fg: '#ffe694' };
    else if (sq.charging) tag = { txt: '⚡ CHARGE', bg: '#b07b18', fg: '#fff9df' };
    else if (sq.rallyBoostTimer > 0) tag = { txt: '📯 RALLIED', bg: '#2e6b46', fg: '#e5ffea' };
    else if (sq.inMud && (sq.stats.isMounted || sq.stats.armor >= 7)) tag = { txt: 'BOGGED', bg: '#4e3720', fg: '#e9cfa4' };
    else if (sq.stakesPlanted && isPlayer) tag = { txt: '▲ STAKES', bg: '#5a441e', fg: '#ffe49e' };

    if (tag) {
      ctx.font = '800 8.5px Inter, sans-serif';
      const tw = ctx.measureText(tag.txt).width + 8;
      const ty = y - (isSel || isHov || z > 1.28 ? 24 : 14);
      ctx.fillStyle = tag.bg;
      ctx.beginPath();
      ctx.roundRect(sp.x - tw * 0.5, ty, tw, 12, 2);
      ctx.fill();
      ctx.fillStyle = tag.fg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag.txt, sp.x, ty + 6.5);
    }

    ctx.restore();
  }
}
