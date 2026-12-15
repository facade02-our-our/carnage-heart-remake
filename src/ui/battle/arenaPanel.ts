import { ARENA_CATALOG } from '../../core/battle/arenas.ts';
import {
  ARMOR_TYPES,
  AUX_MODULES,
  CHASSIS_CATALOG,
  PRIMARY_WEAPONS,
  SECONDARY_WEAPONS,
  calculateModelCost
} from '../../core/battle/chassis.ts';
import {
  AI_TICK_DT,
  BattleSimulation,
  FIXED_PHYSICS_DT,
  autoResolveBattle,
  type MechSpawnConfig
} from '../../core/battle/engine.ts';
import type { LintHardwareContext } from '../../core/chips/linter.ts';
import { buildPresetProgram, type PresetId } from '../../core/chips/presets.ts';
import type {
  ArmorTypeId,
  AuxModuleId,
  BattleResult,
  ChassisId,
  ChipCell,
  ChipProgram,
  PrimaryWeaponId,
  SecondaryWeaponId,
  TraceStep
} from '../../core/types.ts';
import { BattleViewportRenderer, type ViewMode } from '../../render/battleView.ts';
import type { RenderQuality3D } from '../../render/renderer3d.ts';
import { soundSynth } from '../../render/soundSynth.ts';

export type EnemySquadPresetId =
  | 'patrol'
  | 'rusher'
  | 'artillery'
  | 'sniper_shield'
  | 'blade_ecm'
  | 'ace_mixed';

interface EnemySquadTemplate {
  id: EnemySquadPresetId;
  label: string;
  desc: string;
  units: {
    name: string;
    chassisId: ChassisId;
    primaryWeapon: PrimaryWeaponId;
    secondaryWeapon: SecondaryWeaponId;
    auxModule?: AuxModuleId;
    armorType?: ArmorTypeId;
    preset: PresetId;
  }[];
}

const ENEMY_SQUADS: Record<EnemySquadPresetId, EnemySquadTemplate> = {
  patrol: {
    id: 'patrol',
    label: '歐羅巴量產巡邏隊（入門）',
    desc: '入門 8×6 AI 搭配輕／中型雙足，適合測試基礎追蹤、避障與集火。',
    units: [
      { name: '敵影隼 Alpha', chassisId: 'light', primaryWeapon: 'mg', secondaryWeapon: 'none', preset: 'basic_tracker' },
      { name: '敵先鋒 Beta', chassisId: 'balanced', primaryWeapon: 'mg', secondaryWeapon: 'missile', preset: 'basic_tracker' },
      { name: '敵影隼 Gamma', chassisId: 'light', primaryWeapon: 'mg', secondaryWeapon: 'missile', preset: 'basic_tracker' }
    ]
  },
  rusher: {
    id: 'rusher',
    label: '越障散彈突擊隊（進階）',
    desc: '雙足輕裝機群使用跳躍推進越過矮牆並近身散彈爆發，測試你的拉距與閃避邏輯！',
    units: [
      { name: '突擊影隼-1', chassisId: 'light', primaryWeapon: 'shotgun', secondaryWeapon: 'missile', auxModule: 'overdrive', preset: 'shotgun_rusher' },
      { name: '突擊先鋒-2', chassisId: 'balanced', primaryWeapon: 'shotgun', secondaryWeapon: 'missile', preset: 'shotgun_rusher' },
      { name: '游擊獵犬-3', chassisId: 'hover', primaryWeapon: 'mg', secondaryWeapon: 'missile', preset: 'standard_kiter' }
    ]
  },
  artillery: {
    id: 'artillery',
    label: '艾歐重裝砲擊陣（重甲）',
    desc: '四足與履帶重裝配電漿砲＋曲射迫擊砲，考驗你的反飛彈閃避與控溫持久戰。',
    units: [
      { name: '鐵蜘蛛迫擊-1', chassisId: 'quad', primaryWeapon: 'plasma', secondaryWeapon: 'mortar', auxModule: 'cooler', armorType: 'reactive', preset: 'mortar_ewar' },
      { name: '堡壘重戰車-2', chassisId: 'heavy', primaryWeapon: 'plasma', secondaryWeapon: 'heavy_missile', auxModule: 'shield', armorType: 'reactive', preset: 'heavy_artillery' },
      { name: '護衛先鋒-3', chassisId: 'balanced', primaryWeapon: 'mg', secondaryWeapon: 'missile', preset: 'standard_kiter' }
    ]
  },
  sniper_shield: {
    id: 'sniper_shield',
    label: '神盾狙擊防線（v3.0 新流派）',
    desc: '遠程狙擊雷射＋EMP 干擾彈＋神盾能量護盾防線！測試你的破盾與近身突圍 AI。',
    units: [
      { name: '神盾鐵蜘蛛-1', chassisId: 'quad', primaryWeapon: 'laser', secondaryWeapon: 'emp', auxModule: 'shield', preset: 'sniper_aegis' },
      { name: '神盾先鋒-2', chassisId: 'balanced', primaryWeapon: 'laser', secondaryWeapon: 'emp', auxModule: 'shield', preset: 'sniper_aegis' },
      { name: '電戰獵犬-3', chassisId: 'hover', primaryWeapon: 'mg', secondaryWeapon: 'mortar', auxModule: 'ecm', preset: 'mortar_ewar' }
    ]
  },
  blade_ecm: {
    id: 'blade_ecm',
    label: '光束刃電戰突襲隊（v3.0 近戰）',
    desc: '開著 ECM 干擾飛彈、跳越掩體直衝貼臉的光束刃刺客群，破盾威力極高！',
    units: [
      { name: '光束影隼-1', chassisId: 'light', primaryWeapon: 'blade', secondaryWeapon: 'emp', auxModule: 'ecm', armorType: 'composite', preset: 'blade_assassin' },
      { name: '光束先鋒-2', chassisId: 'balanced', primaryWeapon: 'blade', secondaryWeapon: 'emp', auxModule: 'ecm', armorType: 'composite', preset: 'blade_assassin' },
      { name: '迫擊支援-3', chassisId: 'quad', primaryWeapon: 'laser', secondaryWeapon: 'mortar', auxModule: 'cooler', preset: 'mortar_ewar' }
    ]
  },
  ace_mixed: {
    id: 'ace_mixed',
    label: '蓋尼米德王牌混編隊（高難度）',
    desc: '高階 12×10 雙副程式集火 AI！結合神盾狙擊、ECM 迫擊與全能王牌旗艦。',
    units: [
      { name: '王牌先鋒 Ace', chassisId: 'balanced', primaryWeapon: 'mg', secondaryWeapon: 'heavy_missile', auxModule: 'shield', preset: 'advanced_squad_ace' },
      { name: '王牌神盾狙擊', chassisId: 'quad', primaryWeapon: 'laser', secondaryWeapon: 'emp', auxModule: 'shield', preset: 'sniper_aegis' },
      { name: '王牌曲射電戰', chassisId: 'heavy', primaryWeapon: 'plasma', secondaryWeapon: 'mortar', auxModule: 'ecm', armorType: 'reactive', preset: 'mortar_ewar' }
    ]
  }
};

export interface ArenaPanelCallbacks {
  getPlayerProgram: () => ChipProgram;
  getSelectedCell: () => ChipCell | null;
  onTraceUpdated: (trace: TraceStep[]) => void;
  onHardwareChanged?: (hw: LintHardwareContext) => void;
}

export class ArenaPanelController {
  private readonly root: HTMLElement;
  private readonly cb: ArenaPanelCallbacks;
  private renderer!: BattleViewportRenderer;
  private sim!: BattleSimulation;

  private arenaId = 'europa_depot';
  private squadSize: 1 | 2 | 3 = 3;
  private enemyPreset: EnemySquadPresetId = 'patrol';
  private chassisId: ChassisId = 'balanced';
  private primaryWeapon: PrimaryWeaponId = 'mg';
  private secondaryWeapon: SecondaryWeaponId = 'missile';
  private auxModule: AuxModuleId = 'none';
  private armorType: ArmorTypeId = 'standard';
  private seed = 2026;
  private quality: RenderQuality3D = 'high';

  private running = false;
  private speed = 1;
  private rafId: number | null = null;
  private lastFrameTs = 0;
  private lastTelemetryTick = -1;
  private focusedMechId = 'player_0';
  private showRadar = true;
  private showVectors = true;
  private showThreat = true;

  constructor(root: HTMLElement, cb: ArenaPanelCallbacks) {
    this.root = root;
    this.cb = cb;
    try {
      const savedQ = window.localStorage.getItem('ch_remake_quality_v3');
      if (savedQ === 'light' || savedQ === 'high') this.quality = savedQ;
    } catch {
      // Ignore restricted storage
    }
    this.mountSkeleton();
    this.renderer = new BattleViewportRenderer(this.root.querySelector<HTMLCanvasElement>('#arCanvas')!, {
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

  public getHardwareContext(): LintHardwareContext {
    return {
      chassisId: this.chassisId,
      primaryWeapon: this.primaryWeapon,
      secondaryWeapon: this.secondaryWeapon,
      auxModule: this.auxModule
    };
  }

  public applyLoadout(loadout: {
    chassisId?: ChassisId;
    primaryWeapon?: PrimaryWeaponId;
    secondaryWeapon?: SecondaryWeaponId;
    auxModule?: AuxModuleId;
    armorType?: ArmorTypeId;
  }): void {
    if (loadout.chassisId) this.chassisId = loadout.chassisId;
    if (loadout.primaryWeapon) this.primaryWeapon = loadout.primaryWeapon;
    if (loadout.secondaryWeapon) this.secondaryWeapon = loadout.secondaryWeapon;
    if (loadout.auxModule) this.auxModule = loadout.auxModule;
    if (loadout.armorType) this.armorType = loadout.armorType;
    this.syncHardwareSelectValues();
    this.resetSimulation();
  }

  private syncHardwareSelectValues(): void {
    const setVal = (id: string, v: string) => {
      const el = this.root.querySelector<HTMLSelectElement>(id);
      if (el) el.value = v;
    };
    setVal('#arChassis', this.chassisId);
    setVal('#arPriWep', this.primaryWeapon);
    setVal('#arSecWep', this.secondaryWeapon);
    setVal('#arAux', this.auxModule);
    setVal('#arArmor', this.armorType);
  }

  public isRunning(): boolean {
    return this.running;
  }

  public togglePlayPause(): void {
    if (this.sim.state.winner) {
      this.resetSimulation();
      this.startLoop();
      return;
    }
    if (this.running) this.stopLoop();
    else this.startLoop();
  }

  public onProgramOrSelectionChanged(resetOnlyIfIdle = false): void {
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

  public invalidateThemeAndRedraw(): void {
    this.renderer.invalidateTheme();
    this.drawNow();
  }

  public drawNow(): void {
    if (!this.sim) return;
    this.renderer.render(this.sim.state, {
      showRadar: this.showRadar,
      showVectors: this.showVectors,
      showThreat: this.showThreat,
      focusedMechId: this.focusedMechId,
      selectedCell: this.cb.getSelectedCell()
    });
  }

  private buildSpawnConfigs(): { players: MechSpawnConfig[]; enemies: MechSpawnConfig[] } {
    const prog = this.cb.getPlayerProgram();
    const ch = CHASSIS_CATALOG[this.chassisId];
    const players: MechSpawnConfig[] = [];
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

    const tmpl = ENEMY_SQUADS[this.enemyPreset];
    const enemies: MechSpawnConfig[] = tmpl.units.slice(0, this.squadSize).map((u, i) => ({
      id: `enemy_${i}`,
      name: u.name,
      team: 'enemy',
      chassisId: u.chassisId,
      primaryWeapon: u.primaryWeapon,
      secondaryWeapon: u.secondaryWeapon,
      auxModule: u.auxModule ?? 'none',
      armorType: u.armorType ?? 'standard',
      program: buildPresetProgram(u.preset)
    }));

    return { players, enemies };
  }

  public resetSimulation(): void {
    this.stopLoop();
    const arena = ARENA_CATALOG[this.arenaId] || ARENA_CATALOG.europa_depot;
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

  private startLoop(): void {
    if (this.running) return;
    this.running = true;
    this.lastFrameTs = 0;
    this.updatePlaybackButtons();
    const tickFrame = (ts: number) => {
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

  private stopLoop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.updatePlaybackButtons();
  }

  private stepOneTick(): void {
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

  private runInstantAutoResolve(): void {
    this.stopLoop();
    const arena = ARENA_CATALOG[this.arenaId] || ARENA_CATALOG.europa_depot;
    const { players, enemies } = this.buildSpawnConfigs();
    const t0 = performance.now();
    const res = autoResolveBattle(arena, players, enemies, this.seed);
    const ms = performance.now() - t0;
    this.showResultOverlay(res, ms);
  }

  private getFocusedPlayerMech() {
    const picked = this.sim.state.mechs.find((m) => m.id === this.focusedMechId);
    if (picked && picked.team === 'player') return picked;
    return (
      this.sim.state.mechs.find((m) => m.team === 'player' && m.alive) ||
      this.sim.state.mechs.find((m) => m.team === 'player') ||
      null
    );
  }

  private mountSkeleton(): void {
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
            <button id="arQuality" class="ch-btn ch-btn-sm" title="老舊內顯筆電可切至「輕量 60FPS」關閉額外煙霧與光暈">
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
    this.root.querySelectorAll<HTMLButtonElement>('.ar-cam').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.renderer.setMode((btn.dataset.cam || '3d-tactical') as ViewMode);
        this.root.querySelectorAll('.ar-cam').forEach((b) => b.classList.remove('ch-btn-active'));
        btn.classList.add('ch-btn-active');
      });
    });

    const qualBtn = this.root.querySelector<HTMLButtonElement>('#arQuality')!;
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
    this.root.querySelector<HTMLSelectElement>('#arArena')!.addEventListener('change', (e) => {
      this.arenaId = (e.target as HTMLSelectElement).value;
      this.resetSimulation();
    });
    this.root.querySelector<HTMLSelectElement>('#arSize')!.addEventListener('change', (e) => {
      this.squadSize = Number((e.target as HTMLSelectElement).value) as 1 | 2 | 3;
      this.resetSimulation();
    });
    this.root.querySelector<HTMLSelectElement>('#arEnemy')!.addEventListener('change', (e) => {
      this.enemyPreset = (e.target as HTMLSelectElement).value as EnemySquadPresetId;
      this.resetSimulation();
    });
    this.root.querySelector<HTMLSelectElement>('#arChassis')!.addEventListener('change', (e) => {
      this.chassisId = (e.target as HTMLSelectElement).value as ChassisId;
      this.resetSimulation();
    });
    this.root.querySelector<HTMLSelectElement>('#arPriWep')!.addEventListener('change', (e) => {
      this.primaryWeapon = (e.target as HTMLSelectElement).value as PrimaryWeaponId;
      this.resetSimulation();
    });
    this.root.querySelector<HTMLSelectElement>('#arSecWep')!.addEventListener('change', (e) => {
      this.secondaryWeapon = (e.target as HTMLSelectElement).value as SecondaryWeaponId;
      this.resetSimulation();
    });
    this.root.querySelector<HTMLSelectElement>('#arAux')!.addEventListener('change', (e) => {
      this.auxModule = (e.target as HTMLSelectElement).value as AuxModuleId;
      this.resetSimulation();
    });
    this.root.querySelector<HTMLSelectElement>('#arArmor')!.addEventListener('change', (e) => {
      this.armorType = (e.target as HTMLSelectElement).value as ArmorTypeId;
      this.resetSimulation();
    });
    this.root.querySelector('#arNewSeed')!.addEventListener('click', () => {
      this.seed = Math.floor(1000 + Math.random() * 89999);
      this.root.querySelector('#arSeedLabel')!.textContent = `種子 #${this.seed}`;
      this.resetSimulation();
    });

    // Playback events
    this.root.querySelector('#arPlay')!.addEventListener('click', () => this.togglePlayPause());
    this.root.querySelector('#arStep')!.addEventListener('click', () => this.stepOneTick());
    this.root.querySelector('#arReset')!.addEventListener('click', () => this.resetSimulation());
    this.root.querySelector('#arInstant')!.addEventListener('click', () => this.runInstantAutoResolve());
    this.root.querySelector('#arRematch')!.addEventListener('click', () => {
      this.resetSimulation();
      this.startLoop();
    });
    this.root.querySelector('#arCloseOv')!.addEventListener('click', () => this.hideResultOverlay());

    this.root.querySelectorAll<HTMLButtonElement>('.ar-speed').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.speed = Number(btn.dataset.s);
        this.root.querySelectorAll('.ar-speed').forEach((b) => b.classList.remove('ch-btn-active'));
        btn.classList.add('ch-btn-active');
      });
    });

    this.root.querySelector<HTMLInputElement>('#arOptRadar')!.addEventListener('change', (e) => {
      this.showRadar = (e.target as HTMLInputElement).checked;
      this.drawNow();
    });
    this.root.querySelector<HTMLInputElement>('#arOptVec')!.addEventListener('change', (e) => {
      this.showVectors = (e.target as HTMLInputElement).checked;
      this.drawNow();
    });
    this.root.querySelector<HTMLInputElement>('#arOptThreat')!.addEventListener('change', (e) => {
      this.showThreat = (e.target as HTMLInputElement).checked;
      this.drawNow();
    });
  }

  private updatePlaybackButtons(): void {
    const playBtn = this.root.querySelector<HTMLButtonElement>('#arPlay')!;
    const stepBtn = this.root.querySelector<HTMLButtonElement>('#arStep')!;
    playBtn.textContent = this.running ? '⏸ 暫停' : '▶ 開始對戰';
    stepBtn.disabled = this.running || !!this.sim?.state.winner;
  }

  private updateHardwareCostBadge(): void {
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
    this.root.querySelector('#arCostBadge')!.textContent =
      `單機造價 ${buildCost} Cr · ${buildTurns} 回合 · ${ch.canJump ? '可跳躍' : '不可跳躍'}`;
  }

  private updateEnemyBrief(): void {
    this.root.querySelector('#arEnemyDesc')!.textContent = ENEMY_SQUADS[this.enemyPreset].desc;
  }

  private updateTelemetryUI(): void {
    const s = this.sim.state;
    this.root.querySelector('#arClock')!.textContent = `${s.time.toFixed(1).padStart(4, '0')}s · Tick #${s.tickCount}`;

    // Unit focus tabs
    const players = s.mechs.filter((m) => m.team === 'player');
    const tabsEl = this.root.querySelector('#arUnitTabs')!;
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
    const flagsEl = this.root.querySelector('#arFlagsBar')!;
    if (focused) {
      flagsEl.innerHTML = (['F1', 'F2', 'F3', 'F4'] as const)
        .map(
          (fk) =>
            `<span class="ch-flag-pill ${focused.flags[fk] ? 'is-on' : ''}">${fk}:${focused.flags[fk] ? 'ON' : 'OFF'}</span>`
        )
        .join('');
    }

    // Compact team status meters (Player team vs Enemy team)
    const enemies = s.mechs.filter((m) => m.team === 'enemy');
    const renderTeamCol = (title: string, list: typeof players, isPlayer: boolean) => `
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

    this.root.querySelector('#arSquadMeters')!.innerHTML =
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
      this.root.querySelector('#arTraceText')!.innerHTML = traceHtml;

      const acts: string[] = [];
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
      this.root.querySelector('#arActionSummary')!.textContent = acts.length ? `輸出：${acts.join(' + ')}` : '待機';
    } else {
      this.root.querySelector('#arActionSummary')!.textContent = '待機';
    }
  }

  private showResultOverlay(res: BattleResult, instantMs: number | null): void {
    const won = res.winner === 'player';
    const titleEl = this.root.querySelector<HTMLElement>('#arResTitle')!;
    titleEl.textContent = won ? '作戰勝利！' : '作戰失敗';
    titleEl.style.color = won ? 'var(--success, #22c55e)' : 'var(--error, #ef4444)';
    this.root.querySelector('#arResSub')!.textContent =
      instantMs !== null
        ? `背景確定性物理演算完成（耗時僅 ${instantMs.toFixed(2)} ms · 種子 #${this.seed}）。`
        : won
          ? '你的 OKE 晶片與編隊成功壓制敵軍！可切換更高難度敵陣或換底盤模組測試。'
          : '我方小隊遭殲滅。建議保留同種子並切 0.5x 慢動作檢視執行軌跡，修正 AI 破綻！';

    const pDmg = res.mechSummaries.filter((m) => m.team === 'player').reduce((a, m) => a + m.dmgDealt, 0);
    this.root.querySelector('#arResStats')!.innerHTML = `
      <div>交戰時間：<strong>${res.duration.toFixed(1)}s</strong></div>
      <div>AI 運算：<strong>${res.ticks} ticks</strong></div>
      <div>我方存活：<strong>${res.playerSurvivors}/${this.squadSize}</strong></div>
      <div>我方殘血均：<strong>${Math.round(res.playerAvgHpRatio * 100)}%</strong></div>
      <div>敵方存活：<strong>${res.enemySurvivors}/${this.squadSize}</strong></div>
      <div>總輸出傷害：<strong>${pDmg}</strong></div>
    `;
    this.root.querySelector('#arOverlay')!.classList.remove('ch-hidden');
  }

  private hideResultOverlay(): void {
    this.root.querySelector('#arOverlay')!.classList.add('ch-hidden');
  }
}
