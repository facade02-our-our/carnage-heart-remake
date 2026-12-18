const TUTORIAL_LESSONS = [
  {
    id: 'lesson_1',
    order: 1,
    title: '第一課：自動瞄準與開火迴圈',
    badge: '入門 8×6 · 1v1',
    summary: '掌握《Carnage Heart》最核心的邏輯：每 0.1 秒從起點出發，先轉向瞄準，再確認敵人在正前方後開火。',
    steps: [
      '點「載入練習題」會看到 (0,0) 起點 → (1,0) 轉向(瞄準敵) → (2,0) 敵方位(正前方)。',
      '點選空白格 (3,0)，從元件庫放入「脈衝機槍」晶片，即可將「正前方 = 是(綠)」接上開火！',
      '點選下方「▶ 立即實戰驗收」，觀察我方 OKE 在 3D 結晶冰原上鎖定並擊破靶機！'
    ],
    arenaId: 'europa_icefield',
    squadSize: 1,
    playerChassis: 'balanced',
    playerPrimary: 'mg',
    playerSecondary: 'none',
    enemies: [
      {
        name: '訓練標靶 MK-I',
        chassisId: 'light',
        primaryWeapon: 'mg',
        secondaryWeapon: 'none',
        modularConfig: { defense: 'none', aux: 'none', movement: 'mid_kiter', offense: 'pulse_missile', params: { engageDist: 340, heatLimit: 78, shieldHpPct: 80 } },
        hpScale: 0.52
      }
    ],
    buildStarter: () => {
      const p = createEmptyProgram('tut_1', '教學1：自動瞄準練習', 'basic');
      p.mainGrid[0][0] = cellSpec('START', {}, { o: 'R' });
      p.mainGrid[0][1] = cellSpec('TURN', { mode: 'aim' }, { o: 'R' });
      p.mainGrid[0][2] = cellSpec('SCAN_ANGLE', { zone: 'front' }, { t: 'R', f: 'NONE' });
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
    title: '第二課：4 槽模組拼裝與泥沼脫困',
    badge: 'V4 模組化 · 1v1',
    summary: '體驗 V4 全新「4 槽模組拼裝」！自由挑選【防禦／輔助／走位／攻擊】模組，自動編譯成完整晶片圖。',
    steps: [
      '點「載入練習題」後，先看右側的「🧩 V4 模組化拼裝」面板。',
      '這場敵人在歐羅巴極地泥沼作戰，試著幫我方雙足機把「② 輔助模組」選為「泥沼地形脫困」，按下「⚡ 編譯套用」！',
      '切回晶片網格可以看到它自動編譯進副程式 A，點「▶ 立即實戰驗收」體驗跳躍脫困！'
    ],
    arenaId: 'europa_depot',
    squadSize: 1,
    playerChassis: 'balanced',
    playerPrimary: 'mg',
    playerSecondary: 'missile',
    enemies: [
      {
        name: '極地巡邏機',
        chassisId: 'balanced',
        primaryWeapon: 'mg',
        secondaryWeapon: 'none',
        modularConfig: { defense: 'none', aux: 'none', movement: 'mid_kiter', offense: 'pulse_missile', params: { engageDist: 340, heatLimit: 78, shieldHpPct: 80 } },
        hpScale: 0.78
      }
    ],
    buildStarter: () =>
      compileModularProgram(
        { defense: 'none', aux: 'none', movement: 'mid_kiter', offense: 'pulse_missile', params: { engageDist: 330, heatLimit: 76, shieldHpPct: 80 } },
        { id: 'tut_2', name: '教學2：模組拼裝練習', cpuTier: 'standard' }
      ),
    buildSolution: () =>
      compileModularProgram(
        { defense: 'none', aux: 'terrain_evade', movement: 'mid_kiter', offense: 'pulse_missile', params: { engageDist: 330, heatLimit: 76, shieldHpPct: 80 } },
        { id: 'tut_2_sol', name: '教學2：參考解答', cpuTier: 'standard' }
      )
  },
  {
    id: 'lesson_3',
    order: 3,
    title: '第三課：越牆迫擊砲與高柱攔截',
    badge: 'V4 曲射戰術 · 1v1',
    summary: '艾歐熔爐聳立四座巨型冷卻塔柱，高空迫擊砲若直撞煙囪會在半空提前引爆！學會用「地質高柱」晶片自動側移換角。',
    steps: [
      '本關我方駕駛氣墊「獵犬」搭配曲射迫擊砲與 ECM 電戰壓制。',
      '載入解答可觀察主盤 (5,3)「地質與高柱 (迫砲受阻?)」如何在彈道被煙囪擋住時自動橫移換角！',
      '點「▶ 立即實戰驗收」，用 3D 鏡頭觀察高空拋物線彈道與高柱攔截特效！'
    ],
    arenaId: 'io_foundry',
    squadSize: 1,
    playerChassis: 'hover',
    playerPrimary: 'mg',
    playerSecondary: 'mortar',
    enemies: [
      {
        name: '熔爐守衛機',
        chassisId: 'quad',
        primaryWeapon: 'plasma',
        secondaryWeapon: 'missile',
        modularConfig: { defense: 'heat_guard', aux: 'none', movement: 'artillery_hold', offense: 'plasma_cannon', params: { engageDist: 420, heatLimit: 74, shieldHpPct: 80 } },
        hpScale: 0.82
      }
    ],
    buildStarter: () =>
      compileModularProgram(
        { defense: 'heat_guard', aux: 'none', movement: 'flank_skirmisher', offense: 'mortar_barrage', params: { engageDist: 360, heatLimit: 72, shieldHpPct: 80 } },
        { id: 'tut_3', name: '教學3：曲射與高柱練習', cpuTier: 'standard' }
      ),
    buildSolution: () => buildPresetProgram('v4_hover_ewar')
  },
  {
    id: 'lesson_4',
    order: 4,
    title: '第四課：神盾護盾與超遠程狙擊',
    badge: '高階 4 槽 · 1v1',
    summary: '在 4.8 倍大的火山要塞中，結合【神盾護盾管理＋搶佔高地＋狙擊拉距＋狙擊雷射】，發揮 880m 瞬發雷射威力！',
    steps: [
      '檢視高階 CPU 的雙副程式：副程式 A 負責「神盾護盾開關」，副程式 B 負責「制高點搶佔偵察」。',
      '主盤負責維持 480m 以上狙擊距離並確認 3D 射界通暢後點殺。',
      '點「▶ 立即實戰驗收」，切換「3D追尾」感受狙擊光束劃破大戰場的爽快感！'
    ],
    arenaId: 'io_fortress',
    squadSize: 1,
    playerChassis: 'quad',
    playerPrimary: 'laser',
    playerSecondary: 'emp',
    enemies: [
      {
        name: '重裝鐵蜘蛛',
        chassisId: 'quad',
        primaryWeapon: 'plasma',
        secondaryWeapon: 'missile',
        modularConfig: { defense: 'heat_guard', aux: 'none', movement: 'artillery_hold', offense: 'plasma_cannon', params: { engageDist: 420, heatLimit: 74, shieldHpPct: 80 } },
        hpScale: 0.85
      }
    ],
    buildStarter: () =>
      compileModularProgram(
        { defense: 'heat_guard', aux: 'none', movement: 'sniper_standoff', offense: 'sniper_laser', params: { engageDist: 480, heatLimit: 70, shieldHpPct: 85 } },
        { id: 'tut_4', name: '教學4：神盾狙擊練習', cpuTier: 'advanced' }
      ),
    buildSolution: () => buildPresetProgram('v4_quad_sniper')
  },
  {
    id: 'lesson_5',
    order: 5,
    title: '第五課：企業總部摩天廣場 3v3 集火決戰',
    badge: '高階 4 槽 · 3v3',
    summary: '最終畢業考！在摩天大樓與雙高架空橋林立的企業總部核心廣場，運用「小隊集火協同」指揮三機小隊擊破親衛隊！',
    steps: [
      '在 5.2 倍大面積的企業總部核心廣場，善用右下角「即時戰術小地圖」掌握三機包抄位置。',
      '將「② 輔助模組」設為「小隊集火協同」，讓三台機體自動鎖定殘血目標集中點殺！',
      '點擊「▶ 立即實戰驗收」，感受 WebGL 3D 摩天建築群與巷戰火力交鋒！'
    ],
    arenaId: 'ganymede_core',
    squadSize: 3,
    playerChassis: 'balanced',
    playerPrimary: 'mg',
    playerSecondary: 'heavy_missile',
    enemies: [
      { name: '總部影隼-1', chassisId: 'light', primaryWeapon: 'shotgun', secondaryWeapon: 'missile', modularConfig: { defense: 'none', aux: 'terrain_evade', movement: 'close_rusher', offense: 'scatter_assault', params: { engageDist: 250, heatLimit: 76, shieldHpPct: 80 } }, hpScale: 0.84 },
      { name: '總部先鋒-2', chassisId: 'balanced', primaryWeapon: 'mg', secondaryWeapon: 'missile', modularConfig: { defense: 'missile_dodge', aux: 'none', movement: 'mid_kiter', offense: 'pulse_missile', params: { engageDist: 340, heatLimit: 76, shieldHpPct: 80 } }, hpScale: 0.84 },
      { name: '總部鐵蜘蛛-3', chassisId: 'quad', primaryWeapon: 'plasma', secondaryWeapon: 'missile', modularConfig: { defense: 'heat_guard', aux: 'none', movement: 'artillery_hold', offense: 'plasma_cannon', params: { engageDist: 430, heatLimit: 74, shieldHpPct: 80 } }, hpScale: 0.82 }
    ],
    buildStarter: () =>
      compileModularProgram(
        { defense: 'missile_dodge', aux: 'none', movement: 'mid_kiter', offense: 'pulse_missile', params: { engageDist: 350, heatLimit: 74, shieldHpPct: 82 } },
        { id: 'tut_5', name: '教學5：總部 3v3 畢業考', cpuTier: 'advanced' }
      ),
    buildSolution: () =>
      compileModularProgram(
        { defense: 'missile_dodge', aux: 'squad_focus', movement: 'mid_kiter', offense: 'pulse_missile', params: { engageDist: 350, heatLimit: 74, shieldHpPct: 82 } },
        { id: 'tut_5_sol', name: '教學5：集火解答', cpuTier: 'advanced' }
      )
  }
];
