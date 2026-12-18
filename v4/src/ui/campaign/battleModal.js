class LiveBattleModal {
                   host             ;
          sim                          = null;
          renderer                                = null;
          rafId                = null;
          running = false;
          speed = 1;
          lastTs = 0;
          lastTick = -1;
          focusedMechId                = null;
          onComplete                                       = null;
          finishedResult                      = null;

  constructor(host             ) {
    this.host = host;
  }

         open(
    title        ,
    subtitle        ,
    encounter                 ,
    onComplete                             
  )       {
    this.close();
    this.onComplete = onComplete;
    this.finishedResult = null;
    this.focusedMechId = null;
    const arena = ARENA_CATALOG[encounter.arenaId] || ARENA_CATALOG.europa_depot;
    this.sim = new BattleSimulation(arena, encounter.playerUnits, encounter.enemyUnits, encounter.seed, {
      emitVfx: true
    });
    this.lastTick = -1;
    this.speed = 1;

    let savedQ                   = 'high';
    try {
      if (window.localStorage.getItem('ch_remake_quality_v3') === 'light') savedQ = 'light';
    } catch {
      // Ignore
    }

    this.host.classList.remove('ch-hidden');
    this.host.innerHTML = `
      <div class="ch-modal-card ch-modal-wide ch-stack-sm">
        <div class="ch-row-between ch-divider-bottom">
          <div>
            <strong style="font-size: 15px;">${title}</strong>
            <div class="ch-xs ch-muted">${subtitle} · 戰場：${arena.name} [${arena.areaTag || ''}] · 種子 #${encounter.seed}</div>
          </div>
          <div class="ch-row" style="gap: 6px;">
            <button id="bmPlay" class="ch-btn ch-btn-primary">⏸ 暫停</button>
            <button id="bmStep" class="ch-btn" disabled>⏭ 單步</button>
            <div class="ch-tabs">
              <button class="ch-btn ch-btn-sm bm-spd" data-s="0.5">0.5x</button>
              <button class="ch-btn ch-btn-sm bm-spd ch-btn-active" data-s="1">1x</button>
              <button class="ch-btn ch-btn-sm bm-spd" data-s="2">2x</button>
            </div>
            <button id="bmSkip" class="ch-btn">⚡ 直接結算</button>
            <button id="bmAbort" class="ch-btn ch-btn-danger">關閉</button>
          </div>
        </div>

        <div class="ch-row-between ch-xs ch-muted ch-bm-subbar">
          <div class="ch-row" style="gap: 6px;">
            <div class="ch-tabs">
              <button class="ch-btn ch-btn-sm bm-cam ch-btn-active" data-cam="3d-tactical">🎥 3D斜視</button>
              <button class="ch-btn ch-btn-sm bm-cam" data-cam="3d-follow">🎯 3D追尾</button>
              <button class="ch-btn ch-btn-sm bm-cam" data-cam="3d-cinematic">🎬 3D低角</button>
              <button class="ch-btn ch-btn-sm bm-cam" data-cam="2d">📐 2D俯視</button>
            </div>
            <button id="bmCamReset" class="ch-btn ch-btn-sm" title="重置鏡頭角度與位置">⌖ 歸位</button>
            <button id="bmQuality" class="ch-btn ch-btn-sm">${savedQ === 'high' ? '✨ 高畫質' : '⚡ 輕量60FPS'}</button>
          </div>
          <span class="ch-bm-hint">${
            typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches
              ? '單指旋轉 · 雙指縮放/平移 · 點小地圖定位 · 點機甲追尾'
              : '左鍵旋轉 · 右鍵/Shift平移 · 滾輪縮放 · 點小地圖定位 · 點機甲追尾'
          }</span>
        </div>

        <div class="ch-canvas-wrap">
          <canvas id="bmCanvas" class="ch-canvas"></canvas>
        </div>

        <div class="ch-row-between ch-xs ch-mono">
          <span id="bmHudLeft"></span>
          <span id="bmClock">00.0s</span>
          <span id="bmHudRight"></span>
        </div>

        <div id="bmTrace" class="ch-trace-box ch-mono ch-xs"></div>

        <div id="bmFooter" class="ch-row-between ch-hidden ch-toolbar-sub">
          <strong id="bmOutcomeText" style="font-size: 14px;"></strong>
          <button id="bmConfirm" class="ch-btn ch-btn-primary">✓ 確認結算並返回</button>
        </div>
      </div>
    `;

    this.renderer = new BattleViewportRenderer(this.host.querySelector                   ('#bmCanvas') , {
      onPickMech: (mechId) => {
        this.focusedMechId = mechId;
        this.syncFrame(true);
      }
    });
    this.renderer.setQuality(savedQ);

    this.host.querySelector('#bmCamReset')?.addEventListener('click', () => {
      this.renderer?.resetCamera();
    });

    this.host.querySelector('#bmQuality') .addEventListener('click', (e) => {
      if (!this.renderer) return;
      const next = this.renderer.getQuality() === 'high' ? 'light' : 'high';
      this.renderer.setQuality(next);
      (e.target                     ).textContent = next === 'high' ? '✨ 高畫質' : '⚡ 輕量60FPS';
      try {
        window.localStorage.setItem('ch_remake_quality_v3', next);
      } catch {
        // Ignore
      }
    });

    this.host.querySelectorAll                   ('.bm-cam').forEach((b) => {
      b.addEventListener('click', () => {
        this.renderer?.setMode((b.dataset.cam || '3d-tactical')            );
        this.host.querySelectorAll('.bm-cam').forEach((x) => x.classList.remove('ch-btn-active'));
        b.classList.add('ch-btn-active');
      });
    });

    this.host.querySelector('#bmPlay') .addEventListener('click', () => {
      if (this.finishedResult) return;
      if (this.running) this.pause();
      else this.play();
    });
    this.host.querySelector('#bmStep') .addEventListener('click', () => {
      if (this.running || !this.sim || this.sim.state.winner) return;
      const st = this.sim.state.tickCount;
      for (let i = 0; i < 8; i++) {
        this.sim.step(AI_TICK_DT / 6);
        if (this.sim.state.tickCount > st || this.sim.state.winner) break;
      }
      this.syncFrame(true);
      if (this.sim.state.winner) this.handleFinish();
    });
    this.host.querySelectorAll                   ('.bm-spd').forEach((b) => {
      b.addEventListener('click', () => {
        this.speed = Number(b.dataset.s);
        this.host.querySelectorAll('.bm-spd').forEach((x) => x.classList.remove('ch-btn-active'));
        b.classList.add('ch-btn-active');
      });
    });
    this.host.querySelector('#bmSkip') .addEventListener('click', () => {
      if (!this.sim || this.finishedResult) return;
      this.pause();
      while (!this.sim.state.winner) this.sim.step(FIXED_PHYSICS_DT);
      this.syncFrame(true);
      this.handleFinish();
    });
    this.host.querySelector('#bmAbort') .addEventListener('click', () => {
      this.close();
    });
    this.host.querySelector('#bmConfirm') .addEventListener('click', () => {
      const res = this.finishedResult;
      const doneCb = this.onComplete;
      this.close();
      if (res && doneCb) doneCb(res);
    });

    this.syncFrame(true);
    this.play();
  }

         close()       {
    this.pause();
    this.sim = null;
    this.renderer = null;
    this.onComplete = null;
    this.finishedResult = null;
    this.host.classList.add('ch-hidden');
    this.host.innerHTML = '';
  }

          play()       {
    if (this.running || !this.sim) return;
    this.running = true;
    this.lastTs = 0;
    const playBtn = this.host.querySelector                   ('#bmPlay');
    const stepBtn = this.host.querySelector                   ('#bmStep');
    if (playBtn) playBtn.textContent = '⏸ 暫停';
    if (stepBtn) stepBtn.disabled = true;

    const frame = (ts        ) => {
      if (!this.running || !this.sim) return;
      if (!this.lastTs) this.lastTs = ts;
      const rawDt = Math.min(0.05, (ts - this.lastTs) / 1000);
      this.lastTs = ts;

      const prevProjCount = this.sim.state.projectiles.length;
      const prevBeams = this.sim.state.beams.length;
      const prevSlashes = this.sim.state.slashes.length;
      const prevShocks = this.sim.state.shockwaves.length;
      const prevAlive = this.sim.state.mechs.filter((m) => m.alive).length;

      const scaled = rawDt * this.speed;
      const steps = Math.max(1, Math.ceil(scaled / FIXED_PHYSICS_DT));
      const dt = scaled / steps;
      for (let i = 0; i < steps; i++) {
        this.sim.step(dt);
        if (this.sim.state.winner) break;
      }

      if (this.sim.state.beams.length > prevBeams) soundSynth.playShot('laser');
      if (this.sim.state.slashes.length > prevSlashes) soundSynth.playShot('blade');
      if (this.sim.state.projectiles.length > prevProjCount) {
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

      const tickChanged = this.sim.state.tickCount !== this.lastTick;
      if (tickChanged) this.lastTick = this.sim.state.tickCount;
      this.syncFrame(tickChanged || !!this.sim.state.winner);

      if (this.sim.state.winner) {
        this.handleFinish();
        return;
      }
      this.rafId = requestAnimationFrame(frame);
    };
    this.rafId = requestAnimationFrame(frame);
  }

          pause()       {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    const playBtn = this.host.querySelector                   ('#bmPlay');
    const stepBtn = this.host.querySelector                   ('#bmStep');
    if (playBtn) playBtn.textContent = '▶ 繼續';
    if (stepBtn) stepBtn.disabled = !!this.finishedResult;
  }

          syncFrame(updateHud         )       {
    if (!this.sim || !this.renderer) return;
    const picked = this.focusedMechId
      ? this.sim.state.mechs.find((m) => m.id === this.focusedMechId && m.alive) || null
      : null;
    const lead =
      picked ||
      this.sim.state.mechs.find((m) => m.team === 'player' && m.alive) ||
      this.sim.state.mechs.find((m) => m.team === 'player') ||
      null;

    this.renderer.render(this.sim.state, {
      showRadar: true,
      showVectors: true,
      showThreat: true,
      focusedMechId: lead?.id || null,
      selectedCell: null
    });

    if (!updateHud) return;
    const s = this.sim.state;
    const pAlive = s.mechs.filter((m) => m.team === 'player' && m.alive).length;
    const pTot = s.mechs.filter((m) => m.team === 'player').length;
    const eAlive = s.mechs.filter((m) => m.team === 'enemy' && m.alive).length;
    const eTot = s.mechs.filter((m) => m.team === 'enemy').length;

    const leftEl = this.host.querySelector('#bmHudLeft');
    const rightEl = this.host.querySelector('#bmHudRight');
    const clkEl = this.host.querySelector('#bmClock');
    const trEl = this.host.querySelector('#bmTrace');
    if (leftEl) leftEl.textContent = `我方存活 ${pAlive}/${pTot}`;
    if (rightEl) rightEl.textContent = `敵方存活 ${eAlive}/${eTot}`;
    if (clkEl) clkEl.textContent = `${s.time.toFixed(1)}s · Tick #${s.tickCount}`;
    if (trEl && lead && lead.lastTrace.length > 0) {
      trEl.textContent = `[${lead.name}] ` + lead.lastTrace.map((t) => t.desc).join(' → ');
    }
  }

          handleFinish()       {
    if (!this.sim) return;
    this.pause();
    this.finishedResult = this.sim.getResult();
    const won = this.finishedResult.winner === 'player';
    soundSynth.playVictory(won);

    const footer = this.host.querySelector('#bmFooter');
    const text = this.host.querySelector             ('#bmOutcomeText');
    if (footer) footer.classList.remove('ch-hidden');
    if (text) {
      text.textContent = won
        ? `★ 作戰勝利！（耗時 ${this.finishedResult.duration.toFixed(1)}s · 我方存活 ${this.finishedResult.playerSurvivors} 機）`
        : `✖ 作戰失利（耗時 ${this.finishedResult.duration.toFixed(1)}s · 敵方殘存 ${this.finishedResult.enemySurvivors} 機）`;
      text.style.color = won ? 'var(--success, #22c55e)' : 'var(--error, #ef4444)';
    }
  }
}
