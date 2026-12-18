const CPU_SPECS = {
  basic: {
    tier: 'basic',
    label: '入門型 CPU (8×6 · 2槽模組)',
    width: 8,
    height: 6,
    subCount: 0,
    subWidth: 6,
    subHeight: 6,
    maxExtraSlots: 0,
    cost: 0
  },
  standard: {
    tier: 'standard',
    label: '標準型 CPU (10×8 + 副A · 3槽模組)',
    width: 10,
    height: 8,
    subCount: 1,
    subWidth: 6,
    subHeight: 6,
    maxExtraSlots: 1,
    cost: 250
  },
  advanced: {
    tier: 'advanced',
    label: '高階型 CPU (12×10 + 副A/B · 全4槽)',
    width: 12,
    height: 10,
    subCount: 2,
    subWidth: 6,
    subHeight: 6,
    maxExtraSlots: 2,
    cost: 600
  }
};

/**
 * V4 Slow / Soft Terrain Zone definitions.
 * Biome-themed soft ground (Cryo-Slush, Sulfur Ash, Concrete Rubble) that slows chassis differently.
 */
const TERRAIN_ZONE_SPECS = {
  slush: {
    id: 'slush',
    name: '融冰泥沼區',
    shortName: '冰泥沼',
    desc: '半融冰砂與鹽水泥漿，雙足易深陷減速，氣墊機可高速掠過。',
    colorHex: '#38bdf8',
    rgb: [56, 155, 208]
  },
  ash: {
    id: 'ash',
    name: '硫磺熔岩泥沼',
    shortName: '硫磺泥',
    desc: '鬆軟火山灰與半凝固熔岩渣，大幅拖慢輕型雙足移動，履帶與氣墊耐受度高。',
    colorHex: '#f59e0b',
    rgb: [168, 96, 36]
  },
  rubble: {
    id: 'rubble',
    name: '戰損碎石瓦礫帶',
    shortName: '碎石帶',
    desc: '崩塌建築的碎石與鋼筋瓦礫堆，雙足機行進受阻，氣墊與重履帶通過性佳。',
    colorHex: '#94a3b8',
    rgb: [122, 114, 102]
  }
};

/**
 * Chassis-specific speed multipliers when traversing slow terrain zones (mud/slush/ash/rubble).
 * Jumping over the zone bypasses ground drag completely!
 */
const CHASSIS_TERRAIN_SLOW_MULT = {
  hover: 0.94,    // 氣墊懸浮掠過：幾乎不受泥沙影響！
  heavy: 0.80,    // 重型履帶：接地寬廣、抓地強，微幅減速
  quad: 0.72,     // 四足機械：多點支撐，中度減速
  balanced: 0.58, // 中型雙足：雙足易陷落，明顯減速（可跳躍脫困）
  light: 0.52     // 輕型雙足：最容易陷落泥沙，大幅減速（靠跳躍/衝刺脫困）
};

/**
 * Compute effective obstacle top altitude above local ground.
 * Tall pillars, ice spires, cooling stacks, and corporate skyscrapers rise up to 170–240m,
 * physically intercepting high-arc mortar shells (apex ~145–175m)!
 */
function getObstacleHeight(ob) {
  if (typeof ob.height === 'number' && ob.height > 0) return ob.height;
  if (ob.tall || ob.blocksMortar) return 195;
  return ob.low ? 18 : 54;
}
