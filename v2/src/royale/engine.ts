import type {
  ArenaDef,
  BridgeDef,
  CardDef,
  CardId,
  FighterState,
  RoyaleState,
  Side,
  TowerState,
} from './types.ts';

let nextFighterId = 1;
let nextProjId = 1;
let nextSpellId = 1;

export const ROYALE_DT = 1 / 30;
const BASE_GOLD_RATE = 0.56; // Crisp Clash tempo: 1 gold every ~1.78s (doubles to 1.12/s in final 45s!)

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * Math.min(1, t);
}

function emitHitSpark(state: RoyaleState, x: number, y: number, size: number, color: string): void {
  if (state.hitSparks.length >= 32) return;
  state.hitSparks.push({
    x,
    y,
    size,
    color,
    rot: Math.random() * Math.PI,
    age: 0,
    duration: 0.32,
  });
}

function emitStuckArrow(state: RoyaleState, x: number, y: number, angle: number): void {
  if (state.stuckArrows.length >= 24) return;
  state.stuckArrows.push({
    x,
    y,
    angle,
    age: 0,
    duration: 0.65,
  });
}

export function getRiverCenterY(arena: ArenaDef, x: number): number {
  return arena.riverY + (arena.id === 'cannae' ? Math.sin((((x - 240) * 0.05) / 6.4) * Math.PI) * (0.52 / 0.05) : 0);
}

export function getRiverHalfWidth(arena: ArenaDef): number {
  return arena.riverHeight * 0.5 + (arena.id === 'cannae' ? 5 : 0);
}

export function getBridgeCorridorHalfWidth(bridge: BridgeDef, radius: number): number {
  return Math.max(12, bridge.w * 0.5 - Math.max(7, radius * 0.62));
}

function isOnBridgeCorridor(arena: ArenaDef, x: number, radius = 14): boolean {
  for (const br of arena.bridges) {
    if (Math.abs(x - br.x) <= getBridgeCorridorHalfWidth(br, radius)) return true;
  }
  return false;
}

/** Keeps fighters cleanly off the river water without abrupt sideways teleporting! */
function clampFighterPosition(arena: ArenaDef, x: number, y: number, radius: number): { x: number; y: number } {
  const b = getWalkableBounds(arena);
  let cx = clamp(x, b.minX, b.maxX);
  let cy = clamp(y, b.minY, b.maxY);

  const riverMid = getRiverCenterY(arena, cx);
  const riverHalf = getRiverHalfWidth(arena);
  const riverTop = riverMid - riverHalf - radius * 0.52;
  const riverBot = riverMid + riverHalf + radius * 0.52;
  if (cy > riverTop && cy < riverBot) {
    let onBridge = false;
    let nearestBridge = arena.bridges[0];
    let bestDx = Infinity;
    for (const br of arena.bridges) {
      const halfW = getBridgeCorridorHalfWidth(br, radius);
      const dx = Math.abs(cx - br.x);
      if (dx <= halfW) {
        onBridge = true;
        break;
      }
      if (dx < bestDx) {
        bestDx = dx;
        nearestBridge = br;
      }
    }
    if (!onBridge) {
      const halfW = getBridgeCorridorHalfWidth(nearestBridge, radius);
      if (cy > riverTop + 8 && cy < riverBot - 8 && bestDx <= halfW + 4.5) {
        cx = clamp(cx, nearestBridge.x - halfW, nearestBridge.x + halfW);
      } else if (bestDx <= halfW + 16) {
        const nudge = Math.min(bestDx - halfW, 2.5);
        cx += (nearestBridge.x > cx ? 1 : -1) * nudge;
        if (Math.abs(cx - nearestBridge.x) > halfW) {
          cy = Math.abs(cy - riverTop) < Math.abs(cy - riverBot) ? riverTop : riverBot;
        }
      } else {
        cy = Math.abs(cy - riverTop) < Math.abs(cy - riverBot) ? riverTop : riverBot;
      }
    }
  }
  return { x: cx, y: cy };
}

export function getWalkableBounds(arena: ArenaDef): { minX: number; maxX: number; minY: number; maxY: number } {
  const minX = (arena.seaLeftWidth ?? 0) + (arena.woodsMargin ?? 0) + 18;
  const maxX = arena.width - (arena.woodsMargin ?? 0) - 18;
  return { minX, maxX, minY: 42, maxY: arena.height - 42 };
}

export function isPlayerPocketUnlocked(state: RoyaleState, lane: 'left' | 'right'): boolean {
  const foeOutpost = state.towers.find((t) => t.side === 'enemy' && t.slot === lane);
  return Boolean(foeOutpost?.destroyed);
}

export function getCardDef(arena: ArenaDef, side: Side, id: CardId): CardDef {
  const deck = side === 'player' ? arena.playerDeck : arena.enemyDeck;
  return deck.find((c) => c.id === id) ?? deck[0];
}

export function isPointInPlayerDeploy(state: RoyaleState, card: CardDef, x: number, y: number): boolean {
  const b = getWalkableBounds(state.arena);
  if (x < b.minX || x > b.maxX || y < b.minY || y > b.maxY) return false;
  if (card.kind === 'spell') return true; // Spells can be dropped ANYWHERE!

  const riverBot = getRiverCenterY(state.arena, x) + getRiverHalfWidth(state.arena) + 8;
  if (y >= riverBot) return true;

  // Check unlocked forward Pocket (just like Clash Royale!)
  const midX = state.arena.width * 0.5;
  if (y >= 225 && x < midX && isPlayerPocketUnlocked(state, 'left')) return true;
  if (y >= 225 && x >= midX && isPlayerPocketUnlocked(state, 'right')) return true;
  return false;
}

export function clampToPlayerDeploy(state: RoyaleState, card: CardDef, x: number, y: number): { x: number; y: number } {
  const b = getWalkableBounds(state.arena);
  const cx = clamp(x, b.minX, b.maxX);
  if (card.kind === 'spell') {
    return { x: cx, y: clamp(y, b.minY, b.maxY) };
  }
  const midX = state.arena.width * 0.5;
  const lane: 'left' | 'right' = cx < midX ? 'left' : 'right';
  const riverBot = getRiverCenterY(state.arena, cx) + getRiverHalfWidth(state.arena) + 10;
  const minY = isPlayerPocketUnlocked(state, lane) ? 228 : riverBot;
  return { x: cx, y: clamp(y, minY, b.maxY) };
}

function buildTowers(arena: ArenaDef): TowerState[] {
  const leftX = arena.bridges[0].x;
  const rightX = arena.bridges[1].x;
  const kingX = (leftX + rightX) * 0.5;

  return [
    // Enemy Towers (Top)
    {
      id: 'e_left',
      side: 'enemy',
      slot: 'left',
      name: `${arena.enemyFaction} Left Outpost`,
      x: leftX,
      y: 186,
      radius: 28,
      hp: 920,
      maxHp: 920,
      trailHp: 920,
      range: 172,
      damage: 28,
      attackCd: 0.35,
      attackRate: 0.96,
      awake: true,
      destroyed: false,
      collapseTimer: 0,
      hitFlash: 0,
      fireFlash: 0,
    },
    {
      id: 'e_right',
      side: 'enemy',
      slot: 'right',
      name: `${arena.enemyFaction} Right Outpost`,
      x: rightX,
      y: 186,
      radius: 28,
      hp: 920,
      maxHp: 920,
      trailHp: 920,
      range: 172,
      damage: 28,
      attackCd: 0.35,
      attackRate: 0.96,
      awake: true,
      destroyed: false,
      collapseTimer: 0,
      hitFlash: 0,
      fireFlash: 0,
    },
    {
      id: 'e_king',
      side: 'enemy',
      slot: 'king',
      name: `${arena.enemyCommander}’s Camp`,
      x: kingX,
      y: 128,
      radius: 36,
      hp: 1680,
      maxHp: 1680,
      trailHp: 1680,
      range: 188,
      damage: 38,
      attackCd: 0.42,
      attackRate: 0.98,
      awake: false,
      destroyed: false,
      collapseTimer: 0,
      hitFlash: 0,
      fireFlash: 0,
    },
    // Player Towers (Bottom)
    {
      id: 'p_left',
      side: 'player',
      slot: 'left',
      name: `${arena.playerFaction} Left Outpost`,
      x: leftX,
      y: arena.height - 162,
      radius: 28,
      hp: 920,
      maxHp: 920,
      trailHp: 920,
      range: 172,
      damage: 28,
      attackCd: 0.35,
      attackRate: 0.96,
      awake: true,
      destroyed: false,
      collapseTimer: 0,
      hitFlash: 0,
      fireFlash: 0,
    },
    {
      id: 'p_right',
      side: 'player',
      slot: 'right',
      name: `${arena.playerFaction} Right Outpost`,
      x: rightX,
      y: arena.height - 162,
      radius: 28,
      hp: 920,
      maxHp: 920,
      trailHp: 920,
      range: 172,
      damage: 28,
      attackCd: 0.35,
      attackRate: 0.96,
      awake: true,
      destroyed: false,
      collapseTimer: 0,
      hitFlash: 0,
      fireFlash: 0,
    },
    {
      id: 'p_king',
      side: 'player',
      slot: 'king',
      name: `${arena.playerCommander}’s Camp`,
      x: kingX,
      y: arena.height - 82,
      radius: 36,
      hp: 1680,
      maxHp: 1680,
      trailHp: 1680,
      range: 188,
      damage: 38,
      attackCd: 0.42,
      attackRate: 0.98,
      awake: false,
      destroyed: false,
      collapseTimer: 0,
      hitFlash: 0,
      fireFlash: 0,
    },
  ];
}

export function createRoyaleState(arena: ArenaDef): RoyaleState {
  nextFighterId = 1;
  nextProjId = 1;
  nextSpellId = 1;

  return {
    arena,
    timeElapsed: 0,
    timeLeft: 120,
    doubleGold: false,
    overtime: false,
    paused: false,
    started: false,
    playerGold: 6.5,
    enemyGold: 5.8,
    maxGold: 10,
    playerHand: ['shields', 'archers', 'lancer', 'volley'],
    playerQueue: ['spears', 'champion'],
    enemyHand: ['shields', 'archers', 'lancer', 'spears'],
    enemyQueue: ['champion', 'volley'],
    enemyThinkTimer: 1.8,
    powerCooldown: 10, // Ready right at 0:10 as the first clash intensifies!
    powerMaxCooldown: arena.commanderPower.cooldown,
    powerActiveTimer: 0,
    powerUses: 0,
    strategyCallout: null,
    strategyPoints: 0,
    stakes: [],
    towers: buildTowers(arena),
    fighters: [],
    projectiles: [],
    slashes: [],
    spells: [],
    rings: [],
    debris: [],
    hitSparks: [],
    stuckArrows: [],
    dyingFighters: [],
    popups: [],
    playerCrowns: 0,
    enemyCrowns: 0,
    cardsPlayed: 0,
    enemyUnitsSlain: 0,
    cameraShake: 0,
    hitStopTimer: 0,
    announcement: {
      text: `${arena.name.toUpperCase()} · ${arena.year}`,
      sub: arena.biomeHint,
      timer: 3.4,
      color: '#ffe284',
    },
    audioEvents: [],
    outcome: null,
  };
}

function cycleHand(hand: [CardId, CardId, CardId, CardId], queue: CardId[], slotIndex: number): void {
  const played = hand[slotIndex];
  const next = queue.shift() ?? played;
  hand[slotIndex] = next;
  queue.push(played);
}

function spawnCardOnField(state: RoyaleState, side: Side, card: CardDef, x: number, y: number): void {
  if (card.kind === 'spell' && card.spell) {
    state.spells.push({
      id: nextSpellId++,
      side,
      x,
      y,
      radius: card.spell.radius,
      age: 0,
      duration: 0.95,
      damage: card.spell.damage,
      towerDamage: card.spell.towerDamage,
      applied: false,
    });
    state.rings.push({
      x,
      y,
      radius: 14,
      maxRadius: card.spell.radius,
      color: side === 'player' ? '#ffcf66' : '#ff6b5e',
      age: 0,
      duration: 0.85,
    });
    state.audioEvents.push('arrow');
    state.cameraShake = Math.max(state.cameraShake, 2.8);
    return;
  }

  const spec = card.unit;
  if (!spec) return;

  const lane: 'left' | 'right' = x < state.arena.width * 0.5 ? 'left' : 'right';
  const facing = side === 'player' ? -Math.PI / 2 : Math.PI / 2;

  // Clean formation offsets for 1, 2, or 3 big distinct fighters (never stacked on top of each other!)
  const offsets: Array<[number, number]> =
    spec.count === 1
      ? [[0, 0]]
      : spec.count === 2
        ? [[-20, 0], [20, 0]]
        : [[-24, 10], [24, 10], [0, -14]];

  for (let i = 0; i < spec.count; i++) {
    const [ox, oy] = offsets[i % offsets.length];
    const spawned = clampFighterPosition(state.arena, x + ox, y + oy, spec.radius);
    const fx = spawned.x;
    const fy = spawned.y;
    const initStride = i * 1.9;

    state.fighters.push({
      id: nextFighterId++,
      cardId: card.id,
      side,
      name: card.historicalName,
      roleIcon: card.icon,
      spriteKey: card.spriteKey,
      x: fx,
      y: fy,
      vx: 0,
      vy: 0,
      facing,
      prevX: fx,
      prevY: fy,
      prevFacing: facing,
      prevStridePhase: initStride,
      hp: spec.hp,
      maxHp: spec.hp,
      trailHp: spec.hp,
      damage: spec.damage,
      range: state.arena.id === 'agincourt' && spec.weapon === 'bow' && side === 'player' ? spec.range + 26 : spec.range,
      speed: spec.speed,
      radius: spec.radius,
      scale: spec.scale,
      weapon: spec.weapon,
      isMounted: Boolean(spec.isMounted),
      isHeavy: Boolean(spec.isHeavy),
      antiCavMult: spec.antiCavMult ?? 1.0,
      chargeMult: spec.chargeMult ?? 1.0,
      targetsBuildingsOnly: Boolean(spec.targetsBuildingsOnly),
      projectileKind: spec.projectileKind,
      lane,
      animState: 'march',
      animTimer: 0,
      attackWindup: spec.attackWindup,
      attackStrike: spec.attackStrike,
      attackRecover: spec.attackRecover,
      targetId: null,
      targetTowerId: null,
      hitFlash: 0,
      knockX: 0,
      knockY: 0,
      stridePhase: initStride,
      chargeProgress: 0,
      spawnTimer: 0.36,
      inMud: false,
      onHighGround: false,
      onSpeedFlank: false,
      coopBuffed: false,
      strategyBuff: null,
    });
  }

  state.rings.push({
    x,
    y,
    radius: 10,
    maxRadius: 46,
    color: side === 'player' ? '#7ef5a2' : '#ff7b6b',
    age: 0,
    duration: 0.55,
  });
  emitHitSpark(state, x, y - 6, 18, side === 'player' ? '#fff29c' : '#ff9e8e');
  if (state.debris.length < 95) {
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.random() * 0.5;
      state.debris.push({
        x: x + Math.cos(ang) * 8,
        y: y + Math.sin(ang) * 5,
        z: 2,
        vx: Math.cos(ang) * 32,
        vy: Math.sin(ang) * 20,
        vz: 18,
        rot: 0,
        vrot: 0,
        w: 9,
        h: 9,
        color: '#f8f0dc',
        shadeColor: '#d0c2a4',
        kind: 'dust',
        age: 0,
        duration: 0.42,
      });
    }
  }
  state.audioEvents.push(spec.isMounted ? 'charge' : 'drop');
}

export function activateCommanderPower(state: RoyaleState): boolean {
  if (state.outcome || state.paused) return false;
  if (state.powerCooldown > 0.05) return false;
  if (!state.started) state.started = true;

  const power = state.arena.commanderPower;
  state.powerCooldown = power.cooldown;
  state.powerMaxCooldown = power.cooldown;
  state.powerActiveTimer = power.duration;
  state.powerUses += 1;
  state.strategyPoints += 2.5;
  state.cameraShake = Math.max(state.cameraShake, 4.2);

  if (power.id === 'hannibal_horn') {
    state.audioEvents.push('rally');
    state.announcement = {
      text: '🎺 HANNIBAL’S WAR HORN!',
      sub: '+38% Troop Speed & +25% Attack Speed — Close the Pincer!',
      timer: 2.3,
      color: '#ffe066',
    };
    for (const f of state.fighters) {
      if (f.side === 'player' && f.hp > 0) {
        state.rings.push({
          x: f.x,
          y: f.y,
          radius: 8,
          maxRadius: 42,
          color: '#ffe066',
          age: 0,
          duration: 0.6,
        });
      }
    }
  } else if (power.id === 'english_stakes') {
    state.audioEvents.push('stakes');
    state.stakes = state.arena.bridges.map((br) => ({
      x: br.x,
      y: state.arena.riverY + 48,
      w: br.w + 26,
      hp: 580,
      maxHp: 580,
      age: 0,
      duration: 14.0,
      hitFlash: 0,
    }));
    for (const st of state.stakes) {
      state.rings.push({
        x: st.x,
        y: st.y,
        radius: 10,
        maxRadius: 56,
        color: '#9effb2',
        age: 0,
        duration: 0.65,
      });
    }
    state.announcement = {
      text: '🪵 WOODEN STAKES PLANTED!',
      sub: 'Charging French Knights are IMPALED at both bridges!',
      timer: 2.3,
      color: '#9effb2',
    };
  } else {
    // Thermopylae: 300 Shield Lock!
    state.audioEvents.push('rally');
    state.announcement = {
      text: '🛡 300 SHIELD LOCK!',
      sub: '-55% Damage Taken · Knockback Immune · +18% Rally Heal!',
      timer: 2.3,
      color: '#ffca78',
    };
    for (const f of state.fighters) {
      if (f.side === 'player' && f.hp > 0) {
        const heal = Math.round(f.maxHp * 0.18);
        f.hp = Math.min(f.maxHp, f.hp + heal);
        state.rings.push({
          x: f.x,
          y: f.y,
          radius: 8,
          maxRadius: 44,
          color: '#ffca78',
          age: 0,
          duration: 0.65,
        });
        state.popups.push({
          x: f.x,
          y: f.y - f.scale * 0.65,
          vy: -28,
          text: `🛡 +${heal}`,
          color: '#9effb0',
          size: 12,
          age: 0,
          duration: 0.8,
        });
      }
    }
  }
  return true;
}

export function playPlayerCard(
  state: RoyaleState,
  handIndex: number,
  x: number,
  y: number,
): { ok: boolean; reason?: string } {
  if (state.outcome || state.paused) return { ok: false, reason: 'Paused' };
  const cardId = state.playerHand[handIndex];
  if (!cardId) return { ok: false, reason: 'No card' };
  const card = getCardDef(state.arena, 'player', cardId);

  if (state.playerGold + 0.001 < card.cost) {
    return { ok: false, reason: `Need ${card.cost} Gold` };
  }

  const pt = clampToPlayerDeploy(state, card, x, y);
  state.playerGold = Math.max(0, state.playerGold - card.cost);
  state.started = true;
  state.cardsPlayed++;

  spawnCardOnField(state, 'player', card, pt.x, pt.y);
  cycleHand(state.playerHand, state.playerQueue, handIndex);
  return { ok: true };
}

function updateTerrainFlags(state: RoyaleState, f: FighterState): void {
  f.inMud = false;
  f.onHighGround = false;
  f.onSpeedFlank = false;
  for (const z of state.arena.zones) {
    if (f.x >= z.x && f.x <= z.x + z.w && f.y >= z.y && f.y <= z.y + z.h) {
      if (z.kind === 'mud') f.inMud = true;
      else if (z.kind === 'highground') f.onHighGround = true;
      else if (z.kind === 'speed_flank') f.onSpeedFlank = true;
    }
  }
}

function damageTower(state: RoyaleState, tower: TowerState, amount: number, attackerSide: Side): void {
  if (tower.destroyed) return;
  tower.hp = Math.max(0, tower.hp - amount);
  tower.hitFlash = 0.16;
  emitHitSpark(
    state,
    tower.x + (Math.random() - 0.5) * 16,
    tower.y - 18,
    amount > 55 ? 20 : 14,
    '#fff0a0',
  );

  // Taking damage immediately wakes up the Commander Camp!
  if (tower.slot === 'king' && !tower.awake) {
    tower.awake = true;
    state.popups.push({
      x: tower.x,
      y: tower.y - 38,
      vy: -24,
      text: '👑 CAMP AWAKE!',
      color: '#ffe278',
      size: 13,
      age: 0,
      duration: 1.2,
    });
  }

  state.popups.push({
    x: tower.x + (Math.random() - 0.5) * 18,
    y: tower.y - 24,
    vy: -28,
    text: `-${Math.round(amount)}`,
    color: attackerSide === 'player' ? '#ffe078' : '#ff8c80',
    size: 13,
    age: 0,
    duration: 0.72,
  });

  if (tower.hp <= 0) {
    tower.destroyed = true;
    tower.collapseTimer = 0.78;
    state.cameraShake = Math.max(state.cameraShake, 9.5);
    state.hitStopTimer = Math.max(state.hitStopTimer, 0.085);
    spawnTowerCollapseDebris(state, tower);
    state.rings.push({
      x: tower.x,
      y: tower.y,
      radius: 16,
      maxRadius: 120,
      color: '#ffd670',
      age: 0,
      duration: 0.85,
    });
    state.audioEvents.push('star');

    // Wake up the defender's Commander Camp when an Outpost falls!
    const king = state.towers.find((t) => t.side === tower.side && t.slot === 'king');
    if (king && !king.destroyed) king.awake = true;

    if (tower.side === 'enemy') {
      if (tower.slot === 'king') {
        state.playerCrowns = 3;
        finishMatch(state, 'player', true, state.overtime);
      } else {
        state.playerCrowns = Math.min(2, state.playerCrowns + 1);
        state.playerGold = Math.min(state.maxGold, state.playerGold + 2.0);
        if (state.overtime) {
          finishMatch(state, 'player', false, true);
          return;
        }
        state.announcement = {
          text: `★ ${tower.slot.toUpperCase()} OUTPOST DESTROYED!`,
          sub: '+2 Gold Surge · Forward Pocket UNLOCKED inside enemy lines!',
          timer: 2.6,
          color: '#88f7a6',
        };
      }
    } else {
      if (tower.slot === 'king') {
        state.enemyCrowns = 3;
        finishMatch(state, 'enemy', true, state.overtime);
      } else {
        state.enemyCrowns = Math.min(2, state.enemyCrowns + 1);
        if (state.overtime) {
          finishMatch(state, 'enemy', false, true);
          return;
        }
        state.announcement = {
          text: `⚠ YOUR ${tower.slot.toUpperCase()} OUTPOST FELL!`,
          sub: `${state.arena.playerCommander}’s Camp enters the fight!`,
          timer: 2.4,
          color: '#ff8a7d',
        };
      }
    }
  }
}

function damageFighter(
  state: RoyaleState,
  target: FighterState,
  amount: number,
  fromX: number,
  fromY: number,
  labelOverride?: string,
  colorOverride?: string,
  knockOverride?: number,
): void {
  if (target.hp <= 0) return;

  // Thermopylae Historical Strategy: Phalanx Wall Armor inside the Sea Gate Choke (-40% dmg taken for Shields/Spears!)
  let finalAmount = amount;
  if (
    state.arena.id === 'thermopylae' &&
    (target.cardId === 'shields' || target.cardId === 'spears') &&
    state.arena.zones.some(
      (z) => z.kind === 'choke' && target.x >= z.x && target.x <= z.x + z.w && target.y >= z.y && target.y <= z.y + z.h,
    )
  ) {
    finalAmount *= 0.6;
    if (target.side === 'player') state.strategyPoints += 0.35;
  }

  // Active Commander Power: 300 Shield Lock (-55% Damage Taken & Knockback Immunity!)
  const spartanLockActive =
    target.side === 'player' && state.powerActiveTimer > 0 && state.arena.commanderPower.id === 'spartan_lock';
  if (spartanLockActive) {
    finalAmount *= 0.45;
  }

  target.hp -= finalAmount;
  target.hitFlash = 0.16;
  emitHitSpark(
    state,
    target.x,
    target.y - target.scale * 0.42,
    labelOverride ? 18 : 13,
    colorOverride ?? '#fff4b8',
  );

  // Crisp directional knockback! (300 Shield Lock makes Spartans immovable!)
  const dx = target.x - fromX;
  const dy = target.y - fromY;
  const d = Math.hypot(dx, dy) || 1;
  const knockMag = spartanLockActive ? 0 : knockOverride ?? (target.isHeavy ? 5 : 9);
  target.knockX = (dx / d) * knockMag;
  target.knockY = (dy / d) * knockMag;

  state.popups.push({
    x: target.x + (Math.random() - 0.5) * 12,
    y: target.y - target.scale * 0.62,
    vy: -32,
    text: labelOverride ?? `-${Math.round(finalAmount)}`,
    color: colorOverride ?? (target.side === 'enemy' ? '#fff0b3' : '#ff9c92'),
    size: labelOverride ? 13 : 11.5,
    age: 0,
    duration: labelOverride ? 0.95 : 0.65,
  });

  if (target.hp <= 0) {
    if (target.side === 'enemy') {
      state.enemyUnitsSlain++;
      state.playerGold = Math.min(state.maxGold, state.playerGold + 0.14);
    }
    if (state.dyingFighters.length < 24) {
      state.dyingFighters.push({
        id: target.id,
        cardId: target.cardId,
        side: target.side,
        spriteKey: target.spriteKey,
        x: target.x,
        y: target.y,
        prevX: target.x,
        prevY: target.y,
        vx: (dx / d) * 72,
        vy: (dy / d) * 72,
        facing: target.facing,
        scale: target.scale,
        isMounted: target.isMounted,
        age: 0,
        duration: 0.58,
      });
    }
    state.rings.push({
      x: target.x,
      y: target.y,
      radius: 6,
      maxRadius: 26,
      color: target.side === 'enemy' ? '#ffd984' : '#ff7b6b',
      age: 0,
      duration: 0.4,
    });
  }
}

function stepEnemyAI(state: RoyaleState, dt: number): void {
  // Precision-calibrated Historical Commander AI (punishes spam, tense ~40-60% vs casual, ~90-100% vs historical strategy!)
  const aiScale = state.doubleGold ? 1.01 : state.timeElapsed < 18 ? 0.90 : 0.96;
  const rate = BASE_GOLD_RATE * (state.doubleGold ? 2.0 : 1.0) * aiScale;
  state.enemyGold = Math.min(state.maxGold, state.enemyGold + rate * dt);

  state.enemyThinkTimer -= dt;
  if (state.enemyThinkTimer > 0) return;
  state.enemyThinkTimer = state.doubleGold ? 1.20 : 1.65;

  // Inspect board threats
  const playerLeft = state.fighters.filter((f) => f.side === 'player' && f.hp > 0 && f.lane === 'left');
  const playerRight = state.fighters.filter((f) => f.side === 'player' && f.hp > 0 && f.lane === 'right');
  const urgentLeft = playerLeft.some((f) => f.y < 360);
  const urgentRight = playerRight.some((f) => f.y < 360);
  const cavThreat = state.fighters.find((f) => f.side === 'player' && f.hp > 0 && f.isMounted && f.y < 430);
  const clusterArchers = state.fighters.filter((f) => f.side === 'player' && f.hp > 0 && f.weapon === 'bow');

  let chosenIdx = -1;
  let dropX = state.arena.bridges[0].x;
  let dropY = 260;

  // 1. Counter Cavalry with Spears!
  if (cavThreat) {
    const sIdx = state.enemyHand.indexOf('spears');
    if (sIdx >= 0 && state.enemyGold >= getCardDef(state.arena, 'enemy', 'spears').cost) {
      chosenIdx = sIdx;
      dropX = cavThreat.x;
      dropY = clamp(cavThreat.y - 68, 215, 325);
    }
  }

  // 2. Volley clustered player archers (2+ archers)!
  if (chosenIdx < 0 && clusterArchers.length >= 2) {
    const vIdx = state.enemyHand.indexOf('volley');
    if (vIdx >= 0 && state.enemyGold >= getCardDef(state.arena, 'enemy', 'volley').cost) {
      chosenIdx = vIdx;
      dropX = clusterArchers[0].x;
      dropY = clusterArchers[0].y;
    }
  }

  // 3. Defend whichever lane is under pressure
  if (chosenIdx < 0 && (urgentLeft || urgentRight)) {
    const defLane = urgentLeft ? 'left' : 'right';
    const prefer: CardId[] = ['shields', 'spears', 'archers', 'lancer'];
    for (const cid of prefer) {
      const idx = state.enemyHand.indexOf(cid);
      if (idx >= 0 && state.enemyGold >= getCardDef(state.arena, 'enemy', cid).cost) {
        chosenIdx = idx;
        dropX = defLane === 'left' ? state.arena.bridges[0].x : state.arena.bridges[1].x;
        dropY = cid === 'archers' ? 215 : 295;
        break;
      }
    }
  }

  // 4. Launch proactive historical-doctrine push when Gold >= 6.5!
  if (chosenIdx < 0 && state.enemyGold >= (state.doubleGold ? 5.0 : 6.5)) {
    // Each historical commander fights like their real-world army!
    let pickRight: boolean;
    if (state.arena.id === 'thermopylae') {
      // Xerxes hammers the Sea Gate AND relentlessly tests the Right Anopaea Goat Path if you ignore it!
      pickRight = playerRight.length === 0 ? Math.random() < 0.72 : Math.random() < 0.45;
    } else if (state.arena.id === 'cannae') {
      // Varro packs heavy Roman infantry onto whichever lane you're pushing (tempting a Double Envelopment!)
      pickRight = playerRight.length > playerLeft.length ? true : playerLeft.length > playerRight.length ? false : Math.random() > 0.5;
    } else {
      // Constable d'Albret charges French heavy chivalry down both lanes into the mud!
      pickRight = playerRight.length < playerLeft.length || (playerRight.length === playerLeft.length && Math.random() > 0.45);
    }
    const pushOrder: CardId[] =
      state.arena.id === 'agincourt'
        ? ['lancer', 'champion', 'shields', 'archers']
        : state.arena.id === 'thermopylae'
          ? (pickRight ? ['lancer', 'shields', 'archers', 'champion'] : ['shields', 'champion', 'archers', 'spears'])
          : ['shields', 'champion', 'spears', 'archers'];
    for (const cid of pushOrder) {
      const idx = state.enemyHand.indexOf(cid);
      if (idx >= 0 && state.enemyGold >= getCardDef(state.arena, 'enemy', cid).cost) {
        chosenIdx = idx;
        dropX = pickRight ? state.arena.bridges[1].x : state.arena.bridges[0].x;
        dropY = cid === 'archers' ? 195 : 260;
        break;
      }
    }
  }

  if (chosenIdx >= 0) {
    const cid = state.enemyHand[chosenIdx];
    const card = getCardDef(state.arena, 'enemy', cid);
    if (state.enemyGold >= card.cost) {
      state.enemyGold -= card.cost;
      spawnCardOnField(state, 'enemy', card, dropX, dropY);
      cycleHand(state.enemyHand, state.enemyQueue, chosenIdx);
    }
  }
}

function pickGoalTowerForUnit(state: RoyaleState, side: Side, lane: 'left' | 'right'): TowerState | null {
  const enemySide: Side = side === 'player' ? 'enemy' : 'player';
  const sameLaneOutpost = state.towers.find((t) => t.side === enemySide && t.slot === lane && !t.destroyed);
  const king = state.towers.find((t) => t.side === enemySide && t.slot === 'king' && !t.destroyed);
  const otherOutpost = state.towers.find((t) => t.side === enemySide && t.slot !== lane && t.slot !== 'king' && !t.destroyed);
  return sameLaneOutpost ?? king ?? otherOutpost ?? null;
}

function selectBestBridge(arena: ArenaDef, fromX: number, goalX: number): BridgeDef {
  const b0 = arena.bridges[0];
  const b1 = arena.bridges[1];
  const cost0 = Math.abs(fromX - b0.x) + Math.abs(goalX - b0.x) * 0.45;
  const cost1 = Math.abs(fromX - b1.x) + Math.abs(goalX - b1.x) * 0.45;
  return cost0 <= cost1 ? b0 : b1;
}

function onSameBridgeSpan(arena: ArenaDef, x1: number, x2: number, radius: number): boolean {
  for (const br of arena.bridges) {
    const hw = getBridgeCorridorHalfWidth(br, radius) + 4;
    if (Math.abs(x1 - br.x) <= hw && Math.abs(x2 - br.x) <= hw) return true;
  }
  return false;
}

function needsRiverCrossing(
  arena: ArenaDef,
  fromX: number,
  fromY: number,
  goalX: number,
  goalY: number,
  radius = 14,
): boolean {
  if (onSameBridgeSpan(arena, fromX, goalX, radius)) return false;
  const riverFrom = getRiverCenterY(arena, fromX);
  const riverGoal = getRiverCenterY(arena, goalX);
  const riverHalf = getRiverHalfWidth(arena);
  const onNorthLand = fromY < riverFrom - riverHalf - 4;
  const onSouthLand = fromY > riverFrom + riverHalf + 4;
  const onBridge = isOnBridgeCorridor(arena, fromX, radius);
  if (onSouthLand && goalY < riverGoal + riverHalf - 6 && !onBridge) return true;
  if (onNorthLand && goalY > riverGoal - riverHalf + 6 && !onBridge) return true;
  if (goalY < riverGoal - 10 && !onNorthLand) return true;
  if (goalY > riverGoal + 10 && !onSouthLand) return true;
  return false;
}

function routePointAcrossRiver(
  arena: ArenaDef,
  fromX: number,
  fromY: number,
  goalX: number,
  goalY: number,
  radius = 14,
): { x: number; y: number; bridgeX?: number } {
  if (!needsRiverCrossing(arena, fromX, fromY, goalX, goalY, radius)) {
    return { x: goalX, y: goalY };
  }
  const bridge = selectBestBridge(arena, fromX, goalX);
  const riverBridge = getRiverCenterY(arena, bridge.x);
  const dir = goalY < fromY ? -1 : 1;
  const entryY = riverBridge - dir * 46;
  const exitY = riverBridge + dir * 46;
  const halfW = getBridgeCorridorHalfWidth(bridge, radius);
  const dxBridge = Math.abs(fromX - bridge.x);
  const onStartSide = dir < 0 ? fromY > riverBridge : fromY < riverBridge;

  if (onStartSide && dxBridge > halfW + 24) {
    return { x: bridge.x, y: entryY, bridgeX: bridge.x };
  }
  if (onStartSide && dxBridge > Math.max(8, halfW - 2)) {
    return { x: bridge.x, y: riverBridge - dir * 14, bridgeX: bridge.x };
  }
  return { x: bridge.x, y: exitY, bridgeX: bridge.x };
}

function getWaypointForFighter(state: RoyaleState, f: FighterState): { x: number; y: number; tower: TowerState | null } {
  const goalTower = pickGoalTowerForUnit(state, f.side, f.lane);
  if (!goalTower) return { x: state.arena.width * 0.5, y: f.side === 'player' ? 80 : state.arena.height - 80, tower: null };

  const routed = routePointAcrossRiver(state.arena, f.x, f.y, goalTower.x, goalTower.y, f.radius);
  return { x: routed.x, y: routed.y, tower: goalTower };
}

export function getPredictedMarchPath(state: RoyaleState, card: CardDef, x: number, y: number): Array<{ x: number; y: number }> {
  if (card.kind === 'spell') return [{ x, y }];
  const lane: 'left' | 'right' = x < state.arena.width * 0.5 ? 'left' : 'right';
  const goalTower = pickGoalTowerForUnit(state, 'player', lane);
  const goalX = goalTower ? goalTower.x : state.arena.width * 0.5;
  const goalY = goalTower ? goalTower.y : 80;
  const pts: Array<{ x: number; y: number }> = [{ x, y }];
  const radius = card.unit?.radius ?? 14;

  if (needsRiverCrossing(state.arena, x, y, goalX, goalY, radius)) {
    const bridge = selectBestBridge(state.arena, x, goalX);
    const riverBridge = getRiverCenterY(state.arena, bridge.x);
    const dir = goalY < y ? -1 : 1;
    const entry = { x: bridge.x, y: riverBridge - dir * 46 };
    const exit = { x: bridge.x, y: riverBridge + dir * 46 };
    const onOwnSideOfEntry = dir < 0 ? y > entry.y + 6 : y < entry.y - 6;
    if (onOwnSideOfEntry && Math.hypot(x - entry.x, y - entry.y) > 14) {
      pts.push(entry);
    }
    if (dir < 0 ? y > exit.y + 6 : y < exit.y - 6) {
      pts.push(exit);
    }
  }
  pts.push({ x: goalX, y: goalY });
  return pts;
}

function executeFighterStrike(state: RoyaleState, f: FighterState): void {
  const foeFighter = f.targetId !== null ? state.fighters.find((x) => x.id === f.targetId && x.hp > 0) : null;
  const foeTower = f.targetTowerId ? state.towers.find((t) => t.id === f.targetTowerId && !t.destroyed) : null;
  if (!foeFighter && !foeTower) return;

  const tx = foeFighter ? foeFighter.x : foeTower!.x;
  const ty = foeFighter ? foeFighter.y : foeTower!.y;
  f.facing = Math.atan2(ty - f.y, tx - f.x);

  // Historical Strategy & Co-Op Combined-Arms Bonuses!
  const coopMult = f.coopBuffed ? 1.18 : 1.0;
  const hornDmgMult =
    f.side === 'player' && state.powerActiveTimer > 0 && state.arena.commanderPower.id === 'hannibal_horn' ? 1.22 : 1.0;

  // Cannae Historical Strategy: Double Envelopment (+35% when BOTH wings cross the Aufidus into enemy territory!)
  let envelopMult = 1.0;
  if (state.arena.id === 'cannae') {
    const ry = state.arena.riverY;
    const hasLeft = state.fighters.some((a) => a.side === f.side && a.hp > 0 && a.x < state.arena.width * 0.44 && (f.side === 'player' ? a.y < ry + 24 : a.y > ry - 24));
    const hasRight = state.fighters.some((a) => a.side === f.side && a.hp > 0 && a.x > state.arena.width * 0.56 && (f.side === 'player' ? a.y < ry + 24 : a.y > ry - 24));
    if (hasLeft && hasRight) envelopMult = 1.35;
  }

  // Agincourt Historical Strategy: Mud Snipe (+45% Bow damage against Mud-Bogged heavy/mounted foes!)
  const mudSnipeMult =
    state.arena.id === 'agincourt' && f.weapon === 'bow' && foeFighter && foeFighter.inMud && (foeFighter.isHeavy || foeFighter.isMounted)
      ? 1.45
      : 1.0;

  if (f.weapon === 'bow') {
    const highGroundMult = f.onHighGround ? 1.32 : 1.0;
    if (f.side === 'player') {
      if (mudSnipeMult > 1.1) state.strategyPoints += 0.7;
      if (envelopMult > 1.1) state.strategyPoints += 0.5;
      if (state.arena.id === 'thermopylae' && f.onHighGround) state.strategyPoints += 0.45;
    }
    const dist = Math.hypot(tx - f.x, ty - f.y);
    state.projectiles.push({
      id: nextProjId++,
      side: f.side,
      kind: f.projectileKind ?? 'arrow',
      startX: f.x,
      startY: f.y - 16,
      x: f.x,
      y: f.y - 16,
      targetX: tx,
      targetY: ty - 10,
      prevX: f.x,
      prevY: f.y - 16,
      prevT: 0,
      t: 0,
      duration: clamp(dist / 360, 0.22, 0.55),
      arcHeight: clamp(dist * 0.22, 16, 48),
      damage: f.damage * highGroundMult * coopMult * envelopMult * mudSnipeMult * hornDmgMult,
      targetFighterId: foeFighter?.id ?? null,
      targetTowerId: foeTower?.id ?? null,
    });
    if (f.side === 'player' && mudSnipeMult > 1.1 && foeFighter) {
      state.popups.push({
        x: foeFighter.x,
        y: foeFighter.y - foeFighter.scale * 0.8,
        vy: -34,
        text: '🏹 MUD SNIPE!',
        color: '#8effb2',
        size: 11,
        age: 0,
        duration: 0.72,
      });
    }
    state.audioEvents.push('arrow');
    return;
  }

  // Melee Full-Swing Strike!
  const isCharged = f.chargeMult > 1 && f.chargeProgress >= 0.98;
  const isSiegeTower = Boolean(foeTower && (f.targetsBuildingsOnly || f.cardId === 'champion'));
  let dmg = f.damage * coopMult * envelopMult * hornDmgMult;
  let label: string | undefined;
  let col: string | undefined;

  if (isCharged) {
    // Cannae East Flank gives extra blistering cavalry charge impact!
    const flankBonus = f.onSpeedFlank ? 1.2 : 1.0;
    dmg *= f.chargeMult * flankBonus;
    f.chargeProgress = 0;
    label = `⚡ CHARGE -${Math.round(dmg)}!`;
    col = '#ffe169';
    state.cameraShake = Math.max(state.cameraShake, 3.8);
    state.hitStopTimer = Math.max(state.hitStopTimer, 0.042);
    state.audioEvents.push('charge');
  } else if (isSiegeTower) {
    dmg *= 1.35;
    state.cameraShake = Math.max(state.cameraShake, 3.2);
    state.audioEvents.push('clash');
    // Flying stone chips on every heavy siege blow!
    for (let i = 0; i < 4; i++) {
      const ang = Math.random() * Math.PI * 2;
      state.debris.push({
        x: foeTower!.x + (Math.random() - 0.5) * 18,
        y: foeTower!.y + (Math.random() - 0.5) * 10,
        z: 14 + Math.random() * 14,
        vx: Math.cos(ang) * (40 + Math.random() * 45),
        vy: Math.sin(ang) * (25 + Math.random() * 35),
        vz: 80 + Math.random() * 70,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 10,
        w: 6,
        h: 5,
        color: '#e5d6b8',
        shadeColor: '#9c8b6e',
        kind: 'stone',
        age: 0,
        duration: 0.55,
      });
    }
  } else if (foeFighter && foeFighter.isMounted && f.antiCavMult > 1.2) {
    dmg *= f.antiCavMult;
    label = `⚔ 2× CAV -${Math.round(dmg)}`;
    col = '#9effb0';
    state.audioEvents.push('clash');
  } else if (envelopMult > 1.1 && f.side === 'player') {
    state.strategyPoints += 0.6;
    label = `⚔ FLANK -${Math.round(dmg)}`;
    col = '#ffe278';
    state.audioEvents.push('clash');
  } else {
    state.audioEvents.push('clash');
  }

  // Spawn unmistakable gleaming steel Slash Arc!
  state.slashes.push({
    x: f.x + Math.cos(f.facing) * (f.radius * 0.7),
    y: f.y + Math.sin(f.facing) * (f.radius * 0.7) - 10,
    angle: f.facing,
    radius: (f.weapon === 'spear' || f.weapon === 'lance' ? 38 : 32),
    weapon: f.weapon,
    color: isCharged ? '#ffe584' : f.side === 'player' ? '#e8f6ff' : '#ffd8d2',
    age: 0,
    duration: 0.34,
    heavy: isCharged || f.weapon === 'axe' || f.weapon === 'lance',
  });

  if (foeFighter) {
    damageFighter(state, foeFighter, dmg, f.x, f.y, label, col);
  } else if (foeTower) {
    damageTower(state, foeTower, dmg, f.side);
  }

  // War Elephant AOE Stomp Shockwave & Heavy Knockback!
  if (f.spriteKey === 'c-elephant') {
    state.hitStopTimer = Math.max(state.hitStopTimer, 0.045);
    emitHitSpark(state, tx, ty, 24, '#ffe078');
    for (let d = 0; d < 4; d++) {
      const a = (d / 4) * Math.PI * 2 + 0.4;
      state.debris.push({
        x: tx + Math.cos(a) * 14,
        y: ty + Math.sin(a) * 12,
        z: 2,
        vx: Math.cos(a) * 44,
        vy: Math.sin(a) * 34,
        vz: 16,
        rot: 0,
        vrot: 0,
        w: 13,
        h: 8,
        color: '#f4ebd4',
        shadeColor: '#c4b596',
        kind: 'dust',
        age: 0,
        duration: 0.55,
      });
    }
    state.rings.push({
      x: tx,
      y: ty,
      radius: 12,
      maxRadius: 56,
      color: '#ffe078',
      age: 0,
      duration: 0.42,
    });
    const splashDmg = dmg * 0.45;
    for (const other of state.fighters) {
      if (other.side === f.side || other.hp <= 0 || other.spawnTimer > 0) continue;
      if (foeFighter && other.id === foeFighter.id) continue;
      if (Math.hypot(other.x - tx, other.y - ty) <= 48 + other.radius) {
        damageFighter(state, other, splashDmg, f.x, f.y, `-${Math.round(splashDmg)}`, '#ffe284', 16);
      }
    }
  }
}

function stepFighters(state: RoyaleState, dt: number): void {
  for (const f of state.fighters) {
    if (f.hp <= 0) continue;
    if (f.hitFlash > 0) f.hitFlash = Math.max(0, f.hitFlash - dt);
    f.knockX *= Math.pow(0.05, dt);
    f.knockY *= Math.pow(0.05, dt);

    if (f.spawnTimer > 0) {
      f.spawnTimer = Math.max(0, f.spawnTimer - dt);
      continue;
    }

    updateTerrainFlags(state, f);
    if (f.x < state.arena.width * 0.5 - 48) f.lane = 'left';
    else if (f.x > state.arena.width * 0.5 + 48) f.lane = 'right';

    // 1. Acquire / validate target (clean Clash Royale aggro + hysteresis + bank preference!)
    let targetFighter: FighterState | null = null;
    let targetTower: TowerState | null = null;

    if (!f.targetsBuildingsOnly) {
      const aggroR = Math.max(122, f.range + 42);
      const myRiver = getRiverCenterY(state.arena, f.x);
      const myOnBridge = isOnBridgeCorridor(state.arena, f.x, f.radius);
      let bestScore = aggroR;
      for (const other of state.fighters) {
        if (other.side === f.side || other.hp <= 0 || other.spawnTimer > 0) continue;
        const rawD = Math.hypot(other.x - f.x, other.y - f.y) - other.radius;
        if (rawD >= aggroR) continue;
        let score = rawD;
        if (other.id === f.targetId) score -= 18;
        if (f.weapon !== 'bow') {
          const otherRiver = getRiverCenterY(state.arena, other.x);
          const oppositeSides = (f.y < myRiver && other.y > otherRiver) || (f.y > myRiver && other.y < otherRiver);
          if (oppositeSides && !myOnBridge && !isOnBridgeCorridor(state.arena, other.x, other.radius)) {
            score += 64;
          }
        }
        if (score < bestScore) {
          bestScore = score;
          targetFighter = other;
        }
      }
    }

    const wp = getWaypointForFighter(state, f);
    if (!targetFighter) {
      targetTower = wp.tower;
    }

    f.targetId = targetFighter?.id ?? null;
    f.targetTowerId = targetTower?.id ?? null;

    // 2. Check if target is within crisp attack reach!
    let inReach = false;
    let aimX = wp.x;
    let aimY = wp.y;

    if (targetFighter) {
      const rawDist = Math.hypot(targetFighter.x - f.x, targetFighter.y - f.y);
      inReach = rawDist <= f.range + targetFighter.radius + 7;
      if (!inReach && f.weapon !== 'bow') {
        const routed = routePointAcrossRiver(state.arena, f.x, f.y, targetFighter.x, targetFighter.y, f.radius);
        aimX = routed.x;
        aimY = routed.y;
      } else {
        aimX = targetFighter.x;
        aimY = targetFighter.y;
      }
    } else if (targetTower) {
      aimX = wp.x;
      aimY = wp.y;
      const dist = Math.hypot(targetTower.x - f.x, targetTower.y - f.y);
      inReach = dist <= f.range + targetTower.radius + 7;
    }

    // 3. Explicit 4-Phase Full-Swing State Machine (Feet planted solidly while attacking — ZERO jostling!)
    const hornActive =
      f.side === 'player' && state.powerActiveTimer > 0 && state.arena.commanderPower.id === 'hannibal_horn';
    const animDt = hornActive ? dt * 1.25 : dt;

    if (f.animState === 'windup') {
      f.vx *= Math.pow(0.002, dt);
      f.vy *= Math.pow(0.002, dt);
      f.facing = lerpAngle(f.facing, Math.atan2(aimY - f.y, aimX - f.x), 14 * dt);
      f.animTimer -= animDt;
      if (f.animTimer <= 0) {
        f.animState = 'strike';
        f.animTimer = f.attackStrike;
        executeFighterStrike(state, f);
      }
      continue;
    }

    if (f.animState === 'strike') {
      f.vx = 0;
      f.vy = 0;
      f.animTimer -= animDt;
      if (f.animTimer <= 0) {
        f.animState = 'recover';
        f.animTimer = f.attackRecover;
      }
      continue;
    }

    if (f.animState === 'recover') {
      f.vx = 0;
      f.vy = 0;
      f.animTimer -= animDt;
      if (f.animTimer <= 0) {
        f.animState = 'march';
      }
      continue;
    }

    // State === 'march'
    if (inReach) {
      f.vx = 0;
      f.vy = 0;
      f.facing = lerpAngle(f.facing, Math.atan2(aimY - f.y, aimX - f.x), 18 * dt);
      f.animState = 'windup';
      f.animTimer = f.attackWindup;
      continue;
    }

    // Sleek Clash-of-Clans steering: smooth goal velocity + predictive tangential slide around allies!
    const dx = aimX - f.x;
    const dy = aimY - f.y;
    const d = Math.hypot(dx, dy) || 1;
    let spd = f.speed;
    if (f.inMud && (f.isHeavy || f.isMounted)) spd *= 0.50;
    if (f.onSpeedFlank && (f.isMounted || !f.isHeavy)) spd *= 1.30;
    if (hornActive) spd *= 1.28;
    if (f.chargeMult > 1) {
      f.chargeProgress = Math.min(1, f.chargeProgress + dt / 2.1);
      if (f.chargeProgress >= 0.98) spd *= 1.38;
    }

    let desiredVx = (dx / d) * spd;
    let desiredVy = (dy / d) * spd;
    const gnx = dx / d;
    const gny = dy / d;

    // Gentle riverbank funneling when a unit approaches the water outside a bridge corridor
    if (!isOnBridgeCorridor(state.arena, f.x, f.radius)) {
      const riverMid = getRiverCenterY(state.arena, f.x);
      const riverHalf = getRiverHalfWidth(state.arena);
      const bankDist = Math.abs(f.y - riverMid) - (riverHalf + f.radius * 0.52);
      const headingAcross = (f.y > riverMid && aimY < riverMid) || (f.y < riverMid && aimY > riverMid);
      if (headingAcross && bankDist >= -4 && bankDist < 14) {
        const pushAlong = Math.sign(aimX - f.x) || 1;
        desiredVx += pushAlong * spd * 0.45;
      }
    }

    const fRiverMid = getRiverCenterY(state.arena, f.x);
    const fRiverHalf = getRiverHalfWidth(state.arena);
    const nearBridge = Math.abs(f.y - fRiverMid) <= fRiverHalf + 42;

    // Predictive soft avoidance & smooth open-meadow tangential overtaking around allies!
    for (const other of state.fighters) {
      if (other.id === f.id || other.hp <= 0) continue;
      const ox = f.x - other.x;
      const oy = f.y - other.y;
      const dist = Math.hypot(ox, oy);
      const comfort = f.radius + other.radius + 17;
      if (dist > 0.1 && dist < comfort) {
        const weight = ((comfort - dist) / comfort) * spd * 0.95;
        if (other.side === f.side) {
          if (nearBridge) {
            desiredVx += (ox / dist) * weight * 0.32;
            desiredVy += (oy / dist) * weight * 0.55;
          } else {
            desiredVx += (ox / dist) * weight * 0.82;
            desiredVy += (oy / dist) * weight * 0.82;
            const aheadProj = -ox * gnx - oy * gny;
            if (aheadProj > dist * 0.25 && (f.speed > other.speed + 4 || other.animState !== 'march')) {
              const tx = -oy / dist;
              const ty = ox / dist;
              const dot = tx * gnx + ty * gny;
              const sign = Math.abs(dot) > 0.08 ? (dot >= 0 ? 1 : -1) : (f.id % 2 === 0 ? 1 : -1);
              desiredVx += tx * sign * weight * 0.58;
              desiredVy += ty * sign * weight * 0.58;
            }
          }
        } else {
          desiredVx += (ox / dist) * weight;
          desiredVy += (oy / dist) * weight;
        }
      }
    }
    // Smooth Tangential Castle-Skirting Steering (troops glide effortlessly around friendly & non-target castles!)
    for (const tw of state.towers) {
      if (tw.destroyed || tw.id === f.targetTowerId) continue;
      const ox = f.x - tw.x;
      const oy = f.y - tw.y;
      const dist = Math.hypot(ox, oy);
      const comfort = f.radius + tw.radius + 26;
      if (dist > 0.1 && dist < comfort) {
        const nx = ox / dist;
        const ny = oy / dist;
        const closeness = (comfort - dist) / comfort;
        // Outward clearance push
        desiredVx += nx * closeness * spd * 1.15;
        desiredVy += ny * closeness * spd * 1.15;
        // Smooth tangential glide picking whichever side curves toward our waypoint!
        const tx1 = -ny;
        const ty1 = nx;
        const dot1 = tx1 * gnx + ty1 * gny;
        const sign = dot1 >= 0 ? 1 : -1;
        desiredVx += tx1 * sign * closeness * spd * 1.45;
        desiredVy += ty1 * sign * closeness * spd * 1.45;
      }
    }

    // Clamp blended steering speed & interpolate velocity smoothly for sleek Clash feel
    const desMag = Math.hypot(desiredVx, desiredVy);
    if (desMag > spd) {
      desiredVx = (desiredVx / desMag) * spd;
      desiredVy = (desiredVy / desMag) * spd;
    }
    const blend = Math.min(1, 10.5 * dt);
    f.vx += (desiredVx - f.vx) * blend;
    f.vy += (desiredVy - f.vy) * blend;

    const nextPt = clampFighterPosition(state.arena, f.x + f.vx * dt, f.y + f.vy * dt, f.radius);
    f.x = nextPt.x;
    f.y = nextPt.y;

    const actualSpd = Math.hypot(f.vx, f.vy);
    if (actualSpd > 6) {
      f.facing = lerpAngle(f.facing, Math.atan2(f.vy, f.vx), 11 * dt);
      const prevPhase = f.stridePhase;
      f.stridePhase += dt * (actualSpd * (f.isMounted ? 0.205 : 0.195));

      // World-anchored footstep / hoofbeat dust puff on EVERY single step plant!
      if (Math.floor(prevPhase / Math.PI) !== Math.floor(f.stridePhase / Math.PI) && state.debris.length < 95) {
        const isElephant = f.spriteKey === 'c-elephant';
        const backX = -Math.cos(f.facing);
        const backY = -Math.sin(f.facing);
        state.debris.push({
          x: f.x + backX * (f.isMounted ? 10 : 6) + (Math.random() - 0.5) * 6,
          y: f.y + backY * (f.isMounted ? 8 : 5) + 3,
          z: 1,
          vx: backX * (f.isMounted ? 26 : 14) + (Math.random() - 0.5) * 10,
          vy: backY * (f.isMounted ? 18 : 10) + (Math.random() - 0.5) * 8,
          vz: isElephant ? 18 : f.isMounted ? 22 : 12,
          rot: 0,
          vrot: 0,
          w: isElephant ? 11 : f.isMounted ? 8.5 : 5.5,
          h: 6,
          color: f.inMud ? '#8c6945' : '#f4ebd4',
          shadeColor: '#c4b596',
          kind: 'dust',
          age: 0,
          duration: isElephant ? 0.52 : f.isMounted ? 0.44 : 0.34,
        });
        if (isElephant) {
          // Subtle heavy earth-stomp shock ring on every War Elephant step!
          state.rings.push({
            x: f.x,
            y: f.y + 3,
            radius: 8,
            maxRadius: 28,
            color: '#f4e8c6',
            age: 0,
            duration: 0.35,
          });
        }
      }
    }
  }

  // 3b. Combined-Arms Co-Op Synergy Check (Tank/Melee + Ranged/Cavalry pushing together = +20% Co-Op Push!)
  const aliveList = state.fighters.filter((f) => f.hp > 0 && f.spawnTimer <= 0);
  for (const f of aliveList) {
    let buffed = false;
    const isSupportOrCav = f.weapon === 'bow' || f.isMounted;
    for (const ally of aliveList) {
      if (ally.id === f.id || ally.side !== f.side) continue;
      const allyIsTank = ally.cardId === 'shields' || ally.cardId === 'spears' || ally.cardId === 'champion';
      const allyIsSupport = ally.weapon === 'bow' || ally.isMounted;
      if ((isSupportOrCav && allyIsTank) || (!isSupportOrCav && allyIsSupport)) {
        if (Math.hypot(ally.x - f.x, ally.y - f.y) <= 125) {
          buffed = true;
          break;
        }
      }
    }
    f.coopBuffed = buffed;
  }

  // 4. Clean Symmetric Capped Separation (resolves overlaps smoothly without cascade snaps or river shoves!)
  const living = state.fighters.filter((f) => f.hp > 0);
  const sepX = new Float32Array(living.length);
  const sepY = new Float32Array(living.length);
  for (let i = 0; i < living.length; i++) {
    const a = living[i];
    for (let j = i + 1; j < living.length; j++) {
      const c = living[j];
      const sameSideBridge =
        a.side === c.side &&
        Math.abs(a.y - getRiverCenterY(state.arena, a.x)) <= getRiverHalfWidth(state.arena) + 34 &&
        Math.abs(c.y - getRiverCenterY(state.arena, c.x)) <= getRiverHalfWidth(state.arena) + 34;
      const pad = sameSideBridge ? 2 : a.side === c.side ? 7 : 9;
      const minD = a.radius + c.radius + pad;
      const dx = c.x - a.x;
      const dy = c.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= minD * minD) continue;
      const d = Math.sqrt(d2) || 0.01;
      const overlap = minD - d;
      const nx = dx / d;
      const ny = dy / d;
      // Planted attackers resist being pushed so swings look rock-steady!
      const aWeight = a.animState === 'march' ? 0.55 : 0.2;
      const cWeight = c.animState === 'march' ? 0.55 : 0.2;
      const sumW = aWeight + cWeight || 1;
      const pushA = overlap * (aWeight / sumW) * 0.65;
      const pushC = overlap * (cWeight / sumW) * 0.65;
      const pushXScale = sameSideBridge ? 0.55 : 1.0;
      sepX[i] -= nx * pushA * pushXScale;
      sepY[i] -= ny * pushA;
      sepX[j] += nx * pushC * pushXScale;
      sepY[j] += ny * pushC;
    }
  }

  for (let i = 0; i < living.length; i++) {
    const a = living[i];
    let sx = sepX[i];
    let sy = sepY[i];
    const sMag = Math.hypot(sx, sy);
    if (sMag > 3.6) {
      sx = (sx / sMag) * 3.6;
      sy = (sy / sMag) * 3.6;
    }
    const paSep = clampFighterPosition(state.arena, a.x + sx, a.y + sy, a.radius);
    a.x = paSep.x;
    a.y = paSep.y;

    for (const tw of state.towers) {
      if (tw.destroyed) continue;
      const minD = a.radius + tw.radius + 3;
      const dx = a.x - tw.x;
      const dy = a.y - tw.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= minD * minD) continue;
      const d = Math.sqrt(d2) || 0.01;
      const push = minD - d;
      const pa = clampFighterPosition(state.arena, a.x + (dx / d) * push, a.y + (dy / d) * push, a.radius);
      a.x = pa.x;
      a.y = pa.y;
    }
  }

  // Prune dead fighters
  state.fighters = state.fighters.filter((f) => f.hp > 0);
}

function spawnTowerCollapseDebris(state: RoyaleState, tower: TowerState): void {
  const isPlayer = tower.side === 'player';
  const bannerCol = isPlayer ? state.arena.playerColor : state.arena.enemyColor;
  const stoneLight = state.arena.id === 'agincourt' ? '#cbc5b8' : state.arena.id === 'cannae' && isPlayer ? '#ebd29b' : '#ebe0c4';
  const stoneDark = state.arena.id === 'agincourt' ? '#8f887a' : state.arena.id === 'cannae' && isPlayer ? '#b58d4d' : '#b8a582';

  // 16 spinning 3D stone & timber chunks exploding outward and bouncing onto the grass!
  const chunkCount = tower.slot === 'king' ? 22 : 15;
  for (let i = 0; i < chunkCount; i++) {
    const ang = (i / chunkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
    const spd = 45 + Math.random() * 115;
    const isWood = i % 4 === 1;
    const isCloth = i === 0 || i === 5;
    state.debris.push({
      x: tower.x + (Math.random() - 0.5) * 28,
      y: tower.y + (Math.random() - 0.5) * 18,
      z: 18 + Math.random() * 44,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd * 0.72,
      vz: 95 + Math.random() * 130,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 12,
      w: isWood ? 14 : isCloth ? 11 : 7 + Math.random() * 7,
      h: isWood ? 4.5 : isCloth ? 7 : 6 + Math.random() * 5,
      color: isCloth ? bannerCol : isWood ? '#8c5a2b' : stoneLight,
      shadeColor: isCloth ? '#201810' : isWood ? '#523214' : stoneDark,
      kind: isCloth ? 'banner' : isWood ? 'wood' : 'stone',
      age: 0,
      duration: 1.05 + Math.random() * 0.5,
    });
  }

  // 10 billowing cartoon collapse dust clouds!
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * Math.PI * 2 + Math.random() * 0.3;
    const spd = 24 + Math.random() * 48;
    state.debris.push({
      x: tower.x + Math.cos(ang) * 12,
      y: tower.y + Math.sin(ang) * 8,
      z: 8 + Math.random() * 18,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd * 0.65,
      vz: 26 + Math.random() * 34,
      rot: 0,
      vrot: 0,
      w: 14 + Math.random() * 12,
      h: 14,
      color: '#f2e8d4',
      shadeColor: '#c7b89c',
      kind: 'dust',
      age: 0,
      duration: 0.72 + Math.random() * 0.35,
    });
  }
}

function stepTowers(state: RoyaleState, dt: number): void {
  for (const tw of state.towers) {
    if (tw.collapseTimer > 0) tw.collapseTimer = Math.max(0, tw.collapseTimer - dt);
    if (tw.destroyed) continue;
    if (tw.hitFlash > 0) tw.hitFlash = Math.max(0, tw.hitFlash - dt);
    if (tw.fireFlash > 0) tw.fireFlash = Math.max(0, tw.fireFlash - dt);
    if (!tw.awake) continue;

    tw.attackCd -= dt;
    if (tw.attackCd > 0) continue;

    let best: FighterState | null = null;
    let bestD = tw.range;
    for (const f of state.fighters) {
      if (f.side === tw.side || f.hp <= 0 || f.spawnTimer > 0) continue;
      const d = Math.hypot(f.x - tw.x, f.y - tw.y);
      if (d < bestD) {
        bestD = d;
        best = f;
      }
    }
    if (!best) continue;

    tw.attackCd = tw.attackRate;
    tw.fireFlash = 0.2;
    const dist = Math.hypot(best.x - tw.x, best.y - tw.y);
    state.projectiles.push({
      id: nextProjId++,
      side: tw.side,
      kind: 'tower_arrow',
      startX: tw.x,
      startY: tw.y - 28,
      x: tw.x,
      y: tw.y - 28,
      targetX: best.x,
      targetY: best.y - 12,
      prevX: tw.x,
      prevY: tw.y - 28,
      prevT: 0,
      t: 0,
      duration: clamp(dist / 420, 0.18, 0.45),
      arcHeight: clamp(dist * 0.18, 12, 36),
      damage: tw.damage,
      targetFighterId: best.id,
      targetTowerId: null,
    });
  }
}

function stepProjectiles(state: RoyaleState, dt: number): void {
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const p = state.projectiles[i];
    // Track moving target smoothly
    if (p.targetFighterId !== null) {
      const f = state.fighters.find((x) => x.id === p.targetFighterId && x.hp > 0);
      if (f) {
        p.targetX = f.x;
        p.targetY = f.y - 12;
      }
    }

    p.t += dt / p.duration;
    if (p.t < 1) {
      p.x = p.startX + (p.targetX - p.startX) * p.t;
      p.y = p.startY + (p.targetY - p.startY) * p.t;
      continue;
    }

    if (p.targetFighterId !== null) {
      const f = state.fighters.find((x) => x.id === p.targetFighterId && x.hp > 0);
      if (f) damageFighter(state, f, p.damage, p.startX, p.startY);
    } else if (p.targetTowerId) {
      const tw = state.towers.find((t) => t.id === p.targetTowerId && !t.destroyed);
      if (tw) damageTower(state, tw, p.damage, p.side);
    }
    if (p.kind !== 'stone') {
      const ang = Math.atan2(p.targetY - p.startY, p.targetX - p.startX);
      emitStuckArrow(
        state,
        p.targetX + (Math.random() - 0.5) * 8,
        p.targetY + 6 + (Math.random() - 0.5) * 6,
        ang,
      );
    }
    state.projectiles.splice(i, 1);
  }
}

function stepSpells(state: RoyaleState, dt: number): void {
  for (let i = state.spells.length - 1; i >= 0; i--) {
    const sp = state.spells[i];
    sp.age += dt;
    if (!sp.applied && sp.age >= 0.36) {
      sp.applied = true;
      state.cameraShake = Math.max(state.cameraShake, 4.2);
      state.audioEvents.push('clash');
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 + Math.random() * 0.5;
        const r = Math.random() * sp.radius * 0.72;
        emitStuckArrow(state, sp.x + Math.cos(a) * r, sp.y + Math.sin(a) * r, Math.PI * 0.62);
      }
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2 + Math.random() * 0.6;
        const r = sp.radius * 0.45 * Math.random();
        emitHitSpark(state, sp.x + Math.cos(a) * r, sp.y + Math.sin(a) * r - 6, 16, '#fff0a0');
      }

      for (const f of state.fighters) {
        if (f.side === sp.side || f.hp <= 0) continue;
        if (Math.hypot(f.x - sp.x, f.y - sp.y) <= sp.radius + f.radius) {
          const mudBonus = state.arena.id === 'agincourt' && f.inMud && (f.isHeavy || f.isMounted) ? 1.45 : 1.0;
          const total = Math.round(sp.damage * mudBonus);
          if (sp.side === 'player' && mudBonus > 1) state.strategyPoints += 0.9;
          damageFighter(state, f, total, sp.x, sp.y, mudBonus > 1 ? `🏹 MUD VOLLEY -${total}` : `🔥 -${total}`, '#ffcf66');
        }
      }
      for (const tw of state.towers) {
        if (tw.side === sp.side || tw.destroyed) continue;
        if (Math.hypot(tw.x - sp.x, tw.y - sp.y) <= sp.radius + tw.radius) {
          damageTower(state, tw, sp.towerDamage, sp.side);
        }
      }
    }
    if (sp.age >= sp.duration) {
      state.spells.splice(i, 1);
    }
  }
}

function stepStakes(state: RoyaleState, dt: number): void {
  for (let i = state.stakes.length - 1; i >= 0; i--) {
    const st = state.stakes[i];
    st.age += dt;
    if (st.hitFlash > 0) st.hitFlash = Math.max(0, st.hitFlash - dt);
    if (st.age >= st.duration || st.hp <= 0) {
      state.stakes.splice(i, 1);
      continue;
    }

    for (const f of state.fighters) {
      if (f.side !== 'enemy' || f.hp <= 0 || f.spawnTimer > 0) continue;
      if (Math.abs(f.x - st.x) <= st.w * 0.5 + f.radius * 0.5 && Math.abs(f.y - st.y) <= 18 + f.radius * 0.4) {
        if (f.hitFlash > 0.02) continue; // brief contact invuln after recoil
        const impaleDmg = f.isMounted ? 215 : f.isHeavy ? 155 : 110;
        damageFighter(state, f, impaleDmg, st.x, st.y + 40, `🪵 IMPALED -${impaleDmg}!`, '#9effb2');
        f.y = st.y - 28; // knock back onto north side of the stakes!
        f.vy = -52;
        st.hp -= f.isMounted ? 115 : 75;
        st.hitFlash = 0.18;
        state.strategyPoints += 1.4;
        state.cameraShake = Math.max(state.cameraShake, 2.8);
        state.audioEvents.push('clash');
        for (let k = 0; k < 4; k++) {
          state.debris.push({
            x: f.x + (Math.random() - 0.5) * 14,
            y: st.y,
            z: 8 + Math.random() * 8,
            vx: (Math.random() - 0.5) * 90,
            vy: -30 - Math.random() * 40,
            vz: 70 + Math.random() * 60,
            rot: Math.random() * Math.PI,
            vrot: (Math.random() - 0.5) * 12,
            w: 10,
            h: 3.5,
            color: '#9c6b3b',
            shadeColor: '#543517',
            kind: 'wood',
            age: 0,
            duration: 0.55,
          });
        }
      }
    }
  }
}

function updateStrategyCallout(state: RoyaleState): void {
  const a = state.arena;
  const players = state.fighters.filter((f) => f.side === 'player' && f.hp > 0 && f.spawnTimer <= 0);
  const enemies = state.fighters.filter((f) => f.side === 'enemy' && f.hp > 0 && f.spawnTimer <= 0);
  for (const f of state.fighters) f.strategyBuff = null;

  if (a.id === 'cannae') {
    const leftWing = players.filter((f) => f.x < a.width * 0.44 && f.y < a.riverY + 24);
    const rightWing = players.filter((f) => f.x > a.width * 0.56 && f.y < a.riverY + 24);
    if (leftWing.length > 0 && rightWing.length > 0) {
      for (const f of players) f.strategyBuff = 'envelop';
      state.strategyCallout = {
        id: 'envelop',
        label: '⚔ DOUBLE ENVELOPMENT!',
        sub: 'Both Wings Active · +35% Flank DMG',
        color: '#ffe066',
      };
      return;
    }
  } else if (a.id === 'agincourt') {
    const boggedFoes = enemies.filter((f) => f.inMud && (f.isHeavy || f.isMounted));
    const myBows = players.filter((f) => f.weapon === 'bow');
    if (boggedFoes.length > 0 && (myBows.length > 0 || state.stakes.length > 0)) {
      for (const b of myBows) b.strategyBuff = 'mud_snipe';
      state.strategyCallout = {
        id: 'mud_snipe',
        label: '🏹 MUD TRAP ACTIVE!',
        sub: 'Longbows & Volley +45% vs Mud-Bogged Foes',
        color: '#8effb2',
      };
      return;
    }
  } else {
    const chokeZone = a.zones.find((z) => z.kind === 'choke');
    const phalanxHolders = chokeZone
      ? players.filter(
          (f) =>
            (f.cardId === 'shields' || f.cardId === 'spears') &&
            f.x >= chokeZone.x &&
            f.x <= chokeZone.x + chokeZone.w &&
            f.y >= chokeZone.y &&
            f.y <= chokeZone.y + chokeZone.h,
        )
      : [];
    if (phalanxHolders.length > 0) {
      for (const p of phalanxHolders) p.strategyBuff = 'phalanx';
      state.strategyCallout = {
        id: 'phalanx',
        label: '🛡 PHALANX WALL LOCKED!',
        sub: 'Sea Gate Choke · -40% Damage Taken',
        color: '#ffca78',
      };
      return;
    }
  }
  state.strategyCallout = null;
}

function finishMatch(state: RoyaleState, winner: Side, instantKingKill = false, suddenDeathWin = false): void {
  if (state.outcome) return;
  const a = state.arena;
  const crowns = state.playerCrowns;
  const earnedHistorian = winner === 'player' && (state.strategyPoints >= 5.5 || (state.strategyPoints >= 3.5 && state.powerUses > 0));
  const historianBonus = earnedHistorian ? 100 : 0;
  const baseScore =
    winner === 'player'
      ? 540 + crowns * 115 + Math.round(state.timeLeft * 1.1) + historianBonus
      : 180 + crowns * 90;
  const score = clamp(baseScore, 120, 1000);

  state.audioEvents.push(winner === 'player' ? 'victory' : 'defeat');
  state.outcome = {
    winner,
    playerCrowns: state.playerCrowns,
    enemyCrowns: state.enemyCrowns,
    timeElapsed: state.timeElapsed,
    score,
    title:
      winner === 'player'
        ? instantKingKill
          ? `3-STAR CRUSHING VICTORY!`
          : suddenDeathWin
            ? `⚡ SUDDEN-DEATH VICTORY!`
            : `VICTORY AT ${a.name.toUpperCase()}!`
        : suddenDeathWin
          ? `SUDDEN-DEATH DEFEAT`
          : `${a.enemyCommander.toUpperCase()} PREVAILS`,
    subtitle:
      winner === 'player'
        ? instantKingKill
          ? `You smashed ${a.enemyCommander}’s Command Camp!`
          : suddenDeathWin
            ? `Clutch overtime castle takedown (${state.playerCrowns}–${state.enemyCrowns} Stars)!`
            : `You out-commanded ${a.enemyFaction} (${state.playerCrowns}–${state.enemyCrowns} Stars)!`
        : `${a.enemyFaction} broke your lines (${state.playerCrowns}–${state.enemyCrowns} Stars).`,
    cardsPlayed: state.cardsPlayed,
    enemyUnitsSlain: state.enemyUnitsSlain,
    suddenDeathWin,
    historianMedal: earnedHistorian ? a.historianMedal : null,
  };
}

export function stepRoyaleSim(state: RoyaleState, dt = ROYALE_DT): void {
  if (state.paused || state.outcome) return;

  if (state.announcement) {
    state.announcement.timer -= dt;
    if (state.announcement.timer <= 0) state.announcement = null;
  }

  // Wait cleanly for player's first card drop OR auto-start after 0s once started!
  if (!state.started) return;

  for (const f of state.fighters) {
    f.prevX = f.x;
    f.prevY = f.y;
    f.prevFacing = f.facing;
    f.prevStridePhase = f.stridePhase;
  }
  for (const p of state.projectiles) {
    p.prevX = p.x;
    p.prevY = p.y;
    p.prevT = p.t;
  }
  for (const df of state.dyingFighters) {
    df.prevX = df.x;
    df.prevY = df.y;
  }

  state.timeElapsed += dt;
  state.timeLeft = Math.max(0, state.timeLeft - dt);
  if (state.powerCooldown > 0) state.powerCooldown = Math.max(0, state.powerCooldown - dt);
  if (state.powerActiveTimer > 0) state.powerActiveTimer = Math.max(0, state.powerActiveTimer - dt);

  // Final 45 seconds -> 2× GOLD FEVER!
  if (!state.doubleGold && state.timeLeft <= 45) {
    state.doubleGold = true;
    state.audioEvents.push('rally');
    state.announcement = {
      text: '⚡ 2× GOLD FEVER!',
      sub: 'Final 45 seconds — Gold fills twice as fast!',
      timer: 2.6,
      color: '#ffe066',
    };
  }

  // Regenerate Player Gold smoothly!
  const rate = BASE_GOLD_RATE * (state.doubleGold ? 2.0 : 1.0);
  state.playerGold = Math.min(state.maxGold, state.playerGold + rate * dt);

  stepEnemyAI(state, dt);
  stepFighters(state, dt);
  stepStakes(state, dt);
  stepTowers(state, dt);
  stepProjectiles(state, dt);
  stepSpells(state, dt);
  updateStrategyCallout(state);

  // Smooth Supercell trailing white-gold damage bar drain!
  for (const tw of state.towers) {
    if (tw.destroyed) {
      tw.trailHp = 0;
      continue;
    }
    if (tw.trailHp < tw.hp) tw.trailHp = tw.hp;
    else if (tw.hitFlash <= 0.08 && tw.trailHp > tw.hp) {
      tw.trailHp = Math.max(tw.hp, tw.trailHp - tw.maxHp * 0.58 * dt);
    }
  }
  for (const f of state.fighters) {
    if (f.trailHp < f.hp) f.trailHp = f.hp;
    else if (f.hitFlash <= 0.07 && f.trailHp > f.hp) {
      f.trailHp = Math.max(f.hp, f.trailHp - f.maxHp * 0.75 * dt);
    }
  }

  // VFX decay
  for (let i = state.slashes.length - 1; i >= 0; i--) {
    state.slashes[i].age += dt;
    if (state.slashes[i].age >= state.slashes[i].duration) state.slashes.splice(i, 1);
  }
  for (let i = state.rings.length - 1; i >= 0; i--) {
    state.rings[i].age += dt;
    if (state.rings[i].age >= state.rings[i].duration) state.rings.splice(i, 1);
  }
  for (let i = state.hitSparks.length - 1; i >= 0; i--) {
    state.hitSparks[i].age += dt;
    if (state.hitSparks[i].age >= state.hitSparks[i].duration) state.hitSparks.splice(i, 1);
  }
  for (let i = state.stuckArrows.length - 1; i >= 0; i--) {
    state.stuckArrows[i].age += dt;
    if (state.stuckArrows[i].age >= state.stuckArrows[i].duration) state.stuckArrows.splice(i, 1);
  }
  for (let i = state.dyingFighters.length - 1; i >= 0; i--) {
    const df = state.dyingFighters[i];
    df.age += dt;
    df.x += df.vx * dt;
    df.y += df.vy * dt;
    df.vx *= Math.pow(0.08, dt);
    df.vy *= Math.pow(0.08, dt);
    if (df.age >= df.duration) state.dyingFighters.splice(i, 1);
  }
  for (let i = state.debris.length - 1; i >= 0; i--) {
    const d = state.debris[i];
    d.age += dt;
    if (d.age >= d.duration) {
      state.debris.splice(i, 1);
      continue;
    }
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    if (d.kind === 'dust') {
      d.z += d.vz * dt;
      d.vx *= Math.pow(0.25, dt);
      d.vy *= Math.pow(0.25, dt);
      d.w += 18 * dt;
    } else {
      d.vz -= 420 * dt; // snappy cartoon gravity!
      d.z += d.vz * dt;
      d.rot += d.vrot * dt;
      if (d.z <= 0) {
        d.z = 0;
        d.vz = Math.abs(d.vz) * 0.34; // realistic rubble bounce on grass!
        d.vx *= 0.58;
        d.vy *= 0.58;
        d.vrot *= 0.5;
      }
    }
  }
  for (let i = state.popups.length - 1; i >= 0; i--) {
    const p = state.popups[i];
    p.age += dt;
    p.y += p.vy * dt;
    if (p.age >= p.duration) state.popups.splice(i, 1);
  }

  // Match timer expiry -> highest Crowns wins, OR trigger 30s SUDDEN DEATH if tied!
  if (state.timeLeft <= 0 && !state.outcome) {
    if (state.playerCrowns > state.enemyCrowns) {
      finishMatch(state, 'player', false, state.overtime);
    } else if (state.enemyCrowns > state.playerCrowns) {
      finishMatch(state, 'enemy', false, state.overtime);
    } else if (!state.overtime) {
      // Enter dramatic 30-second Sudden-Death Overtime (Next Castle Down Wins!)
      state.overtime = true;
      state.doubleGold = true;
      state.timeLeft = 30;
      state.audioEvents.push('rally');
      state.cameraShake = Math.max(state.cameraShake, 4.5);
      state.announcement = {
        text: '⚡ SUDDEN DEATH!',
        sub: '00:30 Overtime — Next Castle Destroyed WINS!',
        timer: 2.8,
        color: '#ff9466',
      };
    } else {
      const pLowest = Math.min(...state.towers.filter((t) => t.side === 'player' && !t.destroyed).map((t) => t.hp / t.maxHp));
      const eLowest = Math.min(...state.towers.filter((t) => t.side === 'enemy' && !t.destroyed).map((t) => t.hp / t.maxHp));
      finishMatch(state, eLowest < pLowest ? 'player' : 'enemy', false, true);
    }
  }
}
