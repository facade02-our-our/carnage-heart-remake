import {
  CPU_SPECS,
  type ChipCell,
  type ChipGrid,
  type ChipParams,
  type ChipProgram,
  type ChipType,
  type CpuTier,
  type Dir
} from '../types.ts';
import { CHIP_CATALOG } from './catalog.ts';

export function createEmptyGrid(width: number, height: number): ChipGrid {
  const grid: ChipGrid = Array.from({ length: height }, () => Array<ChipCell | null>(width).fill(null));
  grid[0][0] = { type: 'START', outDir: 'R', params: {} };
  return grid;
}

export function createEmptyProgram(id: string, name: string, cpuTier: CpuTier): ChipProgram {
  const spec = CPU_SPECS[cpuTier];
  return {
    id,
    name,
    cpuTier,
    mainGrid: createEmptyGrid(spec.width, spec.height),
    subA: spec.subCount >= 1 ? createEmptyGrid(spec.subWidth, spec.subHeight) : undefined,
    subB: spec.subCount >= 2 ? createEmptyGrid(spec.subWidth, spec.subHeight) : undefined,
    updatedAt: Date.now()
  };
}

export function cellSpec(
  type: ChipType,
  params?: ChipParams,
  dirs?: { o?: Dir; t?: Dir; f?: Dir }
): ChipCell {
  const def = CHIP_CATALOG[type];
  const mergedParams: ChipParams = { ...def.defaultParams(), ...(params || {}) };
  if (def.branch) {
    return {
      type,
      params: mergedParams,
      trueDir: dirs?.t ?? 'R',
      falseDir: dirs?.f ?? 'D'
    };
  }
  return {
    type,
    params: mergedParams,
    outDir: dirs?.o ?? 'NONE'
  };
}

export type PresetId =
  | 'basic_tracker'
  | 'standard_kiter'
  | 'advanced_squad_ace'
  | 'shotgun_rusher'
  | 'heavy_artillery';

export function buildPresetProgram(presetId: PresetId): ChipProgram {
  if (presetId === 'basic_tracker') {
    // Fits cleanly on Basic CPU (8x6) — great low-cost mass-production AI!
    const prog = createEmptyProgram('preset_basic_tracker', '量產入門：追蹤射擊 (8×6)', 'basic');
    const g = prog.mainGrid;
    g[0][0] = cellSpec('START', {}, { o: 'R' });
    g[0][1] = cellSpec('SCAN_WALL', { dir: 'front', range: 60 }, { t: 'D', f: 'R' });
    g[1][1] = cellSpec('TURN', { mode: 'right' }, { o: 'D' });
    g[2][1] = cellSpec('MOVE_FWD', { dir: 'fwd' }, { o: 'NONE' });
    g[0][2] = cellSpec('TURN', { mode: 'aim' }, { o: 'R' });
    g[0][3] = cellSpec('SCAN_DIST', { op: 'gt', dist: 190 }, { t: 'D', f: 'R' });
    g[1][3] = cellSpec('MOVE_FWD', { dir: 'fwd' }, { o: 'R' });
    g[0][4] = cellSpec('MOVE_STRAFE', { side: 'left' }, { o: 'D' });
    g[1][4] = cellSpec('SELF_STAT', { stat: 'heat', op: 'gt', val: 78 }, { t: 'D', f: 'R' });
    g[2][4] = cellSpec('COOL_VENT', {}, { o: 'NONE' });
    g[1][5] = cellSpec('SCAN_ANGLE', { zone: 'front' }, { t: 'R', f: 'NONE' });
    g[1][6] = cellSpec('FIRE_MG', {}, { o: 'NONE' });
    return prog;
  }

  if (presetId === 'standard_kiter') {
    // Uses Standard CPU (10x8 + SubA)! SubA handles anti-missile dodge & wall avoidance cleanly.
    const prog = createEmptyProgram('preset_standard_kiter', '標準戰術：副程式避險＋中距風箏', 'standard');
    const g = prog.mainGrid;
    const subA = prog.subA!;

    // SubA (6x6): Defensive routine (Incoming missile boost + Wall strafe + Aim)
    subA[0][0] = cellSpec('START', {}, { o: 'R' });
    subA[0][1] = cellSpec('SCAN_THREAT', { range: 135 }, { t: 'D', f: 'R' });
    subA[1][1] = cellSpec('BOOST', { dir: 'right' }, { o: 'R' });
    subA[0][2] = cellSpec('SCAN_WALL', { dir: 'front', range: 64 }, { t: 'D', f: 'R' });
    subA[1][2] = cellSpec('MOVE_STRAFE', { side: 'right' }, { o: 'R' });
    subA[0][3] = cellSpec('TURN', { mode: 'aim' }, { o: 'NONE' });
    subA[1][3] = cellSpec('TURN', { mode: 'aim' }, { o: 'NONE' });

    // Main (10x8): Call SubA -> Distance band -> Heat cooling -> Missile/MG
    g[0][0] = cellSpec('START', {}, { o: 'R' });
    g[0][1] = cellSpec('CALL_SUB', { sub: 'subA' }, { o: 'R' });
    g[0][2] = cellSpec('CHECK_LOS', {}, { t: 'R', f: 'D' });
    g[1][2] = cellSpec('MOVE_STRAFE', { side: 'left' }, { o: 'NONE' });

    g[0][3] = cellSpec('SCAN_DIST', { op: 'lt', dist: 145 }, { t: 'D', f: 'R' });
    g[1][3] = cellSpec('MOVE_FWD', { dir: 'back' }, { o: 'D' });
    g[2][3] = cellSpec('WIRE', {}, { o: 'R' });

    g[0][4] = cellSpec('SCAN_DIST', { op: 'gt', dist: 255 }, { t: 'R', f: 'D' });
    g[0][5] = cellSpec('MOVE_FWD', { dir: 'fwd' }, { o: 'D' });
    g[1][5] = cellSpec('WIRE', {}, { o: 'D' });
    g[1][4] = cellSpec('MOVE_STRAFE', { side: 'left' }, { o: 'D' });
    g[2][4] = cellSpec('WIRE', {}, { o: 'R' });

    g[2][5] = cellSpec('SELF_STAT', { stat: 'heat', op: 'gt', val: 76 }, { t: 'D', f: 'R' });
    g[3][5] = cellSpec('COOL_VENT', {}, { o: 'NONE' });
    g[2][6] = cellSpec('SCAN_ANGLE', { zone: 'front' }, { t: 'R', f: 'NONE' });
    g[2][7] = cellSpec('COUNTER', { target: 4 }, { t: 'D', f: 'R' });
    g[2][8] = cellSpec('FIRE_MG', {}, { o: 'NONE' });
    g[3][7] = cellSpec('FIRE_MISSILE', {}, { o: 'R' });
    g[3][8] = cellSpec('WIRE', {}, { o: 'U' });
    prog.annotations = [
      { id: 'an_k1', board: 'main', x: 0, y: 0, w: 3, h: 2, label: '避險與查視線', color: 'blue' },
      { id: 'an_k2', board: 'main', x: 3, y: 0, w: 3, h: 3, label: '距離風箏控制', color: 'green' },
      { id: 'an_k3', board: 'main', x: 5, y: 2, w: 4, h: 2, label: '控溫與武裝輸出', color: 'red' },
      { id: 'an_ka', board: 'subA', x: 1, y: 0, w: 3, h: 2, label: '閃彈＋避牆防禦模組', color: 'amber' }
    ];
    return prog;
  }

  if (presetId === 'shotgun_rusher') {
    // High-aggression light bipedal jumper + shotgun + MG
    const prog = createEmptyProgram('preset_shotgun_rusher', '近戰突擊：越障跳躍散彈機', 'standard');
    const g = prog.mainGrid;
    const subA = prog.subA!;

    subA[0][0] = cellSpec('START', {}, { o: 'R' });
    subA[0][1] = cellSpec('SCAN_THREAT', { range: 130 }, { t: 'D', f: 'R' });
    subA[1][1] = cellSpec('BOOST', { dir: 'left' }, { o: 'NONE' });
    subA[0][2] = cellSpec('SCAN_WALL', { dir: 'front', range: 60 }, { t: 'D', f: 'NONE' });
    subA[1][2] = cellSpec('JUMP_JET', { dir: 'fwd' }, { o: 'R' });
    subA[1][3] = cellSpec('MOVE_STRAFE', { side: 'right' }, { o: 'NONE' });

    g[0][0] = cellSpec('START', {}, { o: 'R' });
    g[0][1] = cellSpec('TARGET_LOCK', { policy: 'lowest_hp' }, { o: 'R' });
    g[0][2] = cellSpec('CALL_SUB', { sub: 'subA' }, { o: 'R' });
    g[0][3] = cellSpec('TURN', { mode: 'aim' }, { o: 'R' });
    g[0][4] = cellSpec('SCAN_DIST', { op: 'gt', dist: 120 }, { t: 'D', f: 'R' });
    g[1][4] = cellSpec('MOVE_FWD', { dir: 'fwd' }, { o: 'R' });
    g[0][5] = cellSpec('MOVE_STRAFE', { side: 'left' }, { o: 'D' });
    g[1][5] = cellSpec('SELF_STAT', { stat: 'heat', op: 'gt', val: 82 }, { t: 'D', f: 'R' });
    g[2][5] = cellSpec('COOL_VENT', {}, { o: 'NONE' });
    g[1][6] = cellSpec('SCAN_ANGLE', { zone: 'front' }, { t: 'R', f: 'NONE' });
    g[1][7] = cellSpec('SCAN_DIST', { op: 'lt', dist: 165 }, { t: 'D', f: 'R' });
    g[2][7] = cellSpec('FIRE_SHOTGUN', {}, { o: 'R' });
    g[2][8] = cellSpec('WIRE', {}, { o: 'U' });
    g[1][8] = cellSpec('FIRE_MG', {}, { o: 'NONE' });
    return prog;
  }

  if (presetId === 'heavy_artillery') {
    // Heavy plasma + missile suppression with active heat venting
    const prog = createEmptyProgram('preset_heavy_artillery', '重裝壓制：電漿飛彈齊射陣', 'standard');
    const g = prog.mainGrid;
    const subA = prog.subA!;
    subA[0][0] = cellSpec('START', {}, { o: 'R' });
    subA[0][1] = cellSpec('SCAN_WALL', { dir: 'front', range: 65 }, { t: 'D', f: 'NONE' });
    subA[1][1] = cellSpec('MOVE_STRAFE', { side: 'right' }, { o: 'NONE' });

    g[0][0] = cellSpec('START', {}, { o: 'R' });
    g[0][1] = cellSpec('TARGET_LOCK', { policy: 'heavy_first' }, { o: 'R' });
    g[0][2] = cellSpec('CALL_SUB', { sub: 'subA' }, { o: 'R' });
    g[0][3] = cellSpec('TURN', { mode: 'aim' }, { o: 'R' });
    g[0][4] = cellSpec('SCAN_DIST', { op: 'gt', dist: 270 }, { t: 'D', f: 'R' });
    g[1][4] = cellSpec('MOVE_FWD', { dir: 'fwd' }, { o: 'R' });
    g[0][5] = cellSpec('MOVE_STRAFE', { side: 'right' }, { o: 'D' });
    g[1][5] = cellSpec('SELF_STAT', { stat: 'heat', op: 'gt', val: 72 }, { t: 'D', f: 'R' });
    g[2][5] = cellSpec('COOL_VENT', {}, { o: 'NONE' });
    g[1][6] = cellSpec('SCAN_ANGLE', { zone: 'front' }, { t: 'R', f: 'NONE' });
    g[1][7] = cellSpec('COUNTER', { target: 3 }, { t: 'D', f: 'R' });
    g[2][7] = cellSpec('FIRE_MISSILE', {}, { o: 'R' });
    g[2][8] = cellSpec('WIRE', {}, { o: 'U' });
    g[1][8] = cellSpec('FIRE_PLASMA', {}, { o: 'R' });
    g[1][9] = cellSpec('FIRE_MG', {}, { o: 'NONE' });
    return prog;
  }

  // Advanced CPU (12x10 + SubA + SubB): Full 3v3 Squad Ace with Flags, Subroutines & Focus Fire!
  const prog = createEmptyProgram('preset_advanced_ace', '王牌旗艦：3v3 雙副程式集火 AI', 'advanced');
  const g = prog.mainGrid;
  const subA = prog.subA!;
  const subB = prog.subB!;

  // SubA: Survival & Evasion (Incoming threat boost + Ally spacing + Wall avoidance)
  subA[0][0] = cellSpec('START', {}, { o: 'R' });
  subA[0][1] = cellSpec('SCAN_THREAT', { range: 145 }, { t: 'D', f: 'R' });
  subA[1][1] = cellSpec('BOOST', { dir: 'right' }, { o: 'NONE' });
  subA[0][2] = cellSpec('SCAN_ALLY', { op: 'lt', dist: 72 }, { t: 'D', f: 'R' });
  subA[1][2] = cellSpec('MOVE_STRAFE', { side: 'right' }, { o: 'NONE' });
  subA[0][3] = cellSpec('SCAN_WALL', { dir: 'front', range: 64 }, { t: 'D', f: 'NONE' });
  subA[1][3] = cellSpec('MOVE_STRAFE', { side: 'left' }, { o: 'NONE' });

  // SubB: Weapon Suite (Active cooling + LOS + Aim + Missile/Plasma/MG cascade)
  subB[0][0] = cellSpec('START', {}, { o: 'R' });
  subB[0][1] = cellSpec('SELF_STAT', { stat: 'heat', op: 'gt', val: 76 }, { t: 'D', f: 'R' });
  subB[1][1] = cellSpec('COOL_VENT', {}, { o: 'NONE' });
  subB[0][2] = cellSpec('CHECK_LOS', {}, { t: 'R', f: 'NONE' });
  subB[0][3] = cellSpec('SCAN_ANGLE', { zone: 'front' }, { t: 'R', f: 'NONE' });
  subB[0][4] = cellSpec('COUNTER', { target: 3 }, { t: 'D', f: 'R' });
  subB[1][4] = cellSpec('FIRE_MISSILE', {}, { o: 'R' });
  subB[1][5] = cellSpec('FIRE_PLASMA', {}, { o: 'U' });
  subB[0][5] = cellSpec('FIRE_MG', {}, { o: 'NONE' });

  // Main (12x10): Focus lowest HP -> Flag F1 alternating strafe -> Call SubA -> Distance control -> Call SubB
  g[0][0] = cellSpec('START', {}, { o: 'R' });
  g[0][1] = cellSpec('TARGET_LOCK', { policy: 'lowest_hp' }, { o: 'R' });
  g[0][2] = cellSpec('TURN', { mode: 'aim' }, { o: 'R' });
  g[0][3] = cellSpec('COUNTER', { target: 12 }, { t: 'D', f: 'R' });
  g[1][3] = cellSpec('FLAG_SET', { flag: 'F1', op: 'toggle' }, { o: 'R' });
  g[0][4] = cellSpec('WIRE', {}, { o: 'D' });
  g[1][4] = cellSpec('SCAN_DIST', { op: 'gt', dist: 245 }, { t: 'D', f: 'R' });
  g[2][4] = cellSpec('MOVE_FWD', { dir: 'fwd' }, { o: 'D' });
  g[3][4] = cellSpec('WIRE', {}, { o: 'R' });
  g[1][5] = cellSpec('SCAN_DIST', { op: 'lt', dist: 135 }, { t: 'D', f: 'R' });
  g[2][5] = cellSpec('MOVE_FWD', { dir: 'back' }, { o: 'D' });
  g[3][5] = cellSpec('WIRE', {}, { o: 'R' });
  g[3][6] = cellSpec('WIRE', {}, { o: 'R' });
  g[3][7] = cellSpec('WIRE', {}, { o: 'U' });
  g[1][6] = cellSpec('FLAG_CHECK', { flag: 'F1' }, { t: 'R', f: 'D' });
  g[1][7] = cellSpec('MOVE_STRAFE', { side: 'right' }, { o: 'D' });
  g[2][6] = cellSpec('MOVE_STRAFE', { side: 'left' }, { o: 'R' });
  g[2][7] = cellSpec('CALL_SUB', { sub: 'subA' }, { o: 'R' });
  g[2][8] = cellSpec('CALL_SUB', { sub: 'subB' }, { o: 'NONE' });
  prog.annotations = [
    { id: 'an_a1', board: 'main', x: 1, y: 0, w: 3, h: 2, label: '3v3 集火＋旗標節奏', color: 'blue' },
    { id: 'an_a2', board: 'main', x: 4, y: 1, w: 4, h: 3, label: '動態拉距與雙向橫移', color: 'green' },
    { id: 'an_a3', board: 'main', x: 7, y: 2, w: 2, h: 1, label: '呼叫雙副程式', color: 'amber' },
    { id: 'an_sa', board: 'subA', x: 1, y: 0, w: 3, h: 2, label: '閃彈＋隊友防撞＋避牆', color: 'amber' },
    { id: 'an_sb', board: 'subB', x: 1, y: 0, w: 5, h: 2, label: '強制排熱＋全武裝連射', color: 'red' }
  ];

  return prog;
}
