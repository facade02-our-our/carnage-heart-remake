const ENEMY_SQUADS = {
  patrol: {
    id: 'patrol',
    label: '歐羅巴結晶冰原巡邏隊（入門）',
    desc: '基礎模組化 AI 雙足巡邏隊，適合測試 4 槽模組自由拼裝與冰原泥沼機動。',
    units: [
      { name: '冰原影隼-1', chassisId: 'light', primaryWeapon: 'mg', secondaryWeapon: 'none', modularConfig: { defense: 'none', aux: 'none', movement: 'mid_kiter', offense: 'pulse_missile', params: { engageDist: 330, heatLimit: 76, shieldHpPct: 80 } } },
      { name: '冰原先鋒-2', chassisId: 'balanced', primaryWeapon: 'mg', secondaryWeapon: 'missile', modularConfig: { defense: 'missile_dodge', aux: 'none', movement: 'mid_kiter', offense: 'pulse_missile', params: { engageDist: 340, heatLimit: 76, shieldHpPct: 80 } } },
      { name: '冰原影隼-3', chassisId: 'light', primaryWeapon: 'mg', secondaryWeapon: 'missile', modularConfig: { defense: 'none', aux: 'terrain_evade', movement: 'flank_skirmisher', offense: 'pulse_missile', params: { engageDist: 310, heatLimit: 76, shieldHpPct: 80 } } }
    ]
  },
  mud_hover: {
    id: 'mud_hover',
    label: '氣墊電戰迫擊隊（泥沼／曲射測試）',
    desc: '無視泥沼減速的高速氣墊「獵犬」搭配 ECM 電戰與越牆迫擊砲，測試高柱掩蔽與泥沼應對！',
    units: [
      { name: '電戰獵犬-1', chassisId: 'hover', primaryWeapon: 'mg', secondaryWeapon: 'mortar', auxModule: 'ecm', preset: 'v4_hover_ewar' },
      { name: '電戰獵犬-2', chassisId: 'hover', primaryWeapon: 'mg', secondaryWeapon: 'mortar', auxModule: 'ecm', preset: 'v4_hover_ewar' },
      { name: '突擊先鋒-3', chassisId: 'balanced', primaryWeapon: 'mg', secondaryWeapon: 'missile', preset: 'v4_vanguard' }
    ]
  },
  sniper_shield: {
    id: 'sniper_shield',
    label: '高地神盾狙擊陣（遠程 880m 測試）',
    desc: '在大戰場搶佔制高點，展開神盾並以 880m 瞬發狙擊雷射與 EMP 壓制正面推進！',
    units: [
      { name: '神盾鐵蜘蛛-1', chassisId: 'quad', primaryWeapon: 'laser', secondaryWeapon: 'emp', auxModule: 'shield', armorType: 'reactive', preset: 'v4_quad_sniper' },
      { name: '神盾鐵蜘蛛-2', chassisId: 'quad', primaryWeapon: 'laser', secondaryWeapon: 'emp', auxModule: 'shield', armorType: 'reactive', preset: 'v4_quad_sniper' },
      { name: '護衛獵犬-3', chassisId: 'hover', primaryWeapon: 'mg', secondaryWeapon: 'mortar', auxModule: 'ecm', preset: 'v4_hover_ewar' }
    ]
  },
  blade_assault: {
    id: 'blade_assault',
    label: '光束刃泥沼突襲隊（近戰破盾測試）',
    desc: '搭載「泥沼地形脫困」＋「貼身突進」＋「光束刃斬擊」的突擊小隊，專破能量護盾！',
    units: [
      { name: '光束影隼-1', chassisId: 'light', primaryWeapon: 'blade', secondaryWeapon: 'emp', auxModule: 'overdrive', armorType: 'composite', preset: 'v4_blade_striker' },
      { name: '光束影隼-2', chassisId: 'light', primaryWeapon: 'blade', secondaryWeapon: 'emp', auxModule: 'overdrive', armorType: 'composite', preset: 'v4_blade_striker' },
      { name: '電戰支援-3', chassisId: 'hover', primaryWeapon: 'mg', secondaryWeapon: 'mortar', auxModule: 'ecm', preset: 'v4_hover_ewar' }
    ]
  },
  hq_boss_squad: {
    id: 'hq_boss_squad',
    label: '企業總部核心王牌隊（BOSS 規格）',
    desc: '全高階 4 槽模組混編！結合小隊集火協同、神盾重砲、ECM 干擾與超遠狙擊，建議在企業總部廣場實測！',
    units: [
      { name: '赤紅死神 Ace', chassisId: 'balanced', primaryWeapon: 'plasma', secondaryWeapon: 'heavy_missile', auxModule: 'shield', armorType: 'composite', modularConfig: { defense: 'aegis_shield', aux: 'squad_focus', movement: 'mid_kiter', offense: 'plasma_cannon', params: { engageDist: 370, heatLimit: 72, shieldHpPct: 85 } } },
      { name: '蒼穹獵犬 Ace', chassisId: 'hover', primaryWeapon: 'mg', secondaryWeapon: 'emp', auxModule: 'ecm', armorType: 'composite', modularConfig: { defense: 'missile_dodge', aux: 'ecm_jammer', movement: 'flank_skirmisher', offense: 'emp_disrupt', params: { engageDist: 340, heatLimit: 74, shieldHpPct: 80 } } },
      { name: '鋼鐵堡壘 Ace', chassisId: 'heavy', primaryWeapon: 'laser', secondaryWeapon: 'heavy_missile', auxModule: 'shield', armorType: 'reactive', modularConfig: { defense: 'aegis_shield', aux: 'highground_scout', movement: 'artillery_hold', offense: 'sniper_laser', params: { engageDist: 470, heatLimit: 72, shieldHpPct: 85 } } }
    ]
  }
};
class ArenaPanelController {
                   root             ;
                   cb                     ;
          renderer                         ;
          sim                   ;

          arenaId = 'europa_icefield';
          squadSize            = 3;
          enemyPreset                     = 'patrol';
          chassisId            = 'balanced';
          primaryWeapon                  = 'mg';
          secondaryWeapon                    = 'missile';
          auxModule              = 'none';
          armorType              = 'standard';
          seed = 2026;
          quality                  = 'high';

          running = false;
          speed = 1;
          rafId                = null;
          lastFrameTs = 0;
          lastTelemetryTick = -1;
          focusedMechId = 'player_0';
          showRadar = true;
          showVectors = true;
          showThreat = true;

  constructor(root             , cb                     ) {
    this.root = root;
    this.cb = cb;
    try {
      const savedQ = window.localStorage.getItem('ch_remake_quality_v3');
      if (savedQ === 'light' || savedQ === 'high') this.quality = savedQ;
    } catch {
      // Ignore restricted storage
    }
    this.mountSkeleton();
    this.renderer = new BattleViewportRenderer(this.root.querySelector                   ('#arCanvas') , {
      onPickMech: (mechId) => {
        this.focusedMechId = mechId;
        this.updateTelemetryUI();
        const picked = this.sim.state.mechs.find((m) => m.id === mechId);
        if (picked && picked.team === 'player') this.cb.onTraceUpdated(picked.lastTrace);
        this.drawNow();
      }
    });
    this.renderer.setQuality(this.quality);
    this.resetSimulation();
  }

         getHardwareContext()                      {
    return {
      chassisId: this.chassisId,
      primaryWeapon: this.primaryWeapon,
      secondaryWeapon: this.secondaryWeapon,
      auxModule: this.auxModule
    };
  }

         applyLoadout(loadout   
                          
                                    
                                        
                            
                            
   )       {
    if (loadout.chassisId) this.chassisId = loadout.chassisId;
    if (loadout.primaryWeapon) this.primaryWeapon = loadout.primaryWeapon;
    if (loadout.secondaryWeapon) this.secondaryWeapon = loadout.secondaryWeapon;
    if (loadout.auxModule) this.auxModule = loadout.auxModule;
    if (loadout.armorType) this.armorType = loadout.armorType;
    this.syncHardwareSelectValues();
    this.resetSimulation();
  }

          syncHardwareSelectValues()       {
    const setVal = (id        , v        ) => {
      const el = this.root.querySelector                   (id);
      if (el) el.value = v;
    };
    setVal('#arChassis', this.chassisId);
    setVal('#arPriWep', this.primaryWeapon);
    setVal('#arSecWep', this.secondaryWeapon);
    setVal('#arAux', this.auxModule);
    setVal('#arArmor', this.armorType);
  }

         isRunning()          {
    return this.running;
  }

         togglePlayPause()       {
    if (this.sim.state.winner) {
      this.resetSimulation();
      this.startLoop();
      return;
    }
    if (this.running) this.stopLoop();
    else this.startLoop();
  }

         onProgramOrSelectionChanged(resetOnlyIfIdle = false)       {
    this.updateHardwareCostBadge();
    if (resetOnlyIfIdle && !this.running && this.sim.state.tickCount === 0) {
      this.resetSimulation();
    } else {
      const prog = this.cb.getPlayerProgram();
      for (const m of this.sim.state.mechs) {
        if (m.team === 'player') m.program = prog;
      }
      this.drawNow();
    }
  }

         invalidateThemeAndRedraw()       {
    this.renderer.invalidateTheme();
    this.drawNow();
  }

         drawNow()       {
    if (!this.sim) return;
    this.renderer.render(this.sim.state, {
      showRadar: this.showRadar,
      showVectors: this.showVectors,
      showThreat: this.showThreat,
      focusedMechId: this.focusedMechId,
      selectedCell: this.cb.getSelectedCell()
    });
  }

          buildSpawnConfigs()                                                             {
    const prog = this.cb.getPlayerProgram();
    const ch = CHASSIS_CATALOG[this.chassisId];
    const players                    = [];
    for (let i = 0; i < this.squadSize; i++) {
      players.push({
        id: `player_${i}`,
        name: this.squadSize === 1 ? `我方 ${ch.shortName}` : `我方 ${i + 1}號`,
        team: 'player',
        chassisId: this.chassisId,
        primaryWeapon: this.primaryWeapon,
        secondaryWeapon: this.secondaryWeapon,
        auxModule: this.auxModule,
        armorType: this.armorType,
        program: prog
      });
    }

    const tmpl = ENEMY_SQUADS[this.enemyPreset] || ENEMY_SQUADS.patrol;
    const enemies = tmpl.units.slice(0, this.squadSize).map((u, i) => ({
      id: `enemy_${i}`,
      name: u.name,
      team: 'enemy',
      chassisId: u.chassisId,
      primaryWeapon: u.primaryWeapon,
      secondaryWeapon: u.secondaryWeapon,
      auxModule: u.auxModule ?? 'none',
      armorType: u.armorType ?? 'standard',
      program: buildEnemyModularProgram(u)
    }));

    return { players, enemies };
  }

  resetSimulation() {
    this.stopLoop();
    const arena = ARENA_CATALOG[this.arenaId] || ARENA_CATALOG.europa_icefield;
    const { players, enemies } = this.buildSpawnConfigs();
    this.sim = new BattleSimulation(arena, players, enemies, this.seed, { emitVfx: true });
    this.focusedMechId = 'player_0';
    this.lastTelemetryTick = -1;
    this.hideResultOverlay();
    this.updateHardwareCostBadge();
    this.updateEnemyBrief();
    this.updateTelemetryUI();
    this.cb.onTraceUpdated([]);
    this.cb.onHardwareChanged?.(this.getHardwareContext());
    this.drawNow();
  }

          startLoop()       {
    if (this.running) return;
    this.running = true;
    this.lastFrameTs = 0;
    this.updatePlaybackButtons();
    const tickFrame = (ts        ) => {
      if (!this.running) return;
      if (!this.lastFrameTs) this.lastFrameTs = ts;
      const rawDt = Math.min(0.05, (ts - this.lastFrameTs) / 1000);
      this.lastFrameTs = ts;

      const prevProj = this.sim.state.projectiles.length;
      const prevBeams = this.sim.state.beams.length;
      const prevSlashes = this.sim.state.slashes.length;
      const prevShocks = this.sim.state.shockwaves.length;
      const prevAlive = this.sim.state.mechs.filter((m) => m.alive).length;

      const scaled = rawDt * this.speed;
      const subSteps = Math.max(1, Math.ceil(scaled / FIXED_PHYSICS_DT));
      const stepDt = scaled / subSteps;
      for (let i = 0; i < subSteps; i++) {
        this.sim.step(stepDt);
        if (this.sim.state.winner) break;
      }

      if (this.sim.state.beams.length > prevBeams) soundSynth.playShot('laser');
      if (this.sim.state.slashes.length > prevSlashes) soundSynth.playShot('blade');
      if (this.sim.state.projectiles.length > prevProj) {
        const newest = this.sim.state.projectiles[this.sim.state.projectiles.length - 1];
        if (newest) soundSynth.playShot(newest.kind);
      }
      if (this.sim.state.shockwaves.length > prevShocks) {
        const latestSw = this.sim.state.shockwaves[this.sim.state.shockwaves.length - 1];
        if (latestSw?.colorKey === 'emp') soundSynth.playEcmPulse();
      }
      if (this.sim.state.mechs.filter((m) => m.alive).length < prevAlive) {
        soundSynth.playExplosion();
      }

      this.drawNow();

      // Throttle DOM telemetry & grid highlighting to 10Hz AI ticks (low-spec PC optimization!)
      if (this.sim.state.tickCount !== this.lastTelemetryTick || this.sim.state.winner) {
        this.lastTelemetryTick = this.sim.state.tickCount;
        this.updateTelemetryUI();
        const focused = this.getFocusedPlayerMech();
        this.cb.onTraceUpdated(focused?.lastTrace ?? []);
      }

      if (this.sim.state.winner) {
        this.stopLoop();
        const res = this.sim.getResult();
        soundSynth.playVictory(res.winner === 'player');
        this.showResultOverlay(res, null);
        return;
      }
      this.rafId = requestAnimationFrame(tickFrame);
    };
    this.rafId = requestAnimationFrame(tickFrame);
  }

          stopLoop()       {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.updatePlaybackButtons();
  }

          stepOneTick()       {
    if (this.running || this.sim.state.winner) return;
    const startTick = this.sim.state.tickCount;
    for (let i = 0; i < 8; i++) {
      this.sim.step(AI_TICK_DT / 6);
      if (this.sim.state.tickCount > startTick || this.sim.state.winner) break;
    }
    this.updateTelemetryUI();
    const focused = this.getFocusedPlayerMech();
    this.cb.onTraceUpdated(focused?.lastTrace ?? []);
    this.drawNow();
    if (this.sim.state.winner) {
      this.showResultOverlay(this.sim.getResult(), null);
    }
  }

          runInstantAutoResolve()       {
    this.stopLoop();
    const arena = ARENA_CATALOG[this.arenaId] || ARENA_CATALOG.europa_depot;
    const { players, enemies } = this.buildSpawnConfigs();
    const t0 = performance.now();
    const res = autoResolveBattle(arena, players, enemies, this.seed);
    const ms = performance.now() - t0;
    this.showResultOverlay(res, ms);
  }

          getFocusedPlayerMech() {
    const picked = this.sim.state.mechs.find((m) => m.id === this.focusedMechId);
    if (picked && picked.team === 'player') return picked;
    return (
      this.sim.state.mechs.find((m) => m.team === 'player' && m.alive) ||
      this.sim.state.mechs.find((m) => m.team === 'player') ||
      null
    );
  }

          mountSkeleton()       {
    const arenaOpts = Object.values(ARENA_CATALOG)
      .map((a) => `<option value="${a.id}" ${a.id === this.arenaId ? 'selected' : ''}>${a.name}</option>`)
      .join('');
    const enemyOpts = Object.values(ENEMY_SQUADS)
      .map((e) => `<option value="${e.id}" ${e.id === this.enemyPreset ? 'selected' : ''}>${e.label}</option>`)
      .join('');
    const chassisOpts = Object.values(CHASSIS_CATALOG)
      .map((c) => `<option value="${c.id}" ${c.id === this.chassisId ? 'selected' : ''}>${c.name}</option>`)
      .join('');
    const priOpts = Object.values(PRIMARY_WEAPONS)
      .map((w) => `<option value="${w.id}" ${w.id === this.primaryWeapon ? 'selected' : ''}>${w.name}</option>`)
      .join('');
    const secOpts = Object.values(SECONDARY_WEAPONS)
      .map((w) => `<option value="${w.id}" ${w.id === this.secondaryWeapon ? 'selected' : ''}>${w.name}</option>`)
      .join('');
    const auxOpts = Object.values(AUX_MODULES)
      .map((x) => `<option value="${x.id}" ${x.id === this.auxModule ? 'selected' : ''}>${x.name}</option>`)
      .join('');
    const armorOpts = Object.values(ARMOR_TYPES)
      .map((a) => `<option value="${a.id}" ${a.id === this.armorType ? 'selected' : ''}>${a.name}</option>`)
      .join('');

    this.root.innerHTML = `
      <div class="ch-card ch-stack-sm">
        <div class="ch-row-between">
          <div class="ch-row" style="gap: 8px;">
            <label class="ch-xs ch-muted ch-row" style="gap: 4px;">
              <span>戰場</span>
              <select id="arArena" class="ch-select">${arenaOpts}</select>
            </label>
            <label class="ch-xs ch-muted ch-row" style="gap: 4px;">
              <span>規模</span>
              <select id="arSize" class="ch-select">
                <option value="1">1v1 單挑</option>
                <option value="2">2v2 雙機</option>
                <option value="3" selected>3v3 小隊</option>
              </select>
            </label>
            <label class="ch-xs ch-muted ch-row" style="gap: 4px;">
              <span>敵方陣容</span>
              <select id="arEnemy" class="ch-select">${enemyOpts}</select>
            </label>
          </div>
          <div class="ch-row" style="gap: 4px;">
            <span id="arSeedLabel" class="ch-badge ch-mono">種子 #${this.seed}</span>
            <button id="arNewSeed" class="ch-btn ch-btn-sm" title="換一組確定性隨機種子">🎲 換種子</button>
          </div>
        </div>
        <div id="arEnemyDesc" class="ch-xs ch-muted"></div>
        <div class="ch-row-between ch-divider-top" style="gap: 6px;">
          <div class="ch-row" style="gap: 5px;">
            <select id="arChassis" class="ch-select" title="我方 OKE 底盤">${chassisOpts}</select>
            <select id="arPriWep" class="ch-select" title="主武器">${priOpts}</select>
            <select id="arSecWep" class="ch-select" title="副武器">${secOpts}</select>
            <select id="arAux" class="ch-select" title="輔助／特裝模組">${auxOpts}</select>
            <select id="arArmor" class="ch-select" title="裝甲調校">${armorOpts}</select>
          </div>
          <span id="arCostBadge" class="ch-badge ch-mono"></span>
        </div>
      </div>

      <div class="ch-card ch-stack-sm">
        <div class="ch-row-between">
          <div class="ch-row" style="gap: 6px;">
            <button id="arPlay" class="ch-btn ch-btn-primary">▶ 開始對戰</button>
            <button id="arStep" class="ch-btn" title="推進 1 個 AI 週期 (0.1s)">⏭ 單步</button>
            <button id="arReset" class="ch-btn">↺ 重置</button>
            <button id="arInstant" class="ch-btn" title="背景執行完整確定性物理演算，模擬大戰略極速結算">⚡ 極速演算</button>
          </div>
          <div class="ch-tabs">
            <button class="ch-btn ch-btn-sm ar-speed" data-s="0.25">0.25x</button>
            <button class="ch-btn ch-btn-sm ar-speed" data-s="0.5">0.5x</button>
            <button class="ch-btn ch-btn-sm ar-speed ch-btn-active" data-s="1">1x</button>
            <button class="ch-btn ch-btn-sm ar-speed" data-s="2">2x</button>
          </div>
        </div>

        <div class="ch-row-between ch-xs ch-muted ch-divider-bottom">
          <div class="ch-row" style="gap: 6px;">
            <div class="ch-tabs" title="切換 3D 立體鏡頭或 2D 經典俯視">
              <button class="ch-btn ch-btn-sm ar-cam ch-btn-active" data-cam="3d-tactical">🎥 3D斜視</button>
              <button class="ch-btn ch-btn-sm ar-cam" data-cam="3d-follow">🎯 3D追尾</button>
              <button class="ch-btn ch-btn-sm ar-cam" data-cam="3d-cinematic">🎬 3D低角</button>
              <button class="ch-btn ch-btn-sm ar-cam" data-cam="2d">📐 2D俯視</button>
            </div>
            <button id="arCamReset" class="ch-btn ch-btn-sm" title="重置 3D 鏡頭角度與位置">⌖ 歸位</button>
            <button id="arQuality" class="ch-btn ch-btn-sm" title="老舊內顯筆電或手機可切至「輕量 60FPS」省電並維持順暢">
              ${this.quality === 'high' ? '✨ 高畫質' : '⚡ 輕量60FPS'}
            </button>
            <label class="ch-row" style="gap: 4px; cursor: pointer;"><input id="arOptRadar" type="checkbox" checked />雷達</label>
            <label class="ch-row" style="gap: 4px; cursor: pointer;"><input id="arOptVec" type="checkbox" checked />鎖定</label>
            <label class="ch-row" style="gap: 4px; cursor: pointer;"><input id="arOptThreat" type="checkbox" checked />預警</label>
          </div>
          <span id="arClock" class="ch-mono">00.0s · Tick #0</span>
        </div>

        <div class="ch-canvas-wrap">
          <canvas id="arCanvas" class="ch-canvas"></canvas>
          <div id="arOverlay" class="ch-overlay ch-hidden">
            <div class="ch-overlay-card">
              <div id="arResTitle" style="font-size: 18px; font-weight: 700;"></div>
              <p id="arResSub" class="ch-xs ch-muted" style="margin: 0;"></p>
              <div id="arResStats" class="ch-res-stats ch-mono ch-xs"></div>
              <div class="ch-row" style="justify-content: center; gap: 8px;">
                <button id="arRematch" class="ch-btn ch-btn-primary">再戰一次（同種子）</button>
                <button id="arCloseOv" class="ch-btn">檢視戰場</button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="ch-card ch-stack-sm">
        <div class="ch-row-between">
          <div class="ch-row" style="gap: 6px;">
            <strong class="ch-xs">小隊監控與除錯目標</strong>
            <div id="arUnitTabs" class="ch-tabs"></div>
          </div>
          <div id="arFlagsBar" class="ch-row ch-mono ch-xs" style="gap: 4px;"></div>
        </div>
        <div id="arSquadMeters" class="ch-squad-grid"></div>
        <div class="ch-trace-box">
          <div class="ch-row-between ch-xs" style="margin-bottom: 4px;">
            <strong>即時執行軌跡（含主盤／副程式跳轉）</strong>
            <span id="arActionSummary" class="ch-mono ch-muted">待機</span>
          </div>
          <div id="arTraceText" class="ch-mono ch-xs ch-muted">
            按下「▶ 開始對戰」或「⏭ 單步」，這裡將即時列出監控機甲本週期走過的主盤與副程式晶片。
          </div>
        </div>
      </div>
    `;

    // Wire camera mode & quality buttons
    this.root.querySelectorAll                   ('.ar-cam').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.renderer.setMode((btn.dataset.cam || '3d-tactical')            );
        this.root.querySelectorAll('.ar-cam').forEach((b) => b.classList.remove('ch-btn-active'));
        btn.classList.add('ch-btn-active');
      });
    });

    this.root.querySelector('#arCamReset')?.addEventListener('click', () => {
      this.renderer.resetCamera();
    });

    const qualBtn = this.root.querySelector                   ('#arQuality') ;
    qualBtn.addEventListener('click', () => {
      this.quality = this.quality === 'high' ? 'light' : 'high';
      qualBtn.textContent = this.quality === 'high' ? '✨ 高畫質' : '⚡ 輕量60FPS';
      this.renderer.setQuality(this.quality);
      try {
        window.localStorage.setItem('ch_remake_quality_v3', this.quality);
      } catch {
        // Ignore restricted storage
      }
    });

    // Wire selector events
    this.root.querySelector                   ('#arArena') .addEventListener('change', (e) => {
      this.arenaId = (e.target                     ).value;
      this.resetSimulation();
    });
    this.root.querySelector                   ('#arSize') .addEventListener('change', (e) => {
      this.squadSize = Number((e.target                     ).value)             ;
      this.resetSimulation();
    });
    this.root.querySelector                   ('#arEnemy') .addEventListener('change', (e) => {
      this.enemyPreset = (e.target                     ).value                      ;
      this.resetSimulation();
    });
    this.root.querySelector                   ('#arChassis') .addEventListener('change', (e) => {
      this.chassisId = (e.target                     ).value             ;
      this.resetSimulation();
    });
    this.root.querySelector                   ('#arPriWep') .addEventListener('change', (e) => {
      this.primaryWeapon = (e.target                     ).value                   ;
      this.resetSimulation();
    });
    this.root.querySelector                   ('#arSecWep') .addEventListener('change', (e) => {
      this.secondaryWeapon = (e.target                     ).value                     ;
      this.resetSimulation();
    });
    this.root.querySelector                   ('#arAux') .addEventListener('change', (e) => {
      this.auxModule = (e.target                     ).value               ;
      this.resetSimulation();
    });
    this.root.querySelector                   ('#arArmor') .addEventListener('change', (e) => {
      this.armorType = (e.target                     ).value               ;
      this.resetSimulation();
    });
    this.root.querySelector('#arNewSeed') .addEventListener('click', () => {
      this.seed = Math.floor(1000 + Math.random() * 89999);
      this.root.querySelector('#arSeedLabel') .textContent = `種子 #${this.seed}`;
      this.resetSimulation();
    });

    // Playback events
    this.root.querySelector('#arPlay') .addEventListener('click', () => this.togglePlayPause());
    this.root.querySelector('#arStep') .addEventListener('click', () => this.stepOneTick());
    this.root.querySelector('#arReset') .addEventListener('click', () => this.resetSimulation());
    this.root.querySelector('#arInstant') .addEventListener('click', () => this.runInstantAutoResolve());
    this.root.querySelector('#arRematch') .addEventListener('click', () => {
      this.resetSimulation();
      this.startLoop();
    });
    this.root.querySelector('#arCloseOv') .addEventListener('click', () => this.hideResultOverlay());

    this.root.querySelectorAll                   ('.ar-speed').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.speed = Number(btn.dataset.s);
        this.root.querySelectorAll('.ar-speed').forEach((b) => b.classList.remove('ch-btn-active'));
        btn.classList.add('ch-btn-active');
      });
    });

    this.root.querySelector                  ('#arOptRadar') .addEventListener('change', (e) => {
      this.showRadar = (e.target                    ).checked;
      this.drawNow();
    });
    this.root.querySelector                  ('#arOptVec') .addEventListener('change', (e) => {
      this.showVectors = (e.target                    ).checked;
      this.drawNow();
    });
    this.root.querySelector                  ('#arOptThreat') .addEventListener('change', (e) => {
      this.showThreat = (e.target                    ).checked;
      this.drawNow();
    });
  }

          updatePlaybackButtons()       {
    const playBtn = this.root.querySelector                   ('#arPlay') ;
    const stepBtn = this.root.querySelector                   ('#arStep') ;
    playBtn.textContent = this.running ? '⏸ 暫停' : '▶ 開始對戰';
    stepBtn.disabled = this.running || !!this.sim?.state.winner;
  }

          updateHardwareCostBadge()       {
    const prog = this.cb.getPlayerProgram();
    const { buildCost, buildTurns } = calculateModelCost(
      this.chassisId,
      this.primaryWeapon,
      this.secondaryWeapon,
      prog.cpuTier,
      this.auxModule,
      this.armorType
    );
    const ch = CHASSIS_CATALOG[this.chassisId];
    const mudPct = Math.round((CHASSIS_TERRAIN_SLOW_MULT[this.chassisId] ?? 0.65) * 100);
    this.root.querySelector('#arCostBadge').textContent =
      `造價 ${buildCost} Cr · 泥沼通過 ${mudPct}% · ${ch.canJump ? '可跳躍脫困' : '不可跳躍'}`;
  }

  updateEnemyBrief() {
    const ar = ARENA_CATALOG[this.arenaId] || ARENA_CATALOG.europa_icefield;
    const sq = ENEMY_SQUADS[this.enemyPreset] || ENEMY_SQUADS.patrol;
    this.root.querySelector('#arEnemyDesc').textContent = `🗺️ ${ar.desc} ｜ ⚔️ ${sq.desc}`;
  }

          updateTelemetryUI()       {
    const s = this.sim.state;
    this.root.querySelector('#arClock') .textContent = `${s.time.toFixed(1).padStart(4, '0')}s · Tick #${s.tickCount}`;

    // Unit focus tabs
    const players = s.mechs.filter((m) => m.team === 'player');
    const tabsEl = this.root.querySelector('#arUnitTabs') ;
    tabsEl.innerHTML = '';
    for (const p of players) {
      const b = document.createElement('button');
      b.className = `ch-btn ch-btn-sm ${this.focusedMechId === p.id ? 'ch-btn-active' : ''}`;
      b.textContent = p.alive ? `${p.name} (${Math.round((p.hp / p.maxHp) * 100)}%)` : `${p.name} ✕`;
      b.addEventListener('click', () => {
        this.focusedMechId = p.id;
        this.updateTelemetryUI();
        this.cb.onTraceUpdated(p.lastTrace);
        this.drawNow();
      });
      tabsEl.appendChild(b);
    }

    // Memory flags for focused player mech
    const focused = this.getFocusedPlayerMech();
    const flagsEl = this.root.querySelector('#arFlagsBar') ;
    if (focused) {
      flagsEl.innerHTML = (['F1', 'F2', 'F3', 'F4']         )
        .map(
          (fk) =>
            `<span class="ch-flag-pill ${focused.flags[fk] ? 'is-on' : ''}">${fk}:${focused.flags[fk] ? 'ON' : 'OFF'}</span>`
        )
        .join('');
    }

    // Compact team status meters (Player team vs Enemy team)
    const enemies = s.mechs.filter((m) => m.team === 'enemy');
    const renderTeamCol = (title        , list                , isPlayer         ) => `
      <div class="ch-team-box">
        <div class="ch-row-between ch-xs" style="margin-bottom: 4px;">
          <strong>${title}</strong>
          <span class="ch-mono ch-muted">存活 ${list.filter((m) => m.alive).length}/${list.length}</span>
        </div>
        ${list
          .map((m) => {
            const hpPct = Math.round((m.hp / m.maxHp) * 100);
            const heatPct = Math.round(m.heat);
            const shTxt = m.shieldMax > 0 ? ` · 盾 ${Math.round((m.shield / m.shieldMax) * 100)}%` : '';
            const statusTxt = m.ecmTimer > 0 ? ' 📡' : m.empDebuffTimer > 0 ? ' ⚡' : '';
            return `
              <div class="ch-unit-mini ${m.alive ? '' : 'is-dead'}">
                <div class="ch-row-between ch-xs ch-mono">
                  <span>${m.name}${statusTxt}</span>
                  <span>HP ${hpPct}%${shTxt} · 熱 ${heatPct}% · 彈 ${m.missiles}</span>
                </div>
                <div class="ch-meter"><div class="ch-meter-fill" style="width:${hpPct}%; background: ${isPlayer ? 'var(--success, #22c55e)' : 'var(--error, #ef4444)'};"></div></div>
              </div>
            `;
          })
          .join('')}
      </div>
    `;

    this.root.querySelector('#arSquadMeters') .innerHTML =
      renderTeamCol('我方小隊', players, true) + renderTeamCol('敵方小隊', enemies, false);

    // Live execution trace for focused unit
    if (focused && focused.lastTrace.length > 0) {
      const traceHtml = focused.lastTrace
        .map((t, idx) => {
          const bTag = t.board === 'main' ? '' : `<span class="ch-sub-tag">${t.board === 'subA' ? '副A' : '副B'}</span>`;
          const res =
            t.branchResult === true
              ? '=<strong style="color:var(--success,#22c55e)">是</strong>'
              : t.branchResult === false
                ? '=<strong style="color:var(--error,#ef4444)">否</strong>'
                : '';
          return `<span class="ch-muted">${idx + 1}.</span>${bTag}${t.desc}${res}`;
        })
        .join(' <span class="ch-muted">→</span> ');
      this.root.querySelector('#arTraceText') .innerHTML = traceHtml;

      const acts           = [];
      if (focused.intent.jumpDir) acts.push('跳躍');
      if (focused.intent.boostDir) acts.push('衝刺');
      if (focused.intent.moveFwd > 0) acts.push('前進');
      if (focused.intent.moveFwd < 0) acts.push('後退');
      if (focused.intent.strafe < 0) acts.push('左移');
      if (focused.intent.strafe > 0) acts.push('右移');
      if (focused.intent.shieldMode === 'on') acts.push('展開護盾');
      if (focused.intent.shieldMode === 'off') acts.push('關閉護盾');
      if (focused.intent.activateEcm) acts.push('啟動ECM');
      if (focused.intent.coolVent) acts.push('強制排熱');
      if (focused.intent.fireMG) acts.push('機槍');
      if (focused.intent.fireShotgun) acts.push('散彈');
      if (focused.intent.firePlasma) acts.push('電漿');
      if (focused.intent.fireLaser) acts.push('狙擊雷射');
      if (focused.intent.meleeSlash) acts.push('光束刃');
      if (focused.intent.fireMissile) acts.push('飛彈');
      if (focused.intent.fireEmp) acts.push('EMP彈');
      if (focused.intent.fireMortar) acts.push('迫擊砲');
      this.root.querySelector('#arActionSummary') .textContent = acts.length ? `輸出：${acts.join(' + ')}` : '待機';
    } else {
      this.root.querySelector('#arActionSummary') .textContent = '待機';
    }
  }

          showResultOverlay(res              , instantMs               )       {
    const won = res.winner === 'player';
    const titleEl = this.root.querySelector             ('#arResTitle') ;
    titleEl.textContent = won ? '作戰勝利！' : '作戰失敗';
    titleEl.style.color = won ? 'var(--success, #22c55e)' : 'var(--error, #ef4444)';
    this.root.querySelector('#arResSub') .textContent =
      instantMs !== null
        ? `背景確定性物理演算完成（耗時僅 ${instantMs.toFixed(2)} ms · 種子 #${this.seed}）。`
        : won
          ? '你的 OKE 晶片與編隊成功壓制敵軍！可切換更高難度敵陣或換底盤模組測試。'
          : '我方小隊遭殲滅。建議保留同種子並切 0.5x 慢動作檢視執行軌跡，修正 AI 破綻！';

    const pDmg = res.mechSummaries.filter((m) => m.team === 'player').reduce((a, m) => a + m.dmgDealt, 0);
    this.root.querySelector('#arResStats') .innerHTML = `
      <div>交戰時間：<strong>${res.duration.toFixed(1)}s</strong></div>
      <div>AI 運算：<strong>${res.ticks} ticks</strong></div>
      <div>我方存活：<strong>${res.playerSurvivors}/${this.squadSize}</strong></div>
      <div>我方殘血均：<strong>${Math.round(res.playerAvgHpRatio * 100)}%</strong></div>
      <div>敵方存活：<strong>${res.enemySurvivors}/${this.squadSize}</strong></div>
      <div>總輸出傷害：<strong>${pDmg}</strong></div>
    `;
    this.root.querySelector('#arOverlay') .classList.remove('ch-hidden');
  }

          hideResultOverlay()       {
    this.root.querySelector('#arOverlay') .classList.add('ch-hidden');
  }
}
