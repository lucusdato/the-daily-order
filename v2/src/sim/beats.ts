import type { SimState, SquadState } from './types.ts';

function getSquad(state: SimState, id: string): SquadState | undefined {
  return state.squads.find((s) => s.id === id);
}

function isBrokenOrGone(sq: SquadState | undefined): boolean {
  if (!sq) return true;
  return sq.routing || sq.exited || sq.aliveCount <= Math.max(1, Math.floor(sq.initialCount * 0.25));
}

function setProgress(state: SimState, id: string, value: number): void {
  const b = state.beats.find((x) => x.def.id === id);
  if (b && !b.unlocked) {
    b.progress = Math.max(b.progress, Math.min(1, Math.max(0, value)));
  }
}

function unlockBeat(state: SimState, id: string): void {
  const b = state.beats.find((x) => x.def.id === id);
  if (!b || b.unlocked) return;
  b.unlocked = true;
  b.progress = 1;
  b.unlockedAt = state.time;
  state.momentumBonus += b.def.momentumBoost;
  state.pendingBeatToast = b.def;
  state.audioEvents.push('beat');

  // Record in Battle Chronicle + trigger dramatic slow-mo on the final Historical Beat!
  state.chronicle.push({
    time: state.time,
    icon: '★',
    text: `Unlocked "${b.def.title}" — ${b.def.desc}`,
  });
  if (state.beats.every((x) => x.unlocked)) {
    state.slowMoTimer = Math.max(state.slowMoTimer, 0.95);
    state.slowMoScale = 0.38;
  }

  state.logs.push({
    time: state.time,
    text: `★ HISTORICAL BEAT: ${b.def.title} — ${b.def.desc} (+${b.def.momentumBoost} Momentum)`,
    kind: 'beat',
  });

  // Tangible, satisfying morale lift across steady player squads
  for (const sq of state.squads) {
    if (sq.side === 'player' && !sq.routing && sq.aliveCount > 0) {
      sq.morale = Math.min(sq.stats.moraleMax, sq.morale + 8);
    }
  }
}

export function evaluateBeats(state: SimState, dt: number): void {
  if (state.battle.id.endsWith('_flip')) {
    evaluateFlippedBeats(state);
    return;
  }
  switch (state.battle.id) {
    case 'cannae_tutorial':
      evaluateTutorialBeats(state, dt);
      break;
    case 'agincourt':
      evaluateAgincourtBeats(state, dt);
      break;
    case 'thermopylae':
      evaluateThermopylaeBeats(state, dt);
      break;
    default:
      evaluateCannaeBeats(state, dt);
      break;
  }
}

function evaluateFlippedBeats(state: SimState): void {
  const baseId = state.battle.id.replace(/_flip$/, '');
  if (baseId === 'cannae') {
    const gauls = ['c_g1', 'c_g2', 'c_g3'].map((id) => getSquad(state, id));
    const gBroken = gauls.filter((g) => isBrokenOrGone(g)).length;
    setProgress(state, 'flip_can_center', gBroken / 2);
    if (gBroken >= 2) unlockBeat(state, 'flip_can_center');

    const afrBroken = (isBrokenOrGone(getSquad(state, 'c_afr_l')) ? 1 : 0) + (isBrokenOrGone(getSquad(state, 'c_afr_r')) ? 1 : 0);
    setProgress(state, 'flip_can_afr', afrBroken);
    if (afrBroken >= 1) unlockBeat(state, 'flip_can_afr');

    const hc = getSquad(state, 'c_hcav');
    const han = getSquad(state, 'c_hannibal');
    if (isBrokenOrGone(hc) || isBrokenOrGone(han)) unlockBeat(state, 'flip_can_hannibal');
  } else if (baseId === 'agincourt') {
    const xbow = getSquad(state, 'f_xbow');
    if (xbow) {
      const fired = xbow.stats.ammo - xbow.ammo;
      const moved = xbow.y > xbow.startY + 60;
      setProgress(state, 'flip_ag_xbow', Math.max(moved ? 0.5 : 0, fired / 2));
      if (moved && fired >= 1) unlockBeat(state, 'flip_ag_xbow');
    }
    const archBroken = ['e_arch_l', 'e_arch_r', 'e_arch_cl', 'e_arch_cr'].filter((id) => isBrokenOrGone(getSquad(state, id))).length;
    setProgress(state, 'flip_ag_arch', archBroken / 2);
    if (archBroken >= 2) unlockBeat(state, 'flip_ag_arch');

    const maaBroken = ['e_maa_l', 'e_maa_r'].filter((id) => isBrokenOrGone(getSquad(state, id))).length;
    if (maaBroken >= 2 || isBrokenOrGone(getSquad(state, 'e_henry'))) unlockBeat(state, 'flip_ag_henry');
  } else if (baseId === 'thermopylae') {
    const phoc = getSquad(state, 'g_phocians');
    if (phoc) {
      setProgress(state, 'flip_th_path', 1 - phoc.aliveCount / Math.max(1, phoc.initialCount));
      if (isBrokenOrGone(phoc)) unlockBeat(state, 'flip_th_path');
    }
    const gateGreeks = ['g_spartan_1', 'g_spartan_2', 'g_thespians'].map((id) => getSquad(state, id));
    if (gateGreeks.some((g) => g && (g.flanked || g.rearHit || g.surrounded))) {
      unlockBeat(state, 'flip_th_rear');
    }
    const spBroken = ['g_spartan_1', 'g_spartan_2'].filter((id) => isBrokenOrGone(getSquad(state, id))).length;
    setProgress(state, 'flip_th_spartans', spBroken / 2);
    if (spBroken >= 2 || isBrokenOrGone(getSquad(state, 'g_leonidas'))) unlockBeat(state, 'flip_th_spartans');
  }
}

function evaluateTutorialBeats(state: SimState, dt: number): void {
  const rcav = getSquad(state, 't_rcav');
  if (rcav) {
    const hurt = 1 - rcav.aliveCount / Math.max(1, rcav.initialCount);
    setProgress(state, 'tut_win_cav', hurt * 1.2);
    if (isBrokenOrGone(rcav)) unlockBeat(state, 'tut_win_cav');
  }
  const gauls = getSquad(state, 't_gauls');
  if (gauls && gauls.order === 'yield' && !gauls.routing) {
    gauls.yieldTimer += dt;
    setProgress(state, 'tut_yield', gauls.yieldTimer / 2);
    if (gauls.yieldTimer >= 1.5) unlockBeat(state, 'tut_yield');
  }
  const rleg = getSquad(state, 't_rleg');
  if (rleg) {
    if (rleg.flanked || rleg.rearHit || rleg.surrounded) {
      unlockBeat(state, 'tut_flank');
    }
  }
}

// ==================== CANNAE (216 BC) ====================
function evaluateCannaeBeats(state: SimState, dt: number): void {
  // 1. Win the River Lane
  const rCavL = getSquad(state, 'r_cav');
  const rPaullus = getSquad(state, 'r_paullus');
  if (rCavL) {
    const hurt = 1 - rCavL.aliveCount / Math.max(1, rCavL.initialCount);
    const moraleDrop = 1 - rCavL.morale / Math.max(1, rCavL.stats.moraleMax);
    setProgress(state, 'beat_river_cav', Math.max(hurt * 1.2, moraleDrop * 1.1));
    if (isBrokenOrGone(rCavL) && (isBrokenOrGone(rPaullus) || (rPaullus?.aliveCount ?? 0) <= 2 || rCavL.routing)) {
      unlockBeat(state, 'beat_river_cav');
    }
  }

  // 2. Elastic Crescent
  const gauls = ['c_g1', 'c_g2', 'c_g3']
    .map((id) => getSquad(state, id))
    .filter((s): s is SquadState => Boolean(s));
  const legions = ['r_inf1', 'r_inf2', 'r_inf3']
    .map((id) => getSquad(state, id))
    .filter((s): s is SquadState => Boolean(s));

  const standingGauls = gauls.filter((g) => !g.routing && g.aliveCount > 2);
  const avgGaulYield = gauls.reduce((acc, g) => acc + Math.max(0, g.y - g.startY), 0) / Math.max(1, gauls.length);
  const maxLegionY = legions.reduce((m, l) => Math.max(m, l.y), 0);

  let yieldActive = false;
  for (const g of standingGauls) {
    if (g.order === 'yield' && (g.engaged || maxLegionY > 475)) {
      g.yieldTimer += dt;
      yieldActive = true;
    }
  }
  const totalYieldTime = gauls.reduce((acc, g) => acc + g.yieldTimer, 0);
  const elasticProg = Math.max(
    avgGaulYield / 68,
    totalYieldTime / 14,
    standingGauls.length >= 2 && maxLegionY > 590 ? (maxLegionY - 500) / 115 : 0,
  );
  setProgress(state, 'beat_elastic_center', elasticProg);
  if (
    standingGauls.length >= 2 &&
    ((avgGaulYield >= 62 && maxLegionY >= 565) || (yieldActive && totalYieldTime >= 11 && maxLegionY >= 520))
  ) {
    unlockBeat(state, 'beat_elastic_center');
  }

  // 3. Clear the Open Wing
  const rCavR = getSquad(state, 'r_acav');
  if (rCavR) {
    const hurt = 1 - rCavR.aliveCount / Math.max(1, rCavR.initialCount);
    const moraleDrop = 1 - rCavR.morale / Math.max(1, rCavR.stats.moraleMax);
    setProgress(state, 'beat_open_wing', Math.max(hurt * 1.2, moraleDrop * 1.1));
    if (isBrokenOrGone(rCavR)) {
      unlockBeat(state, 'beat_open_wing');
    }
  }

  // 4. Spring the African Jaws
  const afrL = getSquad(state, 'c_afr_l');
  const afrR = getSquad(state, 'c_afr_r');
  const allLegions = ['r_inf1', 'r_inf2', 'r_inf3', 'r_inf4']
    .map((id) => getSquad(state, id))
    .filter((s): s is SquadState => s !== undefined && s.aliveCount > 0);
  const legIds = new Set(allLegions.map((l) => l.id));

  const afrLEng = Boolean(afrL && !afrL.routing && afrL.engagedIds.some((id) => legIds.has(id)));
  const afrREng = Boolean(afrR && !afrR.routing && afrR.engagedIds.some((id) => legIds.has(id)));
  const afrMovedIn =
    ((afrL && afrL.x > afrL.startX + 42) ? 0.25 : 0) +
    ((afrR && afrR.x < afrR.startX - 42) ? 0.25 : 0);
  setProgress(state, 'beat_african_jaws', (afrLEng ? 0.5 : 0) + (afrREng ? 0.5 : 0) + (afrLEng || afrREng ? 0 : afrMovedIn));
  if (afrLEng && afrREng) {
    unlockBeat(state, 'beat_african_jaws');
  }

  // 5. Close the Ring (Double Envelopment)
  const playerRearHitters = state.squads.filter(
    (s) => s.side === 'player' && !s.routing && s.aliveCount > 0 && Math.hypot(s.x - s.startX, s.y - s.startY) > 120,
  );
  const rearStrike = allLegions.some(
    (l) =>
      l.rearHit &&
      l.engagedIds.some((id) => {
        const att = playerRearHitters.find((p) => p.id === id);
        return Boolean(att && att.y < l.y - 12);
      }),
  );
  const cavBehind = state.squads.some(
    (s) =>
      s.side === 'player' &&
      s.stats.isMounted &&
      !s.routing &&
      s.aliveCount >= 2 &&
      allLegions.some(
        (l) => !l.routing && Math.hypot(s.x - l.x, s.y - l.y) < 115 && s.y < l.y - 24 && Math.abs(s.x - l.x) < 170,
      ),
  );
  const engagedLegions = allLegions.filter((l) => l.engaged && l.engagedIds.length >= 2).length;
  const surroundedLegions = allLegions.filter((l) => l.surrounded && l.engagedIds.length >= 3).length;
  setProgress(
    state,
    'beat_double_envelop',
    Math.min(0.9, engagedLegions * 0.25 + (cavBehind ? 0.65 : 0) + (surroundedLegions > 0 ? 0.45 : 0)),
  );
  if (rearStrike || (cavBehind && engagedLegions >= 2)) {
    unlockBeat(state, 'beat_double_envelop');
  }
}

// ==================== AGINCOURT (1415) ====================
function evaluateAgincourtBeats(state: SimState, _dt: number): void {
  const archers = ['e_arch_l', 'e_arch_r', 'e_arch_cl', 'e_arch_cr']
    .map((id) => getSquad(state, id))
    .filter((s): s is SquadState => Boolean(s));

  // 1. Advance into Bowshot & provoke the French
  const movedFwd = archers.filter((a) => a.y < a.startY - 75).length;
  const firedShots = archers.reduce((sum, a) => sum + (a.stats.ammo - a.ammo), 0);
  setProgress(state, 'ag_provoke', Math.max(movedFwd / 3, firedShots / 4));
  if (movedFwd >= 2 && firedShots >= 2) {
    unlockBeat(state, 'ag_provoke');
  }

  // 2. Hedge of Stakes (plant stakes with at least 2 archer squads)
  const plantedCount = archers.filter((a) => a.stakesPlanted).length;
  setProgress(state, 'ag_stakes', plantedCount / 2);
  if (plantedCount >= 2 || state.stakes.length >= 2) {
    unlockBeat(state, 'ag_stakes');
  }

  // 3. Shatter the Knight Charge
  const fCavL = getSquad(state, 'f_cav_l');
  const fCavR = getSquad(state, 'f_cav_r');
  const cavBroken = (isBrokenOrGone(fCavL) ? 1 : 0) + (isBrokenOrGone(fCavR) ? 1 : 0);
  const cavHurt =
    ((fCavL ? 1 - fCavL.aliveCount / Math.max(1, fCavL.initialCount) : 1) +
      (fCavR ? 1 - fCavR.aliveCount / Math.max(1, fCavR.initialCount) : 1)) *
    0.5;
  setProgress(state, 'ag_break_cav', Math.max(cavBroken * 0.5, cavHurt * 1.1));
  if (cavBroken === 2) {
    unlockBeat(state, 'ag_break_cav');
  }

  // 4. Bog Down the Vanguard in mud
  const vanL = getSquad(state, 'f_van_l');
  const vanR = getSquad(state, 'f_van_r');
  const vans = [vanL, vanR].filter((s): s is SquadState => Boolean(s));
  const avgStamDrain = vans.reduce((acc, v) => acc + (100 - v.stamina), 0) / Math.max(1, vans.length);
  const inMudAny = vans.some((v) => v.inMud || v.y > 390);
  setProgress(state, 'ag_mud_trap', inMudAny ? avgStamDrain / 48 : 0);
  if (vans.length > 0 && inMudAny && (avgStamDrain >= 46 || vans.every((v) => isBrokenOrGone(v)))) {
    unlockBeat(state, 'ag_mud_trap');
  }

  // 5. Mallets in the Mud (archers join melee against French infantry)
  const frInfIds = new Set(['f_van_l', 'f_van_r', 'f_main_l', 'f_main_r', 'f_cmd']);
  const archersInMelee = archers.filter((a) => !a.routing && a.y < a.startY - 65 && a.engagedIds.some((id) => frInfIds.has(id))).length;
  const archerMeleeKills = archers.reduce((sum, a) => sum + (a.engagedTimer > 0.5 ? 1 : 0), 0);
  setProgress(state, 'ag_mallets', Math.max(archersInMelee / 2, archerMeleeKills * 0.45));
  if (archersInMelee >= 2 || (archersInMelee >= 1 && state.time > 25 && archers.some((a) => a.engagedTimer >= 3.5))) {
    unlockBeat(state, 'ag_mallets');
  }
}

// ==================== THERMOPYLAE (480 BC) ====================
function evaluateThermopylaeBeats(state: SimState, dt: number): void {
  const s1 = getSquad(state, 'g_spartan_1');
  const s2 = getSquad(state, 'g_spartan_2');
  const spartans = [s1, s2].filter((s): s is SquadState => Boolean(s));
  const allies = ['g_thespians', 'g_allies_1', 'g_allies_2']
    .map((id) => getSquad(state, id))
    .filter((s): s is SquadState => Boolean(s));

  // 1. Plug the Hot Gates (hold near Middle Gate x=575..695 under attack for 14s)
  const holdingGate = state.squads.some(
    (s) =>
      s.side === 'player' &&
      !s.routing &&
      s.aliveCount >= 3 &&
      s.x >= 565 &&
      s.x <= 700 &&
      s.y < 490 &&
      s.engaged,
  );
  if (holdingGate) {
    state.flags.thGateHold = (state.flags.thGateHold ?? 0) + dt;
  }
  setProgress(state, 'th_hold_gate', (state.flags.thGateHold ?? 0) / 14);
  if ((state.flags.thGateHold ?? 0) >= 14) {
    unlockBeat(state, 'th_hold_gate');
  }

  // 2. Throw Back the Medes
  const m1 = getSquad(state, 'p_mede_1');
  const m2 = getSquad(state, 'p_mede_2');
  const mBroken = (isBrokenOrGone(m1) ? 1 : 0) + (isBrokenOrGone(m2) ? 1 : 0);
  const mHurt =
    ((m1 ? 1 - m1.aliveCount / Math.max(1, m1.initialCount) : 1) +
      (m2 ? 1 - m2.aliveCount / Math.max(1, m2.initialCount) : 1)) *
    0.5;
  setProgress(state, 'th_break_medes', Math.max(mBroken * 0.5, mHurt * 1.1));
  if (mBroken === 2) {
    unlockBeat(state, 'th_break_medes');
  }

  // 3. Rotate the Phalanx (engage fresh allied hoplites in the pass after Spartans fought)
  const spartanFought = spartans.some((s) => s.engagedTimer >= 5);
  const allyEngTime = allies.reduce((sum, a) => sum + a.engagedTimer, 0);
  const spartanPulledBack = spartans.some((s) => !s.engaged && s.engagedTimer >= 6 && s.x > 655);
  setProgress(
    state,
    'th_rotate_line',
    spartanFought ? Math.min(1, allyEngTime / 6 + (spartanPulledBack ? 0.4 : 0)) : 0,
  );
  if (spartanFought && (allyEngTime >= 6 || (spartanPulledBack && allyEngTime >= 2))) {
    unlockBeat(state, 'th_rotate_line');
  }

  // 4. Intercept the Goat Path
  const immPath = getSquad(state, 'p_imm_path');
  if (immPath) {
    const blockedOnPath = immPath.engaged && immPath.y > 540;
    if (blockedOnPath) {
      state.flags.thPathBlock = (state.flags.thPathBlock ?? 0) + dt;
    }
    const hurt = 1 - immPath.aliveCount / Math.max(1, immPath.initialCount);
    setProgress(state, 'th_guard_path', Math.max((state.flags.thPathBlock ?? 0) / 5, hurt));
    if ((state.flags.thPathBlock ?? 0) >= 5 || (isBrokenOrGone(immPath) && immPath.y > 515)) {
      unlockBeat(state, 'th_guard_path');
    }
  }

  // 5. Humiliate the Immortals (frontal gate guard)
  const immFront = getSquad(state, 'p_imm_front');
  if (immFront) {
    const hurt = 1 - immFront.aliveCount / Math.max(1, immFront.initialCount);
    const moraleDrop = 1 - immFront.morale / Math.max(1, immFront.stats.moraleMax);
    setProgress(state, 'th_immortals', Math.max(hurt * 1.15, moraleDrop * 1.05));
    if (isBrokenOrGone(immFront)) {
      unlockBeat(state, 'th_immortals');
    }
  }
}

export function computeEchoPct(state: SimState): number {
  let totalWeight = 0;
  let earned = 0;
  for (const b of state.beats) {
    totalWeight += b.def.weight;
    earned += b.unlocked ? b.def.weight : b.def.weight * b.progress * 0.45;
  }
  return Math.round((earned / Math.max(1, totalWeight)) * 100);
}
