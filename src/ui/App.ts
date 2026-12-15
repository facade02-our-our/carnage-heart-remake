import {
  applyBattleOutcome,
  createNewCampaign,
  type CampaignState
} from '../core/campaign/campaignEngine.ts';
import { buildPresetProgram, createEmptyProgram, type PresetId } from '../core/chips/presets.ts';
import { CPU_SPECS, type ChipProgram, type CpuTier } from '../core/types.ts';
import { soundSynth } from '../render/soundSynth.ts';
import { ArenaPanelController } from './battle/arenaPanel.ts';
import { LiveBattleModal } from './campaign/battleModal.ts';
import { CampaignPanelController } from './campaign/campaignPanel.ts';
import { ChipEditorController } from './editor/chipEditor.ts';
import { GaragePanelController } from './garage/garagePanel.ts';
import {
  cloneProgram,
  deleteProgramFromLibrary,
  loadCampaignState,
  loadSavedPrograms,
  saveCampaignState,
  saveProgramToLibrary
} from './storage.ts';
import { TutorialPanelController } from './tutorial/tutorialPanel.ts';

type MainTab = 'campaign' | 'garage' | 'lab' | 'tutorial';

export function mountApp(root: HTMLElement): void {
  let campaign: CampaignState = loadCampaignState();
  // Non-destructive migration: ensure new v3.0 built-in presets are available in existing saves
  for (const pid of ['sniper_aegis', 'blade_assassin', 'mortar_ewar'] as PresetId[]) {
    const built = buildPresetProgram(pid);
    if (!campaign.programs[built.id]) campaign.programs[built.id] = built;
  }
  // Merge any user-saved standalone programs into campaign's program library
  const userSaved = loadSavedPrograms();
  for (const p of Object.values(userSaved)) {
    if (!campaign.programs[p.id]) campaign.programs[p.id] = cloneProgram(p);
  }
  saveCampaignState(campaign);

  let activeTab: MainTab = 'campaign';
  const initialProg = campaign.programs.preset_standard_kiter || buildPresetProgram('standard_kiter');

  root.innerHTML = `
    <div class="ch-shell">
      <header class="ch-card ch-row-between">
        <div>
          <div class="ch-row" style="gap: 8px;">
            <h1 class="ch-h1">CARNAGE HEART 繁體中文復刻版</h1>
            <span class="ch-badge ch-mono">v3.0 · 3D換裝進化＋36晶片＋特裝模組</span>
          </div>
          <p class="ch-xs ch-muted" style="margin: 2px 0 0;">
            3D 裝備即時換裝＆木星衛星地貌 · 36 顆繁中晶片（護盾／ECM／雷射／光束刃／EMP／迫擊砲）· 低配 Windows 60 FPS
          </p>
        </div>

        <div class="ch-row" style="gap: 6px;">
          <nav id="mainNav" class="ch-tabs" aria-label="主功能分頁">
            <button class="ch-btn ch-btn-active" data-tab="campaign">🗺️ 木星大戰略</button>
            <button class="ch-btn" data-tab="garage">🔧 機體改裝廠</button>
            <button class="ch-btn" data-tab="lab">🔬 晶片實驗室 &amp; 3D靶場</button>
            <button class="ch-btn" data-tab="tutorial">🎓 繁中實戰學院</button>
          </nav>
          <select id="btnTheme" class="ch-select" title="切換介面與 3D 戰場配色主題">
            <option value="dark">🌑 戰術深藍</option>
            <option value="retro">🟢 復古雷達綠</option>
            <option value="light">☀️ 工程淺色</option>
          </select>
          <button id="btnSound" class="ch-btn" title="切換 Web Audio 輕量合成音效">🔊 音效:開</button>
        </div>
      </header>

      <!-- TAB 1: Grand Strategy Campaign -->
      <section id="tab-campaign"></section>

      <!-- TAB 2: OKE Garage -->
      <section id="tab-garage" class="ch-hidden"></section>

      <!-- TAB 3: Chip Lab & 3v3 Firing Range -->
      <section id="tab-lab" class="ch-stack ch-hidden">
        <div class="ch-card ch-row-between">
          <div class="ch-row" style="gap: 6px;">
            <strong class="ch-xs">晶片藍圖工具列：</strong>
            <select id="topPreset" class="ch-select" title="載入內建 AI 範本">
              <option value="">-- 載入內建範本 --</option>
              <option value="basic_tracker">入門 8×6：量產追蹤射擊</option>
              <option value="standard_kiter">標準 10×8+副A：副程式避險風箏</option>
              <option value="shotgun_rusher">標準 10×8+副A：越障跳躍散彈機</option>
              <option value="heavy_artillery">標準 10×8+副A：電漿飛彈重砲陣</option>
              <option value="sniper_aegis">★ v3.0 狙擊神盾：雷射點殺＋護盾管理</option>
              <option value="blade_assassin">★ v3.0 光束刺客：ECM干擾＋貼身斬擊</option>
              <option value="mortar_ewar">★ v3.0 曲射電戰：越牆迫擊砲＋ECM壓制</option>
              <option value="advanced_squad_ace">高階 12×10+雙副：3v3 旗艦集火 AI</option>
              <option value="__empty__">清空為空白標準盤</option>
            </select>
            <select id="topSaved" class="ch-select" title="戰役與個人藍圖庫"></select>
          </div>
          <div class="ch-row" style="gap: 6px;">
            <button id="btnSyncCampaign" class="ch-btn ch-btn-primary" title="儲存並即時套用至戰役中所有使用此 AI 的現役 OKE">💾 儲存並同步戰役</button>
            <button id="btnSaveAs" class="ch-btn">另存新藍圖</button>
            <button id="btnDelBp" class="ch-btn ch-btn-danger">刪藍圖</button>
            <button id="btnJson" class="ch-btn">匯出／匯入 JSON</button>
          </div>
        </div>

        <main class="ch-main-grid">
          <section id="arenaMount" class="ch-stack"></section>
          <section id="editorMount" class="ch-stack"></section>
        </main>
      </section>

      <!-- TAB 4: 5-Lesson Interactive Tutorial -->
      <section id="tab-tutorial" class="ch-hidden"></section>
    </div>

    <!-- Live Campaign / Tutorial Battle Modal -->
    <div id="liveBattleModal" class="ch-modal ch-hidden"></div>

    <!-- JSON Export / Import Modal -->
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

  const battleModal = new LiveBattleModal(root.querySelector('#liveBattleModal')!);

  let arenaCtrl!: ArenaPanelController;
  let campaignCtrl!: CampaignPanelController;
  let garageCtrl!: GaragePanelController;
  let tutorialCtrl!: TutorialPanelController;

  const persistCampaign = () => {
    saveCampaignState(campaign);
  };

  const switchTab = (tab: MainTab) => {
    activeTab = tab;
    (['campaign', 'garage', 'lab', 'tutorial'] as MainTab[]).forEach((t) => {
      root.querySelector(`#tab-${t}`)!.classList.toggle('ch-hidden', t !== tab);
    });
    root.querySelectorAll<HTMLButtonElement>('#mainNav button').forEach((b) => {
      b.classList.toggle('ch-btn-active', b.dataset.tab === tab);
    });
    if (tab === 'campaign') campaignCtrl.render();
    else if (tab === 'garage') garageCtrl.render();
    else if (tab === 'tutorial') tutorialCtrl.render();
    else if (tab === 'lab') arenaCtrl.drawNow();
  };

  const editorCtrl = new ChipEditorController(root.querySelector('#editorMount')!, initialProg, {
    onProgramChange: (prog) => {
      // Auto-sync live edits back to campaign if this program ID exists in campaign
      if (campaign.programs[prog.id]) {
        campaign.programs[prog.id] = cloneProgram(prog);
        persistCampaign();
      }
      arenaCtrl?.onProgramOrSelectionChanged(false);
    },
    onSelectionChange: () => arenaCtrl?.drawNow()
  });

  arenaCtrl = new ArenaPanelController(root.querySelector('#arenaMount')!, {
    getPlayerProgram: () => editorCtrl.getProgram(),
    getSelectedCell: () => editorCtrl.getSelectedCell(),
    onTraceUpdated: (trace) => editorCtrl.updateLiveTrace(trace),
    onHardwareChanged: (hw) => editorCtrl.setHardwareContext(hw)
  });
  editorCtrl.setHardwareContext(arenaCtrl.getHardwareContext());

  // Program dropdown (lists all campaign + saved programs)
  const savedSelect = root.querySelector<HTMLSelectElement>('#topSaved')!;
  const refreshProgramDropdown = (selectedId = '') => {
    const list = Object.values(campaign.programs).sort((a, b) => b.updatedAt - a.updatedAt);
    savedSelect.innerHTML = `<option value="">-- 選擇已存 AI 程式 (${list.length}) --</option>`;
    for (const p of list) {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = `${p.name} [${CPU_SPECS[p.cpuTier].width}×${CPU_SPECS[p.cpuTier].height}]`;
      if (p.id === selectedId) opt.selected = true;
      savedSelect.appendChild(opt);
    }
  };
  refreshProgramDropdown(initialProg.id);

  campaignCtrl = new CampaignPanelController(root.querySelector('#tab-campaign')!, {
    getCampaign: () => campaign,
    onCampaignMutated: () => {
      persistCampaign();
      garageCtrl?.render();
    },
    onResetCampaign: () => {
      const prevUserProgs = loadSavedPrograms();
      campaign = createNewCampaign();
      for (const p of Object.values(prevUserProgs)) {
        campaign.programs[p.id] = cloneProgram(p);
      }
      persistCampaign();
      refreshProgramDropdown();
      campaignCtrl.render();
      garageCtrl.render();
    },
    onLaunchLiveBattle: (title, subtitle, encounter) => {
      battleModal.open(title, subtitle, encounter, (res) => {
        applyBattleOutcome(campaign, encounter, res);
        persistCampaign();
        campaignCtrl.render();
        garageCtrl.render();
      });
    },
    onOpenGarage: () => switchTab('garage')
  });

  garageCtrl = new GaragePanelController(root.querySelector('#tab-garage')!, {
    getCampaign: () => campaign,
    onCampaignMutated: () => {
      persistCampaign();
      campaignCtrl.render();
    },
    onEditProgramInLab: (programId) => {
      const prog = campaign.programs[programId];
      if (prog) {
        editorCtrl.setProgram(prog, false);
        refreshProgramDropdown(prog.id);
        arenaCtrl.resetSimulation();
      }
      switchTab('lab');
    }
  });

  tutorialCtrl = new TutorialPanelController(root.querySelector('#tab-tutorial')!, {
    getCurrentLabProgram: () => editorCtrl.getProgram(),
    onLoadProgramToLab: (program) => {
      editorCtrl.setProgram(program, true);
      arenaCtrl.resetSimulation();
      switchTab('lab');
    },
    onRunLessonBattle: (encounter, lessonId) => {
      battleModal.open('🎓 實戰學院驗收戰', '使用你在「晶片實驗室」目前編輯的 AI 挑戰本課考官', encounter, (res) => {
        if (res.winner === 'player') {
          tutorialCtrl.markCompleted(lessonId);
        }
      });
    }
  });

  // Main navigation tabs
  root.querySelectorAll<HTMLButtonElement>('#mainNav button').forEach((btn) => {
    btn.addEventListener('click', () => {
      soundSynth.playUiClick();
      switchTab((btn.dataset.tab || 'campaign') as MainTab);
    });
  });

  // Sound toggle
  const soundBtn = root.querySelector<HTMLButtonElement>('#btnSound')!;
  soundBtn.addEventListener('click', () => {
    const next = !soundSynth.isEnabled();
    soundSynth.setEnabled(next);
    soundBtn.textContent = next ? '🔊 音效:開' : '🔇 音效:關';
    if (next) soundSynth.playUiClick();
  });

  // Theme switcher (Dark / Retro PS1 CRT Green / Light Engineering Blueprint)
  const themeSel = root.querySelector<HTMLSelectElement>('#btnTheme')!;
  const applyTheme = (t: string) => {
    document.documentElement.dataset.theme = t;
    document.documentElement.classList.toggle('light', t === 'light');
    try {
      window.localStorage.setItem('ch_remake_theme_v2', t);
    } catch {
      // Ignore restricted storage
    }
    arenaCtrl.invalidateThemeAndRedraw();
    garageCtrl?.invalidateTheme();
  };
  try {
    const savedTheme = window.localStorage.getItem('ch_remake_theme_v2');
    if (savedTheme && ['dark', 'retro', 'light'].includes(savedTheme)) {
      themeSel.value = savedTheme;
      applyTheme(savedTheme);
    }
  } catch {
    // Default dark
  }
  themeSel.addEventListener('change', () => {
    soundSynth.playUiClick();
    applyTheme(themeSel.value);
  });

  // Preset loader (auto-equips matching showcase hardware for v3.0 specialty builds!)
  const presetSelect = root.querySelector<HTMLSelectElement>('#topPreset')!;
  presetSelect.addEventListener('change', () => {
    const v = presetSelect.value;
    if (!v) return;
    const prog =
      v === '__empty__'
        ? createEmptyProgram(`user_${Date.now()}`, '自訂晶片程式', 'standard')
        : buildPresetProgram(v as PresetId);
    editorCtrl.setProgram(prog, true);
    if (v === 'sniper_aegis') {
      arenaCtrl.applyLoadout({ chassisId: 'quad', primaryWeapon: 'laser', secondaryWeapon: 'emp', auxModule: 'shield', armorType: 'standard' });
    } else if (v === 'blade_assassin') {
      arenaCtrl.applyLoadout({ chassisId: 'light', primaryWeapon: 'blade', secondaryWeapon: 'emp', auxModule: 'ecm', armorType: 'composite' });
    } else if (v === 'mortar_ewar') {
      arenaCtrl.applyLoadout({ chassisId: 'quad', primaryWeapon: 'plasma', secondaryWeapon: 'mortar', auxModule: 'ecm', armorType: 'reactive' });
    } else {
      arenaCtrl.resetSimulation();
    }
    presetSelect.value = '';
  });

  // Saved program selector
  savedSelect.addEventListener('change', () => {
    const id = savedSelect.value;
    if (!id || !campaign.programs[id]) return;
    editorCtrl.setProgram(campaign.programs[id], true);
    arenaCtrl.resetSimulation();
  });

  // Sync save back to campaign + localStorage
  root.querySelector('#btnSyncCampaign')!.addEventListener('click', () => {
    const cur = cloneProgram(editorCtrl.getProgram());
    cur.updatedAt = Date.now();
    campaign.programs[cur.id] = cur;
    saveProgramToLibrary(cur);
    persistCampaign();
    refreshProgramDropdown(cur.id);
    garageCtrl.render();
    soundSynth.playUiClick();
  });

  // Save As new named blueprint
  root.querySelector('#btnSaveAs')!.addEventListener('click', () => {
    const cur = editorCtrl.getProgram();
    const name = window.prompt('請輸入新 AI 藍圖名稱（將自動同步至機體改裝廠）：', `${cur.name} 改`);
    if (!name || !name.trim()) return;
    const next: ChipProgram = {
      ...cloneProgram(cur),
      id: `user_${Date.now()}`,
      name: name.trim(),
      updatedAt: Date.now()
    };
    campaign.programs[next.id] = next;
    saveProgramToLibrary(next);
    persistCampaign();
    editorCtrl.setProgram(next, false);
    refreshProgramDropdown(next.id);
    garageCtrl.render();
    soundSynth.playUiClick();
  });

  // Delete blueprint (only user_ custom ones to keep built-in campaign programs safe)
  root.querySelector('#btnDelBp')!.addEventListener('click', () => {
    const id = savedSelect.value;
    if (!id) return;
    if (!id.startsWith('user_') && !id.startsWith('imported_')) {
      window.alert('內建範本不可刪除，僅可刪除自己另存或匯入的藍圖。');
      return;
    }
    delete campaign.programs[id];
    deleteProgramFromLibrary(id);
    persistCampaign();
    refreshProgramDropdown();
    garageCtrl.render();
  });

  // JSON Export / Import modal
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
      const tier: CpuTier = parsed.cpuTier && CPU_SPECS[parsed.cpuTier] ? parsed.cpuTier : 'standard';
      if (!Array.isArray(parsed.mainGrid) || parsed.mainGrid.length === 0) {
        throw new Error('JSON 缺少有效的 mainGrid 晶片盤資料');
      }
      const next: ChipProgram = {
        id: `imported_${Date.now()}`,
        name: parsed.name || '匯入的晶片程式',
        cpuTier: tier,
        mainGrid: parsed.mainGrid,
        subA: parsed.subA,
        subB: parsed.subB,
        updatedAt: Date.now()
      };
      campaign.programs[next.id] = cloneProgram(next);
      saveProgramToLibrary(next);
      persistCampaign();
      editorCtrl.setProgram(next, true);
      refreshProgramDropdown(next.id);
      arenaCtrl.resetSimulation();
      jsonModal.classList.add('ch-hidden');
    } catch (err) {
      jsonMsg.textContent = `匯入失敗：${err instanceof Error ? err.message : String(err)}`;
    }
  });

  // Global keyboard shortcuts (active only on Lab tab)
  window.addEventListener('keydown', (e) => {
    if (activeTab !== 'lab') return;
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
  window.addEventListener('resize', () => {
    if (activeTab === 'lab') arenaCtrl.drawNow();
  });
}
