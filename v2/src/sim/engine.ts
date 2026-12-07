import type {
  BattleDef,
  BattleModifiers,
  BattleMVP,
  DoctrineId,
  FieldOrderId,
  FieldOrderState,
  Formation,
  MedalTier,
  Projectile,
  ReplayFrame,
  SimState,
  SoldierState,
  SquadDef,
  SquadState,
  UnitStats,
  WarbandCardId,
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
import { getWaveConfigForBattle } from '../battles/waves.ts';
import { loadDoctrine } from '../battles/warband.ts';

export const FIXED_DT = 1 / 30;
let nextProjectileId = 1;
let nextBarkId = 1;
let nextEffectId = 1;
let nextDynamicSoldierId = 10000;
let nextDeployedSquadSeq = 1;

function buildFieldOrders(battle: BattleDef): FieldOrderState[] {
  const baseId = battle.id.replace(/_flip$/, '');
  const isFlip = battle.id.endsWith('_flip');

  const sigOrder: FieldOrderState =
    baseId === 'agincourt' || (baseId === 'thermopylae' && isFlip)
      ? {
          id: 'signature',
          name: baseId === 'agincourt' ? 'Loose Volley' : 'Darken the Sun',
          shortName: 'Volley',
          icon: '🏹',
          desc: 'Tap a spot on the field — all living ranged troops loose a synchronized arrow volley there.',
          charges: 2,
          maxCharges: 2,
          cooldown: 0,
          maxCooldown: 16,
          needsTarget: true,
          radius: 135,
        }
      : baseId === 'thermopylae'
        ? {
            id: 'signature',
            name: 'Phalanx Push',
            shortName: 'Shield Push',
            icon: '🛡',
            desc: 'Greek Othismos — hoplites lock bronze shields (-55% frontal dmg for 5.5s) and shove Persians back!',
            charges: 2,
            maxCharges: 2,
            cooldown: 0,
            maxCooldown: 18,
            needsTarget: false,
            radius: 160,
          }
        : {
            id: 'signature',
            name: 'Spring the Trap',
            shortName: 'Flank Signal',
            icon: '⚑',
            desc: 'Tap a flank zone — friendly troops inside surge with +25% speed & +35% flank damage for 5.5s.',
            charges: 2,
            maxCharges: 2,
            cooldown: 0,
            maxCooldown: 16,
            needsTarget: true,
            radius: 175,
          };

  return [
    {
      id: 'charge',
      name: 'Sound the Charge',
      shortName: 'Charge',
      icon: '📯',
      desc: 'Bugle call on your selected wing — +26% speed & +40% impact for 5s.',
      charges: 2,
      maxCharges: 2,
      cooldown: 0,
      maxCooldown: 14,
      needsTarget: false,
      radius: 130,
    },
    sigOrder,
    {
      id: 'rally',
      name: battle.rallyName,
      shortName: 'Rally',
      icon: '👑',
      desc: `${battle.playerCommander} steadies nearby troops, restoring morale & stamina.`,
      charges: 2,
      maxCharges: 2,
      cooldown: 0,
      maxCooldown: 22,
      needsTarget: false,
      radius: 320,
    },
  ];
}

export const DEFAULT_MODIFIERS: BattleModifiers = {
  flipped: false,
  noPause: false,
  fogOfWar: false,
};

/** Single source of truth for Fog of War visibility (used by renderer, minimap, and mouse picking) */
export function isSquadVisible(state: SimState, sq: SquadState): boolean {
  if (!state.modifiers.fogOfWar || sq.side === 'player') return true;
  if (sq.engaged) return true;
  for (const p of state.squads) {
    if (p.side !== 'player' || p.aliveCount <= 0 || p.exited) continue;
    const visionR = p.def.archetype === 'commander' ? 390 : p.stats.isMounted ? 350 : 300;
    if (Math.hypot(p.x - sq.x, p.y - sq.y) <= visionR) return true;
  }
  return false;
}

export function pushBark(state: SimState, sq: SquadState, text: string, ttl = 2.1): void {
  const lastTs = state.flags[`bark_${sq.id}`] ?? -99;
  if (state.time - lastTs < 3.6) return;
  if (state.barks.length >= 3) state.barks.shift();
  state.flags[`bark_${sq.id}`] = state.time;
  state.barks.push({
    id: nextBarkId++,
    squadId: sq.id,
    side: sq.side,
    text,
    age: 0,
    maxLife: ttl,
  });
}

function recordChronicle(state: SimState, icon: string, text: string): void {
  if (state.chronicle.length >= 16) return;
  state.chronicle.push({ time: state.time, icon, text });
}

function pickAttackBark(battle: BattleDef, sq: SquadState): string {
  const f = battle.playerFaction.toLowerCase();
  if (sq.stats.isMounted) return f.includes('france') ? 'Montjoie! Charge!' : 'Ride them down!';
  if (f.includes('greek')) return 'Molon Labe!';
  if (f.includes('england')) return 'For King Henry!';
  if (f.includes('rome')) return 'Advance the Eagles!';
  if (f.includes('persia')) return 'For the Great King!';
  return 'For Carthage!';
}

/** Simple deterministic pseudo-random generator for reproducible micro-variation */
function seededRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function applyDoctrineToStats(archetype: SquadDef['archetype'], stats: UnitStats, side: 'player' | 'enemy', doctrineId: DoctrineId): UnitStats {
  if (side !== 'player') return stats;
  const out = { ...stats };
  if (doctrineId === 'iron_wall' && (archetype === 'heavy_inf' || archetype === 'light_inf' || archetype === 'phalanx' || archetype === 'commander')) {
    out.maxHp = Math.round(out.maxHp * 1.18);
  } else if (doctrineId === 'flank_master' && (archetype === 'heavy_cav' || archetype === 'light_cav')) {
    out.speed = Math.round(out.speed * 1.18);
    out.chargeBonus = Math.round(out.chargeBonus * 1.25);
  } else if (doctrineId === 'eagle_eye' && (archetype === 'archer' || archetype === 'skirmisher')) {
    out.missileDamage = Math.round(out.missileDamage * 1.18 * 10) / 10;
    out.range = Math.round(out.range * 1.15);
  }
  return out;
}

function buildSquadStateFromDef(battle: BattleDef, def: SquadDef, doctrineId: DoctrineId): SquadState {
  const baseStats = resolveStats(def.archetype, def.statsOverride);
  const stats = applyDoctrineToStats(def.archetype, baseStats, def.side, doctrineId);
  const lw = defaultLineWidth(def.count, def.formation, stats, def.widthScale ?? 1);
  const slots = computeFormationSlots(def.count, def.x, def.y, def.facing, def.formation, stats, lw);

  const soldiers: SoldierState[] = slots.map((pt, i) => {
    const sid = nextDynamicSoldierId++;
    return {
      id: sid,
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
      attackCd: seededRand(sid) * 0.7,
      lungeTimer: 0,
      hitFlash: 0,
      recoilX: 0,
      recoilY: 0,
      stridePhase: seededRand(sid * 3.1) * Math.PI * 2,
      targetSoldierId: null,
    };
  });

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
    flanksLanded: 0,
    routsCaused: 0,
    yieldTimer: 0,
    engagedTimer: 0,
    soldiers,
    reloadTimer: 0.7 + seededRand(def.x + def.y) * 0.6,
    rallyBoostTimer: 0,
    chargeOrderTimer: 0,
    shieldWallTimer: 0,
    startX: def.x,
    startY: def.y,
  };
}

export function createSimState(
  battle: BattleDef,
  modifiers: Partial<BattleModifiers> = {},
  doctrineOverride?: DoctrineId,
): SimState {
  nextDeployedSquadSeq = 1;
  const resolvedMods: BattleModifiers = {
    flipped: Boolean(modifiers.flipped),
    noPause: Boolean(modifiers.noPause),
    fogOfWar: Boolean(modifiers.fogOfWar),
  };

  const doctrineId = doctrineOverride ?? loadDoctrine();
  const waveConfig = getWaveConfigForBattle(battle);
  const startGold = Math.min(
    waveConfig.maxGold,
    waveConfig.startingGold + (doctrineId === 'war_chest' ? 2 : 0),
  );

  // Wave / Clash mode starts with your iconic Commander standing ready on the battlefield!
  const commanderSquad = buildSquadStateFromDef(battle, waveConfig.commanderSquad, doctrineId);
  const squads: SquadState[] = [commanderSquad];
  const totalWaveEnemiesInit = waveConfig.waves.reduce(
    (sum, w) => sum + w.enemies.reduce((s, e) => s + e.count, 0),
    0,
  );

  const state: SimState = {
    battle,
    baseBattleId: battle.id.replace(/_flip$/, ''),
    modifiers: resolvedMods,
    scouting: true,
    time: 0,
    paused: true,
    speed: 1,
    tick: 0,
    squads,
    stakes: [],
    projectiles: [],
    particles: [],
    slashes: [],
    barks: [],
    chronicle: [],
    alerts: [],
    fieldOrders: buildFieldOrders(battle),
    fieldEffects: [],
    liveStars: 0,
    pendingStarPopup: null,
    progressPct: 0,
    heartbeatActive: false,
    logs: [
      { time: 0, text: `${battle.name} (${battle.year}) — ${waveConfig.goalLine}`, kind: 'info' },
      { time: 0, text: `Tap a card below & tap the green zone to deploy troops beside ${battle.playerCommander}!`, kind: 'info' },
    ],
    beats: battle.beats.map((def) => ({
      def,
      unlocked: false,
      unlockedAt: null,
      progress: 0,
    })),
    momentumBonus: 0,
    momentumShare: 50,
    rallyCooldown: 0,
    rallyMaxCooldown: 28,
    replay: [],
    lastReplayTime: -10,
    outcome: null,
    pendingDefeatTimer: null,
    pendingDefeatReason: null,
    slowMoTimer: 0,
    slowMoScale: 0.35,
    aiPhase: 0,
    pendingBeatToast: null,
    cameraShake: 0,
    audioEvents: [],
    orderFeedbacks: [],
    flags: {},
    waveMode: true,
    waveConfig,
    doctrineId,
    gold: startGold,
    maxGold: waveConfig.maxGold,
    goldRate: waveConfig.goldPerSec,
    maxPlayerSquads: waveConfig.maxPlayerSquads,
    waveIndex: 0,
    waveTotal: waveConfig.waves.length,
    wavePhase: 'deploy',
    waveTimer: 0,
    totalWaveEnemiesInit,
    totalWaveEnemiesDefeated: 0,
    tacticalSlowMoTimer: 0,
  };

  recordReplayFrame(state);
  return state;
}

export function getLivingPlayerSquadCount(state: SimState): number {
  let c = 0;
  for (const sq of state.squads) {
    if (sq.side === 'player' && sq.aliveCount > 0 && !sq.exited && !sq.routing) {
      c++;
    }
  }
  return c;
}

export function isInsideDeployZone(state: SimState, wx: number, wy: number): boolean {
  const dz = state.waveConfig.deployZone;
  return wx >= dz.minX - 24 && wx <= dz.maxX + 24 && wy >= dz.minY - 24 && wy <= dz.maxY + 24;
}

export function clampToDeployZone(state: SimState, wx: number, wy: number): { x: number; y: number } {
  const dz = state.waveConfig.deployZone;
  const x = clamp(wx, dz.minX, dz.maxX);
  const y = clamp(wy, dz.minY, dz.maxY);
  return clampWalkable(state.battle, x, y, 28);
}

export function startNextWave(state: SimState): boolean {
  if (!state.waveMode || state.outcome) return false;
  if (state.wavePhase === 'fighting') return false;
  const wave = state.waveConfig.waves[state.waveIndex];
  if (!wave) return false;

  state.scouting = false;
  state.paused = false;
  state.wavePhase = 'fighting';
  state.waveTimer = 0;
  state.flags[`waveStart_${state.waveIndex}`] = state.time;

  // Spawn this wave's enemy squads with clean entry puffs!
  for (const edef of wave.enemies) {
    const pt = clampWalkable(state.battle, edef.x, edef.y, 28);
    const sq = buildSquadStateFromDef(
      state.battle,
      { ...edef, x: pt.x, y: pt.y },
      state.doctrineId,
    );
    state.squads.push(sq);
    state.particles.push({
      x: sq.x,
      y: sq.y,
      z: 4,
      vx: 0,
      vy: 0,
      vz: 0,
      size: 24,
      alpha: 0.72,
      life: 0,
      maxLife: 0.75,
      color: '#ff6c5e',
      kind: 'ring',
    });
  }

  updateEnemyAI(state, FIXED_DT);
  state.audioEvents.push(state.waveIndex === 0 ? 'charge' : 'rally');
  state.cameraShake = Math.max(state.cameraShake, 3.0);
  state.logs.push({
    time: state.time,
    text: `⚔ WAVE ${wave.waveNumber}/${state.waveTotal}: ${wave.title} — ${wave.subtitle}`,
    kind: 'warn',
  });
  recordChronicle(state, '⚔', `Wave ${wave.waveNumber}: ${wave.title}`);
  return true;
}

export function deployWarbandCard(
  state: SimState,
  cardId: WarbandCardId,
  wx?: number,
  wy?: number,
): { ok: boolean; reason?: string; squadId?: string } {
  if (state.outcome) return { ok: false, reason: 'Battle ended' };
  const card = state.waveConfig.deck.find((c) => c.id === cardId);
  if (!card) return { ok: false, reason: 'Card not found' };
  if (state.gold + 0.001 < card.cost) {
    return { ok: false, reason: `Need ${card.cost} Gold` };
  }

  // Troop Deployment Card (Infantry / Ranged / Cavalry)
  if (card.kind === 'squad' && card.archetype && card.spriteKey && card.count) {
    if (getLivingPlayerSquadCount(state) >= state.maxPlayerSquads) {
      return { ok: false, reason: `Max ${state.maxPlayerSquads} squads on field` };
    }
    const dz = state.waveConfig.deployZone;
    const rawX = wx ?? (dz.minX + dz.maxX) * 0.5;
    const rawY = wy ?? (dz.minY + dz.maxY) * 0.5;
    const pt = clampToDeployZone(state, rawX, rawY);

    state.gold = Math.max(0, state.gold - card.cost);
    const id = `p_dep_${nextDeployedSquadSeq++}`;
    const def: SquadDef = {
      id,
      side: 'player',
      name: card.historicalName,
      shortName: card.historicalName,
      roleDesc: `${card.roleLabel} — ${card.counterTag}`,
      archetype: card.archetype,
      spriteKey: card.spriteKey,
      portraitKey: card.portraitKey,
      count: card.count,
      x: pt.x,
      y: pt.y,
      facing: dz.defaultFacing,
      formation: card.formation ?? 'line',
      statsOverride: card.statsOverride,
    };

    const sq = buildSquadStateFromDef(state.battle, def, state.doctrineId);
    // In active combat, newly deployed units immediately engage nearby threats; in deploy phase, they hold cleanly!
    sq.order = state.wavePhase === 'fighting' && card.archetype !== 'archer' && card.archetype !== 'skirmisher' ? 'attackMove' : 'hold';
    state.squads.push(sq);

    // Satisfying emerald/gold Clash drop VFX + audio!
    state.particles.push({
      x: pt.x,
      y: pt.y,
      z: 4,
      vx: 0,
      vy: 0,
      vz: 0,
      size: 26,
      alpha: 0.92,
      life: 0,
      maxLife: 0.8,
      color: '#7ef29a',
      kind: 'ring',
    });
    state.particles.push({
      x: pt.x,
      y: pt.y,
      z: 36,
      vx: 0,
      vy: -14,
      vz: 14,
      size: 12,
      alpha: 1,
      life: 0,
      maxLife: 1.35,
      color: '#d8ffdf',
      kind: 'text',
      text: `${card.icon} ${card.historicalName.toUpperCase()}!`,
    });
    state.cameraShake = Math.max(state.cameraShake, 1.8);
    state.audioEvents.push(card.id === 'cavalry' ? 'charge' : 'stakes');
    pushBark(state, sq, pickAttackBark(state.battle, sq), 1.9);
    recordChronicle(state, card.icon, `Deployed ${card.historicalName} (${card.cost} Gold)`);
    return { ok: true, squadId: id };
  }

  // Battle Signature Card (Stakes / Pincer Surge / Shield Lock / Volley)
  state.gold = Math.max(0, state.gold - card.cost);
  const sig = card.signatureKind ?? 'pincer';
  const tx = wx ?? state.battle.worldWidth * 0.5;
  const ty = wy ?? state.battle.worldHeight * 0.52;

  if (sig === 'stakes') {
    const pt = clampToDeployZone(state, tx, ty);
    state.stakes.push({
      id: `stake_drop_${nextEffectId++}`,
      squadId: 'p_cmd',
      side: 'player',
      x: pt.x,
      y: pt.y,
      facing: state.waveConfig.deployZone.defaultFacing,
      width: 132,
      chargesLeft: 18,
    });
    state.audioEvents.push('stakes');
    state.cameraShake = Math.max(state.cameraShake, 2.2);
    state.particles.push({
      x: pt.x,
      y: pt.y,
      z: 30,
      vx: 0,
      vy: -12,
      vz: 12,
      size: 12,
      alpha: 1,
      life: 0,
      maxLife: 1.4,
      color: '#f7d894',
      kind: 'text',
      text: '🪵 STAKES PLANTED!',
    });
    state.logs.push({ time: state.time, text: '🪵 Sharpened oak stakes hammered into the mud — deadly to French cavalry!', kind: 'good' });
    recordChronicle(state, '🪵', 'Planted defensive oak stakes');
    return { ok: true };
  }

  if (sig === 'phalanx') {
    let buffed = 0;
    for (const sq of state.squads) {
      if (sq.side !== 'player' || sq.routing || sq.aliveCount <= 0 || sq.exited) continue;
      if (sq.def.archetype === 'phalanx' || sq.def.archetype === 'heavy_inf' || sq.def.archetype === 'commander') {
        sq.shieldWallTimer = 6.0;
        sq.morale = Math.min(sq.stats.moraleMax, sq.morale + 28);
        sq.stamina = Math.min(100, sq.stamina + 25);
        for (const sol of sq.soldiers) {
          if (sol.alive) sol.hp = Math.min(sol.maxHp, sol.hp + sol.maxHp * 0.16);
        }
        buffed++;
        for (const foe of state.squads) {
          if (foe.side !== 'enemy' || foe.aliveCount <= 0 || foe.exited) continue;
          const d = Math.hypot(foe.x - sq.x, foe.y - sq.y);
          if (d < 95) {
            const nx = (foe.x - sq.x) / (d || 1);
            const ny = (foe.y - sq.y) / (d || 1);
            foe.morale = Math.max(0, foe.morale - 16);
            for (const fsol of foe.soldiers) {
              if (!fsol.alive) continue;
              const pushed = clampToPlayable(state, fsol.x + nx * 24, fsol.y + ny * 24);
              fsol.x = pushed.x;
              fsol.y = pushed.y;
            }
          }
        }
      }
    }
    const cmd = state.squads.find((s) => s.side === 'player' && s.def.archetype === 'commander');
    if (cmd) {
      state.fieldEffects.push({ id: nextEffectId++, kind: 'shield_wall', x: cmd.x, y: cmd.y, radius: 210, age: 0, duration: 2.2 });
      pushBark(state, cmd, 'LOCK SHIELDS — PUSH!', 2.4);
    }
    state.audioEvents.push('rally');
    state.cameraShake = Math.max(state.cameraShake, 3.8);
    state.logs.push({ time: state.time, text: `🛡 SHIELD LOCK! ${buffed} Greek units brace (-55% dmg) and shove Persians back!`, kind: 'good' });
    recordChronicle(state, '🛡', 'Triggered Spartan Shield Lock');
    return { ok: true };
  }

  // Default / Cannae: Pincer Surge!
  let boosted = 0;
  for (const sq of state.squads) {
    if (sq.side !== 'player' || sq.routing || sq.aliveCount <= 0 || sq.exited) continue;
    if (Math.hypot(sq.x - tx, sq.y - ty) <= (card.radius ?? 190) + 95) {
      sq.chargeOrderTimer = 6.5;
      sq.morale = Math.min(sq.stats.moraleMax, sq.morale + 25);
      sq.stamina = Math.min(100, sq.stamina + 30);
      for (const sol of sq.soldiers) {
        if (sol.alive) sol.hp = Math.min(sol.maxHp, sol.hp + sol.maxHp * 0.14);
      }
      boosted++;
      if (boosted === 1) pushBark(state, sq, 'CLOSE THE JAWS!', 2.2);
    }
  }
  state.fieldEffects.push({
    id: nextEffectId++,
    kind: 'spring_trap',
    x: tx,
    y: ty,
    radius: card.radius ?? 190,
    age: 0,
    duration: 2.0,
  });
  state.audioEvents.push('rally');
  state.cameraShake = Math.max(state.cameraShake, 2.8);
  state.logs.push({ time: state.time, text: `⚑ PINCER SURGE! ${boosted} squad${boosted === 1 ? '' : 's'} surge with +40% flank power!`, kind: 'good' });
  recordChronicle(state, '⚑', `Pincer Surge boosted ${boosted} squads`);
  return { ok: true };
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
  kind: 'move' | 'attackMove' = 'attackMove',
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
  state.particles.push({
    x: (x1 + x2) * 0.5,
    y: (y1 + y2) * 0.5,
    z: 22,
    vx: 0,
    vy: -10,
    vz: 10,
    size: 10.5,
    alpha: 0.95,
    life: 0,
    maxLife: 0.95,
    color: '#ffe082',
    kind: 'text',
    text: 'HOLD LINE',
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
  if (selected[0]) {
    pushBark(state, selected[0], pickAttackBark(state.battle, selected[0]), 2.0);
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
  const yielding = selected.find((s) => s.order === 'yield');
  if (yielding) pushBark(state, yielding, 'Give ground—shields front!', 2.1);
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
  if (selected[0]) pushBark(state, selected[0], 'Hold the line!', 1.9);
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

export function issueAdvanceOrder(state: SimState, squadIds: string[]): void {
  const selected = state.squads.filter(
    (s) => squadIds.includes(s.id) && s.side === 'player' && !s.routing && s.aliveCount > 0 && !s.exited,
  );
  for (const sq of selected) {
    sq.order = 'attackMove';
    sq.targetSquadId = null;
    sq.targetX = sq.x;
    sq.targetY = sq.y;
    sq.braced = false;
  }
  if (selected[0]) pushBark(state, selected[0], 'Advance & engage!', 1.9);
}

export function issueFieldOrder(
  state: SimState,
  orderId: FieldOrderId,
  selectedIds: string[],
  wx?: number,
  wy?: number,
): boolean {
  if (state.outcome) return false;
  const ord = state.fieldOrders.find((o) => o.id === orderId);
  if (!ord || ord.charges <= 0 || ord.cooldown > 0) return false;

  if (orderId === 'rally') {
    const ok = triggerRallyHorn(state);
    if (ok) {
      ord.charges--;
      ord.cooldown = ord.maxCooldown;
    }
    return ok;
  }

  if (orderId === 'charge') {
    let targets = state.squads.filter(
      (s) => selectedIds.includes(s.id) && s.side === 'player' && !s.routing && s.aliveCount > 0 && !s.exited,
    );
    if (targets.length === 0) {
      targets = state.squads.filter((s) => s.side === 'player' && !s.routing && s.aliveCount > 0 && !s.exited && s.stats.range === 0).slice(0, 2);
    }
    if (targets.length === 0) return false;

    ord.charges--;
    ord.cooldown = ord.maxCooldown;
    const cx = targets.reduce((a, s) => a + s.x, 0) / targets.length;
    const cy = targets.reduce((a, s) => a + s.y, 0) / targets.length;

    for (const sq of targets) {
      sq.chargeOrderTimer = 5.2;
      sq.charging = true;
      sq.chargeTimer = Math.max(sq.chargeTimer, 5.2);
      sq.stamina = Math.min(100, sq.stamina + 18);
      if (sq.order === 'hold' || sq.order === 'yield') {
        sq.order = 'attackMove';
        sq.braced = false;
      }
    }
    state.fieldEffects.push({
      id: nextEffectId++,
      kind: 'charge',
      x: cx,
      y: cy,
      radius: 120,
      age: 0,
      duration: 1.4,
    });
    state.audioEvents.push('charge');
    state.cameraShake = Math.max(state.cameraShake, 2.8);
    pushBark(state, targets[0], 'Sound the charge!!', 2.2);
    state.logs.push({
      time: state.time,
      text: `📯 Bugle sounds the Charge! ${targets.length} squad${targets.length === 1 ? '' : 's'} surge forward!`,
      kind: 'good',
    });
    recordChronicle(state, '📯', `Sounded the Charge on ${targets[0].def.shortName}`);
    return true;
  }

  // Signature Historical Command (Volley / Phalanx Shield Push / Spring the Trap)
  const baseId = state.baseBattleId;
  const isFlip = state.modifiers.flipped;

  if (baseId === 'agincourt' || (baseId === 'thermopylae' && isFlip)) {
    const tx = wx ?? state.battle.worldWidth * 0.5;
    const ty = wy ?? state.battle.worldHeight * 0.45;
    const shooters = state.squads.filter(
      (s) => s.side === 'player' && s.stats.range > 0 && s.aliveCount > 0 && !s.routing && !s.exited,
    );
    if (shooters.length === 0) return false;
    ord.charges--;
    ord.cooldown = ord.maxCooldown;

    for (const sq of shooters) {
      const living = sq.soldiers.filter((s) => s.alive);
      const count = Math.min(living.length, 7);
      for (let i = 0; i < count; i++) {
        const sh = living[i];
        const ang = seededRand(nextProjectileId * 2.1 + i) * Math.PI * 2;
        const rad = Math.sqrt(seededRand(nextProjectileId * 3.7 + i)) * ord.radius * 0.85;
        const px = tx + Math.cos(ang) * rad;
        const py = ty + Math.sin(ang) * rad;
        const dist = Math.hypot(px - sh.x, py - sh.y);
        state.projectiles.push({
          id: nextProjectileId++,
          side: 'player',
          kind: 'arrow',
          x: sh.x,
          y: sh.y,
          z: 18,
          startX: sh.x,
          startY: sh.y,
          targetX: px,
          targetY: py,
          t: 0,
          duration: clamp(dist / 260, 0.42, 1.3),
          arcHeight: clamp(dist * 0.36, 30, 105),
          damage: sq.stats.missileDamage * 1.05,
          targetSquadId: '',
        });
      }
      pushBark(state, sq, 'Loose volley!!', 2.0);
    }
    state.fieldEffects.push({
      id: nextEffectId++,
      kind: 'volley',
      x: tx,
      y: ty,
      radius: ord.radius,
      age: 0,
      duration: 1.8,
    });
    state.audioEvents.push('arrow');
    state.logs.push({
      time: state.time,
      text: `🏹 ${ord.name}! Synchronized arrow storm rains down on the marked ground!`,
      kind: 'good',
    });
    recordChronicle(state, '🏹', `Ordered ${ord.name} onto the enemy approach`);
    return true;
  }

  if (baseId === 'thermopylae') {
    const hoplites = state.squads.filter(
      (s) => s.side === 'player' && !s.routing && s.aliveCount > 0 && !s.exited && s.stats.range === 0,
    );
    if (hoplites.length === 0) return false;
    ord.charges--;
    ord.cooldown = ord.maxCooldown;

    for (const sq of hoplites) {
      sq.shieldWallTimer = 5.5;
      sq.morale = Math.min(sq.stats.moraleMax, sq.morale + 18);
      sq.stamina = Math.min(100, sq.stamina + 20);
      // Physical Othismos shove against adjacent Persians!
      for (const foe of state.squads) {
        if (foe.side !== 'enemy' || foe.aliveCount <= 0 || foe.exited) continue;
        if (Math.hypot(foe.x - sq.x, foe.y - sq.y) < 110) {
          foe.morale = Math.max(0, foe.morale - 12);
          for (const fs of foe.soldiers) {
            if (!fs.alive) continue;
            const dx = fs.x - sq.x;
            const dy = fs.y - sq.y;
            const d = Math.hypot(dx, dy) || 1;
            fs.recoilX += (dx / d) * 14;
            fs.recoilY += (dy / d) * 14;
          }
        }
      }
    }
    const anchor = hoplites[0];
    state.fieldEffects.push({
      id: nextEffectId++,
      kind: 'shield_wall',
      x: anchor.x,
      y: anchor.y,
      radius: 140,
      age: 0,
      duration: 1.6,
    });
    state.audioEvents.push('rally');
    state.cameraShake = Math.max(state.cameraShake, 3.6);
    pushBark(state, anchor, 'Lock shields — PUSH!!', 2.4);
    state.logs.push({
      time: state.time,
      text: '🛡 PHALANX PUSH (OTHISMOS)! Bronze shields lock tight and heave the enemy back!',
      kind: 'good',
    });
    recordChronicle(state, '🛡', 'Ordered Phalanx Shield Push at the Middle Gate');
    return true;
  }

  // Cannae / default: Spring the Trap signal banner at targeted flank zone!
  const tx = wx ?? state.battle.worldWidth * 0.5;
  const ty = wy ?? state.battle.worldHeight * 0.52;
  ord.charges--;
  ord.cooldown = ord.maxCooldown;
  let boosted = 0;
  for (const sq of state.squads) {
    if (sq.side !== 'player' || sq.routing || sq.aliveCount <= 0 || sq.exited) continue;
    if (Math.hypot(sq.x - tx, sq.y - ty) <= ord.radius + 75) {
      sq.chargeOrderTimer = 5.5;
      sq.morale = Math.min(sq.stats.moraleMax, sq.morale + 18);
      sq.stamina = Math.min(100, sq.stamina + 20);
      boosted++;
      if (boosted === 1) pushBark(state, sq, 'Close the jaws!!', 2.2);
    }
  }
  state.fieldEffects.push({
    id: nextEffectId++,
    kind: 'spring_trap',
    x: tx,
    y: ty,
    radius: ord.radius,
    age: 0,
    duration: 2.0,
  });
  state.audioEvents.push('rally');
  state.cameraShake = Math.max(state.cameraShake, 2.5);
  state.logs.push({
    time: state.time,
    text: `⚑ Signal Banner raised! ${boosted} squad${boosted === 1 ? '' : 's'} surge into the flank!`,
    kind: 'good',
  });
  recordChronicle(state, '⚑', `Raised Flank Signal Banner (${boosted} squads surged)`);
  return true;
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
  pushBark(state, cmd, `${state.battle.rallyName}! Stand fast!`, 2.4);
  recordChronicle(state, '📯', `${state.battle.playerCommander} sounded ${state.battle.rallyName} (${affected} squads steadied)`);
  return true;
}

export function concedeBattle(state: SimState): void {
  if (state.outcome) return;
  finalizeOutcome(state, 'enemy', true);
}

// ==================== MAIN FIXED-TIMESTEP SIMULATION ====================

export function pushTacticalAlert(
  state: SimState,
  id: string,
  kind: 'king' | 'danger' | 'warn' | 'good',
  title: string,
  detail: string,
  x: number,
  y: number,
  ttl = 7.5,
): void {
  const existing = state.alerts.find((a) => a.id === id);
  if (existing) {
    existing.kind = kind;
    existing.title = title;
    existing.detail = detail;
    existing.x = x;
    existing.y = y;
    existing.expiresAt = state.time + ttl;
    return;
  }
  state.alerts.unshift({
    id,
    kind,
    title,
    detail,
    x,
    y,
    createdAt: state.time,
    expiresAt: state.time + ttl,
  });
  if (state.alerts.length > 3) {
    state.alerts.length = 3;
  }
}

export function stepSim(state: SimState, dt = FIXED_DT): void {
  if (state.paused || state.outcome) return;

  state.tick++;
  state.time += dt;
  if (state.rallyCooldown > 0) state.rallyCooldown = Math.max(0, state.rallyCooldown - dt);
  for (const ord of state.fieldOrders) {
    if (ord.cooldown > 0) ord.cooldown = Math.max(0, ord.cooldown - dt);
  }
  for (let i = state.fieldEffects.length - 1; i >= 0; i--) {
    state.fieldEffects[i].age += dt;
    if (state.fieldEffects[i].age >= state.fieldEffects[i].duration) state.fieldEffects.splice(i, 1);
  }

  // Expire old tactical alerts, barks & weapon slashes
  for (let i = state.alerts.length - 1; i >= 0; i--) {
    if (state.time >= state.alerts[i].expiresAt) state.alerts.splice(i, 1);
  }
  for (let i = state.barks.length - 1; i >= 0; i--) {
    state.barks[i].age += dt;
    if (state.barks[i].age >= state.barks[i].maxLife) state.barks.splice(i, 1);
  }
  for (let i = state.slashes.length - 1; i >= 0; i--) {
    state.slashes[i].age += dt;
    if (state.slashes[i].age >= state.slashes[i].duration) state.slashes.splice(i, 1);
  }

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
      (c) => c.side === sq.side && c.id !== sq.id && Math.hypot(c.x - sq.x, c.y - sq.y) <= 245,
    );
    if (sq.rallyBoostTimer > 0) sq.rallyBoostTimer = Math.max(0, sq.rallyBoostTimer - dt);
    if (sq.chargeOrderTimer > 0) sq.chargeOrderTimer = Math.max(0, sq.chargeOrderTimer - dt);
    if (sq.shieldWallTimer > 0) sq.shieldWallTimer = Math.max(0, sq.shieldWallTimer - dt);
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

  if (state.pendingDefeatTimer !== null) {
    state.pendingDefeatTimer -= dt;
    if (state.pendingDefeatTimer <= 0) {
      const reason = state.pendingDefeatReason;
      state.pendingDefeatTimer = null;
      finalizeOutcome(state, 'enemy', false, false, reason ?? undefined);
      return;
    }
  }

  if (state.waveMode) {
    stepWaveDirector(state, dt);
  }

  if (state.tick % 6 === 0) {
    evaluateBeats(state, dt * 6);
    stepTacticalAlerts(state);
    updateMomentumShare(state);
    stepLiveStarsAndTension(state);
    checkVictory(state);
  }

  if (state.time - state.lastReplayTime >= 1.5) {
    recordReplayFrame(state);
  }
}

function stepWaveDirector(state: SimState, dt: number): void {
  if (state.outcome || state.wavePhase === 'deploy') return;

  if (state.wavePhase === 'intermission') {
    // Gentle passive gold refill during breather
    state.gold = Math.min(state.maxGold, state.gold + state.goldRate * 0.55 * dt);
    state.waveTimer = Math.max(0, state.waveTimer - dt);
    if (state.waveTimer <= 0) {
      startNextWave(state);
    }
    return;
  }

  // Fighting phase: regenerate Gold steadily like Clash Royale!
  state.gold = Math.min(state.maxGold, state.gold + state.goldRate * dt);

  // Check if all enemies in the active wave are broken or slain
  let activeEnemiesStanding = 0;
  for (const sq of state.squads) {
    if (sq.side === 'enemy' && sq.aliveCount > 0 && !sq.routing && !sq.exited) {
      activeEnemiesStanding++;
    }
  }

  if (activeEnemiesStanding === 0 && state.time > 1.0) {
    const clearedWave = state.waveConfig.waves[state.waveIndex];
    const nextIdx = state.waveIndex + 1;

    if (nextIdx < state.waveTotal) {
      // Wave Cleared -> Enter 5.5s Tactical Breather + Show Next Wave Red Arrows!
      const bonus = clearedWave?.clearBonusGold ?? 3;
      state.gold = Math.min(state.maxGold, state.gold + bonus);
      state.waveIndex = nextIdx;
      state.wavePhase = 'intermission';
      state.waveTimer = 5.5;

      // Star milestone slam!
      const starNum = Math.min(2, nextIdx);
      if (state.liveStars < starNum) {
        state.liveStars = starNum;
        state.pendingStarPopup = {
          stars: starNum,
          label: `WAVE ${nextIdx} CLEARED! +${bonus} 🪙`,
        };
        state.audioEvents.push('star');
      }

      // Refresh surviving player troops between waves (heal 22% HP + morale + stamina!)
      for (const sq of state.squads) {
        if (sq.side === 'player' && sq.aliveCount > 0 && !sq.exited) {
          sq.routing = false;
          sq.morale = Math.min(sq.stats.moraleMax, sq.morale + 28);
          sq.stamina = Math.min(100, sq.stamina + 35);
          if (sq.stats.ammo > 0) sq.ammo = Math.min(sq.stats.ammo, sq.ammo + 10);
          for (const sol of sq.soldiers) {
            if (sol.alive) sol.hp = Math.min(sol.maxHp, sol.hp + sol.maxHp * 0.22);
          }
        }
      }

      const cmd = state.squads.find((s) => s.side === 'player' && s.def.archetype === 'commander');
      if (cmd) {
        state.particles.push({
          x: cmd.x,
          y: cmd.y,
          z: 42,
          vx: 0,
          vy: -12,
          vz: 14,
          size: 13,
          alpha: 1,
          life: 0,
          maxLife: 1.8,
          color: '#ffe07d',
          kind: 'text',
          text: `+${bonus} 🪙 WAVE CLEAR!`,
        });
      }

      const upcoming = state.waveConfig.waves[nextIdx];
      state.logs.push({
        time: state.time,
        text: `★ Wave ${nextIdx} cleared (+${bonus} 🪙)! Next: ${upcoming.title} in 5s — check the red arrows!`,
        kind: 'good',
      });
      pushTacticalAlert(
        state,
        `wave_next_${nextIdx}`,
        'good',
        `★ WAVE ${nextIdx} CLEARED! (+${bonus} 🪙)`,
        `Next up: ${upcoming.title} — drop counters in your green zone!`,
        cmd?.x ?? state.battle.worldWidth * 0.5,
        cmd?.y ?? state.battle.worldHeight * 0.5,
        5.5,
      );
    } else {
      // ALL WAVES CLEARED -> 3-STAR VICTORY!
      state.liveStars = 3;
      finalizeOutcome(state, 'player', false, false);
    }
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
      if (t && !t.routing) {
        attackTarget = t;
        sq.targetX = t.x;
        sq.targetY = t.y;
        sq.targetFacing = Math.atan2(t.y - sq.y, t.x - sq.x);
      } else if (t && t.routing) {
        // Target broke & is fleeing — switch player squads cleanly to auto-fight nearby threats instead of chasing off the map!
        if (sq.side === 'player') {
          sq.order = 'attackMove';
          sq.targetSquadId = null;
          sq.targetX = sq.x;
          sq.targetY = sq.y;
        } else {
          attackTarget = t;
          sq.targetX = t.x;
          sq.targetY = t.y;
        }
      } else {
        sq.order = sq.side === 'player' ? 'attackMove' : 'hold';
        sq.targetSquadId = null;
        sq.targetX = sq.x;
        sq.targetY = sq.y;
      }
    }
    if (sq.order === 'attackMove') {
      // Auto-Fight mode: generous 215px aggro radius so squads automatically charge & fight nearby foes unless told to Hold!
      const detectR = sq.side === 'player' ? (sq.stats.range > 0 ? Math.max(210, sq.stats.range * 0.9) : 215) : 145;
      let nearest: SquadState | null = null;
      let nd = detectR;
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
    } else if (sq.side === 'player' && sq.order === 'hold') {
      // Smart Hold: automatically pivot toward nearby threats so squads don't get lazily backstabbed,
      // and let skirmishers step back gently if heavy melee charges into their face!
      let closest: SquadState | null = null;
      let cd = 175;
      for (const f of oppPool) {
        const d = Math.hypot(f.x - sq.x, f.y - sq.y);
        if (d < cd) {
          cd = d;
          closest = f;
        }
      }
      if (closest) {
        sq.targetFacing = Math.atan2(closest.y - sq.y, closest.x - sq.x);
        if (sq.stats.range === 0 && cd < 86) {
          attackTarget = closest;
        } else if (
          (sq.def.archetype === 'skirmisher' || sq.def.archetype === 'light_cav') &&
          sq.ammo > 0 &&
          cd < 92 &&
          closest.def.archetype !== 'skirmisher'
        ) {
          const awayX = sq.x - closest.x;
          const awayY = sq.y - closest.y;
          const d = Math.hypot(awayX, awayY) || 1;
          const pt = clampToPlayable(state, sq.x + (awayX / d) * 95, sq.y + (awayY / d) * 95, 38);
          sq.targetX = pt.x;
          sq.targetY = pt.y;
        }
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
    const anchorX = attackTarget && sq.stats.range === 0 && sq.order !== 'hold' ? attackTarget.x : sq.targetX;
    const anchorY = attackTarget && sq.stats.range === 0 && sq.order !== 'hold' ? attackTarget.y : sq.targetY;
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
      : (sq.charging
          ? sq.stats.isMounted
            ? 1.42
            : 1.16
          : 1.0) * (sq.chargeOrderTimer > 0 ? 1.24 : 1.0);
    const moveSpd = baseSpeed * speedMult;

    for (let i = 0; i < living.length; i++) {
      const sol = living[i];
      if (sol.lungeTimer > 0) sol.lungeTimer = Math.max(0, sol.lungeTimer - dt);
      if (sol.hitFlash > 0) sol.hitFlash = Math.max(0, sol.hitFlash - dt);
      if (sol.attackCd > 0) sol.attackCd = Math.max(0, sol.attackCd - dt);
      sol.recoilX *= Math.exp(-dt * 12);
      sol.recoilY *= Math.exp(-dt * 12);

      let gx = slots[i].x;
      let gy = slots[i].y;
      if (attackTarget && sq.stats.range === 0 && Math.hypot(sol.x - attackTarget.x, sol.y - attackTarget.y) < 130) {
        let bestS: SoldierState | null = null;
        let bestD = sq.order === 'hold' ? 68 : 112;
        for (const es of attackTarget.soldiers) {
          if (!es.alive) continue;
          const d = Math.hypot(es.x - sol.x, es.y - sol.y);
          if (d < bestD) {
            bestD = d;
            bestS = es;
          }
        }
        if (bestS) {
          // Maintain a crisp visible 1-on-1 dueling gap so combatants face off cleanly instead of stacking!
          const stopDist = sq.stats.radius + attackTarget.stats.radius + 5;
          const dx = bestS.x - sol.x;
          const dy = bestS.y - sol.y;
          const d = Math.hypot(dx, dy) || 1;
          sol.targetSoldierId = bestS.id;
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
            state.cameraShake = Math.max(state.cameraShake, 4.4);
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
          const minD = (a.r + b.r) * (a.side === b.side ? 0.98 : 1.18);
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
      const reach = ps.stats.radius + es.stats.radius + 14;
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
  // Deliberate, readable AoE2-paced melee swings (~1.45–1.95s between strikes per soldier)
  att.attackCd = 1.45 + seededRand(att.id + state.tick) * 0.52;
  att.lungeTimer = 0.28;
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

  // Historical Field Order boosts & clear Defensive Hold stance bonuses!
  const chargeOrderAttMult = attSq.chargeOrderTimer > 0 ? 1.38 : 1.0;
  const bracedDefMult = defSq.braced && rel < Math.PI * 0.45 ? 0.76 : 1.0;
  const shieldWallDefMult = defSq.shieldWallTimer > 0 && rel < Math.PI * 0.48 ? 0.48 : 1.0;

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
    malletMult *
    chargeOrderAttMult;
  const mitigated = Math.max(
    1.5,
    (raw - effectiveArmor * 0.76) * 0.34 * yieldDefMult * wallDefMult * bracedDefMult * shieldWallDefMult,
  );
  const finalDmg = mitigated * (0.84 + seededRand(att.id * 3 + def.id + state.tick) * 0.32);

  def.hp -= finalDmg;
  def.hitFlash = 0.22;

  // Visible recoil knockback so you clearly see each blow land!
  const kdx = def.x - att.x;
  const kdy = def.y - att.y;
  const kd = Math.hypot(kdx, kdy) || 1;
  const kick = charge > 6 ? 7.5 : dirDmg > 1.4 ? 6.0 : 4.0;
  def.recoilX = (kdx / kd) * kick;
  def.recoilY = (kdy / kd) * kick;
  if (charge > 12 && attSq.stats.isMounted) {
    state.cameraShake = Math.max(state.cameraShake, 3.2);
  }

  // Visible weapon slash arc / spear thrust connecting attacker & defender!
  const isSpear = attSq.def.archetype === 'phalanx' || attSq.def.spriteKey === 'c-spr';
  const slashKind = attSq.stats.isMounted
    ? 'cav'
    : isSpear
      ? 'spear'
      : defSq.braced && rel < Math.PI * 0.35 && finalDmg < 8
        ? 'block'
        : 'sword';
  state.slashes.push({
    x1: att.x,
    y1: att.y,
    x2: def.x,
    y2: def.y,
    kind: slashKind,
    color:
      slashKind === 'block'
        ? '#9bd4ff'
        : dirDmg > 1.4
          ? '#ff7a5c'
          : charge > 6
            ? '#ffe078'
            : '#fff5dc',
    age: 0,
    duration: 0.26,
  });

  // Normalized per-hit morale shock scaled inversely by squad size
  const sizeNorm = 7 / Math.max(5, defSq.initialCount);
  const baseShock = (0.11 + (charge > 0 ? 0.22 : 0)) * sizeNorm * dirMorale;
  const defMit = (defSq.rallyBoostTimer > 0 ? 0.45 : 1.0) * (defSq.order === 'yield' && rel < Math.PI * 0.45 ? 0.58 : 1.0);
  defSq.morale = Math.max(0, defSq.morale - baseShock * defMit);

  if (seededRand(state.tick + att.id * 5) > 0.32) {
    state.particles.push({
      x: (att.x + def.x) * 0.5,
      y: (att.y + def.y) * 0.5,
      z: 18,
      vx: (seededRand(att.id + state.tick) - 0.5) * 48,
      vy: (seededRand(def.id + state.tick) - 0.5) * 34,
      vz: 26 + seededRand(state.tick) * 22,
      size: charge > 6 ? 5.2 : 3.4,
      alpha: 0.98,
      life: 0,
      maxLife: 0.28,
      color: slashKind === 'block' ? '#bce4ff' : charge > 6 ? '#ffd875' : '#fff5d6',
      kind: 'spark',
    });
  }

  if (rel > Math.PI * 0.3 && !defSq.routing && attSq.side === 'player') {
    attSq.flanksLanded++;
    if (rel > Math.PI * 0.62 && state.time - (state.flags[`rear_bark_${attSq.id}`] ?? -99) > 9) {
      state.flags[`rear_bark_${attSq.id}`] = state.time;
      pushBark(state, attSq, 'Hit their backs!', 2.0);
      pushBark(state, defSq, 'Behind us!!', 2.0);
    }
  }

  if (def.hp <= 0) {
    attSq.kills++;
    killSoldier(state, def, defSq);
    const killShock = (11.5 / Math.max(4, defSq.initialCount)) * dirMorale * (defSq.order === 'yield' ? 0.7 : 1.0);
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
      if (sq.side === 'player') {
        const otherPlayerCmdAlive = state.squads.some(
          (other) =>
            other.side === 'player' &&
            other.def.archetype === 'commander' &&
            other.id !== sq.id &&
            other.soldiers.some((s) => s.alive),
        );
        state.cameraShake = Math.max(state.cameraShake, otherPlayerCmdAlive ? 6.0 : 8.5);
        state.slowMoTimer = Math.max(state.slowMoTimer, 1.15);
        state.slowMoScale = 0.34;
        state.audioEvents.push('rout_player');
        recordChronicle(state, '☠', `${sq.def.name} fell on the field`);
        state.logs.push({
          time: state.time,
          text: otherPlayerCmdAlive
            ? `☠ ${sq.def.name.toUpperCase()} HAS FALLEN! Protect your remaining commander!`
            : `☠ ${sq.def.name.toUpperCase()} HAS FALLEN! Without your commander, the line collapses!`,
          kind: 'warn',
        });
        pushTacticalAlert(
          state,
          `king_dead_${sq.id}`,
          'king',
          `☠ ${sq.def.name.toUpperCase()} HAS FALLEN!`,
          otherPlayerCmdAlive
            ? 'Your co-commander still lives—protect them and rally the line!'
            : 'Your commander was slain on the field — battle lost.',
          sq.x,
          sq.y,
          12,
        );
        state.particles.push({
          x: sq.x,
          y: sq.y,
          z: 42,
          vx: 0,
          vy: -10,
          vz: 12,
          size: 15,
          alpha: 1,
          life: 0,
          maxLife: 2.2,
          color: '#ff6b5e',
          kind: 'text',
          text: `${sq.def.shortName.toUpperCase()} FALLEN!`,
        });
        for (const ally of state.squads) {
          if (ally.side === 'player' && !ally.routing && ally.aliveCount > 0) {
            ally.morale = Math.max(0, ally.morale - (otherPlayerCmdAlive ? 20 : 36));
          }
        }
        if (!otherPlayerCmdAlive && state.pendingDefeatTimer === null && !state.outcome) {
          state.pendingDefeatTimer = 2.2;
          state.pendingDefeatReason = `${sq.def.name} fell in combat—when the commander dies, the army loses heart and the day is lost.`;
        }
      } else {
        const otherEnemyCmdAlive = state.squads.some(
          (other) =>
            other.side === 'enemy' &&
            other.def.archetype === 'commander' &&
            other.id !== sq.id &&
            other.soldiers.some((s) => s.alive),
        );
        state.cameraShake = Math.max(state.cameraShake, 6.2);
        state.slowMoTimer = Math.max(state.slowMoTimer, 1.0);
        state.slowMoScale = 0.35;
        state.audioEvents.push('rout_enemy');
        recordChronicle(state, '👑', `${sq.def.name} was slain in combat!`);
        state.logs.push({
          time: state.time,
          text: `👑 ${sq.def.name} has been SLAIN! ${otherEnemyCmdAlive ? 'Enemy morale reels!' : 'The enemy army panics without its leader!'}`,
          kind: 'good',
        });
        pushTacticalAlert(
          state,
          `enemy_cmd_${sq.id}`,
          'good',
          `👑 ${sq.def.name.toUpperCase()} SLAIN!`,
          otherEnemyCmdAlive
            ? 'Enemy morale drops sharply across the field!'
            : 'Enemy leadership shattered — their army is collapsing!',
          sq.x,
          sq.y,
          8,
        );
        state.particles.push({
          x: sq.x,
          y: sq.y,
          z: 42,
          vx: 0,
          vy: -10,
          vz: 12,
          size: 14,
          alpha: 1,
          life: 0,
          maxLife: 2.0,
          color: '#ffe078',
          kind: 'text',
          text: `${sq.def.shortName.toUpperCase()} SLAIN!`,
        });
        const drop = otherEnemyCmdAlive ? 18 : 30;
        for (const foe of state.squads) {
          if (foe.side === 'enemy' && !foe.routing && foe.aliveCount > 0) {
            foe.morale = Math.max(0, foe.morale - drop);
          }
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
      const stanceDrain = sq.order === 'yield' ? 0.8 : sq.braced ? 0.95 : 1.35;
      sq.stamina = Math.max(0, sq.stamina - stanceDrain * heavyMudDrain * dt);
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
      state.cameraShake = Math.max(state.cameraShake, 2.5);
      state.audioEvents.push(sq.side === 'enemy' ? 'rout_enemy' : 'rout_player');
      // Credit nearest engaged opposing squad with causing this rout + trigger bark & first-rout slow-mo!
      if (sq.side === 'enemy') {
        const victor = state.squads.find((s) => s.side === 'player' && sq.engagedIds.includes(s.id));
        if (victor) {
          victor.routsCaused++;
          pushBark(state, victor, 'They’re breaking! Press on!', 2.2);
        }
        if (!state.flags.firstEnemyRout) {
          state.flags.firstEnemyRout = 1;
          state.slowMoTimer = Math.max(state.slowMoTimer, 0.75);
          state.slowMoScale = 0.42;
          recordChronicle(state, '⚔', `${sq.def.name} broke and fled${victor ? ` before ${victor.def.shortName}` : ''}`);
        }
      } else {
        pushBark(state, sq, 'Fall back! Save yourselves!', 2.0);
        recordChronicle(state, '🏳', `${sq.def.name} wavered and routed`);
      }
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
        text: sq.side === 'enemy' ? (state.waveMode ? 'BROKEN! +1.5 🪙' : 'BROKEN!') : 'ROUTING!',
      });
      if (sq.side === 'enemy' && state.waveMode) {
        state.gold = Math.min(state.maxGold, state.gold + 1.5);
      }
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

function stepTacticalAlerts(state: SimState): void {
  const t = state.time;

  // 1. King / Commander danger alert
  const cmd = state.squads.find(
    (s) => s.side === 'player' && s.def.archetype === 'commander' && s.aliveCount > 0 && !s.exited,
  );
  if (cmd) {
    const cmdRatio = cmd.aliveCount / Math.max(1, cmd.initialCount);
    if ((cmd.engaged || cmdRatio <= 0.65) && t - (state.flags.alertKingTs ?? -99) > 10) {
      state.flags.alertKingTs = t;
      pushTacticalAlert(
        state,
        'king_danger',
        'king',
        `👑 ${cmd.def.name.toUpperCase()} IN DANGER!`,
        `Keep ${cmd.def.shortName} behind your front line—if your leader falls, you lose!`,
        cmd.x,
        cmd.y,
        6.5,
      );
    }
  }

  // 2. Battle-specific high-value Lieutenant callouts
  if (state.battle.id === 'thermopylae') {
    const immPath = state.squads.find((s) => s.id === 'p_imm_path' && s.aliveCount > 0 && !s.routing);
    if (immPath && state.flags.perImmortals && !state.flags.alertGoatWarn) {
      state.flags.alertGoatWarn = 1;
      pushTacticalAlert(
        state,
        'th_goat',
        'danger',
        '⚠ GOAT PATH BREACHED!',
        'Immortals are climbing the southern mountain track—click to jump & reinforce Phocians (4)!',
        immPath.x,
        immPath.y,
        9.5,
      );
    }
    const tiredSpartan = state.squads.find(
      (s) => (s.id === 'g_spartan_1' || s.id === 'g_spartan_2') && s.aliveCount > 0 && !s.routing && s.stamina < 32,
    );
    if (tiredSpartan && !state.flags.alertSpartanTired) {
      state.flags.alertSpartanTired = 1;
      pushTacticalAlert(
        state,
        'th_tired',
        'warn',
        '⚠ SPARTANS EXHAUSTED',
        'Pull tired Spartans back and rotate fresh Thespians (2) or Allies (3) into the gate!',
        tiredSpartan.x,
        tiredSpartan.y,
        8,
      );
    }
  } else if (state.battle.id === 'agincourt') {
    const anyStakes = state.stakes.length > 0;
    if (state.flags.frProvoked && !anyStakes && !state.flags.alertAgStakes) {
      state.flags.alertAgStakes = 1;
      const arch = state.squads.find((s) => s.id === 'e_arch_l' && s.aliveCount > 0);
      if (arch) {
        pushTacticalAlert(
          state,
          'ag_stakes_warn',
          'danger',
          '⚠ FRENCH KNIGHTS CHARGING!',
          'Select Longbowmen (1 / 2) and press Stakes [F] to impale charging cavalry!',
          arch.x,
          arch.y,
          8.5,
        );
      }
    }
  } else if (state.battle.id === 'cannae') {
    const g2 = state.squads.find((s) => s.id === 'c_g2' && s.aliveCount > 0 && !s.routing);
    if (g2 && g2.engaged && g2.order !== 'yield' && !state.flags.alertCannaeYield) {
      state.flags.alertCannaeYield = 1;
      pushTacticalAlert(
        state,
        'can_yield',
        'warn',
        '↩ CENTER CLASHING!',
        'Select Center (1) and press Fall Back [R] to pull the legions deeper into your trap.',
        g2.x,
        g2.y,
        7.5,
      );
    }
    const legC = state.squads.find((s) => s.id === 'r_inf2' && s.aliveCount > 0 && !s.routing);
    if (legC && legC.y > 545 && !state.flags.alertCannaeJaws) {
      state.flags.alertCannaeJaws = 1;
      pushTacticalAlert(
        state,
        'can_jaws',
        'good',
        '⚔ SPRING THE AFRICAN JAWS!',
        'Rome pushed deep—select Africans (2) and right-click the Roman flanks!',
        legC.x,
        legC.y,
        8,
      );
    }
  }

  // Fog of War spotting notifications when hidden enemies emerge from the mist!
  if (state.modifiers.fogOfWar) {
    for (const enemy of state.squads) {
      if (enemy.side !== 'enemy' || enemy.aliveCount <= 0 || enemy.exited) continue;
      const key = `spot_${enemy.id}`;
      if (!state.flags[key] && isSquadVisible(state, enemy)) {
        state.flags[key] = 1;
        if (t > 2.5) {
          pushTacticalAlert(
            state,
            key,
            'warn',
            `👁 ${enemy.def.shortName.toUpperCase()} SPOTTED!`,
            `Enemy ${enemy.def.name} emerged from the fog—click to inspect!`,
            enemy.x,
            enemy.y,
            5.5,
          );
        }
      }
    }
  }

  // 3. Generic friendly distress alerts (surrounded or routing)
  for (const sq of state.squads) {
    if (sq.side !== 'player' || sq.exited || sq.aliveCount <= 0) continue;
    if (sq.surrounded && t - (state.flags[`sur_${sq.id}`] ?? -99) > 14) {
      state.flags[`sur_${sq.id}`] = t;
      pushTacticalAlert(
        state,
        `sur_${sq.id}`,
        'danger',
        `⚠ ${sq.def.shortName.toUpperCase()} SURROUNDED!`,
        'Click to jump — reinforce them or sound Rally [B]!',
        sq.x,
        sq.y,
        6,
      );
      break;
    }
    if (sq.routing && !sq.shattered && t - (state.flags[`rt_${sq.id}`] ?? -99) > 16) {
      state.flags[`rt_${sq.id}`] = t;
      pushTacticalAlert(
        state,
        `rt_${sq.id}`,
        'warn',
        `🏳 ${sq.def.shortName.toUpperCase()} ROUTING!`,
        'Press Rally [B] to steady wavering troops near your commander.',
        sq.x,
        sq.y,
        6,
      );
      break;
    }
  }
}

function stepLiveStarsAndTension(state: SimState): void {
  if (state.waveMode) {
    let playerCmdInDanger = false;
    let totalSpawnedEnemyStanding = 0;
    let totalSpawnedEnemyInit = 0;
    for (const sq of state.squads) {
      if (sq.side === 'enemy') {
        totalSpawnedEnemyInit += sq.initialCount;
        if (!sq.routing && !sq.exited && sq.aliveCount > 0) totalSpawnedEnemyStanding += sq.aliveCount;
      } else if (sq.def.archetype === 'commander' && (sq.engaged || sq.aliveCount / Math.max(1, sq.initialCount) <= 0.65)) {
        playerCmdInDanger = true;
      }
    }
    const defeatedInSpawned = Math.max(0, totalSpawnedEnemyInit - totalSpawnedEnemyStanding);
    state.progressPct = clamp(
      Math.round((defeatedInSpawned / Math.max(1, state.totalWaveEnemiesInit)) * 100),
      0,
      100,
    );
    state.heartbeatActive =
      !state.paused &&
      !state.outcome &&
      (playerCmdInDanger || state.waveIndex === state.waveTotal - 1);
    return;
  }

  let eStand = 0;
  let eInit = 0;
  let pStand = 0;
  let pInit = 0;
  let enemyCmdSlain = false;
  let playerCmdInDanger = false;

  for (const sq of state.squads) {
    if (sq.side === 'enemy') {
      eInit += sq.initialCount;
      if (!sq.routing && !sq.exited && sq.aliveCount > 0) eStand += sq.aliveCount;
      if (sq.def.archetype === 'commander' && sq.aliveCount === 0) enemyCmdSlain = true;
    } else {
      pInit += sq.initialCount;
      if (!sq.routing && !sq.exited && sq.aliveCount > 0) pStand += sq.aliveCount;
      if (sq.def.archetype === 'commander' && (sq.engaged || sq.aliveCount / Math.max(1, sq.initialCount) <= 0.65)) {
        playerCmdInDanger = true;
      }
    }
  }

  const enemyBrokenPct = Math.round(((eInit - eStand) / Math.max(1, eInit)) * 100);
  const holdPct = state.battle.holdDuration
    ? Math.min(100, Math.round((state.time / state.battle.holdDuration) * 100))
    : enemyBrokenPct;
  state.progressPct = clamp(holdPct, 0, 100);

  // Live Clash-style Star popups!
  if (state.liveStars < 1 && state.progressPct >= 50) {
    state.liveStars = 1;
    state.pendingStarPopup = {
      stars: 1,
      label: state.battle.holdDuration ? 'HALFWAY HELD!' : '50% ENEMY BROKEN!',
    };
    state.audioEvents.push('star');
  }
  if (state.liveStars < 2 && (enemyCmdSlain || state.progressPct >= 75)) {
    state.liveStars = 2;
    state.pendingStarPopup = {
      stars: 2,
      label: enemyCmdSlain ? 'ENEMY COMMANDER SLAIN!' : 'VICTORY IN SIGHT!',
    };
    state.audioEvents.push('star');
  }

  // Heartbeat tension pulse during final 22s hold, commander danger, or nail-biter endgame!
  const holdFinal20 = Boolean(state.battle.holdDuration && state.battle.holdDuration - state.time <= 22);
  const pStandPct = (pStand / Math.max(1, pInit)) * 100;
  state.heartbeatActive =
    !state.paused &&
    !state.outcome &&
    (holdFinal20 || playerCmdInDanger || state.progressPct >= 70 || pStandPct <= 42);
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
  if (state.waveMode) {
    // In Wave Mode, victory is triggered when final wave clears in stepWaveDirector;
    // defeat triggers when the Commander dies (via pendingDefeatTimer) or all squads gone + no gold.
    if (state.wavePhase === 'deploy') return;
    const livingPlayer = getLivingPlayerSquadCount(state);
    if (livingPlayer === 0 && state.gold < 3 && state.pendingDefeatTimer === null) {
      finalizeOutcome(state, 'enemy', false, false);
    }
    return;
  }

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

function finalizeOutcome(
  state: SimState,
  winner: 'player' | 'enemy',
  conceded: boolean,
  heldTimer = false,
  customSubtitle?: string,
): void {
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
    title = customSubtitle ? `${state.battle.playerCommander} Fallen` : b.defeatTitle;
    subtitle = customSubtitle ?? b.defeatSubtitle;
    state.audioEvents.push('defeat');
  }

  // Compute 0–1000 Command Score & Medal Tier (+Challenge Mutator bonuses!)
  const survivalRatio = playerAlive / Math.max(1, playerTotal);
  const enemyLossRatio = (enemyTotal - enemyAlive) / Math.max(1, enemyTotal);
  const mutatorBonus = (state.modifiers.noPause ? 85 : 0) + (state.modifiers.fogOfWar ? 85 : 0);
  let totalFlanks = 0;
  let totalRouts = 0;
  for (const sq of state.squads) {
    if (sq.side === 'player') {
      totalFlanks += sq.flanksLanded;
      totalRouts += sq.routsCaused;
    }
  }
  let score: number;
  let medal: MedalTier;
  let nextGoalText: string;
  let finalEchoPct = echoPct;

  if (winner === 'player') {
    if (state.waveMode) {
      const clearPts = 380;
      const survPts = Math.round(survivalRatio * 340);
      const tacticPts = Math.min(180, totalFlanks * 12 + totalRouts * 18);
      const tempoPts = Math.round(clamp(100 - Math.max(0, state.time - 80) * 0.8, 35, 100));
      score = clamp(clearPts + survPts + tacticPts + tempoPts + mutatorBonus, 320, 1000);
      finalEchoPct = Math.min(100, Math.round(score / 10));
      title = score >= 850 ? b.victoryEchoTitle : b.victoryTitle;
      subtitle = b.victorySubtitle;
    } else {
      const echoPts = Math.round(echoPct * 4.5);
      const survPts = Math.round(survivalRatio * 350);
      const tempoPts = b.holdDuration
        ? Math.round(100 + enemyLossRatio * 100)
        : Math.round(clamp(200 - Math.max(0, state.time - 55) * 1.15, 70, 200));
      score = clamp(echoPts + survPts + tempoPts + mutatorBonus, 250, 1000);
    }

    if (score >= 860) {
      medal = 'laurel';
      nextGoalText = '👑 Masterpiece! You achieved the highest Commander’s Laurel tier.';
    } else if (score >= 740) {
      medal = 'gold';
      nextGoalText = `Only ${Math.max(1, 860 - score)} pts from 👑 Commander’s Laurel — keep more troops alive & land rear flanks!`;
    } else if (score >= 580) {
      medal = 'silver';
      nextGoalText = `Just ${Math.max(1, 740 - score)} pts shy of 🥇 Gold Medal — flank exposed enemies & protect your line!`;
    } else {
      medal = 'bronze';
      nextGoalText = `Need ${Math.max(1, 580 - score)} more pts for 🥈 Silver Medal — counter waves & save your survivors!`;
    }
  } else {
    const waveCredit = state.waveMode ? state.waveIndex * 115 : Math.round(echoPct * 2.4);
    score = clamp(Math.round(waveCredit + enemyLossRatio * 150), 0, 390);
    finalEchoPct = state.waveMode ? Math.min(99, Math.round((state.waveIndex / Math.max(1, state.waveTotal)) * 100)) : echoPct;
    medal = 'none';
    nextGoalText = conceded
      ? 'Study the replay below, then retry to earn your first 🥉 Bronze Medal!'
      : 'Keep your Commander safe behind Infantry, read the red arrows, and flank with Cavalry!';
  }

  // Crown the Squad of the Battle (MVP)!
  let mvp: BattleMVP | null = null;
  let bestMvpScore = -1;
  for (const sq of state.squads) {
    if (sq.side !== 'player') continue;
    const pts = sq.kills * 12 + sq.routsCaused * 28 + sq.flanksLanded * 2 + (sq.aliveCount > 0 ? 8 : 0);
    if (pts > bestMvpScore) {
      bestMvpScore = pts;
      const feats: string[] = [];
      if (sq.kills > 0) feats.push(`${sq.kills} enemy soldier${sq.kills === 1 ? '' : 's'} felled`);
      if (sq.routsCaused > 0) feats.push(`shattered ${sq.routsCaused} enemy squad${sq.routsCaused === 1 ? '' : 's'}`);
      if (sq.flanksLanded >= 3) feats.push(`${sq.flanksLanded} flanking strikes`);
      if (feats.length === 0) feats.push('held steady under pressure');
      mvp = {
        squadId: sq.id,
        name: sq.def.name,
        portraitKey: sq.def.portraitKey,
        kills: sq.kills,
        flanksLanded: sq.flanksLanded,
        routsCaused: sq.routsCaused,
        aliveCount: sq.aliveCount,
        initialCount: sq.initialCount,
        citation: feats.join(' · '),
      };
    }
  }

  if (winner === 'player') {
    const finalStars = score >= 740 ? 3 : 2;
    if (finalStars > state.liveStars) {
      state.liveStars = finalStars;
      state.pendingStarPopup = {
        stars: finalStars,
        label: finalStars === 3 ? 'MASTER VICTORY!' : 'VICTORY!',
      };
    }
  }

  state.outcome = {
    winner,
    title,
    subtitle,
    echoPct: finalEchoPct,
    score,
    medal,
    nextGoalText,
    beatsHit,
    beatsTotal,
    time: state.time,
    playerAlive,
    playerTotal,
    enemyAlive,
    enemyTotal,
    conceded,
    heldTimer,
    flipped: state.modifiers.flipped,
    noPause: state.modifiers.noPause,
    fogOfWar: state.modifiers.fogOfWar,
    mvp,
    chronicle: state.chronicle.slice(0, 6),
  };
  state.paused = true;
}
