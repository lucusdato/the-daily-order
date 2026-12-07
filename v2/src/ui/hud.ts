import type {
  BattleDef,
  BattleModifiers,
  BeatDef,
  SimState,
  SquadState,
  WarbandCardId,
} from '../sim/types.ts';
import type { GameAssets } from '../render/assets.ts';
import { formatClock, getMoraleLabel, getStaminaLabel } from '../sim/stats.ts';
import { getLivingPlayerSquadCount } from '../sim/engine.ts';
import {
  ALL_BATTLES,
  formatTimeUntilNextDaily,
  getCommanderRank,
  getDailyKey,
  getMedalMeta,
  getTodaysDailyBattle,
  loadProgress,
  recordBattleResult,
} from '../battles/registry.ts';
import { getDoctrineDef, getUniversalRoleIcon } from '../battles/warband.ts';
import { renderReplayPair } from './replayView.ts';
import { hitTestWarMapPin, renderWarMap } from './warMap.ts';
import type { TutorialPrompt } from './tutorial.ts';
import { markTutorialSeen } from './tutorial.ts';

export interface HUDCallbacks {
  onStartWave: () => void;
  onStartTutorial: () => void;
  onResume: () => void;
  onRestart: () => void;
  onSwitchBattle: (battleId: string) => void;
  onChangeModifiers: (mods: BattleModifiers) => void;
  onCycleDoctrine: () => void;
  onTogglePause: () => void;
  onRotateMap: (delta: number) => void;
  onFocusPoint: (x: number, y: number, zoom?: number) => void;
  onFocusCommander: () => void;
  onToggleMute: () => void;
  onClickWarbandCard: (cardId: WarbandCardId) => void;
  onDeselectSquad: () => void;
  onOrderYield: () => void;
  onOrderHold: () => void;
  onConcede: () => void;
  onPortraitOverride: () => void;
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
  private lastAlertSig = '';
  private beatToastTimer: number | null = null;
  private starPopupTimer: number | null = null;
  private debriefShown = false;
  private replayPlaying = false;
  private replayProgress = 0;
  private replayLastTs = 0;
  private startedOnce = false;
  private currentBattleId = '';
  private currentBaseBattleId = '';
  private hoveredMapPinId: string | null = null;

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

    // Deploy / Wave Breather Banner actions
    el('btn-scout-begin').addEventListener('click', () => {
      this.startedOnce = true;
      this.cb.onStartWave();
    });
    el('btn-doctrine').addEventListener('click', () => this.cb.onCycleDoctrine());
    el('btn-scout-warroom').addEventListener('click', () => this.showBattlesModal());

    // Mobile Minimap Toggle & Portrait Override
    el('btn-mini-toggle').addEventListener('click', () => {
      el('minimap-panel').classList.toggle('open');
    });
    el('btn-portrait-override').addEventListener('click', () => {
      this.cb.onPortraitOverride();
    });

    // Interactive Campaign War Map hover & click
    const warMap = el<HTMLCanvasElement>('war-map-canvas');
    warMap.addEventListener('mousemove', (e) => {
      const hit = hitTestWarMapPin(warMap, e.clientX, e.clientY);
      this.hoveredMapPinId = hit ? hit.battleId : null;
      warMap.style.cursor = hit ? 'pointer' : 'default';
    });
    warMap.addEventListener('mouseleave', () => {
      this.hoveredMapPinId = null;
    });
    warMap.addEventListener('click', (e) => {
      const hit = hitTestWarMapPin(warMap, e.clientX, e.clientY);
      if (hit) {
        this.hideBattlesModal();
        this.startedOnce = false;
        this.cb.onSwitchBattle(hit.battleId);
      }
    });

    // Challenge Mutators & Flip Sides checkboxes inside Compact Drawer
    const syncMods = () => {
      const mods: BattleModifiers = {
        flipped: el<HTMLInputElement>('chk-flip').checked,
        noPause: el<HTMLInputElement>('chk-nopause').checked,
        fogOfWar: el<HTMLInputElement>('chk-fog').checked,
      };
      this.cb.onChangeModifiers(mods);
    };
    el('chk-flip').addEventListener('change', syncMods);
    el('chk-nopause').addEventListener('change', syncMods);
    el('chk-fog').addEventListener('change', syncMods);

    el('btn-start-battle').addEventListener('click', () => {
      this.startedOnce = true;
      this.hideBriefing();
      this.cb.onStartWave();
    });
    el('btn-picker-tutorial').addEventListener('click', () => {
      this.startedOnce = true;
      this.hideBattlesModal();
      this.cb.onStartTutorial();
    });
    el('btn-tut-skip').addEventListener('click', () => {
      markTutorialSeen();
      this.startedOnce = false;
      this.cb.onSwitchBattle('cannae');
    });
    el('king-pill').addEventListener('click', () => this.cb.onFocusCommander());
    el('btn-start-paused').addEventListener('click', () => this.hideBriefing());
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
    el('btn-rot-l').addEventListener('click', () => this.cb.onRotateMap(-1));
    el('btn-rot-r').addEventListener('click', () => this.cb.onRotateMap(1));
    el('btn-audio').addEventListener('click', () => this.cb.onToggleMute());

    // Contextual Living-Squad Pill buttons
    document.querySelectorAll<HTMLButtonElement>('[data-stance]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const st = btn.dataset.stance;
        if (st === 'hold') this.cb.onOrderHold();
        else if (st === 'yield') this.cb.onOrderYield();
      });
    });
    el('btn-deselect').addEventListener('click', () => this.cb.onDeselectSquad());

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
      if (this.currentBattleId === 'cannae_tutorial') {
        markTutorialSeen();
        this.startedOnce = false;
        this.cb.onSwitchBattle('cannae');
        return;
      }
      const idx = ALL_BATTLES.findIndex((b) => b.id === this.currentBaseBattleId);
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
    this.currentBaseBattleId = state.baseBattleId;
    if (isNewBattle) this.startedOnce = false;

    document.title = `The Daily Order · ${b.name} ${b.year}`;
    el('battle-title').textContent = `${b.name.toUpperCase()} ${b.year}`;
    el('wave-goal').textContent = state.waveConfig.goalLine;

    // Sync Doctrine pill
    this.refreshDoctrineButton(state);

    // Sync Battle Mode / Mutator toggles
    const isTut = state.baseBattleId === 'cannae_tutorial';
    el('brief-mutators').classList.toggle('hidden', isTut);
    el<HTMLInputElement>('chk-flip').checked = state.modifiers.flipped;
    el<HTMLInputElement>('chk-nopause').checked = state.modifiers.noPause;
    el<HTMLInputElement>('chk-fog').checked = state.modifiers.fogOfWar;
    const baseBattle = ALL_BATTLES.find((x) => x.id === state.baseBattleId);
    if (baseBattle) {
      el('lbl-flip').textContent = state.modifiers.flipped
        ? `⚔ Flipped: Playing ${baseBattle.enemyFaction}`
        : `⚔ Flip Sides (${baseBattle.enemyFaction})`;
    }

    // Populate Compact 3-line Drawer
    el('brief-eyebrow').textContent = `ORDER #${b.orderNumber} · ${b.name.toUpperCase()} · ${b.year}`;
    el('brief-title').textContent = `The Battle of ${b.name}`;
    el('brief-hook').textContent = `${state.waveConfig.goalLine}. Read the red enemy arrows, drop troops in your green zone, and tap any living squad to redirect them in slow-mo!`;

    // Reset debrief replay header & next button label
    el('replay-hist-hdr').textContent = `ACTUAL HISTORY (${b.year})`;
    if (b.id === 'cannae_tutorial') {
      el('btn-next-battle').textContent = 'Play Full Battle of Cannae →';
    } else {
      const nextIdx = (ALL_BATTLES.findIndex((x) => x.id === state.baseBattleId) + 1) % ALL_BATTLES.length;
      el('btn-next-battle').textContent = `Next: ${ALL_BATTLES[nextIdx].name} →`;
    }

    this.lastLogCount = 0;
    this.lastAlertSig = '';
    this.debriefShown = false;
    this.replayPlaying = false;
    this.replayProgress = 0;
    el('mini-log').innerHTML = '';
    el('alert-stack').innerHTML = '';
    this.hideDebrief();
    this.refreshStreakPill();

    // Build 4 Universal Clash Warband Cards in bottom deck!
    const deckWrap = el('warband-cards');
    deckWrap.innerHTML = '';
    for (const cardDef of state.waveConfig.deck) {
      const btn = document.createElement('button');
      btn.className = `w-card${cardDef.kind === 'signature' ? ' sig-card' : ''}`;
      btn.dataset.cardId = cardDef.id;
      btn.title = `${cardDef.roleLabel} (${cardDef.historicalName}) · Cost ${cardDef.cost} Gold · ${cardDef.counterTag}`;
      btn.innerHTML = `
        <img src="./assets/portraits/${cardDef.portraitKey}.webp" alt="${cardDef.historicalName}" />
        <span class="wc-role-ico">${cardDef.icon}</span>
        <span class="wc-cost">🪙${cardDef.cost}</span>
        <div class="wc-foot">
          <div class="wc-role">${cardDef.roleLabel}</div>
          <div class="wc-tag">${cardDef.counterTag}</div>
          <div class="wc-hist">${cardDef.historicalName}</div>
        </div>
        <div class="wc-status hidden"></div>
      `;
      btn.addEventListener('click', () => this.cb.onClickWarbandCard(cardDef.id));
      deckWrap.appendChild(btn);
    }

    // Populate "How It Really Went" historical story tab (after the match!)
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

  refreshDoctrineButton(state: SimState): void {
    const doc = getDoctrineDef(state.doctrineId);
    const btn = el('btn-doctrine');
    btn.textContent = `${doc.icon} ${doc.shortName} ▾`;
    btn.title = `Active Commander Doctrine: ${doc.name} — ${doc.desc} (Tap to switch)`;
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

  showPortraitGuard(show: boolean): void {
    el('portrait-guard').classList.toggle('hidden', !show);
  }

  showStarPopup(stars: number, label: string): void {
    el('sp-stars').textContent = '★'.repeat(stars) + '☆'.repeat(Math.max(0, 3 - stars));
    el('sp-label').textContent = label;
    const pop = el('star-popup');
    pop.classList.remove('hidden');
    if (this.starPopupTimer !== null) window.clearTimeout(this.starPopupTimer);
    this.starPopupTimer = window.setTimeout(() => {
      pop.classList.add('hidden');
    }, 2400);
  }

  showBattlesModal(): void {
    const prog = loadProgress();
    const daily = getTodaysDailyBattle();
    const dayKey = getDailyKey();
    const rank = getCommanderRank(prog);
    el('battles-eyebrow').textContent = `THE DAILY ORDER · ${dayKey} · ${ALL_BATTLES.length} PLAYABLE BATTLES`;
    el('battles-streak-num').textContent = String(prog.streak);
    const nextRankStr = rank.nextTitle ? ` (${rank.points}/${rank.nextPoints} pts to ${rank.nextTitle})` : ' · MAX RANK';
    el('battles-rank-line').textContent = `🎖 ${rank.title}${nextRankStr} · Next Daily Order in ${formatTimeUntilNextDaily()}`;

    const grid = el('battle-cards-grid');
    grid.innerHTML = '';
    for (const b of ALL_BATTLES) {
      const rec = prog.records[b.id];
      const isDaily = b.id === daily.id;
      const isCurrent = b.id === this.currentBaseBattleId;
      const portKey = getCommanderPortraitKey(b);
      const med = rec?.bestMedal ? getMedalMeta(rec.bestMedal) : null;
      const bothTag = rec?.won && rec?.wonFlipped ? ' · ⚔×2' : '';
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
            rec && rec.won && med && rec.bestMedal !== 'none'
              ? `<span class="b-card-medal">${med.icon} ${med.short} · ${rec.bestScore || rec.bestEcho}${bothTag}</span>`
              : rec && rec.won
                ? `<span class="b-record-won">✓ Won · Best ${rec.bestEcho}%${bothTag}</span>`
                : rec && rec.plays > 0
                  ? `<span class="b-record-new">Best ${rec.bestEcho}% · ${rec.plays} play${rec.plays === 1 ? '' : 's'}</span>`
                  : `<span class="b-record-new">${isCurrent ? 'Selected' : 'Unplayed →'}</span>`
          }
        </div>
      `;
      card.addEventListener('click', () => {
        this.hideBattlesModal();
        if (b.id !== this.currentBaseBattleId) {
          this.startedOnce = false;
          this.cb.onSwitchBattle(b.id);
        }
      });
      grid.appendChild(card);
    }

    renderWarMap(el<HTMLCanvasElement>('war-map-canvas'), ALL_BATTLES, prog, this.currentBaseBattleId, this.hoveredMapPinId);
    el('battles-modal').classList.remove('hidden');
  }

  hideBattlesModal(): void {
    el('battles-modal').classList.add('hidden');
  }

  isBattlesOpen(): boolean {
    return !el('battles-modal').classList.contains('hidden');
  }

  showBriefing(isMenu: boolean): void {
    el('briefing-modal').classList.remove('hidden');
    const resume = this.startedOnce && isMenu;
    el('btn-start-battle').classList.toggle('hidden', resume);
    el('btn-resume-battle').classList.toggle('hidden', !resume);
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
    }, 3400);
  }

  setModeHint(text: string | null): void {
    const rib = el('mode-ribbon');
    if (!text) rib.classList.add('hidden');
    else {
      rib.textContent = text;
      rib.classList.remove('hidden');
    }
  }

  setToggleStates(_labelsOn: boolean, muted: boolean, _camPreset: string): void {
    const aBtn = el('btn-audio');
    aBtn.classList.toggle('active', !muted);
    aBtn.textContent = muted ? '🔇' : '🔊';
  }

  update(
    state: SimState,
    selectedIds: Set<string>,
    _assets: GameAssets,
    tutorialPrompt?: TutorialPrompt | null,
    armedCardId?: WarbandCardId | null,
  ): void {
    // 0. Wave Deploy / Between-Wave Banner
    const showWaveBanner =
      (state.wavePhase === 'deploy' || state.wavePhase === 'intermission') &&
      !this.isAnyModalOpen() &&
      !state.outcome;
    const banner = el('scout-banner');
    banner.classList.toggle('hidden', !showWaveBanner);

    const waveNum = Math.min(state.waveTotal, state.waveIndex + 1);
    const curWave = state.waveConfig.waves[state.waveIndex];
    if (showWaveBanner && curWave) {
      if (state.wavePhase === 'deploy') {
        el('scout-eyebrow').textContent = `DEPLOY · WAVE 1 / ${state.waveTotal} · ${curWave.title.toUpperCase()}`;
        el('scout-msg').textContent = curWave.subtitle;
        el('btn-scout-begin').textContent = '⚔ FIGHT!';
        el('btn-doctrine').classList.remove('hidden');
        el('btn-scout-warroom').classList.remove('hidden');
      } else {
        const secs = Math.max(1, Math.ceil(state.waveTimer));
        el('scout-eyebrow').textContent = `NEXT WAVE IN ${secs}s · ${curWave.title.toUpperCase()}`;
        el('scout-msg').textContent = curWave.subtitle;
        el('btn-scout-begin').textContent = `⚔ Send Wave ${waveNum} Now`;
        el('btn-doctrine').classList.add('hidden');
        el('btn-scout-warroom').classList.add('hidden');
      }
    }

    // 1. Top Bar: Wave Pill, 3 Stars & Commander Health Pill
    const waveBadge = el('wave-badge');
    waveBadge.textContent =
      state.wavePhase === 'intermission'
        ? `WAVE ${waveNum} IN ${Math.max(1, Math.ceil(state.waveTimer))}s`
        : `WAVE ${waveNum} / ${state.waveTotal}`;
    waveBadge.classList.toggle('intermission', state.wavePhase === 'intermission');

    const cmd = state.squads.find((s) => s.side === 'player' && s.def.archetype === 'commander');
    const kingPill = el('king-pill');
    if (cmd) {
      const hpRatio = Math.max(0, cmd.aliveCount / Math.max(1, cmd.initialCount));
      el('king-name').textContent = cmd.def.shortName;
      const fill = el('king-hp-fill');
      fill.style.width = `${Math.round(hpRatio * 100)}%`;
      fill.style.background = hpRatio > 0.6 ? '#62c456' : hpRatio > 0.3 ? '#ebad38' : '#f04b40';
      kingPill.classList.toggle('danger', cmd.aliveCount > 0 && (cmd.engaged || hpRatio <= 0.65));
      kingPill.classList.toggle('dead', cmd.aliveCount <= 0);
    }

    for (let i = 1; i <= 3; i++) {
      el(`lstar-${i}`).classList.toggle('earned', state.liveStars >= i);
    }
    if (state.pendingStarPopup) {
      this.showStarPopup(state.pendingStarPopup.stars, state.pendingStarPopup.label);
      state.pendingStarPopup = null;
    }

    // 2. Clickable Tactical Alert Stack
    const alertSig = state.alerts.map((a) => `${a.id}:${a.title}:${a.detail}`).join('|');
    if (alertSig !== this.lastAlertSig) {
      this.lastAlertSig = alertSig;
      const stack = el('alert-stack');
      stack.innerHTML = '';
      for (const al of state.alerts) {
        const btn = document.createElement('button');
        btn.className = `alert-pill ${al.kind}`;
        btn.innerHTML = `<div class="a-title">${al.title}</div><div class="a-detail">${al.detail}</div>`;
        btn.addEventListener('click', () => this.cb.onFocusPoint(al.x, al.y, 1.24));
        stack.appendChild(btn);
      }
    }

    // 3. Tutorial card (only in tutorial battle)
    const tutCard = el('tutorial-card');
    if (tutorialPrompt && !this.isAnyModalOpen()) {
      tutCard.classList.remove('hidden');
      el('tut-step').textContent = `TUTORIAL · STEP ${tutorialPrompt.stepIndex} / ${tutorialPrompt.totalSteps}`;
      el('tut-title').textContent = tutorialPrompt.title;
      el('tut-body').innerHTML = tutorialPrompt.body;
    } else {
      tutCard.classList.add('hidden');
    }

    if (state.pendingBeatToast) {
      this.showBeatToast(state.pendingBeatToast);
      state.pendingBeatToast = null;
    }

    // 4. Clock & Pause button
    el('battle-clock').textContent = formatClock(state.time);
    const pBtn = el<HTMLButtonElement>('btn-pause');
    pBtn.textContent = state.modifiers.noPause ? '🔒' : state.paused ? '▶' : '⏸';
    pBtn.classList.toggle('active', state.paused && state.wavePhase !== 'deploy' && !state.outcome);
    el('pause-ribbon').classList.toggle(
      'hidden',
      !state.paused || state.wavePhase === 'deploy' || this.isAnyModalOpen() || Boolean(state.outcome),
    );

    // 5. Clash Gold/Momentum Bar + Squad Cap + 4 Warband Cards!
    const wholeGold = Math.floor(state.gold + 0.001);
    el('gold-num').textContent = String(wholeGold);
    el('gold-fill').style.width = `${Math.min(100, (state.gold / Math.max(1, state.maxGold)) * 100)}%`;

    const livingSquads = getLivingPlayerSquadCount(state);
    const isFull = livingSquads >= state.maxPlayerSquads;
    const capPill = el('squad-cap-pill');
    capPill.textContent = `${livingSquads} / ${state.maxPlayerSquads} SQUADS`;
    capPill.classList.toggle('full', isFull);

    document.querySelectorAll<HTMLButtonElement>('.w-card[data-card-id]').forEach((btn) => {
      const cid = btn.dataset.cardId as WarbandCardId;
      const def = state.waveConfig.deck.find((d) => d.id === cid);
      if (!def) return;
      const canAfford = state.gold + 0.001 >= def.cost;
      const blockedByCap = def.kind === 'squad' && isFull;
      const playable = canAfford && !blockedByCap && !state.outcome;

      btn.classList.toggle('armed', armedCardId === cid);
      btn.classList.toggle('cant-afford', !playable);
      const statusEl = btn.querySelector<HTMLElement>('.wc-status');
      if (statusEl) {
        if (armedCardId === cid) {
          statusEl.textContent = 'TAP MAP!';
          statusEl.classList.remove('hidden');
        } else if (blockedByCap) {
          statusEl.textContent = '5/5 FULL';
          statusEl.classList.remove('hidden');
        } else {
          statusEl.classList.add('hidden');
        }
      }
    });

    // 6. Contextual Living-Squad Pill (ONLY visible when a living squad is tapped & no card is armed!)
    this.updateSelectionStrip(state, selectedIds, Boolean(armedCardId));

    // 7. Compact 2-line Mini Log Ticker (desktop)
    if (state.logs.length !== this.lastLogCount) {
      this.lastLogCount = state.logs.length;
      const mini = el('mini-log');
      const recent = state.logs.slice(-2);
      mini.innerHTML = recent.map((e) => `<div class="mini-log-row ${e.kind}">${e.text}</div>`).join('');
    }

    // 8. Debrief modal trigger + replay & War Room refresh
    if (state.outcome && !this.debriefShown) {
      this.openDebrief(state);
    }
    if (!el('debrief-modal').classList.contains('hidden')) {
      this.tickReplay(state);
      el('debrief-countdown').textContent = `Next Daily Order in ${formatTimeUntilNextDaily()}`;
    }
    if (this.isBattlesOpen()) {
      const prog = loadProgress();
      const rank = getCommanderRank(prog);
      const nextRankStr = rank.nextTitle ? ` (${rank.points}/${rank.nextPoints} pts to ${rank.nextTitle})` : ' · MAX RANK';
      el('battles-rank-line').textContent = `🎖 ${rank.title}${nextRankStr} · Next Daily Order in ${formatTimeUntilNextDaily()}`;
      renderWarMap(el<HTMLCanvasElement>('war-map-canvas'), ALL_BATTLES, prog, this.currentBaseBattleId, this.hoveredMapPinId);
    }
  }

  private updateSelectionStrip(state: SimState, selectedIds: Set<string>, cardArmed: boolean): void {
    const strip = el('selection-strip');
    const selected: SquadState[] = [];
    for (const sq of state.squads) {
      if (selectedIds.has(sq.id) && sq.aliveCount > 0 && !sq.exited) selected.push(sq);
    }

    if (selected.length === 0 || cardArmed || state.outcome) {
      strip.classList.add('hidden');
      return;
    }

    strip.classList.remove('hidden');
    const sq = selected[0];
    const isPlayerSel = selected.every((s) => s.side === 'player');
    const icon = getUniversalRoleIcon(sq.def.archetype);

    el('unit-name').textContent = selected.length === 1 ? `${icon} ${sq.def.name}` : `${selected.length} Squads Selected`;

    const pills: Array<{ text: string; cls: string }> = [
      { text: `${sq.aliveCount}/${sq.initialCount}`, cls: '' },
      { text: getMoraleLabel(sq.morale, sq.stats.moraleMax, sq.routing), cls: sq.routing ? 'danger' : '' },
      { text: getStaminaLabel(sq.stamina), cls: sq.stamina < 30 ? 'warn' : '' },
    ];
    if (sq.braced) pills.push({ text: '🛡 Holding (-25%)', cls: 'good' });
    if (sq.rearHit) pills.push({ text: 'Rear Hit!', cls: 'danger' });
    else if (sq.flanked) pills.push({ text: 'Flanked!', cls: 'warn' });
    el('unit-badges').innerHTML = pills.map((p) => `<span class="u-badge ${p.cls}">${p.text}</span>`).join('');
    el('unit-meta').textContent = isPlayerSel
      ? 'Tap anywhere on the map to flank/move, or tap an enemy to focus-attack!'
      : sq.def.roleDesc;

    document.querySelectorAll<HTMLButtonElement>('[data-stance]').forEach((btn) => {
      btn.disabled = !isPlayerSel;
      const st = btn.dataset.stance;
      const active =
        isPlayerSel &&
        (st === 'hold'
          ? selected.every((s) => s.order === 'hold')
          : selected.some((s) => s.order === 'yield'));
      btn.classList.toggle('active', active);
    });
  }

  private openDebrief(state: SimState): void {
    const out = state.outcome;
    if (!out) return;
    const b = state.battle;
    this.debriefShown = true;

    const med = getMedalMeta(out.medal);
    el('debrief-eyebrow').textContent = `${out.winner === 'player' ? 'VICTORY' : 'DEFEAT'} · ORDER #${b.orderNumber} · ${b.name.toUpperCase()} ${b.year}`;
    el('debrief-title').textContent = out.title;
    el('debrief-sub').textContent = out.subtitle;
    el('debrief-echo').textContent = `${out.echoPct}%`;
    el('debrief-medal-ico').textContent = med.icon;
    el('debrief-medal-tier').textContent = med.short;
    el('debrief-score').textContent = `${out.score} / 1000`;
    el('debrief-medal-badge').className = `medal-badge ${med.cls}`;
    el('debrief-next-goal').textContent = out.nextGoalText;
    el('debrief-countdown').textContent = `Next Daily Order in ${formatTimeUntilNextDaily()}`;

    const pSurvPct = Math.round((out.playerAlive / Math.max(1, out.playerTotal)) * 100);
    const eLostPct = Math.round(((out.enemyTotal - out.enemyAlive) / Math.max(1, out.enemyTotal)) * 100);
    el('debrief-stats').innerHTML = `
      <div class="d-stat"><div class="k">Battle Time</div><div class="v">${formatClock(out.time)}</div></div>
      <div class="d-stat"><div class="k">Waves Cleared</div><div class="v">${out.winner === 'player' ? state.waveTotal : state.waveIndex} / ${state.waveTotal}</div></div>
      <div class="d-stat"><div class="k">${b.playerFaction} Survived</div><div class="v">${pSurvPct}%</div></div>
      <div class="d-stat"><div class="k">${b.enemyFaction} Defeated</div><div class="v">${eLostPct}%</div></div>
    `;

    const mvpEl = el('debrief-mvp');
    if (out.mvp) {
      mvpEl.classList.remove('hidden');
      mvpEl.innerHTML = `
        <img src="./assets/portraits/${out.mvp.portraitKey}.webp" alt="${out.mvp.name}" />
        <div>
          <div class="mvp-eyebrow">🏆 Squad of the Battle (MVP)</div>
          <div class="mvp-name">${out.mvp.name} <span style="font-family:Inter,sans-serif;font-size:11px;font-weight:700;color:#6e4e20">(${out.mvp.aliveCount}/${out.mvp.initialCount} survived)</span></div>
          <div class="mvp-cite">${out.mvp.citation}</div>
        </div>
      `;
    } else {
      mvpEl.classList.add('hidden');
    }

    const chronList = el('debrief-chronicle-list');
    const entries = out.chronicle ?? [];
    chronList.innerHTML =
      entries.length > 0
        ? entries
            .map(
              (c) => `
          <div class="chron-row">
            <span class="chron-time">${formatClock(c.time)}</span>
            <span class="chron-ico">${c.icon}</span>
            <span>${c.text}</span>
          </div>
        `,
            )
            .join('')
        : '<div class="chron-row"><span>A sharp tactical clash — replay to earn a higher medal!</span></div>';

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

    let isOfficial = false;
    let streakNow = loadProgress().streak;
    if (b.id === 'cannae_tutorial') {
      markTutorialSeen();
    } else {
      const res = recordBattleResult(b.id, out);
      isOfficial = res.isFirstOfficialDaily;
      streakNow = res.progress.streak;
    }
    el('debrief-official').classList.toggle('hidden', !isOfficial);
    this.refreshStreakPill();

    const makeBar = (pct: number, fillEmoji: string) => {
      const filled = Math.max(0, Math.min(5, Math.round(pct / 20)));
      return fillEmoji.repeat(filled) + '⬜'.repeat(5 - filled);
    };
    const shareBtn = el('btn-copy-share');
    shareBtn.textContent = '📋 Copy Share Card';
    shareBtn.onclick = () => {
      const stars = '⭐'.repeat(state.liveStars) + '☆'.repeat(Math.max(0, 3 - state.liveStars));
      const streakLine = streakNow > 0 ? `🔥 ${streakNow}-Day Streak · ` : '';
      const modTags: string[] = [];
      if (out.flipped) modTags.push(`⚔️ FLIPPED (${b.playerFaction.toUpperCase()})`);
      if (out.fogOfWar) modTags.push('🌫 FOG');
      if (out.noPause) modTags.push('⏱ IRONMAN');
      const txt = [
        `⚔️ THE DAILY ORDER #${b.orderNumber} — ${b.name.toUpperCase()} (${b.year})${modTags.length ? ' · ' + modTags.join(' ') : ''}`,
        `${med.icon} ${med.label.toUpperCase()} · ${out.score}/1000 · ${stars} · ⏱ ${formatClock(out.time)}`,
        `🛡️ ${makeBar(pSurvPct, '🟦')} ${pSurvPct}% Survived · ⚔️ ${makeBar(eLostPct, '🟥')} ${eLostPct}% Routed`,
        ...(out.mvp ? [`🏆 MVP: ${out.mvp.name} (${out.mvp.kills} kills)`] : []),
        `${streakLine}https://thedailyorder.io`,
      ].join('\n');
      navigator.clipboard?.writeText(txt).then(
        () => {
          shareBtn.textContent = '✓ Copied Share Card!';
          setTimeout(() => (shareBtn.textContent = '📋 Copy Share Card'), 2200);
        },
        () => {
          window.prompt('Copy your battle card:', txt);
        },
      );
    };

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
