import './royale.css';
import { ARENAS, getArenaById, getTodaysArena } from './royale/arenas.ts';
import {
  ROYALE_DT,
  activateCommanderPower,
  createRoyaleState,
  getCardDef,
  isPointInPlayerDeploy,
  playPlayerCard,
  stepRoyaleSim,
} from './royale/engine.ts';
import { RoyaleScene3D } from './royale/scene3d.ts';
import type { SceneDeployPreview } from './royale/scene3d.ts';
import { renderHudOverlay } from './royale/hudOverlay.ts';
import {
  ICON_ARENAS,
  ICON_BOLT,
  ICON_COIN,
  ICON_MEDAL,
  ICON_PAUSE,
  ICON_PLAY,
  ICON_RESTART,
  ICON_SCROLL,
  ICON_SHARE,
  ICON_SOUND_OFF,
  ICON_SOUND_ON,
  ICON_STAR_EMPTY,
  ICON_STAR_FILLED,
  getPowerIconSvg,
} from './ui/icons.ts';
import type { ArenaDef, RoyaleState } from './royale/types.ts';
import { BattleAudio } from './audio/synth.ts';

function el<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

const stageEl = el<HTMLElement>('r-stage');
const canvas = el<HTMLCanvasElement>('royale-canvas');
const hudCanvas = el<HTMLCanvasElement>('royale-hud-canvas');
const hudCtx = hudCanvas.getContext('2d')!;
const scene3d = new RoyaleScene3D(canvas);
const audio = new BattleAudio();

// Populate crisp custom SVG chrome icons (Zero OS emojis!)
el('ico-arenas').innerHTML = ICON_ARENAS;
el('ico-mute').innerHTML = ICON_SOUND_ON;
el('ico-crown-p').innerHTML = ICON_STAR_FILLED;
el('ico-crown-e').innerHTML = ICON_STAR_FILLED;
el('ico-pause').innerHTML = ICON_PAUSE;
el('ico-restart').innerHTML = ICON_RESTART;
el('ico-resume').innerHTML = ICON_PLAY;
el('ico-p-arenas').innerHTML = ICON_ARENAS;
el('ico-p-restart').innerHTML = ICON_RESTART;
el('ico-gold-coin').innerHTML = ICON_COIN;
el('ico-fever').innerHTML = ICON_BOLT;
el('ico-res-medal').innerHTML = ICON_MEDAL;
el('ico-hist-scroll').innerHTML = ICON_SCROLL;
el('ico-share').innerHTML = ICON_SHARE;
el('ico-r-rematch').innerHTML = ICON_RESTART;

function resolveInitialArena(): ArenaDef {
  const params = new URLSearchParams(window.location.search);
  const q = params.get('battle') || window.location.hash.replace(/^#/, '');
  if (q) {
    const found = getArenaById(q);
    if (found) return found;
  }
  return getTodaysArena();
}

let currentArena: ArenaDef = resolveInitialArena();
let state: RoyaleState = createRoyaleState(currentArena);

// Hand selection & Drag-to-Drop state
let selectedHandIndex: number | null = null;
let draggingFromCard = false;
let dragPointerId: number | null = null;
let dragStartClient = { x: 0, y: 0 };
let dragMoved = false;
let dragPointerType = 'mouse';
let wasSelectedOnDown = false;
let pointerArenaPt = { x: 240, y: 540 };
let pointerOverCanvas = false;

let lastHandSig = '';
let resultShown = false;
let prevAffordable: boolean[] = [false, false, false, false];
const readyTimers: Array<number | undefined> = [undefined, undefined, undefined, undefined];

let stageW = 480;
let stageH = 600;
let wasStarted = false;
let bannerTimer: number | undefined;

function triggerBattleBanner(): void {
  const b = el('r-battle-banner');
  b.classList.remove('hidden');
  b.style.animation = 'none';
  void b.offsetWidth;
  b.style.animation = '';
  if (bannerTimer) window.clearTimeout(bannerTimer);
  bannerTimer = window.setTimeout(() => b.classList.add('hidden'), 1460);
}

function resizeCanvas(): void {
  stageW = Math.max(240, stageEl.clientWidth);
  stageH = Math.max(320, stageEl.clientHeight);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  hudCanvas.width = Math.floor(stageW * dpr);
  hudCanvas.height = Math.floor(stageH * dpr);
  hudCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  scene3d.resize(stageW, stageH);
}

function clientToArena(clientX: number, clientY: number): { x: number; y: number; inside: boolean } {
  return scene3d.screenToArena(clientX, clientY);
}

/** Shifts touch drag rays slightly upward so deployed unit previews hover cleanly above the thumb. */
function clientToArenaWithLift(
  clientX: number,
  clientY: number,
  isTouchDrag: boolean,
): { x: number; y: number; inside: boolean } {
  return scene3d.screenToArena(clientX, isTouchDrag ? clientY - 42 : clientY);
}

function formatTimer(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function initArenaUI(): void {
  const a = state.arena;
  document.title = `The Daily Order · ${a.name} ${a.year}`;
  el('royale-shell').dataset.arena = a.id;
  el('r-arena-name').textContent = a.name.toUpperCase();
  el('r-arena-year').textContent = a.year;
  el('modal-result').classList.add('hidden');
  el('r-pause-overlay').classList.add('hidden');
  el('r-battle-banner').classList.add('hidden');
  el('ico-pause').innerHTML = ICON_PAUSE;
  el('rp-icon').innerHTML = getPowerIconSvg(a.commanderPower.id);
  resultShown = false;
  wasStarted = false;
  selectedHandIndex = null;
  draggingFromCard = false;
  dragPointerId = null;
  dragMoved = false;
  wasSelectedOnDown = false;
  lastHandSig = '';
  prevAffordable = [false, false, false, false];
  audio.onBattleChange({ id: a.id, weather: a.weather });
  resizeCanvas();
  scene3d.rebuildArena(state);
  renderHandUI(true);
}

function switchArena(arenaId: string): void {
  const next = getArenaById(arenaId);
  if (!next) return;
  currentArena = next;
  state = createRoyaleState(currentArena);
  initArenaUI();
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('battle', currentArena.id);
    url.hash = '';
    window.history.replaceState({}, '', url.toString());
  } catch {}
}

function restartMatch(): void {
  state = createRoyaleState(currentArena);
  initArenaUI();
}

function renderHandUI(force = false): void {
  const sig = `${state.playerHand.join(',')}|${state.playerQueue[0] ?? ''}`;
  if (force || sig !== lastHandSig) {
    lastHandSig = sig;
    const handWrap = el('r-hand');
    handWrap.innerHTML = '';

    state.playerHand.forEach((cid, idx) => {
      const def = getCardDef(state.arena, 'player', cid);
      const portraitSrc = `./assets/royale/units/${def.portraitKey}.png`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rc-card';
      btn.dataset.slot = String(idx);
      btn.dataset.card = cid;
      btn.title = `${def.roleLabel} (${def.historicalName}) · Cost ${def.cost} Gold · ${def.counterTag}`;
      btn.innerHTML = `
        <span class="rc-cost"><span class="rc-cost-shine"></span>${def.cost}</span>
        ${cid === 'champion' ? `<span class="rc-star">${ICON_STAR_FILLED}</span>` : ''}
        <div class="rc-art"><img src="${portraitSrc}" alt="${def.historicalName}" draggable="false" /></div>
        <div class="rc-foot">
          <div class="rc-role">${def.roleLabel}</div>
          <div class="rc-tag">${def.counterTag}</div>
        </div>
      `;

      // Unified Tap-to-Select, Tap-to-Cancel, and Thumb-Lifted Drag-to-Drop on touch & mouse!
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        audio.unlock();
        audio.startMusic();
        if (state.outcome || state.paused) return;
        const canAfford = state.playerGold + 0.001 >= def.cost;
        if (!canAfford) return;

        wasSelectedOnDown = selectedHandIndex === idx;
        dragStartClient = { x: e.clientX, y: e.clientY };
        dragMoved = false;
        dragPointerType = e.pointerType || 'mouse';
        selectedHandIndex = idx;
        dragPointerId = e.pointerId;
        draggingFromCard = true;
        if (!wasSelectedOnDown) audio.select();

        const pt = clientToArenaWithLift(e.clientX, e.clientY, false);
        pointerArenaPt = { x: pt.x, y: pt.y };
        pointerOverCanvas = pt.inside;
      });

      handWrap.appendChild(btn);
    });

    // Render NEXT preview card with curated 3D illustrated character portrait!
    const nextId = state.playerQueue[0];
    if (nextId) {
      const nextDef = getCardDef(state.arena, 'player', nextId);
      const nextEl = el('r-next-card');
      nextEl.dataset.card = nextId;
      nextEl.innerHTML = `
        <img src="./assets/royale/units/${nextDef.portraitKey}.png" alt="${nextDef.roleLabel}" draggable="false" />
        <span class="rn-lbl">${nextDef.roleLabel}</span>
      `;
    }
  }

  // Fast per-frame affordable, card-ready bounce & selected styling update
  document.querySelectorAll<HTMLButtonElement>('.rc-card[data-slot]').forEach((btn) => {
    const idx = Number(btn.dataset.slot);
    const cid = state.playerHand[idx];
    const def = getCardDef(state.arena, 'player', cid);
    const affordable = state.playerGold + 0.001 >= def.cost && !state.outcome;
    const becameReady = !force && state.started && !prevAffordable[idx] && affordable;
    prevAffordable[idx] = affordable;
    btn.classList.toggle('locked', !affordable);
    btn.classList.toggle('selected', selectedHandIndex === idx);
    btn.classList.toggle(
      'dragging',
      selectedHandIndex === idx && draggingFromCard && dragMoved && pointerOverCanvas,
    );
    if (becameReady) {
      btn.classList.remove('just-ready');
      void btn.offsetWidth;
      btn.classList.add('just-ready');
      if (readyTimers[idx]) window.clearTimeout(readyTimers[idx]);
      readyTimers[idx] = window.setTimeout(() => btn.classList.remove('just-ready'), 460);
    }
  });
}

function openArenasModal(): void {
  const today = getTodaysArena();
  const list = el('arena-list');
  list.innerHTML = '';
  for (const a of ARENAS) {
    const btn = document.createElement('button');
    btn.className = `arena-item${a.id === currentArena.id ? ' active' : ''}`;
    btn.innerHTML = `
      <img src="./assets/arenas/${a.id}.jpg" alt="${a.name}" />
      <div class="ai-body">
        <div class="ai-top">
          <span class="ai-name">#${a.orderNumber} ${a.name} (${a.year})</span>
          ${a.id === today.id ? '<span class="ai-daily">★ TODAY</span>' : ''}
        </div>
        <div class="ai-biome">${a.biomeTitle} · ${a.playerFaction} vs ${a.enemyFaction}</div>
        <div class="ai-hint">${a.biomeHint}</div>
      </div>
    `;
    btn.addEventListener('click', () => {
      el('modal-arenas').classList.add('hidden');
      switchArena(a.id);
    });
    list.appendChild(btn);
  }
  el('modal-arenas').classList.remove('hidden');
}

function openResultModal(): void {
  const out = state.outcome;
  if (!out) return;
  resultShown = true;
  const a = state.arena;

  const starsWrap = el('res-stars');
  starsWrap.innerHTML = [0, 1, 2]
    .map((i) => {
      const earned = i < out.playerCrowns;
      const cls = `res-star ${earned ? 'earned' : 'empty'}${i === 1 ? ' center' : ''}`;
      const delay = `${(0.12 + i * 0.24).toFixed(2)}s`;
      return `<span class="${cls}" style="animation-delay:${delay}">${earned ? ICON_STAR_FILLED : ICON_STAR_EMPTY}</span>`;
    })
    .join('');
  el('res-sunburst').classList.toggle('hidden', out.winner !== 'player');
  el('res-eyebrow').textContent = `${a.name.toUpperCase()} · ${a.year} · ${a.biomeTitle.toUpperCase()}`;
  el('res-title').textContent = out.title.replace(/[\u{1F300}-\u{1FAFF}⚡]/gu, '').trim();
  el('res-sub').textContent = out.subtitle;
  const medalWrap = el('res-medal');
  if (out.historianMedal) {
    medalWrap.classList.remove('hidden');
    el('res-medal-txt').textContent = out.historianMedal.title.replace(/[\u{1F300}-\u{1FAFF}🏅]/gu, '').trim();
    el('res-medal-sub').textContent = `${out.historianMedal.subtitle} · +100 Bonus`;
  } else {
    medalWrap.classList.add('hidden');
  }

  el('res-stats').innerHTML = `
    <div class="res-stat"><div class="k">Score</div><div class="v">${out.score}</div></div>
    <div class="res-stat"><div class="k">Time</div><div class="v">${formatTimer(out.timeElapsed)}</div></div>
    <div class="res-stat"><div class="k">Foes Slain</div><div class="v">${out.enemyUnitsSlain}</div></div>
  `;
  el('res-history-body').textContent = a.historyTakeaway;

  const shareBtn = el('btn-res-share');
  const shareTxt = el('res-share-txt');
  shareTxt.textContent = 'Copy Share Card';
  shareBtn.onclick = () => {
    const starEmojis = '⭐'.repeat(out.playerCrowns) + '☆'.repeat(Math.max(0, 3 - out.playerCrowns));
    const lines = [
      `THE DAILY ORDER #${a.orderNumber} — ${a.name.toUpperCase()} (${a.year})`,
      `${out.winner === 'player' ? 'VICTORY' : 'DEFEAT'}${out.suddenDeathWin ? ' (SUDDEN DEATH)' : ''} · ${starEmojis} (${out.playerCrowns}–${out.enemyCrowns}) · Score ${out.score}/1000`,
      `Biome: ${a.biomeTitle} · Time ${formatTimer(out.timeElapsed)}`,
    ];
    if (out.historianMedal) lines.push(`${out.historianMedal.title} — ${out.historianMedal.subtitle}`);
    lines.push(`https://thedailyorder.io`);
    const txt = lines.join('\n');
    navigator.clipboard?.writeText(txt).then(
      () => {
        shareTxt.textContent = 'Copied!';
        setTimeout(() => (shareTxt.textContent = 'Copy Share Card'), 2000);
      },
      () => window.prompt('Copy your battle card:', txt),
    );
  };

  el('modal-result').classList.remove('hidden');
}

// ==================== GLOBAL POINTER (DRAG & TAP DEPLOY) ====================

window.addEventListener('pointermove', (e) => {
  let isTouchDrag = false;
  if (draggingFromCard && e.pointerId === dragPointerId) {
    if (!dragMoved && Math.hypot(e.clientX - dragStartClient.x, e.clientY - dragStartClient.y) > 10) {
      dragMoved = true;
    }
    isTouchDrag = dragPointerType === 'touch' && dragMoved;
  }
  const pt = clientToArenaWithLift(e.clientX, e.clientY, isTouchDrag);
  pointerArenaPt = { x: pt.x, y: pt.y };
  pointerOverCanvas = pt.inside;
});

function finishCardDrag(clientX: number, clientY: number, pointerId: number, cancelled: boolean): void {
  if (!draggingFromCard || pointerId !== dragPointerId) return;
  const isTouchDrag = dragPointerType === 'touch' && dragMoved;
  const pt = clientToArenaWithLift(clientX, clientY, isTouchDrag);
  if (!cancelled && dragMoved && pt.inside && selectedHandIndex !== null) {
    const res = playPlayerCard(state, selectedHandIndex, pt.x, pt.y);
    if (res.ok) {
      selectedHandIndex = null;
      renderHandUI(true);
    }
  } else if (cancelled || (!dragMoved && wasSelectedOnDown) || (dragMoved && !pt.inside)) {
    selectedHandIndex = null;
    renderHandUI(false);
  }
  draggingFromCard = false;
  dragPointerId = null;
  dragMoved = false;
  wasSelectedOnDown = false;
}

window.addEventListener('pointerup', (e) => {
  finishCardDrag(e.clientX, e.clientY, e.pointerId, false);
});

window.addEventListener('pointercancel', (e) => {
  finishCardDrag(e.clientX, e.clientY, e.pointerId, true);
});

canvas.addEventListener('pointerdown', (e) => {
  audio.unlock();
  audio.startMusic();
  if (state.outcome || state.paused) return;
  const pt = clientToArena(e.clientX, e.clientY);
  pointerArenaPt = { x: pt.x, y: pt.y };
  pointerOverCanvas = true;

  if (selectedHandIndex !== null) {
    const res = playPlayerCard(state, selectedHandIndex, pt.x, pt.y);
    if (res.ok) {
      selectedHandIndex = null;
      renderHandUI(true);
    }
  }
});

// ==================== BUTTONS & KEYBOARD ====================

el('btn-arenas').addEventListener('click', () => openArenasModal());
el('btn-arena-pill').addEventListener('click', () => openArenasModal());
el('btn-power').addEventListener('click', () => {
  audio.unlock();
  audio.startMusic();
  activateCommanderPower(state);
});
el('btn-close-arenas').addEventListener('click', () => el('modal-arenas').classList.add('hidden'));
el('modal-arenas').addEventListener('click', (e) => {
  if (e.target === el('modal-arenas')) el('modal-arenas').classList.add('hidden');
});

el('btn-mute').addEventListener('click', () => {
  const muted = audio.toggleMute();
  const btn = el('btn-mute');
  el('ico-mute').innerHTML = muted ? ICON_SOUND_OFF : ICON_SOUND_ON;
  btn.classList.toggle('active', !muted);
});

const togglePause = () => {
  if (state.outcome) return;
  state.paused = !state.paused;
  el('r-pause-overlay').classList.toggle('hidden', !state.paused);
  el('ico-pause').innerHTML = state.paused ? ICON_PLAY : ICON_PAUSE;
};
el('btn-pause').addEventListener('click', togglePause);
el('btn-resume').addEventListener('click', togglePause);
el('btn-pause-arenas').addEventListener('click', () => {
  state.paused = false;
  el('r-pause-overlay').classList.add('hidden');
  openArenasModal();
});
el('btn-pause-restart').addEventListener('click', () => restartMatch());
el('btn-restart').addEventListener('click', () => restartMatch());
el('btn-res-rematch').addEventListener('click', () => restartMatch());
el('btn-res-next').addEventListener('click', () => {
  const idx = ARENAS.findIndex((a) => a.id === currentArena.id);
  const next = ARENAS[(idx + 1) % ARENAS.length];
  switchArena(next.id);
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    togglePause();
  } else if (e.code === 'KeyM') {
    el('btn-mute').click();
  } else if (e.code === 'KeyQ' || e.code === 'KeyE') {
    activateCommanderPower(state);
  } else if (e.code === 'Escape') {
    selectedHandIndex = null;
  } else if (e.code >= 'Digit1' && e.code <= 'Digit4') {
    const idx = Number(e.code.replace('Digit', '')) - 1;
    const cid = state.playerHand[idx];
    const def = getCardDef(state.arena, 'player', cid);
    if (state.playerGold + 0.001 >= def.cost) {
      selectedHandIndex = selectedHandIndex === idx ? null : idx;
      audio.select();
    }
  }
});

// Global iOS Safari / Mobile audio unlock on first gesture
const unlockMobileAudio = () => {
  audio.unlock();
  if (!audio.muted && !state.outcome) audio.startMusic();
};
window.addEventListener('touchstart', unlockMobileAudio, { capture: true, passive: true });
window.addEventListener('touchend', unlockMobileAudio, { capture: true, passive: true });
window.addEventListener('pointerdown', unlockMobileAudio, { capture: true, passive: true });
window.addEventListener('click', unlockMobileAudio, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) audio.resumeIfNeeded();
});

// ==================== BOOT & MAIN 60FPS LOOP ====================

window.addEventListener('resize', resizeCanvas);
window.addEventListener('orientationchange', () => setTimeout(resizeCanvas, 120));
initArenaUI();
audio.preload();

let lastTs = performance.now();
let accum = 0;
let visualTime = 0;
let shakeMag = 0;
let hitStopMag = 0;

function frame(now: number): void {
  const rawDt = Math.min(0.08, (now - lastTs) / 1000);
  lastTs = now;
  visualTime += rawDt;

  if (state.started && !wasStarted) {
    wasStarted = true;
    triggerBattleBanner();
  }

  // Hit-stop micro-freeze on explosive impacts (consumes state.hitStopTimer!)
  if (state.hitStopTimer > 0) {
    hitStopMag = Math.max(hitStopMag, state.hitStopTimer);
    state.hitStopTimer = 0;
  }
  const simFrozenByHitStop = hitStopMag > 0;
  if (hitStopMag > 0) hitStopMag = Math.max(0, hitStopMag - rawDt);

  if (!state.paused && !state.outcome && !simFrozenByHitStop) {
    accum += rawDt;
    let steps = 0;
    while (accum >= ROYALE_DT && steps < 5) {
      stepRoyaleSim(state, ROYALE_DT);
      accum -= ROYALE_DT;
      steps++;
    }
  }

  // Camera impact shake decay
  if (state.cameraShake > 0) {
    shakeMag = Math.max(shakeMag, state.cameraShake);
    state.cameraShake = 0;
  }
  shakeMag *= Math.pow(0.015, rawDt);
  const shakeOffset =
    shakeMag > 0.25
      ? { x: (Math.random() - 0.5) * shakeMag * 2, y: (Math.random() - 0.5) * shakeMag * 2 }
      : { x: 0, y: 0 };

  // Flush Audio SFX cues cleanly
  while (state.audioEvents.length > 0) {
    const ev = state.audioEvents.shift()!;
    if (ev === 'drop') audio.orderMove();
    else if (ev === 'clash') audio.clash();
    else if (ev === 'arrow') audio.arrow();
    else if (ev === 'charge') audio.charge();
    else if (ev === 'rally') audio.rally();
    else if (ev === 'stakes') audio.stakes();
    else if (ev === 'star') audio.starEarned();
    else if (ev === 'victory') audio.victory();
    else if (ev === 'defeat') audio.defeat();
  }

  // Keep era-specific Clash soundtrack synced to prep -> battle -> 2× Gold Fever!
  const combatRatio = Math.min(1, state.fighters.length / 8);
  audio.updateBattleState(
    {
      paused: state.paused,
      started: state.started,
      doubleGold: state.doubleGold,
      outcome: state.outcome,
      battle: { id: state.arena.id, weather: state.arena.weather },
      squads: state.fighters.map((f) => ({
        side: f.side,
        x: f.x,
        y: f.y,
        aliveCount: 1,
        exited: false,
        engaged: f.animState !== 'march' || combatRatio > 0.45,
        def: { archetype: f.weapon === 'bow' ? 'archer' : 'heavy_inf' },
      })),
      projectiles: state.projectiles.map((p) => ({ x: p.x, y: p.y })),
    },
    {
      viewW: state.arena.width,
      worldToScreen: (wx, wy) => ({ x: wx, y: wy }),
    },
  );

  // Build Ghost Drop Preview when dragging or holding a card
  let preview: SceneDeployPreview | null = null;
  if (selectedHandIndex !== null && !state.outcome) {
    const cid = state.playerHand[selectedHandIndex];
    const card = getCardDef(state.arena, 'player', cid);
    const px = pointerOverCanvas || draggingFromCard ? pointerArenaPt.x : state.arena.width * 0.5;
    const py = pointerOverCanvas || draggingFromCard ? pointerArenaPt.y : state.arena.riverY + 95;
    preview = {
      card,
      x: px,
      y: py,
      valid: isPointInPlayerDeploy(state, card, px, py),
    };
  }

  const alpha = state.paused || state.outcome || !state.started ? 1 : Math.min(1, Math.max(0, accum / ROYALE_DT));
  scene3d.render(state, visualTime, preview, shakeOffset, alpha);
  renderHudOverlay(hudCtx, scene3d, state, stageW, stageH, visualTime, preview, alpha);

  // Update lightweight HUD readouts
  el('p-crowns').textContent = String(state.playerCrowns);
  el('e-crowns').textContent = String(state.enemyCrowns);
  const crestBtn = el('btn-arena-pill');
  crestBtn.classList.toggle('fever', state.doubleGold && !state.overtime);
  crestBtn.classList.toggle('overtime', state.overtime);
  const clockEl = el('r-clock');
  clockEl.textContent = state.overtime ? `SD ${formatTimer(state.timeLeft)}` : formatTimer(state.timeLeft);
  clockEl.classList.toggle('fever', state.doubleGold && !state.overtime);
  clockEl.classList.toggle('overtime', state.overtime);
  const feverPill = el('r-fever-pill');
  el('r-fever-txt').textContent = state.overtime ? 'SD' : '2×';
  feverPill.classList.toggle('hidden', !state.doubleGold);

  const goldTrack = el('r-gold-fill').parentElement;
  if (goldTrack) {
    goldTrack.classList.toggle('fever', state.doubleGold);
    goldTrack.classList.toggle('full', state.playerGold >= state.maxGold - 0.05);
  }

  // Update Cute Floating Historical Commander Power Button
  const pwrDef = state.arena.commanderPower;
  const pwrBtn = el('btn-power');
  el('rp-lbl').textContent = pwrDef.shortName;
  const isActive = state.powerActiveTimer > 0;
  const isReady = !isActive && state.powerCooldown <= 0.05;
  pwrBtn.classList.toggle('ready', isReady);
  pwrBtn.classList.toggle('active', isActive);
  pwrBtn.classList.toggle('charging', !isReady && !isActive);
  pwrBtn.title = `${pwrDef.name}: ${pwrDef.desc}`;
  el('rp-cd').textContent = isActive
    ? `${Math.ceil(state.powerActiveTimer)}s`
    : isReady
      ? 'READY!'
      : `${Math.ceil(state.powerCooldown)}s`;
  const chargePct = isReady || isActive ? 100 : Math.round((1 - state.powerCooldown / Math.max(1, state.powerMaxCooldown)) * 100);
  el('rp-ring').style.background = isActive
    ? `conic-gradient(#82ffae 0% 100%)`
    : `conic-gradient(#ffe066 0% ${chargePct}%, rgba(255,255,255,0.14) ${chargePct}% 100%)`;

  el('r-gold-num').textContent = String(Math.floor(state.playerGold + 0.001));
  el('r-gold-fill').style.width = `${Math.min(100, (state.playerGold / state.maxGold) * 100)}%`;
  renderHandUI(false);

  if (state.outcome && !resultShown) {
    openResultModal();
  }

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
