import type { Archetype, BattleDef, MoraleLabel, UnitStats, Vec2 } from './types.ts';

export const BASE_STATS: Record<Archetype, UnitStats> = {
  commander: {
    maxHp: 170,
    attack: 16,
    defense: 12,
    armor: 8,
    speed: 82,
    chargeBonus: 8,
    range: 0,
    missileDamage: 0,
    reloadTime: 0,
    ammo: 0,
    moraleMax: 140,
    mass: 1.6,
    spacing: 22,
    antiCavBonus: 1.0,
    radius: 8.5,
    isMounted: false,
    spriteScale: 48,
    missileBlock: 0.28,
  },
  heavy_inf: {
    maxHp: 132,
    attack: 16,
    defense: 11,
    armor: 8,
    speed: 60,
    chargeBonus: 7,
    range: 0,
    missileDamage: 0,
    reloadTime: 0,
    ammo: 0,
    moraleMax: 115,
    mass: 1.5,
    spacing: 17,
    antiCavBonus: 1.15,
    radius: 7.5,
    isMounted: false,
    spriteScale: 41,
    missileBlock: 0.2,
  },
  phalanx: {
    maxHp: 148,
    attack: 16.5,
    defense: 14,
    armor: 10.5,
    speed: 55,
    chargeBonus: 5,
    range: 0,
    missileDamage: 0,
    reloadTime: 0,
    ammo: 0,
    moraleMax: 135,
    mass: 1.85,
    spacing: 15.5,
    antiCavBonus: 1.55,
    radius: 7.4,
    isMounted: false,
    spriteScale: 44,
    missileBlock: 0.62,
  },
  light_inf: {
    maxHp: 96,
    attack: 11.5,
    defense: 8,
    armor: 4,
    speed: 74,
    chargeBonus: 6,
    range: 0,
    missileDamage: 0,
    reloadTime: 0,
    ammo: 0,
    moraleMax: 92,
    mass: 1.05,
    spacing: 19,
    antiCavBonus: 1.25,
    radius: 7.2,
    isMounted: false,
    spriteScale: 40,
    missileBlock: 0.12,
  },
  skirmisher: {
    maxHp: 68,
    attack: 6.5,
    defense: 5,
    armor: 1.5,
    speed: 88,
    chargeBonus: 2,
    range: 190,
    missileDamage: 12.5,
    reloadTime: 2.5,
    ammo: 14,
    moraleMax: 78,
    mass: 0.8,
    spacing: 24,
    antiCavBonus: 0.85,
    radius: 6.8,
    isMounted: false,
    spriteScale: 38,
    projectileKind: 'stone',
  },
  archer: {
    maxHp: 82,
    attack: 11.5, // nimble in melee with mallets/axes against exhausted armor!
    defense: 6.5,
    armor: 2.2,
    speed: 84,
    chargeBonus: 4,
    range: 295,
    missileDamage: 16.5,
    reloadTime: 2.3,
    ammo: 24,
    moraleMax: 96,
    mass: 0.9,
    spacing: 19,
    antiCavBonus: 0.9,
    radius: 6.8,
    isMounted: false,
    spriteScale: 41,
    projectileKind: 'arrow',
  },
  heavy_cav: {
    maxHp: 148,
    attack: 19,
    defense: 9.5,
    armor: 7,
    speed: 120,
    chargeBonus: 22,
    range: 0,
    missileDamage: 0,
    reloadTime: 0,
    ammo: 0,
    moraleMax: 112,
    mass: 2.4,
    spacing: 26,
    antiCavBonus: 1.0,
    radius: 10.5,
    isMounted: true,
    spriteScale: 52,
    missileBlock: 0.12,
  },
  light_cav: {
    maxHp: 108,
    attack: 12.5,
    defense: 8,
    armor: 2.5,
    speed: 144,
    chargeBonus: 13,
    range: 128,
    missileDamage: 10,
    reloadTime: 3.1,
    ammo: 10,
    moraleMax: 94,
    mass: 1.65,
    spacing: 29,
    antiCavBonus: 0.9,
    radius: 9.8,
    isMounted: true,
    spriteScale: 50,
    projectileKind: 'javelin',
  },
};

export function resolveStats(archetype: Archetype, override?: Partial<UnitStats>): UnitStats {
  return { ...BASE_STATS[archetype], ...(override ?? {}) };
}

export function getMoraleLabel(morale: number, max: number, routing: boolean): MoraleLabel {
  if (routing || morale <= 10) return 'Routing';
  const r = morale / max;
  if (r >= 0.82) return 'Steadfast';
  if (r >= 0.58) return 'Firm';
  if (r >= 0.36) return 'Shaken';
  return 'Wavering';
}

export function getStaminaLabel(stamina: number): string {
  if (stamina >= 75) return 'Fresh';
  if (stamina >= 48) return 'Winded';
  if (stamina >= 22) return 'Tired';
  return 'Exhausted';
}

export function normalizeAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function angleDiff(a: number, b: number): number {
  return Math.abs(normalizeAngle(a - b));
}

export function lerpAngle(a: number, b: number, t: number): number {
  return normalizeAngle(a + normalizeAngle(b - a) * Math.min(1, t));
}

export function getElevation(battle: BattleDef, x: number, y: number): number {
  let h = 0;
  for (const z of battle.hillZones) {
    const dx = (x - z.x) / z.rx;
    const dy = (y - z.y) / z.ry;
    const d2 = dx * dx + dy * dy;
    if (d2 < 1) {
      h = Math.max(h, z.height * (1 - d2) * (1 - d2));
    }
  }
  if (battle.cliffSouthEdge && y > battle.cliffSouthEdge(x)) {
    h = Math.max(h, Math.min(26, (y - battle.cliffSouthEdge(x)) * 0.14));
  }
  return h;
}

export function pointInPolygon(x: number, y: number, poly: Array<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1];
    const xj = poly[j][0], yj = poly[j][1];
    const intersect = (yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-6) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function isInMud(battle: BattleDef, x: number, y: number): boolean {
  if (!battle.mudPoly) return false;
  return pointInPolygon(x, y, battle.mudPoly);
}

export function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): { d: number; cx: number; cy: number } {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1) : 0;
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return { d: Math.hypot(px - cx, py - cy), cx, cy };
}

export function nearestGoatPathPoint(battle: BattleDef, x: number, y: number): { d: number; cx: number; cy: number } {
  const pts = battle.goatPath;
  if (!pts || pts.length < 2) return { d: Infinity, cx: x, cy: y };
  let best = { d: Infinity, cx: x, cy: y };
  for (let i = 0; i < pts.length - 1; i++) {
    const res = distToSegment(x, y, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    if (res.d < best.d) best = res;
  }
  return best;
}

export function isInRiver(battle: BattleDef, x: number, y: number, margin = 0): boolean {
  if (!battle.riverCenterX || !battle.riverHalfWidth) return false;
  const rx = battle.riverCenterX(y);
  return Math.abs(x - rx) < battle.riverHalfWidth + margin;
}

export function minWalkableX(battle: BattleDef, y: number, pad = 16): number {
  let lo = pad;
  if (battle.riverCenterX && battle.riverHalfWidth) {
    lo = Math.max(lo, battle.riverCenterX(y) + battle.riverHalfWidth + pad);
  }
  if (battle.woodsFunnel && y >= battle.woodsFunnel.yMin && y <= battle.woodsFunnel.yMax) {
    lo = Math.max(lo, battle.woodsFunnel.leftEdge(y) + pad);
  }
  return lo;
}

export function maxWalkableX(battle: BattleDef, y: number, pad = 16): number {
  let hi = battle.worldWidth - pad;
  if (battle.woodsFunnel && y >= battle.woodsFunnel.yMin && y <= battle.woodsFunnel.yMax) {
    hi = Math.min(hi, battle.woodsFunnel.rightEdge(y) - pad);
  }
  return hi;
}

export function clampWalkable(battle: BattleDef, x: number, y: number, pad = 18): Vec2 {
  let cy = clamp(y, pad, battle.worldHeight - pad);
  let cx = clamp(x, minWalkableX(battle, cy, pad), maxWalkableX(battle, cy, pad));

  // Northern sea coast (e.g. Gulf of Malis at Thermopylae)
  if (battle.seaNorthEdge) {
    const seaY = battle.seaNorthEdge(cx) + pad * 0.65;
    if (cy < seaY) cy = seaY;
  }

  // Southern cliff ridge (with optional Anopaea goat path carved through it!)
  if (battle.cliffSouthEdge) {
    const cliffY = battle.cliffSouthEdge(cx) - pad * 0.55;
    if (cy > cliffY) {
      const pathW = Math.max(18, (battle.goatPathWidth ?? 44) - pad * 0.25);
      const near = nearestGoatPathPoint(battle, cx, cy);
      if (near.d <= pathW) {
        // Inside the carved mountain goat path — allow freely!
      } else if (cy - cliffY > near.d - pathW + 18) {
        // Closer to the goat path than the main coastal pass — hug the path!
        const vx = cx - near.cx;
        const vy = cy - near.cy;
        const vd = Math.hypot(vx, vy) || 1;
        cx = clamp(near.cx + (vx / vd) * pathW, pad, battle.worldWidth - pad);
        cy = clamp(near.cy + (vy / vd) * pathW, pad, battle.worldHeight - pad);
      } else {
        cy = cliffY;
      }
    }
  }

  return { x: cx, y: cy };
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}
