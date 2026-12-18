/**
 * V4 Large-Scale Tactical Arenas (4.37x to 5.15x total area vs V3.1's 800x500).
 * Features biome-accurate architecture, slow/soft terrain zones (slush / ash / rubble),
 * and towering mortar-intercepting structures (ice spires, silos, cooling stacks, skyscrapers, skybridges).
 */
const ARENA_CATALOG = {
  europa_icefield: {
    id: 'europa_icefield',
    name: '歐羅巴・結晶冰原測試場',
    biome: 'europa',
    areaTag: '4.4× 廣域冰原',
    desc: '高聳結晶冰柱可攔截迫擊砲曲射彈道；中央融冰泥沼區會大幅拖慢雙足機體，氣墊機則如履平地！',
    width: 1680,
    height: 1040,
    hills: [
      { x: 460, y: 240, radiusX: 340, radiusY: 230, height: 28 },
      { x: 1220, y: 800, radiusX: 340, radiusY: 230, height: 28 },
      { x: 1200, y: 240, radiusX: 290, radiusY: 200, height: 18 },
      { x: 480, y: 800, radiusX: 290, radiusY: 200, height: 18 },
      { x: 840, y: 520, radiusX: 280, radiusY: 210, height: -5 }
    ],
    terrainZones: [
      { x: 840, y: 520, radiusX: 240, radiusY: 165, kind: 'slush', label: '中央融冰泥沼' },
      { x: 640, y: 210, radiusX: 155, radiusY: 105, kind: 'slush', label: '北側冰泥帶' },
      { x: 1040, y: 830, radiusX: 155, radiusY: 105, kind: 'slush', label: '南側冰泥帶' }
    ],
    obstacles: [
      // Towering translucent Cryo-Spires (block mortar arcs!)
      { x: 620, y: 465, w: 66, h: 66, kind: 'ice_spire', tall: true, blocksMortar: true, height: 220 },
      { x: 994, y: 505, w: 66, h: 66, kind: 'ice_spire', tall: true, blocksMortar: true, height: 225 },
      { x: 810, y: 230, w: 62, h: 62, kind: 'ice_spire', tall: true, blocksMortar: true, height: 205 },
      { x: 810, y: 745, w: 62, h: 62, kind: 'ice_spire', tall: true, blocksMortar: true, height: 205 },
      // Mid-height glacial formations & jumpable ice ridges
      { x: 410, y: 470, w: 84, h: 100, kind: 'rock', low: false, height: 52 },
      { x: 1186, y: 470, w: 84, h: 100, kind: 'rock', low: false, height: 52 },
      { x: 520, y: 710, w: 92, h: 58, kind: 'barrier', low: true, height: 18 },
      { x: 1068, y: 272, w: 92, h: 58, kind: 'barrier', low: true, height: 18 }
    ],
    playerSpawns: [
      { x: 195, y: 520, angle: 0 },
      { x: 185, y: 310, angle: 0 },
      { x: 185, y: 730, angle: 0 }
    ],
    enemySpawns: [
      { x: 1485, y: 520, angle: Math.PI },
      { x: 1495, y: 310, angle: Math.PI },
      { x: 1495, y: 730, angle: Math.PI }
    ]
  },

  europa_depot: {
    id: 'europa_depot',
    name: '歐羅巴・極地補給基地',
    biome: 'europa',
    areaTag: '4.4× 極地工區',
    desc: '高聳低溫燃料儲槽與天車龍門架將攔截高空迫擊砲，廠區外圍遍布鹽冰泥溝與貨櫃掩體！',
    width: 1680,
    height: 1040,
    hills: [
      { x: 1120, y: 230, radiusX: 330, radiusY: 220, height: 32 },
      { x: 560, y: 810, radiusX: 330, radiusY: 220, height: 32 },
      { x: 840, y: 520, radiusX: 260, radiusY: 180, height: -4 }
    ],
    terrainZones: [
      { x: 530, y: 320, radiusX: 185, radiusY: 130, kind: 'slush', label: '西區融冰泥溝' },
      { x: 1150, y: 720, radiusX: 185, radiusY: 130, kind: 'slush', label: '東區融冰泥溝' }
    ],
    obstacles: [
      // Tall Cryo Fuel Silo Towers (block mortar arcs!)
      { x: 565, y: 455, w: 78, h: 78, kind: 'silo', tall: true, blocksMortar: true, height: 210 },
      { x: 1037, y: 505, w: 78, h: 78, kind: 'silo', tall: true, blocksMortar: true, height: 210 },
      { x: 798, y: 170, w: 84, h: 84, kind: 'silo', tall: true, blocksMortar: true, height: 195 },
      { x: 798, y: 785, w: 84, h: 84, kind: 'silo', tall: true, blocksMortar: true, height: 195 },
      // Overhead Gantry Crane Arch (walkable underpass, blocks mortars above!)
      { x: 760, y: 410, w: 160, h: 220, kind: 'skybridge', underpassZ: 58, blocksMortar: true, height: 122 },
      // Cargo containers & low barriers
      { x: 375, y: 260, w: 120, h: 58, kind: 'container', low: false, height: 46 },
      { x: 1185, y: 722, w: 120, h: 58, kind: 'container', low: false, height: 46 },
      { x: 420, y: 690, w: 96, h: 54, kind: 'barrier', low: true, height: 18 },
      { x: 1164, y: 296, w: 96, h: 54, kind: 'barrier', low: true, height: 18 }
    ],
    playerSpawns: [
      { x: 185, y: 520, angle: 0 },
      { x: 185, y: 280, angle: 0 },
      { x: 185, y: 760, angle: 0 }
    ],
    enemySpawns: [
      { x: 1495, y: 520, angle: Math.PI },
      { x: 1495, y: 280, angle: Math.PI },
      { x: 1495, y: 760, angle: Math.PI }
    ]
  },

  io_foundry: {
    id: 'io_foundry',
    name: '艾歐・火山重工熔爐',
    biome: 'io',
    areaTag: '4.8× 火山工業',
    desc: '中央高地環繞四座高聳冷卻煙囪，谷底覆蓋深厚硫磺火山灰泥沼，搶佔高地與繞柱射擊是致勝關鍵！',
    width: 1760,
    height: 1080,
    hills: [
      { x: 880, y: 540, radiusX: 350, radiusY: 245, height: 38 },
      { x: 380, y: 230, radiusX: 280, radiusY: 195, height: 20 },
      { x: 1380, y: 850, radiusX: 280, radiusY: 195, height: 20 },
      { x: 1380, y: 230, radiusX: 260, radiusY: 185, height: -5 },
      { x: 380, y: 850, radiusX: 260, radiusY: 185, height: -5 }
    ],
    terrainZones: [
      { x: 440, y: 810, radiusX: 220, radiusY: 145, kind: 'ash', label: '西南硫磺灰泥沼' },
      { x: 1320, y: 270, radiusX: 220, radiusY: 145, kind: 'ash', label: '東北硫磺灰泥沼' },
      { x: 880, y: 175, radiusX: 200, radiusY: 105, kind: 'ash', label: '北側熔岩礦渣帶' },
      { x: 880, y: 905, radiusX: 200, radiusY: 105, kind: 'ash', label: '南側熔岩礦渣帶' }
    ],
    obstacles: [
      // 4 Tall Refinery Cooling Stacks (intercept mortar arcs!)
      { x: 540, y: 280, w: 80, h: 80, kind: 'cooling_stack', tall: true, blocksMortar: true, height: 230 },
      { x: 1140, y: 280, w: 80, h: 80, kind: 'cooling_stack', tall: true, blocksMortar: true, height: 230 },
      { x: 540, y: 720, w: 80, h: 80, kind: 'cooling_stack', tall: true, blocksMortar: true, height: 230 },
      { x: 1140, y: 720, w: 80, h: 80, kind: 'cooling_stack', tall: true, blocksMortar: true, height: 230 },
      // Central blast furnace & industrial bunkers
      { x: 825, y: 485, w: 110, h: 110, kind: 'bunker', low: false, height: 54 },
      { x: 420, y: 495, w: 72, h: 90, kind: 'barrier', low: true, height: 18 },
      { x: 1268, y: 495, w: 72, h: 90, kind: 'barrier', low: true, height: 18 }
    ],
    playerSpawns: [
      { x: 190, y: 540, angle: 0 },
      { x: 190, y: 290, angle: 0 },
      { x: 190, y: 790, angle: 0 }
    ],
    enemySpawns: [
      { x: 1570, y: 540, angle: Math.PI },
      { x: 1570, y: 290, angle: Math.PI },
      { x: 1570, y: 790, angle: Math.PI }
    ]
  },

  io_fortress: {
    id: 'io_fortress',
    name: '艾歐・黑曜石火山要塞',
    biome: 'io',
    areaTag: '4.8× 火山要塞',
    desc: '建於玄武岩火山脊上的重裝要塞！雙巨型地熱反應塔與裝甲碉堡交錯，中線熔岩礦渣濠溝極考驗履帶與氣墊配置。',
    width: 1760,
    height: 1080,
    hills: [
      { x: 880, y: 220, radiusX: 400, radiusY: 190, height: 36 },
      { x: 880, y: 860, radiusX: 400, radiusY: 190, height: 36 },
      { x: 880, y: 540, radiusX: 250, radiusY: 165, height: -5 },
      { x: 1420, y: 540, radiusX: 240, radiusY: 280, height: 24 }
    ],
    terrainZones: [
      { x: 880, y: 540, radiusX: 210, radiusY: 220, kind: 'ash', label: '中央熔岩礦渣壕溝' },
      { x: 520, y: 540, radiusX: 130, radiusY: 150, kind: 'ash', label: '西側火山灰帶' }
    ],
    obstacles: [
      // Twin massive Geothermal Reactor Stacks + Pipe Gantry
      { x: 675, y: 300, w: 94, h: 94, kind: 'cooling_stack', tall: true, blocksMortar: true, height: 245 },
      { x: 991, y: 686, w: 94, h: 94, kind: 'cooling_stack', tall: true, blocksMortar: true, height: 245 },
      { x: 1080, y: 260, w: 115, h: 80, kind: 'bunker', low: false, height: 56 },
      { x: 565, y: 740, w: 115, h: 80, kind: 'bunker', low: false, height: 56 },
      { x: 785, y: 445, w: 190, h: 190, kind: 'skybridge', underpassZ: 58, blocksMortar: true, height: 124 },
      { x: 410, y: 320, w: 80, h: 72, kind: 'barrier', low: true, height: 18 },
      { x: 1270, y: 688, w: 80, h: 72, kind: 'barrier', low: true, height: 18 }
    ],
    playerSpawns: [
      { x: 190, y: 540, angle: 0 },
      { x: 190, y: 270, angle: 0 },
      { x: 190, y: 810, angle: 0 }
    ],
    enemySpawns: [
      { x: 1570, y: 540, angle: Math.PI },
      { x: 1570, y: 270, angle: Math.PI },
      { x: 1570, y: 810, angle: Math.PI }
    ]
  },

  ganymede_citadel: {
    id: 'ganymede_citadel',
    name: '蓋尼米德・企業外環防禦城區',
    biome: 'ganymede',
    areaTag: '4.8× 企業城區',
    desc: '多棟企業實驗大樓、防空干擾塔與高架通廊交織成現代化都市戰場；戰損碎石帶會減緩雙足機衝鋒速度！',
    width: 1760,
    height: 1080,
    hills: [
      { x: 880, y: 175, radiusX: 460, radiusY: 165, height: 22 },
      { x: 880, y: 905, radiusX: 460, radiusY: 165, height: 22 },
      { x: 880, y: 540, radiusX: 290, radiusY: 170, height: 10 }
    ],
    terrainZones: [
      { x: 640, y: 540, radiusX: 165, radiusY: 140, kind: 'rubble', label: '西廣場碎石瓦礫帶' },
      { x: 1120, y: 540, radiusX: 165, radiusY: 140, kind: 'rubble', label: '東廣場碎石瓦礫帶' }
    ],
    obstacles: [
      // Corporate Facility Buildings & Defense Pylons (block mortar arcs!)
      { x: 470, y: 225, w: 120, h: 120, kind: 'building', tall: true, blocksMortar: true, height: 195 },
      { x: 1170, y: 735, w: 120, h: 120, kind: 'building', tall: true, blocksMortar: true, height: 195 },
      { x: 1170, y: 225, w: 110, h: 110, kind: 'building', tall: true, blocksMortar: true, height: 180 },
      { x: 470, y: 745, w: 110, h: 110, kind: 'building', tall: true, blocksMortar: true, height: 180 },
      // Orbital Defense Pylons along the center avenue
      { x: 848, y: 255, w: 64, h: 64, kind: 'pylon', tall: true, blocksMortar: true, height: 225 },
      { x: 848, y: 760, w: 64, h: 64, kind: 'pylon', tall: true, blocksMortar: true, height: 225 },
      // Central Elevated Skybridge
      { x: 785, y: 455, w: 190, h: 170, kind: 'skybridge', underpassZ: 58, blocksMortar: true, height: 118 },
      // Tactical street barriers
      { x: 650, y: 350, w: 86, h: 44, kind: 'barrier', low: true, height: 18 },
      { x: 1024, y: 686, w: 86, h: 44, kind: 'barrier', low: true, height: 18 }
    ],
    playerSpawns: [
      { x: 190, y: 540, angle: 0 },
      { x: 190, y: 260, angle: 0 },
      { x: 190, y: 820, angle: 0 }
    ],
    enemySpawns: [
      { x: 1570, y: 540, angle: Math.PI },
      { x: 1570, y: 260, angle: Math.PI },
      { x: 1570, y: 820, angle: Math.PI }
    ]
  },

  ganymede_core: {
    id: 'ganymede_core',
    name: '蓋尼米德・企業總部核心廣場',
    biome: 'ganymede_core',
    areaTag: '5.2× 總部摩天建築群',
    desc: '最終決戰舞台！高聳企業摩天大樓、中央量子核心巨塔與雙高架空橋林立，迫擊砲極易遭大樓攔截，必須靈活運用巷戰包抄與團隊集火！',
    width: 1840,
    height: 1120,
    hills: [
      // Clean stepped architectural corporate plaza (subtle elevation, crisp urban feel!)
      { x: 920, y: 560, radiusX: 440, radiusY: 310, height: 12 },
      { x: 920, y: 120, radiusX: 520, radiusY: 140, height: 18 },
      { x: 920, y: 1000, radiusX: 520, radiusY: 140, height: 18 }
    ],
    terrainZones: [
      { x: 620, y: 310, radiusX: 165, radiusY: 120, kind: 'rubble', label: '北翼炮火碎石帶' },
      { x: 1220, y: 810, radiusX: 165, radiusY: 120, kind: 'rubble', label: '南翼炮火碎石帶' },
      { x: 920, y: 860, radiusX: 170, radiusY: 100, kind: 'rubble', label: '南大道崩塌瓦礫' }
    ],
    obstacles: [
      // Central Quantum Corporate HQ Spire (towering centerpiece!)
      { x: 860, y: 500, w: 120, h: 120, kind: 'hq_core', tall: true, blocksMortar: true, height: 275 },
      // 4 Towering Illuminated Corporate Skyscrapers
      { x: 470, y: 180, w: 140, h: 140, kind: 'skyscraper', tall: true, blocksMortar: true, height: 255 },
      { x: 1230, y: 180, w: 140, h: 140, kind: 'skyscraper', tall: true, blocksMortar: true, height: 255 },
      { x: 470, y: 800, w: 140, h: 140, kind: 'skyscraper', tall: true, blocksMortar: true, height: 255 },
      { x: 1230, y: 800, w: 140, h: 140, kind: 'skyscraper', tall: true, blocksMortar: true, height: 255 },
      // 2 Flanking Corporate Annex Buildings
      { x: 868, y: 165, w: 104, h: 96, kind: 'building', tall: true, blocksMortar: true, height: 195 },
      { x: 868, y: 859, w: 104, h: 96, kind: 'building', tall: true, blocksMortar: true, height: 195 },
      // Twin Elevated Corporate Skybridges (mechs battle underneath while bridge blocks mortar arcs!)
      { x: 560, y: 470, w: 160, h: 180, kind: 'skybridge', underpassZ: 60, blocksMortar: true, height: 124 },
      { x: 1120, y: 470, w: 160, h: 180, kind: 'skybridge', underpassZ: 60, blocksMortar: true, height: 124 },
      // Security perimeter low walls (jumpable!)
      { x: 380, y: 515, w: 56, h: 90, kind: 'barrier', low: true, height: 18 },
      { x: 1404, y: 515, w: 56, h: 90, kind: 'barrier', low: true, height: 18 }
    ],
    playerSpawns: [
      { x: 195, y: 560, angle: 0 },
      { x: 195, y: 290, angle: 0 },
      { x: 195, y: 830, angle: 0 }
    ],
    enemySpawns: [
      { x: 1645, y: 560, angle: Math.PI },
      { x: 1645, y: 290, angle: Math.PI },
      { x: 1645, y: 830, angle: Math.PI }
    ]
  }
};
