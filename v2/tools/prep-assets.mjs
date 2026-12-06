import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const BRAIN_DIR =
  process.env.ASSET_SRC_DIR ||
  '/Users/lucusdato/.t3/userdata/providers/antigravity/ac0a3dfd6dddb20962cecff6ee5fe65e19d3923be20e52c5ab52ff877f7e4c32/antigravity-acp/brain/41fd22f4-fbef-4c90-b1d4-301de92fe95c';

const OUT_DIR = path.resolve(import.meta.dirname, '../public/assets');
const SCRATCH_DIR = path.join(BRAIN_DIR, 'scratch');

fs.mkdirSync(path.join(OUT_DIR, 'props'), { recursive: true });
fs.mkdirSync(path.join(OUT_DIR, 'units'), { recursive: true });
fs.mkdirSync(path.join(OUT_DIR, 'portraits'), { recursive: true });
fs.mkdirSync(SCRATCH_DIR, { recursive: true });

/**
 * Magenta chroma-key with spill suppression & tiny-speck removal.
 * On pure #FF00FF: min(r, b) - g === 255.
 * On earth, gold, olive, crimson, cobalt, white, or black ink: <= 15.
 */
function chromaKeyRGBA(data, width, height, { minComponentPixels = 100, keepMultiple = true, maxHoleKeep = 0 } = {}) {
  const n = width * height;
  const magentaScore = new Float32Array(n);
  const bg = new Uint8Array(n);

  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    const m = Math.min(r, b) - g;
    magentaScore[i] = m;
  }

  // 1. Flood fill exterior background starting from border pixels
  const stack = [];
  const push = (idx) => {
    if (!bg[idx] && magentaScore[idx] > 32) {
      bg[idx] = 1;
      stack.push(idx);
    }
  };
  for (let x = 0; x < width; x++) {
    push(x);
    push((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    push(y * width);
    push(y * width + (width - 1));
  }
  while (stack.length > 0) {
    const idx = stack.pop();
    const x = idx % width;
    const y = (idx - x) / width;
    if (x > 0) push(idx - 1);
    if (x < width - 1) push(idx + 1);
    if (y > 0) push(idx - width);
    if (y < height - 1) push(idx + width);
  }

  // 2. Also remove interior enclosed magenta holes (between legs, under tent ropes, inside arms)
  for (let i = 0; i < n; i++) {
    if (!bg[i] && magentaScore[i] > 58) {
      bg[i] = 1;
    }
  }
  // Grow interior holes slightly into soft magenta anti-alias pixels
  const holeStack = [];
  for (let i = 0; i < n; i++) {
    if (bg[i]) holeStack.push(i);
  }
  while (holeStack.length > 0) {
    const idx = holeStack.pop();
    const x = idx % width;
    const y = (idx - x) / width;
    const tryGrow = (ni) => {
      if (!bg[ni] && magentaScore[ni] > 30) {
        bg[ni] = 1;
        holeStack.push(ni);
      }
    };
    if (x > 0) tryGrow(idx - 1);
    if (x < width - 1) tryGrow(idx + 1);
    if (y > 0) tryGrow(idx - width);
    if (y < height - 1) tryGrow(idx + width);
  }

  // 3. Connected-component filter on foreground to drop tiny floating specks / text artifacts
  const visited = new Uint8Array(n);
  const components = [];
  for (let i = 0; i < n; i++) {
    if (bg[i] || visited[i]) continue;
    const pixels = [];
    const q = [i];
    visited[i] = 1;
    while (q.length > 0) {
      const cur = q.pop();
      pixels.push(cur);
      const x = cur % width;
      const y = (cur - x) / width;
      const check = (ni) => {
        if (!bg[ni] && !visited[ni]) {
          visited[ni] = 1;
          q.push(ni);
        }
      };
      if (x > 0) check(cur - 1);
      if (x < width - 1) check(cur + 1);
      if (y > 0) check(cur - width);
      if (y < height - 1) check(cur + width);
    }
    components.push(pixels);
  }
  components.sort((a, b) => b.length - a.length);
  for (let c = 0; c < components.length; c++) {
    const comp = components[c];
    const drop = keepMultiple
      ? comp.length < minComponentPixels
      : c > maxHoleKeep && comp.length < Math.max(minComponentPixels, components[0].length * 0.08);
    if (drop) {
      for (const p of comp) bg[p] = 1;
    }
  }

  // 4. Write alpha + soft fringe + magenta despill on boundary pixels
  const out = Buffer.from(data);
  let minX = width, minY = height, maxX = -1, maxY = -1;

  for (let i = 0; i < n; i++) {
    const o = i * 4;
    if (bg[i]) {
      out[o] = 0;
      out[o + 1] = 0;
      out[o + 2] = 0;
      out[o + 3] = 0;
      continue;
    }

    const r = out[o];
    const g = out[o + 1];
    const b = out[o + 2];
    const m = magentaScore[i];

    // Check if adjacent to background (2px neighborhood for despill)
    const x = i % width;
    const y = (i - x) / width;
    let nearBg = false;
    for (let dy = -1; dy <= 1 && !nearBg; dy++) {
      const ny = y + dy;
      if (ny < 0 || ny >= height) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        if (nx < 0 || nx >= width) continue;
        if (bg[ny * width + nx]) {
          nearBg = true;
          break;
        }
      }
    }

    let alpha = 255;
    if (nearBg && m > 4) {
      // Smoothly attenuate any remaining magenta-tinted anti-alias edge
      const t = Math.min(1, Math.max(0, (m - 4) / 28));
      alpha = Math.round(255 * (1 - t * 0.78));
      // Despill magenta: pull red & blue down toward dark ink / neutral
      const cap = Math.min(255, g + 10);
      out[o] = Math.round(r * (1 - t) + Math.min(r, cap) * t);
      out[o + 2] = Math.round(b * (1 - t) + Math.min(b, cap) * t);
    } else if (m > 12) {
      // Subtle interior magenta cast suppression (e.g. near white robes or tent ropes)
      const cap = g + 12;
      out[o] = Math.min(r, Math.round(r * 0.4 + cap * 0.6));
      out[o + 2] = Math.min(b, Math.round(b * 0.4 + cap * 0.6));
    }

    // Clamp very faint fringe pixels out so bounding box stays crisp
    if (alpha < 28) {
      out[o] = 0;
      out[o + 1] = 0;
      out[o + 2] = 0;
      out[o + 3] = 0;
      continue;
    }

    out[o + 3] = alpha;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  return { out, bbox: maxX >= minX ? { minX, minY, maxX, maxY } : null };
}

async function extractSprite(srcPath, rect, outPath, maxDim, opts = {}) {
  const { data, info } = await sharp(srcPath)
    .extract(rect)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { out, bbox } = chromaKeyRGBA(data, info.width, info.height, opts);
  if (!bbox) {
    throw new Error(`Empty sprite for ${outPath}`);
  }

  const pad = 2;
  const left = Math.max(0, bbox.minX - pad);
  const top = Math.max(0, bbox.minY - pad);
  const width = Math.min(info.width - left, bbox.maxX - bbox.minX + 1 + pad * 2);
  const height = Math.min(info.height - top, bbox.maxY - bbox.minY + 1 + pad * 2);

  await sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } })
    .extract({ left, top, width, height })
    .resize({ width: maxDim, height: maxDim, fit: 'inside', kernel: 'lanczos3' })
    .png({ compressionLevel: 9 })
    .toFile(outPath);

  const meta = await sharp(outPath).metadata();
  return { name: path.basename(outPath), w: meta.width, h: meta.height, file: outPath };
}

async function run() {
  // 1. Seamless terrain tile (512x512 WebP)
  const terrainSrc = path.join(BRAIN_DIR, 'cannae_terrain_tile_1796592225346.jpg');
  await sharp(terrainSrc)
    .resize(512, 512, { kernel: 'lanczos3' })
    .webp({ quality: 86 })
    .toFile(path.join(OUT_DIR, 'terrain-plain.webp'));
  console.log('✓ terrain-plain.webp');

  // 2. Props sheet (1376x768, 4 cols x 2 rows)
  const propsSrc = path.join(BRAIN_DIR, 'cannae_props_sheet_1796592233375.jpg');
  const propSpecs = [
    ['olive-1', { left: 20, top: 20, width: 310, height: 320 }, 220, { minComponentPixels: 80 }],
    ['olive-2', { left: 320, top: 20, width: 380, height: 330 }, 260, { minComponentPixels: 80 }],
    ['cypress', { left: 685, top: 0, width: 330, height: 350 }, 250, { minComponentPixels: 80 }],
    ['rock', { left: 1015, top: 40, width: 355, height: 310 }, 250, { minComponentPixels: 35 }],
    ['tent-carthage', { left: 10, top: 360, width: 345, height: 350 }, 230, { minComponentPixels: 40 }],
    ['tent-hannibal', { left: 345, top: 340, width: 360, height: 370 }, 250, { minComponentPixels: 40 }],
    ['tent-rome', { left: 720, top: 355, width: 360, height: 360 }, 240, { minComponentPixels: 40 }],
    ['reeds', { left: 1075, top: 380, width: 295, height: 320 }, 180, { minComponentPixels: 40 }],
  ];
  const propResults = [];
  for (const [name, rect, maxDim, opts] of propSpecs) {
    const r = await extractSprite(propsSrc, rect, path.join(OUT_DIR, 'props', `${name}.png`), maxDim, opts);
    propResults.push(r);
    console.log(`✓ props/${r.name} (${r.w}x${r.h})`);
  }

  // 3. Units sheet (1376x768, 5 cols x 2 rows — crop above caption text in each row)
  const unitsSrc = path.join(BRAIN_DIR, 'cannae_units_sheet_1796592270576.jpg');
  const unitSpecs = [
    // Top row: feet end around y=322..330, caption starts ~y=338
    ['c-cmd', { left: 50, top: 0, width: 240, height: 334 }, 144, { keepMultiple: false, minComponentPixels: 250 }],
    ['c-hvy', { left: 310, top: 35, width: 230, height: 299 }, 128, { keepMultiple: false, minComponentPixels: 250 }],
    ['c-spr', { left: 548, top: 60, width: 260, height: 274 }, 128, { keepMultiple: false, minComponentPixels: 250 }],
    ['c-slg', { left: 840, top: 35, width: 205, height: 299 }, 128, { keepMultiple: false, minComponentPixels: 250 }],
    ['c-hcav', { left: 1090, top: 15, width: 275, height: 320 }, 156, { keepMultiple: false, minComponentPixels: 250 }],
    // Bottom row: tops start around y=384, feet end ~y=684..695, caption starts ~y=700
    ['c-ncav', { left: 20, top: 388, width: 280, height: 306 }, 152, { keepMultiple: false, minComponentPixels: 250 }],
    ['r-hvy', { left: 318, top: 398, width: 225, height: 296 }, 128, { keepMultiple: false, minComponentPixels: 250 }],
    ['r-vel', { left: 560, top: 400, width: 235, height: 294 }, 128, { keepMultiple: false, minComponentPixels: 250 }],
    ['r-cav', { left: 825, top: 386, width: 275, height: 308 }, 156, { keepMultiple: false, minComponentPixels: 250 }],
    ['r-cmd', { left: 1120, top: 378, width: 250, height: 318 }, 144, { keepMultiple: false, minComponentPixels: 250 }],
  ];
  const unitResults = [];
  for (const [name, rect, maxDim, opts] of unitSpecs) {
    const r = await extractSprite(unitsSrc, rect, path.join(OUT_DIR, 'units', `${name}.png`), maxDim, opts);
    unitResults.push(r);
    console.log(`✓ units/${r.name} (${r.w}x${r.h})`);
  }

  // 4. Carthaginian portraits (1264x848, 3x2 grid, inset 12px to trim brown divider lines)
  const cPortSrc = path.join(BRAIN_DIR, 'cannae_portraits_sheet_1796592242501.jpg');
  const cw = Math.floor(1264 / 3);
  const ch = Math.floor(848 / 2);
  const cPorts = [
    ['c-cmd', 0, 0],
    ['c-hvy', 1, 0],
    ['c-spr', 2, 0],
    ['c-slg', 0, 1],
    ['c-hcav', 1, 1],
    ['c-ncav', 2, 1],
  ];
  for (const [name, col, row] of cPorts) {
    const pad = 12;
    await sharp(cPortSrc)
      .extract({
        left: col * cw + pad,
        top: row * ch + pad,
        width: cw - pad * 2,
        height: ch - pad * 2,
      })
      .resize(192, 192, { fit: 'cover', kernel: 'lanczos3' })
      .webp({ quality: 88 })
      .toFile(path.join(OUT_DIR, 'portraits', `${name}.webp`));
    console.log(`✓ portraits/${name}.webp`);
  }

  // 5. Roman portraits (1024x1024, 2x2 grid)
  const rPortSrc = path.join(BRAIN_DIR, 'cannae_roman_portraits_1796592280715.jpg');
  const rw = 512;
  const rh = 512;
  const rPorts = [
    ['r-cmd', 0, 0],
    ['r-hvy', 1, 0],
    ['r-vel', 0, 1],
    ['r-cav', 1, 1],
  ];
  for (const [name, col, row] of rPorts) {
    const pad = 12;
    await sharp(rPortSrc)
      .extract({
        left: col * rw + pad,
        top: row * rh + pad,
        width: rw - pad * 2,
        height: rh - pad * 2,
      })
      .resize(192, 192, { fit: 'cover', kernel: 'lanczos3' })
      .webp({ quality: 88 })
      .toFile(path.join(OUT_DIR, 'portraits', `${name}.webp`));
    console.log(`✓ portraits/${name}.webp`);
  }

  // 6. Generate contact sheet on olive meadow background to verify clean chroma-key
  const composites = [];
  for (let i = 0; i < unitResults.length; i++) {
    const col = i % 5;
    const row = Math.floor(i / 5);
    composites.push({
      input: unitResults[i].file,
      left: col * 180 + Math.floor((180 - unitResults[i].w) / 2),
      top: row * 170 + Math.floor((170 - unitResults[i].h) / 2),
    });
  }
  await sharp({
    create: { width: 900, height: 340, channels: 4, background: { r: 170, g: 158, b: 92, alpha: 1 } },
  })
    .composite(composites)
    .png()
    .toFile(path.join(SCRATCH_DIR, 'units_contact.png'));
  console.log('✓ scratch/units_contact.png');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
