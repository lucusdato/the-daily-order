import type { BattleDef, BeatDef, Formation, SimState, SquadState } from '../sim/types.ts';
import type { GameAssets } from '../render/assets.ts';
import { formatClock, getMoraleLabel, getStaminaLabel } from '../sim/stats.ts';
import {
  ALL_BATTLES,
  getDailyKey,
  getTodaysDailyBattle,
  loadProgress,
  recordBattleResult,
} from '../battles/registry.ts';
import { renderReplayPair } from './replayView.ts';

export interface HUDCallbacks {
  onStart: (paused: boolean) => void;
  onResume: () => void;
  onRestart: () => void;
  onSwitchBattle: (battleId: string) => void;
  onTogglePause: () => void;
  onSetSpeed: (speed: number) => void;
  onCycleCamera: () => void;
  onToggleLabels: () => void;
  onToggleMute: () => void;
  onSelectGroup: (group: number) => void;
  onSelectSquad: (id: string) => void;
  onOrderAttackMoveMode: () => void;
  onOrderYield: () => void;
  onOrderHold: () => void;
  onOrderKite: () => void;
  onOrderPlantStakes: () => void;
  onSetFormation: (fmt: Formation) => void;
  onTriggerRally: () => void;
  onConcede: () => void;
}

function el<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

function getCommanderPortraitKey(battle: BattleDef): string {
  const cmd = battle.squads.find((s) => s.side === 'player' && s.archetype === 'commander');
  return cmd?.portraitKey ?? battle.squads[0].portraitKey;
}

export class GameHUD {
  private lastLogCount = 0;
  private beatToastTimer: number | null = null;
  private debriefShown = false;
  private replayPlaying = false;
  private replayProgress = 0;
  private replayLastTs = 0;
  private startedOnce = false;
  private currentBattleId = '';

  private starEls: HTMLDivElement[] = [];
  private tooltipEl = el<HTMLDivElement>('star-tooltip');

  constructor(private cb: HUDCallbacks) {
    this.bindStaticEvents();
  }

  private bindStaticEvents(): void {
    el('btn-briefing').addEventListener('click', () => this.showBriefing(true));
    el('btn-battles').addEventListener('click', () => this.showBattlesModal());
    el('btn-open-battles').addEventListener('click', () => {
      this.hideBriefing();
      this.showBattlesModal();
    });
    el('btn-close-battles').addEventListener('click', () => this.hideBattlesModal());
    el('battles-modal').addEventListener('click', (e) => {
      if (e.target === el('battles-modal')) this.hideBattlesModal();
    });

    el('btn-start-battle').addEventListener('click', () => {
      this.startedOnce = true;
      this.hideBriefing();
      this.cb.onStart(false);
    });
    el('btn-start-paused').addEventListener('click', () => {
      this.startedOnce = true;
      this.hideBriefing();
      this.cb.onStart(true);
    });
    el('btn-resume-battle').addEventListener('click', () => {
      this.hideBriefing();
      this.cb.onResume();
    });
    el('btn-restart-modal').addEventListener('click', () => {
      this.hideBriefing();
      this.cb.onRestart();
    });
    el('btn-restart-mini').addEventListener('click', () => this.cb.onRestart());
    el('btn-end-early').addEventListener('click', () => this.cb.onConcede());

    el('btn-pause').addEventListener('click', () => this.cb.onTogglePause());
    document.querySelectorAll<HTMLButtonElement>('.speed-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sp = Number(btn.dataset.speed || '1');
        this.cb.onSetSpeed(sp);
      });
    });
    el('btn-cam').addEventListener('click', () => this.cb.onCycleCamera());
    el('btn-pins').addEventListener('click', () => this.cb.onToggleLabels());
    el('btn-audio').addEventListener('click', () => this.cb.onToggleMute());

    // Bottom order buttons
    document.querySelectorAll<HTMLButtonElement>('[data-order]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ord = btn.dataset.order;
        if (ord === 'attackMove') this.cb.onOrderAttackMoveMode();
        else if (ord === 'yield') this.cb.onOrderYield();
        else if (ord === 'hold') this.cb.onOrderHold();
        else if (ord === 'kite') this.cb.onOrderKite();
      });
    });
    el('btn-stakes').addEventListener('click', () => this.cb.onOrderPlantStakes());
    document.querySelectorAll<HTMLButtonElement>('[data-fmt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fmt = btn.dataset.fmt as Formation;
        this.cb.onSetFormation(fmt);
      });
    });
    el('btn-rally').addEventListener('click', () => this.cb.onTriggerRally());

    // Debrief tabs
    document.querySelectorAll<HTMLButtonElement>('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab!;
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
        document.querySelectorAll('.tab-pane').forEach((p) => p.classList.toggle('active', p.id === `tab-${tab}`));
      });
    });

    el('btn-play-again').addEventListener('click', () => {
      this.hideDebrief();
      this.cb.onRestart();
    });
    el('btn-next-battle').addEventListener('click', () => {
      this.hideDebrief();
      const idx = ALL_BATTLES.findIndex((b) => b.id === this.currentBattleId);
      const next = ALL_BATTLES[(idx + 1) % ALL_BATTLES.length];
      this.startedOnce = false;
      this.cb.onSwitchBattle(next.id);
    });
    el('btn-keep-watching').addEventListener('click', () => {
      this.hideDebrief();
    });

    el('btn-replay-play').addEventListener('click', () => {
      this.replayPlaying = !this.replayPlaying;
      if (this.replayPlaying && this.replayProgress >= 0.995) this.replayProgress = 0;
      el('btn-replay-play').textContent = this.replayPlaying ? '⏸ Pause' : '▶ Play';
      this.replayLastTs = performance.now();
    });

    el<HTMLInputElement>('replay-slider').addEventListener('input', (e) => {
      this.replayPlaying = false;
      el('btn-replay-play').textContent = '▶ Play';
      this.replayProgress = Number((e.target as HTMLInputElement).value) / 1000;
    });
  }

  initBattle(state: SimState, isNewBattle = false): void {
    const b = state.battle;
    this.currentBattleId = b.id;
    if (isNewBattle) this.startedOnce = false;

    document.title = `The Daily Order · ${b.name} ${b.year}`;
    el('battle-title').textContent = `${b.name.toUpperCase()} ${b.year}`;
    el('lbl-player').textContent = b.playerFaction.toUpperCase();
    el('lbl-enemy').textContent = b.enemyFaction.toUpperCase();

    // Dynamic faction colors on top bar dots & momentum track
    const leftDot = document.querySelector<HTMLElement>('#army-left-tag .dot');
    const rightDot = document.querySelector<HTMLElement>('#army-right-tag .dot');
    if (leftDot) leftDot.style.background = b.playerColor;
    if (rightDot) rightDot.style.background = b.enemyColor;
    el('mom-player').style.background = `linear-gradient(180deg, ${b.playerColor}, #142230)`;
    el('mom-enemy').style.background = `linear-gradient(180deg, ${b.enemyColor}, #2a1212)`;

    // Dynamic rally button tooltip
    el('btn-rally').title = `${b.rallyName} (B) — ${b.playerCommander} boosts nearby morale`;

    // Dynamic bottom log hint
    const hasStakesBattle = b.squads.some((s) => s.side === 'player' && (s.archetype === 'archer'));
    el('log-hint-text').innerHTML = hasStakesBattle
      ? 'Right-click move · <b>Right-drag</b> line · <kbd>F</kbd> plant stakes · <kbd>Space</kbd> pause · <kbd>B</kbd> rally'
      : b.holdDuration
        ? 'Right-click move · <kbd>H</kbd> brace wall · <b>Rotate tired hoplites!</b> · <kbd>Space</kbd> pause · <kbd>B</kbd> rally'
        : 'Right-click move · <b>Right-drag</b> draw line · <kbd>Space</kbd> pause · <kbd>R</kbd> yield · <kbd>B</kbd> rally';

    // Dynamic clock styling for hold-the-pass battles
    el('battle-clock').classList.toggle('hold-mode', Boolean(b.holdDuration));

    // Populate Briefing Modal
    el('brief-eyebrow').textContent = `ORDER #${b.orderNumber} · ${b.war.toUpperCase()} · ${b.date.toUpperCase()} · ${b.place.toUpperCase()}`;
    el('brief-title').textContent = `The Battle of ${b.name}`;
    el('brief-hook').textContent = b.briefingHook;
    el('brief-army-hdr').textContent = `Your Army · ${b.playerCommander}`;
    el('brief-forces').innerHTML = b.briefingForces
      .map(
        (f) =>
          `<li><strong>${f.label}${f.key ? ` <kbd>${f.key}</kbd>` : ''}</strong> — ${f.text}</li>`,
      )
      .join('');
    el('brief-situation').innerHTML = b.briefingSituation;

    // Reset debrief replay header & next button label
    el('replay-hist-hdr').textContent = `ACTUAL HISTORY (${b.year})`;
    const nextIdx = (ALL_BATTLES.findIndex((x) => x.id === b.id) + 1) % ALL_BATTLES.length;
    el('btn-next-battle').textContent = `Next: ${ALL_BATTLES[nextIdx].name} →`;

    this.lastLogCount = 0;
    this.debriefShown = false;
    this.replayPlaying = false;
    this.replayProgress = 0;
    el('log-list').innerHTML = '';
    el('multi-strip').dataset.sig = '';
    this.hideDebrief();

    // Update streak pill
    this.refreshStreakPill();

    // Build 5 Historical Beat stars under momentum meter
    const starsWrap = el('beat-stars');
    starsWrap.innerHTML = '';
    this.starEls = state.beats.map((br) => {
      const s = document.createElement('div');
      s.className = 'beat-star';
      s.textContent = '★';
      s.addEventListener('mouseenter', (e) => this.showStarTooltip(e, br.def, br.unlocked));
      s.addEventListener('mousemove', (e) => this.moveStarTooltip(e));
      s.addEventListener('mouseleave', () => this.tooltipEl.classList.add('hidden'));
      starsWrap.appendChild(s);
      return s;
    });

    // Build quick group chips for groups actually present in this battle
    const gBar = el('group-bar');
    gBar.innerHTML = '';
    const groups = Object.keys(b.groupLabels)
      .map(Number)
      .sort((a, c) => a - c);
    for (const g of groups) {
      const chip = document.createElement('button');
      chip.className = 'grp-chip';
      chip.dataset.grp = String(g);
      chip.innerHTML = `<span class="g-key">${g}</span><span>${b.groupLabels[g]}</span><span class="g-hp"></span>`;
      chip.addEventListener('click', () => this.cb.onSelectGroup(g));
      gBar.appendChild(chip);
    }

    // Populate "How It Really Went" story tab
    const storyEl = el('debrief-story');
    storyEl.innerHTML = `
      <div class="story-phase">
        <div class="when">${b.prologue.when}</div>
        <h4>${b.prologue.title}</h4>
        <p>${b.prologue.text}</p>
      </div>
      ${b.phases
        .map(
          (ph, i) => `
        <div class="story-phase">
          <div class="when">Phase ${i + 1} · ${ph.when}</div>
          <h4>${ph.title}</h4>
          <p>${ph.move}</p>
          <p><strong>Why it mattered:</strong> ${ph.why}</p>
          <p class="persp"><strong>${b.enemyFaction} perspective:</strong> ${ph.enemyView}</p>
        </div>
      `,
        )
        .join('')}
      <div class="takeaway-box">
        <div class="tk-eyebrow">${b.takeaway?.heading ?? 'The Daily Takeaway'}</div>
        <p>${b.takeaway?.body ?? ''}</p>
      </div>
    `;
  }

  private refreshStreakPill(): void {
    const prog = loadProgress();
    const pill = el('streak-pill');
    if (prog.streak > 0) {
      pill.textContent = `🔥 ${prog.streak}`;
      pill.classList.remove('hidden');
    } else {
      pill.classList.add('hidden');
    }
  }

  showBattlesModal(): void {
    const prog = loadProgress();
    const daily = getTodaysDailyBattle();
    const dayKey = getDailyKey();
    el('battles-eyebrow').textContent = `THE DAILY ORDER · ${dayKey} · ${ALL_BATTLES.length} PLAYABLE BATTLES`;
    el('battles-streak-num').textContent = String(prog.streak);

    const grid = el('battle-cards-grid');
    grid.innerHTML = '';
    for (const b of ALL_BATTLES) {
      const rec = prog.records[b.id];
      const isDaily = b.id === daily.id;
      const isCurrent = b.id === this.currentBattleId;
      const portKey = getCommanderPortraitKey(b);
      const card = document.createElement('button');
      card.className = `b-card${isCurrent ? ' current' : ''}`;
      card.innerHTML = `
        ${isDaily ? '<span class="b-badge-daily">★ TODAY’S ORDER</span>' : ''}
        <div class="b-card-head">
          <img class="b-card-port" src="./assets/portraits/${portKey}.webp" alt="${b.playerCommander}" />
          <div>
            <div class="b-card-num">Order #${b.orderNumber} · ${b.year}</div>
            <div class="b-card-name">${b.name}</div>
            <div class="b-card-era">${b.playerFaction} vs ${b.enemyFaction}</div>
          </div>
        </div>
        <div class="b-card-tag">${b.tagline}</div>
        <div class="b-card-foot">
          <span class="b-diff">${b.difficulty}</span>
          ${
            rec && rec.won
              ? `<span class="b-record-won">✓ Won · Best ${rec.bestEcho}%</span>`
              : rec && rec.plays > 0
                ? `<span class="b-record-new">Best ${rec.bestEcho}% · ${rec.plays} play${rec.plays === 1 ? "" : "s"}</span>`
                : `<span class="b-record-new">${isCurrent ? 'Selected' : 'Unplayed →'}</span>`
          }
        </div>
      `;
      card.addEventListener('click', () => {
        this.hideBattlesModal();
        if (b.id !== this.currentBattleId) {
          this.startedOnce = false;
          this.cb.onSwitchBattle(b.id);
        }
      });
      grid.appendChild(card);
    }

    el('battles-modal').classList.remove('hidden');
  }

  hideBattlesModal(): void {
    el('battles-modal').classList.add('hidden');
  }

  isBattlesOpen(): boolean {
    return !el('battles-modal').classList.contains('hidden');
  }

  private showStarTooltip(e: MouseEvent, def: BeatDef, unlocked: boolean): void {
    this.tooltipEl.innerHTML = unlocked
      ? `<strong>★ ${def.title} (+${def.momentumBoost} Momentum)</strong>${def.historyNote}`
      : `<strong>Hidden Historical Beat</strong>${def.hint}`;
    this.tooltipEl.classList.remove('hidden');
    this.moveStarTooltip(e);
  }

  private moveStarTooltip(e: MouseEvent): void {
    const x = Math.min(window.innerWidth - 275, Math.max(12, e.clientX - 120));
    this.tooltipEl.style.left = `${x}px`;
    this.tooltipEl.style.top = `${e.clientY + 18}px`;
  }

  showBriefing(isMenu: boolean): void {
    el('briefing-modal').classList.remove('hidden');
    const resume = this.startedOnce && isMenu;
    el('btn-start-battle').classList.toggle('hidden', resume);
    el('btn-start-paused').classList.toggle('hidden', resume);
    el('btn-resume-battle').classList.toggle('hidden', !resume);
    el('btn-restart-modal').classList.toggle('hidden', !resume);
  }

  hideBriefing(): void {
    el('briefing-modal').classList.add('hidden');
  }

  isBriefingOpen(): boolean {
    return !el('briefing-modal').classList.contains('hidden');
  }

  isAnyModalOpen(): boolean {
    return this.isBriefingOpen() || this.isBattlesOpen();
  }

  hideDebrief(): void {
    el('debrief-modal').classList.add('hidden');
    this.replayPlaying = false;
  }

  showBeatToast(beat: BeatDef): void {
    el('beat-toast-title').textContent = beat.title;
    el('beat-toast-desc').textContent = `${beat.desc} (+${beat.momentumBoost} Momentum)`;
    const toast = el('beat-toast');
    toast.classList.remove('hidden');
    if (this.beatToastTimer !== null) window.clearTimeout(this.beatToastTimer);
    this.beatToastTimer = window.setTimeout(() => {
      toast.classList.add('hidden');
    }, 4200);
  }

  setModeHint(text: string | null): void {
    const rib = el('mode-ribbon');
    if (!text) rib.classList.add('hidden');
    else {
      rib.textContent = text;
      rib.classList.remove('hidden');
    }
  }

  setToggleStates(labelsOn: boolean, muted: boolean, camPreset: string): void {
    el('btn-pins').classList.toggle('active', labelsOn);
    const aBtn = el('btn-audio');
    aBtn.classList.toggle('active', !muted);
    aBtn.textContent = muted ? '🔇' : '🔊';
    const cBtn = el('btn-cam');
    cBtn.title = `Camera: ${camPreset} (Press V to cycle)`;
    cBtn.classList.toggle('active', camPreset !== 'command');
  }

  update(state: SimState, selectedIds: Set<string>, assets: GameAssets): void {
    // 1. Live soldier counts
    let pAlive = 0, eAlive = 0;
    for (const sq of state.squads) {
      if (sq.exited) continue;
      if (sq.side === 'player') pAlive += sq.aliveCount;
      else eAlive += sq.aliveCount;
    }
    el('count-player').textContent = String(pAlive);
    el('count-enemy').textContent = String(eAlive);

    // 2. Momentum bar & Beat stars
    const share = Math.round(state.momentumShare);
    el('mom-player').style.width = `${share}%`;
    el('mom-enemy').style.width = `${100 - share}%`;
    el('mom-needle').style.left = `${share}%`;

    state.beats.forEach((br, idx) => {
      const s = this.starEls[idx];
      if (!s) return;
      const was = s.classList.contains('unlocked');
      if (br.unlocked && !was) {
        s.classList.add('unlocked');
        s.onmouseenter = (e) => this.showStarTooltip(e, br.def, true);
      }
    });

    if (state.pendingBeatToast) {
      this.showBeatToast(state.pendingBeatToast);
      state.pendingBeatToast = null;
    }

    // 3. Clock (shows Hold countdown on Thermopylae!), pause & speed buttons
    if (state.battle.holdDuration) {
      const rem = Math.max(0, state.battle.holdDuration - state.time);
      el('battle-clock').textContent = `HOLD ${formatClock(rem)}`;
    } else {
      el('battle-clock').textContent = formatClock(state.time);
    }
    const pBtn = el('btn-pause');
    pBtn.textContent = state.paused ? '▶' : '⏸';
    pBtn.classList.toggle('active', state.paused && !state.outcome);
    el('pause-ribbon').classList.toggle('hidden', !state.paused || this.isAnyModalOpen() || Boolean(state.outcome));

    document.querySelectorAll<HTMLButtonElement>('.speed-btn').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.speed) === state.speed);
    });

    // 4. Control group chips
    document.querySelectorAll<HTMLButtonElement>('.grp-chip').forEach((chip) => {
      const g = Number(chip.dataset.grp);
      const members = state.squads.filter((s) => s.side === 'player' && s.controlGroup === g);
      const active = members.some((m) => selectedIds.has(m.id));
      const alive = members.reduce((a, m) => a + (m.exited ? 0 : m.aliveCount), 0);
      const init = members.reduce((a, m) => a + m.initialCount, 0);
      const allRouted = members.length > 0 && members.every((m) => m.routing || m.exited || m.aliveCount === 0);
      chip.classList.toggle('active', active);
      chip.classList.toggle('routed', allRouted);
      const dot = chip.querySelector<HTMLSpanElement>('.g-hp');
      if (dot) {
        const r = init > 0 ? alive / init : 0;
        dot.style.background = allRouted ? '#8e857a' : r > 0.6 ? '#53b848' : r > 0.35 ? '#e0a534' : '#d6453a';
      }
    });

    // 5. Bottom-left selected unit portrait card
    this.updateUnitPanel(state, selectedIds, assets);

    // 6. Battle log ticker
    if (state.logs.length !== this.lastLogCount) {
      const list = el('log-list');
      for (let i = this.lastLogCount; i < state.logs.length; i++) {
        const entry = state.logs[i];
        const row = document.createElement('div');
        row.className = `log-item ${entry.kind}`;
        row.innerHTML = `<span class="lt">${formatClock(entry.time)}</span><span>${entry.text}</span>`;
        list.appendChild(row);
      }
      this.lastLogCount = state.logs.length;
      list.scrollTop = list.scrollHeight;
    }

    // 7. Debrief modal trigger + live replay animation
    if (state.outcome && !this.debriefShown) {
      this.openDebrief(state);
    }
    if (!el('debrief-modal').classList.contains('hidden')) {
      this.tickReplay(state);
    }
  }

  private updateUnitPanel(state: SimState, selectedIds: Set<string>, assets: GameAssets): void {
    const b = state.battle;
    const selected: SquadState[] = [];
    for (const sq of state.squads) {
      if (selectedIds.has(sq.id) && sq.aliveCount > 0 && !sq.exited) selected.push(sq);
    }

    const imgEl = el<HTMLImageElement>('unit-portrait');
    const factionEl = el('portrait-faction');
    const nameEl = el('unit-name');
    const metaEl = el('unit-meta');
    const multiEl = el('multi-strip');
    const barsEl = el('unit-bars');

    const cmdSquad = state.squads.find((s) => s.side === 'player' && s.def.archetype === 'commander');
    const primary = selected[0] ?? cmdSquad ?? state.squads[0];
    const portUrl = assets.portraits[primary.def.portraitKey] ?? `./assets/portraits/${primary.def.portraitKey}.webp`;
    if (imgEl.getAttribute('src') !== portUrl) imgEl.src = portUrl;

    const isPlayerSel = selected.length > 0 && selected.every((s) => s.side === 'player');
    factionEl.textContent = primary.side === 'player' ? b.playerFaction.toUpperCase() : b.enemyFaction.toUpperCase();
    factionEl.className = 'faction-corner';
    factionEl.style.background = primary.side === 'player' ? b.playerColor : b.enemyColor;

    const pSquadCount = state.squads.filter((s) => s.side === 'player').length;
    const maxGrp = Math.max(...Object.keys(b.groupLabels).map(Number));

    if (selected.length === 0) {
      nameEl.textContent = `${b.playerCommander} · Command Ready`;
      metaEl.textContent = `Click a squad, drag a box, or press 1–${maxGrp} to select a wing`;
      barsEl.classList.remove('hidden');
      multiEl.classList.add('hidden');
      el('bar-hp').style.width = '100%';
      el('val-hp').textContent = `${pSquadCount} squads`;
      el('bar-morale').style.width = `${Math.round(state.momentumShare)}%`;
      el('val-morale').textContent = `${Math.round(state.momentumShare)}% Mom.`;
      el('bar-stamina').style.width = `${Math.round((state.beats.filter((x) => x.unlocked).length / state.beats.length) * 100)}%`;
      el('val-stamina').textContent = `${state.beats.filter((x) => x.unlocked).length}/${state.beats.length} Beats`;
    } else if (selected.length === 1) {
      const sq = selected[0];
      nameEl.textContent = sq.def.name;
      const flags: string[] = [];
      if (sq.routing) flags.push('Routing');
      else if (sq.surrounded) flags.push('SURROUNDED');
      else if (sq.rearHit) flags.push('Rear Hit');
      else if (sq.flanked) flags.push('Flanked');
      else if (sq.order === 'yield') flags.push('Yielding');
      else if (sq.braced) flags.push('Braced');
      else if (sq.engaged) flags.push('In Melee');
      else flags.push(sq.formation.toUpperCase());
      if (sq.inMud && (sq.stats.isMounted || sq.stats.armor >= 7)) flags.push('Bogged in Mud');
      if (sq.stakesPlanted) flags.push('▲ Stakes Set');
      if (sq.stats.ammo > 0) flags.push(`Ammo ${sq.ammo}/${sq.stats.ammo}`);
      if (sq.inCommanderAura) flags.push('★ Inspired');
      metaEl.textContent = `${flags.join(' · ')} — ${sq.def.roleDesc}`;

      barsEl.classList.remove('hidden');
      multiEl.classList.add('hidden');
      const hpPct = Math.round((sq.aliveCount / Math.max(1, sq.initialCount)) * 100);
      const mPct = Math.round((sq.morale / sq.stats.moraleMax) * 100);
      const sPct = Math.round(sq.stamina);
      el('bar-hp').style.width = `${hpPct}%`;
      el('val-hp').textContent = `${sq.aliveCount}/${sq.initialCount}`;
      el('bar-morale').style.width = `${mPct}%`;
      el('val-morale').textContent = getMoraleLabel(sq.morale, sq.stats.moraleMax, sq.routing);
      el('bar-stamina').style.width = `${sPct}%`;
      el('val-stamina').textContent = getStaminaLabel(sq.stamina);
    } else {
      const totAlive = selected.reduce((a, s) => a + s.aliveCount, 0);
      const totInit = selected.reduce((a, s) => a + s.initialCount, 0);
      nameEl.textContent = `${selected.length} Squads Selected`;
      metaEl.textContent = `${totAlive}/${totInit} men · Right-drag on the field to draw a formation line`;
      barsEl.classList.add('hidden');
      multiEl.classList.remove('hidden');
      const sig = selected.map((s) => `${s.id}:${s.aliveCount}`).join('|');
      if (multiEl.dataset.sig !== sig) {
        multiEl.dataset.sig = sig;
        multiEl.innerHTML = '';
        for (const sq of selected) {
          const card = document.createElement('button');
          card.className = 'mini-unit-card';
          const pSrc = assets.portraits[sq.def.portraitKey] ?? `./assets/portraits/${sq.def.portraitKey}.webp`;
          card.innerHTML = `<img src="${pSrc}" alt="" /><span>${sq.def.shortName} ${sq.aliveCount}</span>`;
          card.addEventListener('click', () => this.cb.onSelectSquad(sq.id));
          multiEl.appendChild(card);
        }
      }
    }

    // Order buttons enabled/active states
    document.querySelectorAll<HTMLButtonElement>('[data-order]').forEach((btn) => {
      btn.disabled = !isPlayerSel;
      const ord = btn.dataset.order;
      btn.classList.toggle('active', isPlayerSel && selected.some((s) => s.order === ord));
    });
    document.querySelectorAll<HTMLButtonElement>('[data-fmt]').forEach((btn) => {
      btn.disabled = !isPlayerSel;
      const fmt = btn.dataset.fmt;
      btn.classList.toggle('active', isPlayerSel && selected.every((s) => s.formation === fmt));
    });

    // Contextual Plant Stakes (F) button — visible on stake-bearing battles!
    const battleHasStakes = state.squads.some((s) => s.side === 'player' && s.hasStakes);
    const stakesBtn = el<HTMLButtonElement>('btn-stakes');
    stakesBtn.classList.toggle('hidden', !battleHasStakes);
    const selCanPlant = isPlayerSel && selected.some((s) => s.hasStakes && !s.routing);
    const allPlanted = selCanPlant && selected.filter((s) => s.hasStakes).every((s) => s.stakesPlanted);
    stakesBtn.disabled = !selCanPlant;
    stakesBtn.classList.toggle('planted', allPlanted);
    el('stakes-lbl').textContent = allPlanted ? 'Replant' : 'Stakes';

    // Commander's Rally Horn works anytime commander is alive
    const cmdAlive = state.squads.some(
      (s) => s.side === 'player' && s.def.archetype === 'commander' && s.aliveCount > 0 && !s.routing && !s.exited,
    );
    const rallyBtn = el<HTMLButtonElement>('btn-rally');
    const ready = cmdAlive && state.rallyCooldown <= 0 && !state.outcome;
    rallyBtn.disabled = !ready;
    rallyBtn.classList.toggle('ready', ready);
    el('rally-lbl').textContent = state.rallyCooldown > 0 ? `${Math.ceil(state.rallyCooldown)}s` : 'Rally';
  }

  private openDebrief(state: SimState): void {
    const out = state.outcome;
    if (!out) return;
    const b = state.battle;
    this.debriefShown = true;

    el('debrief-eyebrow').textContent = `${out.winner === 'player' ? 'VICTORY' : 'DEFEAT'} · ORDER #${b.orderNumber} · ${b.name.toUpperCase()} ${b.year}`;
    el('debrief-title').textContent = out.title;
    el('debrief-sub').textContent = out.subtitle;
    el('debrief-echo').textContent = `${out.echoPct}%`;

    const pLostPct = Math.round(((out.playerTotal - out.playerAlive) / Math.max(1, out.playerTotal)) * 100);
    const eLostPct = Math.round(((out.enemyTotal - out.enemyAlive) / Math.max(1, out.enemyTotal)) * 100);
    el('debrief-stats').innerHTML = `
      <div class="d-stat"><div class="k">${out.heldTimer ? 'Pass Held' : 'Battle Time'}</div><div class="v">${formatClock(out.time)}</div></div>
      <div class="d-stat"><div class="k">Historical Beats</div><div class="v">${out.beatsHit} / ${out.beatsTotal} ★</div></div>
      <div class="d-stat"><div class="k">${b.playerFaction} Losses</div><div class="v">${pLostPct}%</div></div>
      <div class="d-stat"><div class="k">${b.enemyFaction} Losses</div><div class="v">${eLostPct}%</div></div>
    `;

    el('debrief-beats-list').innerHTML = state.beats
      .map(
        (br) => `
      <div class="beat-row ${br.unlocked ? 'done' : ''}">
        <div class="b-star">${br.unlocked ? '★' : '☆'}</div>
        <div>
          <div class="b-title">${br.def.title}${br.unlockedAt !== null ? `<span class="b-time">Triggered at ${formatClock(br.unlockedAt)}</span>` : '<span class="b-time">Missed</span>'}</div>
          <div class="b-desc">${br.def.historyNote}</div>
        </div>
      </div>
    `,
      )
      .join('');

    // Wire Copy Share Result
    const shareBtn = el('btn-copy-share');
    shareBtn.textContent = 'Copy Share Result';
    shareBtn.onclick = () => {
      const stars = state.beats.map((br) => (br.unlocked ? '⭐' : '☆')).join('');
      const icon = out.winner === 'player' ? '🏆' : '⚔️';
      const txt = [
        `THE DAILY ORDER #${b.orderNumber} — ${b.name} (${b.year})`,
        `${icon} ${out.title} · ⏱ ${formatClock(out.time)}`,
        `Historical Echo: ${out.echoPct}%  ${stars}`,
        `${b.playerFaction} losses ${pLostPct}% · ${b.enemyFaction} losses ${eLostPct}%`,
        `https://thedailyorder.io`,
      ].join('\n');
      navigator.clipboard?.writeText(txt).then(
        () => {
          shareBtn.textContent = '✓ Copied to Clipboard!';
          setTimeout(() => (shareBtn.textContent = 'Copy Share Result'), 2200);
        },
        () => {
          window.prompt('Copy your battle result:', txt);
        },
      );
    };

    // Persist streak & per-battle record
    recordBattleResult(b.id, out);
    this.refreshStreakPill();

    // Auto-start replay playback gently from beginning
    this.replayProgress = 0;
    this.replayPlaying = true;
    this.replayLastTs = performance.now();
    el('btn-replay-play').textContent = '⏸ Pause';
    el<HTMLInputElement>('replay-slider').value = '0';
    el('debrief-modal').classList.remove('hidden');
  }

  private tickReplay(state: SimState): void {
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.replayLastTs) / 1000);
    this.replayLastTs = now;
    if (this.replayPlaying) {
      this.replayProgress += dt / 12;
      if (this.replayProgress >= 1) {
        this.replayProgress = 1;
        this.replayPlaying = false;
        el('btn-replay-play').textContent = '▶ Replay';
      }
      el<HTMLInputElement>('replay-slider').value = String(Math.round(this.replayProgress * 1000));
    }

    const yc = el<HTMLCanvasElement>('replay-yours').getContext('2d');
    const hc = el<HTMLCanvasElement>('replay-history').getContext('2d');
    if (yc && hc) {
      const info = renderReplayPair(yc, hc, state, this.replayProgress);
      el('replay-your-time').textContent = info.yourTime;
      el('replay-hist-phase').textContent = info.phaseTitle;
      el('replay-phase-note').textContent = info.phaseNote;
    }
  }
}
