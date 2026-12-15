import { ARENA_CATALOG } from '../core/battle/arenas.ts';
import { CHASSIS_CATALOG } from '../core/battle/chassis.ts';
import { autoResolveBattle, type MechSpawnConfig } from '../core/battle/engine.ts';
import { ALL_CHIP_TYPES } from '../core/chips/catalog.ts';
import { buildPresetProgram } from '../core/chips/presets.ts';
import { CPU_SPECS } from '../core/types.ts';

export function mountApp(root: HTMLElement): void {
  root.innerHTML = `
    <div class="app-shell">
      <header class="card row">
        <div>
          <h1 style="margin: 0 0 4px; font-size: 20px;">CARNAGE HEART 繁體中文復刻版</h1>
          <p class="muted" style="margin: 0;">
            Milestone 1 核心純 TS 確定性引擎已就緒 · 零外部套件依賴 · 支援 Windows 單檔離線暢玩
          </p>
        </div>
        <span class="badge mono">v0.1.0 · M1 Core Ready</span>
      </header>

      <section class="grid-3">
        <div class="card">
          <div class="muted">晶片庫規格</div>
          <div style="font-size: 22px; font-weight: 700; margin: 4px 0;">${ALL_CHIP_TYPES.length} 顆核心晶片</div>
          <div class="muted">含副程式 A/B、旗標 F1~F4、3v3 隊友感測、跳躍越障與強制排熱</div>
        </div>
        <div class="card">
          <div class="muted">OKE 底盤與 CPU 等級</div>
          <div style="font-size: 22px; font-weight: 700; margin: 4px 0;">
            ${Object.keys(CHASSIS_CATALOG).length} 底盤 × ${Object.keys(CPU_SPECS).length} CPU
          </div>
          <div class="muted">8×6 入門量產 / 10×8+副A / 12×10+雙副程式</div>
        </div>
        <div class="card">
          <div class="muted">戰場模擬效能驗證</div>
          <div style="margin-top: 10px;">
            <button id="btnRun3v3" class="btn btn-primary">⚡ 執行 3v3 確定性極速演算</button>
          </div>
        </div>
      </section>

      <section id="resultBox" class="card" style="display: none;"></section>
    </div>
  `;

  const btn = root.querySelector<HTMLButtonElement>('#btnRun3v3')!;
  const resultBox = root.querySelector<HTMLElement>('#resultBox')!;

  btn.addEventListener('click', () => {
    const seed = Math.floor(Math.random() * 100000);
    const aceProg = buildPresetProgram('advanced_squad_ace');
    const basicProg = buildPresetProgram('basic_tracker');
    const players: MechSpawnConfig[] = [
      { id: 'p1', name: '先鋒一號', team: 'player', chassisId: 'balanced', primaryWeapon: 'mg', secondaryWeapon: 'heavy_missile', program: aceProg },
      { id: 'p2', name: '獵犬二號', team: 'player', chassisId: 'hover', primaryWeapon: 'mg', secondaryWeapon: 'missile', program: aceProg },
      { id: 'p3', name: '鐵蜘蛛三號', team: 'player', chassisId: 'quad', primaryWeapon: 'plasma', secondaryWeapon: 'missile', program: aceProg }
    ];
    const enemies: MechSpawnConfig[] = [
      { id: 'e1', name: '敵影隼 A', team: 'enemy', chassisId: 'light', primaryWeapon: 'mg', secondaryWeapon: 'missile', program: basicProg },
      { id: 'e2', name: '敵先鋒 B', team: 'enemy', chassisId: 'balanced', primaryWeapon: 'mg', secondaryWeapon: 'missile', program: basicProg },
      { id: 'e3', name: '敵堡壘 C', team: 'enemy', chassisId: 'heavy', primaryWeapon: 'plasma', secondaryWeapon: 'heavy_missile', program: basicProg }
    ];

    const t0 = performance.now();
    const res = autoResolveBattle(ARENA_CATALOG.io_foundry, players, enemies, seed);
    const ms = performance.now() - t0;

    resultBox.style.display = 'block';
    resultBox.innerHTML = `
      <div class="row" style="margin-bottom: 8px;">
        <strong>3v3 背景實戰演算結果（種子 #${seed}）</strong>
        <span class="badge mono">演算耗時: ${ms.toFixed(2)} ms</span>
      </div>
      <div class="mono">
        勝方：${res.winner === 'player' ? '我方王牌小隊' : '敵方量產小隊'} · 交戰時間：${res.duration.toFixed(1)}s（${res.ticks} ticks）·
        我方存活：${res.playerSurvivors}/3 · 敵方存活：${res.enemySurvivors}/3
      </div>
    `;
  });
}
