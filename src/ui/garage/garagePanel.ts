import {
  ARMOR_TYPES,
  AUX_MODULES,
  CHASSIS_CATALOG,
  PRIMARY_WEAPONS,
  SECONDARY_WEAPONS,
  calculateModelCost,
  computeEffectiveChassisStats,
  createModelBlueprint,
  getWeaponPitchLimits
} from '../../core/battle/chassis.ts';
import type { CampaignState } from '../../core/campaign/campaignEngine.ts';
import {
  CPU_SPECS,
  type ArmorTypeId,
  type AuxModuleId,
  type ChassisId,
  type CpuTier,
  type OkeModelBlueprint,
  type PrimaryWeaponId,
  type SecondaryWeaponId
} from '../../core/types.ts';
import { BattleRenderer3D } from '../../render/renderer3d.ts';
import { soundSynth } from '../../render/soundSynth.ts';

export interface GarageCallbacks {
  getCampaign: () => CampaignState;
  onCampaignMutated: () => void;
  onEditProgramInLab: (programId: string) => void;
}

const CPU_RANK: Record<CpuTier, number> = { basic: 1, standard: 2, advanced: 3 };

export class GaragePanelController {
  private readonly root: HTMLElement;
  private readonly cb: GarageCallbacks;
  private selectedModelId = '';
  private previewRenderer: BattleRenderer3D | null = null;
  private previewSpin = 0.55;
  private previewRaf: number | null = null;
  private previewDragging = false;
  private previewDragX = 0;

  constructor(root: HTMLElement, cb: GarageCallbacks) {
    this.root = root;
    this.cb = cb;
    this.render();
  }

  public stopPreviewLoop(): void {
    if (this.previewRaf !== null) {
      cancelAnimationFrame(this.previewRaf);
      this.previewRaf = null;
    }
  }

  public invalidateTheme(): void {
    this.previewRenderer?.invalidateTheme();
  }

  public render(): void {
    this.stopPreviewLoop();
    const camp = this.cb.getCampaign();
    const models = Object.values(camp.models);
    if (!this.selectedModelId || !camp.models[this.selectedModelId]) {
      this.selectedModelId = models[0]?.id || '';
    }
    const cur = camp.models[this.selectedModelId];
    const programs = Object.values(camp.programs);

    const activeCountByModel: Record<string, number> = {};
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

    this.root.querySelector('#garNewModel')!.addEventListener('click', () => {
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

    this.root.querySelectorAll<HTMLButtonElement>('#garModelList button').forEach((btn) => {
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

  private renderModelDetailHtml(
    m: OkeModelBlueprint,
    programs: CampaignState['programs'][string][],
    activeCount: number
  ): string {
    const auxId: AuxModuleId = m.auxModule ?? 'none';
    const armId: ArmorTypeId = m.armorType ?? 'standard';
    const ch = CHASSIS_CATALOG[m.chassisId];
    const pri = PRIMARY_WEAPONS[m.primaryWeapon];
    const sec = SECONDARY_WEAPONS[m.secondaryWeapon];
    const aux = AUX_MODULES[auxId] || AUX_MODULES.none;
    const arm = ARMOR_TYPES[armId] || ARMOR_TYPES.standard;
    const eff = computeEffectiveChassisStats(m.chassisId, auxId, armId);
    const pitch = getWeaponPitchLimits(m.chassisId, m.primaryWeapon);
    const boundProg = programs.find((p) => p.id === m.programId);
    const cpuMismatch = boundProg && CPU_RANK[boundProg.cpuTier] > CPU_RANK[m.cpuTier];

    const statBar = (label: string, val: number, max: number, unit: string, color: string) => `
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
            <strong class="ch-xs">機體實戰綜合性能（含模組與裝甲加成）</strong>
            ${statBar('裝甲耐久 HP', eff.hp, 820, '', 'var(--success, #22c55e)')}
            ${eff.shieldMax > 0 ? statBar('能量護盾上限', eff.shieldMax, 220, ' SP', 'var(--chart-4, #06b6d4)') : ''}
            ${statBar('前進速度', eff.speed, 210, ' m/s', 'var(--chart-1, #38bdf8)')}
            ${statBar('橫移機動', eff.strafeSpeed, 220, ' m/s', 'var(--chart-4, #06b6d4)')}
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
    `;
  }

  private mount3DPreview(m: OkeModelBlueprint): void {
    const canvas = this.root.querySelector<HTMLCanvasElement>('#garPreviewCanvas');
    if (!canvas) return;
    this.previewRenderer = new BattleRenderer3D(canvas, false);

    canvas.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      this.previewDragging = true;
      this.previewDragX = e.clientX;
    });
    const onMove = (e: MouseEvent) => {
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

  private wireDetailEvents(m: OkeModelBlueprint, camp: CampaignState): void {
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

    const nameInput = this.root.querySelector<HTMLInputElement>('#garName');
    nameInput?.addEventListener('change', () => {
      m.name = nameInput.value.trim() || m.name;
      this.cb.onCampaignMutated();
      this.render();
    });

    this.root.querySelector<HTMLSelectElement>('#garChassis')?.addEventListener('change', (e) => {
      m.chassisId = (e.target as HTMLSelectElement).value as ChassisId;
      recalcAndSave();
    });
    this.root.querySelector<HTMLSelectElement>('#garPri')?.addEventListener('change', (e) => {
      m.primaryWeapon = (e.target as HTMLSelectElement).value as PrimaryWeaponId;
      recalcAndSave();
    });
    this.root.querySelector<HTMLSelectElement>('#garSec')?.addEventListener('change', (e) => {
      m.secondaryWeapon = (e.target as HTMLSelectElement).value as SecondaryWeaponId;
      recalcAndSave();
    });
    this.root.querySelector<HTMLSelectElement>('#garAux')?.addEventListener('change', (e) => {
      m.auxModule = (e.target as HTMLSelectElement).value as AuxModuleId;
      recalcAndSave();
    });
    this.root.querySelector<HTMLSelectElement>('#garArmor')?.addEventListener('change', (e) => {
      m.armorType = (e.target as HTMLSelectElement).value as ArmorTypeId;
      recalcAndSave();
    });
    this.root.querySelector<HTMLSelectElement>('#garCpu')?.addEventListener('change', (e) => {
      m.cpuTier = (e.target as HTMLSelectElement).value as CpuTier;
      recalcAndSave();
    });
    this.root.querySelector<HTMLSelectElement>('#garProg')?.addEventListener('change', (e) => {
      m.programId = (e.target as HTMLSelectElement).value;
      this.cb.onCampaignMutated();
      this.render();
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
