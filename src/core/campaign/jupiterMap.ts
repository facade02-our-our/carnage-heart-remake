import type { PresetId } from '../chips/presets.ts';
import type { ChassisId, PrimaryWeaponId, SecondaryWeaponId, SectorId } from '../types.ts';

export type NodeKind = 'hq' | 'outpost' | 'mine' | 'factory' | 'fortress';

export interface EnemyUnitTemplate {
  name: string;
  chassisId: ChassisId;
  primaryWeapon: PrimaryWeaponId;
  secondaryWeapon: SecondaryWeaponId;
  preset: PresetId;
  hpScale?: number;
}

export interface CampaignNodeDef {
  id: string;
  sector: SectorId;
  sectorLabel: string;
  name: string;
  kind: NodeKind;
  x: number; // SVG 0..1000 coordinate
  y: number; // SVG 0..420 coordinate
  neighbors: string[];
  income: number;
  bounty: number;
  arenaId: string;
  intel: string;
  initialOwner: 'player' | 'enemy';
  initialGarrison: EnemyUnitTemplate[];
}

export const SECTOR_INFO: Record<SectorId, { name: string; subtitle: string; clearBonus: number }> = {
  europa: {
    name: '第一戰區：歐羅巴 (Europa)',
    subtitle: '冰原前線 — 奪回衛星兵工廠與礦場，突破歐羅巴要塞。',
    clearBonus: 1200
  },
  io: {
    name: '第二戰區：艾歐 (Io)',
    subtitle: '火山工業帶 — 對抗氣墊游擊隊與重裝電漿砲擊陣，切斷敵軍重工補給。',
    clearBonus: 1800
  },
  ganymede: {
    name: '第三戰區：蓋尼米德 (Ganymede)',
    subtitle: '企業總部決戰 — 突破王牌混編防線，攻陷蓋尼米德中樞核心！',
    clearBonus: 3000
  }
};

export const JUPITER_NODES: CampaignNodeDef[] = [
  // =========================================================================
  // Sector 1: Europa (Nodes 1..5)
  // =========================================================================
  {
    id: 'europa_hq',
    sector: 'europa',
    sectorLabel: '歐羅巴',
    name: '歐羅巴・我方前線總部',
    kind: 'hq',
    x: 75,
    y: 210,
    neighbors: ['europa_outpost', 'europa_mine'],
    income: 450,
    bounty: 0,
    arenaId: 'europa_icefield',
    intel: '我方在木星衛星群的初始基地，具備 OKE 生產線與免費進駐維修能力。',
    initialOwner: 'player',
    initialGarrison: []
  },
  {
    id: 'europa_outpost',
    sector: 'europa',
    sectorLabel: '歐羅巴',
    name: '冰原前哨站',
    kind: 'outpost',
    x: 185,
    y: 120,
    neighbors: ['europa_hq', 'europa_factory', 'europa_fortress'],
    income: 220,
    bounty: 500,
    arenaId: 'europa_icefield',
    intel: '敵方駐紮 2 架入門輕裝偵察機，走位簡單，適合首戰暖身。',
    initialOwner: 'enemy',
    initialGarrison: [
      { name: '歐羅巴哨兵-1', chassisId: 'light', primaryWeapon: 'mg', secondaryWeapon: 'none', preset: 'basic_tracker', hpScale: 0.8 },
      { name: '歐羅巴哨兵-2', chassisId: 'light', primaryWeapon: 'mg', secondaryWeapon: 'none', preset: 'basic_tracker', hpScale: 0.8 }
    ]
  },
  {
    id: 'europa_mine',
    sector: 'europa',
    sectorLabel: '歐羅巴',
    name: '冰下資源礦場',
    kind: 'mine',
    x: 185,
    y: 300,
    neighbors: ['europa_hq', 'europa_factory', 'europa_fortress'],
    income: 420,
    bounty: 650,
    arenaId: 'europa_depot',
    intel: '高軍費產出礦場！駐軍為 1 架先鋒中甲與 1 架影隼輕甲，建議優先奪取壯大經濟。',
    initialOwner: 'enemy',
    initialGarrison: [
      { name: '礦區警衛-A', chassisId: 'balanced', primaryWeapon: 'mg', secondaryWeapon: 'missile', preset: 'basic_tracker', hpScale: 0.88 },
      { name: '礦區警衛-B', chassisId: 'light', primaryWeapon: 'mg', secondaryWeapon: 'none', preset: 'basic_tracker', hpScale: 0.85 }
    ]
  },
  {
    id: 'europa_factory',
    sector: 'europa',
    sectorLabel: '歐羅巴',
    name: '軌道組裝廠',
    kind: 'factory',
    x: 285,
    y: 210,
    neighbors: ['europa_outpost', 'europa_mine', 'europa_fortress'],
    income: 300,
    bounty: 750,
    arenaId: 'europa_depot',
    intel: '佔領後可作為前線 OKE 生產與自動維修基地！敵軍配備追蹤飛彈。',
    initialOwner: 'enemy',
    initialGarrison: [
      { name: '工廠守衛-1', chassisId: 'balanced', primaryWeapon: 'mg', secondaryWeapon: 'missile', preset: 'standard_kiter', hpScale: 0.9 },
      { name: '工廠守衛-2', chassisId: 'light', primaryWeapon: 'shotgun', secondaryWeapon: 'none', preset: 'basic_tracker', hpScale: 0.9 }
    ]
  },
  {
    id: 'europa_fortress',
    sector: 'europa',
    sectorLabel: '歐羅巴',
    name: '歐羅巴・極地要塞',
    kind: 'fortress',
    x: 380,
    y: 210,
    neighbors: ['europa_outpost', 'europa_mine', 'europa_factory', 'io_landing'],
    income: 380,
    bounty: 1100,
    arenaId: 'europa_depot',
    intel: '歐羅巴最終防線（3 機滿編）。攻克後開啟前往「艾歐火山工業帶」的軌道航線！',
    initialOwner: 'enemy',
    initialGarrison: [
      { name: '極地隊長', chassisId: 'balanced', primaryWeapon: 'mg', secondaryWeapon: 'heavy_missile', preset: 'standard_kiter', hpScale: 0.95 },
      { name: '極地突擊機', chassisId: 'light', primaryWeapon: 'shotgun', secondaryWeapon: 'missile', preset: 'shotgun_rusher', hpScale: 0.88 },
      { name: '極地支援機', chassisId: 'balanced', primaryWeapon: 'mg', secondaryWeapon: 'missile', preset: 'basic_tracker', hpScale: 0.88 }
    ]
  },

  // =========================================================================
  // Sector 2: Io (Nodes 6..10)
  // =========================================================================
  {
    id: 'io_landing',
    sector: 'io',
    sectorLabel: '艾歐',
    name: '艾歐・軌道登陸場',
    kind: 'outpost',
    x: 485,
    y: 210,
    neighbors: ['europa_fortress', 'io_mine', 'io_foundry'],
    income: 280,
    bounty: 850,
    arenaId: 'io_foundry',
    intel: '艾歐前線灘頭堡，駐軍為高速氣墊「獵犬」與雙足突擊隊，小心側向風箏。',
    initialOwner: 'enemy',
    initialGarrison: [
      { name: '火山游擊-1', chassisId: 'hover', primaryWeapon: 'mg', secondaryWeapon: 'missile', preset: 'standard_kiter', hpScale: 0.95 },
      { name: '火山游擊-2', chassisId: 'light', primaryWeapon: 'shotgun', secondaryWeapon: 'missile', preset: 'shotgun_rusher', hpScale: 0.92 },
      { name: '火山游擊-3', chassisId: 'balanced', primaryWeapon: 'mg', secondaryWeapon: 'missile', preset: 'basic_tracker', hpScale: 0.9 }
    ]
  },
  {
    id: 'io_mine',
    sector: 'io',
    sectorLabel: '艾歐',
    name: '硫磺重金屬礦坑',
    kind: 'mine',
    x: 585,
    y: 105,
    neighbors: ['io_landing', 'io_bastion'],
    income: 550,
    bounty: 1000,
    arenaId: 'io_foundry',
    intel: '超高產出礦脈！駐軍含四足電漿砲台，建議讓輕裝機拉近或用飛彈壓制。',
    initialOwner: 'enemy',
    initialGarrison: [
      { name: '鐵蜘蛛砲台-A', chassisId: 'quad', primaryWeapon: 'plasma', secondaryWeapon: 'missile', preset: 'heavy_artillery', hpScale: 0.95 },
      { name: '護衛獵犬-B', chassisId: 'hover', primaryWeapon: 'mg', secondaryWeapon: 'missile', preset: 'standard_kiter', hpScale: 0.92 },
      { name: '護衛先鋒-C', chassisId: 'balanced', primaryWeapon: 'mg', secondaryWeapon: 'missile', preset: 'standard_kiter', hpScale: 0.9 }
    ]
  },
  {
    id: 'io_foundry',
    sector: 'io',
    sectorLabel: '艾歐',
    name: '地熱重工兵工廠',
    kind: 'factory',
    x: 585,
    y: 315,
    neighbors: ['io_landing', 'io_bastion'],
    income: 380,
    bounty: 1050,
    arenaId: 'io_foundry',
    intel: '艾歐核心兵工廠，佔領後可大幅縮短前線補給線。敵軍擅長散彈近戰突襲！',
    initialOwner: 'enemy',
    initialGarrison: [
      { name: '熔爐散彈-1', chassisId: 'light', primaryWeapon: 'shotgun', secondaryWeapon: 'missile', preset: 'shotgun_rusher', hpScale: 0.95 },
      { name: '熔爐散彈-2', chassisId: 'balanced', primaryWeapon: 'shotgun', secondaryWeapon: 'missile', preset: 'shotgun_rusher', hpScale: 0.95 },
      { name: '熔爐重砲-3', chassisId: 'quad', primaryWeapon: 'plasma', secondaryWeapon: 'missile', preset: 'heavy_artillery', hpScale: 0.9 }
    ]
  },
  {
    id: 'io_bastion',
    sector: 'io',
    sectorLabel: '艾歐',
    name: '熔岩砲擊陣地',
    kind: 'outpost',
    x: 685,
    y: 210,
    neighbors: ['io_mine', 'io_foundry', 'io_citadel'],
    income: 340,
    bounty: 1200,
    arenaId: 'io_foundry',
    intel: '重裝「堡壘」履帶戰車首度現身！正面火力極猛，善用掩體視線與反飛彈閃避。',
    initialOwner: 'enemy',
    initialGarrison: [
      { name: '堡壘一號', chassisId: 'heavy', primaryWeapon: 'plasma', secondaryWeapon: 'heavy_missile', preset: 'heavy_artillery', hpScale: 0.95 },
      { name: '鐵蜘蛛二號', chassisId: 'quad', primaryWeapon: 'plasma', secondaryWeapon: 'missile', preset: 'heavy_artillery', hpScale: 0.95 },
      { name: '獵犬護衛', chassisId: 'hover', primaryWeapon: 'mg', secondaryWeapon: 'missile', preset: 'standard_kiter', hpScale: 0.95 }
    ]
  },
  {
    id: 'io_citadel',
    sector: 'io',
    sectorLabel: '艾歐',
    name: '艾歐・火山要塞',
    kind: 'fortress',
    x: 765,
    y: 115,
    neighbors: ['io_bastion', 'gany_gate'],
    income: 450,
    bounty: 1600,
    arenaId: 'ganymede_citadel',
    intel: '艾歐總防禦要塞，配備雙重甲＋氣墊王牌。攻陷後開啟「蓋尼米德總部決戰」！',
    initialOwner: 'enemy',
    initialGarrison: [
      { name: '火山司令', chassisId: 'heavy', primaryWeapon: 'plasma', secondaryWeapon: 'heavy_missile', preset: 'heavy_artillery', hpScale: 1.0 },
      { name: '王牌獵犬', chassisId: 'hover', primaryWeapon: 'mg', secondaryWeapon: 'heavy_missile', preset: 'advanced_squad_ace', hpScale: 0.95 },
      { name: '鐵蜘蛛衛隊', chassisId: 'quad', primaryWeapon: 'plasma', secondaryWeapon: 'missile', preset: 'heavy_artillery', hpScale: 0.95 }
    ]
  },

  // =========================================================================
  // Sector 3: Ganymede (Nodes 11..15)
  // =========================================================================
  {
    id: 'gany_gate',
    sector: 'ganymede',
    sectorLabel: '蓋尼米德',
    name: '蓋尼米德・軌道關口',
    kind: 'outpost',
    x: 840,
    y: 210,
    neighbors: ['io_citadel', 'gany_mine', 'gany_plant'],
    income: 360,
    bounty: 1350,
    arenaId: 'ganymede_citadel',
    intel: '敵方高階 12×10 雙副程式集火小隊開始投入實戰，會主動集火我方殘血機！',
    initialOwner: 'enemy',
    initialGarrison: [
      { name: '近衛先鋒-1', chassisId: 'balanced', primaryWeapon: 'mg', secondaryWeapon: 'heavy_missile', preset: 'advanced_squad_ace', hpScale: 0.96 },
      { name: '近衛獵犬-2', chassisId: 'hover', primaryWeapon: 'mg', secondaryWeapon: 'missile', preset: 'advanced_squad_ace', hpScale: 0.96 },
      { name: '近衛突擊-3', chassisId: 'light', primaryWeapon: 'shotgun', secondaryWeapon: 'missile', preset: 'shotgun_rusher', hpScale: 0.96 }
    ]
  },
  {
    id: 'gany_mine',
    sector: 'ganymede',
    sectorLabel: '蓋尼米德',
    name: '氦-3 反應爐能源站',
    kind: 'mine',
    x: 800,
    y: 335,
    neighbors: ['gany_gate', 'gany_guard'],
    income: 650,
    bounty: 1500,
    arenaId: 'ganymede_citadel',
    intel: '木星最高收益能源站，駐守重裝電漿與王牌支援隊。',
    initialOwner: 'enemy',
    initialGarrison: [
      { name: '爐心堡壘', chassisId: 'heavy', primaryWeapon: 'plasma', secondaryWeapon: 'heavy_missile', preset: 'heavy_artillery', hpScale: 1.0 },
      { name: '爐心鐵蜘蛛', chassisId: 'quad', primaryWeapon: 'plasma', secondaryWeapon: 'heavy_missile', preset: 'advanced_squad_ace', hpScale: 0.98 },
      { name: '爐心先鋒', chassisId: 'balanced', primaryWeapon: 'mg', secondaryWeapon: 'missile', preset: 'standard_kiter', hpScale: 0.98 }
    ]
  },
  {
    id: 'gany_plant',
    sector: 'ganymede',
    sectorLabel: '蓋尼米德',
    name: '先進 AI 自動化工廠',
    kind: 'factory',
    x: 925,
    y: 120,
    neighbors: ['gany_gate', 'gany_guard', 'gany_core'],
    income: 460,
    bounty: 1650,
    arenaId: 'ganymede_citadel',
    intel: '敵方主力兵工廠，奪下此處可就近量產並切斷總部增援！',
    initialOwner: 'enemy',
    initialGarrison: [
      { name: 'AI工廠王牌-A', chassisId: 'balanced', primaryWeapon: 'mg', secondaryWeapon: 'heavy_missile', preset: 'advanced_squad_ace', hpScale: 1.0 },
      { name: 'AI工廠王牌-B', chassisId: 'hover', primaryWeapon: 'mg', secondaryWeapon: 'heavy_missile', preset: 'advanced_squad_ace', hpScale: 1.0 },
      { name: 'AI工廠鐵蜘蛛', chassisId: 'quad', primaryWeapon: 'plasma', secondaryWeapon: 'missile', preset: 'heavy_artillery', hpScale: 1.0 }
    ]
  },
  {
    id: 'gany_guard',
    sector: 'ganymede',
    sectorLabel: '蓋尼米德',
    name: '企業親衛隊要塞',
    kind: 'fortress',
    x: 915,
    y: 315,
    neighbors: ['gany_mine', 'gany_plant', 'gany_core'],
    income: 480,
    bounty: 1850,
    arenaId: 'ganymede_citadel',
    intel: '全王牌混編親衛隊，請務必升級我方高階 CPU 與隊友協同晶片！',
    initialOwner: 'enemy',
    initialGarrison: [
      { name: '親衛堡壘', chassisId: 'heavy', primaryWeapon: 'plasma', secondaryWeapon: 'heavy_missile', preset: 'advanced_squad_ace', hpScale: 1.02 },
      { name: '親衛鐵蜘蛛', chassisId: 'quad', primaryWeapon: 'plasma', secondaryWeapon: 'heavy_missile', preset: 'advanced_squad_ace', hpScale: 1.0 },
      { name: '親衛獵犬', chassisId: 'hover', primaryWeapon: 'mg', secondaryWeapon: 'heavy_missile', preset: 'advanced_squad_ace', hpScale: 1.0 }
    ]
  },
  {
    id: 'gany_core',
    sector: 'ganymede',
    sectorLabel: '蓋尼米德',
    name: '蓋尼米德・企業總部核心',
    kind: 'fortress',
    x: 960,
    y: 215,
    neighbors: ['gany_plant', 'gany_guard'],
    income: 800,
    bounty: 5000,
    arenaId: 'ganymede_citadel',
    intel: '最終決戰！擊破「赤紅死神」三王牌旗艦小隊即可統一木星衛星群，完成戰役！',
    initialOwner: 'enemy',
    initialGarrison: [
      { name: '赤紅死神 (BOSS)', chassisId: 'balanced', primaryWeapon: 'plasma', secondaryWeapon: 'heavy_missile', preset: 'advanced_squad_ace', hpScale: 1.15 },
      { name: '蒼穹獵犬 (ACE)', chassisId: 'hover', primaryWeapon: 'mg', secondaryWeapon: 'heavy_missile', preset: 'advanced_squad_ace', hpScale: 1.08 },
      { name: '鋼鐵堡壘 (ACE)', chassisId: 'heavy', primaryWeapon: 'plasma', secondaryWeapon: 'heavy_missile', preset: 'advanced_squad_ace', hpScale: 1.08 }
    ]
  }
];

export const JUPITER_NODE_MAP: Record<string, CampaignNodeDef> = Object.fromEntries(
  JUPITER_NODES.map((n) => [n.id, n])
);
