import './styles.css';
import { getBattleById, getTodaysDailyBattle } from './battles/registry.ts';
import {
  FIXED_DT,
  concedeBattle,
  createSimState,
  issueAttackOrder,
  issueHoldOrder,
  issueKiteOrder,
  issueLineDragOrder,
  issueMoveOrder,
  issuePlantStakesOrder,
  issueYieldOrder,
  setFormation,
  stepSim,
  triggerRallyHorn,
} from './sim/engine.ts';
import type { BattleDef, Formation, SimState, SquadState } from './sim/types.ts';
import { createEmptyAssets, loadGameAssets } from './render/assets.ts';
import type { GameAssets } from './render/assets.ts';
import { IsoCamera } from './render/camera.ts';
import { renderBattlefield } from './render/renderer.ts';
import { minimapToWorld, renderMinimap } from './render/minimap.ts';
import { BattleAudio } from './audio/synth.ts';
import { GameHUD } from './ui/hud.ts';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const miniCanvas = document.getElementById('minimap-canvas') as HTMLCanvasElement;
const miniCtx = miniCanvas.getContext('2d')!;

const camera = new IsoCamera();
const audio = new BattleAudio();

function resolveInitialBattle(): BattleDef {
  const params = new URLSearchParams(window.location.search);
  const q = params.get('battle') || window.location.hash.replace(/^#/, '');
  if (q) {
    const found = getBattleById(q);
    if (found) return found;
  }
  return getTodaysDailyBattle();
}

let currentBattle: BattleDef = resolveInitialBattle();
let state: SimState = createSimState(currentBattle);
let assets: GameAssets = createEmptyAssets();

function defaultSelectedSquadIds(b: BattleDef): string[] {
  if (b.id === 'cannae') return ['c_hcav'];
  if (b.id === 'agincourt') return ['e_arch_l', 'e_arch_r', 'e_arch_cl', 'e_arch_cr'];
  if (b.id === 'thermopylae') return ['g_spartan_1', 'g_spartan_2'];
  const first = b.squads.find((s) => s.side === 'player');
  return first ? [first.id] : [];
}

function getCommanderSquad(s: SimState): SquadState | undefined {
  return s.squads.find((sq) => sq.side === 'player' && sq.def.archetype === 'commander' && sq.aliveCount > 0 && !sq.exited);
}

const selectedIds = new Set<string>(defaultSelectedSquadIds(currentBattle));
let hoveredSquadId: string | null = null;
let showLabels = true;
let attackMoveMode = false;

// Drag interaction states
let leftDown = false;
let leftStartX = 0;
let leftStartY = 0;
let boxSelect: { x1: number; y1: number; x2: number; y2: number } | null = null;

let rightDown = false;
let rightStartScreenX = 0;
let rightStartScreenY = 0;
let rightStartWorld = { x: 0, y: 0 };
let lineDrag: { x1: number; y1: number; x2: number; y2: number } | null = null;

let midDown = false;
let midLastX = 0;
let midLastY = 0;

let miniPanning = false;
let lastClickTime = 0;
let lastClickSquadId: string | null = null;
let lastGroupKey = -1;
let lastGroupTime = 0;

const keysDown = new Set<string>();

function resize(): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  camera.resize(w, h);
}

function getPlayerSelectedIds(): string[] {
  return [...selectedIds].filter((id) => {
    const sq = state.squads.find((s) => s.id === id);
    return sq && sq.side === 'player' && sq.aliveCount > 0 && !sq.exited;
  });
}

function pickSquadAtScreen(sx: number, sy: number): SquadState | null {
  let best: SquadState | null = null;
  let bestD = Infinity;
  const z = camera.zoom;

  for (const sq of state.squads) {
    if (sq.exited || sq.aliveCount <= 0) continue;
    // Check banner pill hit first
    const bp = camera.worldToScreen(sq.x, sq.y, sq.stats.spriteScale + 14);
    if (Math.abs(sx - bp.x) <= 34 && sy >= bp.y - 24 && sy <= bp.y + 4) {
      return sq;
    }
    // Check individual living soldier hitboxes
    for (const sol of sq.soldiers) {
      if (!sol.alive) continue;
      const sp = camera.worldToScreen(sol.x, sol.y, 0);
      const dx = sx - sp.x;
      const dy = sy - (sp.y - sq.stats.spriteScale * 0.44 * z);
      const d = Math.hypot(dx, dy);
      const hitR = (sq.stats.isMounted ? 24 : 18) * z;
      if (d < hitR && d < bestD) {
        bestD = d;
        best = sq;
      }
    }
    // Fallback centroid halo
    const cp = camera.worldToScreen(sq.x, sq.y, 0);
    const cd = Math.hypot(sx - cp.x, (sy - cp.y) * 1.55);
    const haloR = Math.max(28, sq.lineWidth * 0.48) * z;
    if (cd < haloR && cd + 16 < bestD) {
      bestD = cd + 16;
      best = sq;
    }
  }
  return best;
}

function selectGroup(group: number, focusIfDouble = true): void {
  const members = state.squads.filter(
    (s) => s.side === 'player' && s.controlGroup === group && s.aliveCount > 0 && !s.exited,
  );
  if (members.length === 0) return;
  selectedIds.clear();
  for (const m of members) selectedIds.add(m.id);
  audio.select();

  const now = performance.now();
  if (focusIfDouble && lastGroupKey === group && now - lastGroupTime < 360) {
    camera.targetX = members.reduce((a, m) => a + m.x, 0) / members.length;
    camera.targetY = members.reduce((a, m) => a + m.y, 0) / members.length;
    camera.preset = 'command';
  }
  lastGroupKey = group;
  lastGroupTime = now;
}

function setAttackMoveMode(on: boolean): void {
  attackMoveMode = on;
  canvas.style.cursor = on ? 'crosshair' : 'default';
  hud.setModeHint(on ? 'ATTACK-MOVE: Left-click destination or Esc to cancel' : null);
}

function restartBattle(startPaused = false): void {
  state = createSimState(currentBattle);
  state.paused = startPaused;
  selectedIds.clear();
  for (const id of defaultSelectedSquadIds(currentBattle)) selectedIds.add(id);
  setAttackMoveMode(false);
  camera.fitCommand(currentBattle, false);
  hud.initBattle(state, false);
  if (!startPaused) audio.startHorn();
}

function switchBattle(battleId: string): void {
  const next = getBattleById(battleId);
  if (!next) return;
  currentBattle = next;
  state = createSimState(currentBattle);
  state.paused = true;
  selectedIds.clear();
  for (const id of defaultSelectedSquadIds(currentBattle)) selectedIds.add(id);
  setAttackMoveMode(false);
  camera.fitCommand(currentBattle, true);
  hud.initBattle(state, true);
  hud.showBriefing(false);
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('battle', currentBattle.id);
    url.hash = '';
    window.history.replaceState({}, '', url.toString());
  } catch {}
}

const hud = new GameHUD({
  onStart: (paused) => {
    audio.unlock();
    state.paused = paused;
    if (!paused) audio.startHorn();
  },
  onResume: () => {
    audio.unlock();
    state.paused = false;
  },
  onRestart: () => {
    audio.unlock();
    restartBattle(false);
  },
  onSwitchBattle: (battleId) => {
    audio.unlock();
    switchBattle(battleId);
  },
  onTogglePause: () => {
    audio.unlock();
    if (!state.outcome) state.paused = !state.paused;
  },
  onSetSpeed: (sp) => {
    audio.unlock();
    state.speed = sp;
  },
  onCycleCamera: () => {
    const cmd = getCommanderSquad(state);
    const preset = camera.cyclePreset(state.battle, cmd ? { x: cmd.x, y: cmd.y } : undefined);
    hud.setToggleStates(showLabels, audio.muted, preset);
  },
  onToggleLabels: () => {
    showLabels = !showLabels;
    hud.setToggleStates(showLabels, audio.muted, camera.preset);
  },
  onToggleMute: () => {
    audio.toggleMute();
    hud.setToggleStates(showLabels, audio.muted, camera.preset);
  },
  onSelectGroup: (g) => {
    audio.unlock();
    selectGroup(g, true);
  },
  onSelectSquad: (id) => {
    audio.unlock();
    selectedIds.clear();
    selectedIds.add(id);
    audio.select();
  },
  onOrderAttackMoveMode: () => {
    audio.unlock();
    if (getPlayerSelectedIds().length > 0) setAttackMoveMode(!attackMoveMode);
  },
  onOrderYield: () => {
    audio.unlock();
    const ids = getPlayerSelectedIds();
    if (ids.length > 0) {
      issueYieldOrder(state, ids);
      audio.orderMove();
    }
  },
  onOrderHold: () => {
    audio.unlock();
    const ids = getPlayerSelectedIds();
    if (ids.length > 0) {
      issueHoldOrder(state, ids);
      audio.orderMove();
    }
  },
  onOrderKite: () => {
    audio.unlock();
    const ids = getPlayerSelectedIds();
    if (ids.length > 0) {
      issueKiteOrder(state, ids);
      audio.orderMove();
    }
  },
  onOrderPlantStakes: () => {
    audio.unlock();
    const ids = getPlayerSelectedIds();
    if (ids.length > 0) {
      issuePlantStakesOrder(state, ids);
    }
  },
  onSetFormation: (fmt: Formation) => {
    audio.unlock();
    const ids = getPlayerSelectedIds();
    if (ids.length > 0) {
      setFormation(state, ids, fmt);
      audio.select();
    }
  },
  onTriggerRally: () => {
    audio.unlock();
    triggerRallyHorn(state);
  },
  onConcede: () => {
    audio.unlock();
    concedeBattle(state);
  },
});

// ==================== CANVAS MOUSE INPUT ====================

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

canvas.addEventListener('mousedown', (e) => {
  audio.unlock();
  if (e.button === 1 || (e.button === 0 && keysDown.has('AltLeft'))) {
    midDown = true;
    midLastX = e.clientX;
    midLastY = e.clientY;
    canvas.style.cursor = 'grabbing';
    return;
  }

  if (e.button === 0) {
    if (attackMoveMode) {
      const ids = getPlayerSelectedIds();
      const target = pickSquadAtScreen(e.clientX, e.clientY);
      if (target && target.side === 'enemy') {
        issueAttackOrder(state, ids, target.id);
      } else {
        const w = camera.screenToWorld(e.clientX, e.clientY);
        issueMoveOrder(state, ids, w.x, w.y, undefined, 'attackMove');
      }
      audio.orderAttack();
      setAttackMoveMode(false);
      return;
    }
    leftDown = true;
    leftStartX = e.clientX;
    leftStartY = e.clientY;
    boxSelect = null;
  }

  if (e.button === 2) {
    if (attackMoveMode) {
      setAttackMoveMode(false);
      return;
    }
    rightDown = true;
    rightStartScreenX = e.clientX;
    rightStartScreenY = e.clientY;
    rightStartWorld = camera.screenToWorld(e.clientX, e.clientY);
    lineDrag = null;
  }
});

window.addEventListener('mousemove', (e) => {
  if (midDown) {
    camera.panByScreenDelta(midLastX - e.clientX, midLastY - e.clientY, state.battle);
    midLastX = e.clientX;
    midLastY = e.clientY;
    return;
  }

  if (leftDown) {
    const dist = Math.hypot(e.clientX - leftStartX, e.clientY - leftStartY);
    if (dist > 6) {
      boxSelect = { x1: leftStartX, y1: leftStartY, x2: e.clientX, y2: e.clientY };
    }
  }

  if (rightDown && getPlayerSelectedIds().length > 0) {
    const dist = Math.hypot(e.clientX - rightStartScreenX, e.clientY - rightStartScreenY);
    if (dist > 14) {
      const curW = camera.screenToWorld(e.clientX, e.clientY);
      lineDrag = { x1: rightStartWorld.x, y1: rightStartWorld.y, x2: curW.x, y2: curW.y };
    } else {
      lineDrag = null;
    }
  }

  if (miniPanning) {
    const r = miniCanvas.getBoundingClientRect();
    const w = minimapToWorld(
      state,
      ((e.clientX - r.left) / r.width) * miniCanvas.width,
      ((e.clientY - r.top) / r.height) * miniCanvas.height,
      miniCanvas.width,
      miniCanvas.height,
    );
    camera.targetX = w.x;
    camera.targetY = w.y;
    camera.preset = 'command';
  }

  // Hover detection only over canvas
  if (e.target === canvas && !boxSelect && !lineDrag) {
    const hit = pickSquadAtScreen(e.clientX, e.clientY);
    hoveredSquadId = hit ? hit.id : null;
    if (!attackMoveMode) {
      canvas.style.cursor =
        hit && hit.side === 'enemy' && getPlayerSelectedIds().length > 0
          ? 'crosshair'
          : hit
            ? 'pointer'
            : 'default';
    }
  } else if (e.target !== canvas) {
    hoveredSquadId = null;
  }
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 1 || midDown) {
    if (midDown && (e.button === 1 || e.button === 0)) {
      midDown = false;
      canvas.style.cursor = attackMoveMode ? 'crosshair' : 'default';
    }
  }

  if (e.button === 0 && leftDown) {
    leftDown = false;
    if (boxSelect) {
      const minX = Math.min(boxSelect.x1, boxSelect.x2);
      const maxX = Math.max(boxSelect.x1, boxSelect.x2);
      const minY = Math.min(boxSelect.y1, boxSelect.y2);
      const maxY = Math.max(boxSelect.y1, boxSelect.y2);
      if (!e.shiftKey) selectedIds.clear();
      let found = 0;
      for (const sq of state.squads) {
        if (sq.side !== 'player' || sq.aliveCount <= 0 || sq.exited) continue;
        const inside = sq.soldiers.some((sol) => {
          if (!sol.alive) return false;
          const sp = camera.worldToScreen(sol.x, sol.y, 0);
          return sp.x >= minX && sp.x <= maxX && sp.y >= minY && sp.y <= maxY;
        });
        if (inside) {
          selectedIds.add(sq.id);
          found++;
        }
      }
      if (found > 0) audio.select();
      boxSelect = null;
    } else if (e.target === canvas) {
      const hit = pickSquadAtScreen(e.clientX, e.clientY);
      const now = performance.now();
      if (hit) {
        if (
          hit.side === 'player' &&
          hit.id === lastClickSquadId &&
          now - lastClickTime < 340
        ) {
          // Double-click: select all friendly squads of same archetype!
          selectedIds.clear();
          for (const sq of state.squads) {
            if (sq.side === 'player' && sq.def.archetype === hit.def.archetype && sq.aliveCount > 0 && !sq.exited) {
              selectedIds.add(sq.id);
            }
          }
        } else if (e.shiftKey && hit.side === 'player') {
          if (selectedIds.has(hit.id)) selectedIds.delete(hit.id);
          else selectedIds.add(hit.id);
        } else {
          selectedIds.clear();
          selectedIds.add(hit.id);
        }
        lastClickSquadId = hit.id;
        lastClickTime = now;
        audio.select();
      } else if (!e.shiftKey) {
        selectedIds.clear();
      }
    }
  }

  if (e.button === 2 && rightDown) {
    rightDown = false;
    const ids = getPlayerSelectedIds();
    if (ids.length > 0) {
      if (lineDrag) {
        issueLineDragOrder(state, ids, lineDrag.x1, lineDrag.y1, lineDrag.x2, lineDrag.y2);
        audio.orderMove();
      } else if (e.target === canvas) {
        const hit = pickSquadAtScreen(e.clientX, e.clientY);
        if (hit && hit.side === 'enemy') {
          issueAttackOrder(state, ids, hit.id);
          audio.orderAttack();
        } else {
          const w = camera.screenToWorld(e.clientX, e.clientY);
          issueMoveOrder(state, ids, w.x, w.y);
          audio.orderMove();
        }
      }
    }
    lineDrag = null;
  }

  if (e.button === 0) miniPanning = false;
});

canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    camera.zoomAt(factor, e.clientX, e.clientY, state.battle);
  },
  { passive: false },
);

// ==================== MINIMAP INTERACTION ====================

miniCanvas.addEventListener('contextmenu', (e) => e.preventDefault());
miniCanvas.addEventListener('mousedown', (e) => {
  audio.unlock();
  const r = miniCanvas.getBoundingClientRect();
  const w = minimapToWorld(
    state,
    ((e.clientX - r.left) / r.width) * miniCanvas.width,
    ((e.clientY - r.top) / r.height) * miniCanvas.height,
    miniCanvas.width,
    miniCanvas.height,
  );
  if (e.button === 0) {
    miniPanning = true;
    camera.targetX = w.x;
    camera.targetY = w.y;
    camera.preset = 'command';
  } else if (e.button === 2) {
    const ids = getPlayerSelectedIds();
    if (ids.length > 0) {
      issueMoveOrder(state, ids, w.x, w.y);
      audio.orderMove();
    }
  }
});

// ==================== KEYBOARD SHORTCUTS ====================

window.addEventListener('keydown', (e) => {
  keysDown.add(e.code);

  if (e.code === 'Escape') {
    if (attackMoveMode) {
      setAttackMoveMode(false);
    } else if (hud.isBattlesOpen()) {
      hud.hideBattlesModal();
    } else if (hud.isBriefingOpen()) {
      hud.hideBriefing();
    } else {
      state.paused = true;
      hud.showBriefing(true);
    }
    return;
  }

  if (hud.isAnyModalOpen() || state.outcome) return;

  if (e.code === 'Space') {
    e.preventDefault();
    audio.unlock();
    state.paused = !state.paused;
    return;
  }

  // Control groups 1..6 (Ctrl+1..6 assigns)
  if (e.code.startsWith('Digit')) {
    const num = Number(e.code.replace('Digit', ''));
    if (num >= 1 && num <= 6) {
      audio.unlock();
      if (e.ctrlKey || e.metaKey) {
        const ids = getPlayerSelectedIds();
        for (const sq of state.squads) {
          if (sq.controlGroup === num) sq.controlGroup = null;
          if (ids.includes(sq.id)) sq.controlGroup = num;
        }
        audio.select();
      } else {
        selectGroup(num, true);
      }
      return;
    }
  }

  const ids = getPlayerSelectedIds();
  switch (e.code) {
    case 'KeyA':
      if (!e.ctrlKey && !e.metaKey && ids.length > 0 && !keysDown.has('ShiftLeft')) {
        // Note: WASD panning vs A attack-move — use A tap for Attack-Move ONLY when not holding movement?
        // Actually arrow keys + WASD pan is huge in AoE2; let's bind Attack-Move to KeyA ONLY if single-tap or Ctrl?
        // Better: handle WASD panning smoothly, and let F or HUD button trigger Attack-Move? Wait—let's check!
        // In AoE2 classic, WASD pans if held, and Arrow keys always pan. Let's make A trigger Attack-Move when player isn't panning with W/S/D, or double-friendly: Shift+A? No, keep HUD button [A] accurate:
      }
      break;
    case 'KeyR':
      if (ids.length > 0) {
        issueYieldOrder(state, ids);
        audio.orderMove();
      }
      break;
    case 'KeyH':
      if (ids.length > 0) {
        issueHoldOrder(state, ids);
        audio.orderMove();
      }
      break;
    case 'KeyK':
      if (ids.length > 0) {
        issueKiteOrder(state, ids);
        audio.orderMove();
      }
      break;
    case 'KeyF':
      if (ids.length > 0) {
        audio.unlock();
        issuePlantStakesOrder(state, ids);
      }
      break;
    case 'KeyQ':
      if (ids.length > 0) {
        setFormation(state, ids, 'line');
        audio.select();
      }
      break;
    case 'KeyW':
      if (e.shiftKey && ids.length > 0) {
        setFormation(state, ids, 'deep');
        audio.select();
      }
      break;
    case 'KeyE':
      if (ids.length > 0) {
        setFormation(state, ids, 'loose');
        audio.select();
      }
      break;
    case 'KeyB':
      audio.unlock();
      triggerRallyHorn(state);
      break;
    case 'KeyV': {
      const cmd = getCommanderSquad(state);
      const preset = camera.cyclePreset(state.battle, cmd ? { x: cmd.x, y: cmd.y } : undefined);
      hud.setToggleStates(showLabels, audio.muted, preset);
      break;
    }
    case 'KeyT':
      showLabels = !showLabels;
      hud.setToggleStates(showLabels, audio.muted, camera.preset);
      break;
    case 'KeyM':
      audio.toggleMute();
      hud.setToggleStates(showLabels, audio.muted, camera.preset);
      break;
    case 'BracketLeft':
      state.speed = state.speed === 2 ? 1 : 0.5;
      break;
    case 'BracketRight':
      state.speed = state.speed === 0.5 ? 1 : 2;
      break;
  }
});

// Clean distinction between short tap vs hold for A (Attack-Move) and W (Deep formation) while still supporting WASD camera pan!
let keyDownStamp: Record<string, number> = {};
window.addEventListener('keydown', (e) => {
  if (!e.repeat) keyDownStamp[e.code] = performance.now();
});
window.addEventListener('keyup', (e) => {
  const held = performance.now() - (keyDownStamp[e.code] ?? 0);
  keysDown.delete(e.code);
  if (hud.isAnyModalOpen() || state.outcome) return;
  const ids = getPlayerSelectedIds();
  if (held < 190 && ids.length > 0) {
    if (e.code === 'KeyA' && !e.ctrlKey && !e.metaKey) {
      setAttackMoveMode(!attackMoveMode);
    } else if (e.code === 'KeyW' && !e.shiftKey) {
      setFormation(state, ids, 'deep');
      audio.select();
    }
  }
});

// ==================== BOOT & MAIN LOOP ====================

resize();
window.addEventListener('resize', resize);
camera.fitCommand(currentBattle, true);
hud.initBattle(state, true);
hud.setToggleStates(showLabels, audio.muted, camera.preset);

loadGameAssets().then((loaded) => {
  assets = loaded;
});

let lastTs = performance.now();
let accum = 0;
let visualTime = 0;

function frame(now: number): void {
  const rawDt = Math.min(0.08, (now - lastTs) / 1000);
  lastTs = now;
  visualTime += rawDt;

  // Smooth keyboard camera panning (Arrow keys always; WASD after slight hold so quick taps trigger hotkeys cleanly!)
  if (!hud.isAnyModalOpen()) {
    const panSpd = 520 * rawDt;
    let px = 0;
    let py = 0;
    if (keysDown.has('ArrowLeft') || (keysDown.has('KeyA') && now - (keyDownStamp['KeyA'] ?? now) > 150)) px -= 1;
    if (keysDown.has('ArrowRight') || keysDown.has('KeyD')) px += 1;
    if (keysDown.has('ArrowUp') || (keysDown.has('KeyW') && now - (keyDownStamp['KeyW'] ?? now) > 150)) py -= 1;
    if (keysDown.has('ArrowDown') || keysDown.has('KeyS')) py += 1;
    if (px !== 0 || py !== 0) {
      const d = Math.hypot(px, py);
      camera.panByScreenDelta((px / d) * panSpd, (py / d) * panSpd, state.battle);
    }
  }

  // Deterministic 30 Hz sim accumulator
  if (!state.paused && !state.outcome) {
    accum += rawDt * state.speed;
    let steps = 0;
    while (accum >= FIXED_DT && steps < 6) {
      stepSim(state, FIXED_DT);
      accum -= FIXED_DT;
      steps++;
    }
  }

  // Flush queued audio events from sim
  while (state.audioEvents.length > 0) {
    const ev = state.audioEvents.shift()!;
    audio.playSimEvent(ev);
  }

  // Update camera smoothing (follows Hannibal if in commander preset)
  const cmd = getCommanderSquad(state);
  camera.update(rawDt, state.battle, cmd ? { x: cmd.x, y: cmd.y } : undefined);

  // Render isometric battlefield + minimap + HUD
  renderBattlefield(ctx, state, camera, assets, {
    selectedIds,
    hoveredSquadId,
    showLabels,
    boxSelect,
    lineDrag,
    visualTime,
  });
  renderMinimap(miniCtx, state, camera, selectedIds);
  hud.update(state, selectedIds, assets);

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
