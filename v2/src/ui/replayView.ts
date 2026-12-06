import { formatClock } from '../sim/stats.ts';
import type { BattleDef, ReplayFrame, SimState } from '../sim/types.ts';

function drawMapBase(ctx: CanvasRenderingContext2D, w: number, h: number, battle: BattleDef): void {
  const sx = w / battle.worldWidth;
  const sy = h / battle.worldHeight;

  // Parchment terrain base tinted subtly per biome
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  if (battle.terrainKey === 'france') {
    grad.addColorStop(0, '#c6cca8');
    grad.addColorStop(1, '#afb88e');
  } else {
    grad.addColorStop(0, '#e3d5b1');
    grad.addColorStop(1, '#d3c194');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle contour grid
  ctx.strokeStyle = 'rgba(90, 68, 36, 0.1)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo((w / 6) * i, 0);
    ctx.lineTo((w / 6) * i, h);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, (h / 6) * i);
    ctx.lineTo(w, (h / 6) * i);
    ctx.stroke();
  }

  // Woods funnel (Agincourt)
  if (battle.woodsFunnel) {
    const wf = battle.woodsFunnel;
    ctx.fillStyle = 'rgba(54, 82, 42, 0.62)';
    ctx.beginPath();
    ctx.moveTo(0, wf.yMin * sy);
    for (let y = wf.yMin; y <= wf.yMax; y += 22) ctx.lineTo(wf.leftEdge(y) * sx, y * sy);
    ctx.lineTo(0, wf.yMax * sy);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(w, wf.yMin * sy);
    for (let y = wf.yMin; y <= wf.yMax; y += 22) ctx.lineTo(wf.rightEdge(y) * sx, y * sy);
    ctx.lineTo(w, wf.yMax * sy);
    ctx.closePath();
    ctx.fill();
  }

  // Mud funnel (Agincourt)
  if (battle.mudPoly && battle.mudPoly.length >= 3) {
    ctx.fillStyle = 'rgba(104, 72, 42, 0.34)';
    ctx.beginPath();
    battle.mudPoly.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x * sx, y * sy) : ctx.lineTo(x * sx, y * sy)));
    ctx.closePath();
    ctx.fill();
  }

  // River (Cannae)
  if (battle.riverCenterX && battle.riverHalfWidth) {
    ctx.fillStyle = '#7ba6b8';
    ctx.beginPath();
    for (let y = 0; y <= battle.worldHeight; y += 24) {
      const x = (battle.riverCenterX(y) - battle.riverHalfWidth) * sx;
      if (y === 0) ctx.moveTo(x, y * sy); else ctx.lineTo(x, y * sy);
    }
    for (let y = battle.worldHeight; y >= 0; y -= 24) {
      ctx.lineTo((battle.riverCenterX(y) + battle.riverHalfWidth) * sx, y * sy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(52, 84, 98, 0.45)';
    ctx.stroke();
  }

  // Northern sea (Thermopylae)
  if (battle.seaNorthEdge) {
    ctx.fillStyle = '#689ab4';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, 0);
    for (let x = battle.worldWidth; x >= 0; x -= 24) {
      ctx.lineTo(x * sx, battle.seaNorthEdge(x) * sy);
    }
    ctx.closePath();
    ctx.fill();
  }

  // Southern cliffs + goat path (Thermopylae)
  if (battle.cliffSouthEdge) {
    ctx.fillStyle = 'rgba(116, 98, 70, 0.56)';
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= battle.worldWidth; x += 24) {
      ctx.lineTo(x * sx, battle.cliffSouthEdge(x) * sy);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    if (battle.goatPath && battle.goatPath.length >= 2) {
      ctx.strokeStyle = '#efe1bd';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      battle.goatPath.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x * sx, y * sy) : ctx.lineTo(x * sx, y * sy)));
      ctx.stroke();
    }
  }

  // Stone wall
  if (battle.stoneWall) {
    ctx.strokeStyle = '#4e4434';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(battle.stoneWall.x * sx, battle.stoneWall.y1 * sy);
    ctx.lineTo(battle.stoneWall.x * sx, battle.stoneWall.y2 * sy);
    ctx.stroke();
  }

  // Dynamic map labels
  ctx.fillStyle = 'rgba(46, 34, 18, 0.62)';
  ctx.font = 'bold 9px Cinzel, serif';
  for (const lbl of battle.mapLabels ?? []) {
    ctx.fillText(lbl.text, w * lbl.rx, h * lbl.ry);
  }
}

function drawUnitBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  side: 'player' | 'enemy',
  battle: BattleDef,
  label: string,
  status: 'ok' | 'routing' | 'ko' | 'exit',
  isCav: boolean,
  isCmd: boolean,
  ratio = 1,
): void {
  if (status === 'exit') return;
  const bw = isCmd ? 14 : isCav ? 18 : 20;
  const bh = isCmd ? 10 : 9;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = status === 'ko' ? 0.36 : status === 'routing' ? 0.6 : 1;

  ctx.fillStyle = side === 'player' ? battle.playerColor : battle.enemyColor;
  ctx.strokeStyle = isCmd ? '#ffd866' : '#1b140c';
  ctx.lineWidth = isCmd ? 1.8 : 1.1;
  ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
  ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);

  if (isCav) {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-bw / 2, bh / 2);
    ctx.lineTo(bw / 2, -bh / 2);
    ctx.stroke();
  }
  if (status === 'ko') {
    ctx.strokeStyle = '#1b140c';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-bw / 2 - 2, -bh / 2 - 2);
    ctx.lineTo(bw / 2 + 2, bh / 2 + 2);
    ctx.moveTo(bw / 2 + 2, -bh / 2 - 2);
    ctx.lineTo(-bw / 2 - 2, bh / 2 + 2);
    ctx.stroke();
  }

  if (ratio < 0.99 && status === 'ok') {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(-bw / 2, bh / 2 + 1.5, bw, 2);
    ctx.fillStyle = side === 'player' ? '#7dff8e' : '#ff9c7a';
    ctx.fillRect(-bw / 2, bh / 2 + 1.5, bw * Math.max(0.05, ratio), 2);
  }

  ctx.fillStyle = '#241a0d';
  ctx.font = 'bold 8px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, 0, -bh / 2 - 2.5);
  ctx.restore();
}

export function renderPlayerReplay(
  canvas: HTMLCanvasElement,
  state: SimState,
  progress: number, // 0..1
): { time: number } {
  const ctx = canvas.getContext('2d');
  if (!ctx) return { time: 0 };
  const w = canvas.width;
  const h = canvas.height;
  const { battle, replay } = state;
  drawMapBase(ctx, w, h, battle);

  if (replay.length === 0) return { time: 0 };
  const idx = Math.min(replay.length - 1, Math.floor(progress * (replay.length - 1)));
  const frame: ReplayFrame = replay[idx];
  const sx = w / battle.worldWidth;
  const sy = h / battle.worldHeight;

  // Faint movement trails from start to current frame
  for (const def of battle.squads) {
    ctx.strokeStyle = def.side === 'player' ? 'rgba(44, 114, 184, 0.25)' : 'rgba(184, 50, 42, 0.22)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    let started = false;
    for (let i = 0; i <= idx; i += Math.max(1, Math.floor(idx / 16))) {
      const s = replay[i].squads.find((q) => q.id === def.id);
      if (!s || s.aliveRatio <= 0 || s.exited) continue;
      if (!started) { ctx.moveTo(s.x * sx, s.y * sy); started = true; }
      else ctx.lineTo(s.x * sx, s.y * sy);
    }
    ctx.stroke();
  }

  // Draw squads at frame
  for (const qs of frame.squads) {
    const def = battle.squads.find((d) => d.id === qs.id);
    if (!def) continue;
    const status = qs.exited ? 'exit' : qs.aliveRatio <= 0 ? 'ko' : qs.routing ? 'routing' : 'ok';
    drawUnitBox(
      ctx,
      qs.x * sx,
      qs.y * sy,
      def.side,
      battle,
      def.shortName,
      status,
      def.archetype === 'heavy_cav' || def.archetype === 'light_cav',
      def.archetype === 'commander',
      qs.aliveRatio,
    );
  }
  return { time: frame.time };
}

export function renderHistoryPhase(
  canvas: HTMLCanvasElement,
  battle: BattleDef,
  phaseIndex: number,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  drawMapBase(ctx, w, h, battle);

  const phase = battle.phases[Math.max(0, Math.min(battle.phases.length - 1, phaseIndex))];
  if (!phase) return;
  const sx = w / battle.worldWidth;
  const sy = h / battle.worldHeight;

  // Historical maneuver arrows
  if (phase.arrows) {
    for (const ar of phase.arrows) {
      if (ar.pts.length < 2) continue;
      ctx.save();
      ctx.strokeStyle = ar.side === 'player' ? battle.playerColor : battle.enemyColor;
      ctx.lineWidth = 2.6;
      ctx.globalAlpha = 0.86;
      if (ar.dashed) ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ar.pts.forEach(([px, py], i) => {
        if (i === 0) ctx.moveTo(px * sx, py * sy);
        else ctx.lineTo(px * sx, py * sy);
      });
      ctx.stroke();
      ctx.setLineDash([]);
      const [ax, ay] = ar.pts[ar.pts.length - 2];
      const [bx, by] = ar.pts[ar.pts.length - 1];
      const ang = Math.atan2((by - ay) * sy, (bx - ax) * sx);
      ctx.fillStyle = ar.side === 'player' ? battle.playerColor : battle.enemyColor;
      ctx.beginPath();
      ctx.moveTo(bx * sx, by * sy);
      ctx.lineTo(bx * sx - Math.cos(ang - 0.5) * 9, by * sy - Math.sin(ang - 0.5) * 9);
      ctx.lineTo(bx * sx - Math.cos(ang + 0.5) * 9, by * sy - Math.sin(ang + 0.5) * 9);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // Unit counters at historical phase coordinates
  for (const def of battle.squads) {
    const pos = phase.positions[def.id];
    if (!pos) continue;
    const status = pos.status === 'exit' ? 'exit' : pos.status === 'ko' ? 'ko' : 'ok';
    drawUnitBox(
      ctx,
      pos.x * sx,
      pos.y * sy,
      def.side,
      battle,
      def.shortName,
      status,
      def.archetype === 'heavy_cav' || def.archetype === 'light_cav',
      def.archetype === 'commander',
      1,
    );
  }
}

export function renderReplayPair(
  yourCtx: CanvasRenderingContext2D,
  histCtx: CanvasRenderingContext2D,
  state: SimState,
  progress: number,
): { yourTime: string; phaseTitle: string; phaseNote: string } {
  const { time } = renderPlayerReplay(yourCtx.canvas, state, progress);
  const phases = state.battle.phases;
  const idx = Math.min(phases.length - 1, Math.floor(progress * phases.length));
  renderHistoryPhase(histCtx.canvas, state.battle, idx);
  const ph = phases[idx];
  return {
    yourTime: formatClock(time),
    phaseTitle: ph ? `Phase ${idx + 1}/${phases.length} · ${ph.title}` : '',
    phaseNote: ph ? ph.move : '',
  };
}
