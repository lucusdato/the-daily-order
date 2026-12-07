export type Side = 'player' | 'enemy';

export type Archetype =
  | 'commander'
  | 'heavy_inf'
  | 'light_inf'
  | 'skirmisher'
  | 'archer'
  | 'phalanx'
  | 'heavy_cav'
  | 'light_cav';

export type Formation = 'line' | 'deep' | 'loose';

export type OrderType =
  | 'idle'
  | 'move'
  | 'attack'
  | 'attackMove'
  | 'yield'
  | 'hold'
  | 'kite';

export type MoraleLabel = 'Steadfast' | 'Firm' | 'Shaken' | 'Wavering' | 'Routing';

export type CameraPreset = 'command' | 'overview' | 'commander' | 'topdown';

export interface Vec2 {
  x: number;
  y: number;
}

export interface UnitStats {
  maxHp: number;
  attack: number;
  defense: number;
  armor: number;
  speed: number;
  chargeBonus: number;
  range: number;          // 0 for pure melee
  missileDamage: number;
  reloadTime: number;     // seconds
  ammo: number;           // 0 if melee
  moraleMax: number;
  mass: number;
  spacing: number;        // base distance between soldiers in world px
  antiCavBonus: number;   // multiplier vs cavalry
  radius: number;         // soldier collision radius
  isMounted: boolean;
  spriteScale: number;    // display height in world-projected px at zoom 1
  missileBlock?: number;  // 0..0.75 frontal missile damage reduction (bronze shields / pavise)
  canPlantStakes?: boolean;
  projectileKind?: 'stone' | 'javelin' | 'arrow';
}

export interface SquadDef {
  id: string;
  side: Side;
  name: string;
  shortName: string;
  roleDesc: string;
  archetype: Archetype;
  spriteKey: string;
  portraitKey: string;
  count: number;
  x: number;
  y: number;
  facing: number;         // radians in world coords (0 = +x, PI/2 = +y south, -PI/2 = -y north)
  formation: Formation;
  defaultGroup?: number;  // 1..6 for player
  widthScale?: number;
  statsOverride?: Partial<UnitStats>;
  aiRole?: string;
}

export interface PropDef {
  spriteKey: string;
  x: number;
  y: number;
  scale: number;
  flip?: boolean;
  layer?: 'ground' | 'sorted';
}

export interface TerrainLabel {
  x: number;
  y: number;
  title: string;
  note: string;
}

export interface HistoricalPhase {
  when: string;
  title: string;
  move: string;
  why: string;
  enemyView: string;
  ground?: string;
  /** Historical unit snapshot positions mapped to world coordinates */
  positions: Record<string, { x: number; y: number; status?: 'ok' | 'ko' | 'exit' }>;
  arrows?: Array<{ side: Side; dashed?: boolean; pts: Array<[number, number]> }>;
}

export interface BeatDef {
  id: string;
  title: string;
  hint: string;
  desc: string;
  historyNote: string;
  weight: number;
  momentumBoost: number;
}

export interface StakeLine {
  id: string;
  squadId: string;
  side: Side;
  x: number;
  y: number;
  facing: number;
  width: number;
  chargesLeft: number;
}

export interface BriefingForce {
  label: string;
  key: number;
  text: string;
}

export interface BattleDef {
  id: string;
  orderNumber: number;
  name: string;
  tagline: string;
  year: string;
  date: string;
  place: string;
  war: string;
  difficulty: 'Classic' | 'Tactical' | 'Heroic';
  worldWidth: number;
  worldHeight: number;
  playerFaction: string;
  playerCommander: string;
  enemyFaction: string;
  enemyCommander: string;
  playerColor: string;
  enemyColor: string;
  terrainKey: 'plain' | 'france';
  groundTint: string;
  surroundColor: string;
  weather: 'dust' | 'rain' | 'sun';
  rallyName: string;
  initialSelectId: string;
  initialMomentumShare: number;
  groupLabels: Record<number, string>;
  briefingHook: string;
  briefingForces: BriefingForce[];
  briefingSituation: string;
  openingLogs: [string, string];
  victoryTitle: string;
  victoryEchoTitle: string;
  defeatTitle: string;
  victorySubtitle: string;
  defeatSubtitle: string;
  /** Optional endurance timer in seconds (e.g. Thermopylae: hold the gate to win) */
  holdDuration?: number;
  holdVictoryTitle?: string;
  holdVictorySubtitle?: string;
  takeaway?: { heading: string; body: string };

  // Optional terrain geometry layers
  riverCenterX?: (y: number) => number;
  riverHalfWidth?: number;
  /** Northern sea coast (y < seaNorthEdge(x) is impassable turquoise sea) */
  seaNorthEdge?: (x: number) => number;
  /** Southern mountain cliff (y > cliffSouthEdge(x) is impassable rock, except along goatPath) */
  cliffSouthEdge?: (x: number) => number;
  /** Optional narrow mountain pass cut through cliffSouthEdge (e.g. Anopaea path) */
  goatPath?: Array<[number, number]>;
  goatPathWidth?: number;
  /** Dense flanking woods funnel (Agincourt) */
  woodsFunnel?: {
    leftEdge: (y: number) => number;
    rightEdge: (y: number) => number;
    yMin: number;
    yMax: number;
  };
  /** Rain-soaked ploughed mud polygon slowing armor & cavalry */
  mudPoly?: Array<[number, number]>;
  /** Defensive low stone wall across a choke point (Middle Gate at Thermopylae) */
  stoneWall?: { x: number; y1: number; y2: number };
  /** Flee edge for routing squads (default: north/south; horizontal for east/west battles) */
  axis?: 'ns' | 'ew';

  terrainTracks?: Array<{ pts: Array<[number, number]>; width: number; color?: string }>;
  terrainPatches?: Array<[number, number, number, number, string]>;
  mapLabels?: Array<{ text: string; rx: number; ry: number }>;
  hillZones: Array<{ x: number; y: number; rx: number; ry: number; height: number }>;
  squads: SquadDef[];
  props: PropDef[];
  labels: TerrainLabel[];
  beats: BeatDef[];
  prologue: { when: string; title: string; text: string };
  phases: HistoricalPhase[];
}

export interface SoldierState {
  id: number;
  squadId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  deathTime: number;
  facing: number;
  slotIndex: number;
  attackCd: number;
  lungeTimer: number;     // >0 during attack strike animation
  hitFlash: number;       // >0 when struck
  recoilX: number;        // brief knockback offset on hit
  recoilY: number;
  stridePhase: number;
  targetSoldierId: number | null;
}

export interface SquadState {
  id: string;
  def: SquadDef;
  stats: UnitStats;
  side: Side;
  x: number;              // centroid of living soldiers
  y: number;
  facing: number;
  targetX: number;
  targetY: number;
  targetFacing: number;
  formation: Formation;
  lineWidth: number;      // world units across front when custom right-dragged
  order: OrderType;
  targetSquadId: string | null;
  morale: number;         // 0..moraleMax
  stamina: number;        // 0..100
  ammo: number;
  routing: boolean;
  shattered: boolean;
  exited: boolean;
  engaged: boolean;
  engagedIds: string[];
  flanked: boolean;
  rearHit: boolean;
  surrounded: boolean;
  inMud: boolean;
  hasStakes: boolean;
  stakesPlanted: boolean;
  charging: boolean;
  chargeTimer: number;
  braced: boolean;
  inCommanderAura: boolean;
  controlGroup: number | null;
  aliveCount: number;
  initialCount: number;
  kills: number;
  flanksLanded: number;
  routsCaused: number;
  yieldTimer: number;     // seconds spent yielding while engaged (for beats)
  engagedTimer: number;   // total seconds spent in melee (for rotation beats)
  soldiers: SoldierState[];
  reloadTimer: number;
  rallyBoostTimer: number;
  chargeOrderTimer: number;   // >0 when boosted by Sound the Charge / Spring the Trap order
  shieldWallTimer: number;    // >0 when braced by Phalanx Othismos shield-wall order
  startY: number;
  startX: number;
}

export interface Projectile {
  id: number;
  side: Side;
  kind: 'stone' | 'javelin' | 'arrow';
  x: number;
  y: number;
  z: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  t: number;
  duration: number;
  arcHeight: number;
  damage: number;
  targetSquadId: string;
}

export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  color: string;
  kind: 'dust' | 'spark' | 'ring' | 'blood' | 'text';
  text?: string;
}

export interface LogEntry {
  time: number;
  text: string;
  kind: 'info' | 'beat' | 'warn' | 'good';
}

export interface BeatRuntime {
  def: BeatDef;
  unlocked: boolean;
  unlockedAt: number | null;
  progress: number; // 0..1
}

export interface ReplaySquadSnap {
  id: string;
  side: Side;
  x: number;
  y: number;
  facing: number;
  aliveRatio: number;
  routing: boolean;
  exited: boolean;
  archetype: Archetype;
}

export interface ReplayFrame {
  time: number;
  squads: ReplaySquadSnap[];
  playerMomentum: number;
}

export type MedalTier = 'none' | 'bronze' | 'silver' | 'gold' | 'laurel';

export type BattleOutcome =
  | null
  | {
      winner: Side;
      title: string;
      subtitle: string;
      echoPct: number;
      score: number;
      medal: MedalTier;
      nextGoalText: string;
      beatsHit: number;
      beatsTotal: number;
      time: number;
      playerAlive: number;
      playerTotal: number;
      enemyAlive: number;
      enemyTotal: number;
      conceded?: boolean;
      heldTimer?: boolean;
      flipped?: boolean;
      noPause?: boolean;
      fogOfWar?: boolean;
      mvp?: BattleMVP | null;
      chronicle?: ChronicleEntry[];
    };

export interface UnitBark {
  id: number;
  squadId: string;
  side: Side;
  text: string;
  age: number;
  maxLife: number;
}

export interface ChronicleEntry {
  time: number;
  icon: string;
  text: string;
}

export interface BattleModifiers {
  flipped: boolean;
  noPause: boolean;
  fogOfWar: boolean;
}

export interface BattleMVP {
  squadId: string;
  name: string;
  portraitKey: string;
  kills: number;
  flanksLanded: number;
  routsCaused: number;
  aliveCount: number;
  initialCount: number;
  citation: string;
}

export interface CombatSlash {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: 'sword' | 'spear' | 'cav' | 'block';
  color: string;
  age: number;
  duration: number;
}

export interface TacticalAlert {
  id: string;
  kind: 'king' | 'danger' | 'warn' | 'good';
  title: string;
  detail: string;
  x: number;
  y: number;
  createdAt: number;
  expiresAt: number;
}

export type FieldOrderId = 'charge' | 'signature' | 'rally';

export type WarbandCardId = 'infantry' | 'ranged' | 'cavalry' | 'signature';

export type DoctrineId = 'iron_wall' | 'flank_master' | 'eagle_eye' | 'war_chest';

export interface DoctrineDef {
  id: DoctrineId;
  name: string;
  shortName: string;
  icon: string;
  desc: string;
}

export interface WarbandCardDef {
  id: WarbandCardId;
  roleLabel: string;        // Universal role: 'Infantry' | 'Ranged' | 'Cavalry' | Signature name
  historicalName: string;   // Battle-specific flavor: e.g. 'Libyan Foot', 'Longbowmen', 'Spartan 300'
  icon: string;             // Universal icon: '🛡' | '🏹' | '🐎' | '⚑' | '🪵'
  cost: number;             // Gold cost (2..4)
  counterTag: string;       // Crisp 2-3 word hint: 'Holds Line' | 'Melts Armor' | '2.4× Rear'
  portraitKey: string;
  kind: 'squad' | 'signature';
  // For troop cards:
  archetype?: Archetype;
  spriteKey?: string;
  count?: number;
  formation?: Formation;
  statsOverride?: Partial<UnitStats>;
  // For signature cards:
  signatureKind?: 'pincer' | 'stakes' | 'phalanx' | 'volley';
  needsTarget?: boolean;
  radius?: number;
}

export interface IntentArrowDef {
  pts: Array<[number, number]>;
  label: string;
  kind?: 'attack' | 'danger' | 'hint';
}

export interface TacticalCalloutDef {
  x: number;
  y: number;
  icon: string;
  label: string;
  kind?: 'good' | 'warn';
}

export interface WaveDef {
  waveNumber: number;
  title: string;
  subtitle: string;
  clearBonusGold: number;
  intentArrows: IntentArrowDef[];
  enemies: SquadDef[];
}

export interface DeployZoneDef {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  defaultFacing: number;
}

export interface WaveBattleConfig {
  goalLine: string;
  startingGold: number;
  maxGold: number;
  goldPerSec: number;
  maxPlayerSquads: number;
  deployZone: DeployZoneDef;
  callouts: TacticalCalloutDef[];
  commanderSquad: SquadDef;
  deck: [WarbandCardDef, WarbandCardDef, WarbandCardDef, WarbandCardDef];
  waves: WaveDef[];
}

export interface FieldOrderState {
  id: FieldOrderId;
  name: string;
  shortName: string;
  icon: string;
  desc: string;
  charges: number;
  maxCharges: number;
  cooldown: number;
  maxCooldown: number;
  needsTarget: boolean;
  radius: number;
}

export interface ActiveFieldEffect {
  id: number;
  kind: 'charge' | 'volley' | 'shield_wall' | 'spring_trap';
  x: number;
  y: number;
  radius: number;
  age: number;
  duration: number;
}

export interface SimState {
  battle: BattleDef;
  baseBattleId: string;
  modifiers: BattleModifiers;
  /** True before the player issues their first order (Clash-style Live Scout Phase!) */
  scouting: boolean;
  time: number;
  paused: boolean;
  speed: number;
  tick: number;
  squads: SquadState[];
  stakes: StakeLine[];
  projectiles: Projectile[];
  particles: Particle[];
  slashes: CombatSlash[];
  barks: UnitBark[];
  chronicle: ChronicleEntry[];
  alerts: TacticalAlert[];
  fieldOrders: FieldOrderState[];
  fieldEffects: ActiveFieldEffect[];
  /** Live 0..3 star milestones earned during battle (1=50% progress, 2=victory/king slain, 3=mastery) */
  liveStars: number;
  pendingStarPopup: { stars: number; label: string } | null;
  /** Live 0..100 enemy broken % (or hold completion % on endurance battles) */
  progressPct: number;
  /** True during final-20s hold tension, king danger, or nail-biter finish */
  heartbeatActive: boolean;
  logs: LogEntry[];
  beats: BeatRuntime[];
  momentumBonus: number;      // earned from beats, 0..25+
  momentumShare: number;      // 0..100 (50 = even, >50 favors player)
  rallyCooldown: number;      // seconds until commander rally ready
  rallyMaxCooldown: number;
  replay: ReplayFrame[];
  lastReplayTime: number;
  outcome: BattleOutcome;
  /** Dramatic 2.2s beat after King/Commander dies before debrief opens */
  pendingDefeatTimer: number | null;
  pendingDefeatReason: string | null;
  /** Brief cinematic micro slow-mo on clutch moments (commander slain, charge rout, 5th beat) */
  slowMoTimer: number;
  slowMoScale: number;
  aiPhase: number;
  pendingBeatToast: BeatDef | null;
  /** Queued screen-shake intensity consumed each frame by camera */
  cameraShake: number;
  audioEvents: Array<'clash' | 'sling' | 'arrow' | 'stakes' | 'charge' | 'beat' | 'rally' | 'rout_enemy' | 'rout_player' | 'victory' | 'defeat' | 'star'>;
  orderFeedbacks: Array<{ x: number; y: number; color: string; age: number; kind: 'move' | 'attack' | 'yield' }>;
  /** Flexible per-battle state flags (e.g. Thermopylae wave announcements, Agincourt volley triggers) */
  flags: Record<string, number>;

  // ==================== WAVE / CLASH WARBAND STATE ====================
  waveMode: boolean;
  waveConfig: WaveBattleConfig;
  doctrineId: DoctrineId;
  gold: number;
  maxGold: number;
  goldRate: number;
  maxPlayerSquads: number;
  waveIndex: number;          // 0-based active or upcoming wave index
  waveTotal: number;
  wavePhase: 'deploy' | 'fighting' | 'intermission';
  waveTimer: number;          // countdown during intermission
  totalWaveEnemiesInit: number;
  totalWaveEnemiesDefeated: number;
  /** Auto tactical slow-mo when tapping a living squad to think & aim an order */
  tacticalSlowMoTimer: number;
}
