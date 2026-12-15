export type Dir = 'U' | 'R' | 'D' | 'L' | 'NONE';

export type CpuTier = 'basic' | 'standard' | 'advanced';

export interface CpuSpec {
  tier: CpuTier;
  label: string;
  width: number;
  height: number;
  subCount: 0 | 1 | 2;
  subWidth: number;
  subHeight: number;
  cost: number;
}

export const CPU_SPECS: Record<CpuTier, CpuSpec> = {
  basic: {
    tier: 'basic',
    label: '入門型 CPU (8×6)',
    width: 8,
    height: 6,
    subCount: 0,
    subWidth: 6,
    subHeight: 6,
    cost: 0
  },
  standard: {
    tier: 'standard',
    label: '標準型 CPU (10×8 + 副程式 A)',
    width: 10,
    height: 8,
    subCount: 1,
    subWidth: 6,
    subHeight: 6,
    cost: 250
  },
  advanced: {
    tier: 'advanced',
    label: '高階型 CPU (12×10 + 副程式 A/B)',
    width: 12,
    height: 10,
    subCount: 2,
    subWidth: 6,
    subHeight: 6,
    cost: 600
  }
};

export type ChipCategory = 'control' | 'sensor' | 'move' | 'weapon';

export type ChipType =
  // Control & Memory (7)
  | 'START'
  | 'WIRE'
  | 'COUNTER'
  | 'RANDOM'
  | 'CALL_SUB'
  | 'FLAG_SET'
  | 'FLAG_CHECK'
  // Sensors & Conditions (13)
  | 'SCAN_ANGLE'
  | 'SCAN_DIST'
  | 'SCAN_CONE'
  | 'SCAN_WALL'
  | 'SCAN_THREAT'
  | 'SELF_STAT'
  | 'CHECK_LOS'
  | 'ENEMY_STAT'
  | 'SCAN_ALLY'
  | 'ALLY_STAT'
  | 'SCAN_COVER'
  | 'SCAN_STATUS'
  | 'SCAN_ELEVATION'
  // Target & Movement (6)
  | 'TARGET_LOCK'
  | 'MOVE_FWD'
  | 'MOVE_STRAFE'
  | 'TURN'
  | 'BOOST'
  | 'JUMP_JET'
  // Weapons & Tactical Modules (11)
  | 'FIRE_MG'
  | 'FIRE_MISSILE'
  | 'FIRE_PLASMA'
  | 'FIRE_SHOTGUN'
  | 'FIRE_LASER'
  | 'MELEE_SLASH'
  | 'FIRE_EMP'
  | 'FIRE_MORTAR'
  | 'TOGGLE_SHIELD'
  | 'ACTIVATE_ECM'
  | 'COOL_VENT';

export type ChipParams = Record<string, string | number | boolean>;

export interface ChipCell {
  type: ChipType;
  params: ChipParams;
  outDir?: Dir;
  trueDir?: Dir;
  falseDir?: Dir;
}

export type ChipGrid = (ChipCell | null)[][];

export type BoardId = 'main' | 'subA' | 'subB';

export interface BoardAnnotation {
  id: string;
  board: BoardId;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  color: 'blue' | 'green' | 'amber' | 'red';
}

export interface ChipProgram {
  id: string;
  name: string;
  cpuTier: CpuTier;
  mainGrid: ChipGrid;
  subA?: ChipGrid;
  subB?: ChipGrid;
  annotations?: BoardAnnotation[];
  updatedAt: number;
}

export type ChassisId = 'light' | 'balanced' | 'hover' | 'quad' | 'heavy';
export type PrimaryWeaponId = 'mg' | 'shotgun' | 'plasma' | 'laser' | 'blade';
export type SecondaryWeaponId = 'missile' | 'heavy_missile' | 'emp' | 'mortar' | 'none';
export type AuxModuleId = 'none' | 'shield' | 'ecm' | 'cooler' | 'overdrive';
export type ArmorTypeId = 'standard' | 'composite' | 'reactive';
export type ArenaBiome = 'europa' | 'io' | 'ganymede';
export type TeamId = 'player' | 'enemy';

export interface ChassisDef {
  id: ChassisId;
  name: string;
  shortName: string;
  locomotion: string;
  canJump: boolean;
  defaultCpu: CpuTier;
  baseCost: number;
  buildTurns: number;
  hp: number;
  speed: number;
  strafeMult: number;
  turnRate: number;
  radius: number;
  enMax: number;
  enRegen: number;
  heatCool: number;
  dashSpeed: number;
  stability: number; // Reduces spread & recoil
  minPitchDeg: number; // Negative = gun depression limit
  maxPitchDeg: number; // Positive = gun elevation limit
  description: string;
}

export interface OkeModelBlueprint {
  id: string;
  name: string;
  chassisId: ChassisId;
  primaryWeapon: PrimaryWeaponId;
  secondaryWeapon: SecondaryWeaponId;
  auxModule?: AuxModuleId;
  armorType?: ArmorTypeId;
  cpuTier: CpuTier;
  programId: string;
  buildCost: number;
  buildTurns: number;
}

export interface ObstacleRect {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Low rock mound can be vaulted over with JUMP_JET or shot over from high ground; high crags block everything. */
  low?: boolean;
}

export interface TerrainHill {
  x: number;
  y: number;
  radiusX: number;
  radiusY: number;
  /** Positive = ridge/hill, negative = crater/valley. */
  height: number;
}

export interface SpawnPoint {
  x: number;
  y: number;
  angle: number;
}

export interface ArenaDef {
  id: string;
  name: string;
  biome?: ArenaBiome;
  width: number;
  height: number;
  hills?: TerrainHill[];
  obstacles: ObstacleRect[];
  playerSpawns: SpawnPoint[];
  enemySpawns: SpawnPoint[];
}

export type TargetLockPolicy = 'nearest' | 'lowest_hp' | 'heavy_first' | 'leader_target';

export interface MechIntent {
  moveFwd: number; // -1 | 0 | 1
  strafe: number;  // -1 | 0 | 1
  turnMode: 'aim' | 'left' | 'right' | 'away' | null;
  boostDir: 'fwd' | 'back' | 'left' | 'right' | null;
  jumpDir: 'fwd' | 'back' | 'left' | 'right' | null;
  fireMG: boolean;
  fireMissile: boolean;
  firePlasma: boolean;
  fireShotgun: boolean;
  fireLaser: boolean;
  meleeSlash: boolean;
  fireEmp: boolean;
  fireMortar: boolean;
  shieldMode: 'on' | 'off' | null;
  activateEcm: boolean;
  coolVent: boolean;
}

export interface TraceStep {
  board: BoardId;
  x: number;
  y: number;
  type: ChipType;
  desc: string;
  branchResult: boolean | null;
}

export type ActiveSensorOverlay =
  | { kind: 'cone'; dir: string; fov: number; range: number; hit: boolean }
  | { kind: 'wall'; angle: number; range: number; hit: boolean }
  | { kind: 'threat'; range: number; hit: boolean }
  | { kind: 'ally'; range: number; hit: boolean }
  | { kind: 'cover'; range: number; hit: boolean };

export interface MechRuntimeState {
  id: string;
  name: string;
  team: TeamId;
  slotIndex: number;
  chassisId: ChassisId;
  primaryWeapon: PrimaryWeaponId;
  secondaryWeapon: SecondaryWeaponId;
  auxModule: AuxModuleId;
  armorType: ArmorTypeId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  angle: number;
  hp: number;
  maxHp: number;
  heat: number;
  overheated: boolean;
  en: number;
  enMax: number;
  shield: number;
  shieldMax: number;
  shieldActive: boolean;
  ecmTimer: number;
  ecmCd: number;
  empDebuffTimer: number;
  hitFlashTimer: number;
  muzzleFlashTimer: number;
  muzzleFlashKind: ProjectileKind | 'laser' | 'blade' | null;
  missiles: number;
  mgCd: number;
  missileCd: number;
  plasmaCd: number;
  shotgunCd: number;
  laserCd: number;
  bladeCd: number;
  empCd: number;
  mortarCd: number;
  dashCd: number;
  dashTimer: number;
  dashVx: number;
  dashVy: number;
  jumpCd: number;
  jumpTimer: number;
  jumpVx: number;
  jumpVy: number;
  alive: boolean;
  program: ChipProgram;
  counters: Record<string, number>;
  flags: Record<'F1' | 'F2' | 'F3' | 'F4', boolean>;
  targetPolicy: TargetLockPolicy;
  lockedTargetId: string | null;
  intent: MechIntent;
  lastTrace: TraceStep[];
  lastActiveSensors: ActiveSensorOverlay[];
  stats: {
    shots: number;
    hits: number;
    dmgDealt: number;
    dmgTaken: number;
  };
}

export type ProjectileKind = 'mg' | 'missile' | 'plasma' | 'shotgun' | 'emp' | 'mortar';

export interface Projectile {
  id: number;
  kind: ProjectileKind;
  team: TeamId;
  ownerId: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  speed: number;
  angle: number;
  turnRate: number;
  dmg: number;
  radius: number;
  life: number;
  maxLife?: number;
  startZ?: number;
  endZ?: number;
  targetId: string | null;
  highAltitude?: boolean;
  empHeat?: number;
  blastRadius?: number;
  targetX?: number;
  targetY?: number;
  trail?: { x: number; y: number; z?: number }[];
}

export interface BattleParticle {
  x: number;
  y: number;
  z?: number;
  vx: number;
  vy: number;
  vz?: number;
  life: number;
  maxLife: number;
  size: number;
  colorKey: string;
}

export interface DamagePopup {
  x: number;
  y: number;
  z?: number;
  text: string;
  life: number;
  maxLife: number;
  colorKey: string;
}

export interface BeamEffect {
  x1: number;
  y1: number;
  z1?: number;
  x2: number;
  y2: number;
  z2?: number;
  z: number;
  colorKey: string;
  width: number;
  life: number;
  maxLife: number;
}

export interface SlashEffect {
  x: number;
  y: number;
  z?: number;
  angle: number;
  radius: number;
  arc: number;
  colorKey: string;
  life: number;
  maxLife: number;
}

export interface ShockwaveEffect {
  x: number;
  y: number;
  z: number;
  maxRadius: number;
  colorKey: string;
  life: number;
  maxLife: number;
}

export interface KillFeedEntry {
  time: number;
  text: string;
  colorKey: string;
}

export interface BattleState {
  seed: number;
  arena: ArenaDef;
  mechs: MechRuntimeState[];
  projectiles: Projectile[];
  particles: BattleParticle[];
  popups: DamagePopup[];
  beams: BeamEffect[];
  slashes: SlashEffect[];
  shockwaves: ShockwaveEffect[];
  killFeed: KillFeedEntry[];
  nextProjId: number;
  time: number;
  maxTime: number;
  tickAccum: number;
  tickCount: number;
  winner: TeamId | null;
}

export interface BattleResult {
  winner: TeamId;
  duration: number;
  ticks: number;
  playerSurvivors: number;
  enemySurvivors: number;
  playerAvgHpRatio: number;
  enemyAvgHpRatio: number;
  mechSummaries: {
    id: string;
    team: TeamId;
    alive: boolean;
    hpRatio: number;
    dmgDealt: number;
    accuracy: number;
  }[];
}

export interface LintIssue {
  severity: 'error' | 'warning';
  board: BoardId;
  x: number;
  y: number;
  code:
    | 'OUT_OF_BOUNDS'
    | 'EMPTY_TARGET'
    | 'UNREACHABLE'
    | 'POTENTIAL_LOOP'
    | 'INVALID_SUB'
    | 'MISSING_START'
    | 'HARDWARE_MISMATCH';
  message: string;
}

// =========================================================================
// Campaign / Grand Strategy Types (Prepared for M4)
// =========================================================================
export type SectorId = 'europa' | 'io' | 'ganymede';

export interface OkeUnitInstance {
  uid: string;
  modelId: string;
  hpRatio: number;
  kills: number;
}

export interface Squad {
  id: string;
  name: string;
  nodeId: string;
  unitIds: string[];
  movedThisTurn: boolean;
}

export interface CampaignSave {
  version: 1;
  turn: number;
  sector: SectorId;
  credits: number;
  unlockedTech: string[];
  nodes: Record<string, { owner: TeamId; garrisonSquadIds: string[] }>;
  productionQueue: { modelId: string; turnsLeft: number; targetNodeId: string }[];
  units: Record<string, OkeUnitInstance>;
  squads: Record<string, Squad>;
  models: Record<string, OkeModelBlueprint>;
  programs: Record<string, ChipProgram>;
}
