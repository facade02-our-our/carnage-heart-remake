import {
  CPU_SPECS,
  type ArmorTypeId,
  type AuxModuleId,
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
    minPitchDeg: -28,
    maxPitchDeg: 32,
    description: '高機動、可跳躍越障且造價親民，雙臂俯仰射角靈活（-28°~+32°），適合搶高地或光束刃繞背。'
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
    minPitchDeg: -26,
    maxPitchDeg: 30,
    description: '火力、裝甲、機動最均衡的主力萬用機，支援跳躍與良好俯仰射角（-26°~+30°）。'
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
    minPitchDeg: -18,
    maxPitchDeg: 24,
    description: '橫移速度冠絕全場且上坡幾乎不掉速！俯仰角中等（-18°~+24°），適合山谷高速繞側風箏。'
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
    minPitchDeg: -36,
    maxPitchDeg: 38,
    description: '擁有全場最廣俯仰射角（-36°~+38°）與極高射擊穩定度，天生的制高點狙擊與山坡架砲王者！'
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
    minPitchDeg: -11,
    maxPitchDeg: 22,
    description: '最高裝甲與散熱的重戰車底盤；低矮砲塔俯角受限（-11°~+22°），平緩陣地正面壓制力無人能敵。'
  }
};

export interface PrimaryWeaponSpec {
  id: PrimaryWeaponId;
  name: string;
  shortName: string;
  cost: number;
  dmg: number;
  cd: number;
  heat: number;
  speed: number;
  pellets: number;
  spread: number;
  range?: number;
  enCost?: number;
  shieldBreakMult?: number;
  desc: string;
}

export interface SecondaryWeaponSpec {
  id: SecondaryWeaponId;
  name: string;
  shortName: string;
  cost: number;
  ammo: number;
  salvo: number;
  dmg: number;
  cd: number;
  heat: number;
  speed: number;
  turnRate: number;
  empHeat?: number;
  blastRadius?: number;
  desc: string;
}

export interface AuxModuleSpec {
  id: AuxModuleId;
  name: string;
  shortName: string;
  cost: number;
  shieldMax: number;
  shieldDrainPerSec: number;
  shieldRegenPerSec: number;
  ecmDuration: number;
  ecmCooldown: number;
  ecmEnCost: number;
  heatCoolMult: number;
  enMaxBonus: number;
  enRegenMult: number;
  speedMult: number;
  desc: string;
}

export interface ArmorTypeSpec {
  id: ArmorTypeId;
  name: string;
  shortName: string;
  cost: number;
  hpMult: number;
  speedMult: number;
  turnMult: number;
  empResist: number;
  splashResist: number;
  desc: string;
}

export const PRIMARY_WEAPONS: Record<PrimaryWeaponId, PrimaryWeaponSpec> = {
  mg: {
    id: 'mg',
    name: '脈衝機槍 (Pulse MG)',
    shortName: '脈衝槍',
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
    shortName: '散彈砲',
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
    shortName: '電漿砲',
    cost: 320,
    dmg: 62,
    cd: 1.25,
    heat: 27,
    speed: 350,
    pellets: 1,
    spread: 0.025,
    desc: '單發高傷害能量砲，高產熱，適合重甲與中距破盾。'
  },
  laser: {
    id: 'laser',
    name: '狙擊雷射砲 (Sniper Laser)',
    shortName: '狙擊雷射',
    cost: 380,
    dmg: 76,
    cd: 1.32,
    heat: 22,
    speed: 9999,
    pellets: 1,
    spread: 0.012,
    range: 540,
    desc: '瞬發超高速雷射光束，最遠 540m 精準點殺（76 傷），需搭配「狙擊雷射」晶片與散熱控溫。'
  },
  blade: {
    id: 'blade',
    name: '高熱光束刃 (Beam Blade)',
    shortName: '光束刃',
    cost: 240,
    dmg: 82,
    cd: 0.72,
    heat: 8,
    speed: 0,
    pellets: 1,
    spread: 0,
    range: 86,
    enCost: 10,
    shieldBreakMult: 1.85,
    desc: '近身 86m 扇形斬擊武裝，高爆發（82 傷）、低產熱，對能量護盾具 1.85 倍破盾特效！'
  }
};

export const SECONDARY_WEAPONS: Record<SecondaryWeaponId, SecondaryWeaponSpec> = {
  none: {
    id: 'none',
    name: '無副武裝（輕量化省預算）',
    shortName: '無副武',
    cost: 0,
    ammo: 0,
    salvo: 0,
    dmg: 0,
    cd: 1,
    heat: 0,
    speed: 0,
    turnRate: 0,
    desc: '不掛載副武裝以降低量產造價。'
  },
  missile: {
    id: 'missile',
    name: '輕型追蹤飛彈 (12發／單發)',
    shortName: '輕飛彈',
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
    shortName: '雙聯飛彈',
    cost: 340,
    ammo: 18,
    salvo: 2,
    dmg: 34,
    cd: 1.55,
    heat: 18,
    speed: 255,
    turnRate: 2.8,
    desc: '一次雙發弧線夾擊，大幅壓迫敵方推進能源。'
  },
  emp: {
    id: 'emp',
    name: 'EMP 電磁干擾彈 (8發／高致熱)',
    shortName: 'EMP彈',
    cost: 280,
    ammo: 8,
    salvo: 1,
    dmg: 22,
    cd: 1.75,
    heat: 13,
    speed: 325,
    turnRate: 2.25,
    empHeat: 46,
    desc: '命中時強制推升目標 +46 熱量並干擾射控 2.4 秒，專剋高熱重砲與護盾機！'
  },
  mortar: {
    id: 'mortar',
    name: '曲射迫擊砲 (10發／越牆轟炸)',
    shortName: '迫擊砲',
    cost: 300,
    ammo: 10,
    salvo: 1,
    dmg: 68,
    cd: 1.65,
    heat: 15,
    speed: 265,
    turnRate: 0,
    blastRadius: 66,
    desc: '高拋物線越過高牆掩體轟擊目標座標，具 66m 範圍濺射傷害（需「曲射迫擊砲」晶片）。'
  }
};

export const AUX_MODULES: Record<AuxModuleId, AuxModuleSpec> = {
  none: {
    id: 'none',
    name: '無輔助模組（標準配置）',
    shortName: '無輔助',
    cost: 0,
    shieldMax: 0,
    shieldDrainPerSec: 0,
    shieldRegenPerSec: 0,
    ecmDuration: 0,
    ecmCooldown: 0,
    ecmEnCost: 0,
    heatCoolMult: 1.0,
    enMaxBonus: 0,
    enRegenMult: 1.0,
    speedMult: 1.0,
    desc: '不額外裝設輔助系統，維持最低造價與工期。'
  },
  shield: {
    id: 'shield',
    name: '神盾能量護盾 (Aegis Shield)',
    shortName: '能量護盾',
    cost: 260,
    shieldMax: 185,
    shieldDrainPerSec: 11.5,
    shieldRegenPerSec: 16,
    ecmDuration: 0,
    ecmCooldown: 0,
    ecmEnCost: 0,
    heatCoolMult: 1.0,
    enMaxBonus: 15,
    enRegenMult: 1.05,
    speedMult: 1.0,
    desc: '透過「能量護盾」晶片開關：展開 3D 光罩吸收 80% 傷害（耗 EN），關閉時自動充能。'
  },
  ecm: {
    id: 'ecm',
    name: 'ECM 電子干擾莢艙 (ECM Jammer)',
    shortName: 'ECM干擾',
    cost: 240,
    shieldMax: 0,
    shieldDrainPerSec: 0,
    shieldRegenPerSec: 0,
    ecmDuration: 4.5,
    ecmCooldown: 9.0,
    ecmEnCost: 26,
    heatCoolMult: 1.0,
    enMaxBonus: 10,
    enRegenMult: 1.0,
    speedMult: 1.0,
    desc: '透過「ECM 干擾」晶片啟動：4.5 秒內干擾來襲飛彈鎖定並大幅降低敵方直射精度！'
  },
  cooler: {
    id: 'cooler',
    name: '外掛液冷散熱鰭 (Cryo Radiator)',
    shortName: '液冷散熱',
    cost: 200,
    shieldMax: 0,
    shieldDrainPerSec: 0,
    shieldRegenPerSec: 0,
    ecmDuration: 0,
    ecmCooldown: 0,
    ecmEnCost: 0,
    heatCoolMult: 1.38,
    enMaxBonus: 0,
    enRegenMult: 1.0,
    speedMult: 1.0,
    desc: '被動強化件：散熱效率永久提升 +38%，電漿砲與狙擊雷射連發壓制必備！'
  },
  overdrive: {
    id: 'overdrive',
    name: '高出力反應爐 (Overdrive Core)',
    shortName: '高出力爐',
    cost: 250,
    shieldMax: 0,
    shieldDrainPerSec: 0,
    shieldRegenPerSec: 0,
    ecmDuration: 0,
    ecmCooldown: 0,
    ecmEnCost: 0,
    heatCoolMult: 0.95,
    enMaxBonus: 32,
    enRegenMult: 1.32,
    speedMult: 1.11,
    desc: '被動強化件：EN 上限 +32、EN 回復 +32%、移速 +11%，跳躍／衝刺／光束刃流派首選！'
  }
};

export const ARMOR_TYPES: Record<ArmorTypeId, ArmorTypeSpec> = {
  standard: {
    id: 'standard',
    name: '標準合金裝甲',
    shortName: '標準甲',
    cost: 0,
    hpMult: 1.0,
    speedMult: 1.0,
    turnMult: 1.0,
    empResist: 1.0,
    splashResist: 1.0,
    desc: '平衡可靠、無額外成本的制式裝甲。'
  },
  composite: {
    id: 'composite',
    name: '輕量複合裝甲 (機動強化)',
    shortName: '輕複合甲',
    cost: 120,
    hpMult: 0.9,
    speedMult: 1.12,
    turnMult: 1.16,
    empResist: 1.0,
    splashResist: 1.0,
    desc: '裝甲 -10%，換取移速 +12% 與轉向 +16%，讓近戰刺客與氣墊風箏更難被鎖定。'
  },
  reactive: {
    id: 'reactive',
    name: '重型耐熱反應甲 (抗爆抗EMP)',
    shortName: '耐熱反應甲',
    cost: 220,
    hpMult: 1.18,
    speedMult: 0.94,
    turnMult: 0.94,
    empResist: 0.72,
    splashResist: 0.75,
    desc: '裝甲 +18%、大幅降低 EMP 致熱與迫擊砲濺射傷害，僅略減 6% 機動性。'
  }
};

export interface EffectiveChassisStats {
  hp: number;
  speed: number;
  strafeSpeed: number;
  turnRate: number;
  enMax: number;
  enRegen: number;
  heatCool: number;
  shieldMax: number;
}

export function computeEffectiveChassisStats(
  chassisId: ChassisId,
  auxModule: AuxModuleId = 'none',
  armorType: ArmorTypeId = 'standard'
): EffectiveChassisStats {
  const ch = CHASSIS_CATALOG[chassisId];
  const aux = AUX_MODULES[auxModule] || AUX_MODULES.none;
  const arm = ARMOR_TYPES[armorType] || ARMOR_TYPES.standard;
  const speed = Math.round(ch.speed * aux.speedMult * arm.speedMult);
  return {
    hp: Math.round(ch.hp * arm.hpMult),
    speed,
    strafeSpeed: Math.round(speed * ch.strafeMult),
    turnRate: Number((ch.turnRate * arm.turnMult).toFixed(2)),
    enMax: Math.round(ch.enMax + aux.enMaxBonus),
    enRegen: Number((ch.enRegen * aux.enRegenMult).toFixed(1)),
    heatCool: Number((ch.heatCool * aux.heatCoolMult).toFixed(1)),
    shieldMax: aux.shieldMax
  };
}

export function getWeaponPitchLimits(
  chassisId: ChassisId,
  primaryWeapon: PrimaryWeaponId
): { minPitchDeg: number; maxPitchDeg: number } {
  const ch = CHASSIS_CATALOG[chassisId];
  const bonus = primaryWeapon === 'shotgun' || primaryWeapon === 'blade' ? 6 : 0;
  return {
    minPitchDeg: ch.minPitchDeg - bonus,
    maxPitchDeg: ch.maxPitchDeg + bonus
  };
}

export function calculateModelCost(
  chassisId: ChassisId,
  primary: PrimaryWeaponId,
  secondary: SecondaryWeaponId,
  cpuTier: CpuTier,
  auxModule: AuxModuleId = 'none',
  armorType: ArmorTypeId = 'standard'
): { buildCost: number; buildTurns: number } {
  const ch = CHASSIS_CATALOG[chassisId];
  const aux = AUX_MODULES[auxModule] || AUX_MODULES.none;
  const arm = ARMOR_TYPES[armorType] || ARMOR_TYPES.standard;
  const buildCost =
    ch.baseCost +
    PRIMARY_WEAPONS[primary].cost +
    SECONDARY_WEAPONS[secondary].cost +
    CPU_SPECS[cpuTier].cost +
    aux.cost +
    arm.cost;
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
  programId: string,
  auxModule: AuxModuleId = 'none',
  armorType: ArmorTypeId = 'standard'
): OkeModelBlueprint {
  const { buildCost, buildTurns } = calculateModelCost(
    chassisId,
    primaryWeapon,
    secondaryWeapon,
    cpuTier,
    auxModule,
    armorType
  );
  return {
    id,
    name,
    chassisId,
    primaryWeapon,
    secondaryWeapon,
    auxModule,
    armorType,
    cpuTier,
    programId,
    buildCost,
    buildTurns
  };
}
