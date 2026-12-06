import type {
  BattleDef,
  Formation,
  Projectile,
  ReplayFrame,
  SimState,
  SoldierState,
  SquadState,
} from './types.ts';
import {
  angleDiff,
  clamp,
  clampWalkable,
  distToSegment,
  getElevation,
  isInMud,
  lerpAngle,
  resolveStats,
} from './stats.ts';
import { computeFormationSlots, defaultLineWidth } from './formation.ts';
import { updateEnemyAI } from './ai.ts';
import { computeEchoPct, evaluateBeats } from './beats.ts';

export const FIXED_DT = 1 / 30;
let nextProjectileId = 1;

/** Simple deterministic pseudo-random generator for reproducible micro-variation */
function seededRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function createSimState(battle: BattleDef): SimState {
  let nextSoldierId = 1;

  const squads: SquadState[] = battle.squads.map((def) => {
    const stats = resolveStats(def.archetype, def.statsOverride);
    const lw = defaultLineWidth(def.count, def.formation, stats, def.widthScale ?? 1);
    const slots = computeFormationSlots(def.count, def.x, def.y, def.facing, def.formation, stats, lw);

    const soldiers: SoldierState[] = slots.map((pt, i) => ({
      id: nextSoldierId++,
      squadId: def.id,
      x: pt.x,
      y: pt.y,
      vx: 0,
      vy: 0,
      hp: stats.maxHp,
      maxHp: stats.maxHp,
      alive: true,
      deathTime: 0,
      facing: def.facing,
      slotIndex: i,
      attackCd: seededRand(nextSoldierId) * 0.9,
      lungeTimer: 0,
      hitFlash: 0,
      stridePhase: seededRand(nextSoldierId * 3.1) * Math.PI * 2,
      targetSoldierId: null,
    }));

    return {
      id: def.id,
      def,
      stats,
      side: def.side,
      x: def.x,
      y: def.y,
      facing: def.facing,
      targetX: def.x,
      targetY: def.y,
      targetFacing: def.facing,
      formation: def.formation,
      lineWidth: lw,
      order: def.archetype === 'skirmisher' ? 'kite' : 'hold',
      targetSquadId: null,
      morale: stats.moraleMax,
      stamina: 100,
      ammo: stats.ammo,
      routing: false,
      shattered: false,
      exited: false,
      engaged: false,
      engagedIds: [],
      flanked: false,
      rearHit: false,
      surrounded: false,
      inMud: isInMud(battle, def.x, def.y),
      hasStakes: Boolean(stats.canPlantStakes),
      stakesPlanted: false,
      charging: false,
      chargeTimer: 0,
      braced: false,
      inCommanderAura: false,
      controlGroup: def.side === 'player' ? (def.defaultGroup ?? null) : null,
      aliveCount: def.count,
      initialCount: def.count,
      kills: 0,
      yieldTimer: 0,
      engagedTimer: 0,
      soldiers,
      reloadTimer: 1.0 + seededRand(def.x + def.y) * 1.0,
      rallyBoostTimer: 0,
      startX: def.x,
      startY: def.y,
    };
  });

  const state: SimState = {
    battle,
    time: 0,
    paused: true,
    speed: 1,
    tick: 0,
    squads,
    stakes: [],
    projectiles: [],
    particles: [],
    logs: [
      { time: 0, text: battle.openingLogs[0], kind: 'info' },
      { time: 0, text: battle.openingLogs[1], kind: 'info' },
    ],
    beats: battle.beats.map((def) => ({
      def,
      unlocked: false,
      unlockedAt: null,
      progress: 0,
    })),
    momentumBonus: 0,
    momentumShare: battle.initialMomentumShare ?? 46,
    rallyCooldown: 0,
    rallyMaxCooldown: 28,
    replay: [],
    lastReplayTime: -10,
    outcome: null,
    aiPhase: 0,
    pendingBeatToast: null,
    audioEvents: [],
    orderFeedbacks: [],
    flags: {},
  };

  recordReplayFrame(state);
  return state;
}

export function recordReplayFrame(state: SimState): void {
  const frame: ReplayFrame = {
    time: state.time,
    playerMomentum: state.momentumShare,
    squads: state.squads.map((sq) => ({
      id: sq.id,
      side: sq.side,
      x: sq.x,
      y: sq.y,
      facing: sq.facing,
      aliveRatio: sq.aliveCount / Math.max(1, sq.initialCount),
      routing: sq.routing,
      exited: sq.exited,
      archetype: sq.def.archetype,
    })),
  };
  state.replay.push(frame);
  state.lastReplayTime = state.time;
}

function clampToPlayable(state: SimState, x: number, y: number, pad = 26): { x: number; y: number } {
  return clampWalkable(state.battle, x, y, pad);
}

// ==================== PLAYER ORDER COMMANDS ====================

export function issueMoveOrder(
  state: SimState,
  squadIds: string[],
  wx: number,
  wy: number,
  facing?: number,
  kind: 'move' | 'attackMove' = 'move',
): void {
  const selected = state.squads.filter(
    (s) => squadIds.includes(s.id) && s.side === 'player' && !s.routing && s.aliveCount > 0 && !s.exited,
  );
  if (selected.length === 0) return;

  const avgX = selected.reduce((a, s) => a + s.x, 0) / selected.length;
  const avgY = selected.reduce((a, s) => a + s.y, 0) / selected.length;
  const dir = facing ?? (Math.hypot(wx - avgX, wy - avgY) > 12 ? Math.atan2(wy - avgY, wx - avgX) : -Math.PI / 2);
  const rightX = -Math.sin(dir);
  const rightY = Math.cos(dir);

  const sorted = [...selected].sort((a, b) => (a.x * rightX + a.y * rightY) - (b.x * rightX + b.y * rightY));
  const gap = 28;
  const totalSpan =
    sorted.reduce((sum, s) => sum + Math.max(68, s.lineWidth), 0) + gap * (sorted.length - 1);
  let cursor = -totalSpan * 0.5;

  for (const sq of sorted) {
    const w = Math.max(68, sq.lineWidth);
    const offset = cursor + w * 0.5;
    cursor += w + gap;
    const pt = clampToPlayable(state, wx + rightX * offset, wy + rightY * offset);
    sq.order = kind;
    sq.targetSquadId = null;
    sq.targetX = pt.x;
    sq.targetY = pt.y;
    sq.targetFacing = dir;
    sq.braced = false;
  }

  const fb = clampToPlayable(state, wx, wy);
  state.orderFeedbacks.push({
    x: fb.x,
    y: fb.y,
    color: kind === 'attackMove' ? '#f06b5f' : '#79c2ff',
    age: 0,
    kind: kind === 'attackMove' ? 'attack' : 'move',
  });
}

export function issueLineDragOrder(
  state: SimState,
  squadIds: string[],
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): void {
  const selected = state.squads.filter(
    (s) => squadIds.includes(s.id) && s.side === 'player' && !s.routing && s.aliveCount > 0 && !s.exited,
  );
  if (selected.length === 0) return;

  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 24) {
    issueMoveOrder(state, squadIds, x1, y1);
    return;
  }

  const ux = dx / len;
  const uy = dy / len;
  const facing = Math.atan2(-ux, uy);

  const sorted = [...selected].sort((a, b) => (a.x * ux + a.y * uy) - (b.x * ux + b.y * uy));
  const n = sorted.length;
  const gap = n > 1 ? Math.min(26, len * 0.06) : 0;
  const slotW = Math.max(54, (len - gap * (n - 1)) / n);

  for (let i = 0; i < n; i++) {
    const sq = sorted[i];
    const dist = slotW * (i + 0.5) + gap * i;
    const pt = clampToPlayable(state, x1 + ux * dist, y1 + uy * dist);
    sq.order = 'move';
    sq.targetSquadId = null;
    sq.targetX = pt.x;
    sq.targetY = pt.y;
    sq.targetFacing = facing;
    sq.lineWidth = clamp(slotW, sq.stats.spacing * 2, Math.max(sq.stats.spacing * 3, sq.aliveCount * sq.stats.spacing * 1.4));
    sq.braced = false;
  }

  state.orderFeedbacks.push({
    x: (x1 + x2) * 0.5,
    y: (y1 + y2) * 0.5,
    color: '#ffd670',
    age: 0,
    kind: 'move',
  });
}

export function issueAttackOrder(state: SimState, squadIds: string[], targetId: string): void {
  const target = state.squads.find((s) => s.id === targetId && s.aliveCount > 0 && !s.exited);
  if (!target) return;
  const selected = state.squads.filter(
    (s) => squadIds.includes(s.id) && s.side === 'player' && !s.routing && s.aliveCount > 0 && !s.exited,
  );
  for (const sq of selected) {
    sq.order = 'attack';
    sq.targetSquadId = target.id;
    sq.targetX = target.x;
    sq.targetY = target.y;
    sq.targetFacing = Math.atan2(target.y - sq.y, target.x - sq.x);
    sq.braced = false;
  }
  state.orderFeedbacks.push({
    x: target.x,
    y: target.y,
    color: '#ff6457',
    age: 0,
    kind: 'attack',
  });
}

export function issueYieldOrder(state: SimState, squadIds: string[]): void {
  const selected = state.squads.filter(
    (s) => squadIds.includes(s.id) && s.side === 'player' && !s.routing && s.aliveCount > 0 && !s.exited,
  );
  for (const sq of selected) {
    if (sq.order === 'yield') {
      sq.order = 'hold';
      sq.targetX = sq.x;
      sq.targetY = sq.y;
      sq.targetFacing = sq.facing;
    } else {
      sq.order = 'yield';
      sq.targetSquadId = null;
      sq.braced = false;
      const backX = -Math.cos(sq.facing);
      const backY = -Math.sin(sq.facing);
      const pt = clampToPlayable(state, sq.x + backX * 150, sq.y + backY * 150, 48);
      sq.targetX = pt.x;
      sq.targetY = pt.y;
      sq.targetFacing = sq.facing;
      state.orderFeedbacks.push({ x: sq.x, y: sq.y, color: '#e5c158', age: 0, kind: 'yield' });
    }
  }
}

export function issueHoldOrder(state: SimState, squadIds: string[]): void {
  const selected = state.squads.filter(
    (s) => squadIds.includes(s.id) && s.side === 'player' && !s.routing && s.aliveCount > 0 && !s.exited,
  );
  for (const sq of selected) {
    sq.order = 'hold';
    sq.targetSquadId = null;
    sq.targetX = sq.x;
    sq.targetY = sq.y;
    sq.targetFacing = sq.facing;
    sq.braced = true;
  }
}

export function issueKiteOrder(state: SimState, squadIds: string[]): void {
  const selected = state.squads.filter(
    (s) => squadIds.includes(s.id) && s.side === 'player' && !s.routing && s.aliveCount > 0 && !s.exited,
  );
  for (const sq of selected) {
    sq.order = 'kite';
    sq.targetSquadId = null;
    sq.braced = false;
  }
}

export function issuePlantStakesOrder(state: SimState, squadIds: string[]): number {
  const selected = state.squads.filter(
    (s) =>
      squadIds.includes(s.id) &&
      s.side === 'player' &&
      s.hasStakes &&
      !s.routing &&
      s.aliveCount > 0 &&
      !s.exited,
  );
  let planted = 0;
  for (const sq of selected) {
    state.stakes = state.stakes.filter((st) => st.squadId !== sq.id);
    const fwdX = Math.cos(sq.facing);
    const fwdY = Math.sin(sq.facing);
    const pt = clampWalkable(state.battle, sq.x + fwdX * 26, sq.y + fwdY * 26, 20);
    state.stakes.push({
      id: `stake_${sq.id}_${state.tick}`,
      squadId: sq.id,
      side: sq.side,
      x: pt.x,
      y: pt.y,
      facing: sq.facing,
      width: Math.max(82, sq.lineWidth * 0.95),
      chargesLeft: 14,
    });
    sq.stakesPlanted = true;
    sq.order = 'hold';
    sq.targetSquadId = null;
    sq.targetX = sq.x;
    sq.targetY = sq.y;
    sq.braced = true;
    planted++;
    state.particles.push({
      x: pt.x,
      y: pt.y,
      z: 22,
      vx: 0,
      vy: -8,
      vz: 10,
      size: 11,
      alpha: 1,
      life: 0,
      maxLife: 1.25,
      color: '#f5d27b',
      kind: 'text',
      text: 'STAKES PLANTED',
    });
  }
  if (planted > 0) {
    state.audioEvents.push('stakes');
    state.logs.push({
      time: state.time,
      text: `${planted} archer ${planted === 1 ? 'squad hammers' : 'squads hammer'} sharpened oak stakes into the mud!`,
      kind: 'good',
    });
  }
  return planted;
}

export function setFormation(state: SimState, squadIds: string[], formation: Formation): void {
  const selected = state.squads.filter(
    (s) => squadIds.includes(s.id) && s.side === 'player' && !s.routing && s.aliveCount > 0 && !s.exited,
  );
  for (const sq of selected) {
    sq.formation = formation;
    sq.lineWidth = defaultLineWidth(sq.aliveCount, formation, sq.stats, sq.def.widthScale ?? 1);
  }
}

export function triggerRallyHorn(state: SimState): boolean {
  if (state.rallyCooldown > 0 || state.outcome) return false;
  const cmd = state.squads.find(
    (s) => s.side === 'player' && s.def.archetype === 'commander' && s.aliveCount > 0 && !s.exited && !s.routing,
  );
  if (!cmd) return false;

  state.rallyCooldown = state.rallyMaxCooldown;
  state.audioEvents.push('rally');

  let affected = 0;
  for (const sq of state.squads) {
    if (sq.side !== 'player' || sq.aliveCount <= 0 || sq.exited) continue;
    const d = Math.hypot(sq.x - cmd.x, sq.y - cmd.y);
    if (d <= 320) {
      sq.morale = Math.min(sq.stats.moraleMax, sq.morale + 32);
      sq.stamina = Math.min(100, sq.stamina + 16);
      sq.rallyBoostTimer = 9;
      if (sq.routing && !sq.shattered && sq.aliveCount >= Math.max(3, Math.ceil(sq.initialCount * 0.25))) {
        sq.routing = false;
        sq.order = 'hold';
        sq.targetX = sq.x;
        sq.targetY = sq.y;
      }
      affected++;
    }
  }

  state.particles.push({
    x: cmd.x,
    y: cmd.y,
    z: 4,
    vx: 0,
    vy: 0,
    vz: 0,
    size: 40,
    alpha: 0.95,
    life: 0,
    maxLife: 1.15,
    color: '#ffd670',
    kind: 'ring',
  });
  state.particles.push({
    x: cmd.x,
    y: cmd.y,
    z: 36,
    vx: 0,
    vy: -14,
    vz: 14,
    size: 13,
    alpha: 1,
    life: 0,
    maxLife: 1.5,
    color: '#ffe38e',
    kind: 'text',
    text: `${state.battle.rallyName.toUpperCase()}!`,
  });

  state.logs.push({
    time: state.time,
    text: `📯 ${state.battle.playerCommander} sounds ${state.battle.rallyName}! (${affected} nearby squads steadied)`,
    kind: 'good',
  });
  return true;
}

export function concedeBattle(state: SimState): void {
  if (state.outcome) return;
  finalizeOutcome(state, 'enemy', true);
}

// ==================== MAIN FIXED-TIMESTEP SIMULATION ====================

export function stepSim(state: SimState, dt = FIXED_DT): void {
  if (state.paused || state.outcome) return;

  state.tick++;
  state.time += dt;
  if (state.rallyCooldown > 0) state.rallyCooldown = Math.max(0, state.rallyCooldown - dt);

  for (let i = state.orderFeedbacks.length - 1; i >= 0; i--) {
    state.orderFeedbacks[i].age += dt;
    if (state.orderFeedbacks[i].age > 0.85) state.orderFeedbacks.splice(i, 1);
  }

  if (state.tick % 13 === 1) {
    updateEnemyAI(state, dt);
  }

  const commanders = state.squads.filter(
    (s) => s.def.archetype === 'commander' && s.aliveCount > 0 && !s.routing && !s.exited,
  );
  for (const sq of state.squads) {
    sq.inCommanderAura = commanders.some(
      (c) => c.side === sq.side && c.id !== sq.id && Math.hypot(c.x - sq.x, c.y - sq.y) <= 235,
    );
    if (sq.rallyBoostTimer > 0) sq.rallyBoostTimer = Math.max(0, sq.rallyBoostTimer - dt);
    sq.engagedIds = [];
    sq.engaged = false;
    sq.flanked = false;
    sq.rearHit = false;
    sq.surrounded = false;
  }

  stepMovement(state, dt);
  stepSeparation(state, dt);
  updateCentroids(state);
  stepRanged(state, dt);
  stepProjectiles(state, dt);
  stepMelee(state, dt);
  stepMoraleAndStamina(state, dt);
  stepParticles(state, dt);

  if (state.tick % 6 === 0) {
    evaluateBeats(state, dt * 6);
    updateMomentumShare(state);
    checkVictory(state);
  }

  if (state.time - state.lastReplayTime >= 1.5) {
    recordReplayFrame(state);
  }
}

function stepMovement(state: SimState, dt: number): void {
  const battle = state.battle;
  const activeEnemiesBySide = {
    player: state.squads.filter((s) => s.side === 'enemy' && s.aliveCount > 0 && !s.exited),
    enemy: state.squads.filter((s) => s.side === 'player' && s.aliveCount > 0 && !s.exited),
  };

  for (const sq of state.squads) {
    if (sq.aliveCount <= 0 || sq.exited) continue;
    const foes = activeEnemiesBySide[sq.side];
    const nonRoutingFoes = foes.filter((f) => !f.routing);
    const oppPool = nonRoutingFoes.length > 0 ? nonRoutingFoes : foes;

    sq.inMud = isInMud(battle, sq.x, sq.y);
    const mudSpeedMult = sq.inMud
      ? sq.stats.isMounted
        ? 0.48
        : sq.stats.armor >= 7
          ? 0.54
          : 0.88
      : 1.0;
    const staminaFactor = 0.68 + 0.32 * (sq.stamina / 100);
    const baseSpeed = sq.stats.speed * 0.48 * staminaFactor * mudSpeedMult;

    if (sq.routing) {
      const isEW = battle.axis === 'ew';
      const fleeX = isEW
        ? sq.side === 'player' ? battle.worldWidth + 90 : -90
        : sq.x < 360 ? sq.x + 25 : sq.x > battle.worldWidth - 120 ? battle.worldWidth + 60 : sq.x;
      const fleeY = isEW
        ? clamp(sq.y, 320, 460)
        : sq.side === 'player' ? battle.worldHeight + 80 : -80;
      let anyInside = false;
      for (const sol of sq.soldiers) {
        if (!sol.alive) continue;
        const dx = fleeX - sol.x;
        const dy = fleeY - sol.y;
        const d = Math.hypot(dx, dy) || 1;
        const spd = baseSpeed * 1.45;
        sol.vx = (dx / d) * spd;
        sol.vy = (dy / d) * spd;
        sol.x += sol.vx * dt;
        sol.y += sol.vy * dt;
        if (!isEW && battle.riverCenterX && battle.riverHalfWidth) {
          sol.x = Math.max(battle.riverCenterX(clamp(sol.y, 0, battle.worldHeight)) + battle.riverHalfWidth + 12, sol.x);
        }
        sol.facing = Math.atan2(sol.vy, sol.vx);
        sol.stridePhase += dt * (sq.stats.isMounted ? 14 : 11);
        if (sol.y > -25 && sol.y < battle.worldHeight + 25 && sol.x > -25 && sol.x < battle.worldWidth + 25) {
          anyInside = true;
        }
      }
      if (!anyInside) {
        sq.exited = true;
      }
      continue;
    }

    let attackTarget: SquadState | null = null;
    if (sq.order === 'attack' && sq.targetSquadId) {
      const t = state.squads.find((s) => s.id === sq.targetSquadId && s.aliveCount > 0 && !s.exited);
      if (t) {
        attackTarget = t;
        sq.targetX = t.x;
        sq.targetY = t.y;
        sq.targetFacing = Math.atan2(t.y - sq.y, t.x - sq.x);
      } else {
        sq.order = 'hold';
        sq.targetSquadId = null;
        sq.targetX = sq.x;
        sq.targetY = sq.y;
      }
    } else if (sq.order === 'attackMove') {
      let nearest: SquadState | null = null;
      let nd = 135;
      for (const f of oppPool) {
        const d = Math.hypot(f.x - sq.x, f.y - sq.y);
        if (d < nd) {
          nd = d;
          nearest = f;
        }
      }
      if (nearest) {
        attackTarget = nearest;
        sq.targetFacing = Math.atan2(nearest.y - sq.y, nearest.x - sq.x);
      }
    } else if (sq.order === 'kite') {
      let closest: SquadState | null = null;
      let cd = 128;
      for (const f of oppPool) {
        const d = Math.hypot(f.x - sq.x, f.y - sq.y);
        if (d < cd && f.def.archetype !== 'skirmisher') {
          cd = d;
          closest = f;
        }
      }
      if (closest) {
        const awayX = sq.x - closest.x;
        const awayY = sq.y - closest.y;
        const d = Math.hypot(awayX, awayY) || 1;
        const pt = clampToPlayable(state, sq.x + (awayX / d) * 110, sq.y + (awayY / d) * 110, 38);
        sq.targetX = pt.x;
        sq.targetY = pt.y;
        sq.targetFacing = Math.atan2(closest.y - sq.y, closest.x - sq.x);
      }
    }

    const distToGoal = Math.hypot(sq.targetX - sq.x, sq.targetY - sq.y);
    if (attackTarget && distToGoal > 45 && distToGoal < 210 && sq.stats.range === 0 && sq.stamina > 18) {
      if (!sq.charging && sq.chargeTimer <= 0) {
        sq.charging = true;
        sq.chargeTimer = 4.5;
        if (sq.stats.isMounted && sq.side === 'player') {
          state.audioEvents.push('charge');
        }
      }
    }
    if (sq.chargeTimer > 0) {
      sq.chargeTimer = Math.max(0, sq.chargeTimer - dt);
      if (sq.chargeTimer <= 0) sq.charging = false;
    }

    // Deep heavy Roman columns wheel noticeably slower when engaged!
    const turnRate =
      sq.formation === 'deep' && sq.def.archetype === 'heavy_inf'
        ? 0.55
        : sq.stats.isMounted
          ? 2.6
          : 1.85;

    const isYielding = sq.order === 'yield';
    if (isYielding) {
      const nearFoe = oppPool.find((f) => Math.hypot(f.x - sq.x, f.y - sq.y) < 155);
      if (nearFoe) {
        sq.targetFacing = Math.atan2(nearFoe.y - sq.y, nearFoe.x - sq.x);
      }
      if (distToGoal < 16) {
        const backX = -Math.cos(sq.facing);
        const backY = -Math.sin(sq.facing);
        const pt = clampToPlayable(state, sq.x + backX * 45, sq.y + backY * 45, 52);
        sq.targetX = pt.x;
        sq.targetY = pt.y;
      }
    }

    sq.facing = lerpAngle(sq.facing, sq.targetFacing, turnRate * dt);

    const living = sq.soldiers.filter((s) => s.alive);
    const anchorX = attackTarget && sq.stats.range === 0 ? attackTarget.x : sq.targetX;
    const anchorY = attackTarget && sq.stats.range === 0 ? attackTarget.y : sq.targetY;
    const slots = computeFormationSlots(
      living.length,
      anchorX,
      anchorY,
      sq.targetFacing,
      sq.formation,
      sq.stats,
      sq.lineWidth,
    );

    const speedMult = isYielding
      ? 0.28
      : sq.charging
        ? sq.stats.isMounted
          ? 1.42
          : 1.16
        : 1.0;
    const moveSpd = baseSpeed * speedMult;

    for (let i = 0; i < living.length; i++) {
      const sol = living[i];
      if (sol.lungeTimer > 0) sol.lungeTimer = Math.max(0, sol.lungeTimer - dt);
      if (sol.hitFlash > 0) sol.hitFlash = Math.max(0, sol.hitFlash - dt);
      if (sol.attackCd > 0) sol.attackCd = Math.max(0, sol.attackCd - dt);

      let gx = slots[i].x;
      let gy = slots[i].y;
      if (attackTarget && sq.stats.range === 0 && Math.hypot(sol.x - attackTarget.x, sol.y - attackTarget.y) < 118) {
        let bestS: SoldierState | null = null;
        let bestD = 98;
        for (const es of attackTarget.soldiers) {
          if (!es.alive) continue;
          const d = Math.hypot(es.x - sol.x, es.y - sol.y);
          if (d < bestD) {
            bestD = d;
            bestS = es;
          }
        }
        if (bestS) {
          const stopDist = sq.stats.radius + attackTarget.stats.radius + 1;
          const dx = bestS.x - sol.x;
          const dy = bestS.y - sol.y;
          const d = Math.hypot(dx, dy) || 1;
          if (d > stopDist) {
            gx = bestS.x - (dx / d) * stopDist;
            gy = bestS.y - (dy / d) * stopDist;
          } else {
            gx = sol.x;
            gy = sol.y;
          }
        }
      } else if (attackTarget && sq.stats.range > 0) {
        const dToTarget = Math.hypot(attackTarget.x - sq.x, attackTarget.y - sq.y);
        if (dToTarget <= sq.stats.range * 0.88 && sq.ammo > 0) {
          const holdSlots = computeFormationSlots(
            living.length,
            sq.x,
            sq.y,
            Math.atan2(attackTarget.y - sq.y, attackTarget.x - sq.x),
            sq.formation,
            sq.stats,
            sq.lineWidth,
          );
          gx = holdSlots[i].x;
          gy = holdSlots[i].y;
        }
      }

      const dx = gx - sol.x;
      const dy = gy - sol.y;
      const d = Math.hypot(dx, dy);

      if (d > 2.2) {
        const s = Math.min(moveSpd, d * 4.5);
        sol.vx = (dx / d) * s;
        sol.vy = (dy / d) * s;
        sol.x += sol.vx * dt;
        sol.y += sol.vy * dt;
        sol.stridePhase += dt * (s / (sq.stats.isMounted ? 8 : 5.5));

        if (isYielding) {
          sol.facing = lerpAngle(sol.facing, sq.facing, 6 * dt);
        } else {
          sol.facing = lerpAngle(sol.facing, Math.atan2(sol.vy, sol.vx), 8 * dt);
        }

        if (sq.stats.isMounted && s > 42 && seededRand(state.tick * 7 + sol.id) > 0.88) {
          state.particles.push({
            x: sol.x + (seededRand(sol.id + state.tick) - 0.5) * 8,
            y: sol.y + 3,
            z: 1,
            vx: -sol.vx * 0.1 + 10,
            vy: -sol.vy * 0.1 - 5,
            vz: 8 + seededRand(state.tick + sol.id) * 5,
            size: 6 + seededRand(sol.id * 2 + state.tick) * 6,
            alpha: 0.34,
            life: 0,
            maxLife: 0.8,
            color: '#d4be8c',
            kind: 'dust',
          });
        }
      } else {
        sol.vx *= 0.5;
        sol.vy *= 0.5;
        sol.facing = lerpAngle(sol.facing, sq.facing, 5 * dt);
      }

      const clamped = clampWalkable(battle, sol.x, sol.y, 12);
      sol.x = clamped.x;
      sol.y = clamped.y;

      if (sq.stats.isMounted && !sq.routing && state.stakes.length > 0 && state.tick % 4 === 0) {
        for (const st of state.stakes) {
          if (st.side === sq.side || st.chargesLeft <= 0) continue;
          const rx = -Math.sin(st.facing) * (st.width * 0.5);
          const ry = Math.cos(st.facing) * (st.width * 0.5);
          const res = distToSegment(sol.x, sol.y, st.x - rx, st.y - ry, st.x + rx, st.y + ry);
          if (res.d < sq.stats.radius + 13) {
            const impaleDmg = 105 + seededRand(sol.id + state.tick) * 55;
            sol.hp -= impaleDmg;
            sol.hitFlash = 0.25;
            sq.charging = false;
            sq.morale = Math.max(0, sq.morale - 8.5);
            sol.x -= Math.cos(sol.facing) * 14;
            sol.y -= Math.sin(sol.facing) * 14;
            st.chargesLeft--;
            state.particles.push({
              x: sol.x, y: sol.y, z: 18, vx: 0, vy: -10, vz: 16,
              size: 5, alpha: 0.95, life: 0, maxLife: 0.35, color: '#ffe07d', kind: 'spark',
            });
            if (sol.hp <= 0) killSoldier(state, sol, sq);
            if (st.chargesLeft % 3 === 1) {
              state.particles.push({
                x: st.x, y: st.y, z: 28, vx: 0, vy: -12, vz: 12,
                size: 11, alpha: 1, life: 0, maxLife: 1.15, color: '#ffcf6b', kind: 'text', text: 'IMPALED!',
              });
            }
            break;
          }
        }
      }
    }

    const avgSpd =
      living.reduce((acc, s) => acc + Math.hypot(s.vx, s.vy), 0) / Math.max(1, living.length);
    sq.braced = sq.order === 'hold' && !sq.stats.isMounted && avgSpd < 8;

    if (sq.order === 'move' && distToGoal < 10 && avgSpd < 6) {
      sq.order = 'hold';
    }
  }
}

function stepSeparation(state: SimState, dt: number): void {
  const allLiving: Array<{ sol: SoldierState; r: number; mass: number; side: string; yieldBack: boolean }> = [];
  for (const sq of state.squads) {
    if (sq.exited || sq.aliveCount <= 0) continue;
    for (const sol of sq.soldiers) {
      if (sol.alive) {
        allLiving.push({
          sol,
          r: sq.stats.radius,
          mass: sq.stats.mass,
          side: sq.side,
          yieldBack: sq.order === 'yield',
        });
      }
    }
  }

  const n = allLiving.length;
  const cell = 24;
  const grid = new Map<number, number[]>();
  const key = (cx: number, cy: number) => (cx + 100) * 1000 + (cy + 100);

  for (let i = 0; i < n; i++) {
    const cx = Math.floor(allLiving[i].sol.x / cell);
    const cy = Math.floor(allLiving[i].sol.y / cell);
    const k = key(cx, cy);
    const arr = grid.get(k);
    if (arr) arr.push(i);
    else grid.set(k, [i]);
  }

  for (let i = 0; i < n; i++) {
    const a = allLiving[i];
    const cx = Math.floor(a.sol.x / cell);
    const cy = Math.floor(a.sol.y / cell);

    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const bucket = grid.get(key(cx + ox, cy + oy));
        if (!bucket) continue;
        for (let bi = 0; bi < bucket.length; bi++) {
          const j = bucket[bi];
          if (j <= i) continue;
          const b = allLiving[j];
          const minD = (a.r + b.r) * (a.side === b.side ? 0.94 : 1.02);
          const dx = b.sol.x - a.sol.x;
          const dy = b.sol.y - a.sol.y;
          const d2 = dx * dx + dy * dy;
          if (d2 >= minD * minD) continue;
          const d = Math.sqrt(d2) || 0.01;
          const overlap = minD - d;
          const nx = dx / d;
          const ny = dy / d;
          const totalMass = a.mass + b.mass;
          const aShare = (b.mass / totalMass) * (a.yieldBack ? 1.45 : 1.0);
          const bShare = (a.mass / totalMass) * (b.yieldBack ? 1.45 : 1.0);
          const push = Math.min(overlap * 0.55, 42 * dt);
          a.sol.x -= nx * push * aShare;
          a.sol.y -= ny * push * aShare;
          b.sol.x += nx * push * bShare;
          b.sol.y += ny * push * bShare;
        }
      }
    }
  }
}

function updateCentroids(state: SimState): void {
  for (const sq of state.squads) {
    let sx = 0;
    let sy = 0;
    let alive = 0;
    for (const sol of sq.soldiers) {
      if (sol.alive) {
        sx += sol.x;
        sy += sol.y;
        alive++;
      }
    }
    sq.aliveCount = alive;
    if (alive > 0) {
      sq.x = sx / alive;
      sq.y = sy / alive;
    }
  }
}

function stepRanged(state: SimState, dt: number): void {
  for (const sq of state.squads) {
    if (sq.stats.range <= 0 || sq.ammo <= 0 || sq.routing || sq.exited || sq.aliveCount <= 0) continue;
    sq.reloadTimer -= dt;
    if (sq.reloadTimer > 0) continue;

    let target: SquadState | null = null;
    if (sq.targetSquadId) {
      const explicit = state.squads.find((s) => s.id === sq.targetSquadId && s.aliveCount > 0 && !s.exited);
      if (explicit && Math.hypot(explicit.x - sq.x, explicit.y - sq.y) <= sq.stats.range) {
        target = explicit;
      }
    }
    if (!target) {
      let bestD = sq.stats.range;
      for (const foe of state.squads) {
        if (foe.side === sq.side || foe.aliveCount <= 0 || foe.exited || foe.routing) continue;
        const d = Math.hypot(foe.x - sq.x, foe.y - sq.y);
        if (d < bestD && d > 30) {
          bestD = d;
          target = foe;
        }
      }
    }
    if (!target) continue;

    sq.ammo--;
    sq.reloadTimer = sq.stats.reloadTime * (1.05 + seededRand(state.tick + sq.x) * 0.25);
    const livingShooters = sq.soldiers.filter((s) => s.alive);
    const livingTargets = target.soldiers.filter((s) => s.alive);
    if (livingTargets.length === 0) continue;

    const kind: Projectile['kind'] = sq.stats.projectileKind ?? (sq.def.spriteKey === 'c-slg' ? 'stone' : 'javelin');
    const maxVolley = Math.min(livingShooters.length, kind === 'arrow' ? 10 : 7);
    for (let i = 0; i < maxVolley; i++) {
      const sh = livingShooters[(i + state.tick) % livingShooters.length];
      const tg = livingTargets[(i * 3 + state.tick) % livingTargets.length];
      sh.lungeTimer = 0.2;
      sh.facing = Math.atan2(tg.y - sh.y, tg.x - sh.x);
      const spread = kind === 'stone' ? 16 : 20;
      const tx = tg.x + (seededRand(nextProjectileId * 1.7) - 0.5) * spread;
      const ty = tg.y + (seededRand(nextProjectileId * 2.9) - 0.5) * spread;
      const dist = Math.hypot(tx - sh.x, ty - sh.y);
      state.projectiles.push({
        id: nextProjectileId++,
        side: sq.side,
        kind,
        x: sh.x,
        y: sh.y,
        z: 18,
        startX: sh.x,
        startY: sh.y,
        targetX: tx,
        targetY: ty,
        t: 0,
        duration: clamp(dist / (kind === 'arrow' ? 265 : kind === 'stone' ? 240 : 200), 0.38, 1.25),
        arcHeight: clamp(dist * (kind === 'arrow' ? 0.34 : 0.25), 20, kind === 'arrow' ? 92 : 62),
        damage: sq.stats.missileDamage * (kind === 'arrow' ? 0.74 : 0.65),
        targetSquadId: target.id,
      });
    }
    if (sq.side === 'player') state.audioEvents.push(kind === 'arrow' ? 'arrow' : 'sling');
  }
}

function stepProjectiles(state: SimState, dt: number): void {
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const p = state.projectiles[i];
    p.t += dt / p.duration;
    if (p.t < 1) {
      p.x = p.startX + (p.targetX - p.startX) * p.t;
      p.y = p.startY + (p.targetY - p.startY) * p.t;
      p.z = 16 * (1 - p.t) + Math.sin(p.t * Math.PI) * p.arcHeight;
      continue;
    }

    let hit = false;
    for (const sq of state.squads) {
      if (sq.side === p.side || sq.aliveCount <= 0 || sq.exited) continue;
      if (Math.hypot(sq.x - p.targetX, sq.y - p.targetY) > 120) continue;
      for (const sol of sq.soldiers) {
        if (!sol.alive) continue;
        if (Math.hypot(sol.x - p.targetX, sol.y - p.targetY) <= sq.stats.radius + 7) {
          const inAng = Math.atan2(p.startY - sol.y, p.startX - sol.x);
          const frontal = angleDiff(sol.facing, inAng) < Math.PI * 0.45;
          const shieldMit = frontal && sq.stats.missileBlock ? 1 - sq.stats.missileBlock : 1;
          const armorMit = Math.max(0.26, 1 - sq.stats.armor * (frontal ? 0.062 : 0.028));
          const dmg = p.damage * armorMit * shieldMit * (0.85 + seededRand(p.id) * 0.3);
          sol.hp -= dmg;
          sol.hitFlash = 0.16;
          sq.morale = Math.max(0, sq.morale - (frontal ? 0.12 : 0.32));
          if (sol.hp <= 0) {
            killSoldier(state, sol, sq);
          }
          hit = true;
          break;
        }
      }
      if (hit) break;
    }

    state.particles.push({
      x: p.targetX,
      y: p.targetY,
      z: 2,
      vx: 0,
      vy: 0,
      vz: 10,
      size: hit ? 4 : 5,
      alpha: 0.55,
      life: 0,
      maxLife: 0.32,
      color: hit ? '#ffe6a3' : '#ccb481',
      kind: hit ? 'spark' : 'dust',
    });
    state.projectiles.splice(i, 1);
  }
}

function stepMelee(state: SimState, dt: number): void {
  const playerSquads = state.squads.filter((s) => s.side === 'player' && s.aliveCount > 0 && !s.exited);
  const enemySquads = state.squads.filter((s) => s.side === 'enemy' && s.aliveCount > 0 && !s.exited);
  let clashesThisTick = 0;

  for (const ps of playerSquads) {
    for (const es of enemySquads) {
      const approxR = (ps.lineWidth + es.lineWidth) * 0.55 + 68;
      if (Math.hypot(ps.x - es.x, ps.y - es.y) > approxR) continue;

      let pairEngaged = false;
      const reach = ps.stats.radius + es.stats.radius + 9;
      const reach2 = reach * reach;

      for (const a of ps.soldiers) {
        if (!a.alive) continue;
        for (const b of es.soldiers) {
          if (!b.alive) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          if (dx * dx + dy * dy > reach2) continue;
          pairEngaged = true;

          if (a.attackCd <= 0 && !ps.routing) {
            performStrike(state, ps, a, es, b);
            clashesThisTick++;
          }
          if (b.alive && b.attackCd <= 0 && !es.routing) {
            performStrike(state, es, b, ps, a);
            clashesThisTick++;
          }
        }
      }

      if (pairEngaged) {
        if (!ps.engagedIds.includes(es.id)) ps.engagedIds.push(es.id);
        if (!es.engagedIds.includes(ps.id)) es.engagedIds.push(ps.id);
        ps.engaged = true;
        es.engaged = true;

        markDirectionalThreat(es, ps);
        markDirectionalThreat(ps, es);
      }
    }
  }

  for (const sq of state.squads) {
    if (sq.engaged) sq.engagedTimer += dt;
    if (!sq.engaged || sq.engagedIds.length < 2) continue;
    const angles: number[] = [];
    for (const eid of sq.engagedIds) {
      const other = state.squads.find((s) => s.id === eid);
      if (other) angles.push(Math.atan2(other.y - sq.y, other.x - sq.x));
    }
    let maxSpan = 0;
    for (let i = 0; i < angles.length; i++) {
      for (let j = i + 1; j < angles.length; j++) {
        maxSpan = Math.max(maxSpan, angleDiff(angles[i], angles[j]));
      }
    }
    if (sq.rearHit || maxSpan > Math.PI * 0.64 || sq.engagedIds.length >= 3) {
      sq.surrounded = true;
      sq.morale = Math.max(0, sq.morale - 5.2 * dt);
    }
  }

  if (clashesThisTick > 0 && state.tick % 9 === 0) {
    state.audioEvents.push('clash');
  }
}

function markDirectionalThreat(defender: SquadState, attacker: SquadState): void {
  const ang = Math.atan2(attacker.y - defender.y, attacker.x - defender.x);
  const rel = angleDiff(defender.facing, ang);
  if (rel > Math.PI * 0.62) {
    defender.rearHit = true;
    defender.flanked = true;
  } else if (rel > Math.PI * 0.3) {
    defender.flanked = true;
  }
}

function performStrike(
  state: SimState,
  attSq: SquadState,
  att: SoldierState,
  defSq: SquadState,
  def: SoldierState,
): void {
  // Deliberate, readable AoE2-paced melee swings (~1.75–2.25s between strikes per soldier)
  att.attackCd = 1.65 + seededRand(att.id + state.tick) * 0.6;
  att.lungeTimer = 0.24;
  att.facing = Math.atan2(def.y - att.y, def.x - att.x);

  const strikeAng = Math.atan2(att.y - def.y, att.x - def.x);
  const rel = angleDiff(defSq.facing, strikeAng);

  // Directional physics — HUGE reward for true flanking & double envelopment!
  let dirDmg = 1.0;
  let dirMorale = 1.0;
  if (defSq.routing) {
    dirDmg = 1.9;
    dirMorale = 0.5;
  } else if (rel > Math.PI * 0.62) {
    dirDmg = 2.45;
    dirMorale = 3.4;
  } else if (rel > Math.PI * 0.3) {
    dirDmg = 1.68;
    dirMorale = 2.15;
  }

  let charge = attSq.charging ? attSq.stats.chargeBonus : 0;
  if (charge > 0 && defSq.braced && rel < Math.PI * 0.35) {
    charge *= 0.25;
  }

  const antiCav = defSq.stats.isMounted && rel < Math.PI * 0.4 ? attSq.stats.antiCavBonus : 1.0;
  const elevDiff = getElevation(state.battle, att.x, att.y) - getElevation(state.battle, def.x, def.y);
  const elevMult = clamp(1 + elevDiff * 0.012, 0.88, 1.18);
  const fatigueMult = 0.72 + 0.28 * (attSq.stamina / 100);

  // Historical Momentum rewards playing like Hannibal with sharper discipline & combat edge (up to +26% at 5/5 beats!)
  const momentumMult = attSq.side === 'player' ? 1 + (state.momentumBonus / 25) * 0.34 : 1;

  // Surrounded deep columns packed too tightly to swing a sword effectively!
  const crampMult = attSq.surrounded ? 0.52 : attSq.flanked ? 0.82 : 1.0;

  // Yielding infantry fight in tight defensive shield screen, buying crucial time for the wings!
  const yieldDefMult = defSq.order === 'yield' && rel < Math.PI * 0.45 ? 0.54 : 1.0;
  const yieldAttMult = attSq.order === 'yield' ? 0.68 : 1.0;

  // Phocian stone wall cover bonus when braced at the Middle Gate
  const wall = state.battle.stoneWall;
  const wallDefMult = wall && rel < Math.PI * 0.45 && Math.abs(def.x - wall.x) < 58 && def.y >= wall.y1 && def.y <= wall.y2 ? 0.8 : 1.0;

  // Agincourt mallet bonus: nimble unarmored fighters tear into exhausted armored knights in mud!
  const malletMult = attSq.stats.armor < 4 && defSq.inMud && defSq.stats.armor >= 7 && defSq.stamina < 65 ? 1.52 : 1.0;

  const effectiveArmor = defSq.stats.armor * (rel > Math.PI * 0.62 ? 0.35 : rel > Math.PI * 0.3 ? 0.68 : 1.0);
  const raw =
    (attSq.stats.attack + charge * 0.55) *
    dirDmg *
    antiCav *
    elevMult *
    fatigueMult *
    momentumMult *
    crampMult *
    yieldAttMult *
    malletMult;
  const mitigated = Math.max(1.5, (raw - effectiveArmor * 0.76) * 0.34 * yieldDefMult * wallDefMult);
  const finalDmg = mitigated * (0.84 + seededRand(att.id * 3 + def.id + state.tick) * 0.32);

  def.hp -= finalDmg;
  def.hitFlash = 0.14;

  // Normalized per-hit morale shock scaled inversely by squad size so large 24-man squads don't insta-rout
  const sizeNorm = 10 / Math.max(8, defSq.initialCount);
  const baseShock = (0.085 + (charge > 0 ? 0.18 : 0)) * sizeNorm * dirMorale;
  const defMit = (defSq.rallyBoostTimer > 0 ? 0.45 : 1.0) * (defSq.order === 'yield' && rel < Math.PI * 0.45 ? 0.58 : 1.0);
  defSq.morale = Math.max(0, defSq.morale - baseShock * defMit);

  if (seededRand(state.tick + att.id * 5) > 0.6) {
    state.particles.push({
      x: (att.x + def.x) * 0.5,
      y: (att.y + def.y) * 0.5,
      z: 16,
      vx: (seededRand(att.id + state.tick) - 0.5) * 40,
      vy: (seededRand(def.id + state.tick) - 0.5) * 30,
      vz: 24 + seededRand(state.tick) * 20,
      size: charge > 6 ? 4.5 : 2.8,
      alpha: 0.95,
      life: 0,
      maxLife: 0.24,
      color: charge > 6 ? '#ffd875' : '#fff5d6',
      kind: 'spark',
    });
  }

  if (def.hp <= 0) {
    attSq.kills++;
    killSoldier(state, def, defSq);
    const killShock = (11.5 / Math.max(6, defSq.initialCount)) * dirMorale * (defSq.order === 'yield' ? 0.7 : 1.0);
    defSq.morale = Math.max(0, defSq.morale - killShock);
  }
}

function killSoldier(state: SimState, sol: SoldierState, sq: SquadState): void {
  if (!sol.alive) return;
  sol.alive = false;
  sol.hp = 0;
  sol.deathTime = state.time;
  state.particles.push({
    x: sol.x,
    y: sol.y,
    z: 6,
    vx: (seededRand(sol.id) - 0.5) * 16,
    vy: (seededRand(sol.id + 4) - 0.5) * 12,
    vz: 6,
    size: 7,
    alpha: 0.5,
    life: 0,
    maxLife: 0.55,
    color: '#c9b07e',
    kind: 'dust',
  });
  if (sq.def.archetype === 'commander') {
    const rem = sq.soldiers.filter((s) => s.alive).length;
    if (rem === 0) {
      state.logs.push({
        time: state.time,
        text: `${sq.def.name} has fallen on the field!`,
        kind: sq.side === 'enemy' ? 'good' : 'warn',
      });
      for (const ally of state.squads) {
        if (ally.side === sq.side && !ally.routing && ally.aliveCount > 0) {
          ally.morale = Math.max(0, ally.morale - 18);
        }
      }
    }
  }
}

function stepMoraleAndStamina(state: SimState, dt: number): void {
  for (const sq of state.squads) {
    if (sq.aliveCount <= 0 || sq.exited) continue;

    const heavyMudDrain = sq.inMud && (sq.stats.isMounted || sq.stats.armor >= 7) ? 2.15 : 1.0;
    if (sq.engaged) {
      sq.stamina = Math.max(0, sq.stamina - (sq.order === 'yield' ? 0.8 : 1.35) * heavyMudDrain * dt);
    } else if (sq.charging) {
      sq.stamina = Math.max(0, sq.stamina - 2.3 * heavyMudDrain * dt);
    } else {
      const moving = Math.hypot(sq.targetX - sq.x, sq.targetY - sq.y) > 18;
      if (moving && heavyMudDrain > 1) {
        sq.stamina = Math.max(0, sq.stamina - 2.05 * dt);
      } else {
        sq.stamina = clamp(sq.stamina + (moving ? -0.25 : 2.9) * dt, 0, 100);
      }
    }

    if (sq.routing) {
      if (!sq.shattered && sq.aliveCount >= Math.max(4, Math.ceil(sq.initialCount * 0.35))) {
        const threat = state.squads.some(
          (f) => f.side !== sq.side && !f.routing && f.aliveCount > 0 && Math.hypot(f.x - sq.x, f.y - sq.y) < 160,
        );
        if (!threat) {
          sq.morale += (sq.inCommanderAura ? 5.5 : 2.8) * dt;
          if (sq.morale >= sq.stats.moraleMax * 0.44) {
            sq.routing = false;
            sq.order = 'hold';
            sq.targetX = sq.x;
            sq.targetY = sq.y;
            state.logs.push({
              time: state.time,
              text: `${sq.def.name} has rallied and rejoined the fight!`,
              kind: sq.side === 'player' ? 'good' : 'info',
            });
          }
        }
      }
      continue;
    }

    let delta = 0;
    if (sq.inCommanderAura) delta += 1.65;
    if (sq.rallyBoostTimer > 0) delta += 2.6;
    if (sq.flanked && !sq.surrounded) delta -= 1.15;
    if (sq.rearHit) delta -= 3.8;
    if (sq.side === 'player') delta += (state.momentumBonus / 25) * 1.15;

    const ratio = sq.aliveCount / Math.max(1, sq.initialCount);
    if (ratio < 0.45) delta -= (0.45 - ratio) * 5.2;

    if (!sq.engaged && ratio >= 0.35) delta += 2.2;

    const routingNearby = state.squads.filter(
      (a) => a.side === sq.side && a.id !== sq.id && a.routing && !a.exited && Math.hypot(a.x - sq.x, a.y - sq.y) < 145,
    ).length;
    delta -= routingNearby * 1.1;

    if (sq.side === 'enemy' && state.momentumShare > 62) {
      delta -= (state.momentumShare - 62) * 0.24;
    } else if (sq.side === 'player' && state.momentumShare < 26) {
      delta -= (26 - state.momentumShare) * 0.14;
    }

    sq.morale = clamp(sq.morale + delta * dt, 0, sq.stats.moraleMax);

    if (sq.morale <= 8 || ratio <= 0.18) {
      sq.routing = true;
      sq.charging = false;
      if (ratio <= 0.3 || sq.surrounded) sq.shattered = true;
      state.audioEvents.push(sq.side === 'enemy' ? 'rout_enemy' : 'rout_player');
      state.logs.push({
        time: state.time,
        text:
          sq.side === 'enemy'
            ? `${sq.def.name} breaks and routs!`
            : `${sq.def.name} is wavering and routing!`,
        kind: sq.side === 'enemy' ? 'good' : 'warn',
      });
      state.particles.push({
        x: sq.x,
        y: sq.y,
        z: 34,
        vx: 0,
        vy: -12,
        vz: 12,
        size: 12,
        alpha: 1,
        life: 0,
        maxLife: 1.5,
        color: sq.side === 'enemy' ? '#ffe07d' : '#ff8c80',
        kind: 'text',
        text: sq.side === 'enemy' ? 'BROKEN!' : 'ROUTING!',
      });
    }
  }
}

function stepParticles(state: SimState, dt: number): void {
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.life += dt;
    if (p.life >= p.maxLife) {
      state.particles.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z = Math.max(0, p.z + p.vz * dt);
    if (p.kind === 'spark') p.vz -= 90 * dt;
    if (p.kind === 'dust') p.size += 8 * dt;
    if (p.kind === 'ring') p.size += 210 * dt;
  }
}

function updateMomentumShare(state: SimState): void {
  let pPower = 0;
  let ePower = 0;
  for (const sq of state.squads) {
    if (sq.exited || sq.aliveCount <= 0) continue;
    const moraleFactor = sq.routing ? 0.1 : 0.45 + 0.55 * (sq.morale / sq.stats.moraleMax);
    const weight = sq.stats.isMounted ? 1.55 : (sq.def.archetype === 'heavy_inf' || sq.def.archetype === 'phalanx') ? 1.3 : 1.0;
    const val = sq.aliveCount * weight * moraleFactor * (sq.surrounded ? 0.58 : 1.0);
    if (sq.side === 'player') pPower += val;
    else ePower += val;
  }
  const tacticalShare = pPower + ePower > 0 ? (pPower / (pPower + ePower)) * 100 : 50;
  const target = clamp(tacticalShare + state.momentumBonus * 0.85, 2, 98);
  state.momentumShare = state.momentumShare * 0.86 + target * 0.14;
}

function checkVictory(state: SimState): void {
  if (state.time < 5) return;
  let pStand = 0;
  let pInit = 0;
  let eStand = 0;
  let eInit = 0;
  let pSquadsLeft = 0;
  let eSquadsLeft = 0;

  for (const sq of state.squads) {
    if (sq.side === 'player') {
      pInit += sq.initialCount;
      if (!sq.routing && !sq.exited && sq.aliveCount > 0) {
        pStand += sq.aliveCount;
        if (sq.def.archetype !== 'skirmisher') pSquadsLeft++;
      }
    } else {
      eInit += sq.initialCount;
      if (!sq.routing && !sq.exited && sq.aliveCount > 0) {
        eStand += sq.aliveCount;
        if (sq.def.archetype !== 'skirmisher') eSquadsLeft++;
      }
    }
  }

  if (state.battle.holdDuration && state.time >= state.battle.holdDuration && pStand / Math.max(1, pInit) > 0.22 && pSquadsLeft > 0) {
    finalizeOutcome(state, 'player', false, true);
    return;
  }
  if (eStand / Math.max(1, eInit) <= 0.22 || eSquadsLeft === 0) {
    finalizeOutcome(state, 'player', false, false);
  } else if (pStand / Math.max(1, pInit) <= 0.22 || pSquadsLeft === 0) {
    finalizeOutcome(state, 'enemy', false, false);
  }
}

function finalizeOutcome(state: SimState, winner: 'player' | 'enemy', conceded: boolean, heldTimer = false): void {
  recordReplayFrame(state);
  const echoPct = computeEchoPct(state);
  const beatsHit = state.beats.filter((b) => b.unlocked).length;
  const beatsTotal = state.beats.length;

  let playerAlive = 0, playerTotal = 0, enemyAlive = 0, enemyTotal = 0;
  for (const sq of state.squads) {
    if (sq.side === 'player') {
      playerTotal += sq.initialCount;
      playerAlive += sq.aliveCount;
    } else {
      enemyTotal += sq.initialCount;
      enemyAlive += sq.aliveCount;
    }
  }

  let title: string;
  let subtitle: string;
  const b = state.battle;
  if (winner === 'player') {
    if (heldTimer && b.holdVictoryTitle) {
      title = beatsHit >= 4 ? b.victoryEchoTitle : b.holdVictoryTitle;
      subtitle = b.holdVictorySubtitle ?? b.victorySubtitle;
    } else if (beatsHit >= 4) {
      title = b.victoryEchoTitle;
      subtitle = b.victorySubtitle;
    } else if (beatsHit >= 2) {
      title = b.victoryTitle;
      subtitle = b.victorySubtitle;
    } else {
      title = 'Maverick Victory';
      subtitle = `You defied the textbook and defeated ${b.enemyFaction} your own way! Compare your maneuvers against history below.`;
    }
    state.audioEvents.push('victory');
  } else if (conceded) {
    title = 'Battle Conceded';
    subtitle = `Study how your dispositions compare against ${b.name} (${b.year}).`;
  } else {
    title = b.defeatTitle;
    subtitle = b.defeatSubtitle;
    state.audioEvents.push('defeat');
  }

  state.outcome = {
    winner,
    title,
    subtitle,
    echoPct,
    beatsHit,
    beatsTotal,
    time: state.time,
    playerAlive,
    playerTotal,
    enemyAlive,
    enemyTotal,
    conceded,
    heldTimer,
  };
  state.paused = true;
}
