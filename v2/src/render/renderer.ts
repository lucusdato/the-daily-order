import type { SimState, SoldierState, SquadState, Vec2 } from '../sim/types.ts';
import type { GameAssets } from './assets.ts';
import { IsoCamera } from './camera.ts';
import { angleDiff, clamp, getElevation } from '../sim/stats.ts';
import { computeFormationSlots } from '../sim/formation.ts';
import { isSquadVisible } from '../sim/engine.ts';
import { getUniversalRoleIcon } from '../battles/warband.ts';

let fogCanvas: HTMLCanvasElement | null = null;

export interface DeployCardPreview {
  id: string;
  roleLabel: string;
  historicalName: string;
  icon: string;
  kind: 'squad' | 'signature';
  wx: number;
  wy: number;
  valid: boolean;
  radius?: number;
}

export interface RenderUIState {
  selectedIds: Set<string>;
  hoveredSquadId: string | null;
  showLabels: boolean;
  boxSelect: { x1: number; y1: number; x2: number; y2: number } | null;
  lineDrag: { x1: number; y1: number; x2: number; y2: number } | null; // world coords
  targetingOrder?: { id: string; name: string; radius: number; wx: number; wy: number } | null;
  deployCard?: DeployCardPreview | null;
  tutorialTarget?: { x: number; y: number; label: string } | null;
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

  // 4b. Wave Mode: Glowing Green Deploy Zone + Animated Red Enemy Intent Arrows!
  if (state.waveMode) {
    drawWaveDeployZone(ctx, state, camera, ui);
    drawWaveIntentArrows(ctx, state, camera, ui);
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

  // 9. Expanding ground rings (Rally Horn, Historical Orders & Beats)
  drawGroundParticles(ctx, state, camera);
  drawFieldEffects(ctx, state, camera, ui);

  // 10. Depth-sorted living soldiers + isometric props (with automatic sightline canopy fade!)
  const sortables: SortableItem[] = [];
  const livingScreenPts: Array<{ x: number; y: number }> = [];

  for (const sq of state.squads) {
    if (sq.exited || sq.aliveCount <= 0) continue;
    if (!isSquadVisible(state, sq)) continue;
    const img = assets.units[sq.def.spriteKey];
    const isSel = ui.selectedIds.has(sq.id);
    for (const sol of sq.soldiers) {
      if (!sol.alive) continue;
      const wx = sol.x + sol.recoilX;
      const wy = sol.y + sol.recoilY;
      const elev = getElevation(state.battle, wx, wy);
      const sp = camera.worldToScreen(wx, wy, elev);
      if (sp.x < -80 || sp.x > w + 80 || sp.y < -80 || sp.y > h + 80) continue;
      livingScreenPts.push(sp);
      sortables.push({
        sortY: sp.y,
        draw: (c) => drawSoldier(c, camera, sq, sol, sp, z, img, isSel, ui.visualTime),
      });
    }
  }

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
    // Automatic sightline canopy fade: if ANY living soldier stands behind this tree/rock/wall, turn it translucent!
    let occludesSoldier = false;
    const halfW = drawW * 0.46;
    const topY = sp.y - drawH * 0.92;
    for (let i = 0; i < livingScreenPts.length; i++) {
      const lp = livingScreenPts[i];
      if (lp.y < sp.y + 4 && lp.y > topY - 14 && Math.abs(lp.x - sp.x) < halfW + 14) {
        occludesSoldier = true;
        break;
      }
    }
    sortables.push({
      sortY: sp.y,
      draw: (c) => {
        c.save();
        if (occludesSoldier) c.globalAlpha = 0.28;
        // Soft grounded oval shadow
        c.fillStyle = 'rgba(38, 29, 14, 0.28)';
        c.beginPath();
        c.ellipse(sp.x + 6 * z, sp.y - 3 * z, drawW * 0.36, drawW * 0.14, 0, 0, Math.PI * 2);
        c.fill();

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

  sortables.sort((a, b) => a.sortY - b.sortY);
  for (let i = 0; i < sortables.length; i++) {
    sortables[i].draw(ctx);
  }

  // 10b. Crisp individual melee slash arcs & spear thrusts!
  drawCombatSlashes(ctx, state, camera);

  // 11. Arcing projectiles (Balearic stones, javelins & arrows)
  drawProjectiles(ctx, state, camera);

  // 11b. Pulsing tactical alert beacons & tutorial spotlight
  drawAlertBeacons(ctx, state, camera, ui);

  // 12. Airborne dust clouds, weapon sparks, floating text
  drawAirParticles(ctx, state, camera);

  // 12b. Overcast rainfall streaks (Agincourt)
  if (state.battle.weather === 'rain') {
    drawRainOverlay(ctx, w, h, ui.visualTime);
  }

  // 12c. Atmospheric Fog of War shroud (when Fog of War mutator is active)
  if (state.modifiers.fogOfWar) {
    drawFogOfWar(ctx, state, camera, w, h);
  }

  // 13. Atmospheric vignette (with subtle warm cinematic pulse during Slow-Mo or Heartbeat tension!)
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.45, Math.min(w, h) * 0.25, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  if (state.tacticalSlowMoTimer > 0) {
    vig.addColorStop(0, 'rgba(255, 232, 168, 0.04)');
    vig.addColorStop(1, 'rgba(26, 48, 72, 0.34)');
  } else if (state.slowMoTimer > 0) {
    const smAlpha = clamp(state.slowMoTimer, 0, 1) * 0.36;
    vig.addColorStop(0, 'rgba(255, 224, 140, 0.05)');
    vig.addColorStop(1, `rgba(110, 38, 16, ${0.24 + smAlpha})`);
  } else if (state.heartbeatActive) {
    const beatPulse = Math.pow(Math.max(0, Math.sin(ui.visualTime * 5.2)), 4) * 0.16;
    vig.addColorStop(0, 'rgba(255, 235, 190, 0.03)');
    vig.addColorStop(1, `rgba(98, 22, 16, ${0.22 + beatPulse})`);
  } else if (state.battle.weather === 'rain') {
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

  // 15b. Living squad war-cries / unit barks!
  drawUnitBarks(ctx, state, camera);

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
      const rotDeg = (camera.rotAngle * 180) / Math.PI;
      const m = new DOMMatrix()
        .translate(origin.x, origin.y)
        .scale(tileScale, tileScale * (0.72 + camera.topDownBlend * 0.2))
        .rotate(rotDeg);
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

  // Clear "HOLD LINE" badge at drag midpoint so players see Right-Drag = auto-Hold!
  const mid = camera.worldToScreen((drag.x1 + drag.x2) * 0.5, (drag.y1 + drag.y2) * 0.5, 22);
  ctx.font = '800 10px Inter, sans-serif';
  const lbl = '🛡 HOLD LINE';
  const tw = ctx.measureText(lbl).width + 12;
  ctx.fillStyle = 'rgba(26, 19, 10, 0.9)';
  ctx.strokeStyle = '#ffd670';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(mid.x - tw * 0.5, mid.y - 11, tw, 18, 3);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffe694';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(lbl, mid.x, mid.y - 2);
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
      const age = Math.max(0, state.time - sol.deathTime);
      // Smooth 0.42s AoE2-style death topple + ground settle instead of instant snap!
      const fallT = clamp(age / 0.42, 0, 1);
      const ease = 1 - Math.pow(1 - fallT, 3);
      const fade = fallT < 1 ? 0.92 : clamp(1 - (age - 0.42) / 90, 0.22, 0.72);
      const sp = camera.worldToScreen(sol.x, sol.y, getElevation(state.battle, sol.x, sol.y));

      ctx.save();
      ctx.globalAlpha = fade;

      // Ground impact dust ring & subtle crimson spot as soldier hits the dirt
      if (fallT > 0.25) {
        const spotScale = clamp((fallT - 0.25) / 0.75, 0, 1);
        ctx.fillStyle = 'rgba(92, 24, 18, 0.42)';
        ctx.beginPath();
        ctx.ellipse(sp.x, sp.y, 9.2 * z * spotScale, 4.5 * z * spotScale, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      if (age < 0.35) {
        const ringT = age / 0.35;
        ctx.strokeStyle = 'rgba(220, 198, 150, 0.55)';
        ctx.lineWidth = 1.6 * (1 - ringT);
        ctx.beginPath();
        ctx.ellipse(sp.x, sp.y, (6 + ringT * 14) * z, (3 + ringT * 7) * z, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (img) {
        const h = sq.stats.spriteScale * (1 - 0.44 * ease) * z;
        const w = (img.width / img.height) * h;
        const hop = Math.sin(fallT * Math.PI) * 5.5 * z;
        ctx.translate(sp.x, sp.y - hop);
        ctx.rotate((sol.id % 2 === 0 ? 1 : -1) * 1.38 * ease);
        ctx.scale(1, 1 - 0.45 * ease);
        ctx.drawImage(img, -w * 0.5, -h * (0.94 - 0.44 * ease), w, h);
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
  const playerSelected = state.squads.filter(
    (s) => s.side === 'player' && ui.selectedIds.has(s.id) && s.aliveCount > 0 && !s.exited && !s.routing,
  );
  const hasPlayerSel = playerSelected.length > 0;

  for (const sq of state.squads) {
    if (sq.exited || sq.aliveCount <= 0) continue;
    if (!isSquadVisible(state, sq)) continue;
    const isSel = ui.selectedIds.has(sq.id);
    const isHov = ui.hoveredSquadId === sq.id;
    const isAttackPreview = isHov && sq.side === 'enemy' && hasPlayerSel;

    // Soft group halo under entire selected/hovered squad (with bold pulsing red lock-on when targeting an enemy!)
    if (isSel || isHov) {
      const sp = camera.worldToScreen(sq.x, sq.y, getElevation(state.battle, sq.x, sq.y));
      const pulse = isAttackPreview ? 1 + Math.sin(ui.visualTime * 9) * 0.06 : 1;
      const rx = Math.max(34, sq.lineWidth * 0.56 + 18) * z * pulse;
      const ry = Math.max(20, (sq.formation === 'deep' ? 38 : 26) + sq.lineWidth * 0.14) * z * pulse;
      ctx.save();
      ctx.strokeStyle =
        sq.side === 'player'
          ? isSel
            ? 'rgba(255, 221, 112, 0.92)'
            : 'rgba(130, 204, 255, 0.7)'
          : isAttackPreview
            ? '#ff5a4d'
            : 'rgba(244, 102, 88, 0.85)';
      ctx.fillStyle =
        sq.side === 'player'
          ? isSel
            ? 'rgba(84, 168, 245, 0.14)'
            : 'rgba(84, 168, 245, 0.08)'
          : isAttackPreview
            ? 'rgba(240, 62, 52, 0.24)'
            : 'rgba(220, 62, 52, 0.12)';
      ctx.lineWidth = isAttackPreview ? 3.0 : isSel ? 2.2 : 1.5;
      if (isAttackPreview) ctx.setLineDash([8, 4]);
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      // Preview attack lines from selected friendly squads to hovered enemy!
      if (isAttackPreview) {
        ctx.strokeStyle = 'rgba(255, 102, 88, 0.72)';
        ctx.lineWidth = 2.0;
        ctx.setLineDash([6, 5]);
        for (const ps of playerSelected) {
          const from = camera.worldToScreen(ps.x, ps.y, getElevation(state.battle, ps.x, ps.y));
          ctx.beginPath();
          ctx.moveTo(from.x, from.y);
          ctx.lineTo(sp.x, sp.y);
          ctx.stroke();
        }
        ctx.setLineDash([]);
      }

      // Facing chevron on rim
      const tip = camera.worldToScreen(
        sq.x + Math.cos(sq.facing) * (Math.max(26, (ry / z) * 1.15)),
        sq.y + Math.sin(sq.facing) * (Math.max(26, (ry / z) * 1.15)),
      );
      ctx.fillStyle = ctx.strokeStyle;
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 3.5 * z, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Subtle braced bronze shield arc along the front of holding melee infantry/phalanx!
    if (sq.braced && !sq.routing && sq.stats.range === 0 && !sq.stats.isMounted) {
      const fx = Math.cos(sq.facing);
      const fy = Math.sin(sq.facing);
      const rx = -fy * Math.max(24, sq.lineWidth * 0.46);
      const ry = fx * Math.max(24, sq.lineWidth * 0.46);
      const a = camera.worldToScreen(sq.x + fx * 16 - rx, sq.y + fy * 16 - ry);
      const b = camera.worldToScreen(sq.x + fx * 16 + rx, sq.y + fy * 16 + ry);
      ctx.save();
      ctx.strokeStyle = sq.side === 'player' ? 'rgba(244, 212, 128, 0.55)' : 'rgba(235, 130, 110, 0.42)';
      ctx.lineWidth = 3.0 * z;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.restore();
    }

    // Permanent soft golden crown halo under Commanders / Kings so you NEVER lose sight of your leader!
    if (sq.def.archetype === 'commander') {
      const sp = camera.worldToScreen(sq.x, sq.y, getElevation(state.battle, sq.x, sq.y));
      const pulse = 1 + Math.sin(ui.visualTime * 4) * 0.08;
      const crx = 40 * z * pulse;
      const cry = 22 * z * pulse;
      ctx.save();
      ctx.strokeStyle = sq.side === 'player' ? 'rgba(255, 218, 96, 0.92)' : 'rgba(255, 130, 118, 0.78)';
      ctx.fillStyle = sq.side === 'player' ? 'rgba(255, 214, 92, 0.14)' : 'rgba(220, 68, 56, 0.1)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y, crx, cry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Individual soldier contact shadows & high-contrast faction rings (clear friend-vs-foe readability!)
    const rx = (sq.stats.isMounted ? 13.5 : 9.4) * z;
    const ry = rx * 0.5;
    const teamColor = sq.side === 'player' ? state.battle.playerColor : state.battle.enemyColor;
    for (const sol of sq.soldiers) {
      if (!sol.alive) continue;
      const wx = sol.x + sol.recoilX;
      const wy = sol.y + sol.recoilY;
      const sp = camera.worldToScreen(wx, wy, getElevation(state.battle, wx, wy));

      // Ground drop shadow
      ctx.fillStyle = 'rgba(22, 16, 8, 0.38)';
      ctx.beginPath();
      ctx.ellipse(sp.x + 2 * z, sp.y + 1.5 * z, rx * 1.08, ry * 1.08, 0, 0, Math.PI * 2);
      ctx.fill();

      // Clear colored faction ring under every fighter
      ctx.save();
      ctx.globalAlpha = sq.routing ? 0.45 : isSel ? 0.95 : 0.78;
      ctx.strokeStyle = isSel
        ? sq.side === 'player'
          ? '#ffd86b'
          : '#ff7d70'
        : sq.routing
          ? '#ddd2ba'
          : teamColor;
      ctx.fillStyle = sq.routing ? 'rgba(230,220,200,0.18)' : teamColor;
      ctx.lineWidth = isSel ? 2.0 : 1.5;
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.globalAlpha = sq.routing ? 0.2 : isSel ? 0.28 : 0.2;
      ctx.fill();
      ctx.globalAlpha = sq.routing ? 0.5 : isSel ? 0.96 : 0.85;
      ctx.stroke();
      ctx.restore();
    }
  }
}

function drawSoldier(
  ctx: CanvasRenderingContext2D,
  camera: IsoCamera,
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
  const bobAmp = moving ? (sq.stats.isMounted ? 3.5 : 2.1) : 0.4;
  const bob = moving
    ? Math.abs(Math.sin(sol.stridePhase)) * bobAmp * z
    : Math.sin(visualTime * 2.2 + sol.id) * bobAmp * z;

  const tilt = moving
    ? Math.sin(sol.stridePhase) * (sq.stats.isMounted ? 0.06 : 0.05)
    : 0;

  // Determine left/right flip using rotation-aware projected facing vector
  const dirIso = camera.projectVector(Math.cos(sol.facing), Math.sin(sol.facing));
  const flipX = dirIso.x < -0.05 ? -1 : 1;

  // Bold, readable attack lunge toward opponent during melee strike!
  const lungePhase = sol.lungeTimer > 0 ? Math.sin((sol.lungeTimer / 0.28) * Math.PI) : 0;
  const lunge = lungePhase * 9.5 * z;
  const dirLen = Math.hypot(dirIso.x, dirIso.y) || 1;
  const lx = lunge * (dirIso.x / dirLen);
  const ly = lunge * (dirIso.y / dirLen) * 0.72;

  const drawH = sq.stats.spriteScale * z;
  const drawW = img ? (img.width / img.height) * drawH : drawH * 0.6;

  ctx.save();
  ctx.translate(sp.x + lx, sp.y + ly - bob);
  ctx.rotate(tilt + (sq.charging ? flipX * 0.09 : 0) + lungePhase * flipX * 0.22);
  ctx.scale(flipX, 1);

  if (img) {
    ctx.drawImage(img, -drawW * 0.5, -drawH * 0.94, drawW, drawH);
    if (sol.hitFlash > 0) {
      ctx.fillStyle = 'rgba(255, 224, 156, 0.68)';
      ctx.beginPath();
      ctx.ellipse(0, -drawH * 0.5, drawW * 0.36, drawH * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = sq.side === 'player' ? '#2e72b8' : '#b8322a';
    ctx.strokeStyle = '#18120c';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, -drawH * 0.45, drawH * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Individual wounded soldier mini HP bar right below feet so players see 1-on-1 duels unfold!
  const hpRatio = sol.hp / Math.max(1, sol.maxHp);
  if (hpRatio < 0.94 && z > 0.72) {
    const bw = 18 * z;
    const bh = Math.max(2.2, 2.8 * z);
    const bx = sp.x - bw * 0.5;
    const by = sp.y + 4 * z;
    ctx.fillStyle = 'rgba(16, 12, 8, 0.76)';
    ctx.fillRect(bx - 0.5, by - 0.5, bw + 1, bh + 1);
    ctx.fillStyle = hpRatio > 0.55 ? '#66c959' : hpRatio > 0.28 ? '#ebad38' : '#eb4d42';
    ctx.fillRect(bx, by, bw * clamp(hpRatio, 0, 1), bh);
  }
}

function drawCombatSlashes(ctx: CanvasRenderingContext2D, state: SimState, camera: IsoCamera): void {
  const z = camera.zoom;
  for (const sl of state.slashes) {
    const t = clamp(sl.age / sl.duration, 0, 1);
    const alpha = (1 - t) * 0.95;
    const elev1 = getElevation(state.battle, sl.x1, sl.y1) + 18;
    const elev2 = getElevation(state.battle, sl.x2, sl.y2) + 18;
    const p1 = camera.worldToScreen(sl.x1, sl.y1, elev1);
    const p2 = camera.worldToScreen(sl.x2, sl.y2, elev2);

    ctx.save();
    ctx.globalAlpha = alpha;
    if (sl.kind === 'spear' || sl.kind === 'cav') {
      // Crisp spear / lance thrust streak from attacker into defender
      const reach = Math.min(1, t * 2.6);
      const ex = p1.x + (p2.x - p1.x) * reach;
      const ey = p1.y + (p2.y - p1.y) * reach;
      ctx.strokeStyle = sl.color;
      ctx.lineWidth = (sl.kind === 'cav' ? 3.4 : 2.3) * z;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p1.x + (p2.x - p1.x) * 0.18, p1.y + (p2.y - p1.y) * 0.18);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      // Bright metallic point burst at impact
      ctx.fillStyle = '#fff9e6';
      ctx.beginPath();
      ctx.arc(ex, ey, (sl.kind === 'cav' ? 4.4 : 3.0) * z * (1 - t * 0.5), 0, Math.PI * 2);
      ctx.fill();
    } else if (sl.kind === 'block') {
      // Bright shield-deflect ring
      const mx = (p1.x + p2.x) * 0.5;
      const my = (p1.y + p2.y) * 0.5;
      ctx.strokeStyle = '#bce6ff';
      ctx.lineWidth = 2.2 * z;
      ctx.beginPath();
      ctx.arc(mx, my, (4 + t * 9) * z, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // Curved metallic sword / axe swing arc across the target!
      const ang = Math.atan2(p2.y - p1.y, p2.x - p1.x);
      const mx = p1.x + (p2.x - p1.x) * 0.62;
      const my = p1.y + (p2.y - p1.y) * 0.62;
      const rad = 11 * z;
      ctx.strokeStyle = sl.color;
      ctx.lineWidth = 2.8 * z;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(mx, my, rad, ang - 0.95 + t * 0.5, ang + 0.85 + t * 0.3);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawAlertBeacons(
  ctx: CanvasRenderingContext2D,
  state: SimState,
  camera: IsoCamera,
  ui: RenderUIState,
): void {
  const z = camera.zoom;
  const pulse = (ui.visualTime * 1.6) % 1;

  for (const al of state.alerts) {
    const sp = camera.worldToScreen(al.x, al.y, getElevation(state.battle, al.x, al.y) + 6);
    const color =
      al.kind === 'king'
        ? '#ffd85c'
        : al.kind === 'danger'
          ? '#ff5a4f'
          : al.kind === 'good'
            ? '#79e28c'
            : '#ffb74d';

    ctx.save();
    ctx.globalAlpha = (1 - pulse) * 0.85;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.6;
    const r = (24 + pulse * 48) * z;
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y, r, r * 0.56, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (ui.tutorialTarget) {
    const tt = ui.tutorialTarget;
    const sp = camera.worldToScreen(tt.x, tt.y, getElevation(state.battle, tt.x, tt.y) + 8);
    ctx.save();
    ctx.globalAlpha = (1 - pulse) * 0.95;
    ctx.strokeStyle = '#ffd85e';
    ctx.lineWidth = 3.2;
    const r = (26 + pulse * 54) * z;
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y, r, r * 0.56, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Floating gold arrow + callout pill
    const bounce = Math.sin(ui.visualTime * 5) * 6;
    const ay = sp.y - 44 * z + bounce;
    ctx.globalAlpha = 0.98;
    ctx.font = '800 11px Inter, sans-serif';
    const tw = ctx.measureText(tt.label).width + 18;
    ctx.fillStyle = 'rgba(28, 20, 10, 0.94)';
    ctx.strokeStyle = '#ffd85e';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(sp.x - tw * 0.5, ay - 22, tw, 22, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffe588';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tt.label, sp.x, ay - 11);

    // Downward triangle pointer
    ctx.fillStyle = '#ffd85e';
    ctx.beginPath();
    ctx.moveTo(sp.x - 6, ay + 1);
    ctx.lineTo(sp.x + 6, ay + 1);
    ctx.lineTo(sp.x, ay + 9);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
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

function drawFieldEffects(
  ctx: CanvasRenderingContext2D,
  state: SimState,
  camera: IsoCamera,
  ui: RenderUIState,
): void {
  const z = camera.zoom;

  // Understated historical parchment/bronze ground markers for active Field Orders (never cartoony!)
  for (const fx of state.fieldEffects) {
    const t = clamp(fx.age / fx.duration, 0, 1);
    const sp = camera.worldToScreen(fx.x, fx.y, getElevation(state.battle, fx.x, fx.y) + 2);
    const r = fx.radius * (0.72 + t * 0.35) * z;
    ctx.save();
    ctx.globalAlpha = (1 - t) * 0.7;
    ctx.strokeStyle =
      fx.kind === 'volley'
        ? '#c94c38'
        : fx.kind === 'shield_wall'
          ? '#d6b462'
          : '#e5c158';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y, r, r * 0.56, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Grounded tactical targeting reticle when placing a targeted Field Order (Volley / Flank Signal)
  if (ui.targetingOrder) {
    const to = ui.targetingOrder;
    const sp = camera.worldToScreen(to.wx, to.wy, getElevation(state.battle, to.wx, to.wy) + 2);
    const r = to.radius * z;
    ctx.save();
    ctx.fillStyle = 'rgba(225, 181, 85, 0.14)';
    ctx.strokeStyle = 'rgba(255, 220, 118, 0.88)';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y, r, r * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);

    // Crisp tactical crosshairs at center
    ctx.beginPath();
    ctx.moveTo(sp.x - 10, sp.y);
    ctx.lineTo(sp.x + 10, sp.y);
    ctx.moveTo(sp.x, sp.y - 6);
    ctx.lineTo(sp.x, sp.y + 6);
    ctx.stroke();

    ctx.font = '800 10.5px Cinzel, Georgia, serif';
    const lbl = `TAP TO ORDER: ${to.name.toUpperCase()}`;
    const lw = ctx.measureText(lbl).width + 14;
    ctx.fillStyle = 'rgba(24, 18, 10, 0.92)';
    ctx.beginPath();
    ctx.roundRect(sp.x - lw * 0.5, sp.y - r * 0.56 - 24, lw, 19, 3);
    ctx.fill();
    ctx.strokeStyle = '#d9ae52';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#ffe598';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(lbl, sp.x, sp.y - r * 0.56 - 14.5);
    ctx.restore();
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

/** Computes live AoE2-style counter / flanking tactical preview when hovering an enemy squad */
function computeHoverMatchup(
  playerSelected: SquadState[],
  enemy: SquadState,
  state: SimState,
): { txt: string; bg: string; fg: string } {
  if (playerSelected.length === 0) return { txt: '⚔ CLICK TO ATTACK', bg: '#d92f26', fg: '#fff9ec' };

  const avgX = playerSelected.reduce((s, q) => s + q.x, 0) / playerSelected.length;
  const avgY = playerSelected.reduce((s, q) => s + q.y, 0) / playerSelected.length;
  const approachAng = Math.atan2(avgY - enemy.y, avgX - enemy.x);
  const rel = angleDiff(enemy.facing, approachAng);

  if (enemy.routing) {
    return { txt: '⚡ ROUTING · 1.9× PURSUIT', bg: '#2f8a48', fg: '#f4fff6' };
  }
  if (rel > Math.PI * 0.62) {
    return { txt: '⚡ REAR ATTACK · 2.4× DMG', bg: '#d93d26', fg: '#fff7e6' };
  }
  if (rel > Math.PI * 0.32) {
    return { txt: '⚡ FLANK ATTACK · 1.7× DMG', bg: '#d6781c', fg: '#fff8e8' };
  }

  const anyMounted = playerSelected.some((q) => q.stats.isMounted);
  const anyAntiCav = playerSelected.some((q) => q.stats.antiCavBonus >= 1.25);
  const anyLightVsMud = playerSelected.some((q) => q.stats.armor < 4);
  const anyRanged = playerSelected.every((q) => q.stats.range > 0 && q.ammo > 0);
  const elevDiff = getElevation(state.battle, avgX, avgY) - getElevation(state.battle, enemy.x, enemy.y);

  if (anyMounted && enemy.stakesPlanted) {
    return { txt: '☠ STAKES AHEAD — DO NOT CHARGE!', bg: '#9e1c1c', fg: '#ffe9e6' };
  }
  if (anyMounted && enemy.braced && enemy.stats.antiCavBonus >= 1.25) {
    return { txt: '⚠ BRACED SPEARS — FLANK INSTEAD!', bg: '#b85b18', fg: '#fff5e0' };
  }
  if (anyAntiCav && enemy.stats.isMounted) {
    return { txt: '▲ STRONG VS CAVALRY', bg: '#2b7d42', fg: '#ecffef' };
  }
  if (anyLightVsMud && enemy.inMud && (enemy.stats.armor >= 7 || enemy.stats.isMounted) && enemy.stamina < 68) {
    return { txt: '⚡ MALLETS IN MUD · 1.5×', bg: '#2b7d42', fg: '#ecffef' };
  }
  if (anyRanged && enemy.stats.missileBlock && enemy.stats.missileBlock >= 0.5 && rel < Math.PI * 0.42) {
    return { txt: '🛡 HEAVY SHIELDS — FLANK ARROWS', bg: '#a8651e', fg: '#fff6e4' };
  }
  if (enemy.braced && enemy.def.archetype === 'phalanx') {
    return { txt: '🛡 BRACED PHALANX — HIT FLANK!', bg: '#b85b18', fg: '#fff5e0' };
  }
  if (elevDiff >= 4) {
    return { txt: '↑ HIGH GROUND ADVANTAGE', bg: '#2b7d42', fg: '#ecffef' };
  }
  if (anyMounted && playerSelected.some((q) => !q.engaged && q.stamina > 50)) {
    return { txt: '⚡ SHOCK CHARGE READY!', bg: '#c48318', fg: '#fff9e2' };
  }
  return { txt: '⚔ CLICK TO ATTACK', bg: '#d92f26', fg: '#fff9ec' };
}

function drawSquadBanners(
  ctx: CanvasRenderingContext2D,
  state: SimState,
  camera: IsoCamera,
  ui: RenderUIState,
): void {
  const z = camera.zoom;
  const playerSelected = state.squads.filter(
    (s) => s.side === 'player' && ui.selectedIds.has(s.id) && s.aliveCount > 0 && !s.exited && !s.routing,
  );
  const hasPlayerSelected = playerSelected.length > 0;
  for (const sq of state.squads) {
    if (sq.exited || sq.aliveCount <= 0) continue;
    if (!isSquadVisible(state, sq)) continue;
    const elev = getElevation(state.battle, sq.x, sq.y);
    const sp = camera.worldToScreen(sq.x, sq.y, elev + sq.stats.spriteScale + 20);
    if (sp.x < -80 || sp.x > camera.viewW + 80 || sp.y < 32 || sp.y > camera.viewH - 160) continue;

    const isSel = ui.selectedIds.has(sq.id);
    const isHov = ui.hoveredSquadId === sq.id;
    const isPlayer = sq.side === 'player';
    const isCmd = sq.def.archetype === 'commander';
    const inDanger = sq.routing || sq.surrounded || sq.rearHit || sq.flanked || sq.stamina < 30;
    const expanded = isSel || isHov || isCmd || inDanger;

    // Decluttered pill: compact slim flag when idle, full bar when selected/hovered/king/in-danger!
    const pillW = isCmd ? 74 : expanded ? 62 : 40;
    const pillH = isCmd ? 22 : expanded ? 20 : 16;
    const x = sp.x - pillW * 0.5;
    const y = sp.y - pillH;

    ctx.save();
    ctx.save();
    ctx.globalAlpha = sq.routing ? 0.88 : expanded ? 0.95 : 0.78;
    ctx.fillStyle = sq.routing
      ? '#3a342e'
      : isPlayer
        ? state.battle.playerColor
        : state.battle.enemyColor;
    ctx.beginPath();
    ctx.roundRect(x, y, pillW, pillH, 3);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = isCmd
      ? '#ffd863'
      : isSel
        ? '#ffd670'
        : isHov
          ? '#f5e1ad'
          : 'rgba(218, 185, 118, 0.55)';
    ctx.lineWidth = isCmd || isSel ? 2.0 : 1;
    ctx.beginPath();
    ctx.roundRect(x, y, pillW, pillH, 3);
    ctx.stroke();

    // Control group chip on left edge
    if (sq.controlGroup !== null) {
      ctx.fillStyle = '#1b140c';
      ctx.strokeStyle = '#c89b44';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(x - 12, y + 1, 13, pillH - 2, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffd670';
      ctx.font = '800 9.5px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(sq.controlGroup), x - 5.5, y + pillH * 0.5);
    }

    // Alive count + unmistakable Universal Role Badge (👑 / 🛡 / 🏹 / 🐎)
    const icon = getUniversalRoleIcon(sq.def.archetype);
    ctx.fillStyle = sq.routing ? '#f0e5d0' : '#fff8e8';
    ctx.font = isCmd ? '800 10.5px Inter, sans-serif' : '700 10px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      isCmd
        ? `${icon} ${sq.def.shortName.slice(0, 8)}`
        : isSel || isHov
          ? `${icon} ${sq.aliveCount}/${sq.initialCount}`
          : `${icon} ${sq.aliveCount}`,
      sp.x,
      y + (expanded ? 7.5 : 6.2),
    );

    // Thin morale bar along bottom of pill
    const barW = pillW - 6;
    const mRatio = clamp(sq.morale / sq.stats.moraleMax, 0, 1);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
    ctx.fillRect(x + 3, y + pillH - 4, barW, 2.8);
    ctx.fillStyle = sq.routing
      ? '#dcdcdc'
      : mRatio > 0.55
        ? '#e8c156'
        : mRatio > 0.3
          ? '#eb8d36'
          : '#e54d42';
    ctx.fillRect(x + 3, y + pillH - 4, barW * mRatio, 2.8);

    // Short name above badge when selected, hovered, or zoomed in close (skip duplicate on Cmd)
    if (!isCmd && (isSel || isHov || z > 1.38)) {
      ctx.font = '700 9.5px Cinzel, Georgia, serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(15, 11, 6, 0.85)';
      ctx.lineWidth = 2.6;
      ctx.strokeText(sq.def.shortName, sp.x, y - 5);
      ctx.fillStyle = '#fff5dc';
      ctx.fillText(sq.def.shortName, sp.x, y - 5);
    }

    // Crisp tactical status tag above badge (live Matchup Preview on hover OR during mobile Tactical Slow-Mo!)
    let tag: { txt: string; bg: string; fg: string } | null = null;
    if (!isPlayer && hasPlayerSelected && (isHov || state.tacticalSlowMoTimer > 0)) {
      tag = computeHoverMatchup(playerSelected, sq, state);
    } else if (sq.routing) tag = { txt: '🏳 ROUTING', bg: '#f3eee2', fg: '#2b2218' };
    else if (sq.surrounded) tag = { txt: '!! SURROUNDED', bg: '#c92a22', fg: '#fff' };
    else if (sq.rearHit) tag = { txt: '! REAR HIT', bg: '#d44524', fg: '#fff' };
    else if (sq.flanked) tag = { txt: '! FLANKED', bg: '#cf741d', fg: '#fff' };
    else if (sq.order === 'yield' && isPlayer) tag = { txt: '↩ FALLING BACK', bg: '#785a1a', fg: '#ffe694' };
    else if (sq.charging) tag = { txt: '⚡ CHARGE', bg: '#b07b18', fg: '#fff9df' };
    else if (sq.rallyBoostTimer > 0) tag = { txt: '📯 RALLIED', bg: '#2e6b46', fg: '#e5ffea' };
    else if (sq.stamina < 28 && isPlayer) tag = { txt: 'EXHAUSTED', bg: '#6e3422', fg: '#ffd6b0' };
    else if (sq.inMud && (sq.stats.isMounted || sq.stats.armor >= 7)) tag = { txt: 'BOGGED', bg: '#4e3720', fg: '#e9cfa4' };
    else if (sq.stakesPlanted && isPlayer) tag = { txt: '▲ STAKES', bg: '#5a441e', fg: '#ffe49e' };
    else if (isPlayer && isSel && sq.stats.isMounted && !sq.engaged && sq.stamina >= 50) {
      tag = { txt: '⚡ CHARGE READY', bg: '#6e4f16', fg: '#ffe79e' };
    }

    if (tag) {
      ctx.font = '800 8.5px Inter, sans-serif';
      const tw = ctx.measureText(tag.txt).width + 8;
      const ty = y - (!isCmd && (isSel || isHov || z > 1.38) ? 24 : 15);
      ctx.fillStyle = tag.bg;
      ctx.beginPath();
      ctx.roundRect(sp.x - tw * 0.5, ty, tw, 12.5, 2);
      ctx.fill();
      ctx.fillStyle = tag.fg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag.txt, sp.x, ty + 6.5);
    }

    ctx.restore();
  }
}


function drawFogOfWar(
  ctx: CanvasRenderingContext2D,
  state: SimState,
  camera: IsoCamera,
  w: number,
  h: number,
): void {
  const scale = 0.25;
  const fw = Math.max(64, Math.ceil(w * scale));
  const fh = Math.max(64, Math.ceil(h * scale));
  if (!fogCanvas) {
    fogCanvas = document.createElement('canvas');
  }
  if (fogCanvas.width !== fw || fogCanvas.height !== fh) {
    fogCanvas.width = fw;
    fogCanvas.height = fh;
  }
  const fctx = fogCanvas.getContext('2d');
  if (!fctx) return;

  fctx.globalCompositeOperation = 'source-over';
  fctx.clearRect(0, 0, fw, fh);
  fctx.fillStyle = 'rgba(22, 18, 12, 0.58)';
  fctx.fillRect(0, 0, fw, fh);

  fctx.globalCompositeOperation = 'destination-out';
  for (const sq of state.squads) {
    if (sq.side !== 'player' || sq.aliveCount <= 0 || sq.exited) continue;
    const sp = camera.worldToScreen(sq.x, sq.y, 0);
    const visionR = (sq.def.archetype === 'commander' ? 390 : sq.stats.isMounted ? 350 : 300) * camera.zoom * scale;
    const rx = visionR;
    const ry = visionR * (0.64 + camera.topDownBlend * 0.24);
    fctx.save();
    fctx.translate(sp.x * scale, sp.y * scale);
    fctx.scale(1, ry / Math.max(1, rx));
    const grad = fctx.createRadialGradient(0, 0, rx * 0.45, 0, 0, rx);
    grad.addColorStop(0, 'rgba(0,0,0,1)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    fctx.fillStyle = grad;
    fctx.beginPath();
    fctx.arc(0, 0, rx, 0, Math.PI * 2);
    fctx.fill();
    fctx.restore();
  }

  ctx.save();
  ctx.drawImage(fogCanvas, 0, 0, w, h);
  ctx.restore();
}

function drawUnitBarks(ctx: CanvasRenderingContext2D, state: SimState, camera: IsoCamera): void {
  if (state.barks.length === 0) return;
  for (const bk of state.barks) {
    const sq = state.squads.find((s) => s.id === bk.squadId);
    if (!sq || sq.aliveCount <= 0 || sq.exited) continue;
    if (!isSquadVisible(state, sq)) continue;

    const t = clamp(bk.age / bk.maxLife, 0, 1);
    const alpha = t < 0.14 ? t / 0.14 : t > 0.78 ? (1 - t) / 0.22 : 1;
    const floatUp = t * 14;
    const elev = getElevation(state.battle, sq.x, sq.y);
    const sp = camera.worldToScreen(sq.x, sq.y, elev + sq.stats.spriteScale + 48);

    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.font = 'italic 700 11px "Crimson Pro", Georgia, serif';
    const text = `“${bk.text}”`;
    const tw = ctx.measureText(text).width + 14;
    const bx = sp.x - tw * 0.5;
    const by = sp.y - 22 - floatUp;

    ctx.fillStyle = bk.side === 'player' ? 'rgba(246, 236, 210, 0.95)' : 'rgba(54, 24, 20, 0.93)';
    ctx.strokeStyle = bk.side === 'player' ? '#8c682e' : '#c95e52';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(bx, by, tw, 19, 4);
    ctx.fill();
    ctx.stroke();

    // Speech pointer tail
    ctx.beginPath();
    ctx.moveTo(sp.x - 4, by + 19);
    ctx.lineTo(sp.x + 4, by + 19);
    ctx.lineTo(sp.x, by + 24);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = bk.side === 'player' ? '#24180c' : '#ffece8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, sp.x, by + 9.8);
    ctx.restore();
  }
}

/** Draws the Clash-style glowing green/gold Deploy Zone + live Ghost Drop Preview */
function drawWaveDeployZone(
  ctx: CanvasRenderingContext2D,
  state: SimState,
  camera: IsoCamera,
  ui: RenderUIState,
): void {
  const showZone =
    state.wavePhase === 'deploy' ||
    state.wavePhase === 'intermission' ||
    Boolean(ui.deployCard);
  if (!showZone) return;

  const dz = state.waveConfig.deployZone;
  const p0 = camera.worldToScreen(dz.minX, dz.minY, 1);
  const p1 = camera.worldToScreen(dz.maxX, dz.minY, 1);
  const p2 = camera.worldToScreen(dz.maxX, dz.maxY, 1);
  const p3 = camera.worldToScreen(dz.minX, dz.maxY, 1);
  const pulse = 0.5 + 0.5 * Math.sin(ui.visualTime * 3.2);
  const activeAim = Boolean(ui.deployCard);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(p0.x, p0.y);
  ctx.lineTo(p1.x, p1.y);
  ctx.lineTo(p2.x, p2.y);
  ctx.lineTo(p3.x, p3.y);
  ctx.closePath();
  ctx.fillStyle = activeAim
    ? `rgba(88, 214, 128, ${0.14 + pulse * 0.06})`
    : `rgba(110, 214, 142, ${0.07 + pulse * 0.03})`;
  ctx.fill();

  ctx.strokeStyle = activeAim
    ? `rgba(130, 248, 165, ${0.72 + pulse * 0.22})`
    : `rgba(165, 232, 175, ${0.42 + pulse * 0.16})`;
  ctx.lineWidth = activeAim ? 2.6 : 1.8;
  ctx.setLineDash([10, 7]);
  ctx.lineDashOffset = -ui.visualTime * 22;
  ctx.stroke();
  ctx.setLineDash([]);

  // Crisp corner banner inside deploy zone
  const labelPt = camera.worldToScreen((dz.minX + dz.maxX) * 0.5, dz.maxY - 18, 4);
  ctx.font = '800 10px Cinzel, Georgia, serif';
  const zTxt = activeAim ? `TAP GREEN ZONE TO DROP ${ui.deployCard!.icon} ${ui.deployCard!.historicalName.toUpperCase()}` : 'YOUR DEPLOY ZONE';
  const zw = ctx.measureText(zTxt).width + 16;
  ctx.fillStyle = 'rgba(18, 36, 24, 0.84)';
  ctx.strokeStyle = 'rgba(130, 236, 158, 0.65)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.roundRect(labelPt.x - zw * 0.5, labelPt.y - 10, zw, 19, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#d9ffe2';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(zTxt, labelPt.x, labelPt.y - 0.5);

  // Subtle tactical callouts on the field during Deploy / Intermission
  if (state.wavePhase !== 'fighting' || activeAim) {
    for (const c of state.waveConfig.callouts) {
      const cp = camera.worldToScreen(c.x, c.y, 6);
      const txt = `${c.icon} ${c.label}`;
      ctx.font = '800 9.5px Inter, sans-serif';
      const cw = ctx.measureText(txt).width + 14;
      ctx.fillStyle = c.kind === 'warn' ? 'rgba(66, 30, 14, 0.86)' : 'rgba(20, 44, 30, 0.84)';
      ctx.strokeStyle = c.kind === 'warn' ? 'rgba(242, 168, 76, 0.78)' : 'rgba(128, 224, 152, 0.72)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.roundRect(cp.x - cw * 0.5, cp.y - 9, cw, 18, 9);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = c.kind === 'warn' ? '#ffe4ad' : '#dcffe5';
      ctx.fillText(txt, cp.x, cp.y);
    }
  }

  // Live Ghost Drop Preview under pointer when placing a Warband card!
  if (ui.deployCard) {
    const dc = ui.deployCard;
    const sp = camera.worldToScreen(dc.wx, dc.wy, 4);
    const z = camera.zoom;
    const r = (dc.radius ?? 56) * z;

    ctx.fillStyle = dc.valid ? 'rgba(104, 240, 145, 0.22)' : 'rgba(235, 92, 76, 0.22)';
    ctx.strokeStyle = dc.valid ? '#8affab' : '#ff7b6b';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y, r, r * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Little formation dots preview for troop cards
    if (dc.kind === 'squad') {
      const dir = dz.defaultFacing;
      const rx = -Math.sin(dir);
      const ry = Math.cos(dir);
      ctx.fillStyle = dc.valid ? '#dcffe6' : '#ffd2cc';
      for (let i = -3; i <= 3; i++) {
        const dp = camera.worldToScreen(dc.wx + rx * i * 16, dc.wy + ry * i * 16, 4);
        ctx.beginPath();
        ctx.arc(dp.x, dp.y, 4 * z, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const pTxt = `${dc.icon} ${dc.historicalName.toUpperCase()}`;
    ctx.font = '800 10.5px Cinzel, Georgia, serif';
    const pw = ctx.measureText(pTxt).width + 14;
    ctx.fillStyle = 'rgba(18, 28, 20, 0.94)';
    ctx.strokeStyle = dc.valid ? '#8affab' : '#ff7b6b';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.roundRect(sp.x - pw * 0.5, sp.y - r * 0.56 - 24, pw, 19, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = dc.valid ? '#e6ffec' : '#ffd2cc';
    ctx.fillText(pTxt, sp.x, sp.y - r * 0.56 - 14.5);
  }
  ctx.restore();
}

/** Draws bold, animated red Chalk Battle-Plan Arrows showing exact upcoming Enemy Wave intent! */
function drawWaveIntentArrows(
  ctx: CanvasRenderingContext2D,
  state: SimState,
  camera: IsoCamera,
  ui: RenderUIState,
): void {
  const wave = state.waveConfig.waves[state.waveIndex];
  if (!wave || wave.intentArrows.length === 0) return;

  // Always bold during Deploy & Intermission; gently fades after combat starts
  let alpha = 1.0;
  if (state.wavePhase === 'fighting') {
    const waveAge = state.time - (state.flags[`waveStart_${state.waveIndex}`] ?? 0);
    if (waveAge > 5.5) return;
    alpha = clamp(1 - (waveAge - 2.0) / 3.5, 0, 1) * 0.72;
  }
  if (alpha <= 0.02) return;

  const z = camera.zoom;
  const pulse = 0.72 + 0.28 * Math.sin(ui.visualTime * 4.5);

  ctx.save();
  ctx.globalAlpha = alpha;

  for (const arr of wave.intentArrows) {
    if (arr.pts.length < 2) continue;
    const screenPts = arr.pts.map(([wx, wy]) => camera.worldToScreen(wx, wy, 5));
    const isHint = arr.kind === 'hint';
    const isDanger = arr.kind === 'danger';
    const strokeCol = isHint ? '#f7d165' : isDanger ? '#ff4a3d' : '#e84838';
    const fillCol = isHint ? 'rgba(64, 48, 12, 0.90)' : 'rgba(68, 16, 14, 0.92)';

    // Soft outer glow under arrow
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = isHint ? 'rgba(247, 209, 101, 0.25)' : 'rgba(232, 60, 48, 0.28)';
    ctx.lineWidth = (isDanger ? 14 : 11) * z;
    ctx.beginPath();
    ctx.moveTo(screenPts[0].x, screenPts[0].y);
    for (let i = 1; i < screenPts.length; i++) ctx.lineTo(screenPts[i].x, screenPts[i].y);
    ctx.stroke();

    // Animated marching battle-plan shaft
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = (isDanger ? 5.2 : 4.2) * z;
    ctx.setLineDash([14 * z, 9 * z]);
    ctx.lineDashOffset = -ui.visualTime * 38 * z;
    ctx.beginPath();
    ctx.moveTo(screenPts[0].x, screenPts[0].y);
    for (let i = 1; i < screenPts.length; i++) ctx.lineTo(screenPts[i].x, screenPts[i].y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Bold arrowhead at tip
    const tip = screenPts[screenPts.length - 1];
    const prev = screenPts[screenPts.length - 2];
    const ang = Math.atan2(tip.y - prev.y, tip.x - prev.x);
    const headLen = (isDanger ? 18 : 15) * z;
    ctx.fillStyle = strokeCol;
    ctx.beginPath();
    ctx.moveTo(tip.x + Math.cos(ang) * 4 * z, tip.y + Math.sin(ang) * 4 * z);
    ctx.lineTo(tip.x - Math.cos(ang - 0.55) * headLen, tip.y - Math.sin(ang - 0.55) * headLen);
    ctx.lineTo(tip.x - Math.cos(ang + 0.55) * headLen, tip.y - Math.sin(ang + 0.55) * headLen);
    ctx.closePath();
    ctx.fill();

    // Crisp midpoint intent badge label!
    const midIdx = Math.floor((screenPts.length - 1) * 0.5);
    const a = screenPts[midIdx];
    const b = screenPts[Math.min(screenPts.length - 1, midIdx + 1)];
    const mx = (a.x + b.x) * 0.5;
    const my = (a.y + b.y) * 0.5 - 14;

    ctx.font = '800 10.5px Cinzel, Georgia, serif';
    const tw = ctx.measureText(arr.label).width + 16;
    ctx.fillStyle = fillCol;
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = isDanger ? 1.7 : 1.3;
    ctx.beginPath();
    ctx.roundRect(mx - tw * 0.5, my - 10, tw, 20, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isHint ? '#fff3c4' : `rgba(255, 238, 230, ${0.85 + pulse * 0.15})`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(arr.label, mx, my);
  }

  ctx.restore();
}
