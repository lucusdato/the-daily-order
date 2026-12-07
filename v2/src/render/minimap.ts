import type { SimState, Vec2 } from '../sim/types.ts';
import type { IsoCamera } from './camera.ts';
import { isSquadVisible } from '../sim/engine.ts';

export function minimapToWorld(
  state: SimState,
  mx: number,
  my: number,
  w: number,
  h: number,
): Vec2 {
  const { battle } = state;
  return {
    x: Math.max(0, Math.min(battle.worldWidth, (mx / Math.max(1, w)) * battle.worldWidth)),
    y: Math.max(0, Math.min(battle.worldHeight, (my / Math.max(1, h)) * battle.worldHeight)),
  };
}

export function renderMinimap(
  ctx: CanvasRenderingContext2D,
  state: SimState,
  camera: IsoCamera,
  selectedIds: Set<string>,
): void {
  const cw = ctx.canvas.width;
  const ch = ctx.canvas.height;
  const { battle } = state;
  const sx = cw / battle.worldWidth;
  const sy = ch / battle.worldHeight;

  ctx.clearRect(0, 0, cw, ch);

  // Base terrain tint
  ctx.fillStyle = battle.groundTint || '#b5a365';
  ctx.fillRect(0, 0, cw, ch);

  // Subtle hill contours
  for (const h of battle.hillZones) {
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    ctx.beginPath();
    ctx.ellipse(h.x * sx, h.y * sy, h.rx * sx, h.ry * sy, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Woods funnel (Agincourt)
  if (battle.woodsFunnel) {
    const wf = battle.woodsFunnel;
    ctx.fillStyle = '#24381a';
    ctx.beginPath();
    ctx.moveTo(0, wf.yMin * sy);
    for (let y = wf.yMin; y <= wf.yMax; y += 20) ctx.lineTo(wf.leftEdge(y) * sx, y * sy);
    ctx.lineTo(0, wf.yMax * sy);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(cw, wf.yMin * sy);
    for (let y = wf.yMin; y <= wf.yMax; y += 20) ctx.lineTo(wf.rightEdge(y) * sx, y * sy);
    ctx.lineTo(cw, wf.yMax * sy);
    ctx.closePath();
    ctx.fill();
  }

  // Ploughed mud (Agincourt)
  if (battle.mudPoly && battle.mudPoly.length >= 3) {
    ctx.fillStyle = 'rgba(72, 50, 29, 0.74)';
    ctx.beginPath();
    battle.mudPoly.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x * sx, y * sy) : ctx.lineTo(x * sx, y * sy)));
    ctx.closePath();
    ctx.fill();
  }

  // River (Cannae)
  if (battle.riverCenterX && battle.riverHalfWidth) {
    ctx.fillStyle = '#3c718f';
    ctx.beginPath();
    for (let y = 0; y <= battle.worldHeight; y += 25) {
      const x = (battle.riverCenterX(y) - battle.riverHalfWidth) * sx;
      if (y === 0) ctx.moveTo(x, y * sy); else ctx.lineTo(x, y * sy);
    }
    for (let y = battle.worldHeight; y >= 0; y -= 25) {
      ctx.lineTo((battle.riverCenterX(y) + battle.riverHalfWidth) * sx, y * sy);
    }
    ctx.closePath();
    ctx.fill();
  }

  // Northern Aegean sea (Thermopylae)
  if (battle.seaNorthEdge) {
    ctx.fillStyle = '#2b6b8d';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(cw, 0);
    for (let x = battle.worldWidth; x >= 0; x -= 25) {
      ctx.lineTo(x * sx, battle.seaNorthEdge(x) * sy);
    }
    ctx.closePath();
    ctx.fill();
  }

  // Southern cliffs + carved Anopaea goat path (Thermopylae)
  if (battle.cliffSouthEdge) {
    ctx.fillStyle = '#5d503b';
    ctx.beginPath();
    ctx.moveTo(0, ch);
    for (let x = 0; x <= battle.worldWidth; x += 25) {
      ctx.lineTo(x * sx, battle.cliffSouthEdge(x) * sy);
    }
    ctx.lineTo(cw, ch);
    ctx.closePath();
    ctx.fill();

    if (battle.goatPath && battle.goatPath.length >= 2) {
      ctx.strokeStyle = '#d4be86';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      battle.goatPath.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x * sx, y * sy) : ctx.lineTo(x * sx, y * sy)));
      ctx.stroke();
    }
  }

  // Phocian stone wall
  if (battle.stoneWall) {
    ctx.strokeStyle = '#e5ddc8';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(battle.stoneWall.x * sx, battle.stoneWall.y1 * sy);
    ctx.lineTo(battle.stoneWall.x * sx, battle.stoneWall.y2 * sy);
    ctx.stroke();
  }

  // Deployed oak stakes
  for (const st of state.stakes) {
    if (st.chargesLeft <= 0) continue;
    const rx = -Math.sin(st.facing) * (st.width * 0.5);
    const ry = Math.cos(st.facing) * (st.width * 0.5);
    ctx.strokeStyle = '#ffd670';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo((st.x - rx) * sx, (st.y - ry) * sy);
    ctx.lineTo((st.x + rx) * sx, (st.y + ry) * sy);
    ctx.stroke();
  }

  // Subtle border
  ctx.strokeStyle = 'rgba(40,30,14,0.38)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, cw - 1, ch - 1);

  // Squad pips (respects Fog of War visibility!)
  for (const sq of state.squads) {
    if (sq.aliveCount <= 0 || sq.exited) continue;
    if (!isSquadVisible(state, sq)) continue;
    const x = sq.x * sx;
    const y = sq.y * sy;
    const isSel = selectedIds.has(sq.id);
    const sz = sq.def.archetype === 'commander' ? 4.4 : sq.stats.isMounted ? 3.9 : 3.4;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(sq.facing + Math.PI / 2);
    ctx.fillStyle = sq.routing
      ? '#e5d8b8'
      : sq.side === 'player'
        ? battle.playerColor
        : battle.enemyColor;
    ctx.fillRect(-sz * 1.35, -sz * 0.72, sz * 2.7, sz * 1.44);
    ctx.strokeStyle = sq.def.archetype === 'commander'
      ? '#ffd860'
      : isSel
        ? '#7dff8e'
        : sq.engaged
          ? '#ffdf6b'
          : 'rgba(0,0,0,0.68)';
    ctx.lineWidth = sq.def.archetype === 'commander' || isSel ? 1.8 : 0.8;
    ctx.strokeRect(-sz * 1.35, -sz * 0.72, sz * 2.7, sz * 1.44);
    ctx.restore();
  }

  // Pulsing alert beacons on minimap so off-screen threats are unmissable!
  const pulse = (performance.now() * 0.0025) % 1;
  for (const al of state.alerts) {
    const ax = al.x * sx;
    const ay = al.y * sy;
    ctx.save();
    ctx.globalAlpha = 1 - pulse;
    ctx.strokeStyle = al.kind === 'king' ? '#ffd85c' : al.kind === 'danger' ? '#ff5a4f' : '#ffb74d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ax, ay, 4 + pulse * 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Camera viewport diamond
  const corners = [
    camera.screenToWorld(0, 0),
    camera.screenToWorld(camera.viewW, 0),
    camera.screenToWorld(camera.viewW, camera.viewH),
    camera.screenToWorld(0, camera.viewH),
  ];
  ctx.strokeStyle = 'rgba(255, 240, 195, 0.88)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  corners.forEach((c, i) => {
    const px = c.x * sx;
    const py = c.y * sy;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
}
