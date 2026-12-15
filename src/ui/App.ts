import { buildPresetProgram, createEmptyProgram, type PresetId } from '../core/chips/presets.ts';
import { CPU_SPECS, type ChipProgram, type CpuTier } from '../core/types.ts';
import { ArenaPanelController } from './battle/arenaPanel.ts';
import { ChipEditorController } from './editor/chipEditor.ts';
import {
  deleteProgramFromLibrary,
  loadSavedPrograms,
  saveProgramToLibrary
} from './storage.ts';

export function mountApp(root: HTMLElement): void {
  const initialProg = buildPresetProgram('standard_kiter');

  root.innerHTML = `
    <div class="ch-shell">
      <header class="ch-card ch-row-between">
        <div>
          <div class="ch-row" style="gap: 8px;">
            <h1 class="ch-h1">CARNAGE HEART 繁體中文復刻版</h1>
            <span class="ch-badge ch-mono">M2 · 晶片實驗室 &amp; 3v3 靶場</span>
          </div>
          <p class="ch-xs ch-muted" style="margin: 2px 0 0;">
            28 顆晶片（主盤＋副程式 A/B＋旗標 F1~F4）· 離屏快取 2D 引擎 · 零外部依賴支援 Windows 單檔離線暢玩
          </p>
        </div>

        <div class="ch-row" style="gap: 6px;">
          <select id="topPreset" class="ch-select" title="載入內建 AI 範本">
            <option value="">-- 載入內建範本 --</option>
            <option value="basic_tracker">入門 8×6：量產追蹤射擊</option>
            <option value="standard_kiter">標準 10×8+副A：副程式避險風箏</option>
            <option value="shotgun_rusher">標準 10×8+副A：越障跳躍散彈機</option>
            <option value="heavy_artillery">標準 10×8+副A：電漿飛彈重砲陣</option>
            <option value="advanced_squad_ace">高階 12×10+雙副：3v3 旗艦集火 AI</option>
            <option value="__empty__">清空為空白標準盤</option>
          </select>
          <select id="topSaved" class="ch-select" title="已儲存的自訂藍圖"></select>
          <button id="btnSaveBp" class="ch-btn">💾 存為藍圖</button>
          <button id="btnDelBp" class="ch-btn ch-btn-danger" title="刪除選取的自訂藍圖">刪藍圖</button>
          <button id="btnJson" class="ch-btn">匯出／匯入</button>
        </div>
      </header>

      <main class="ch-main-grid">
        <section id="arenaMount" class="ch-stack"></section>
        <section id="editorMount" class="ch-stack"></section>
      </main>
    </div>

    <div id="jsonModal" class="ch-modal ch-hidden">
      <div class="ch-modal-card ch-stack-sm">
        <div class="ch-row-between">
          <strong style="font-size: 14px;">匯出／匯入 OKE 晶片程式（JSON）</strong>
          <button id="btnCloseJson" class="ch-btn ch-btn-sm">✕</button>
        </div>
        <p class="ch-xs ch-muted" style="margin: 0;">支援完整匯出主盤、副程式 A/B 與 CPU 規格，方便備份或分享給朋友。</p>
        <textarea id="jsonArea" rows="10" class="ch-textarea ch-mono ch-xs"></textarea>
        <div class="ch-row-between">
          <span id="jsonMsg" class="ch-xs ch-muted"></span>
          <div class="ch-row" style="gap: 6px;">
            <button id="btnCopyJson" class="ch-btn">複製 JSON</button>
            <button id="btnApplyJson" class="ch-btn ch-btn-primary">套用匯入</button>
          </div>
        </div>
      </div>
    </div>
  `;

  let arenaCtrl!: ArenaPanelController;
  const editorCtrl = new ChipEditorController(
    root.querySelector('#editorMount')!,
    initialProg,
    {
      onProgramChange: () => arenaCtrl?.onProgramOrSelectionChanged(false),
      onSelectionChange: () => arenaCtrl?.drawNow()
    }
  );

  arenaCtrl = new ArenaPanelController(root.querySelector('#arenaMount')!, {
    getPlayerProgram: () => editorCtrl.getProgram(),
    getSelectedCell: () => editorCtrl.getSelectedCell(),
    onTraceUpdated: (trace) => editorCtrl.updateLiveTrace(trace)
  });

  // Saved blueprints dropdown
  const savedSelect = root.querySelector<HTMLSelectElement>('#topSaved')!;
  const refreshSavedSelect = (selectedId = '') => {
    const all = loadSavedPrograms();
    const list = Object.values(all).sort((a, b) => b.updatedAt - a.updatedAt);
    savedSelect.innerHTML = `<option value="">-- 我的藍圖 (${list.length}) --</option>`;
    for (const p of list) {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = `${p.name} (${CPU_SPECS[p.cpuTier].width}×${CPU_SPECS[p.cpuTier].height})`;
      if (p.id === selectedId) opt.selected = true;
      savedSelect.appendChild(opt);
    }
  };
  refreshSavedSelect();

  // Preset loader
  const presetSelect = root.querySelector<HTMLSelectElement>('#topPreset')!;
  presetSelect.addEventListener('change', () => {
    const v = presetSelect.value;
    if (!v) return;
    const prog =
      v === '__empty__'
        ? createEmptyProgram(`custom_${Date.now()}`, '自訂晶片程式', 'standard')
        : buildPresetProgram(v as PresetId);
    editorCtrl.setProgram(prog, true);
    arenaCtrl.resetSimulation();
    presetSelect.value = '';
  });

  // Load saved blueprint
  savedSelect.addEventListener('change', () => {
    const id = savedSelect.value;
    if (!id) return;
    const all = loadSavedPrograms();
    if (all[id]) {
      editorCtrl.setProgram(all[id], true);
      arenaCtrl.resetSimulation();
    }
  });

  // Save blueprint
  root.querySelector('#btnSaveBp')!.addEventListener('click', () => {
    const cur = editorCtrl.getProgram();
    const name = window.prompt('請輸入藍圖名稱：', cur.name || '我的自訂 OKE AI');
    if (!name || !name.trim()) return;
    const toSave: ChipProgram = {
      ...cur,
      id: cur.id.startsWith('user_') ? cur.id : `user_${Date.now()}`,
      name: name.trim(),
      updatedAt: Date.now()
    };
    saveProgramToLibrary(toSave);
    editorCtrl.setProgram(toSave, false);
    refreshSavedSelect(toSave.id);
  });

  // Delete saved blueprint
  root.querySelector('#btnDelBp')!.addEventListener('click', () => {
    const id = savedSelect.value;
    if (!id) return;
    deleteProgramFromLibrary(id);
    refreshSavedSelect();
  });

  // JSON Export/Import modal
  const jsonModal = root.querySelector('#jsonModal')!;
  const jsonArea = root.querySelector<HTMLTextAreaElement>('#jsonArea')!;
  const jsonMsg = root.querySelector('#jsonMsg')!;

  root.querySelector('#btnJson')!.addEventListener('click', () => {
    jsonArea.value = JSON.stringify(editorCtrl.getProgram(), null, 2);
    jsonMsg.textContent = '';
    jsonModal.classList.remove('ch-hidden');
  });
  root.querySelector('#btnCloseJson')!.addEventListener('click', () => jsonModal.classList.add('ch-hidden'));
  root.querySelector('#btnCopyJson')!.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(jsonArea.value);
      jsonMsg.textContent = '已複製到剪貼簿！';
    } catch {
      jsonArea.select();
      jsonMsg.textContent = '請按 Ctrl+C 複製選取內容。';
    }
  });
  root.querySelector('#btnApplyJson')!.addEventListener('click', () => {
    try {
      const parsed = JSON.parse(jsonArea.value) as Partial<ChipProgram>;
      const tier: CpuTier =
        parsed.cpuTier && CPU_SPECS[parsed.cpuTier] ? parsed.cpuTier : 'standard';
      if (!Array.isArray(parsed.mainGrid) || parsed.mainGrid.length === 0) {
        throw new Error('JSON 缺少有效的 mainGrid 晶片盤資料');
      }
      const next: ChipProgram = {
        id: parsed.id || `imported_${Date.now()}`,
        name: parsed.name || '匯入的晶片程式',
        cpuTier: tier,
        mainGrid: parsed.mainGrid,
        subA: parsed.subA,
        subB: parsed.subB,
        updatedAt: Date.now()
      };
      editorCtrl.setProgram(next, true);
      arenaCtrl.resetSimulation();
      jsonModal.classList.add('ch-hidden');
    } catch (err) {
      jsonMsg.textContent = `匯入失敗：${err instanceof Error ? err.message : String(err)}`;
    }
  });

  // Global keyboard shortcuts & theme/resize sync
  window.addEventListener('keydown', (e) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) editorCtrl.redo();
      else editorCtrl.undo();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      editorCtrl.redo();
    } else if (e.code === 'Space') {
      e.preventDefault();
      arenaCtrl.togglePlayPause();
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      editorCtrl.deleteSelected();
    }
  });

  window.addEventListener('themechange', () => arenaCtrl.invalidateThemeAndRedraw());
  window.addEventListener('resize', () => arenaCtrl.drawNow());
}
