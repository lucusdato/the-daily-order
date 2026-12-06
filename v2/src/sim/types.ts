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

export type CameraPreset = 'command' | 'overview' | 'commander';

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
  yieldTimer: number;     // seconds spent yielding while engaged (for beats)
  engagedTimer: number;   // total seconds spent in melee (for rotation beats)
  soldiers: SoldierState[];
  reloadTimer: number;
  rallyBoostTimer: number;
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

export type BattleOutcome =
  | null
  | {
      winner: Side;
      title: string;
      subtitle: string;
      echoPct: number;
      beatsHit: number;
      beatsTotal: number;
      time: number;
      playerAlive: number;
      playerTotal: number;
      enemyAlive: number;
      enemyTotal: number;
      conceded?: boolean;
      heldTimer?: boolean;
    };

export interface SimState {
  battle: BattleDef;
  time: number;
  paused: boolean;
  speed: number;
  tick: number;
  squads: SquadState[];
  stakes: StakeLine[];
  projectiles: Projectile[];
  particles: Particle[];
  logs: LogEntry[];
  beats: BeatRuntime[];
  momentumBonus: number;      // earned from beats, 0..25+
  momentumShare: number;      // 0..100 (50 = even, >50 favors player)
  rallyCooldown: number;      // seconds until commander rally ready
  rallyMaxCooldown: number;
  replay: ReplayFrame[];
  lastReplayTime: number;
  outcome: BattleOutcome;
  aiPhase: number;
  pendingBeatToast: BeatDef | null;
  audioEvents: Array<'clash' | 'sling' | 'arrow' | 'stakes' | 'charge' | 'beat' | 'rally' | 'rout_enemy' | 'rout_player' | 'victory' | 'defeat'>;
  orderFeedbacks: Array<{ x: number; y: number; color: string; age: number; kind: 'move' | 'attack' | 'yield' }>;
  /** Flexible per-battle state flags (e.g. Thermopylae wave announcements, Agincourt volley triggers) */
  flags: Record<string, number>;
}
