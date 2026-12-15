import {
  CPU_SPECS,
  type ChassisDef,
  type ChassisId,
  type CpuTier,
  type OkeModelBlueprint,
  type PrimaryWeaponId,
  type SecondaryWeaponId
} from '../types.ts';

export const CHASSIS_CATALOG: Record<ChassisId, ChassisDef> = {
  light: {
    id: 'light',
    name: '影隼 Valkyrie-L（輕裝雙足）',
    shortName: '影隼-L',
    locomotion: '輕型雙足',
    canJump: true,
    defaultCpu: 'basic',
    baseCost: 800,
    buildTurns: 1,
    hp: 340,
    speed: 162,
    strafeMult: 1.0,
    turnRate: 5.0,
    radius: 15,
    enMax: 100,
    enRegen: 23,
    heatCool: 22,
    dashSpeed: 420,
    stability: 0.9,
    description: '高機動、可跳躍越障且造價親民，適合量產狼群戰術或近戰散彈繞背。'
  },
  balanced: {
    id: 'balanced',
    name: '先鋒 Vanguard-M（泛用雙足）',
    shortName: '先鋒-M',
    locomotion: '中型雙足',
    canJump: true,
    defaultCpu: 'standard',
    baseCost: 1200,
    buildTurns: 1,
    hp: 460,
    speed: 126,
    strafeMult: 0.96,
    turnRate: 3.7,
    radius: 17,
    enMax: 100,
    enRegen: 19,
    heatCool: 21,
    dashSpeed: 360,
    stability: 1.0,
    description: '火力、裝甲、機動最均衡的主力萬用機，支援跳躍推進，適合擔任小隊中堅。'
  },
  hover: {
    id: 'hover',
    name: '獵犬 Strider-H（氣墊游擊）',
    shortName: '獵犬-H',
    locomotion: '高速氣墊',
    canJump: false,
    defaultCpu: 'standard',
    baseCost: 1350,
    buildTurns: 1,
    hp: 410,
    speed: 146,
    strafeMult: 1.24,
    turnRate: 4.1,
    radius: 17,
    enMax: 110,
    enRegen: 21,
    heatCool: 20,
    dashSpeed: 400,
    stability: 0.95,
    description: '橫移速度冠絕全場的風箏王者，無法跳躍越障但極難被直射砲火命中。'
  },
  quad: {
    id: 'quad',
    name: '鐵蜘蛛 Arachnid-Q（四足砲台）',
    shortName: '鐵蜘蛛-Q',
    locomotion: '四足穩定',
    canJump: false,
    defaultCpu: 'standard',
    baseCost: 1650,
    buildTurns: 2,
    hp: 560,
    speed: 106,
    strafeMult: 0.95,
    turnRate: 3.1,
    radius: 19,
    enMax: 100,
    enRegen: 17,
    heatCool: 25,
    dashSpeed: 310,
    stability: 1.25,
    description: '射擊穩定度極高、邊走邊射精準度佳，兼具優秀裝甲與散熱能力。'
  },
  heavy: {
    id: 'heavy',
    name: '堡壘 Bastion-T（履帶超重）',
    shortName: '堡壘-T',
    locomotion: '重型履帶',
    canJump: false,
    defaultCpu: 'advanced',
    baseCost: 1900,
    buildTurns: 2,
    hp: 680,
    speed: 90,
    strafeMult: 0.82,
    turnRate: 2.35,
    radius: 21,
    enMax: 100,
    enRegen: 15,
    heatCool: 28,
    dashSpeed: 270,
    stability: 1.35,
    description: '最高裝甲與散熱上限的重裝戰車型 OKE，轉向緩慢但正面火力壓制力無人能敵。'
  }
};

export interface PrimaryWeaponSpec {
  id: PrimaryWeaponId;
  name: string;
  cost: number;
  dmg: number;
  cd: number;
  heat: number;
  speed: number;
  pellets: number;
  spread: number;
  desc: string;
}

export interface SecondaryWeaponSpec {
  id: SecondaryWeaponId;
  name: string;
  cost: number;
  ammo: number;
  salvo: number;
  dmg: number;
  cd: number;
  heat: number;
  speed: number;
  turnRate: number;
  desc: string;
}

export const PRIMARY_WEAPONS: Record<PrimaryWeaponId, PrimaryWeaponSpec> = {
  mg: {
    id: 'mg',
    name: '脈衝機槍 (Pulse MG)',
    cost: 0,
    dmg: 18,
    cd: 0.26,
    heat: 6.2,
    speed: 475,
    pellets: 1,
    spread: 0.055,
    desc: '泛用連射武器，低熱量、彈速快、無限彈藥。'
  },
  shotgun: {
    id: 'shotgun',
    name: '近距散彈砲 (Scatter Cannon)',
    cost: 180,
    dmg: 13,
    cd: 0.72,
    heat: 14,
    speed: 440,
    pellets: 5,
    spread: 0.28,
    desc: '一次噴射 5 發扇形彈丸，近身爆發極強。'
  },
  plasma: {
    id: 'plasma',
    name: '重型電漿砲 (Plasma Cannon)',
    cost: 320,
    dmg: 62,
    cd: 1.25,
    heat: 27,
    speed: 350,
    pellets: 1,
    spread: 0.025,
    desc: '單發高傷害能量砲，高產熱，適合重甲與中距破盾。'
  }
};

export const SECONDARY_WEAPONS: Record<SecondaryWeaponId, SecondaryWeaponSpec> = {
  none: {
    id: 'none',
    name: '無副武裝（輕量化省預算）',
    cost: 0,
    ammo: 0,
    salvo: 0,
    dmg: 0,
    cd: 1,
    heat: 0,
    speed: 0,
    turnRate: 0,
    desc: '不掛載飛彈以降低量產造價。'
  },
  missile: {
    id: 'missile',
    name: '輕型追蹤飛彈 (12發／單發)',
    cost: 150,
    ammo: 12,
    salvo: 1,
    dmg: 36,
    cd: 1.35,
    heat: 13,
    speed: 265,
    turnRate: 2.95,
    desc: '高機動力單發追蹤飛彈，性價比高。'
  },
  heavy_missile: {
    id: 'heavy_missile',
    name: '雙聯齊射飛彈 (18發／雙發)',
    cost: 340,
    ammo: 18,
    salvo: 2,
    dmg: 34,
    cd: 1.55,
    heat: 18,
    speed: 255,
    turnRate: 2.8,
    desc: '一次雙發弧線夾擊，大幅壓迫敵方推進能源。'
  }
};

export function calculateModelCost(
  chassisId: ChassisId,
  primary: PrimaryWeaponId,
  secondary: SecondaryWeaponId,
  cpuTier: CpuTier
): { buildCost: number; buildTurns: number } {
  const ch = CHASSIS_CATALOG[chassisId];
  const buildCost =
    ch.baseCost +
    PRIMARY_WEAPONS[primary].cost +
    SECONDARY_WEAPONS[secondary].cost +
    CPU_SPECS[cpuTier].cost;
  const buildTurns = ch.buildTurns + (cpuTier === 'advanced' && ch.buildTurns === 1 ? 1 : 0);
  return { buildCost, buildTurns };
}

export function createModelBlueprint(
  id: string,
  name: string,
  chassisId: ChassisId,
  primaryWeapon: PrimaryWeaponId,
  secondaryWeapon: SecondaryWeaponId,
  cpuTier: CpuTier,
  programId: string
): OkeModelBlueprint {
  const { buildCost, buildTurns } = calculateModelCost(chassisId, primaryWeapon, secondaryWeapon, cpuTier);
  return {
    id,
    name,
    chassisId,
    primaryWeapon,
    secondaryWeapon,
    cpuTier,
    programId,
    buildCost,
    buildTurns
  };
}
