const CPU_RANK                          = { basic: 1, standard: 2, advanced: 3 };
class GaragePanelController {
                   root             ;
                   cb                 ;
          selectedModelId = '';
          previewRenderer                          = null;
          previewSpin = 0.55;
          previewRaf                = null;
          previewDragging = false;
          previewDragX = 0;

  constructor(root             , cb                 ) {
    this.root = root;
    this.cb = cb;
    this.render();
  }

         stopPreviewLoop()       {
    if (this.previewRaf !== null) {
      cancelAnimationFrame(this.previewRaf);
      this.previewRaf = null;
    }
  }

         invalidateTheme()       {
    this.previewRenderer?.invalidateTheme();
  }

         render()       {
    this.stopPreviewLoop();
    const camp = this.cb.getCampaign();
    const models = Object.values(camp.models);
    if (!this.selectedModelId || !camp.models[this.selectedModelId]) {
      this.selectedModelId = models[0]?.id || '';
    }
    const cur = camp.models[this.selectedModelId];
    const programs = Object.values(camp.programs);

    const activeCountByModel                         = {};
    for (const u of Object.values(camp.units)) {
      activeCountByModel[u.modelId] = (activeCountByModel[u.modelId] || 0) + 1;
    }

    this.root.innerHTML = `
      <div class="ch-garage-grid">
        <aside class="ch-card ch-stack-sm">
          <div class="ch-row-between ch-divider-bottom">
            <h2 class="ch-h2">OKE 量產型號庫 (${models.length})</h2>
            <button id="garNewModel" class="ch-btn ch-btn-primary ch-btn-sm">＋ 新增型號</button>
          </div>
          <p class="ch-xs ch-muted" style="margin: 0;">
            修改武裝、輔助模組、裝甲、CPU 或綁定 AI，所有大戰略工廠與同型號現役機甲都會同步更新！
          </p>
          <div id="garModelList" class="ch-stack-sm">
            ${models
              .map((m) => {
                const ch = CHASSIS_CATALOG[m.chassisId];
                const aux = AUX_MODULES[m.auxModule ?? 'none'] || AUX_MODULES.none;
                const prog = camp.programs[m.programId];
                const cnt = activeCountByModel[m.id] || 0;
                const isSel = m.id === this.selectedModelId;
                return `
                  <button class="ch-list-item ${isSel ? 'is-selected' : ''}" data-mid="${m.id}">
                    <div class="ch-row-between" style="width: 100%;">
                      <strong class="ch-xs">${m.name}</strong>
                      <span class="ch-badge ch-mono">${m.buildCost} Cr</span>
                    </div>
                    <div class="ch-row-between ch-xs ch-muted" style="width: 100%;">
                      <span>${ch.shortName} · ${PRIMARY_WEAPONS[m.primaryWeapon].shortName}${aux.id !== 'none' ? ` · ${aux.shortName}` : ''}</span>
                      <span>現役 ${cnt} 架 · ${prog ? prog.name.slice(0, 8) : '未綁定'}</span>
                    </div>
                  </button>
                `;
              })
              .join('')}
          </div>
        </aside>

        <section id="garEditorArea" class="ch-card ch-stack">
          ${cur ? this.renderModelDetailHtml(cur, programs, activeCountByModel[cur.id] || 0) : '<div class="ch-muted">請先新增機體型號。</div>'}
        </section>
      </div>
    `;

    this.root.querySelector('#garNewModel') .addEventListener('click', () => {
      soundSynth.playUiClick();
      const firstProg = Object.keys(camp.programs)[0] || '';
      const id = `model_custom_${Date.now()}`;
      camp.models[id] = createModelBlueprint(
        id,
        `自訂 OKE-${models.length + 1}`,
        'balanced',
        'mg',
        'missile',
        'standard',
        firstProg,
        'none',
        'standard'
      );
      this.selectedModelId = id;
      this.cb.onCampaignMutated();
      this.render();
    });

    this.root.querySelectorAll                   ('#garModelList button').forEach((btn) => {
      btn.addEventListener('click', () => {
        soundSynth.playUiClick();
        this.selectedModelId = btn.dataset.mid || '';
        this.render();
      });
    });

    if (cur) {
      this.wireDetailEvents(cur, camp);
      this.mount3DPreview(cur);
    }
  }

          renderModelDetailHtml(
    m                   ,
    programs                                     ,
    activeCount        
  )         {
    const auxId              = m.auxModule ?? 'none';
    const armId              = m.armorType ?? 'standard';
    const ch = CHASSIS_CATALOG[m.chassisId];
    const pri = PRIMARY_WEAPONS[m.primaryWeapon];
    const sec = SECONDARY_WEAPONS[m.secondaryWeapon];
    const aux = AUX_MODULES[auxId] || AUX_MODULES.none;
    const arm = ARMOR_TYPES[armId] || ARMOR_TYPES.standard;
    const eff = computeEffectiveChassisStats(m.chassisId, auxId, armId);
    const pitch = getWeaponPitchLimits(m.chassisId, m.primaryWeapon);
    const boundProg = programs.find((p) => p.id === m.programId);
    const cpuMismatch = boundProg && CPU_RANK[boundProg.cpuTier] > CPU_RANK[m.cpuTier];

    const statBar = (label        , val        , max        , unit        , color        ) => `
      <div>
        <div class="ch-row-between ch-xs ch-mono" style="margin-bottom: 3px;">
          <span class="ch-muted">${label}</span>
          <span>${val}${unit}</span>
        </div>
        <div class="ch-meter"><div class="ch-meter-fill" style="width:${Math.min(100, Math.round((val / max) * 100))}%; background:${color};"></div></div>
      </div>
    `;

    return `
      <div class="ch-row-between ch-divider-bottom">
        <div>
          <h2 class="ch-h2">機體改裝工作台 — ${m.name}</h2>
          <span class="ch-xs ch-muted">目前戰役現役：${activeCount} 架 · 生產工期：${m.buildTurns} 回合 · 單機造價：${m.buildCost} Cr</span>
        </div>
        <div class="ch-row" style="gap: 6px;">
          <button id="garEditAi" class="ch-btn ch-btn-primary">🔬 前往晶片實驗室編輯此 AI</button>
          <button id="garDelModel" class="ch-btn ch-btn-danger" ${activeCount > 0 ? 'disabled title="尚有現役機體使用此型號，不可刪除"' : ''}>刪除型號</button>
        </div>
      </div>

      <div class="ch-insp-grid">
        <div class="ch-stack-sm">
          <label class="ch-stack-xs">
            <span class="ch-xs ch-muted">型號名稱</span>
            <input id="garName" type="text" class="ch-input" value="${m.name}" />
          </label>

          <label class="ch-stack-xs">
            <span class="ch-xs ch-muted">底盤架構（決定裝甲、機動、俯仰射角與跳躍能力）</span>
            <select id="garChassis" class="ch-select" style="max-width: 100%;">
              ${Object.values(CHASSIS_CATALOG)
                .map(
                  (c) =>
                    `<option value="${c.id}" ${c.id === m.chassisId ? 'selected' : ''}>${c.name} — ${c.baseCost} Cr (${c.buildTurns}回合)</option>`
                )
                .join('')}
            </select>
          </label>
          <div class="ch-tip-box ch-xs">${ch.description}（移動方式：${ch.locomotion} · ${ch.canJump ? '支援跳躍越障' : '不可跳躍'} · 俯仰射角：${pitch.minPitchDeg}° ~ +${pitch.maxPitchDeg}°）</div>

          <label class="ch-stack-xs">
            <span class="ch-xs ch-muted">主武器系統（3D 機體外觀即時換裝）</span>
            <select id="garPri" class="ch-select" style="max-width: 100%;">
              ${Object.values(PRIMARY_WEAPONS)
                .map(
                  (w) =>
                    `<option value="${w.id}" ${w.id === m.primaryWeapon ? 'selected' : ''}>${w.name} (+${w.cost} Cr)</option>`
                )
                .join('')}
            </select>
          </label>
          <div class="ch-xs ch-muted">${pri.desc}</div>

          <label class="ch-stack-xs">
            <span class="ch-xs ch-muted">副武器掛載</span>
            <select id="garSec" class="ch-select" style="max-width: 100%;">
              ${Object.values(SECONDARY_WEAPONS)
                .map(
                  (w) =>
                    `<option value="${w.id}" ${w.id === m.secondaryWeapon ? 'selected' : ''}>${w.name} (+${w.cost} Cr)</option>`
                )
                .join('')}
            </select>
          </label>
          <div class="ch-xs ch-muted">${sec.desc}</div>

          <label class="ch-stack-xs">
            <span class="ch-xs ch-muted">輔助／特裝模組（護盾／ECM／散熱／核心）</span>
            <select id="garAux" class="ch-select" style="max-width: 100%;">
              ${Object.values(AUX_MODULES)
                .map(
                  (x) =>
                    `<option value="${x.id}" ${x.id === auxId ? 'selected' : ''}>${x.name} (+${x.cost} Cr)</option>`
                )
                .join('')}
            </select>
          </label>
          <div class="ch-xs ch-muted">${aux.desc}</div>

          <label class="ch-stack-xs">
            <span class="ch-xs ch-muted">裝甲調校</span>
            <select id="garArmor" class="ch-select" style="max-width: 100%;">
              ${Object.values(ARMOR_TYPES)
                .map(
                  (a) =>
                    `<option value="${a.id}" ${a.id === armId ? 'selected' : ''}>${a.name} (+${a.cost} Cr)</option>`
                )
                .join('')}
            </select>
          </label>
          <div class="ch-xs ch-muted">${arm.desc}</div>
        </div>

        <div class="ch-stack-sm">
          <div class="ch-garage-preview-wrap">
            <canvas id="garPreviewCanvas" class="ch-garage-preview-canvas"></canvas>
          </div>

          <label class="ch-stack-xs">
            <span class="ch-xs ch-muted">搭載 CPU 規格（決定晶片盤大小與副程式數量）</span>
            <select id="garCpu" class="ch-select" style="max-width: 100%;">
              ${Object.values(CPU_SPECS)
                .map(
                  (s) =>
                    `<option value="${s.tier}" ${s.tier === m.cpuTier ? 'selected' : ''}>${s.label} (+${s.cost} Cr)</option>`
                )
                .join('')}
            </select>
          </label>

          <label class="ch-stack-xs">
            <span class="ch-xs ch-muted">綁定 AI 晶片程式（戰役中同型號皆自動同步）</span>
            <select id="garProg" class="ch-select" style="max-width: 100%;">
              ${programs
                .map(
                  (p) =>
                    `<option value="${p.id}" ${p.id === m.programId ? 'selected' : ''}>${p.name} [${CPU_SPECS[p.cpuTier].width}×${CPU_SPECS[p.cpuTier].height}]</option>`
                )
                .join('')}
            </select>
          </label>

          ${
            cpuMismatch
              ? `<div class="ch-lint-bar is-warn ch-xs">▲ 提醒：所選 AI 程式為「${CPU_SPECS[boundProg.cpuTier].label}」，建議將此機體 CPU 升級至同階，否則超出格數的晶片或副程式無法發揮！</div>`
              : ''
          }

          <div class="ch-team-box ch-stack-sm" style="margin-top: 4px;">
            <strong class="ch-xs">機體實戰綜合性能（含模組、裝甲與地質適應）</strong>
            ${statBar('裝甲耐久 HP', eff.hp, 820, '', 'var(--success, #22c55e)')}
            ${eff.shieldMax > 0 ? statBar('能量護盾上限', eff.shieldMax, 220, ' SP', 'var(--chart-4, #06b6d4)') : ''}
            ${statBar('前進速度', eff.speed, 220, ' m/s', 'var(--chart-1, #38bdf8)')}
            ${statBar('橫移機動', eff.strafeSpeed, 240, ' m/s', 'var(--chart-4, #06b6d4)')}
            ${statBar('泥沼／碎石通過率', Math.round((CHASSIS_TERRAIN_SLOW_MULT[m.chassisId] ?? 0.65) * 100), 100, '%', '#f59e0b')}
            ${statBar('推進能源 EN / 回復', eff.enMax, 150, ` (+${eff.enRegen}/s)`, 'var(--warning, #f59e0b)')}
            ${statBar('散熱能力', eff.heatCool, 40, ' /s', 'var(--error, #ef4444)')}
            ${statBar('主砲俯仰射角', pitch.maxPitchDeg - pitch.minPitchDeg, 90, `° (${pitch.minPitchDeg}° ~ +${pitch.maxPitchDeg}°)`, 'var(--primary, #60a5fa)')}
          </div>

          <div class="ch-row-between ch-toolbar-sub ch-mono ch-xs">
            <span>量產成本：<strong>${m.buildCost} Cr</strong></span>
            <span>工廠工期：<strong>${m.buildTurns} 回合</strong></span>
            <span>副武彈數：<strong>${sec.ammo} 發</strong></span>
          </div>
        </div>
      </div>

      ${(() => {
        const mc = boundProg?.modularConfig || {
          defense: 'none',
          aux: 'none',
          movement: 'mid_kiter',
          offense: 'pulse_missile',
          params: { engageDist: 340, heatLimit: 75, shieldHpPct: 85 }
        };
        const slotKeys = ['defense', 'aux', 'movement', 'offense'];
        return `
          <div class="ch-team-box ch-stack-sm" style="margin-top: 6px; border-color: rgba(56,189,248,0.4);">
            <div class="ch-row-between">
              <strong class="ch-xs">🧩 機體專屬 4 槽模組化 IC 快速搭配（直接自由混搭！）</strong>
              <button id="garCompileMod" class="ch-btn ch-btn-primary ch-btn-sm">⚡ 編譯專屬模組 AI 並綁定此機體</button>
            </div>
            <div class="ch-mod-grid-4">
              ${slotKeys
                .map((sk) => {
                  const sl = AI_MODULE_SLOTS[sk];
                  const curVal = mc[sk] || sl.items[0].id;
                  return `
                    <label class="ch-stack-xs">
                      <span class="ch-xs ch-muted">${sl.title}</span>
                      <select class="ch-select gar-mod-sel" data-slot="${sk}" style="max-width: 100%;">
                        ${sl.items
                          .map((it) => `<option value="${it.id}" ${it.id === curVal ? 'selected' : ''}>${it.name}</option>`)
                          .join('')}
                      </select>
                    </label>
                  `;
                })
                .join('')}
            </div>
          </div>
        `;
      })()}
    `;
  }

          mount3DPreview(m                   )       {
    const canvas = this.root.querySelector                   ('#garPreviewCanvas');
    if (!canvas) return;
    this.previewRenderer = new BattleRenderer3D(canvas, false);

    canvas.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      this.previewDragging = true;
      this.previewDragX = e.clientX;
    });
    const onMove = (e            ) => {
      if (!this.previewDragging) return;
      const dx = e.clientX - this.previewDragX;
      this.previewDragX = e.clientX;
      this.previewSpin += dx * 0.015;
    };
    const onUp = () => {
      this.previewDragging = false;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);

    // Mobile finger swipe to spin the 3D OKE turntable
    canvas.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) return;
      this.previewDragging = true;
      this.previewDragX = e.touches[0].clientX;
    }, { passive: true });
    canvas.addEventListener('touchmove', (e) => {
      if (!this.previewDragging || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - this.previewDragX;
      this.previewDragX = e.touches[0].clientX;
      this.previewSpin += dx * 0.018;
      if (Math.abs(dx) > 2) e.preventDefault();
    }, { passive: false });
    const onTouchEnd = () => {
      this.previewDragging = false;
    };
    canvas.addEventListener('touchend', onTouchEnd, { passive: true });
    canvas.addEventListener('touchcancel', onTouchEnd, { passive: true });

    const cfg = {
      chassisId: m.chassisId,
      primaryWeapon: m.primaryWeapon,
      secondaryWeapon: m.secondaryWeapon,
      auxModule: m.auxModule ?? 'none',
      armorType: m.armorType ?? 'standard'
    };

    const loop = () => {
      if (!canvas.isConnected) {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        this.previewRaf = null;
        return;
      }
      // Pause spin rendering when garage tab is hidden to save laptop battery!
      if (canvas.offsetParent !== null) {
        if (!this.previewDragging) this.previewSpin += 0.012;
        this.previewRenderer?.renderShowcase(cfg, this.previewSpin);
      }
      this.previewRaf = requestAnimationFrame(loop);
    };
    this.previewRaf = requestAnimationFrame(loop);
  }

          wireDetailEvents(m                   , camp               )       {
    const recalcAndSave = () => {
      const { buildCost, buildTurns } = calculateModelCost(
        m.chassisId,
        m.primaryWeapon,
        m.secondaryWeapon,
        m.cpuTier,
        m.auxModule ?? 'none',
        m.armorType ?? 'standard'
      );
      m.buildCost = buildCost;
      m.buildTurns = buildTurns;
      this.cb.onCampaignMutated();
      this.render();
    };

    const nameInput = this.root.querySelector                  ('#garName');
    nameInput?.addEventListener('change', () => {
      m.name = nameInput.value.trim() || m.name;
      this.cb.onCampaignMutated();
      this.render();
    });

    this.root.querySelector                   ('#garChassis')?.addEventListener('change', (e) => {
      m.chassisId = (e.target                     ).value             ;
      recalcAndSave();
    });
    this.root.querySelector                   ('#garPri')?.addEventListener('change', (e) => {
      m.primaryWeapon = (e.target                     ).value                   ;
      recalcAndSave();
    });
    this.root.querySelector                   ('#garSec')?.addEventListener('change', (e) => {
      m.secondaryWeapon = (e.target                     ).value                     ;
      recalcAndSave();
    });
    this.root.querySelector                   ('#garAux')?.addEventListener('change', (e) => {
      m.auxModule = (e.target                     ).value               ;
      recalcAndSave();
    });
    this.root.querySelector                   ('#garArmor')?.addEventListener('change', (e) => {
      m.armorType = (e.target                     ).value               ;
      recalcAndSave();
    });
    this.root.querySelector                   ('#garCpu')?.addEventListener('change', (e) => {
      m.cpuTier = (e.target                     ).value           ;
      recalcAndSave();
    });
    this.root.querySelector                   ('#garProg')?.addEventListener('change', (e) => {
      m.programId = (e.target                     ).value;
      this.cb.onCampaignMutated();
      this.render();
    });

    this.root.querySelector('#garCompileMod')?.addEventListener('click', () => {
      soundSynth.playUiClick();
      const getSlot = (k) => this.root.querySelector(`.gar-mod-sel[data-slot="${k}"]`)?.value || 'none';
      const cfg = {
        defense: getSlot('defense'),
        aux: getSlot('aux'),
        movement: getSlot('movement'),
        offense: getSlot('offense'),
        params: { engageDist: 340, heatLimit: 75, shieldHpPct: 85 }
      };
      const progId = `prog_${m.id}`;
      const compiled = compileModularProgram(cfg, {
        id: progId,
        name: `${m.name} 專屬AI`
      });
      camp.programs[progId] = compiled;
      m.programId = progId;
      if (CPU_RANK[compiled.cpuTier] > CPU_RANK[m.cpuTier]) {
        m.cpuTier = compiled.cpuTier;
      }
      saveProgramToLibrary(compiled);
      recalcAndSave();
    });

    this.root.querySelector('#garEditAi')?.addEventListener('click', () => {
      soundSynth.playUiClick();
      this.cb.onEditProgramInLab(m.programId);
    });

    this.root.querySelector('#garDelModel')?.addEventListener('click', () => {
      if (Object.keys(camp.models).length <= 1) return;
      delete camp.models[m.id];
      this.selectedModelId = Object.keys(camp.models)[0] || '';
      this.cb.onCampaignMutated();
      this.render();
    });
  }
}
