import type { Archetype, DoctrineDef, DoctrineId } from '../sim/types.ts';

const DOCTRINE_KEY = 'daily_order_v2_doctrine';

export const DOCTRINES: DoctrineDef[] = [
  {
    id: 'iron_wall',
    name: 'Iron Shields',
    shortName: 'Iron Shields',
    icon: '🛡',
    desc: 'Infantry & Commander gain +18% Max HP.',
  },
  {
    id: 'flank_master',
    name: 'Shock Flanks',
    shortName: 'Shock Flanks',
    icon: '🐎',
    desc: 'Cavalry gain +18% Speed & +25% Charge Impact.',
  },
  {
    id: 'eagle_eye',
    name: 'Eagle-Eye',
    shortName: 'Eagle-Eye',
    icon: '🏹',
    desc: 'Ranged units gain +18% Missile Damage & +15% Range.',
  },
  {
    id: 'war_chest',
    name: 'War Chest',
    shortName: 'War Chest',
    icon: '🪙',
    desc: 'Begin every battle with +2 extra Gold (9 🪙).',
  },
];

export function loadDoctrine(): DoctrineId {
  try {
    const raw = localStorage.getItem(DOCTRINE_KEY);
    if (raw && DOCTRINES.some((d) => d.id === raw)) {
      return raw as DoctrineId;
    }
  } catch {}
  return 'iron_wall';
}

export function saveDoctrine(id: DoctrineId): void {
  try {
    localStorage.setItem(DOCTRINE_KEY, id);
  } catch {}
}

export function getDoctrineDef(id: DoctrineId): DoctrineDef {
  return DOCTRINES.find((d) => d.id === id) ?? DOCTRINES[0];
}

export function nextDoctrine(id: DoctrineId): DoctrineId {
  const idx = DOCTRINES.findIndex((d) => d.id === id);
  return DOCTRINES[(idx + 1) % DOCTRINES.length].id;
}

/** Universal Chess-like Role Badge for instant 0.5-second readability across every battle */
export function getUniversalRoleIcon(archetype: Archetype): string {
  switch (archetype) {
    case 'commander':
      return '👑';
    case 'heavy_cav':
    case 'light_cav':
      return '🐎';
    case 'archer':
    case 'skirmisher':
      return '🏹';
    case 'phalanx':
    case 'heavy_inf':
    case 'light_inf':
    default:
      return '🛡';
  }
}

export function getUniversalRoleLabel(archetype: Archetype): string {
  switch (archetype) {
    case 'commander':
      return 'Commander';
    case 'heavy_cav':
    case 'light_cav':
      return 'Cavalry';
    case 'archer':
    case 'skirmisher':
      return 'Ranged';
    case 'phalanx':
    case 'heavy_inf':
    case 'light_inf':
    default:
      return 'Infantry';
  }
}
