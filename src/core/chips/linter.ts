import {
  CPU_SPECS,
  type BoardId,
  type ChipGrid,
  type ChipProgram,
  type Dir,
  type LintIssue
} from '../types.ts';
import { CHIP_CATALOG, DIRS } from './catalog.ts';

function lintSingleBoard(
  board: BoardId,
  grid: ChipGrid,
  program: ChipProgram,
  issues: LintIssue[]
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

export function lintChipProgram(program: ChipProgram): LintIssue[] {
  const issues: LintIssue[] = [];
  const spec = CPU_SPECS[program.cpuTier];

  lintSingleBoard('main', program.mainGrid, program, issues);
  if (spec.subCount >= 1 && program.subA) {
    lintSingleBoard('subA', program.subA, program, issues);
  }
  if (spec.subCount >= 2 && program.subB) {
    lintSingleBoard('subB', program.subB, program, issues);
  }
  return issues;
}
