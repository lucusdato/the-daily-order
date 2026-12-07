import type { Archetype, BattleDef, MoraleLabel, UnitStats, Vec2 } from './types.ts';

export const BASE_STATS: Record<Archetype, UnitStats> = {
  commander: {
    maxHp: 225,
    attack: 19,
    defense: 13,
    armor: 9,
    speed: 84,
    chargeBonus: 9,
    range: 0,
    missileDamage: 0,
    reloadTime: 0,
    ammo: 0,
    moraleMax: 150,
    mass: 1.75,
    spacing: 30,
    antiCavBonus: 1.0,
    radius: 10.5,
    isMounted: false,
    spriteScale: 56,
    missileBlock: 0.34,
  },
  heavy_inf: {
    maxHp: 145,
    attack: 16.5,
    defense: 11.5,
    armor: 8,
    speed: 62,
    chargeBonus: 7.5,
    range: 0,
    missileDamage: 0,
    reloadTime: 0,
    ammo: 0,
    moraleMax: 118,
    mass: 1.55,
    spacing: 26,
    antiCavBonus: 1.18,
    radius: 9.8,
    isMounted: false,
    spriteScale: 46,
    missileBlock: 0.22,
  },
  phalanx: {
    maxHp: 162,
    attack: 17.5,
    defense: 14.5,
    armor: 10.5,
    speed: 57,
    chargeBonus: 5.5,
    range: 0,
    missileDamage: 0,
    reloadTime: 0,
    ammo: 0,
    moraleMax: 138,
    mass: 1.9,
    spacing: 23.5,
    antiCavBonus: 1.55,
    radius: 9.6,
    isMounted: false,
    spriteScale: 48,
    missileBlock: 0.64,
  },
  light_inf: {
    maxHp: 108,
    attack: 12.2,
    defense: 8.5,
    armor: 4,
    speed: 75,
    chargeBonus: 6.5,
    range: 0,
    missileDamage: 0,
    reloadTime: 0,
    ammo: 0,
    moraleMax: 94,
    mass: 1.1,
    spacing: 28,
    antiCavBonus: 1.25,
    radius: 9.4,
    isMounted: false,
    spriteScale: 45,
    missileBlock: 0.14,
  },
  skirmisher: {
    maxHp: 78,
    attack: 7,
    defense: 5.5,
    armor: 1.5,
    speed: 90,
    chargeBonus: 2,
    range: 205,
    missileDamage: 14.5,
    reloadTime: 2.35,
    ammo: 16,
    moraleMax: 80,
    mass: 0.85,
    spacing: 32,
    antiCavBonus: 0.85,
    radius: 8.8,
    isMounted: false,
    spriteScale: 43,
    projectileKind: 'stone',
  },
  archer: {
    maxHp: 92,
    attack: 12.5, // nimble in melee with mallets/axes against exhausted armor!
    defense: 6.5,
    armor: 2.2,
    speed: 86,
    chargeBonus: 4.5,
    range: 305,
    missileDamage: 18.5,
    reloadTime: 2.2,
    ammo: 26,
    moraleMax: 98,
    mass: 0.95,
    spacing: 28,
    antiCavBonus: 0.92,
    radius: 8.8,
    isMounted: false,
    spriteScale: 45,
    projectileKind: 'arrow',
  },
  heavy_cav: {
    maxHp: 162,
    attack: 20,
    defense: 10,
    armor: 7.2,
    speed: 122,
    chargeBonus: 24,
    range: 0,
    missileDamage: 0,
    reloadTime: 0,
    ammo: 0,
    moraleMax: 115,
    mass: 2.5,
    spacing: 38,
    antiCavBonus: 1.0,
    radius: 13.2,
    isMounted: true,
    spriteScale: 58,
    missileBlock: 0.14,
  },
  light_cav: {
    maxHp: 118,
    attack: 13.2,
    defense: 8.5,
    armor: 2.5,
    speed: 146,
    chargeBonus: 14,
    range: 140,
    missileDamage: 11.5,
    reloadTime: 2.95,
    ammo: 12,
    moraleMax: 96,
    mass: 1.75,
    spacing: 40,
    antiCavBonus: 0.9,
    radius: 12.4,
    isMounted: true,
    spriteScale: 55,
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
