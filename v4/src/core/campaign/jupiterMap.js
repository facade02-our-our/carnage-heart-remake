const SECTOR_INFO = {
  europa: {
    name: '第一戰區：歐羅巴 (Europa)',
    subtitle: '廣域結晶冰原與極地補給基地 — 閃避融冰泥沼、善用結晶冰柱阻擋敵方曲射！',
    clearBonus: 1200
  },
  io: {
    name: '第二戰區：艾歐 (Io)',
    subtitle: '火山重工熔爐與黑曜石要塞 — 跨越硫磺火山灰泥沼，突破高聳冷卻煙囪陣地。',
    clearBonus: 1800
  },
  ganymede: {
    name: '第三戰區：蓋尼米德 (Ganymede)',
    subtitle: '企業防禦城區與總部摩天核心 — 巷戰穿梭摩天大樓與雙高架空橋，攻陷企業總部核心！',
    clearBonus: 3000
  }
};

function modCfg(defense, aux, movement, offense, engageDist = 340) {
  return { defense, aux, movement, offense, params: { engageDist, heatLimit: 75, shieldHpPct: 82 } };
}

const JUPITER_NODES = [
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
    name: '結晶冰原前哨站',
    kind: 'outpost',
    x: 185,
    y: 120,
    neighbors: ['europa_hq', 'europa_factory', 'europa_fortress'],
    income: 220,
    bounty: 500,
    arenaId: 'europa_icefield',
    intel: '廣域冰原遍布巨型結晶冰柱與中央融冰泥沼！敵方駐紮 2 架輕裝哨兵，適合首戰暖身。',
    initialOwner: 'enemy',
    initialGarrison: [
      { name: '歐羅巴哨兵-1', chassisId: 'light', primaryWeapon: 'mg', secondaryWeapon: 'none', modularConfig: modCfg('none', 'none', 'mid_kiter', 'pulse_missile', 320), hpScale: 0.78 },
      { name: '歐羅巴哨兵-2', chassisId: 'light', primaryWeapon: 'mg', secondaryWeapon: 'none', modularConfig: modCfg('none', 'none', 'mid_kiter', 'pulse_missile', 320), hpScale: 0.78 }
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
    intel: '高軍費產出礦場！極地補給廠區內有低溫儲槽高塔與天車龍門架，會攔截迫擊砲彈道。',
    initialOwner: 'enemy',
    initialGarrison: [
      { name: '礦區警衛-A', chassisId: 'balanced', primaryWeapon: 'mg', secondaryWeapon: 'missile', modularConfig: modCfg('missile_dodge', 'none', 'mid_kiter', 'pulse_missile', 340), hpScale: 0.86 },
      { name: '礦區警衛-B', chassisId: 'light', primaryWeapon: 'mg', secondaryWeapon: 'none', modularConfig: modCfg('none', 'terrain_evade', 'flank_skirmisher', 'pulse_missile', 290), hpScale: 0.84 }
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
    intel: '佔領後可作為前線 OKE 生產與自動維修基地！敵軍配備散彈突襲與追蹤飛彈。',
    initialOwner: 'enemy',
    initialGarrison: [
      { name: '工廠守衛-1', chassisId: 'balanced', primaryWeapon: 'mg', secondaryWeapon: 'missile', modularConfig: modCfg('missile_dodge', 'none', 'mid_kiter', 'pulse_missile', 340), hpScale: 0.9 },
      { name: '工廠突擊-2', chassisId: 'light', primaryWeapon: 'shotgun', secondaryWeapon: 'none', modularConfig: modCfg('none', 'terrain_evade', 'close_rusher', 'scatter_assault', 240), hpScale: 0.88 }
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
    intel: '歐羅巴最終防線（3 機滿編，含氣墊迫擊支援）。攻克後開啟前往「艾歐火山工業帶」航線！',
    initialOwner: 'enemy',
    initialGarrison: [
      { name: '極地隊長', chassisId: 'balanced', primaryWeapon: 'mg', secondaryWeapon: 'heavy_missile', modularConfig: modCfg('missile_dodge', 'squad_focus', 'mid_kiter', 'pulse_missile', 350), hpScale: 0.94 },
      { name: '極地突擊機', chassisId: 'light', primaryWeapon: 'shotgun', secondaryWeapon: 'missile', modularConfig: modCfg('none', 'terrain_evade', 'close_rusher', 'scatter_assault', 230), hpScale: 0.88 },
      { name: '極地電戰獵犬', chassisId: 'hover', primaryWeapon: 'mg', secondaryWeapon: 'mortar', auxModule: 'ecm', modularConfig: modCfg('heat_guard', 'ecm_jammer', 'flank_skirmisher', 'mortar_barrage', 370), hpScale: 0.88 }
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
    intel: '火山熔爐地形遍布硫磺灰泥沼與四座巨型冷卻塔柱！高速氣墊敵機將在泥沼帶靈活包抄。',
    initialOwner: 'enemy',
    initialGarrison: [
      { name: '火山游擊-1', chassisId: 'hover', primaryWeapon: 'mg', secondaryWeapon: 'missile', modularConfig: modCfg('missile_dodge', 'none', 'flank_skirmisher', 'pulse_missile', 330), hpScale: 0.94 },
      { name: '火山突襲-2', chassisId: 'light', primaryWeapon: 'blade', secondaryWeapon: 'emp', auxModule: 'overdrive', modularConfig: modCfg('none', 'terrain_evade', 'close_rusher', 'beam_slash', 240), hpScale: 0.9 },
      { name: '火山支援-3', chassisId: 'balanced', primaryWeapon: 'mg', secondaryWeapon: 'missile', modularConfig: modCfg('heat_guard', 'none', 'mid_kiter', 'pulse_missile', 350), hpScale: 0.9 }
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
    intel: '超高產出礦脈！四足鐵蜘蛛駐守中央火山高地，配合硫磺泥沼拖住雙足進攻節奏。',
    initialOwner: 'enemy',
    initialGarrison: [
      { name: '鐵蜘蛛砲台-A', chassisId: 'quad', primaryWeapon: 'plasma', secondaryWeapon: 'mortar', auxModule: 'cooler', modularConfig: modCfg('heat_guard', 'highground_scout', 'artillery_hold', 'mortar_barrage', 430), hpScale: 0.95 },
      { name: '護衛獵犬-B', chassisId: 'hover', primaryWeapon: 'mg', secondaryWeapon: 'missile', auxModule: 'ecm', modularConfig: modCfg('missile_dodge', 'ecm_jammer', 'flank_skirmisher', 'pulse_missile', 330), hpScale: 0.92 },
      { name: '護衛先鋒-C', chassisId: 'balanced', primaryWeapon: 'mg', secondaryWeapon: 'emp', modularConfig: modCfg('missile_dodge', 'none', 'mid_kiter', 'emp_disrupt', 340), hpScale: 0.9 }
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
    intel: '艾歐核心兵工廠！敵軍擅長近戰散彈與光束刃突擊，小心冷卻塔柱後的伏擊。',
    initialOwner: 'enemy',
    initialGarrison: [
      { name: '熔爐散彈-1', chassisId: 'light', primaryWeapon: 'shotgun', secondaryWeapon: 'missile', modularConfig: modCfg('missile_dodge', 'terrain_evade', 'close_rusher', 'scatter_assault', 240), hpScale: 0.94 },
      { name: '熔爐光刃-2', chassisId: 'balanced', primaryWeapon: 'blade', secondaryWeapon: 'emp', auxModule: 'ecm', modularConfig: modCfg('survival_evade', 'ecm_jammer', 'close_rusher', 'beam_slash', 240), hpScale: 0.94 },
      { name: '熔爐重砲-3', chassisId: 'quad', primaryWeapon: 'plasma', secondaryWeapon: 'missile', modularConfig: modCfg('heat_guard', 'none', 'artillery_hold', 'plasma_cannon', 420), hpScale: 0.92 }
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
    arenaId: 'io_fortress',
    intel: '黑曜石火山要塞外圍！履帶重戰車「堡壘」於熔岩礦渣壕溝後方架設電漿火力網。',
    initialOwner: 'enemy',
    initialGarrison: [
      { name: '堡壘一號', chassisId: 'heavy', primaryWeapon: 'plasma', secondaryWeapon: 'heavy_missile', auxModule: 'shield', armorType: 'reactive', modularConfig: modCfg('aegis_shield', 'none', 'artillery_hold', 'plasma_cannon', 440), hpScale: 0.96 },
      { name: '鐵蜘蛛狙擊', chassisId: 'quad', primaryWeapon: 'laser', secondaryWeapon: 'emp', auxModule: 'shield', modularConfig: modCfg('aegis_shield', 'highground_scout', 'sniper_standoff', 'sniper_laser', 490), hpScale: 0.94 },
      { name: '獵犬護衛', chassisId: 'hover', primaryWeapon: 'mg', secondaryWeapon: 'missile', modularConfig: modCfg('missile_dodge', 'none', 'flank_skirmisher', 'pulse_missile', 330), hpScale: 0.94 }
    ]
  },
  {
    id: 'io_citadel',
    sector: 'io',
    sectorLabel: '艾歐',
    name: '艾歐・黑曜石火山要塞',
    kind: 'fortress',
    x: 765,
    y: 115,
    neighbors: ['io_bastion', 'gany_gate'],
    income: 450,
    bounty: 1600,
    arenaId: 'io_fortress',
    intel: '艾歐總防禦要塞（雙巨型地熱煙囪＋中央高架管橋）！攻陷後開啟「蓋尼米德總部決戰」！',
    initialOwner: 'enemy',
    initialGarrison: [
      { name: '火山司令', chassisId: 'heavy', primaryWeapon: 'plasma', secondaryWeapon: 'heavy_missile', auxModule: 'shield', armorType: 'reactive', modularConfig: modCfg('aegis_shield', 'squad_focus', 'artillery_hold', 'plasma_cannon', 430), hpScale: 1.0 },
      { name: '王牌獵犬', chassisId: 'hover', primaryWeapon: 'mg', secondaryWeapon: 'mortar', auxModule: 'ecm', modularConfig: modCfg('heat_guard', 'ecm_jammer', 'flank_skirmisher', 'mortar_barrage', 370), hpScale: 0.96 },
      { name: '鐵蜘蛛衛隊', chassisId: 'quad', primaryWeapon: 'laser', secondaryWeapon: 'emp', auxModule: 'cooler', modularConfig: modCfg('heat_guard', 'highground_scout', 'sniper_standoff', 'sniper_laser', 480), hpScale: 0.96 }
    ]
  },

  // =========================================================================
  // Sector 3: Ganymede (Nodes 11..15)
  // =========================================================================
  {
    id: 'gany_gate',
    sector: 'ganymede',
    sectorLabel: '蓋尼米德',
    name: '蓋尼米德・企業外環關口',
    kind: 'outpost',
    x: 840,
    y: 210,
    neighbors: ['io_citadel', 'gany_mine', 'gany_plant'],
    income: 360,
    bounty: 1350,
    arenaId: 'ganymede_citadel',
    intel: '進入企業防禦城區！多棟企業大樓、防空干擾塔與高架通廊交錯，敵軍已全面搭載高階 4 槽集火 AI。',
    initialOwner: 'enemy',
    initialGarrison: [
      { name: '近衛先鋒-1', chassisId: 'balanced', primaryWeapon: 'mg', secondaryWeapon: 'heavy_missile', auxModule: 'shield', modularConfig: modCfg('aegis_shield', 'squad_focus', 'mid_kiter', 'pulse_missile', 360), hpScale: 0.96 },
      { name: '近衛獵犬-2', chassisId: 'hover', primaryWeapon: 'mg', secondaryWeapon: 'emp', auxModule: 'ecm', modularConfig: modCfg('missile_dodge', 'ecm_jammer', 'flank_skirmisher', 'emp_disrupt', 340), hpScale: 0.96 },
      { name: '近衛突擊-3', chassisId: 'light', primaryWeapon: 'blade', secondaryWeapon: 'emp', auxModule: 'overdrive', modularConfig: modCfg('survival_evade', 'terrain_evade', 'close_rusher', 'beam_slash', 240), hpScale: 0.95 }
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
    intel: '木星最高收益能源站，駐守重裝神盾堡壘與高樓狙擊鐵蜘蛛。',
    initialOwner: 'enemy',
    initialGarrison: [
      { name: '爐心堡壘', chassisId: 'heavy', primaryWeapon: 'plasma', secondaryWeapon: 'heavy_missile', auxModule: 'shield', armorType: 'reactive', modularConfig: modCfg('aegis_shield', 'squad_focus', 'artillery_hold', 'plasma_cannon', 440), hpScale: 1.0 },
      { name: '爐心鐵蜘蛛', chassisId: 'quad', primaryWeapon: 'laser', secondaryWeapon: 'emp', auxModule: 'shield', modularConfig: modCfg('aegis_shield', 'highground_scout', 'sniper_standoff', 'sniper_laser', 500), hpScale: 0.98 },
      { name: '爐心先鋒', chassisId: 'balanced', primaryWeapon: 'mg', secondaryWeapon: 'missile', auxModule: 'ecm', modularConfig: modCfg('missile_dodge', 'ecm_jammer', 'mid_kiter', 'pulse_missile', 350), hpScale: 0.98 }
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
    intel: '敵方主力兵工廠，奪下此處可就近量產並切斷企業總部增援！',
    initialOwner: 'enemy',
    initialGarrison: [
      { name: 'AI工廠王牌-A', chassisId: 'balanced', primaryWeapon: 'mg', secondaryWeapon: 'heavy_missile', auxModule: 'shield', modularConfig: modCfg('aegis_shield', 'squad_focus', 'mid_kiter', 'pulse_missile', 350), hpScale: 1.0 },
      { name: 'AI工廠電戰-B', chassisId: 'hover', primaryWeapon: 'mg', secondaryWeapon: 'mortar', auxModule: 'ecm', modularConfig: modCfg('heat_guard', 'ecm_jammer', 'flank_skirmisher', 'mortar_barrage', 380), hpScale: 1.0 },
      { name: 'AI工廠鐵蜘蛛', chassisId: 'quad', primaryWeapon: 'plasma', secondaryWeapon: 'emp', auxModule: 'cooler', modularConfig: modCfg('heat_guard', 'highground_scout', 'artillery_hold', 'plasma_cannon', 430), hpScale: 1.0 }
    ]
  },
  {
    id: 'gany_guard',
    sector: 'ganymede',
    sectorLabel: '蓋尼米德',
    name: '企業親衛隊總部外廳',
    kind: 'fortress',
    x: 915,
    y: 315,
    neighbors: ['gany_mine', 'gany_plant', 'gany_core'],
    income: 480,
    bounty: 1850,
    arenaId: 'ganymede_core',
    intel: '已殺入摩天大樓林立的總部核心廣場！雙高架空橋與量子巨塔林立，請善用高階 4 槽模組迎戰親衛隊。',
    initialOwner: 'enemy',
    initialGarrison: [
      { name: '親衛堡壘', chassisId: 'heavy', primaryWeapon: 'plasma', secondaryWeapon: 'heavy_missile', auxModule: 'shield', armorType: 'reactive', modularConfig: modCfg('aegis_shield', 'squad_focus', 'artillery_hold', 'plasma_cannon', 440), hpScale: 1.02 },
      { name: '親衛狙擊蜘蛛', chassisId: 'quad', primaryWeapon: 'laser', secondaryWeapon: 'emp', auxModule: 'shield', modularConfig: modCfg('aegis_shield', 'highground_scout', 'sniper_standoff', 'sniper_laser', 500), hpScale: 1.0 },
      { name: '親衛電戰獵犬', chassisId: 'hover', primaryWeapon: 'mg', secondaryWeapon: 'heavy_missile', auxModule: 'ecm', modularConfig: modCfg('missile_dodge', 'ecm_jammer', 'flank_skirmisher', 'pulse_missile', 340), hpScale: 1.0 }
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
    arenaId: 'ganymede_core',
    intel: '最終決戰！在 5.2 倍面積的企業總部摩天建築核心廣場，擊破「赤紅死神」三王牌小隊即可統一木星衛星群！',
    initialOwner: 'enemy',
    initialGarrison: [
      { name: '赤紅死神 (BOSS)', chassisId: 'balanced', primaryWeapon: 'plasma', secondaryWeapon: 'heavy_missile', auxModule: 'shield', armorType: 'composite', modularConfig: modCfg('aegis_shield', 'squad_focus', 'mid_kiter', 'plasma_cannon', 370), hpScale: 1.15 },
      { name: '蒼穹獵犬 (ACE)', chassisId: 'hover', primaryWeapon: 'mg', secondaryWeapon: 'emp', auxModule: 'ecm', armorType: 'composite', modularConfig: modCfg('missile_dodge', 'ecm_jammer', 'flank_skirmisher', 'emp_disrupt', 340), hpScale: 1.08 },
      { name: '鋼鐵堡壘 (ACE)', chassisId: 'heavy', primaryWeapon: 'laser', secondaryWeapon: 'heavy_missile', auxModule: 'shield', armorType: 'reactive', modularConfig: modCfg('aegis_shield', 'highground_scout', 'artillery_hold', 'sniper_laser', 470), hpScale: 1.08 }
    ]
  }
];

const JUPITER_NODE_MAP = Object.fromEntries(JUPITER_NODES.map((n) => [n.id, n]));
