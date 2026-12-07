export type Side = 'player' | 'enemy';

export type CardId = 'shields' | 'archers' | 'lancer' | 'spears' | 'champion' | 'volley';

export type WeaponKind = 'sword' | 'spear' | 'bow' | 'lance' | 'axe';

export type ArenaId = 'cannae' | 'agincourt' | 'thermopylae';

export interface TerrainZone {
  id: string;
  kind: 'mud' | 'highground' | 'speed_flank' | 'choke';
  label: string;
  icon: string;
  x: number;
  y: number;
  w: number;
  h: number;
  labelX?: number;
  labelY?: number;
  note: string;
}

export interface BridgeDef {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
}

export interface CardUnitSpec {
  count: number;
  hp: number;
  damage: number;
  range: number;          // px in 480x760 arena space (melee ~24..34, ranged ~135..160)
  speed: number;          // px/sec
  attackWindup: number;   // seconds to raise weapon visibly
  attackStrike: number;   // seconds of active swing arc
  attackRecover: number;  // seconds to reset guard
  radius: number;         // collision radius (ensures zero overlapping blobs!)
  scale: number;          // visual height in px
  weapon: WeaponKind;
  isMounted?: boolean;
  isHeavy?: boolean;
  antiCavMult?: number;   // e.g. 2.0 for spears
  chargeMult?: number;    // e.g. 2.0 for lancer after running
  targetsBuildingsOnly?: boolean;
  projectileKind?: 'arrow' | 'stone';
}

export interface CardDef {
  id: CardId;
  roleLabel: string;
  historicalName: string;
  icon: string;
  cost: number;
  counterTag: string;
  kind: 'troop' | 'spell';
  spriteKey: string;
  portraitKey: string;
  unit?: CardUnitSpec;
  spell?: {
    radius: number;
    damage: number;
    towerDamage: number;
    waves: number;
  };
}

export interface ArenaDef {
  id: ArenaId;
  orderNumber: number;
  name: string;
  year: string;
  biomeTitle: string;
  biomeHint: string;
  playerFaction: string;
  playerCommander: string;
  enemyFaction: string;
  enemyCommander: string;
  playerColor: string;
  enemyColor: string;
  terrainKey: 'plain' | 'france';
  groundTint: string;
  weather: 'dust' | 'rain' | 'sun';
  /** Logical vertical arena dimensions (Clash Royale portrait aspect) */
  width: number;
  height: number;
  riverY: number;
  riverHeight: number;
  /** Optional left coastal sea width (Thermopylae) */
  seaLeftWidth?: number;
  /** Optional dense forest margins (Agincourt) */
  woodsMargin?: number;
  bridges: BridgeDef[];
  zones: TerrainZone[];
  playerDeck: CardDef[];
  enemyDeck: CardDef[];
  playerCmdPortrait: string;
  enemyCmdPortrait: string;
  commanderPower: CommanderPowerDef;
  historianMedal: { title: string; subtitle: string };
  historyTakeaway: string;
}

export interface CommanderPowerDef {
  id: 'hannibal_horn' | 'english_stakes' | 'spartan_lock';
  name: string;
  shortName: string;
  icon: string;
  desc: string;
  cooldown: number;
  duration: number;
}

export interface StakeLine {
  x: number;
  y: number;
  w: number;
  hp: number;
  maxHp: number;
  age: number;
  duration: number;
  hitFlash: number;
}

export interface StrategyCallout {
  id: 'envelop' | 'mud_snipe' | 'phalanx';
  label: string;
  sub: string;
  color: string;
}

export interface TowerState {
  id: string;
  side: Side;
  slot: 'left' | 'right' | 'king';
  name: string;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  trailHp: number;
  range: number;
  damage: number;
  attackCd: number;
  attackRate: number;
  awake: boolean;         // King camp wakes when damaged or 1 outpost falls!
  destroyed: boolean;
  collapseTimer: number;  // 0.78s animated crumbling explosion before settling into 3D rubble pile!
  hitFlash: number;
  fireFlash: number;
}

export interface FighterState {
  id: number;
  cardId: CardId;
  side: Side;
  name: string;
  roleIcon: string;
  spriteKey: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;         // radians
  prevX: number;
  prevY: number;
  prevFacing: number;
  prevStridePhase: number;
  hp: number;
  maxHp: number;
  trailHp: number;
  damage: number;
  range: number;
  speed: number;
  radius: number;
  scale: number;
  weapon: WeaponKind;
  isMounted: boolean;
  isHeavy: boolean;
  antiCavMult: number;
  chargeMult: number;
  targetsBuildingsOnly: boolean;
  projectileKind?: 'arrow' | 'stone';
  lane: 'left' | 'right';
  // Explicit 4-phase full-swing combat animation!
  animState: 'march' | 'windup' | 'strike' | 'recover';
  animTimer: number;
  attackWindup: number;
  attackStrike: number;
  attackRecover: number;
  targetId: number | null;       // fighter id
  targetTowerId: string | null;  // tower id
  hitFlash: number;
  knockX: number;
  knockY: number;
  stridePhase: number;
  chargeProgress: number;        // 0..1 -> at 1.0 Lancer enters blazing Charge!
  spawnTimer: number;            // 0.65s drop-in deployment clock (just like Clash Royale!)
  inMud: boolean;
  onHighGround: boolean;
  onSpeedFlank: boolean;
  coopBuffed: boolean;
  strategyBuff: 'envelop' | 'mud_snipe' | 'phalanx' | null;
}

export interface RoyaleProjectile {
  id: number;
  side: Side;
  kind: 'arrow' | 'stone' | 'tower_arrow';
  startX: number;
  startY: number;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  prevX: number;
  prevY: number;
  prevT: number;
  t: number;
  duration: number;
  arcHeight: number;
  damage: number;
  targetFighterId: number | null;
  targetTowerId: string | null;
}

export interface SlashArc {
  x: number;
  y: number;
  angle: number;
  radius: number;
  weapon: WeaponKind;
  color: string;
  age: number;
  duration: number;
  heavy: boolean;
}

export interface SpellEffect {
  id: number;
  side: Side;
  x: number;
  y: number;
  radius: number;
  age: number;
  duration: number;
  damage: number;
  towerDamage: number;
  applied: boolean;
}

export interface ImpactRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  age: number;
  duration: number;
}

export interface DebrisChunk {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rot: number;
  vrot: number;
  w: number;
  h: number;
  color: string;
  shadeColor: string;
  kind: 'stone' | 'wood' | 'banner' | 'dust';
  age: number;
  duration: number;
}

export interface HitSpark {
  x: number;
  y: number;
  size: number;
  color: string;
  rot: number;
  age: number;
  duration: number;
}

export interface StuckArrow {
  x: number;
  y: number;
  angle: number;
  age: number;
  duration: number;
}

export interface DyingFighter {
  id: number;
  cardId: CardId;
  side: Side;
  spriteKey: string;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  facing: number;
  scale: number;
  isMounted: boolean;
  age: number;
  duration: number;
}

export interface DamagePopup {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  size: number;
  age: number;
  duration: number;
}

export interface RoyaleOutcome {
  winner: Side;
  playerCrowns: number;
  enemyCrowns: number;
  timeElapsed: number;
  score: number;
  title: string;
  subtitle: string;
  cardsPlayed: number;
  enemyUnitsSlain: number;
  suddenDeathWin?: boolean;
  historianMedal?: { title: string; subtitle: string } | null;
}

export interface RoyaleState {
  arena: ArenaDef;
  timeElapsed: number;
  timeLeft: number;       // 120s match clock (+30s Sudden Death if tied!)
  doubleGold: boolean;    // True in final 45s & Sudden Death!
  overtime: boolean;
  paused: boolean;
  started: boolean;       // Starts on first card drop!
  playerGold: number;
  enemyGold: number;
  maxGold: number;
  playerHand: [CardId, CardId, CardId, CardId];
  playerQueue: CardId[];  // next card is playerQueue[0]
  enemyHand: [CardId, CardId, CardId, CardId];
  enemyQueue: CardId[];
  enemyThinkTimer: number;
  // Unique per-battle Commander Active Power!
  powerCooldown: number;
  powerMaxCooldown: number;
  powerActiveTimer: number;
  powerUses: number;
  // Live Historical Strategy Callout + Historian Medal Telemetry!
  strategyCallout: StrategyCallout | null;
  strategyPoints: number;
  stakes: StakeLine[];
  towers: TowerState[];
  fighters: FighterState[];
  projectiles: RoyaleProjectile[];
  slashes: SlashArc[];
  spells: SpellEffect[];
  rings: ImpactRing[];
  debris: DebrisChunk[];
  hitSparks: HitSpark[];
  stuckArrows: StuckArrow[];
  dyingFighters: DyingFighter[];
  popups: DamagePopup[];
  playerCrowns: number;
  enemyCrowns: number;
  cardsPlayed: number;
  enemyUnitsSlain: number;
  cameraShake: number;
  hitStopTimer: number;
  announcement: { text: string; sub: string; timer: number; color: string } | null;
  audioEvents: Array<'clash' | 'arrow' | 'charge' | 'rally' | 'stakes' | 'star' | 'victory' | 'defeat' | 'drop'>;
  outcome: RoyaleOutcome | null;
}
