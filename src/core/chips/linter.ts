import { CHASSIS_CATALOG } from '../battle/chassis.ts';
import {
  CPU_SPECS,
  type AuxModuleId,
  type BoardId,
  type ChassisId,
  type ChipGrid,
  type ChipProgram,
  type Dir,
  type LintIssue,
  type PrimaryWeaponId,
  type SecondaryWeaponId
} from '../types.ts';
import { CHIP_CATALOG, DIRS } from './catalog.ts';

export interface LintHardwareContext {
  chassisId?: ChassisId;
  primaryWeapon?: PrimaryWeaponId;
  secondaryWeapon?: SecondaryWeaponId;
  auxModule?: AuxModuleId;
}

function lintSingleBoard(
  board: BoardId,
  grid: ChipGrid,
  program: ChipProgram,
  issues: LintIssue[],
  hardware?: LintHardwareContext
): void {
  const h = grid.length;
  const w = h > 0 ? grid[0].length : 0;
  if (h === 0 || w === 0) return;

  const spec = CPU_SPECS[program.cpuTier];
  const boardName = board === 'main' ? '主盤' : board === 'subA' ? '副程式 A' : '副程式 B';

  if (!grid[0][0] || grid[0][0].type !== 'START') {
    issues.push({
      severity: 'error',
      board,
      x: 0,
      y: 0,
      code: 'MISSING_START',
      message: `${boardName} (0,0) 缺少「起點 (START)」晶片，無法執行。`
    });
    return;
  }

  // BFS from (0,0) to find reachable cells and check outgoing links
  const reachable = new Set<string>();
  const queue: [number, number][] = [[0, 0]];
  reachable.add('0,0');

  while (queue.length > 0) {
    const [x, y] = queue.shift()!;
    const cell = grid[y][x];
    if (!cell) continue;
    const def = CHIP_CATALOG[cell.type];

    // Check optional hardware compatibility warnings
    if (hardware) {
      if (cell.type === 'JUMP_JET' && hardware.chassisId && !CHASSIS_CATALOG[hardware.chassisId].canJump) {
        issues.push({
          severity: 'warning',
          board,
          x,
          y,
          code: 'HARDWARE_MISMATCH',
          message: `${boardName} (${x},${y})「跳躍推進」僅限雙足底盤使用，目前「${CHASSIS_CATALOG[hardware.chassisId].shortName}」無法跳躍。`
        });
      } else if (cell.type === 'TOGGLE_SHIELD' && hardware.auxModule && hardware.auxModule !== 'shield') {
        issues.push({
          severity: 'warning',
          board,
          x,
          y,
          code: 'HARDWARE_MISMATCH',
          message: `${boardName} (${x},${y})「能量護盾」需在輔助模組裝備「神盾能量護盾」才會生效。`
        });
      } else if (cell.type === 'ACTIVATE_ECM' && hardware.auxModule && hardware.auxModule !== 'ecm') {
        issues.push({
          severity: 'warning',
          board,
          x,
          y,
          code: 'HARDWARE_MISMATCH',
          message: `${boardName} (${x},${y})「ECM 干擾場」需在輔助模組裝備「ECM 電子干擾莢艙」才會生效。`
        });
      } else if (cell.type === 'FIRE_EMP' && hardware.secondaryWeapon && hardware.secondaryWeapon !== 'emp') {
        issues.push({
          severity: 'warning',
          board,
          x,
          y,
          code: 'HARDWARE_MISMATCH',
          message: `${boardName} (${x},${y})「EMP 干擾彈」需副武裝掛載「EMP 電磁干擾彈」才可發射。`
        });
      } else if (cell.type === 'FIRE_MORTAR' && hardware.secondaryWeapon && hardware.secondaryWeapon !== 'mortar') {
        issues.push({
          severity: 'warning',
          board,
          x,
          y,
          code: 'HARDWARE_MISMATCH',
          message: `${boardName} (${x},${y})「曲射迫擊砲」需副武裝掛載「曲射迫擊砲」才可發射。`
        });
      } else if (
        cell.type === 'FIRE_MISSILE' &&
        hardware.secondaryWeapon &&
        hardware.secondaryWeapon !== 'missile' &&
        hardware.secondaryWeapon !== 'heavy_missile'
      ) {
        issues.push({
          severity: 'warning',
          board,
          x,
          y,
          code: 'HARDWARE_MISMATCH',
          message: `${boardName} (${x},${y})「追蹤飛彈」需副武裝掛載飛彈莢艙才可發射。`
        });
      }
    }

    // Check invalid subroutine call against CPU tier
    if (cell.type === 'CALL_SUB') {
      const subId = cell.params?.sub === 'subB' ? 'subB' : 'subA';
      if (board !== 'main') {
        issues.push({
          severity: 'warning',
          board,
          x,
          y,
          code: 'INVALID_SUB',
          message: `${boardName} (${x},${y}) 不可在副程式中巢狀呼叫另一組副程式，此指令將被略過。`
        });
      } else if ((subId === 'subA' && spec.subCount < 1) || (subId === 'subB' && spec.subCount < 2)) {
        issues.push({
          severity: 'error',
          board,
          x,
          y,
          code: 'INVALID_SUB',
          message: `${boardName} (${x},${y}) 呼叫了 ${subId === 'subB' ? '副程式 B' : '副程式 A'}，但目前的 ${spec.label} 未開放此子盤。`
        });
      }
    }

    const exits: { label: string; dir: Dir | undefined }[] = def.branch
      ? [
          { label: '是(綠)', dir: cell.trueDir },
          { label: '否(紅)', dir: cell.falseDir }
        ]
      : [{ label: '出口', dir: cell.outDir }];

    for (const ex of exits) {
      if (!ex.dir || ex.dir === 'NONE') continue;
      const nx = x + DIRS[ex.dir].dx;
      const ny = y + DIRS[ex.dir].dy;
      if (nx < 0 || nx >= w || ny < 0 || ny >= h) {
        issues.push({
          severity: 'error',
          board,
          x,
          y,
          code: 'OUT_OF_BOUNDS',
          message: `${boardName} (${x},${y})「${def.name}」的${ex.label}箭頭超出棋盤邊界。`
        });
      } else if (!grid[ny][nx]) {
        issues.push({
          severity: 'warning',
          board,
          x,
          y,
          code: 'EMPTY_TARGET',
          message: `${boardName} (${x},${y})「${def.name}」的${ex.label}箭頭指向空白格 (${nx},${ny})，執行到此會直接中止。`
        });
      } else {
        const key = `${nx},${ny}`;
        if (!reachable.has(key)) {
          reachable.add(key);
          queue.push([nx, ny]);
        }
      }
    }
  }

  // Detect orphan / unreachable chips
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const cell = grid[y][x];
      if (!cell) continue;
      if (!reachable.has(`${x},${y}`)) {
        issues.push({
          severity: 'warning',
          board,
          x,
          y,
          code: 'UNREACHABLE',
          message: `${boardName} (${x},${y})「${CHIP_CATALOG[cell.type].name}」沒有任何路徑連入，永遠不會被執行。`
        });
      }
    }
  }

  // Detect unconditional loop among non-branching chips
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const startCell = grid[y][x];
      if (!startCell || CHIP_CATALOG[startCell.type].branch) continue;
      if (!reachable.has(`${x},${y}`)) continue;
      let cx = x;
      let cy = y;
      const seen = new Set<string>();
      for (let step = 0; step < 30; step++) {
        const key = `${cx},${cy}`;
        if (seen.has(key)) {
          if (cx === x && cy === y) {
            issues.push({
              severity: 'warning',
              board,
              x,
              y,
              code: 'POTENTIAL_LOOP',
              message: `${boardName} (${x},${y}) 附近存在無條件單向迴圈，執行到此處會被系統安全中斷。`
            });
          }
          break;
        }
        seen.add(key);
        const cur = grid[cy]?.[cx];
        if (!cur || CHIP_CATALOG[cur.type].branch) break;
        const d = cur.outDir;
        if (!d || d === 'NONE') break;
        cx += DIRS[d].dx;
        cy += DIRS[d].dy;
      }
    }
  }
}

export function lintChipProgram(program: ChipProgram, hardware?: LintHardwareContext): LintIssue[] {
  const issues: LintIssue[] = [];
  const spec = CPU_SPECS[program.cpuTier];

  lintSingleBoard('main', program.mainGrid, program, issues, hardware);
  if (spec.subCount >= 1 && program.subA) {
    lintSingleBoard('subA', program.subA, program, issues, hardware);
  }
  if (spec.subCount >= 2 && program.subB) {
    lintSingleBoard('subB', program.subB, program, issues, hardware);
  }
  return issues;
}
