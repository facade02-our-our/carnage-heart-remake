import { buildPresetProgram, cellSpec, createEmptyProgram, type PresetId } from '../chips/presets.ts';
import type { ChassisId, ChipProgram, PrimaryWeaponId, SecondaryWeaponId } from '../types.ts';

export interface TutorialLesson {
  id: string;
  order: number;
  title: string;
  badge: string;
  summary: string;
  steps: string[];
  arenaId: string;
  squadSize: 1 | 2 | 3;
  playerChassis: ChassisId;
  playerPrimary: PrimaryWeaponId;
  playerSecondary: SecondaryWeaponId;
  enemies: {
    name: string;
    chassisId: ChassisId;
    primaryWeapon: PrimaryWeaponId;
    secondaryWeapon: SecondaryWeaponId;
    preset: PresetId;
    hpScale: number;
  }[];
  buildStarter: () => ChipProgram;
  buildSolution: () => ChipProgram;
}

export const TUTORIAL_LESSONS: TutorialLesson[] = [
  {
    id: 'lesson_1',
    order: 1,
    title: '第一課：自動瞄準與開火迴圈',
    badge: '入門 8×6 · 1v1',
    summary: '掌握《Carnage Heart》最核心的邏輯：每 0.1 秒從起點出發，先轉向瞄準，再確認敵人在正前方後開火。',
    steps: [
      '點「載入練習題」會看到 (0,0) 起點 → (1,0) 轉向(瞄準敵) → (2,0) 敵方位(正前方)。',
      '點選空白格 (3,0)，從元件庫放入「脈衝機槍」晶片，即可將「正前方 = 是(綠)」接上開火！',
      '點選下方「▶ 立即實戰驗收」，觀察我方 OKE 如何自動鎖定並擊破靶機！'
    ],
    arenaId: 'europa_icefield',
    squadSize: 1,
    playerChassis: 'balanced',
    playerPrimary: 'mg',
    playerSecondary: 'none',
    enemies: [
      { name: '訓練標靶 MK-I', chassisId: 'light', primaryWeapon: 'mg', secondaryWeapon: 'none', preset: 'basic_tracker', hpScale: 0.55 }
    ],
    buildStarter: () => {
      const p = createEmptyProgram('tut_1', '教學1：自動瞄準練習', 'basic');
      p.mainGrid[0][0] = cellSpec('START', {}, { o: 'R' });
      p.mainGrid[0][1] = cellSpec('TURN', { mode: 'aim' }, { o: 'R' });
      p.mainGrid[0][2] = cellSpec('SCAN_ANGLE', { zone: 'front' }, { t: 'R', f: 'NONE' });
      // (3,0) left intentionally empty for user to place FIRE_MG!
      return p;
    },
    buildSolution: () => {
      const p = createEmptyProgram('tut_1_sol', '教學1：參考解答', 'basic');
      p.mainGrid[0][0] = cellSpec('START', {}, { o: 'R' });
      p.mainGrid[0][1] = cellSpec('TURN', { mode: 'aim' }, { o: 'R' });
      p.mainGrid[0][2] = cellSpec('SCAN_ANGLE', { zone: 'front' }, { t: 'R', f: 'NONE' });
      p.mainGrid[0][3] = cellSpec('FIRE_MG', {}, { o: 'NONE' });
      return p;
    }
  },
  {
    id: 'lesson_2',
    order: 2,
    title: '第二課：避開掩體與控制交戰距離',
    badge: '入門 8×6 · 1v1',
    summary: '學會把「障礙偵測」排在最前面避免卡牆，並用「敵人距離」讓機甲太遠就前進、夠近就側向橫移。',
    steps: [
      '起手盤已排好「障礙偵測」與「瞄準敵人」，但在 (3,0)「敵距離(>190m)」的下方還缺移動指令。',
      '在 (3,1) 放入「前進／後退（向前進）」並把出口指「右」，讓機甲太遠時主動拉近。',
      '在 (4,0) 放入「側向橫移（左橫移）」並把出口指「下」，讓進入射程後改以側移躲子彈！'
    ],
    arenaId: 'europa_depot',
    squadSize: 1,
    playerChassis: 'balanced',
    playerPrimary: 'mg',
    playerSecondary: 'missile',
    enemies: [
      { name: '歐羅巴巡邏機', chassisId: 'balanced', primaryWeapon: 'mg', secondaryWeapon: 'none', preset: 'basic_tracker', hpScale: 0.78 }
    ],
    buildStarter: () => {
      const p = createEmptyProgram('tut_2', '教學2：避牆與拉距練習', 'basic');
      const g = p.mainGrid;
      g[0][0] = cellSpec('START', {}, { o: 'R' });
      g[0][1] = cellSpec('SCAN_WALL', { dir: 'front', range: 60 }, { t: 'D', f: 'R' });
      g[1][1] = cellSpec('TURN', { mode: 'right' }, { o: 'D' });
      g[2][1] = cellSpec('MOVE_FWD', { dir: 'fwd' }, { o: 'NONE' });
      g[0][2] = cellSpec('TURN', { mode: 'aim' }, { o: 'R' });
      g[0][3] = cellSpec('SCAN_DIST', { op: 'gt', dist: 190 }, { t: 'D', f: 'R' });
      // (3,1) and (4,0) left for learner
      g[1][4] = cellSpec('SCAN_ANGLE', { zone: 'front' }, { t: 'R', f: 'NONE' });
      g[1][5] = cellSpec('FIRE_MG', {}, { o: 'NONE' });
      return p;
    },
    buildSolution: () => buildPresetProgram('basic_tracker')
  },
  {
    id: 'lesson_3',
    order: 3,
    title: '第三課：反飛彈閃避與推進衝刺',
    badge: '標準 10×8 · 1v1',
    summary: '面對高速追蹤飛彈硬扛會迅速爆機！善用「來襲彈道」偵測威脅並瞬間觸發「推進衝刺」甩開飛彈。',
    steps: [
      '本關對手會持續連射追蹤飛彈；起手盤在 (1,0) 已放好「來襲彈道 (半徑135m)」。',
      '點選 (1,1) 放入「推進衝刺（向右閃衝）」，出口指向「下」接回瞄準與開火。',
      '實戰中可切 0.5x 慢動作並勾選「彈道預警」，親眼看紅圈亮起瞬間衝刺甩彈！'
    ],
    arenaId: 'io_foundry',
    squadSize: 1,
    playerChassis: 'hover',
    playerPrimary: 'mg',
    playerSecondary: 'missile',
    enemies: [
      { name: '飛彈游擊手', chassisId: 'light', primaryWeapon: 'mg', secondaryWeapon: 'missile', preset: 'standard_kiter', hpScale: 0.68 }
    ],
    buildStarter: () => {
      const p = buildPresetProgram('standard_kiter');
      p.id = 'tut_3';
      p.name = '教學3：反飛彈閃避練習';
      // Remove BOOST in subA so learner adds it back!
      p.subA![1][1] = null;
      return p;
    },
    buildSolution: () => buildPresetProgram('standard_kiter')
  },
  {
    id: 'lesson_4',
    order: 4,
    title: '第四課：副程式封裝與主動排熱',
    badge: '標準 10×8+副A · 1v1',
    summary: '體驗標準 CPU 的「副程式 A」威力：把防禦邏輯收進子盤，並在主盤搭配「主動排熱」穩贏重裝電漿機！',
    steps: [
      '切換到上方「副程式 A (6×6)」分頁，查看已寫好的避彈與避牆防禦模組。',
      '切回「主盤」，在 (1,0) 確認「呼叫副程式 A」，並在 (5,3) 確認「自身狀態(熱>76%) → 主動排熱」。',
      '如果不排熱，硬撐到 100% 熱量會強制過熱停火；對照實戰熱量條感受 2.2x 急速冷卻的威力！'
    ],
    arenaId: 'io_foundry',
    squadSize: 1,
    playerChassis: 'quad',
    playerPrimary: 'plasma',
    playerSecondary: 'missile',
    enemies: [
      { name: '重裝鐵蜘蛛', chassisId: 'quad', primaryWeapon: 'plasma', secondaryWeapon: 'missile', preset: 'heavy_artillery', hpScale: 0.85 }
    ],
    buildStarter: () => {
      const p = buildPresetProgram('heavy_artillery');
      p.id = 'tut_4';
      p.name = '教學4：副程式與控溫練習';
      p.mainGrid[2][5] = null; // Learner places COOL_VENT at (5,2)
      return p;
    },
    buildSolution: () => buildPresetProgram('heavy_artillery')
  },
  {
    id: 'lesson_5',
    order: 5,
    title: '第五課：3v3 集火鎖定與旗標狀態機',
    badge: '高階 12×10+雙副 · 3v3',
    summary: '最終畢業考！運用高階 CPU 雙副程式、「目標選擇（集火殘血）」與「旗標 F1」切換走位，指揮三機小隊完勝敵軍！',
    steps: [
      '載入參考架構後，觀察 (1,0)「目標選擇（集火殘血）」如何讓三架 OKE 同時鎖定同一名弱敵。',
      '觀察 (3,0) 計數器每 12 拍反轉一次旗標 F1，讓小隊自動左右變換繞行方向。',
      '點擊「▶ 立即實戰驗收」，在 3v3 戰場切換監控 1/2/3 號機，檢視副程式 A/B 與 F1 旗標的實時跳動！'
    ],
    arenaId: 'ganymede_citadel',
    squadSize: 3,
    playerChassis: 'balanced',
    playerPrimary: 'mg',
    playerSecondary: 'heavy_missile',
    enemies: [
      { name: '敵影隼-1', chassisId: 'light', primaryWeapon: 'shotgun', secondaryWeapon: 'missile', preset: 'shotgun_rusher', hpScale: 0.85 },
      { name: '敵先鋒-2', chassisId: 'balanced', primaryWeapon: 'mg', secondaryWeapon: 'missile', preset: 'standard_kiter', hpScale: 0.85 },
      { name: '敵鐵蜘蛛-3', chassisId: 'quad', primaryWeapon: 'plasma', secondaryWeapon: 'missile', preset: 'heavy_artillery', hpScale: 0.82 }
    ],
    buildStarter: () => {
      const p = buildPresetProgram('advanced_squad_ace');
      p.id = 'tut_5';
      p.name = '教學5：3v3 集火畢業考';
      p.mainGrid[0][1] = cellSpec('TARGET_LOCK', { policy: 'nearest' }, { o: 'R' }); // Encourage switching to lowest_hp!
      return p;
    },
    buildSolution: () => buildPresetProgram('advanced_squad_ace')
  }
];
