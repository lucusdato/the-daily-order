import type { SimState, SquadState } from './types.ts';
import { clampWalkable } from './stats.ts';
import { ANOPAEA_PATH } from '../battles/thermopylae.ts';

function nearestPlayerSquad(
  state: SimState,
  from: SquadState,
  filter?: (s: SquadState) => boolean,
): SquadState | null {
  let best: SquadState | null = null;
  let bestD = Infinity;
  for (const s of state.squads) {
    if (s.side !== 'player' || s.aliveCount <= 0 || s.exited || s.routing) continue;
    if (filter && !filter(s)) continue;
    const d = Math.hypot(s.x - from.x, s.y - from.y);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

function getSquad(state: SimState, id: string): SquadState | undefined {
  return state.squads.find((s) => s.id === id);
}

function isGone(sq: SquadState | undefined): boolean {
  return !sq || sq.routing || sq.exited || sq.aliveCount <= 3;
}

export function updateEnemyAI(state: SimState, _dt: number): void {
  switch (state.battle.id) {
    case 'agincourt':
      updateFrenchAI(state);
      break;
    case 'thermopylae':
      updatePersianAI(state);
      break;
    default:
      updateRomanAI(state);
      break;
  }
}

// Keep exported name for compatibility
export const updateRomanAI = (state: SimState): void => {
  const t = state.time;

  for (const sq of state.squads) {
    if (sq.side !== 'enemy' || sq.aliveCount <= 0 || sq.routing || sq.exited) continue;
    const role = sq.def.aiRole;

    if (role === 'velite') {
      const target = nearestPlayerSquad(state, sq, (p) => p.def.archetype === 'skirmisher') ??
        nearestPlayerSquad(state, sq);
      if (!target) continue;
      const dist = Math.hypot(target.x - sq.x, target.y - sq.y);
      if (t > 24 || sq.ammo <= 2) {
        const pt = clampWalkable(state.battle, 650, 170);
        sq.order = 'move';
        sq.targetX = pt.x;
        sq.targetY = pt.y;
        sq.targetFacing = Math.PI / 2;
        sq.targetSquadId = null;
      } else if (dist < 105) {
        const pt = clampWalkable(state.battle, sq.x, sq.y - 80);
        sq.order = 'move';
        sq.targetX = pt.x;
        sq.targetY = pt.y;
        sq.targetFacing = Math.PI / 2;
      } else if (dist > sq.stats.range * 0.85) {
        sq.order = 'move';
        sq.targetX = target.x;
        sq.targetY = target.y - 125;
        sq.targetFacing = Math.PI / 2;
      } else {
        sq.order = 'hold';
        sq.targetFacing = Math.atan2(target.y - sq.y, target.x - sq.x);
      }
      continue;
    }

    if (role === 'cav_river' || role === 'consul_river') {
      const target =
        nearestPlayerSquad(state, sq, (p) => p.id === 'c_hcav') ??
        nearestPlayerSquad(state, sq, (p) => p.x < 560) ??
        nearestPlayerSquad(state, sq);
      if (target) {
        if (role === 'consul_river' && t < 8) {
          sq.order = 'move';
          sq.targetX = target.x + 28;
          sq.targetY = Math.min(390, target.y - 95);
          sq.targetFacing = Math.PI / 2;
        } else {
          sq.order = 'attack';
          sq.targetSquadId = target.id;
        }
      }
      continue;
    }

    if (role === 'cav_open' || role === 'consul_open') {
      const target =
        nearestPlayerSquad(state, sq, (p) => p.id === 'c_ncav') ??
        nearestPlayerSquad(state, sq, (p) => p.x > 740) ??
        nearestPlayerSquad(state, sq);
      if (target) {
        if (role === 'consul_open') {
          sq.order = 'move';
          sq.targetX = Math.max(820, Math.min(1120, target.x + 20));
          sq.targetY = Math.max(160, target.y - 115);
          sq.targetFacing = Math.atan2(target.y - sq.y, target.x - sq.x);
        } else {
          sq.order = 'attack';
          sq.targetSquadId = target.id;
        }
      }
      continue;
    }

    if (role === 'legion_l' || role === 'legion_c' || role === 'legion_r' || role === 'legion_rear') {
      const startDelay = role === 'legion_rear' ? 12 : 4;
      if (t < startDelay) {
        sq.order = 'hold';
        continue;
      }

      const preferredIds =
        role === 'legion_l'
          ? ['c_g1', 'c_g2', 'c_afr_l']
          : role === 'legion_r'
            ? ['c_g3', 'c_g2', 'c_afr_r']
            : ['c_g2', 'c_g1', 'c_g3', 'c_hannibal'];

      let target: SquadState | null = null;
      for (const id of preferredIds) {
        const cand = state.squads.find(
          (p) => p.id === id && p.aliveCount > 0 && !p.routing && !p.exited && Math.abs(p.x - sq.x) < 260,
        );
        if (cand) {
          target = cand;
          break;
        }
      }

      if (!target) {
        target = nearestPlayerSquad(state, sq, (p) => p.def.archetype !== 'skirmisher') ??
          nearestPlayerSquad(state, sq);
      }

      if (target) {
        const laneX =
          role === 'legion_l' ? 565 : role === 'legion_r' ? 735 : 650;
        const dist = Math.hypot(target.x - sq.x, target.y - sq.y);
        if (role === 'legion_rear' && dist > 180) {
          sq.order = 'attackMove';
          sq.targetX = laneX;
          sq.targetY = Math.min(target.y - 48, 690);
          sq.targetFacing = Math.PI / 2;
          sq.targetSquadId = null;
        } else if (dist > 140 && sq.y < 520) {
          sq.order = 'attackMove';
          sq.targetX = (laneX * 0.65 + target.x * 0.35);
          sq.targetY = target.y + 30;
          sq.targetFacing = Math.PI / 2;
          sq.targetSquadId = null;
        } else {
          sq.order = 'attack';
          sq.targetSquadId = target.id;
        }
      }
    }
  }
};

// ==================== AGINCOURT (1415) — FRENCH AI ====================
function updateFrenchAI(state: SimState): void {
  const t = state.time;

  // Historically the French WAITED until Henry advanced into longbow range and fired!
  if (!state.flags.frProvoked) {
    const anyArrowFired = state.squads.some(
      (s) => s.side === 'player' && s.def.archetype === 'archer' && s.ammo < s.stats.ammo,
    );
    const anyEngFwd = state.squads.some(
      (s) => s.side === 'player' && s.aliveCount > 0 && s.y < 632,
    );
    if (anyArrowFired || anyEngFwd || t >= 20) {
      state.flags.frProvoked = 1;
      state.flags.frProvokeTime = t;
      state.logs.push({
        time: t,
        text: anyArrowFired
          ? 'English arrows sting the French ranks! Proud knights lower their lances and charge!'
          : 'Impatient French nobility lose patience and sound the advance across the mud!',
        kind: 'warn',
      });
    } else {
      for (const sq of state.squads) {
        if (sq.side === 'enemy') sq.order = 'hold';
      }
      return;
    }
  }

  const since = t - (state.flags.frProvokeTime ?? 0);

  for (const sq of state.squads) {
    if (sq.side !== 'enemy' || sq.aliveCount <= 0 || sq.routing || sq.exited) continue;
    const role = sq.def.aiRole;

    if (role === 'fr_cav_l' || role === 'fr_cav_r') {
      const targetId = role === 'fr_cav_l' ? 'e_arch_l' : 'e_arch_r';
      const target =
        state.squads.find((p) => p.id === targetId && !p.routing && p.aliveCount > 0) ??
        nearestPlayerSquad(state, sq);
      if (target) {
        sq.order = 'attack';
        sq.targetSquadId = target.id;
      }
      continue;
    }

    if (role === 'fr_van_l' || role === 'fr_van_r' || role === 'fr_cmd') {
      if (since < 4.5) {
        sq.order = 'hold';
        continue;
      }
      const target =
        state.squads.find(
          (p) =>
            p.id === (role === 'fr_van_l' ? 'e_maa_l' : role === 'fr_van_r' ? 'e_maa_r' : 'e_henry') &&
            !p.routing &&
            p.aliveCount > 0,
        ) ?? nearestPlayerSquad(state, sq, (p) => p.def.archetype === 'heavy_inf') ?? nearestPlayerSquad(state, sq);
      if (target) {
        sq.order = 'attack';
        sq.targetSquadId = target.id;
      }
      continue;
    }

    if (role === 'fr_main_l' || role === 'fr_main_r') {
      const vanHurt = isGone(getSquad(state, 'f_van_l')) || isGone(getSquad(state, 'f_van_r'));
      if (since < 15 && !vanHurt) {
        sq.order = 'hold';
        continue;
      }
      if (!state.flags.frMainMoved) {
        state.flags.frMainMoved = 1;
        state.logs.push({
          time: t,
          text: 'The second French division marches blindly into the churned-up mud funnel!',
          kind: 'warn',
        });
      }
      const target =
        nearestPlayerSquad(state, sq, (p) => p.def.archetype === 'heavy_inf') ??
        nearestPlayerSquad(state, sq);
      if (target) {
        sq.order = 'attack';
        sq.targetSquadId = target.id;
      }
      continue;
    }

    if (role === 'fr_xbow') {
      // Historically shoved behind the nobles until very late!
      if (since < 28) {
        sq.order = 'move';
        sq.targetX = 600;
        sq.targetY = 175;
        sq.targetFacing = Math.PI / 2;
        continue;
      }
      const target = nearestPlayerSquad(state, sq);
      if (target) {
        const d = Math.hypot(target.x - sq.x, target.y - sq.y);
        if (d > sq.stats.range * 0.88) {
          sq.order = 'move';
          sq.targetX = 600;
          sq.targetY = Math.min(460, target.y - 190);
          sq.targetFacing = Math.PI / 2;
        } else {
          sq.order = 'hold';
          sq.targetFacing = Math.atan2(target.y - sq.y, target.x - sq.x);
        }
      }
    }
  }
}

// ==================== THERMOPYLAE (480 BC) — PERSIAN AI ====================
function updatePersianAI(state: SimState): void {
  const t = state.time;
  const w1Hurt = isGone(getSquad(state, 'p_mede_1')) || isGone(getSquad(state, 'p_mede_2'));
  const w2Hurt = isGone(getSquad(state, 'p_mass_1')) || isGone(getSquad(state, 'p_mass_2'));

  if (!state.flags.perWave2 && (t >= 18 || w1Hurt)) {
    state.flags.perWave2 = 1;
    state.logs.push({
      time: t,
      text: 'Second Persian wave surges toward the Middle Gate! Rotate tired Spartans if needed.',
      kind: 'warn',
    });
  }

  if (!state.flags.perImmortals && (t >= 31 || w2Hurt)) {
    state.flags.perImmortals = 1;
    state.logs.push({
      time: t,
      text: '⚠ SCOUT WARNING: Persian Immortals spotted climbing the southern Anopaea Goat Path!',
      kind: 'warn',
    });
  }

  for (const sq of state.squads) {
    if (sq.side !== 'enemy' || sq.aliveCount <= 0 || sq.routing || sq.exited) continue;
    const role = sq.def.aiRole;

    if (role === 'per_wave1_n' || role === 'per_wave1_s') {
      const target =
        nearestPlayerSquad(state, sq, (p) => p.y < 510 && (role === 'per_wave1_n' ? p.y < 395 : p.y >= 375)) ??
        nearestPlayerSquad(state, sq, (p) => p.y < 510) ??
        nearestPlayerSquad(state, sq);
      if (target) {
        sq.order = 'attack';
        sq.targetSquadId = target.id;
      }
      continue;
    }

    if (role === 'per_arch_1') {
      const target = nearestPlayerSquad(state, sq, (p) => p.y < 510);
      if (target) {
        const d = Math.hypot(target.x - sq.x, target.y - sq.y);
        if (d > sq.stats.range * 0.85) {
          sq.order = 'move';
          sq.targetX = Math.min(460, target.x - 205);
          sq.targetY = 386;
          sq.targetFacing = 0;
        } else {
          sq.order = 'hold';
          sq.targetFacing = Math.atan2(target.y - sq.y, target.x - sq.x);
        }
      }
      continue;
    }

    if (role === 'per_wave2_n' || role === 'per_wave2_s') {
      if (!state.flags.perWave2) {
        sq.order = 'move';
        sq.targetX = 290;
        sq.targetY = role === 'per_wave2_n' ? 344 : 430;
        sq.targetFacing = 0;
        continue;
      }
      const target = nearestPlayerSquad(state, sq, (p) => p.y < 510) ?? nearestPlayerSquad(state, sq);
      if (target) {
        sq.order = 'attack';
        sq.targetSquadId = target.id;
      }
      continue;
    }

    if (role === 'per_imm_front') {
      if (!state.flags.perImmortals) {
        sq.order = 'hold';
        continue;
      }
      const target = nearestPlayerSquad(state, sq, (p) => p.y < 510) ?? nearestPlayerSquad(state, sq);
      if (target) {
        sq.order = 'attack';
        sq.targetSquadId = target.id;
      }
      continue;
    }

    if (role === 'per_imm_path') {
      if (!state.flags.perImmortals) {
        sq.order = 'hold';
        continue;
      }
      // Check if intercepted closely by Phocians or another Greek squad!
      const blocker = nearestPlayerSquad(state, sq);
      if (blocker && Math.hypot(blocker.x - sq.x, blocker.y - sq.y) < 105) {
        sq.order = 'attack';
        sq.targetSquadId = blocker.id;
        continue;
      }
      // Otherwise march steadily along ANOPAEA_PATH waypoints to flank behind the Middle Gate!
      let wpIdx = state.flags.perPathWp ?? 1;
      while (wpIdx < ANOPAEA_PATH.length) {
        const [wx, wy] = ANOPAEA_PATH[wpIdx];
        if (Math.hypot(wx - sq.x, wy - sq.y) < 42) {
          wpIdx++;
          state.flags.perPathWp = wpIdx;
        } else {
          break;
        }
      }
      if (wpIdx < ANOPAEA_PATH.length) {
        const [wx, wy] = ANOPAEA_PATH[wpIdx];
        sq.order = 'move';
        sq.targetSquadId = null;
        sq.targetX = wx;
        sq.targetY = wy;
        sq.targetFacing = Math.atan2(wy - sq.y, wx - sq.x);
      } else if (blocker) {
        if (!state.flags.perPathExited) {
          state.flags.perPathExited = 1;
          state.logs.push({
            time: t,
            text: '⚠ Immortals have exited the Anopaea path BEHIND your line!',
            kind: 'warn',
          });
        }
        sq.order = 'attack';
        sq.targetSquadId = blocker.id;
      }
      continue;
    }

    if (role === 'per_cmd') {
      sq.order = 'move';
      sq.targetX = t > 48 ? 280 : 120;
      sq.targetY = 415;
      sq.targetFacing = 0;
    }
  }
}
