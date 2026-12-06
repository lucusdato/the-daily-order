import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const BRAIN_DIR =
  process.env.ASSET_SRC_DIR ||
  '/Users/lucusdato/.t3/userdata/providers/antigravity/ac0a3dfd6dddb20962cecff6ee5fe65e19d3923be20e52c5ab52ff877f7e4c32/antigravity-acp/brain/41fd22f4-fbef-4c90-b1d4-301de92fe95c';

const OUT_DIR = path.resolve(import.meta.dirname, '../public/assets');
fs.mkdirSync(path.join(OUT_DIR, 'props'), { recursive: true });
fs.mkdirSync(path.join(OUT_DIR, 'units'), { recursive: true });
fs.mkdirSync(path.join(OUT_DIR, 'portraits'), { recursive: true });

/**
 * Magenta chroma-key with brightness guard so dark purple/crimson garments
 * (e.g. Persian Immortals, Xerxes royal robe) remain 100% solid and vivid.
 */
function chromaKeyRGBA(data, width, height, { minComponentPixels = 100, keepMultiple = true, protectPurple = false } = {}) {
  const n = width * height;
  const magentaScore = new Float32Array(n);
  const bg = new Uint8Array(n);

  const isBgSeed = (o, m) => {
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    if (protectPurple) {
      return m > 75 && r > 175 && b > 175 && g < 115;
    }
    return m > 42 && r > 140 && b > 140;
  };

  for (let i = 0; i < n; i++) {
    const o = i * 4;
    magentaScore[i] = Math.min(data[o], data[o + 2]) - data[o + 1];
  }

  // 1. Exterior flood-fill from borders
  const stack = [];
  const push = (idx) => {
    if (!bg[idx] && isBgSeed(idx * 4, magentaScore[idx])) {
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

  // 2. Interior enclosed pure-magenta holes (between legs, bows, arms, tent ropes)
  for (let i = 0; i < n; i++) {
    if (bg[i]) continue;
    const o = i * 4;
    const r = data[o], g = data[o + 1], b = data[o + 2];
    const m = magentaScore[i];
    if (protectPurple) {
      if (m > 125 && r > 195 && b > 195 && g < 85) bg[i] = 1;
    } else {
      if (m > 85 && r > 175 && b > 175 && g < 105) bg[i] = 1;
    }
  }

  // Gently grow background into soft anti-aliased bright magenta rim pixels
  const holeStack = [];
  for (let i = 0; i < n; i++) if (bg[i]) holeStack.push(i);
  while (holeStack.length > 0) {
    const idx = holeStack.pop();
    const x = idx % width;
    const y = (idx - x) / width;
    const tryGrow = (ni) => {
      if (bg[ni]) return;
      const o = ni * 4;
      const r = data[o], g = data[o + 1], b = data[o + 2];
      const m = magentaScore[ni];
      const thresh = protectPurple ? 56 : 36;
      const bright = protectPurple ? (r > 155 && b > 155 && g < 125) : (r > 125 && b > 125);
      if (m > thresh && bright) {
        bg[ni] = 1;
        holeStack.push(ni);
      }
    };
    if (x > 0) tryGrow(idx - 1);
    if (x < width - 1) tryGrow(idx + 1);
    if (y > 0) tryGrow(idx - width);
    if (y < height - 1) tryGrow(idx + width);
  }

  // 3. Connected-component speck removal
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
      : c > 0 && comp.length < Math.max(minComponentPixels, components[0].length * 0.08);
    if (drop) for (const p of comp) bg[p] = 1;
  }

  // 4. Write alpha + edge despill (skipping interior purple despill when protectPurple=true)
  const out = Buffer.from(data);
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    if (bg[i]) {
      out[o] = out[o + 1] = out[o + 2] = out[o + 3] = 0;
      continue;
    }
    const r = out[o], g = out[o + 1], b = out[o + 2];
    const m = magentaScore[i];
    const x = i % width;
    const y = (i - x) / width;
    let nearBg = false;
    for (let dy = -1; dy <= 1 && !nearBg; dy++) {
      const ny = y + dy;
      if (ny < 0 || ny >= height) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        if (nx < 0 || nx >= width) continue;
        if (bg[ny * width + nx]) { nearBg = true; break; }
      }
    }
    let alpha = 255;
    if (nearBg && m > 8) {
      const t = Math.min(1, Math.max(0, (m - 8) / 34));
      alpha = Math.round(255 * (1 - t * 0.82));
      const cap = Math.min(255, g + 14);
      out[o] = Math.round(r * (1 - t) + Math.min(r, cap) * t);
      out[o + 2] = Math.round(b * (1 - t) + Math.min(b, cap) * t);
    } else if (!protectPurple && m > 18 && r > 150 && b > 150) {
      const cap = g + 14;
      out[o] = Math.min(r, Math.round(r * 0.4 + cap * 0.6));
      out[o + 2] = Math.min(b, Math.round(b * 0.4 + cap * 0.6));
    }
    if (alpha < 30) {
      out[o] = out[o + 1] = out[o + 2] = out[o + 3] = 0;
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

async function sliceGridSprite(srcPath, cols, rows, col, row, outPath, maxDim, opts = {}) {
  const meta = await sharp(srcPath).metadata();
  const cw = Math.floor(meta.width / cols);
  const ch = Math.floor(meta.height / rows);
  const padX = opts.padX ?? 0;
  const padY = opts.padY ?? 0;
  const left = Math.max(0, col * cw + padX);
  const top = Math.max(0, row * ch + padY);
  const width = Math.min(meta.width - left, cw - padX * 2);
  const height = Math.min(meta.height - top, ch - padY * 2);

  const { data, info } = await sharp(srcPath)
    .extract({ left, top, width, height })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { out, bbox } = chromaKeyRGBA(data, info.width, info.height, opts);
  if (!bbox) throw new Error(`Empty sprite: ${outPath}`);

  const p = 2;
  const bl = Math.max(0, bbox.minX - p);
  const bt = Math.max(0, bbox.minY - p);
  const bw = Math.min(info.width - bl, bbox.maxX - bbox.minX + 1 + p * 2);
  const bh = Math.min(info.height - bt, bbox.maxY - bbox.minY + 1 + p * 2);

  await sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } })
    .extract({ left: bl, top: bt, width: bw, height: bh })
    .resize({ width: maxDim, height: maxDim, fit: 'inside', kernel: 'lanczos3' })
    .png({ compressionLevel: 9 })
    .toFile(outPath);

  const om = await sharp(outPath).metadata();
  // Verify residual bright magenta fringe pixel count
  const check = await sharp(outPath).ensureAlpha().raw().toBuffer();
  let magCount = 0;
  for (let i = 0; i < check.length; i += 4) {
    if (check[i + 3] > 60 && check[i] > 210 && check[i + 2] > 210 && check[i + 1] < 80) magCount++;
  }
  console.log(`✓ ${path.relative(OUT_DIR, outPath)} (${om.width}x${om.height}, magentaFringe=${magCount})`);
}

/**
 * Finds the inner dark-bordered square artwork inside each 4x2 portrait cell,
 * automatically cropping out outer margins & any caption under the border!
 */
async function slicePortraitGrid(srcPath, names, padInset = { l: 0.055, r: 0.055, t: 0.045, b: 0.145 }) {
  const meta = await sharp(srcPath).metadata();
  const cw = meta.width / 4;
  const ch = meta.height / 2;
  for (let idx = 0; idx < names.length; idx++) {
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    const left = Math.round(col * cw + cw * padInset.l);
    const top = Math.round(row * ch + ch * padInset.t);
    const width = Math.round(cw * (1 - padInset.l - padInset.r));
    const height = Math.round(ch * (1 - padInset.t - padInset.b));
    const outPath = path.join(OUT_DIR, 'portraits', `${names[idx]}.webp`);
    await sharp(srcPath)
      .extract({ left, top, width, height })
      .resize(160, 160, { fit: 'cover', position: 'top', kernel: 'lanczos3' })
      .webp({ quality: 88 })
      .toFile(outPath);
    console.log(`✓ portraits/${names[idx]}.webp (160x160)`);
  }
}

async function run() {
  // 1. Damp Northern France seamless grass tile
  await sharp(path.join(BRAIN_DIR, 'terrain_france_1796593927208.jpg'))
    .resize(512, 512, { kernel: 'lanczos3' })
    .webp({ quality: 86 })
    .toFile(path.join(OUT_DIR, 'terrain-france.webp'));
  console.log('✓ terrain-france.webp (512x512)');

  // 2. Agincourt units + stakes (4x2)
  const agUnits = path.join(BRAIN_DIR, 'agincourt_units_1796593907737.jpg');
  await sliceGridSprite(agUnits, 4, 2, 0, 0, path.join(OUT_DIR, 'units/e-arch.png'), 132, { keepMultiple: false });
  await sliceGridSprite(agUnits, 4, 2, 1, 0, path.join(OUT_DIR, 'units/e-maa.png'), 134, { keepMultiple: false });
  await sliceGridSprite(agUnits, 4, 2, 2, 0, path.join(OUT_DIR, 'units/e-cmd.png'), 152, { keepMultiple: false });
  await sliceGridSprite(agUnits, 4, 2, 3, 0, path.join(OUT_DIR, 'props/stakes.png'), 160, { keepMultiple: true, minComponentPixels: 40 });
  await sliceGridSprite(agUnits, 4, 2, 0, 1, path.join(OUT_DIR, 'units/f-cav.png'), 164, { keepMultiple: false });
  await sliceGridSprite(agUnits, 4, 2, 1, 1, path.join(OUT_DIR, 'units/f-hvy.png'), 134, { keepMultiple: false });
  await sliceGridSprite(agUnits, 4, 2, 2, 1, path.join(OUT_DIR, 'units/f-xbow.png'), 132, { keepMultiple: false });
  await sliceGridSprite(agUnits, 4, 2, 3, 1, path.join(OUT_DIR, 'units/f-cmd.png'), 152, { keepMultiple: false });

  // 3. Agincourt props (3x2)
  const agProps = path.join(BRAIN_DIR, 'agincourt_props_1796593914916.jpg');
  await sliceGridSprite(agProps, 3, 2, 0, 0, path.join(OUT_DIR, 'props/oak-1.png'), 250, { keepMultiple: true, minComponentPixels: 60 });
  await sliceGridSprite(agProps, 3, 2, 1, 0, path.join(OUT_DIR, 'props/oak-2.png'), 245, { keepMultiple: true, minComponentPixels: 60 });
  await sliceGridSprite(agProps, 3, 2, 2, 0, path.join(OUT_DIR, 'props/moss-rock.png'), 220, { keepMultiple: true, minComponentPixels: 40 });
  await sliceGridSprite(agProps, 3, 2, 0, 1, path.join(OUT_DIR, 'props/tent-england.png'), 230, { keepMultiple: true, minComponentPixels: 30 });
  await sliceGridSprite(agProps, 3, 2, 1, 1, path.join(OUT_DIR, 'props/tent-france.png'), 230, { keepMultiple: true, minComponentPixels: 30 });
  await sliceGridSprite(agProps, 3, 2, 2, 1, path.join(OUT_DIR, 'props/cottage.png'), 250, { keepMultiple: false });

  // 4. Thermopylae units + Phocian stone wall (4x2) — protectPurple for Immortals & Xerxes!
  const thUnits = path.join(BRAIN_DIR, 'thermopylae_units_1796593921878.jpg');
  await sliceGridSprite(thUnits, 4, 2, 0, 0, path.join(OUT_DIR, 'units/g-spartan.png'), 142, { keepMultiple: false });
  await sliceGridSprite(thUnits, 4, 2, 1, 0, path.join(OUT_DIR, 'units/g-ally.png'), 138, { keepMultiple: false });
  await sliceGridSprite(thUnits, 4, 2, 2, 0, path.join(OUT_DIR, 'units/g-cmd.png'), 154, { keepMultiple: false });
  await sliceGridSprite(thUnits, 4, 2, 3, 0, path.join(OUT_DIR, 'props/phocian-wall.png'), 190, { keepMultiple: false });
  await sliceGridSprite(thUnits, 4, 2, 0, 1, path.join(OUT_DIR, 'units/p-immortal.png'), 140, { keepMultiple: false, protectPurple: true });
  await sliceGridSprite(thUnits, 4, 2, 1, 1, path.join(OUT_DIR, 'units/p-mede.png'), 134, { keepMultiple: false });
  await sliceGridSprite(thUnits, 4, 2, 2, 1, path.join(OUT_DIR, 'units/p-arch.png'), 134, { keepMultiple: false });
  await sliceGridSprite(thUnits, 4, 2, 3, 1, path.join(OUT_DIR, 'units/p-cmd.png'), 152, { keepMultiple: false, protectPurple: true });

  // 5. Portraits (4x2) — crop cleanly inside dark inner frames (no bottom captions!)
  await slicePortraitGrid(
    path.join(BRAIN_DIR, 'portraits_agincourt_1796593962991.jpg'),
    ['e-arch', 'e-maa', 'e-cmd', 'e-guard', 'f-cav', 'f-hvy', 'f-xbow', 'f-cmd'],
    { l: 0.055, r: 0.055, t: 0.055, b: 0.165 },
  );
  await slicePortraitGrid(
    path.join(BRAIN_DIR, 'portraits_thermopylae_1796593970790.jpg'),
    ['g-spartan', 'g-ally', 'g-cmd', 'g-phocian', 'p-immortal', 'p-mede', 'p-arch', 'p-cmd'],
    { l: 0.055, r: 0.055, t: 0.055, b: 0.075 },
  );

  console.log('\nAll expansion assets exported successfully!');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
