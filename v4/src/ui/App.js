function mountApp(root) {
  let campaign = loadCampaignState();
  // Merge any user-saved V4 standalone programs into campaign's program library
  const userSaved = loadSavedPrograms();
  for (const p of Object.values(userSaved)) {
    if (!campaign.programs[p.id]) campaign.programs[p.id] = cloneProgram(p);
  }
  saveCampaignState(campaign);

  let activeTab = 'campaign';
  const initialProg = campaign.programs.mod_v4_vanguard || buildPresetProgram('v4_vanguard');

  root.innerHTML = `
    <div class="ch-shell">
      <header class="ch-card ch-row-between ch-header">
        <div>
          <div class="ch-row" style="gap: 8px; flex-wrap: nowrap;">
            <h1 class="ch-h1">CARNAGE HEART</h1>
            <span class="ch-badge ch-mono ch-header-badge-long">v4.1 · 手機橫屏 PWA · 4槽模組化IC · WebGL 3D</span>
          </div>
          <p class="ch-xs ch-muted ch-header-sub" style="margin: 2px 0 0;">
            自由混搭【防禦／輔助／走位／攻擊】模組 · 結晶冰柱／摩天大樓攔截迫擊砲 · 泥沼底盤差異減速 · 真 WebGL 3D 與觸控鏡頭
          </p>
        </div>

        <div class="ch-row" style="gap: 5px; flex-wrap: nowrap;">
          <nav id="mainNav" class="ch-tabs" aria-label="主功能分頁">
            <button class="ch-btn ch-btn-active" data-tab="campaign">🗺️ 木星大戰略</button>
            <button class="ch-btn" data-tab="garage">🔧 機體改裝廠</button>
            <button class="ch-btn" data-tab="lab">🔬 模組IC &amp; 3D戰場</button>
            <button class="ch-btn" data-tab="tutorial">🎓 實戰學院</button>
          </nav>
          <select id="btnTheme" class="ch-select" title="切換介面與 3D 戰場配色主題">
            <option value="dark">🌑 戰術深藍</option>
            <option value="retro">🟢 復古雷達綠</option>
            <option value="light">☀️ 工程淺色</option>
          </select>
          <button id="btnSound" class="ch-btn" title="切換 Web Audio 輕量合成音效">🔊 音效:開</button>
          <button id="btnFullscreen" class="ch-btn" title="切換全螢幕並鎖定橫屏（支援 Android Chrome / 桌機）">⛶ 全螢幕</button>
        </div>
      </header>

      <!-- TAB 1: Grand Strategy Campaign -->
      <section id="tab-campaign"></section>

      <!-- TAB 2: OKE Garage -->
      <section id="tab-garage" class="ch-hidden"></section>

      <!-- TAB 3: Modular IC Lab & Large 3D Battlefield -->
      <section id="tab-lab" class="ch-stack ch-hidden">
        <div class="ch-card ch-row-between">
          <div class="ch-row" style="gap: 6px;">
            <strong class="ch-xs">V4 範例組合：</strong>
            <select id="topPreset" class="ch-select" title="載入 V4 簡潔範例組合">
              <option value="">-- 載入 V4 起手範本 (4組) --</option>
              ${Object.values(V4_STARTER_PRESETS)
                .map((t) => `<option value="${t.id}">${t.name}</option>`)
                .join('')}
              <option value="__empty__">清空為空白標準晶片盤</option>
            </select>
            <select id="topSaved" class="ch-select" title="戰役與個人 AI 藍圖庫"></select>
          </div>
          <div class="ch-row" style="gap: 6px;">
            <div id="labViewBar" class="ch-lab-view-bar" title="切換橫屏檢視比例">
              <button class="ch-btn ch-btn-sm ch-btn-active" data-labview="split">⚖️ 並排</button>
              <button class="ch-btn ch-btn-sm" data-labview="arena">🎥 全寬戰場</button>
              <button class="ch-btn ch-btn-sm" data-labview="editor">🔬 全寬IC</button>
            </div>
            <button id="btnSyncCampaign" class="ch-btn ch-btn-primary" title="儲存並即時套用至戰役中所有使用此 AI 的現役 OKE">💾 儲存同步</button>
            <button id="btnSaveAs" class="ch-btn">另存藍圖</button>
            <button id="btnDelBp" class="ch-btn ch-btn-danger">刪藍圖</button>
            <button id="btnJson" class="ch-btn">匯出／匯入</button>
          </div>
        </div>

        <main id="labMainGrid" class="ch-main-grid">
          <section id="arenaMount" class="ch-stack"></section>
          <section id="editorMount" class="ch-stack"></section>
        </main>
      </section>

      <!-- TAB 4: 5-Lesson Interactive Tutorial -->
      <section id="tab-tutorial" class="ch-hidden"></section>
    </div>

    <!-- Portrait Rotate Helper (shown on mobile portrait unless dismissed) -->
    <div id="rotateOverlay" class="ch-rotate-overlay" role="dialog" aria-label="建議切換為橫屏模式">
      <div class="ch-rotate-card">
        <div class="ch-rotate-phone" aria-hidden="true"></div>
        <strong style="font-size: 16px;">請將手機橫放（橫屏模式）</strong>
        <p class="ch-xs ch-muted" style="margin: 0; line-height: 1.55;">
          《Carnage Heart》V4.1 針對手機橫屏最佳化，橫放後可左右並排檢視 3D 戰場、星圖與 OKE 晶片盤。<br/>
          💡 點擊瀏覽器「加入主畫面」即可全螢幕離線遊玩！
        </p>
        <button id="btnDismissRotate" class="ch-btn ch-btn-primary">仍以直屏繼續</button>
      </div>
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

  const battleModal = new LiveBattleModal(root.querySelector('#liveBattleModal') );

  let arenaCtrl                       ;
  let campaignCtrl                          ;
  let garageCtrl                        ;
  let tutorialCtrl                          ;

  const persistCampaign = () => {
    saveCampaignState(campaign);
  };

  const switchTab = (tab         ) => {
    activeTab = tab;
    (['campaign', 'garage', 'lab', 'tutorial']             ).forEach((t) => {
      root.querySelector(`#tab-${t}`) .classList.toggle('ch-hidden', t !== tab);
    });
    root.querySelectorAll                   ('#mainNav button').forEach((b) => {
      b.classList.toggle('ch-btn-active', b.dataset.tab === tab);
    });
    if (tab === 'campaign') campaignCtrl.render();
    else if (tab === 'garage') garageCtrl.render();
    else if (tab === 'tutorial') tutorialCtrl.render();
    else if (tab === 'lab') arenaCtrl.drawNow();
  };

  const editorCtrl = new ChipEditorController(root.querySelector('#editorMount') , initialProg, {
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

  arenaCtrl = new ArenaPanelController(root.querySelector('#arenaMount') , {
    getPlayerProgram: () => editorCtrl.getProgram(),
    getSelectedCell: () => editorCtrl.getSelectedCell(),
    onTraceUpdated: (trace) => editorCtrl.updateLiveTrace(trace),
    onHardwareChanged: (hw) => editorCtrl.setHardwareContext(hw)
  });
  editorCtrl.setHardwareContext(arenaCtrl.getHardwareContext());

  // Program dropdown (lists all campaign + saved programs)
  const savedSelect = root.querySelector                   ('#topSaved') ;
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

  campaignCtrl = new CampaignPanelController(root.querySelector('#tab-campaign') , {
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

  garageCtrl = new GaragePanelController(root.querySelector('#tab-garage') , {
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

  tutorialCtrl = new TutorialPanelController(root.querySelector('#tab-tutorial') , {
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
  root.querySelectorAll                   ('#mainNav button').forEach((btn) => {
    btn.addEventListener('click', () => {
      soundSynth.playUiClick();
      switchTab((btn.dataset.tab || 'campaign')           );
    });
  });

  // Sound toggle
  const soundBtn = root.querySelector                   ('#btnSound') ;
  soundBtn.addEventListener('click', () => {
    const next = !soundSynth.isEnabled();
    soundSynth.setEnabled(next);
    soundBtn.textContent = next ? '🔊 音效:開' : '🔇 音效:關';
    if (next) soundSynth.playUiClick();
  });

  // Theme switcher (Dark / Retro PS1 CRT Green / Light Engineering Blueprint)
  const themeSel = root.querySelector                   ('#btnTheme') ;
  const applyTheme = (t        ) => {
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

  // V4 Starter template loader (auto-equips matching showcase hardware!)
  const presetSelect = root.querySelector('#topPreset');
  presetSelect.addEventListener('change', () => {
    const v = presetSelect.value;
    if (!v) return;
    if (v === '__empty__') {
      const prog = createEmptyProgram(`user_${Date.now()}`, '自訂晶片程式', 'standard');
      editorCtrl.setProgram(prog, true);
      editorCtrl.setEditorViewMode('grid');
      arenaCtrl.resetSimulation();
    } else {
      const tpl = V4_STARTER_PRESETS[v] || V4_STARTER_PRESETS.v4_vanguard;
      const prog = buildPresetProgram(tpl.id);
      editorCtrl.setProgram(prog, true);
      arenaCtrl.applyLoadout({
        chassisId: tpl.chassisId,
        primaryWeapon: tpl.primaryWeapon,
        secondaryWeapon: tpl.secondaryWeapon,
        auxModule: tpl.auxModule,
        armorType: tpl.armorType
      });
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
  root.querySelector('#btnSyncCampaign') .addEventListener('click', () => {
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
  root.querySelector('#btnSaveAs') .addEventListener('click', () => {
    const cur = editorCtrl.getProgram();
    const name = window.prompt('請輸入新 AI 藍圖名稱（將自動同步至機體改裝廠）：', `${cur.name} 改`);
    if (!name || !name.trim()) return;
    const next              = {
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
  root.querySelector('#btnDelBp') .addEventListener('click', () => {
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
  const jsonModal = root.querySelector('#jsonModal') ;
  const jsonArea = root.querySelector                     ('#jsonArea') ;
  const jsonMsg = root.querySelector('#jsonMsg') ;

  root.querySelector('#btnJson') .addEventListener('click', () => {
    jsonArea.value = JSON.stringify(editorCtrl.getProgram(), null, 2);
    jsonMsg.textContent = '';
    jsonModal.classList.remove('ch-hidden');
  });
  root.querySelector('#btnCloseJson') .addEventListener('click', () => jsonModal.classList.add('ch-hidden'));
  root.querySelector('#btnCopyJson') .addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(jsonArea.value);
      jsonMsg.textContent = '已複製到剪貼簿！';
    } catch {
      jsonArea.select();
      jsonMsg.textContent = '請按 Ctrl+C 複製選取內容。';
    }
  });
  root.querySelector('#btnApplyJson') .addEventListener('click', () => {
    try {
      const parsed = JSON.parse(jsonArea.value)                        ;
      const tier          = parsed.cpuTier && CPU_SPECS[parsed.cpuTier] ? parsed.cpuTier : 'standard';
      if (!Array.isArray(parsed.mainGrid) || parsed.mainGrid.length === 0) {
        throw new Error('JSON 缺少有效的 mainGrid 晶片盤資料');
      }
      const next              = {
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
    const tag = (e.target                      )?.tagName;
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

  // Fullscreen + Landscape Orientation Lock (Android Chrome / Desktop)
  const fsBtn = root.querySelector('#btnFullscreen');
  const canFullscreen =
    typeof document !== 'undefined' &&
    Boolean(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
  if (!canFullscreen) {
    document.body.classList.add('ch-no-fs');
  } else if (fsBtn) {
    const syncFsLabel = () => {
      const inFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
      fsBtn.textContent = inFs ? '⛶ 退出全螢幕' : '⛶ 全螢幕';
    };
    fsBtn.addEventListener('click', async () => {
      soundSynth.playUiClick();
      const inFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
      try {
        if (!inFs) {
          const req = document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen;
          await req.call(document.documentElement);
          if (screen.orientation && typeof screen.orientation.lock === 'function') {
            screen.orientation.lock('landscape').catch(() => {});
          }
        } else {
          const exit = document.exitFullscreen || document.webkitExitFullscreen;
          await exit.call(document);
        }
      } catch {
        // Safe no-op if browser restricts fullscreen or orientation lock
      }
      syncFsLabel();
    });
    document.addEventListener('fullscreenchange', syncFsLabel);
    document.addEventListener('webkitfullscreenchange', syncFsLabel);
  }

  // Lab Landscape View Switcher (Split / Full-Width Arena / Full-Width IC)
  const labGridEl = root.querySelector('#labMainGrid');
  root.querySelectorAll('#labViewBar button').forEach((btn) => {
    btn.addEventListener('click', () => {
      soundSynth.playUiClick();
      const mode = btn.dataset.labview || 'split';
      root.querySelectorAll('#labViewBar button').forEach((b) => b.classList.toggle('ch-btn-active', b === btn));
      labGridEl.classList.toggle('is-focus-arena', mode === 'arena');
      labGridEl.classList.toggle('is-focus-editor', mode === 'editor');
      requestAnimationFrame(() => {
        arenaCtrl.drawNow();
        editorCtrl.renderGrid();
      });
    });
  });

  // Portrait Rotate Helper dismissal (remembered for this session)
  try {
    if (window.sessionStorage.getItem('ch_portrait_ok') === '1') {
      document.body.classList.add('ch-portrait-ok');
    }
  } catch {
    // Ignore restricted storage
  }
  root.querySelector('#btnDismissRotate')?.addEventListener('click', () => {
    soundSynth.playUiClick();
    document.body.classList.add('ch-portrait-ok');
    try {
      window.sessionStorage.setItem('ch_portrait_ok', '1');
    } catch {
      // Ignore
    }
  });

  window.addEventListener('themechange', () => arenaCtrl.invalidateThemeAndRedraw());
  const onViewportResize = () => {
    if (activeTab === 'lab') {
      arenaCtrl.drawNow();
      editorCtrl.renderGrid();
    }
  };
  window.addEventListener('resize', onViewportResize);
  window.addEventListener('orientationchange', () => {
    setTimeout(onViewportResize, 180);
  });
}
