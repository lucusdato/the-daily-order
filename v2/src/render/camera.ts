import type { BattleDef, CameraPreset, Vec2 } from '../sim/types.ts';
import { clamp } from '../sim/stats.ts';

/**
 * 2:1 angled isometric projection with smooth 360° diorama rotation and
 * optional tactical high-angle pitch so players can inspect any flank or pass
 * from all four angles without losing the painted diorama feel.
 */
const ISO_IX_X = 1.0;
const ISO_IX_Y = -0.36;
const ISO_IY_X = 0.11;
const ISO_IY_Y = 0.62;

const TOP_IX_X = 1.0;
const TOP_IX_Y = 0.0;
const TOP_IY_X = 0.0;
const TOP_IY_Y = 0.88;

export function projectIso(wx: number, wy: number): Vec2 {
  return {
    x: wx * ISO_IX_X + wy * ISO_IX_Y,
    y: wx * ISO_IY_X + wy * ISO_IY_Y,
  };
}

export function unprojectIso(ix: number, iy: number): Vec2 {
  const det = ISO_IX_X * ISO_IY_Y - ISO_IX_Y * ISO_IY_X;
  return {
    x: (ix * ISO_IY_Y - iy * ISO_IX_Y) / det,
    y: (-ix * ISO_IY_X + iy * ISO_IX_X) / det,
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

  /** Smooth diorama rotation around map center (radians, 90° steps) */
  rotAngle = 0;
  targetRotAngle = 0;
  rotStep = 0;

  /** 0 = classic AoE2 isometric angle, 1 = clear high-angle tactical view */
  topDownBlend = 0;
  targetTopDown = 0;

  /** Subtle impact camera shake for heavy cavalry slams, stake impales, & commander deaths */
  shakeAmp = 0;
  private shakePhase = 0;
  private shakeOffsetX = 0;
  private shakeOffsetY = 0;

  /** Pivot center for diorama rotation (updated per battle) */
  pivotX = 620;
  pivotY = 480;

  minZoom = 0.56;
  maxZoom = 2.25;

  viewW = 1280;
  viewH = 720;
  /** Vertical offset accounting for top bar (44px) and sleek bottom Card Tray (108px) */
  hudTop = 44;
  hudBottom = 112;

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

  private getProjCoeffs(): { ixX: number; ixY: number; iyX: number; iyY: number } {
    const t = this.topDownBlend;
    return {
      ixX: ISO_IX_X + (TOP_IX_X - ISO_IX_X) * t,
      ixY: ISO_IX_Y + (TOP_IX_Y - ISO_IX_Y) * t,
      iyX: ISO_IY_X + (TOP_IY_X - ISO_IY_X) * t,
      iyY: ISO_IY_Y + (TOP_IY_Y - ISO_IY_Y) * t,
    };
  }

  private rotateWorld(wx: number, wy: number): Vec2 {
    const dx = wx - this.pivotX;
    const dy = wy - this.pivotY;
    const c = Math.cos(this.rotAngle);
    const s = Math.sin(this.rotAngle);
    return {
      x: dx * c - dy * s,
      y: dx * s + dy * c,
    };
  }

  private unrotateWorld(rx: number, ry: number): Vec2 {
    const c = Math.cos(-this.rotAngle);
    const s = Math.sin(-this.rotAngle);
    return {
      x: this.pivotX + rx * c - ry * s,
      y: this.pivotY + rx * s + ry * c,
    };
  }

  private projectLocal(rx: number, ry: number): Vec2 {
    const { ixX, ixY, iyX, iyY } = this.getProjCoeffs();
    return {
      x: rx * ixX + ry * ixY,
      y: rx * iyX + ry * iyY,
    };
  }

  private unprojectLocal(ix: number, iy: number): Vec2 {
    const { ixX, ixY, iyX, iyY } = this.getProjCoeffs();
    const det = ixX * iyY - ixY * iyX;
    return {
      x: (ix * iyY - iy * ixY) / det,
      y: (-ix * iyX + iy * ixX) / det,
    };
  }

  /** Projects a world-space direction vector into screen-space direction (respects rotation + pitch) */
  projectVector(vx: number, vy: number): Vec2 {
    const c = Math.cos(this.rotAngle);
    const s = Math.sin(this.rotAngle);
    const rx = vx * c - vy * s;
    const ry = vx * s + vy * c;
    return this.projectLocal(rx, ry);
  }

  triggerShake(amount: number): void {
    this.shakeAmp = Math.min(11, Math.max(this.shakeAmp, amount));
  }

  rotateBy(stepDelta: number): void {
    this.rotStep = ((this.rotStep + stepDelta) % 4 + 4) % 4;
    this.targetRotAngle += stepDelta * (Math.PI / 2);
  }

  resetAngle(immediate = false): void {
    this.rotStep = 0;
    this.targetRotAngle = 0;
    this.targetTopDown = 0;
    if (immediate) {
      this.rotAngle = 0;
      this.topDownBlend = 0;
    }
  }

  focusWorld(wx: number, wy: number, zoom?: number): void {
    this.targetX = wx;
    this.targetY = wy;
    if (zoom !== undefined) {
      this.targetZoom = clamp(zoom, this.minZoom, this.maxZoom);
    }
    if (this.preset === 'commander') this.preset = 'command';
  }

  fitCommand(battle: BattleDef, immediate = false): void {
    this.pivotX = battle.worldWidth * 0.5;
    this.pivotY = battle.worldHeight * 0.5;
    this.preset = 'command';
    this.targetTopDown = 0;
    this.targetX = battle.worldWidth * 0.5;
    this.targetY = battle.worldHeight * 0.52;
    const availW = this.viewW;
    const availH = Math.max(300, this.viewH - this.hudTop - this.hudBottom);
    const zW = availW / 1180;
    const zH = availH / 560;
    this.targetZoom = clamp(Math.min(zW, zH) * 1.06, 0.78, 1.32);
    if (immediate) {
      this.rotStep = 0;
      this.rotAngle = 0;
      this.targetRotAngle = 0;
      this.topDownBlend = 0;
      this.x = this.targetX;
      this.y = this.targetY;
      this.zoom = this.targetZoom;
    }
  }

  fitOverview(battle: BattleDef): void {
    this.pivotX = battle.worldWidth * 0.5;
    this.pivotY = battle.worldHeight * 0.5;
    this.preset = 'overview';
    this.targetTopDown = 0;
    this.targetX = battle.worldWidth * 0.5;
    this.targetY = battle.worldHeight * 0.5;
    const availW = this.viewW - 44;
    const availH = Math.max(280, this.viewH - this.hudTop - this.hudBottom - 24);
    const corners = [
      this.projectLocal(-battle.worldWidth * 0.5, -battle.worldHeight * 0.5),
      this.projectLocal(battle.worldWidth * 0.5, -battle.worldHeight * 0.5),
      this.projectLocal(-battle.worldWidth * 0.5, battle.worldHeight * 0.5),
      this.projectLocal(battle.worldWidth * 0.5, battle.worldHeight * 0.5),
    ];
    const spanX = Math.max(...corners.map((p) => p.x)) - Math.min(...corners.map((p) => p.x));
    const spanY = Math.max(...corners.map((p) => p.y)) - Math.min(...corners.map((p) => p.y));
    this.targetZoom = clamp(Math.min(availW / spanX, availH / spanY) * 0.98, this.minZoom, 1.05);
  }

  fitTopDown(battle: BattleDef): void {
    this.pivotX = battle.worldWidth * 0.5;
    this.pivotY = battle.worldHeight * 0.5;
    this.preset = 'topdown';
    this.targetTopDown = 1;
    this.targetX = battle.worldWidth * 0.5;
    this.targetY = battle.worldHeight * 0.5;
    const availW = this.viewW - 48;
    const availH = Math.max(280, this.viewH - this.hudTop - this.hudBottom - 24);
    this.targetZoom = clamp(
      Math.min(availW / battle.worldWidth, availH / (battle.worldHeight * TOP_IY_Y)) * 0.96,
      this.minZoom,
      1.05,
    );
  }

  cyclePreset(battle: BattleDef, commanderPos?: Vec2): CameraPreset {
    if (this.preset === 'command') {
      this.fitOverview(battle);
    } else if (this.preset === 'overview') {
      this.fitTopDown(battle);
    } else if (this.preset === 'topdown' && commanderPos) {
      this.preset = 'commander';
      this.targetTopDown = 0;
      this.targetX = commanderPos.x;
      this.targetY = commanderPos.y - 24;
      this.targetZoom = 1.48;
    } else {
      this.fitCommand(battle);
    }
    return this.preset;
  }

  worldToScreen(wx: number, wy: number, wz = 0): Vec2 {
    const rw = this.rotateWorld(wx, wy);
    const rc = this.rotateWorld(this.x, this.y);
    const p = this.projectLocal(rw.x, rw.y);
    const c = this.projectLocal(rc.x, rc.y);
    const zScale = 1 - this.topDownBlend * 0.48;
    return {
      x: this.centerScreenX + (p.x - c.x) * this.zoom + this.shakeOffsetX,
      y: this.centerScreenY + (p.y - c.y - wz * zScale) * this.zoom + this.shakeOffsetY,
    };
  }

  screenToWorld(sx: number, sy: number): Vec2 {
    const rc = this.rotateWorld(this.x, this.y);
    const c = this.projectLocal(rc.x, rc.y);
    const ix = c.x + (sx - this.centerScreenX) / this.zoom;
    const iy = c.y + (sy - this.centerScreenY) / this.zoom;
    const local = this.unprojectLocal(ix, iy);
    return this.unrotateWorld(local.x, local.y);
  }

  panByScreenDelta(dx: number, dy: number, battle: BattleDef): void {
    const localD = this.unprojectLocal(dx / this.zoom, dy / this.zoom);
    const c = Math.cos(-this.rotAngle);
    const s = Math.sin(-this.rotAngle);
    const wdx = localD.x * c - localD.y * s;
    const wdy = localD.x * s + localD.y * c;
    this.targetX = clamp(this.targetX + wdx, 80, battle.worldWidth - 60);
    this.targetY = clamp(this.targetY + wdy, 40, battle.worldHeight - 40);
    if (this.preset === 'commander') this.preset = 'command';
  }

  zoomAt(factor: number, sx: number, sy: number, battle: BattleDef): void {
    const before = this.screenToWorld(sx, sy);
    this.targetZoom = clamp(this.targetZoom * factor, this.minZoom, this.maxZoom);
    const blend = 0.25;
    this.targetX = clamp(
      this.targetX + (before.x - this.targetX) * blend * (factor > 1 ? 1 : -0.4),
      80,
      battle.worldWidth - 60,
    );
    this.targetY = clamp(
      this.targetY + (before.y - this.targetY) * blend * (factor > 1 ? 1 : -0.4),
      40,
      battle.worldHeight - 40,
    );
  }

  update(dt: number, battle: BattleDef, commanderPos?: Vec2): void {
    this.pivotX = battle.worldWidth * 0.5;
    this.pivotY = battle.worldHeight * 0.5;
    if (this.preset === 'commander' && commanderPos) {
      this.targetX = commanderPos.x;
      this.targetY = commanderPos.y - 24;
    }
    this.targetX = clamp(this.targetX, 60, battle.worldWidth - 40);
    this.targetY = clamp(this.targetY, 30, battle.worldHeight - 30);
    const k = 1 - Math.exp(-dt * 11);
    this.x += (this.targetX - this.x) * k;
    this.y += (this.targetY - this.y) * k;
    this.zoom += (this.targetZoom - this.zoom) * k;
    this.rotAngle += (this.targetRotAngle - this.rotAngle) * k;
    this.topDownBlend += (this.targetTopDown - this.topDownBlend) * k;

    if (this.shakeAmp > 0.05) {
      this.shakePhase += dt * 44;
      this.shakeOffsetX = Math.sin(this.shakePhase * 1.3) * this.shakeAmp;
      this.shakeOffsetY = Math.cos(this.shakePhase * 1.9) * this.shakeAmp * 0.72;
      this.shakeAmp *= Math.exp(-dt * 13);
    } else {
      this.shakeAmp = 0;
      this.shakeOffsetX = 0;
      this.shakeOffsetY = 0;
    }
  }
}
