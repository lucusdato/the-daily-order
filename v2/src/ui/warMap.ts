import type { BattleDef } from '../sim/types.ts';
import type { PlayerProgress } from '../battles/registry.ts';
import { getMedalMeta, getTodaysDailyBattle } from '../battles/registry.ts';

export interface WarMapPin {
  battleId: string;
  name: string;
  year: string;
  rx: number; // 0..1
  ry: number; // 0..1
}

export const WAR_MAP_PINS: WarMapPin[] = [
  { battleId: 'agincourt', name: 'Agincourt', year: '1415', rx: 0.36, ry: 0.24 },
  { battleId: 'cannae', name: 'Cannae', year: '216 BC', rx: 0.59, ry: 0.57 },
  { battleId: 'thermopylae', name: 'Thermopylae', year: '480 BC', rx: 0.78, ry: 0.66 },
];

const LANDMASSES: Array<Array<[number, number]>> = [
  // Britain
  [[0.22, 0.05], [0.31, 0.04], [0.34, 0.14], [0.31, 0.2], [0.22, 0.19], [0.19, 0.13]],
  // Western & Central Europe + Iberia + Italy + Greece
  [
    [0.06, 0.56], [0.09, 0.41], [0.24, 0.38], [0.29, 0.25], [0.37, 0.19],
    [0.52, 0.12], [0.76, 0.12], [0.95, 0.2], [0.96, 0.46],
    // Balkans & Greece
    [0.86, 0.52], [0.83, 0.62], [0.79, 0.74], [0.74, 0.73], [0.73, 0.62], [0.68, 0.52],
    // Adriatic & Italian Peninsula
    [0.62, 0.44], [0.58, 0.46], [0.64, 0.58], [0.66, 0.66], [0.61, 0.72], [0.57, 0.66], [0.52, 0.53], [0.49, 0.46],
    // Southern France & Iberia
    [0.41, 0.47], [0.34, 0.49], [0.27, 0.58], [0.21, 0.69], [0.11, 0.7], [0.06, 0.62],
  ],
  // Sicily
  [[0.54, 0.72], [0.59, 0.72], [0.58, 0.77], [0.53, 0.75]],
  // Anatolia
  [[0.85, 0.56], [0.99, 0.54], [0.99, 0.77], [0.86, 0.75]],
  // North Africa & Carthage
  [[0.04, 0.8], [0.28, 0.79], [0.47, 0.81], [0.56, 0.86], [0.68, 0.92], [0.95, 0.91], [0.99, 0.99], [0.01, 0.99]],
];

export function hitTestWarMapPin(
  canvas: HTMLCanvasElement,
  clientX: number,
  clientY: number,
): WarMapPin | null {
  const rect = canvas.getBoundingClientRect();
  const mx = ((clientX - rect.left) / Math.max(1, rect.width)) * canvas.width;
  const my = ((clientY - rect.top) / Math.max(1, rect.height)) * canvas.height;
  for (const pin of WAR_MAP_PINS) {
    const px = pin.rx * canvas.width;
    const py = pin.ry * canvas.height;
    if (Math.hypot(mx - px, my - py) <= 28) return pin;
  }
  return null;
}

export function renderWarMap(
  canvas: HTMLCanvasElement,
  _battles: BattleDef[],
  progress: PlayerProgress,
  currentBaseId: string,
  hoveredPinId: string | null,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const daily = getTodaysDailyBattle();

  // Antique Mediterranean sea parchment wash
  const seaGrad = ctx.createLinearGradient(0, 0, 0, h);
  seaGrad.addColorStop(0, '#c2d0ce');
  seaGrad.addColorStop(0.55, '#b2c4c4');
  seaGrad.addColorStop(1, '#9fb5b8');
  ctx.fillStyle = seaGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle rhumb / latitude-longitude navigation lines
  ctx.strokeStyle = 'rgba(54, 44, 28, 0.11)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 8; i++) {
    ctx.beginPath();
    ctx.moveTo((w / 8) * i, 0);
    ctx.lineTo((w / 8) * i, h);
    ctx.stroke();
  }
  for (let j = 1; j < 4; j++) {
    ctx.beginPath();
    ctx.moveTo(0, (h / 4) * j);
    ctx.lineTo(w, (h / 4) * j);
    ctx.stroke();
  }

  // Painted sunlit landmasses with warm inked shorelines
  for (const poly of LANDMASSES) {
    ctx.beginPath();
    poly.forEach(([rx, ry], idx) => {
      if (idx === 0) ctx.moveTo(rx * w, ry * h);
      else ctx.lineTo(rx * w, ry * h);
    });
    ctx.closePath();

    const landGrad = ctx.createLinearGradient(0, 0, 0, h);
    landGrad.addColorStop(0, '#e3d5b2');
    landGrad.addColorStop(0.6, '#d8c598');
    landGrad.addColorStop(1, '#cbb280');
    ctx.fillStyle = landGrad;
    ctx.fill();
    ctx.strokeStyle = '#7c623a';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  // Sea & region calligraphy labels
  ctx.save();
  ctx.fillStyle = 'rgba(46, 56, 62, 0.45)';
  ctx.font = 'italic 700 10px "Crimson Pro", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('MARE NOSTRUM', w * 0.46, h * 0.72);
  ctx.fillText('AEGEAN SEA', w * 0.84, h * 0.73);
  ctx.fillText('ENGLISH CHANNEL', w * 0.27, h * 0.23);
  ctx.restore();

  // Dashed historical campaign arc connecting the battle theaters
  ctx.save();
  ctx.strokeStyle = 'rgba(128, 86, 30, 0.46)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  WAR_MAP_PINS.forEach((p, idx) => {
    if (idx === 0) ctx.moveTo(p.rx * w, p.ry * h);
    else ctx.lineTo(p.rx * w, p.ry * h);
  });
  ctx.stroke();
  ctx.restore();

  // Compass rose in bottom-left corner
  const cx = 42;
  const cy = h - 34;
  ctx.save();
  ctx.strokeStyle = 'rgba(72, 52, 26, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(cx, cy, 16, 0, Math.PI * 2);
  ctx.stroke();
  for (let a = 0; a < 4; a++) {
    const ang = (a * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(ang) * 14, cy + Math.sin(ang) * 14);
    ctx.stroke();
  }
  ctx.fillStyle = '#4a3519';
  ctx.font = '800 8px Cinzel, serif';
  ctx.textAlign = 'center';
  ctx.fillText('N', cx, cy - 18);
  ctx.restore();

  // Interactive battle pins glowing with Medal color & Today's Order ring!
  const t = performance.now() * 0.003;
  for (const pin of WAR_MAP_PINS) {
    const px = pin.rx * w;
    const py = pin.ry * h;
    const rec = progress.records[pin.battleId];
    const isDaily = daily.id === pin.battleId;
    const isCur = currentBaseId === pin.battleId;
    const isHov = hoveredPinId === pin.battleId;
    const med = rec?.bestMedal && rec.bestMedal !== 'none' ? getMedalMeta(rec.bestMedal) : null;

    ctx.save();
    if (isDaily) {
      const pulse = (t % 1);
      ctx.strokeStyle = `rgba(214, 152, 24, ${(1 - pulse) * 0.85})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(px, py, 14 + pulse * 14, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Pin circle fill by Medal status
    const r = isHov || isCur ? 15 : 13;
    ctx.fillStyle =
      rec?.bestMedal === 'laurel'
        ? '#8c5f0f'
        : rec?.bestMedal === 'gold'
          ? '#a67618'
          : rec?.bestMedal === 'silver'
            ? '#525f6b'
            : rec?.bestMedal === 'bronze'
              ? '#854c24'
              : '#2b2015';
    ctx.strokeStyle = isCur || isHov ? '#ffe27a' : isDaily ? '#f0be4a' : '#c9a054';
    ctx.lineWidth = isCur || isHov ? 2.6 : 1.8;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Pin center icon
    ctx.font = '700 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff9e8';
    ctx.fillText(med ? med.icon : '⚔', px, py + 0.5);

    // Dual-side conquered crown tag!
    if (rec?.won && rec?.wonFlipped) {
      ctx.font = '800 8.5px Inter, sans-serif';
      ctx.fillStyle = '#24180c';
      ctx.fillRect(px + 8, py - 18, 22, 11);
      ctx.fillStyle = '#ffd860';
      ctx.fillText('×2', px + 19, py - 12);
    }

    // Crisp label pill below pin
    ctx.font = '800 10.5px Cinzel, Georgia, serif';
    const lbl = `${pin.name.toUpperCase()} · ${pin.year}`;
    const lw = ctx.measureText(lbl).width + 12;
    ctx.fillStyle = isCur || isHov ? 'rgba(34, 24, 12, 0.95)' : 'rgba(248, 238, 214, 0.92)';
    ctx.strokeStyle = isCur || isHov ? '#ffd670' : '#8c6b36';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(px - lw * 0.5, py + r + 4, lw, 16, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isCur || isHov ? '#ffe69a' : '#24180c';
    ctx.fillText(lbl, px, py + r + 12.2);
    ctx.restore();
  }
}
