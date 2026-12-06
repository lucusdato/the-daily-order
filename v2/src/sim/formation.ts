import type { Formation, SquadState, UnitStats, Vec2 } from './types.ts';

export function defaultLineWidth(count: number, formation: Formation, stats: UnitStats, widthScale = 1): number {
  const sp = stats.spacing * (formation === 'loose' ? 1.48 : formation === 'deep' ? 0.88 : 1.04);
  const cols =
    formation === 'deep'
      ? Math.max(2, Math.ceil(Math.sqrt(count * 1.15)))
      : formation === 'loose'
        ? Math.max(3, Math.ceil(count / 2))
        : Math.max(3, Math.ceil(Math.sqrt(count * 2.55)));
  return Math.max(sp * 1.5, (cols - 1) * sp * widthScale);
}

/**
 * Computes formation slot offsets in world coordinates centered at (cx, cy) oriented along `facing`.
 */
export function computeFormationSlots(
  count: number,
  cx: number,
  cy: number,
  facing: number,
  formation: Formation,
  stats: UnitStats,
  lineWidth?: number,
): Vec2[] {
  if (count <= 0) return [];
  if (count === 1) return [{ x: cx, y: cy }];

  const spacingMult = formation === 'loose' ? 1.48 : formation === 'deep' ? 0.86 : 1.02;
  const rankMult = formation === 'loose' ? 1.38 : formation === 'deep' ? 0.84 : 0.96;
  const colSpace = stats.spacing * spacingMult;
  const rowSpace = stats.spacing * rankMult;

  let cols: number;
  if (lineWidth && lineWidth > colSpace) {
    cols = Math.max(2, Math.min(count, Math.round(lineWidth / colSpace) + 1));
  } else {
    cols =
      formation === 'deep'
        ? Math.max(2, Math.ceil(Math.sqrt(count * 1.15)))
        : formation === 'loose'
          ? Math.max(3, Math.ceil(count / 2))
          : Math.max(3, Math.ceil(Math.sqrt(count * 2.6)));
  }
  const rows = Math.ceil(count / cols);

  const fwdX = Math.cos(facing);
  const fwdY = Math.sin(facing);
  const rightX = -fwdY;
  const rightY = fwdX;

  const actualColSpace =
    lineWidth && cols > 1
      ? Math.max(stats.spacing * 0.78, Math.min(stats.spacing * 2.2, lineWidth / (cols - 1)))
      : colSpace;

  const slots: Vec2[] = [];
  for (let i = 0; i < count; i++) {
    const r = Math.floor(i / cols);
    const inRow = r === rows - 1 ? count - r * cols : cols;
    const c = i % cols;
    const lateral = (c - (inRow - 1) * 0.5) * actualColSpace;
    // Slight deterministic organic stagger in loose formation
    const stagger = formation === 'loose' ? ((c % 2) * 0.28 - 0.14) * rowSpace : 0;
    const depth = ((rows - 1) * 0.5 - r) * rowSpace + stagger;
    slots.push({
      x: cx + rightX * lateral + fwdX * depth,
      y: cy + rightY * lateral + fwdY * depth,
    });
  }
  return slots;
}

export function getSquadTargetSlots(sq: SquadState, cx = sq.targetX, cy = sq.targetY, facing = sq.targetFacing): Vec2[] {
  return computeFormationSlots(sq.aliveCount, cx, cy, facing, sq.formation, sq.stats, sq.lineWidth);
}
