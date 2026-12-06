import type { BattleDef, BattleOutcome } from '../sim/types.ts';
import { CANNAE_BATTLE } from './cannae.ts';
import { AGINCOURT_BATTLE } from './agincourt.ts';
import { THERMOPYLAE_BATTLE } from './thermopylae.ts';

export const ALL_BATTLES: BattleDef[] = [
  CANNAE_BATTLE,
  AGINCOURT_BATTLE,
  THERMOPYLAE_BATTLE,
];

export function getBattleById(id: string | null | undefined): BattleDef {
  if (!id) return getTodaysDailyBattle();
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

export interface BattleRecord {
  bestEcho: number;
  bestBeats: number;
  beatsTotal: number;
  won: boolean;
  plays: number;
  lastDate: string;
}

export interface PlayerProgress {
  records: Record<string, BattleRecord>;
  streak: number;
  lastDailyCompleted: string | null;
}

const PROGRESS_KEY = 'tdo_v2_progress_v1';

export function loadProgress(): PlayerProgress {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return { records: {}, streak: 0, lastDailyCompleted: null };
    const parsed = JSON.parse(raw) as PlayerProgress;
    return {
      records: parsed.records ?? {},
      streak: parsed.streak ?? 0,
      lastDailyCompleted: parsed.lastDailyCompleted ?? null,
    };
  } catch {
    return { records: {}, streak: 0, lastDailyCompleted: null };
  }
}

export function recordBattleResult(battleId: string, outcome: NonNullable<BattleOutcome>): PlayerProgress {
  const prog = loadProgress();
  const today = getDailyKey();
  const prev = prog.records[battleId];
  prog.records[battleId] = {
    bestEcho: Math.max(prev?.bestEcho ?? 0, outcome.echoPct),
    bestBeats: Math.max(prev?.bestBeats ?? 0, outcome.beatsHit),
    beatsTotal: outcome.beatsTotal,
    won: Boolean(prev?.won || outcome.winner === 'player'),
    plays: (prev?.plays ?? 0) + 1,
    lastDate: today,
  };

  if (prog.lastDailyCompleted !== today && !outcome.conceded) {
    const yesterday = getDailyKey(new Date(Date.now() - 86_400_000));
    prog.streak = prog.lastDailyCompleted === yesterday ? prog.streak + 1 : 1;
    prog.lastDailyCompleted = today;
  }

  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(prog));
    localStorage.setItem(
      `tdo_v2_${battleId}`,
      JSON.stringify({
        winner: outcome.winner,
        echoPct: outcome.echoPct,
        beatsHit: outcome.beatsHit,
        date: today,
      }),
    );
  } catch {
    // ignore storage errors
  }
  return prog;
}
