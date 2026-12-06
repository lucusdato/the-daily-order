export interface GameAssets {
  terrains: Record<string, HTMLImageElement>;
  terrainPatterns: Record<string, CanvasPattern | null>;
  units: Record<string, HTMLImageElement>;
  props: Record<string, HTMLImageElement>;
  portraits: Record<string, string>;
  loaded: boolean;
}

const TERRAIN_KEYS = ['plain', 'france'] as const;

const UNIT_KEYS = [
  // Cannae (216 BC)
  'c-cmd',
  'c-hvy',
  'c-spr',
  'c-slg',
  'c-hcav',
  'c-ncav',
  'r-hvy',
  'r-vel',
  'r-cav',
  'r-cmd',
  // Agincourt (1415)
  'e-arch',
  'e-maa',
  'e-cmd',
  'f-cav',
  'f-hvy',
  'f-xbow',
  'f-cmd',
  // Thermopylae (480 BC)
  'g-spartan',
  'g-ally',
  'g-cmd',
  'p-immortal',
  'p-mede',
  'p-arch',
  'p-cmd',
];

const EXTRA_PORTRAIT_KEYS = ['e-guard', 'g-phocian'];

const PROP_KEYS = [
  // Mediterranean / Ancient
  'olive-1',
  'olive-2',
  'cypress',
  'rock',
  'tent-carthage',
  'tent-hannibal',
  'tent-rome',
  'reeds',
  'phocian-wall',
  // Medieval France (Agincourt)
  'stakes',
  'oak-1',
  'oak-2',
  'moss-rock',
  'tent-england',
  'tent-france',
  'cottage',
];

function loadImg(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${url}`));
    img.src = url;
  });
}

export function createEmptyAssets(): GameAssets {
  return {
    terrains: {},
    terrainPatterns: {},
    units: {},
    props: {},
    portraits: {},
    loaded: false,
  };
}

export async function loadGameAssets(): Promise<GameAssets> {
  const base = './assets';
  const assets = createEmptyAssets();

  for (const k of [...UNIT_KEYS, ...EXTRA_PORTRAIT_KEYS]) {
    assets.portraits[k] = `${base}/portraits/${k}.webp`;
  }

  const tasks: Promise<void>[] = [];

  for (const tk of TERRAIN_KEYS) {
    tasks.push(
      loadImg(`${base}/terrain-${tk}.webp`)
        .then((img) => {
          assets.terrains[tk] = img;
        })
        .catch(() => {}),
    );
  }

  for (const k of UNIT_KEYS) {
    tasks.push(
      loadImg(`${base}/units/${k}.png`)
        .then((img) => {
          assets.units[k] = img;
        })
        .catch(() => {}),
    );
  }

  for (const k of PROP_KEYS) {
    tasks.push(
      loadImg(`${base}/props/${k}.png`)
        .then((img) => {
          assets.props[k] = img;
        })
        .catch(() => {}),
    );
  }

  await Promise.all(tasks);
  assets.loaded = true;
  return assets;
}
