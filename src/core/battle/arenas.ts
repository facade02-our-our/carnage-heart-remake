import type { ArenaDef } from '../types.ts';

export const ARENA_CATALOG: Record<string, ArenaDef> = {
  europa_icefield: {
    id: 'europa_icefield',
    name: '歐羅巴・冰原測試場',
    biome: 'europa',
    width: 800,
    height: 500,
    hills: [
      { x: 250, y: 115, radiusX: 165, radiusY: 115, height: 13 },
      { x: 550, y: 385, radiusX: 165, radiusY: 115, height: 13 },
      { x: 400, y: 250, radiusX: 135, radiusY: 100, height: -4 }
    ],
    obstacles: [
      { x: 365, y: 80, w: 70, h: 65, low: true },
      { x: 365, y: 355, w: 70, h: 65, low: true }
    ],
    playerSpawns: [
      { x: 115, y: 250, angle: 0 },
      { x: 115, y: 140, angle: 0 },
      { x: 115, y: 360, angle: 0 }
    ],
    enemySpawns: [
      { x: 685, y: 250, angle: Math.PI },
      { x: 685, y: 140, angle: Math.PI },
      { x: 685, y: 360, angle: Math.PI }
    ]
  },
  europa_depot: {
    id: 'europa_depot',
    name: '歐羅巴・補給轉運站',
    biome: 'europa',
    width: 800,
    height: 500,
    hills: [
      { x: 530, y: 110, radiusX: 175, radiusY: 120, height: 22 },
      { x: 270, y: 390, radiusX: 175, radiusY: 120, height: 22 },
      { x: 400, y: 250, radiusX: 145, radiusY: 105, height: -5 }
    ],
    obstacles: [
      { x: 265, y: 115, w: 54, h: 105, low: false },
      { x: 481, y: 280, w: 54, h: 105, low: false },
      { x: 372, y: 225, w: 56, h: 50, low: true }
    ],
    playerSpawns: [
      { x: 110, y: 250, angle: 0 },
      { x: 110, y: 130, angle: 0 },
      { x: 110, y: 370, angle: 0 }
    ],
    enemySpawns: [
      { x: 690, y: 250, angle: Math.PI },
      { x: 690, y: 130, angle: Math.PI },
      { x: 690, y: 370, angle: Math.PI }
    ]
  },
  io_foundry: {
    id: 'io_foundry',
    name: '艾歐・火山重工熔爐',
    biome: 'io',
    width: 800,
    height: 500,
    hills: [
      { x: 400, y: 250, radiusX: 175, radiusY: 130, height: 26 },
      { x: 175, y: 120, radiusX: 135, radiusY: 105, height: -5 },
      { x: 625, y: 380, radiusX: 135, radiusY: 105, height: -5 },
      { x: 620, y: 115, radiusX: 145, radiusY: 100, height: 15 },
      { x: 180, y: 385, radiusX: 145, radiusY: 100, height: 15 }
    ],
    obstacles: [
      { x: 220, y: 105, w: 60, h: 60, low: false },
      { x: 520, y: 105, w: 60, h: 60, low: false },
      { x: 220, y: 335, w: 60, h: 60, low: false },
      { x: 520, y: 335, w: 60, h: 60, low: false },
      { x: 365, y: 215, w: 70, h: 70, low: true }
    ],
    playerSpawns: [
      { x: 105, y: 250, angle: 0 },
      { x: 105, y: 135, angle: 0 },
      { x: 105, y: 365, angle: 0 }
    ],
    enemySpawns: [
      { x: 695, y: 250, angle: Math.PI },
      { x: 695, y: 135, angle: Math.PI },
      { x: 695, y: 365, angle: Math.PI }
    ]
  },
  ganymede_citadel: {
    id: 'ganymede_citadel',
    name: '蓋尼米德・企業總部要塞',
    biome: 'ganymede',
    width: 800,
    height: 500,
    hills: [
      { x: 400, y: 92, radiusX: 210, radiusY: 95, height: 25 },
      { x: 400, y: 408, radiusX: 210, radiusY: 95, height: 25 },
      { x: 400, y: 250, radiusX: 130, radiusY: 85, height: 12 },
      { x: 170, y: 250, radiusX: 115, radiusY: 115, height: -4 },
      { x: 630, y: 250, radiusX: 115, radiusY: 115, height: -4 }
    ],
    obstacles: [
      { x: 260, y: 140, w: 58, h: 70, low: false },
      { x: 482, y: 290, w: 58, h: 70, low: false },
      { x: 482, y: 115, w: 48, h: 52, low: true },
      { x: 270, y: 333, w: 48, h: 52, low: true },
      { x: 380, y: 210, w: 40, h: 80, low: false }
    ],
    playerSpawns: [
      { x: 105, y: 250, angle: 0 },
      { x: 105, y: 125, angle: 0 },
      { x: 105, y: 375, angle: 0 }
    ],
    enemySpawns: [
      { x: 695, y: 250, angle: Math.PI },
      { x: 695, y: 125, angle: Math.PI },
      { x: 695, y: 375, angle: Math.PI }
    ]
  }
};
