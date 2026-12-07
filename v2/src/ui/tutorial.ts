import type { SimState } from '../sim/types.ts';

export interface TutorialPrompt {
  stepIndex: number;
  totalSteps: number;
  title: string;
  body: string;
  target: { x: number; y: number; label: string } | null;
  highlightControl?: 'yield' | 'rally' | null;
}

const SEEN_KEY = 'tdo_v2_tutorial_seen_v1';

export function hasCompletedTutorial(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

export function markTutorialSeen(): void {
  try {
    localStorage.setItem(SEEN_KEY, '1');
  } catch {
    // ignore
  }
}

/**
 * Lightweight 5-step interactive coach for the Cannae Tutorial skirmish.
 * Tracks player actions organically and updates the spotlight beacon on the map.
 */
export class TutorialCoach {
  step = 0;
  private rallyUsed = false;

  reset(): void {
    this.step = 0;
    this.rallyUsed = false;
  }

  noteRallyUsed(): void {
    this.rallyUsed = true;
  }

  getPrompt(state: SimState, selectedIds: Set<string>): TutorialPrompt | null {
    if (state.battle.id !== 'cannae_tutorial' || state.outcome) return null;

    const hcav = state.squads.find((s) => s.id === 't_hcav');
    const gauls = state.squads.find((s) => s.id === 't_gauls');
    const afr = state.squads.find((s) => s.id === 't_afr');
    const rcav = state.squads.find((s) => s.id === 't_rcav');
    const rleg = state.squads.find((s) => s.id === 't_rleg');

    // Step 0: Select & Move Heavy Cav up the river lane
    if (this.step === 0) {
      const movedCav = Boolean(
        hcav && (hcav.y < 540 || hcav.targetY < 515 || hcav.order === 'attack'),
      );
      if (movedCav) {
        this.step = 1;
      } else {
        const cavSel = Boolean(hcav && selectedIds.has(hcav.id));
        return {
          stepIndex: 1,
          totalSteps: 5,
          title: cavSel ? 'Tap Ahead to Ride Up the River' : 'Tap Your Heavy Cavalry Card',
          body: cavSel
            ? '<strong>Tap (or Click)</strong> the gold marker ahead to ride up the river lane! <em>(Drag the map to pan, pinch/scroll to zoom.)</em>'
            : '<strong>Tap</strong> your Heavy Cavalry card in the bottom tray (or tap them by the river).',
          target: cavSel
            ? { x: 314, y: 470, label: 'TAP HERE TO MARCH' }
            : hcav
              ? { x: hcav.x, y: hcav.y, label: 'TAP CAVALRY (1)' }
              : null,
        };
      }
    }

    // Step 1: Attack & Watch the 1-on-1 Clash
    if (this.step === 1) {
      const rcavHurt = !rcav || rcav.routing || rcav.exited || rcav.aliveCount <= 2;
      if (rcavHurt) {
        this.step = 2;
      } else {
        return {
          stepIndex: 2,
          totalSteps: 5,
          title: 'Tap the Red Enemy to Charge!',
          body: '<strong>Tap</strong> the highlighted Roman Horse ahead to attack! Watch individual riders clash 1-on-1 and break.',
          target: rcav ? { x: rcav.x, y: rcav.y, label: 'TAP TO ATTACK' } : null,
        };
      }
    }

    // Step 2: Use Fall Back (R) with Center
    if (this.step === 2) {
      const yielded = Boolean(gauls && (gauls.order === 'yield' || gauls.yieldTimer > 0.5));
      const legDead = !rleg || rleg.routing || rleg.aliveCount <= 2;
      if (yielded || legDead) {
        this.step = 3;
      } else {
        const gSel = Boolean(gauls && selectedIds.has(gauls.id));
        return {
          stepIndex: 3,
          totalSteps: 5,
          title: gSel ? 'Click Fall Back (R) to Pull Rome In' : 'Select Your Center Infantry',
          body: gSel
            ? 'Click <strong>↩ Fall Back</strong> (or press <kbd>R</kbd>). Your men step backward while keeping shields facing Rome!'
            : 'Roman legions are marching down the middle! Click your <strong>Center</strong> squad (or press <kbd>2</kbd>).',
          target: gauls ? { x: gauls.x, y: gauls.y, label: gSel ? 'PRESS [R] FALL BACK' : 'SELECT CENTER (2)' } : null,
          highlightControl: gSel ? 'yield' : null,
        };
      }
    }

    // Step 3: Flank the Legions & Sound Rally (B)
    if (this.step === 3) {
      const legFlanked = Boolean(rleg && (rleg.flanked || rleg.rearHit || rleg.routing || rleg.aliveCount <= 3));
      if (legFlanked && this.rallyUsed) {
        this.step = 4;
      } else if (!legFlanked) {
        return {
          stepIndex: 4,
          totalSteps: 5,
          title: 'Spring the Flank Trap!',
          body: 'Select your <strong>Africans (<kbd>3</kbd>)</strong> or <strong>Heavy Cav (<kbd>1</kbd>)</strong> and <strong>click the Roman Legion</strong> from the side or rear for huge morale damage!',
          target: rleg
            ? { x: rleg.x, y: rleg.y, label: 'CLICK TO FLANK!' }
            : afr
              ? { x: afr.x, y: afr.y, label: 'SELECT AFRICANS (3)' }
              : null,
        };
      } else {
        return {
          stepIndex: 4,
          totalSteps: 5,
          title: 'Sound Hannibal’s Rally Card!',
          body: 'Tap the <strong>👑 Rally</strong> card in the bottom-right tray (or press <kbd>B</kbd>) to surge morale! <em>Always protect your Commander (<kbd>👑</kbd>)—if he falls, you lose.</em>',
          target: null,
          highlightControl: 'rally',
        };
      }
    }

    // Step 4: Finish the fight!
    return {
      stepIndex: 5,
      totalSteps: 5,
      title: 'Finish Off the Trapped Romans!',
      body: 'You’ve got the hang of it! Break the remaining Roman squads—or jump straight into the full Battle of Cannae anytime.',
      target: rleg && !rleg.routing && rleg.aliveCount > 0 ? { x: rleg.x, y: rleg.y, label: 'FINISH THEM!' } : null,
    };
  }
}
