import type { BattleDef, CameraPreset, Vec2 } from '../sim/types.ts';
import { clamp } from '../sim/stats.ts';

/**
 * 2:1 angled isometric projection calibrated so the Aufidus River sweeps
 * gracefully down the left edge and both battle lines fill a 16:9 screen
 * cleanly—matching our approved Age of Empires II Cannae composition.
 */
const IX_X = 1.0;
const IX_Y = -0.44;
const IY_X = 0.12;
const IY_Y = 0.56;
const DET = IX_X * IY_Y - IX_Y * IY_X; // 0.6128

export function projectIso(wx: number, wy: number): Vec2 {
  return {
    x: wx * IX_X + wy * IX_Y,
    y: wx * IY_X + wy * IY_Y,
  };
}

export function unprojectIso(ix: number, iy: number): Vec2 {
  return {
    x: (ix * IY_Y - iy * IX_Y) / DET,
    y: (-ix * IY_X + iy * IX_X) / DET,
  };
}

export class IsoCamera {
  /** World-space point centered in the playable viewport */
  x = 610;
  y = 490;
  zoom = 1.08;

  targetX = 610;
  targetY = 490;
  targetZoom = 1.08;

  minZoom = 0.62;
  maxZoom = 2.15;

  viewW = 1280;
  viewH = 720;
  /** Vertical offset accounting for top bar (46px) and bottom HUD (154px) */
  hudTop = 46;
  hudBottom = 160;

  preset: CameraPreset = 'command';

  resize(w: number, h: number): void {
    this.viewW = Math.max(1, w);
    this.viewH = Math.max(1, h);
  }

  get centerScreenX(): number {
    return this.viewW * 0.5;
  }

  get centerScreenY(): number {
    return this.hudTop + (this.viewH - this.hudTop - this.hudBottom) * 0.5;
  }

  fitCommand(battle: BattleDef, immediate = false): void {
    this.preset = 'command';
    this.targetX = battle.worldWidth * 0.5;
    this.targetY = battle.worldHeight * 0.51;
    const availW = this.viewW;
    const availH = Math.max(300, this.viewH - this.hudTop - this.hudBottom);
    const zW = availW / 1180;
    const zH = availH / 540;
    this.targetZoom = clamp(Math.min(zW, zH) * 1.12, 0.82, 1.38);
    if (immediate) {
      this.x = this.targetX;
      this.y = this.targetY;
      this.zoom = this.targetZoom;
    }
  }

  fitOverview(battle: BattleDef): void {
    this.preset = 'overview';
    this.targetX = battle.worldWidth * 0.5;
    this.targetY = battle.worldHeight * 0.5;
    const availW = this.viewW - 40;
    const availH = Math.max(300, this.viewH - this.hudTop - this.hudBottom - 20);
    // Compute iso bounding box of the whole field
    const c = [
      projectIso(0, 0),
      projectIso(battle.worldWidth, 0),
      projectIso(0, battle.worldHeight),
      projectIso(battle.worldWidth, battle.worldHeight),
    ];
    const spanX = Math.max(...c.map((p) => p.x)) - Math.min(...c.map((p) => p.x));
    const spanY = Math.max(...c.map((p) => p.y)) - Math.min(...c.map((p) => p.y));
    this.targetZoom = clamp(Math.min(availW / spanX, availH / spanY) * 1.04, this.minZoom, 1.1);
  }

  cyclePreset(battle: BattleDef, commanderPos?: Vec2): CameraPreset {
    if (this.preset === 'command') {
      this.fitOverview(battle);
    } else if (this.preset === 'overview' && commanderPos) {
      this.preset = 'commander';
      this.targetX = commanderPos.x;
      this.targetY = commanderPos.y - 40;
      this.targetZoom = 1.48;
    } else {
      this.fitCommand(battle);
    }
    return this.preset;
  }

  worldToScreen(wx: number, wy: number, wz = 0): Vec2 {
    const p = projectIso(wx, wy);
    const c = projectIso(this.x, this.y);
    return {
      x: this.centerScreenX + (p.x - c.x) * this.zoom,
      y: this.centerScreenY + (p.y - c.y - wz) * this.zoom,
    };
  }

  screenToWorld(sx: number, sy: number): Vec2 {
    const c = projectIso(this.x, this.y);
    const ix = c.x + (sx - this.centerScreenX) / this.zoom;
    const iy = c.y + (sy - this.centerScreenY) / this.zoom;
    return unprojectIso(ix, iy);
  }

  panByScreenDelta(dx: number, dy: number, battle: BattleDef): void {
    const d = unprojectIso(dx / this.zoom, dy / this.zoom);
    this.targetX = clamp(this.targetX + d.x, 80, battle.worldWidth - 60);
    this.targetY = clamp(this.targetY + d.y, 40, battle.worldHeight - 40);
    if (this.preset === 'commander') this.preset = 'command';
  }

  zoomAt(factor: number, sx: number, sy: number, battle: BattleDef): void {
    const before = this.screenToWorld(sx, sy);
    this.targetZoom = clamp(this.targetZoom * factor, this.minZoom, this.maxZoom);
    // Shift gently toward cursor
    const blend = 0.28;
    this.targetX = clamp(this.targetX + (before.x - this.targetX) * blend * (factor > 1 ? 1 : -0.4), 80, battle.worldWidth - 60);
    this.targetY = clamp(this.targetY + (before.y - this.targetY) * blend * (factor > 1 ? 1 : -0.4), 40, battle.worldHeight - 40);
  }

  update(dt: number, battle: BattleDef, commanderPos?: Vec2): void {
    if (this.preset === 'commander' && commanderPos) {
      this.targetX = commanderPos.x;
      this.targetY = commanderPos.y - 36;
    }
    this.targetX = clamp(this.targetX, 60, battle.worldWidth - 40);
    this.targetY = clamp(this.targetY, 30, battle.worldHeight - 30);
    const k = 1 - Math.exp(-dt * 12);
    this.x += (this.targetX - this.x) * k;
    this.y += (this.targetY - this.y) * k;
    this.zoom += (this.targetZoom - this.zoom) * k;
  }
}
