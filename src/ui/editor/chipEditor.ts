import { ALL_CHIP_TYPES, CHIP_CATALOG, DIRS } from '../../core/chips/catalog.ts';
import { lintChipProgram, type LintHardwareContext } from '../../core/chips/linter.ts';
import { createEmptyGrid } from '../../core/chips/presets.ts';
import {
  CPU_SPECS,
  type BoardAnnotation,
  type BoardId,
  type ChipCategory,
  type ChipCell,
  type ChipGrid,
  type ChipProgram,
  type ChipType,
  type CpuTier,
  type Dir,
  type LintIssue,
  type TraceStep
} from '../../core/types.ts';
import { cloneProgram, convertProgramCpuTier } from '../storage.ts';

export interface ChipEditorCallbacks {
  onProgramChange: (program: ChipProgram) => void;
  onSelectionChange: (cell: ChipCell | null) => void;
}

export class ChipEditorController {
  private readonly root: HTMLElement;
  private readonly cb: ChipEditorCallbacks;
  private program: ChipProgram;
  private activeBoard: BoardId = 'main';
  private selected = { x: 1, y: 0 };
  private paletteFilter: 'all' | ChipCategory = 'all';
  private undoStack: ChipProgram[] = [];
  private redoStack: ChipProgram[] = [];
  private latestTrace: TraceStep[] = [];
  private issues: LintIssue[] = [];
  private hardwareContext?: LintHardwareContext;

  constructor(root: HTMLElement, initialProgram: ChipProgram, cb: ChipEditorCallbacks) {
    this.root = root;
    this.program = cloneProgram(initialProgram);
    this.cb = cb;
    this.issues = lintChipProgram(this.program, this.hardwareContext);
    this.mountSkeleton();
    this.renderAll();
  }

  public setHardwareContext(hw: LintHardwareContext): void {
    this.hardwareContext = hw;
    this.issues = lintChipProgram(this.program, this.hardwareContext);
    this.renderGrid();
    this.renderLintBar();
  }

  public getProgram(): ChipProgram {
    return this.program;
  }

  public getSelectedCell(): ChipCell | null {
    const g = this.getActiveGrid();
    return g[this.selected.y]?.[this.selected.x] ?? null;
  }

  public setProgram(next: ChipProgram, pushHistory = false): void {
    if (pushHistory) this.pushUndo();
    else {
      this.undoStack = [];
      this.redoStack = [];
    }
    this.program = cloneProgram(next);
    const spec = CPU_SPECS[this.program.cpuTier];
    if (this.activeBoard === 'subA' && spec.subCount < 1) this.activeBoard = 'main';
    if (this.activeBoard === 'subB' && spec.subCount < 2) this.activeBoard = 'main';
    this.clampSelection();
    this.issues = lintChipProgram(this.program, this.hardwareContext);
    this.renderAll();
    this.cb.onSelectionChange(this.getSelectedCell());
  }

  public setCpuTier(tier: CpuTier): void {
    if (this.program.cpuTier === tier) return;
    this.pushUndo();
    this.program = convertProgramCpuTier(this.program, tier);
    const spec = CPU_SPECS[tier];
    if (this.activeBoard === 'subA' && spec.subCount < 1) this.activeBoard = 'main';
    if (this.activeBoard === 'subB' && spec.subCount < 2) this.activeBoard = 'main';
    this.clampSelection();
    this.notifyMutation();
  }

  public updateLiveTrace(trace: TraceStep[]): void {
    this.latestTrace = trace;
    this.renderBoardTabs();
    this.renderGrid();
  }

  public undo(): void {
    if (this.undoStack.length === 0) return;
    this.redoStack.push(cloneProgram(this.program));
    this.program = this.undoStack.pop()!;
    this.clampSelection();
    this.notifyMutation(false);
  }

  public redo(): void {
    if (this.redoStack.length === 0) return;
    this.undoStack.push(cloneProgram(this.program));
    this.program = this.redoStack.pop()!;
    this.clampSelection();
    this.notifyMutation(false);
  }

  public deleteSelected(): void {
    if (this.selected.x === 0 && this.selected.y === 0) return;
    const g = this.getActiveGrid();
    if (!g[this.selected.y]?.[this.selected.x]) return;
    this.pushUndo();
    g[this.selected.y][this.selected.x] = null;
    this.notifyMutation();
  }

  private pushUndo(): void {
    this.undoStack.push(cloneProgram(this.program));
    if (this.undoStack.length > 40) this.undoStack.shift();
    this.redoStack = [];
  }

  private getActiveGrid(): ChipGrid {
    if (this.activeBoard === 'subA' && this.program.subA) return this.program.subA;
    if (this.activeBoard === 'subB' && this.program.subB) return this.program.subB;
    return this.program.mainGrid;
  }

  private clampSelection(): void {
    const g = this.getActiveGrid();
    const h = g.length;
    const w = h > 0 ? g[0].length : 1;
    this.selected.x = Math.max(0, Math.min(w - 1, this.selected.x));
    this.selected.y = Math.max(0, Math.min(h - 1, this.selected.y));
  }

  private notifyMutation(notifyParent = true): void {
    this.program.updatedAt = Date.now();
    this.issues = lintChipProgram(this.program, this.hardwareContext);
    this.renderAll();
    if (notifyParent) this.cb.onProgramChange(this.program);
    this.cb.onSelectionChange(this.getSelectedCell());
  }

  private placeChipAt(x: number, y: number, type: ChipType): void {
    if (x === 0 && y === 0) return;
    const g = this.getActiveGrid();
    const h = g.length;
    const w = g[0].length;
    const def = CHIP_CATALOG[type];
    const existing = g[y][x];
    this.pushUndo();

    const nextCell: ChipCell = {
      type,
      params: def.defaultParams()
    };
    if (def.branch) {
      nextCell.trueDir = existing?.trueDir ?? (x < w - 1 ? 'R' : 'D');
      nextCell.falseDir = existing?.falseDir ?? (y < h - 1 ? 'D' : 'L');
      if (nextCell.trueDir === nextCell.falseDir) {
        nextCell.falseDir = nextCell.trueDir === 'D' ? 'L' : 'D';
      }
    } else {
      nextCell.outDir = existing?.outDir ?? (x < w - 1 ? 'R' : 'NONE');
    }
    g[y][x] = nextCell;
    this.selected = { x, y };
    this.notifyMutation();
  }

  private addZoneAnnotation(): void {
    const label = window.prompt('請輸入此區塊的繁中註解名稱（例如：閃彈區、集火輸出）：', '戰術區塊');
    if (!label || !label.trim()) return;
    const sizeStr = window.prompt('請輸入區塊大小（寬×高，例如 3x2）：', '3x2') || '2x2';
    const match = sizeStr.match(/(\d+)\s*[xX×,]\s*(\d+)/);
    const g = this.getActiveGrid();
    const gw = g[0].length;
    const gh = g.length;
    const w = Math.max(1, Math.min(gw - this.selected.x, match ? Number(match[1]) : 2));
    const h = Math.max(1, Math.min(gh - this.selected.y, match ? Number(match[2]) : 2));
    const colors: BoardAnnotation['color'][] = ['blue', 'green', 'amber', 'red'];
    const color = colors[(this.program.annotations?.length || 0) % colors.length];

    this.pushUndo();
    if (!this.program.annotations) this.program.annotations = [];
    this.program.annotations.push({
      id: `an_${Date.now()}`,
      board: this.activeBoard,
      x: this.selected.x,
      y: this.selected.y,
      w,
      h,
      label: label.trim(),
      color
    });
    this.notifyMutation();
  }

  private mountSkeleton(): void {
    this.root.innerHTML = `
      <div class="ch-card ch-stack">
        <div class="ch-row-between">
          <div>
            <h2 class="ch-h2">OKE 晶片實驗室（Chip Lab）</h2>
            <p class="ch-muted ch-xs" style="margin: 2px 0 0;">
              點格選取後點晶片庫放入 · 拖曳搬移 · 右鍵刪除 · 雙擊旋轉出口 · 戰鬥中 SVG 連線即時動態高亮
            </p>
          </div>
          <div class="ch-row" style="gap: 6px;">
            <button id="edAddNote" class="ch-btn" title="在目前選取格新增區塊註解標籤">🏷️ 貼註解</button>
            <button id="edUndo" class="ch-btn" title="復原 (Ctrl+Z)">↶ 復原</button>
            <button id="edRedo" class="ch-btn" title="重做 (Ctrl+Y)">↷ 重做</button>
            <button id="edClearBoard" class="ch-btn ch-btn-danger" title="清空目前分頁">清空本頁</button>
          </div>
        </div>

        <div class="ch-row-between ch-toolbar-sub">
          <div id="edBoardTabs" class="ch-tabs"></div>
          <div class="ch-row" style="gap: 8px;">
            <label class="ch-xs ch-muted ch-row" style="gap: 5px;">
              <span>CPU 規格</span>
              <select id="edCpuSelect" class="ch-select">
                <option value="basic">入門 8×6（省預算）</option>
                <option value="standard">標準 10×8 + 副A (+250 Cr)</option>
                <option value="advanced">高階 12×10 + 副A/B (+600 Cr)</option>
              </select>
            </label>
            <span id="edChipCount" class="ch-xs ch-mono ch-muted"></span>
          </div>
        </div>

        <div class="ch-grid-scroll">
          <div id="edBoardStage" class="ch-board-stage">
            <div id="edZonesLayer" class="ch-zones-layer"></div>
            <svg id="edWireSvg" class="ch-wire-svg" preserveAspectRatio="none"></svg>
            <div id="edGrid" class="ch-chip-grid"></div>
          </div>
        </div>

        <div id="edZoneTags" class="ch-row" style="gap: 6px;"></div>

        <div id="edLintBar" class="ch-lint-bar"></div>
      </div>

      <div class="ch-card ch-stack">
        <div class="ch-row-between ch-divider-bottom">
          <div class="ch-row" style="gap: 8px;">
            <span id="edInspCoord" class="ch-badge ch-mono"></span>
            <strong id="edInspTitle" style="font-size: 14px;"></strong>
            <span id="edInspCat" class="ch-xs ch-muted"></span>
          </div>
          <button id="edDeleteCell" class="ch-btn ch-btn-danger">刪除晶片</button>
        </div>
        <div id="edInspBody" class="ch-insp-grid"></div>
      </div>

      <div class="ch-card ch-stack">
        <div class="ch-row-between">
          <strong class="ch-xs">晶片元件庫（全 37 顆繁體中文晶片 · 點擊放入或拖曳至棋盤）</strong>
          <div id="edPaletteTabs" class="ch-tabs">
            <button class="ch-btn ch-btn-sm ch-btn-active" data-cat="all">全部 (36)</button>
            <button class="ch-btn ch-btn-sm" data-cat="sensor">偵測判斷</button>
            <button class="ch-btn ch-btn-sm" data-cat="move">移動控制</button>
            <button class="ch-btn ch-btn-sm" data-cat="weapon">武裝與模組</button>
            <button class="ch-btn ch-btn-sm" data-cat="control">流程記憶</button>
          </div>
        </div>
        <div id="edPalette" class="ch-palette-grid"></div>
      </div>
    `;

    this.root.querySelector('#edAddNote')!.addEventListener('click', () => this.addZoneAnnotation());
    this.root.querySelector('#edUndo')!.addEventListener('click', () => this.undo());
    this.root.querySelector('#edRedo')!.addEventListener('click', () => this.redo());
    this.root.querySelector('#edDeleteCell')!.addEventListener('click', () => this.deleteSelected());
    this.root.querySelector('#edClearBoard')!.addEventListener('click', () => {
      const g = this.getActiveGrid();
      const h = g.length;
      const w = g[0].length;
      this.pushUndo();
      const fresh = createEmptyGrid(w, h);
      if (this.activeBoard === 'main') this.program.mainGrid = fresh;
      else if (this.activeBoard === 'subA') this.program.subA = fresh;
      else if (this.activeBoard === 'subB') this.program.subB = fresh;
      this.selected = { x: 0, y: 0 };
      this.notifyMutation();
    });

    const cpuSelect = this.root.querySelector<HTMLSelectElement>('#edCpuSelect')!;
    cpuSelect.addEventListener('change', () => {
      this.setCpuTier(cpuSelect.value as CpuTier);
    });

    this.root.querySelectorAll<HTMLButtonElement>('#edPaletteTabs button').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.paletteFilter = (btn.dataset.cat || 'all') as 'all' | ChipCategory;
        this.root.querySelectorAll('#edPaletteTabs button').forEach((b) => b.classList.remove('ch-btn-active'));
        btn.classList.add('ch-btn-active');
        this.renderPalette();
      });
    });
  }

  private renderAll(): void {
    const undoBtn = this.root.querySelector<HTMLButtonElement>('#edUndo')!;
    const redoBtn = this.root.querySelector<HTMLButtonElement>('#edRedo')!;
    undoBtn.disabled = this.undoStack.length === 0;
    redoBtn.disabled = this.redoStack.length === 0;

    const cpuSelect = this.root.querySelector<HTMLSelectElement>('#edCpuSelect')!;
    cpuSelect.value = this.program.cpuTier;

    this.renderBoardTabs();
    this.renderGrid();
    this.renderLintBar();
    this.renderInspector();
    this.renderPalette();
  }

  private renderBoardTabs(): void {
    const tabsEl = this.root.querySelector('#edBoardTabs')!;
    const spec = CPU_SPECS[this.program.cpuTier];
    const ranSubA = this.latestTrace.some((t) => t.board === 'subA');
    const ranSubB = this.latestTrace.some((t) => t.board === 'subB');

    const defs: { id: BoardId; label: string; enabled: boolean; activeHit: boolean }[] = [
      { id: 'main', label: `主盤 (${spec.width}×${spec.height})`, enabled: true, activeHit: false },
      { id: 'subA', label: '副程式 A (6×6)', enabled: spec.subCount >= 1, activeHit: ranSubA },
      { id: 'subB', label: '副程式 B (6×6)', enabled: spec.subCount >= 2, activeHit: ranSubB }
    ];

    tabsEl.innerHTML = '';
    for (const d of defs) {
      const btn = document.createElement('button');
      btn.className = `ch-btn ch-btn-sm ${this.activeBoard === d.id ? 'ch-btn-active' : ''}`;
      btn.disabled = !d.enabled;
      btn.title = d.enabled ? `切換至 ${d.label}` : '需升級 CPU 規格解鎖此副程式子盤';
      btn.textContent = d.activeHit ? `${d.label} ●` : d.label;
      btn.addEventListener('click', () => {
        this.activeBoard = d.id;
        this.selected = { x: 0, y: 0 };
        this.renderAll();
        this.cb.onSelectionChange(this.getSelectedCell());
      });
      tabsEl.appendChild(btn);
    }
  }

  private renderGrid(): void {
    const gridEl = this.root.querySelector<HTMLElement>('#edGrid')!;
    const g = this.getActiveGrid();
    const h = g.length;
    const w = g[0].length;

    gridEl.style.gridTemplateColumns = `repeat(${w}, minmax(${w >= 12 ? 48 : 54}px, 1fr))`;

    const traceMap = new Map<string, number>();
    this.latestTrace.forEach((t, idx) => {
      if (t.board === this.activeBoard) {
        traceMap.set(`${t.x},${t.y}`, idx + 1);
      }
    });

    const issueMap = new Map<string, 'error' | 'warning'>();
    for (const iss of this.issues) {
      if (iss.board !== this.activeBoard) continue;
      const k = `${iss.x},${iss.y}`;
      if (iss.severity === 'error' || !issueMap.has(k)) issueMap.set(k, iss.severity);
    }

    let used = 0;
    const frag = document.createDocumentFragment();

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const cell = g[y][x];
        const key = `${x},${y}`;
        const stepNum = traceMap.get(key);
        const sev = issueMap.get(key);
        const isSel = this.selected.x === x && this.selected.y === y;

        const div = document.createElement('div');
        let cls = 'ch-cell';
        if (cell) {
          used++;
          cls += ` cat-${CHIP_CATALOG[cell.type].cat}`;
        }
        if (isSel) cls += ' is-selected';
        if (stepNum) cls += ' is-exec';
        div.className = cls;

        if (cell) {
          const def = CHIP_CATALOG[cell.type];
          const tEl = document.createElement('div');
          tEl.className = 'ch-cell-title';
          tEl.textContent = def.short;
          div.appendChild(tEl);

          const sEl = document.createElement('div');
          sEl.className = 'ch-cell-sub';
          sEl.textContent = def.paramLabel(cell.params || {});
          div.appendChild(sEl);

          if (def.branch) {
            if (cell.trueDir && cell.trueDir !== 'NONE') {
              const a = document.createElement('span');
              a.className = `ch-arrow kind-true dir-${cell.trueDir}`;
              a.textContent = DIRS[cell.trueDir].arrow;
              div.appendChild(a);
            }
            if (cell.falseDir && cell.falseDir !== 'NONE') {
              const a = document.createElement('span');
              a.className = `ch-arrow kind-false dir-${cell.falseDir}`;
              a.textContent = DIRS[cell.falseDir].arrow;
              div.appendChild(a);
            }
          } else if (cell.outDir && cell.outDir !== 'NONE') {
            const a = document.createElement('span');
            a.className = `ch-arrow kind-out dir-${cell.outDir}`;
            a.textContent = DIRS[cell.outDir].arrow;
            div.appendChild(a);
          }

          if (stepNum) {
            const b = document.createElement('span');
            b.className = 'ch-exec-badge';
            b.textContent = String(stepNum);
            div.appendChild(b);
          }

          if (!def.fixed) {
            div.draggable = true;
            div.addEventListener('dragstart', (e) => {
              e.dataTransfer?.setData('text/plain', JSON.stringify({ fromGrid: true, x, y }));
            });
          }
        } else {
          const plus = document.createElement('span');
          plus.className = 'ch-cell-empty';
          plus.textContent = '+';
          div.appendChild(plus);
        }

        if (sev) {
          const dot = document.createElement('span');
          dot.className = `ch-lint-dot sev-${sev}`;
          dot.title = sev === 'error' ? '此格有邏輯錯誤，請檢視下方健檢提示' : '此格有健檢警告';
          div.appendChild(dot);
        }

        div.addEventListener('click', () => {
          this.selected = { x, y };
          this.renderGrid();
          this.renderInspector();
          this.cb.onSelectionChange(this.getSelectedCell());
        });

        div.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          if (x === 0 && y === 0) return;
          if (!g[y][x]) return;
          this.pushUndo();
          g[y][x] = null;
          this.selected = { x, y };
          this.notifyMutation();
        });

        div.addEventListener('dblclick', () => {
          const c = g[y][x];
          if (!c) return;
          this.pushUndo();
          const order: Dir[] = ['R', 'D', 'L', 'U', 'NONE'];
          if (CHIP_CATALOG[c.type].branch) {
            const idx = order.indexOf(c.trueDir || 'R');
            let next = order[(idx + 1) % order.length];
            if (next !== 'NONE' && next === c.falseDir) next = order[(idx + 2) % order.length];
            c.trueDir = next;
          } else {
            const idx = order.indexOf(c.outDir || 'R');
            c.outDir = order[(idx + 1) % order.length];
          }
          this.notifyMutation();
        });

        div.addEventListener('dragover', (e) => e.preventDefault());
        div.addEventListener('drop', (e) => {
          e.preventDefault();
          if (x === 0 && y === 0) return;
          try {
            const payload = JSON.parse(e.dataTransfer?.getData('text/plain') || '{}');
            if (payload.fromPalette && CHIP_CATALOG[payload.type as ChipType]) {
              this.placeChipAt(x, y, payload.type as ChipType);
            } else if (payload.fromGrid) {
              if (payload.x === x && payload.y === y) return;
              if (payload.x === 0 && payload.y === 0) return;
              const moved = g[payload.y]?.[payload.x];
              if (!moved) return;
              this.pushUndo();
              g[y][x] = moved;
              g[payload.y][payload.x] = null;
              this.selected = { x, y };
              this.notifyMutation();
            }
          } catch {
            // Ignore malformed drag payload
          }
        });

        frag.appendChild(div);
      }
    }

    gridEl.innerHTML = '';
    gridEl.appendChild(frag);
    this.root.querySelector('#edChipCount')!.textContent = `本頁已用 ${used} / ${w * h}`;
    this.renderWireSvgAndZones(g, w, h);
  }

  private renderWireSvgAndZones(g: ChipGrid, w: number, h: number): void {
    const svg = this.root.querySelector<SVGSVGElement>('#edWireSvg');
    const zonesEl = this.root.querySelector<HTMLElement>('#edZonesLayer');
    const tagsEl = this.root.querySelector<HTMLElement>('#edZoneTags');
    if (!svg || !zonesEl || !tagsEl) return;

    // 1. Collect executed transitions on this board for animated glowing flow!
    const execEdges = new Set<string>();
    const boardSteps = this.latestTrace.filter((t) => t.board === this.activeBoard);
    for (let i = 0; i < boardSteps.length - 1; i++) {
      const a = boardSteps[i];
      const b = boardSteps[i + 1];
      if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1) {
        execEdges.add(`${a.x},${a.y}->${b.x},${b.y}`);
      }
    }

    svg.setAttribute('viewBox', `0 0 ${w * 100} ${h * 100}`);
    const lines: string[] = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const cell = g[y][x];
        if (!cell) continue;
        const def = CHIP_CATALOG[cell.type];
        const exits: { dir?: Dir; kind: 'out' | 'true' | 'false' }[] = def.branch
          ? [
              { dir: cell.trueDir, kind: 'true' },
              { dir: cell.falseDir, kind: 'false' }
            ]
          : [{ dir: cell.outDir, kind: 'out' }];

        for (const ex of exits) {
          if (!ex.dir || ex.dir === 'NONE') continue;
          const nx = x + DIRS[ex.dir].dx;
          const ny = y + DIRS[ex.dir].dy;
          if (nx < 0 || nx >= w || ny < 0 || ny >= h || !g[ny][nx]) continue;

          const ddx = DIRS[ex.dir].dx;
          const ddy = DIRS[ex.dir].dy;
          const x1 = x * 100 + 50 + ddx * 36;
          const y1 = y * 100 + 50 + ddy * 36;
          const x2 = nx * 100 + 50 - ddx * 36;
          const y2 = ny * 100 + 50 - ddy * 36;
          const isHot = execEdges.has(`${x},${y}->${nx},${ny}`);
          const stroke = isHot
            ? 'var(--warning, #f59e0b)'
            : ex.kind === 'true'
              ? 'var(--success, #22c55e)'
              : ex.kind === 'false'
                ? 'var(--error, #ef4444)'
                : 'var(--primary, #38bdf8)';

          lines.push(
            `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${isHot ? 14 : 9}" stroke-linecap="round" opacity="${isHot ? 0.96 : 0.7}" class="${isHot ? 'ch-wire-flow' : ''}" />`
          );
        }
      }
    }
    svg.innerHTML = lines.join('');

    // 2. Render Zone Annotation frames & clickable delete/locate tags
    const anns = (this.program.annotations || []).filter((a) => a.board === this.activeBoard);
    zonesEl.innerHTML = anns
      .map((a) => {
        const left = (a.x / w) * 100;
        const top = (a.y / h) * 100;
        const width = (Math.min(w - a.x, a.w) / w) * 100;
        const height = (Math.min(h - a.y, a.h) / h) * 100;
        return `
          <div class="ch-zone-box color-${a.color}" style="left:${left}%;top:${top}%;width:${width}%;height:${height}%;">
            <span class="ch-zone-label">${a.label}</span>
          </div>
        `;
      })
      .join('');

    tagsEl.innerHTML =
      anns.length === 0
        ? ''
        : `<span class="ch-xs ch-muted">區塊註解：</span>` +
          anns
            .map(
              (a) =>
                `<button class="ch-btn ch-btn-sm ch-zone-pill color-${a.color}" data-anid="${a.id}" title="點擊刪除「${a.label}」註解">🏷️ ${a.label} ✕</button>`
            )
            .join('');

    tagsEl.querySelectorAll<HTMLButtonElement>('[data-anid]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.dataset.anid;
        this.pushUndo();
        this.program.annotations = (this.program.annotations || []).filter((a) => a.id !== id);
        this.notifyMutation();
      });
    });
  }

  private renderLintBar(): void {
    const bar = this.root.querySelector('#edLintBar')!;
    if (this.issues.length === 0) {
      bar.className = 'ch-lint-bar is-ok';
      bar.innerHTML = `<span>✓ AI 靜態健檢通過：所有連線、副程式與迴圈檢查皆正常</span>`;
      return;
    }

    const errors = this.issues.filter((i) => i.severity === 'error').length;
    const warns = this.issues.length - errors;
    bar.className = `ch-lint-bar ${errors > 0 ? 'is-err' : 'is-warn'}`;
    bar.innerHTML = '';

    const head = document.createElement('div');
    head.className = 'ch-xs';
    head.style.fontWeight = '700';
    head.textContent = `AI 靜態健檢：發現 ${errors} 個錯誤、${warns} 個警告（點擊項目直接定位該格）`;
    bar.appendChild(head);

    const list = document.createElement('div');
    list.className = 'ch-lint-list';
    this.issues.slice(0, 6).forEach((iss) => {
      const item = document.createElement('button');
      item.className = `ch-lint-item sev-${iss.severity}`;
      item.textContent = `${iss.severity === 'error' ? '✖' : '▲'} ${iss.message}`;
      item.addEventListener('click', () => {
        this.activeBoard = iss.board;
        this.selected = { x: iss.x, y: iss.y };
        this.renderAll();
        this.cb.onSelectionChange(this.getSelectedCell());
      });
      list.appendChild(item);
    });
    bar.appendChild(list);
  }

  private makeDirRow(label: string, current: Dir, kind: 'out' | 'true' | 'false', onPick: (d: Dir) => void): HTMLElement {
    const row = document.createElement('div');
    row.className = 'ch-row-between';
    row.style.gap = '6px';

    const lbl = document.createElement('span');
    lbl.className = 'ch-xs';
    lbl.style.fontWeight = '700';
    if (kind === 'true') lbl.style.color = 'var(--success, #22c55e)';
    if (kind === 'false') lbl.style.color = 'var(--error, #ef4444)';
    lbl.textContent = label;
    row.appendChild(lbl);

    const group = document.createElement('div');
    group.className = 'ch-row';
    group.style.gap = '4px';
    (['U', 'R', 'D', 'L', 'NONE'] as Dir[]).forEach((d) => {
      const b = document.createElement('button');
      b.className = 'ch-btn ch-btn-sm';
      if (current === d) {
        b.classList.add(kind === 'true' ? 'is-true' : kind === 'false' ? 'is-false' : 'ch-btn-primary');
      }
      b.textContent = d === 'NONE' ? '終止' : `${DIRS[d].arrow}${DIRS[d].label}`;
      b.addEventListener('click', () => onPick(d));
      group.appendChild(b);
    });
    row.appendChild(group);
    return row;
  }

  private renderInspector(): void {
    const { x, y } = this.selected;
    const cell = this.getSelectedCell();
    const bName = this.activeBoard === 'main' ? '主盤' : this.activeBoard === 'subA' ? '副程式A' : '副程式B';
    this.root.querySelector('#edInspCoord')!.textContent = `${bName} (${x},${y})`;

    const titleEl = this.root.querySelector('#edInspTitle')!;
    const catEl = this.root.querySelector('#edInspCat')!;
    const delBtn = this.root.querySelector<HTMLButtonElement>('#edDeleteCell')!;
    const bodyEl = this.root.querySelector('#edInspBody')!;

    if (!cell) {
      titleEl.textContent = '空白格';
      catEl.textContent = '點擊下方晶片庫直接放入';
      delBtn.disabled = true;
      bodyEl.innerHTML = `<div class="ch-xs ch-muted" style="grid-column: 1 / -1;">目前選取 <code>${bName} (${x},${y})</code> 為空格，點擊下方任一晶片即可直接放入此位置。</div>`;
      return;
    }

    const def = CHIP_CATALOG[cell.type];
    titleEl.textContent = `${def.name} (${def.en})`;
    catEl.textContent = def.catLabel;
    delBtn.disabled = !!def.fixed;
    bodyEl.innerHTML = '';

    // Left doc column
    const docCol = document.createElement('div');
    docCol.className = 'ch-stack-sm';
    docCol.innerHTML = `
      <p class="ch-xs" style="margin: 0; line-height: 1.55;">${def.desc}</p>
      <div class="ch-tip-box ch-xs"><strong>實戰建議：</strong>${def.tip}</div>
    `;
    bodyEl.appendChild(docCol);

    // Right wiring + params column
    const cfgCol = document.createElement('div');
    cfgCol.className = 'ch-stack-sm';

    if (def.branch) {
      cfgCol.appendChild(
        this.makeDirRow('成立「是」出口：', cell.trueDir || 'R', 'true', (d) => {
          this.pushUndo();
          if (d !== 'NONE' && d === cell.falseDir) cell.falseDir = cell.trueDir;
          cell.trueDir = d;
          this.notifyMutation();
        })
      );
      cfgCol.appendChild(
        this.makeDirRow('不成立「否」出口：', cell.falseDir || 'D', 'false', (d) => {
          this.pushUndo();
          if (d !== 'NONE' && d === cell.trueDir) cell.trueDir = cell.falseDir;
          cell.falseDir = d;
          this.notifyMutation();
        })
      );
    } else {
      cfgCol.appendChild(
        this.makeDirRow('下一步出口方向：', cell.outDir || 'NONE', 'out', (d) => {
          this.pushUndo();
          cell.outDir = d;
          this.notifyMutation();
        })
      );
    }

    const pWrap = document.createElement('div');
    pWrap.className = 'ch-row ch-param-row';
    const p = cell.params;

    const addSelect = (label: string, key: string, options: [string | number, string][]) => {
      const lbl = document.createElement('label');
      lbl.className = 'ch-xs ch-muted ch-row';
      lbl.style.gap = '4px';
      lbl.append(document.createTextNode(label));
      const sel = document.createElement('select');
      sel.className = 'ch-select';
      options.forEach(([val, txt]) => {
        const opt = document.createElement('option');
        opt.value = String(val);
        opt.textContent = txt;
        if (String(p[key]) === String(val)) opt.selected = true;
        sel.appendChild(opt);
      });
      sel.addEventListener('change', () => {
        this.pushUndo();
        p[key] = typeof options[0][0] === 'number' ? Number(sel.value) : sel.value;
        this.notifyMutation();
      });
      lbl.appendChild(sel);
      pWrap.appendChild(lbl);
    };

    const addRange = (label: string, key: string, min: number, max: number, step: number, unit = '') => {
      const lbl = document.createElement('label');
      lbl.className = 'ch-xs ch-muted ch-row';
      lbl.style.gap = '5px';
      const valSpan = document.createElement('span');
      valSpan.className = 'ch-mono';
      valSpan.style.color = 'var(--foreground, #e6edf6)';
      valSpan.textContent = `${p[key]}${unit}`;
      const inp = document.createElement('input');
      inp.type = 'range';
      inp.min = String(min);
      inp.max = String(max);
      inp.step = String(step);
      inp.value = String(p[key]);
      inp.style.width = '88px';
      inp.addEventListener('change', () => {
        this.pushUndo();
        p[key] = Number(inp.value);
        this.notifyMutation();
      });
      inp.addEventListener('input', () => {
        p[key] = Number(inp.value);
        valSpan.textContent = `${p[key]}${unit}`;
        this.renderGrid();
        this.cb.onSelectionChange(this.getSelectedCell());
      });
      lbl.append(document.createTextNode(label), inp, valSpan);
      pWrap.appendChild(lbl);
    };

    switch (cell.type) {
      case 'COUNTER':
        addRange('觸發次數', 'target', 2, 16, 1, '次');
        break;
      case 'RANDOM':
        addRange('成立機率', 'chance', 10, 90, 10, '%');
        break;
      case 'CALL_SUB':
        addSelect('呼叫目標', 'sub', [
          ['subA', '副程式 A (6×6)'],
          ['subB', '副程式 B (6×6)']
        ]);
        break;
      case 'FLAG_SET':
        addSelect('旗標', 'flag', [['F1', 'F1'], ['F2', 'F2'], ['F3', 'F3'], ['F4', 'F4']]);
        addSelect('操作', 'op', [['on', '設為開 (ON)'], ['off', '設為關 (OFF)'], ['toggle', '反轉切換']]);
        break;
      case 'FLAG_CHECK':
        addSelect('檢查旗標', 'flag', [['F1', 'F1'], ['F2', 'F2'], ['F3', 'F3'], ['F4', 'F4']]);
        break;
      case 'TARGET_LOCK':
        addSelect('鎖定優先', 'policy', [
          ['nearest', '最近敵機'],
          ['lowest_hp', '血量最低（集火收頭）'],
          ['heavy_first', '重甲優先'],
          ['leader_target', '跟隨 1 號機目標']
        ]);
        break;
      case 'SCAN_ANGLE':
        addSelect('偵測方位', 'zone', [
          ['front', '正前方 (±22°)'],
          ['left', '左側'],
          ['right', '右側'],
          ['rear', '後方']
        ]);
        break;
      case 'SCAN_DIST':
        addSelect('比較', 'op', [['lt', '小於 (<)'], ['gt', '大於 (>)']]);
        addRange('距離', 'dist', 70, 420, 10, 'm');
        break;
      case 'SCAN_CONE': {
        addSelect('方向', 'dir', [['front', '前方'], ['left', '左方'], ['right', '右方'], ['rear', '後方'], ['all', '全方位']]);
        addSelect('夾角', 'fov', [[30, '30°'], [60, '60°'], [90, '90°'], [120, '120°'], [180, '180°']]);
        addRange('距離', 'range', 100, 450, 20, 'm');
        const chkLbl = document.createElement('label');
        chkLbl.className = 'ch-xs ch-muted ch-row';
        chkLbl.style.gap = '4px';
        const chk = document.createElement('input');
        chk.type = 'checkbox';
        chk.checked = !!p.requireLOS;
        chk.addEventListener('change', () => {
          this.pushUndo();
          p.requireLOS = chk.checked;
          this.notifyMutation();
        });
        chkLbl.append(chk, document.createTextNode('需無掩體遮擋'));
        pWrap.appendChild(chkLbl);
        break;
      }
      case 'SCAN_WALL':
        addSelect('偵測面', 'dir', [['front', '前方'], ['left', '左側'], ['right', '右側'], ['rear', '後方']]);
        addRange('距離', 'range', 40, 140, 4, 'm');
        break;
      case 'SCAN_THREAT':
        addRange('預警半徑', 'range', 60, 220, 10, 'm');
        break;
      case 'SELF_STAT':
        addSelect('狀態項', 'stat', [
          ['heat', '熱量 Heat%'],
          ['hp', '裝甲 HP%'],
          ['en', '能源 EN%'],
          ['shield', '護盾 Shield%'],
          ['missiles', '副武餘彈']
        ]);
        addSelect('條件', 'op', [['gt', '大於 (>)'], ['lt', '小於 (<)']]);
        addRange('門檻', 'val', 0, 95, 5, '');
        break;
      case 'ENEMY_STAT':
        addSelect('敵方狀態', 'check', [
          ['hp_lt', '裝甲小於 (%)'],
          ['hp_gt', '裝甲大於 (%)'],
          ['overheated', '處於過熱中'],
          ['shield_on', '展開能量護盾中'],
          ['jammed', '遭 EMP 干擾中']
        ]);
        if (p.check === 'hp_lt' || p.check === 'hp_gt') addRange('門檻', 'val', 10, 90, 5, '%');
        break;
      case 'SCAN_ALLY':
        addSelect('距離比較', 'op', [['lt', '隊友過近 (<)'], ['gt', '隊友過遠 (>)']]);
        addRange('距離', 'dist', 50, 240, 10, 'm');
        break;
      case 'ALLY_STAT':
        addSelect('小隊狀態', 'check', [['alive_lt', '存活友機小於'], ['min_hp_lt', '友機最低血量小於 (%)']]);
        if (p.check === 'min_hp_lt') addRange('血量', 'val', 15, 80, 5, '%');
        else addRange('機數', 'val', 2, 3, 1, '機');
        break;
      case 'SCAN_COVER':
        addRange('掩體偵測半徑', 'range', 60, 240, 10, 'm');
        break;
      case 'SCAN_STATUS':
        addSelect('檢查狀態', 'check', [
          ['self_ecm_ready', '自身 ECM 已就緒'],
          ['self_shield_on', '自身護盾展開中'],
          ['enemy_shield_on', '敵機護盾展開中'],
          ['enemy_jammed', '敵機遭 EMP 干擾'],
          ['self_emp', '自身遭 EMP 干擾']
        ]);
        break;
      case 'SCAN_ELEVATION':
        addSelect('高度／射角檢查', 'check', [
          ['in_pitch_arc', '目標在底盤俯仰射角內'],
          ['higher_than_enemy', '我方高於敵機 (+5m 以上)'],
          ['lower_than_enemy', '我方低於敵機 (-5m 以下)'],
          ['on_high_ground', '我方身處高地 (>=14m)']
        ]);
        break;
      case 'TOGGLE_SHIELD':
        addSelect('護盾控制', 'mode', [
          ['on', '展開能量護盾（吸收 80% 傷害）'],
          ['off', '關閉護盾（回復盾值與節省 EN）']
        ]);
        break;
      case 'MOVE_FWD':
        addSelect('方向', 'dir', [['fwd', '直線前進'], ['back', '倒退拉距']]);
        break;
      case 'MOVE_STRAFE':
        addSelect('方向', 'side', [['left', '向左橫移'], ['right', '向右橫移']]);
        break;
      case 'TURN':
        addSelect('模式', 'mode', [['aim', '自動瞄準目標'], ['left', '固定左轉'], ['right', '固定右轉'], ['away', '背離敵人']]);
        break;
      case 'BOOST':
        addSelect('方向', 'dir', [['right', '向右閃衝'], ['left', '向左閃衝'], ['fwd', '向前突進'], ['back', '向後急撤']]);
        break;
      case 'JUMP_JET':
        addSelect('跳躍方向', 'dir', [['fwd', '前躍越障'], ['left', '左躍閃避'], ['right', '右躍閃避'], ['back', '後躍拉距']]);
        break;
      default:
        break;
    }

    if (pWrap.children.length > 0) cfgCol.appendChild(pWrap);
    bodyEl.appendChild(cfgCol);
  }

  private renderPalette(): void {
    const palEl = this.root.querySelector('#edPalette')!;
    palEl.innerHTML = '';

    const list = ALL_CHIP_TYPES.filter((t) => {
      const def = CHIP_CATALOG[t];
      if (def.fixed) return false;
      if (this.paletteFilter !== 'all' && def.cat !== this.paletteFilter) return false;
      return true;
    });

    for (const type of list) {
      const def = CHIP_CATALOG[type];
      const btn = document.createElement('button');
      btn.className = `ch-palette-chip cat-dot-${def.cat}`;
      btn.draggable = true;
      btn.title = def.desc;
      btn.innerHTML = `
        <div class="ch-row" style="gap: 6px; width: 100%;">
          <span class="ch-dot cat-${def.cat}"></span>
          <strong class="ch-xs ch-truncate">${def.name}</strong>
        </div>
        <span class="ch-xs ch-muted ch-truncate">${def.branch ? '雙向 (是/否)' : def.catLabel}</span>
      `;
      btn.addEventListener('click', () => {
        const g = this.getActiveGrid();
        if (this.selected.x === 0 && this.selected.y === 0) {
          for (let gy = 0; gy < g.length; gy++) {
            for (let gx = 0; gx < g[0].length; gx++) {
              if (!g[gy][gx]) {
                this.placeChipAt(gx, gy, type);
                return;
              }
            }
          }
        } else {
          this.placeChipAt(this.selected.x, this.selected.y, type);
        }
      });
      btn.addEventListener('dragstart', (e) => {
        e.dataTransfer?.setData('text/plain', JSON.stringify({ fromPalette: true, type }));
      });
      palEl.appendChild(btn);
    }
  }
}
