import type { BattleDef, BattleOutcome, MedalTier } from '../sim/types.ts';
import { CANNAE_BATTLE } from './cannae.ts';
import { AGINCOURT_BATTLE } from './agincourt.ts';
import { THERMOPYLAE_BATTLE } from './thermopylae.ts';
import { CANNAE_TUTORIAL_BATTLE } from './cannaeTutorial.ts';

export const ALL_BATTLES: BattleDef[] = [
  CANNAE_BATTLE,
  AGINCOURT_BATTLE,
  THERMOPYLAE_BATTLE,
];

export { CANNAE_TUTORIAL_BATTLE };

export function getBattleById(id: string | null | undefined): BattleDef {
  if (!id) return getTodaysDailyBattle();
  if (id === 'cannae_tutorial' || id === 'tutorial') return CANNAE_TUTORIAL_BATTLE;
  return ALL_BATTLES.find((b) => b.id === id) ?? CANNAE_BATTLE;
}

/**
 * Returns today's Daily Order date key rolled over at 4:00 AM America/Toronto
 * (matching The Daily Order v1 rollover convention).
 */
export function getDailyKey(now = new Date()): string {
  try {
    const shifted = new Date(now.getTime() - 4 * 60 * 60 * 1000);
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Toronto',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return fmt.format(shifted); // YYYY-MM-DD
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

export function getDailyOrderIndex(now = new Date()): number {
  const key = getDailyKey(now);
  const [y, m, d] = key.split('-').map(Number);
  const days = Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
  const epochDays = Math.floor(Date.UTC(2026, 0, 1) / 86_400_000);
  return Math.max(0, days - epochDays);
}

export function getTodaysDailyBattle(now = new Date()): BattleDef {
  const idx = getDailyOrderIndex(now) % ALL_BATTLES.length;
  return ALL_BATTLES[idx];
}

/** Formats HH:MM:SS until the next 4:00 AM America/Toronto daily rollover */
export function formatTimeUntilNextDaily(now = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Toronto',
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).formatToParts(now);
    const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 0) % 24;
    const m = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
    const s = Number(parts.find((p) => p.type === 'second')?.value ?? 0);
    const curSec = h * 3600 + m * 60 + s;
    const targetSec = 4 * 3600;
    const rem = curSec < targetSec ? targetSec - curSec : 86400 - curSec + targetSec;
    const rh = Math.floor(rem / 3600);
    const rm = Math.floor((rem % 3600) / 60);
    const rs = rem % 60;
    return `${String(rh).padStart(2, '0')}:${String(rm).padStart(2, '0')}:${String(rs).padStart(2, '0')}`;
  } catch {
    return '—';
  }
}

const MEDAL_ORDER: Record<MedalTier, number> = {
  none: 0,
  bronze: 1,
  silver: 2,
  gold: 3,
  laurel: 4,
};

export function bestMedal(a: MedalTier | undefined, b: MedalTier | undefined): MedalTier {
  const ma = a ?? 'none';
  const mb = b ?? 'none';
  return MEDAL_ORDER[mb] > MEDAL_ORDER[ma] ? mb : ma;
}

export function getMedalMeta(medal: MedalTier): { icon: string; label: string; short: string; cls: string } {
  switch (medal) {
    case 'laurel':
      return { icon: '👑', label: 'Commander’s Laurel', short: 'LAUREL', cls: 'laurel' };
    case 'gold':
      return { icon: '🥇', label: 'Gold Medal', short: 'GOLD', cls: 'gold' };
    case 'silver':
      return { icon: '🥈', label: 'Silver Medal', short: 'SILVER', cls: 'silver' };
    case 'bronze':
      return { icon: '🥉', label: 'Bronze Medal', short: 'BRONZE', cls: 'bronze' };
    default:
      return { icon: '⚔️', label: 'No Medal', short: 'DEFEAT', cls: 'none' };
  }
}

export interface BattleRecord {
  bestEcho: number;
  bestScore: number;
  bestMedal: MedalTier;
  bestBeats: number;
  beatsTotal: number;
  won: boolean;
  wonFlipped?: boolean;
  plays: number;
  lastDate: string;
}

export interface OfficialDailyRun {
  battleId: string;
  score: number;
  medal: MedalTier;
  echoPct: number;
  won: boolean;
  beatsHit: number;
  beatsTotal: number;
  time: number;
}

export interface PlayerProgress {
  records: Record<string, BattleRecord>;
  dailyOfficial: Record<string, OfficialDailyRun>;
  streak: number;
  bestStreak: number;
  lastDailyCompleted: string | null;
}

export interface CommanderRank {
  title: string;
  points: number;
  nextTitle: string | null;
  nextPoints: number;
}

const RANKS: Array<{ min: number; title: string }> = [
  { min: 0, title: 'Recruit' },
  { min: 1, title: 'Centurion' },
  { min: 3, title: 'Tribune' },
  { min: 6, title: 'Strategos' },
  { min: 9, title: 'Consul' },
  { min: 12, title: 'Grand Tactician' },
  { min: 16, title: 'Hannibal’s Equal' },
];

export function getCommanderRank(prog: PlayerProgress): CommanderRank {
  let pts = 0;
  for (const rec of Object.values(prog.records)) {
    pts += MEDAL_ORDER[rec.bestMedal ?? (rec.won ? 'bronze' : 'none')];
  }
  pts += Math.min(4, prog.bestStreak ?? prog.streak ?? 0);

  let cur = RANKS[0];
  let next: { min: number; title: string } | null = RANKS[1] ?? null;
  for (let i = 0; i < RANKS.length; i++) {
    if (pts >= RANKS[i].min) {
      cur = RANKS[i];
      next = RANKS[i + 1] ?? null;
    }
  }
  return {
    title: cur.title,
    points: pts,
    nextTitle: next ? next.title : null,
    nextPoints: next ? next.min : cur.min,
  };
}

const PROGRESS_KEY = 'tdo_v2_progress_v1';

export function loadProgress(): PlayerProgress {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) {
      return { records: {}, dailyOfficial: {}, streak: 0, bestStreak: 0, lastDailyCompleted: null };
    }
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    return {
      records: parsed.records ?? {},
      dailyOfficial: parsed.dailyOfficial ?? {},
      streak: parsed.streak ?? 0,
      bestStreak: parsed.bestStreak ?? parsed.streak ?? 0,
      lastDailyCompleted: parsed.lastDailyCompleted ?? null,
    };
  } catch {
    return { records: {}, dailyOfficial: {}, streak: 0, bestStreak: 0, lastDailyCompleted: null };
  }
}

export function recordBattleResult(
  battleId: string,
  outcome: NonNullable<BattleOutcome>,
): { progress: PlayerProgress; isFirstOfficialDaily: boolean } {
  const prog = loadProgress();
  const today = getDailyKey();
  const todaysBattle = getTodaysDailyBattle();
  const baseId = battleId.replace(/_flip$/, '');
  const prev = prog.records[baseId];

  prog.records[baseId] = {
    bestEcho: Math.max(prev?.bestEcho ?? 0, outcome.echoPct),
    bestScore: Math.max(prev?.bestScore ?? 0, outcome.score),
    bestMedal: bestMedal(prev?.bestMedal, outcome.medal),
    bestBeats: Math.max(prev?.bestBeats ?? 0, outcome.beatsHit),
    beatsTotal: outcome.beatsTotal,
    won: Boolean(prev?.won || (!outcome.flipped && outcome.winner === 'player')),
    wonFlipped: Boolean(prev?.wonFlipped || (outcome.flipped && outcome.winner === 'player')),
    plays: (prev?.plays ?? 0) + 1,
    lastDate: today,
  };

  let isFirstOfficialDaily = false;
  if (baseId === todaysBattle.id && !outcome.flipped && !outcome.conceded && !prog.dailyOfficial[today]) {
    isFirstOfficialDaily = true;
    prog.dailyOfficial[today] = {
      battleId: baseId,
      score: outcome.score,
      medal: outcome.medal,
      echoPct: outcome.echoPct,
      won: outcome.winner === 'player',
      beatsHit: outcome.beatsHit,
      beatsTotal: outcome.beatsTotal,
      time: outcome.time,
    };
  }

  if (prog.lastDailyCompleted !== today && !outcome.conceded) {
    const yesterday = getDailyKey(new Date(Date.now() - 86_400_000));
    prog.streak = prog.lastDailyCompleted === yesterday ? prog.streak + 1 : 1;
    prog.bestStreak = Math.max(prog.bestStreak ?? 0, prog.streak);
    prog.lastDailyCompleted = today;
  }

  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(prog));
    localStorage.setItem(
      `tdo_v2_${battleId}`,
      JSON.stringify({
        winner: outcome.winner,
        score: outcome.score,
        medal: outcome.medal,
        echoPct: outcome.echoPct,
        beatsHit: outcome.beatsHit,
        date: today,
      }),
    );
  } catch {
    // ignore storage errors
  }
  return { progress: prog, isFirstOfficialDaily };
}
