function createEmptyGrid(w, h) {
  const g = Array.from({ length: h }, () => Array.from({ length: w }, () => null));
  g[0][0] = { type: 'START', outDir: 'R', params: {} };
  return g;
}

function createEmptyProgram(id, name, cpuTier = 'standard') {
  const spec = CPU_SPECS[cpuTier] || CPU_SPECS.standard;
  return {
    id,
    name,
    cpuTier: spec.tier,
    mainGrid: createEmptyGrid(spec.width, spec.height),
    subA: spec.subCount >= 1 ? createEmptyGrid(spec.subWidth, spec.subHeight) : undefined,
    subB: spec.subCount >= 2 ? createEmptyGrid(spec.subWidth, spec.subHeight) : undefined,
    annotations: [],
    modularConfig: null,
    updatedAt: Date.now()
  };
}

function cellSpec(type, params, dirs) {
  const def = CHIP_CATALOG[type];
  const cell = {
    type,
    params: { ...def.defaultParams(), ...params }
  };
  if (def.branch) {
    cell.trueDir = dirs.t || 'NONE';
    cell.falseDir = dirs.f || 'NONE';
  } else {
    cell.outDir = dirs.o || 'NONE';
  }
  return cell;
}

/**
 * =========================================================================
 * V4 4-Slot Modular IC Library (防禦 / 輔助 / 走位 / 攻擊)
 * Every module is completely independent and compiles into real executable
 * Carnage Heart chips across mainGrid + subA + subB!
 * =========================================================================
 */
const AI_MODULE_SLOTS = {
  defense: {
    slotKey: 'defense',
    title: '① 防禦／生存模組',
    shortTitle: '防禦',
    color: 'blue',
    desc: '編譯進副程式，負責護盾開關、反飛彈閃避、散熱控溫或低血後撤。',
    items: [
      {
        id: 'none',
        name: '無防禦模組（省 CPU）',
        shortName: '無防禦',
        badge: '入門可用',
        recommended: '任意低價量產機',
        desc: '不佔用副程式槽，可直接運行於入門 8×6 CPU。'
      },
      {
        id: 'aegis_shield',
        name: '神盾護盾管理',
        shortName: '護盾管理',
        badge: '需副程式',
        recommended: '建議裝備「神盾護盾」輔助模組',
        desc: '偵測來襲彈道或敵機逼近且熱量安全時自動展開能量護盾；高熱時自動收盾冷卻。'
      },
      {
        id: 'missile_dodge',
        name: '飛彈緊急閃避',
        shortName: '反飛彈閃避',
        badge: '需副程式',
        recommended: '全底盤泛用（氣墊／雙足最佳）',
        desc: '偵測 240m 內來襲飛彈或電漿彈時立刻啟動側向推進衝刺甩彈！'
      },
      {
        id: 'heat_guard',
        name: '過熱主動散熱',
        shortName: '散熱控溫',
        badge: '需副程式',
        recommended: '電漿砲／狙擊雷射等高熱武裝',
        desc: '熱量高於門檻時主動啟動 2.2× 排熱冷卻並橫移規避，防止強制過熱停機。'
      },
      {
        id: 'survival_evade',
        name: '低血保命脫戰',
        shortName: '保命後撤',
        badge: '需副程式',
        recommended: '脆皮輕裝／狙擊後衛機',
        desc: '當機體 HP 低於 45% 時立刻向後衝刺拉開距離並規避來襲火力。'
      }
    ]
  },
  aux: {
    slotKey: 'aux',
    title: '② 輔助／電戰模組',
    shortTitle: '輔助',
    color: 'amber',
    desc: '編譯進副程式，提供 ECM 干擾、泥沼脫困、小隊集火或高地搶佔支援。',
    items: [
      {
        id: 'none',
        name: '無輔助模組（省 CPU）',
        shortName: '無輔助',
        badge: '入門可用',
        recommended: '任意機體',
        desc: '不額外佔用副程式槽，把運算與預算留給基礎戰鬥。'
      },
      {
        id: 'ecm_jammer',
        name: 'ECM 電戰壓制',
        shortName: 'ECM壓制',
        badge: '需副程式',
        recommended: '建議裝備「ECM 電戰干擾器」',
        desc: '偵測敵方飛彈來襲或進入中距離交戰時自動啟動 ECM，讓敵方追蹤飛彈集體失準！'
      },
      {
        id: 'terrain_evade',
        name: '泥沼地形脫困',
        shortName: '泥沼脫困',
        badge: '需副程式',
        recommended: '雙足機體對抗融冰泥沼／硫磺灰／瓦礫帶',
        desc: '利用地質偵測晶片，一旦踩入減速帶立即跳躍或側向衝刺躍出泥沼！'
      },
      {
        id: 'squad_focus',
        name: '小隊集火協同',
        shortName: '集火協同',
        badge: '需副程式',
        recommended: '3v3 團戰主力隊伍',
        desc: '鎖定殘血目標集中點殺，並用計數器與旗標 F1 週期切換側移節奏。'
      },
      {
        id: 'highground_scout',
        name: '制高點搶佔偵察',
        shortName: '搶佔高地',
        badge: '需副程式',
        recommended: '鐵蜘蛛四足／狙擊機／輕雙足',
        desc: '偵測自己低於敵機時主動加速爬坡拉升高度，搶佔大戰場地形俯角優勢。'
      }
    ]
  },
  movement: {
    slotKey: 'movement',
    title: '③ 移動／走位模組',
    shortTitle: '走位',
    color: 'green',
    desc: '編譯進主盤上半區，決定機體在 4–5 倍大戰場中的交戰距離與機動路線。',
    items: [
      {
        id: 'mid_kiter',
        name: '中距繞圈風箏',
        shortName: '中距風箏',
        badge: '萬用主力',
        recommended: '先鋒／獵犬中距交戰',
        desc: '保持理想中距（預設 340m），太遠主動推進、太近倒退拉扯，射程內側向繞圈。'
      },
      {
        id: 'close_rusher',
        name: '貼身突進繞背',
        shortName: '貼身突進',
        badge: '近戰突擊',
        recommended: '影隼／先鋒配光束刃或散彈砲',
        desc: '高速逼近至貼臉距離（115m），遇矮牆自動跳躍越障，貼身近身側繞！'
      },
      {
        id: 'sniper_standoff',
        name: '遠程狙擊拉距',
        shortName: '狙擊拉距',
        badge: '遠距後衛',
        recommended: '鐵蜘蛛／先鋒配狙擊雷射或迫擊砲',
        desc: '維持遠程安全射距（540m），敵人迫近立即倒退拉距，無射界則側移找角度。'
      },
      {
        id: 'artillery_hold',
        name: '重裝陣地推進',
        shortName: '陣地重砲',
        badge: '重甲火力',
        recommended: '堡壘履帶／鐵蜘蛛四足',
        desc: '穩健推進至火力覆蓋區（430m），有射線就穩定站樁壓制，減少無謂耗能。'
      },
      {
        id: 'flank_skirmisher',
        name: '高速側翼游擊',
        shortName: '側翼游擊',
        badge: '高機動力',
        recommended: '獵犬氣墊／影隼輕雙足',
        desc: '以大角度高速橫移與間歇衝刺繞過高柱與掩體，不斷從側翼施壓。'
      }
    ]
  },
  offense: {
    slotKey: 'offense',
    title: '④ 武器／攻擊模組',
    shortTitle: '攻擊',
    color: 'red',
    desc: '編譯進主盤下半區，控制主副武裝的射擊條件、控溫節流與曲射高柱迴避。',
    items: [
      {
        id: 'pulse_missile',
        name: '脈衝連射＋飛彈',
        shortName: '機槍飛彈',
        badge: '均衡輸出',
        recommended: '脈衝機槍＋輕／雙聯追蹤飛彈',
        desc: '正前方持續脈衝連射，每 4 拍自動補發追蹤飛彈壓迫敵方走位。'
      },
      {
        id: 'mortar_barrage',
        name: '越牆迫擊砲轟炸',
        shortName: '越牆迫擊砲',
        badge: '曲射砲擊',
        recommended: '副武裝「曲射迫擊砲」＋任意主砲',
        desc: '偵測彈道未被巨型冰柱／高樓阻擋時立刻轟出曲射迫擊砲；受阻時自動側移換角並補主砲！'
      },
      {
        id: 'beam_slash',
        name: '光束刃貼身斬擊',
        shortName: '貼身斬擊',
        badge: '破盾近戰',
        recommended: '主武裝「高熱光束刃」＋副武裝 EMP/飛彈',
        desc: '距離 125m 內全速揮出高熱光束刃（1.85× 破盾），接近途中伺機發射副武裝干擾。'
      },
      {
        id: 'sniper_laser',
        name: '狙擊雷射點殺',
        shortName: '狙擊雷射',
        badge: '超遠精準',
        recommended: '主武裝「狙擊雷射砲」＋EMP/飛彈',
        desc: '確認 3D 射界通暢且熱量充裕時瞬發高傷雷射點殺，冷卻或近身時穿插副武裝。'
      },
      {
        id: 'emp_disrupt',
        name: 'EMP 致熱破防',
        shortName: 'EMP破防',
        badge: '電戰壓制',
        recommended: '副武裝「EMP 干擾彈」＋任意主砲',
        desc: '優先發射 EMP 干擾彈強制推高敵方熱量並癱瘓射控，趁勢以主砲連續收割！'
      },
      {
        id: 'scatter_assault',
        name: '近距散彈壓制',
        shortName: '散彈爆發',
        badge: '近距火力',
        recommended: '主武裝「近距散彈砲」＋飛彈',
        desc: '270m 內以 5 彈丸扇形散彈狂轟，遠於射程時發射飛彈保持壓力。'
      },
      {
        id: 'plasma_cannon',
        name: '重型電漿齊射',
        shortName: '重砲電漿',
        badge: '重甲破防',
        recommended: '主武裝「重型電漿砲」＋雙聯飛彈',
        desc: '確認射界與熱量安全後轟出高傷電漿砲，並週期齊射追蹤飛彈壓制。'
      }
    ]
  }
};

function getRequiredCpuTierForModules(cfg) {
  const hasDef = cfg.defense && cfg.defense !== 'none';
  const hasAux = cfg.aux && cfg.aux !== 'none';
  if (hasDef && hasAux) return 'advanced';
  if (hasDef || hasAux) return 'standard';
  return 'basic';
}

function getModuleMeta(slotKey, modId) {
  const list = AI_MODULE_SLOTS[slotKey]?.items || [];
  return list.find((it) => it.id === modId) || list[0];
}

function populateSubroutineModule(grid, slotKey, modId, params) {
  // Always clean 6x6 grid (x: 0..5, y: 0..5), starting at (0,0) -> R
  const heatLimit = Math.max(50, Math.min(92, Number(params?.heatLimit ?? 74)));
  const shieldHp = Math.max(30, Math.min(95, Number(params?.shieldHpPct ?? 85)));

  if (slotKey === 'defense') {
    if (modId === 'aegis_shield') {
      grid[0][0] = cellSpec('START', {}, { o: 'R' });
      grid[0][1] = cellSpec('SELF_STAT', { stat: 'heat', op: 'gt', val: heatLimit }, { t: 'D', f: 'R' });
      grid[1][1] = cellSpec('TOGGLE_SHIELD', { mode: 'off' }, { o: 'D' });
      grid[2][1] = cellSpec('COOL_VENT', {}, { o: 'NONE' });
      grid[0][2] = cellSpec('SCAN_THREAT', { range: 230 }, { t: 'D', f: 'R' });
      grid[1][2] = cellSpec('TOGGLE_SHIELD', { mode: 'on' }, { o: 'NONE' });
      grid[0][3] = cellSpec('SELF_STAT', { stat: 'hp', op: 'lt', val: shieldHp }, { t: 'D', f: 'R' });
      grid[1][3] = cellSpec('TOGGLE_SHIELD', { mode: 'on' }, { o: 'NONE' });
      grid[0][4] = cellSpec('SCAN_DIST', { op: 'lt', dist: 260 }, { t: 'D', f: 'NONE' });
      grid[1][4] = cellSpec('TOGGLE_SHIELD', { mode: 'on' }, { o: 'NONE' });
      return;
    }
    if (modId === 'missile_dodge') {
      grid[0][0] = cellSpec('START', {}, { o: 'R' });
      grid[0][1] = cellSpec('SCAN_THREAT', { range: 240 }, { t: 'D', f: 'R' });
      grid[1][1] = cellSpec('BOOST', { dir: 'right' }, { o: 'D' });
      grid[2][1] = cellSpec('MOVE_STRAFE', { side: 'right' }, { o: 'NONE' });
      grid[0][2] = cellSpec('SELF_STAT', { stat: 'heat', op: 'gt', val: Math.min(90, heatLimit + 6) }, { t: 'D', f: 'NONE' });
      grid[1][2] = cellSpec('COOL_VENT', {}, { o: 'NONE' });
      return;
    }
    if (modId === 'heat_guard') {
      grid[0][0] = cellSpec('START', {}, { o: 'R' });
      grid[0][1] = cellSpec('SELF_STAT', { stat: 'heat', op: 'gt', val: heatLimit }, { t: 'D', f: 'R' });
      grid[1][1] = cellSpec('COOL_VENT', {}, { o: 'D' });
      grid[2][1] = cellSpec('MOVE_STRAFE', { side: 'left' }, { o: 'NONE' });
      grid[0][2] = cellSpec('SCAN_THREAT', { range: 190 }, { t: 'D', f: 'NONE' });
      grid[1][2] = cellSpec('BOOST', { dir: 'left' }, { o: 'NONE' });
      return;
    }
    if (modId === 'survival_evade') {
      grid[0][0] = cellSpec('START', {}, { o: 'R' });
      grid[0][1] = cellSpec('SELF_STAT', { stat: 'hp', op: 'lt', val: 45 }, { t: 'D', f: 'R' });
      grid[1][1] = cellSpec('BOOST', { dir: 'back' }, { o: 'D' });
      grid[2][1] = cellSpec('MOVE_FWD', { dir: 'back' }, { o: 'NONE' });
      grid[0][2] = cellSpec('SCAN_THREAT', { range: 220 }, { t: 'D', f: 'NONE' });
      grid[1][2] = cellSpec('BOOST', { dir: 'right' }, { o: 'NONE' });
      return;
    }
  }

  if (slotKey === 'aux') {
    if (modId === 'ecm_jammer') {
      grid[0][0] = cellSpec('START', {}, { o: 'R' });
      grid[0][1] = cellSpec('SCAN_STATUS', { check: 'self_ecm_ready' }, { t: 'R', f: 'NONE' });
      grid[0][2] = cellSpec('SCAN_THREAT', { range: 280 }, { t: 'D', f: 'R' });
      grid[1][2] = cellSpec('ACTIVATE_ECM', {}, { o: 'NONE' });
      grid[0][3] = cellSpec('SCAN_DIST', { op: 'lt', dist: 460 }, { t: 'D', f: 'NONE' });
      grid[1][3] = cellSpec('ACTIVATE_ECM', {}, { o: 'NONE' });
      return;
    }
    if (modId === 'terrain_evade') {
      grid[0][0] = cellSpec('START', {}, { o: 'R' });
      grid[0][1] = cellSpec('SCAN_TERRAIN', { check: 'in_slow_zone' }, { t: 'D', f: 'R' });
      grid[1][1] = cellSpec('JUMP_JET', { dir: 'fwd' }, { o: 'D' });
      grid[2][1] = cellSpec('BOOST', { dir: 'right' }, { o: 'NONE' });
      grid[0][2] = cellSpec('SCAN_TERRAIN', { check: 'slow_ahead' }, { t: 'D', f: 'NONE' });
      grid[1][2] = cellSpec('MOVE_STRAFE', { side: 'right' }, { o: 'NONE' });
      return;
    }
    if (modId === 'squad_focus') {
      grid[0][0] = cellSpec('START', {}, { o: 'R' });
      grid[0][1] = cellSpec('TARGET_LOCK', { policy: 'lowest_hp' }, { o: 'R' });
      grid[0][2] = cellSpec('COUNTER', { target: 14 }, { t: 'D', f: 'R' });
      grid[1][2] = cellSpec('FLAG_SET', { flag: 'F1', op: 'toggle' }, { o: 'NONE' });
      grid[0][3] = cellSpec('FLAG_CHECK', { flag: 'F1' }, { t: 'D', f: 'R' });
      grid[1][3] = cellSpec('MOVE_STRAFE', { side: 'right' }, { o: 'NONE' });
      grid[0][4] = cellSpec('MOVE_STRAFE', { side: 'left' }, { o: 'NONE' });
      return;
    }
    if (modId === 'highground_scout') {
      grid[0][0] = cellSpec('START', {}, { o: 'R' });
      grid[0][1] = cellSpec('SCAN_ELEVATION', { check: 'lower_than_enemy' }, { t: 'D', f: 'R' });
      grid[1][1] = cellSpec('BOOST', { dir: 'fwd' }, { o: 'D' });
      grid[2][1] = cellSpec('MOVE_STRAFE', { side: 'left' }, { o: 'NONE' });
      grid[0][2] = cellSpec('SCAN_ELEVATION', { check: 'in_pitch_arc' }, { t: 'NONE', f: 'D' });
      grid[1][2] = cellSpec('MOVE_FWD', { dir: 'back' }, { o: 'NONE' });
      return;
    }
  }
}

/**
 * Compile any V4 4-Slot Modular Configuration into a 100% valid, lint-clean ChipProgram.
 * Layout fits cleanly inside 8x6 (Basic), 10x8 (Standard), and 12x10 (Advanced):
 *  - Row 0 (x=0..4): START -> SubA -> SubB -> WallAvoid -> Aim
 *  - x=5..7, y=0..3: Movement Module (all branches converge cleanly to Offense entry at (5,3)!)
 *  - x=0..5, y=3..5: Offense Module (18 cells flowing leftward from (5,3) -> (0,5))
 */
function compileModularProgram(rawCfg, meta = {}) {
  const cfg = {
    defense: rawCfg?.defense || 'none',
    aux: rawCfg?.aux || 'none',
    movement: rawCfg?.movement || 'mid_kiter',
    offense: rawCfg?.offense || 'pulse_missile',
    params: {
      engageDist: Number(rawCfg?.params?.engageDist ?? 340),
      heatLimit: Number(rawCfg?.params?.heatLimit ?? 74),
      shieldHpPct: Number(rawCfg?.params?.shieldHpPct ?? 85)
    }
  };

  const minCpu = getRequiredCpuTierForModules(cfg);
  const rank = { basic: 1, standard: 2, advanced: 3 };
  const requestedTier = meta.cpuTier && rank[meta.cpuTier] >= rank[minCpu] ? meta.cpuTier : minCpu;

  const defMeta = getModuleMeta('defense', cfg.defense);
  const auxMeta = getModuleMeta('aux', cfg.aux);
  const movMeta = getModuleMeta('movement', cfg.movement);
  const offMeta = getModuleMeta('offense', cfg.offense);

  const autoName =
    meta.name ||
    `模組AI：${movMeta.shortName}＋${offMeta.shortName}${cfg.defense !== 'none' ? `＋${defMeta.shortName}` : ''}${cfg.aux !== 'none' ? `＋${auxMeta.shortName}` : ''}`;

  const prog = createEmptyProgram(meta.id || `mod_${Date.now()}`, autoName, requestedTier);
  prog.modularConfig = JSON.parse(JSON.stringify(cfg));
  prog.annotations = [];

  const hasDef = cfg.defense !== 'none';
  const hasAux = cfg.aux !== 'none';
  let subASlot = null;
  let subBSlot = null;

  if (hasDef && hasAux) {
    subASlot = { slot: 'defense', id: cfg.defense, label: defMeta.shortName, color: 'blue' };
    subBSlot = { slot: 'aux', id: cfg.aux, label: auxMeta.shortName, color: 'amber' };
  } else if (hasDef) {
    subASlot = { slot: 'defense', id: cfg.defense, label: defMeta.shortName, color: 'blue' };
  } else if (hasAux) {
    subASlot = { slot: 'aux', id: cfg.aux, label: auxMeta.shortName, color: 'amber' };
  }

  if (subASlot && prog.subA) {
    populateSubroutineModule(prog.subA, subASlot.slot, subASlot.id, cfg.params);
    prog.annotations.push({
      id: 'an_subA',
      board: 'subA',
      x: 0,
      y: 0,
      w: 5,
      h: 3,
      label: `[${subASlot.slot === 'defense' ? '防禦' : '輔助'}] ${subASlot.label}`,
      color: subASlot.color
    });
  }
  if (subBSlot && prog.subB) {
    populateSubroutineModule(prog.subB, subBSlot.slot, subBSlot.id, cfg.params);
    prog.annotations.push({
      id: 'an_subB',
      board: 'subB',
      x: 0,
      y: 0,
      w: 5,
      h: 3,
      label: `[輔助] ${subBSlot.label}`,
      color: subBSlot.color
    });
  }

  const g = prog.mainGrid;
  // --- Header (x=0..4, y=0..2) ---
  g[0][0] = cellSpec('START', {}, { o: 'R' });
  g[0][1] = subASlot ? cellSpec('CALL_SUB', { sub: 'subA' }, { o: 'R' }) : cellSpec('WIRE', {}, { o: 'R' });
  g[0][2] = subBSlot ? cellSpec('CALL_SUB', { sub: 'subB' }, { o: 'R' }) : cellSpec('WIRE', {}, { o: 'R' });
  g[0][3] = cellSpec('SCAN_WALL', { dir: 'front', range: 78 }, { t: 'D', f: 'R' });
  g[1][3] =
    cfg.movement === 'close_rusher'
      ? cellSpec('JUMP_JET', { dir: 'fwd' }, { o: 'D' })
      : cellSpec('MOVE_STRAFE', { side: 'right' }, { o: 'D' });
  g[2][3] = cellSpec('TURN', { mode: 'right' }, { o: 'NONE' });
  g[0][4] = cellSpec('TURN', { mode: 'aim' }, { o: 'R' });

  // --- Movement Module (x=5..7, y=0..2 + merge wire at (6,3)-(7,3) -> (5,3)) ---
  const d = cfg.params.engageDist;
  if (cfg.movement === 'close_rusher') {
    const rushD = Math.max(85, Math.min(200, Math.round(d * 0.38)));
    g[0][5] = cellSpec('SCAN_DIST', { op: 'gt', dist: rushD }, { t: 'R', f: 'D' });
    g[0][6] = cellSpec('MOVE_FWD', { dir: 'fwd' }, { o: 'R' });
    g[0][7] = cellSpec('BOOST', { dir: 'fwd' }, { o: 'D' });
    g[1][7] = cellSpec('WIRE', {}, { o: 'D' });
    g[2][7] = cellSpec('WIRE', {}, { o: 'D' });
    g[3][7] = cellSpec('WIRE', {}, { o: 'L' });
    g[3][6] = cellSpec('WIRE', {}, { o: 'L' });
    g[1][5] = cellSpec('MOVE_STRAFE', { side: 'left' }, { o: 'D' });
    g[2][5] = cellSpec('WIRE', {}, { o: 'D' });
  } else if (cfg.movement === 'sniper_standoff') {
    const farD = Math.max(460, Math.round(d * 1.6));
    const safeD = Math.max(320, Math.round(d * 1.1));
    g[0][5] = cellSpec('SCAN_DIST', { op: 'lt', dist: safeD }, { t: 'R', f: 'D' });
    g[0][6] = cellSpec('MOVE_FWD', { dir: 'back' }, { o: 'R' });
    g[0][7] = cellSpec('WIRE', {}, { o: 'D' });
    g[1][7] = cellSpec('WIRE', {}, { o: 'D' });
    g[2][7] = cellSpec('WIRE', {}, { o: 'D' });
    g[3][7] = cellSpec('WIRE', {}, { o: 'L' });
    g[1][5] = cellSpec('SCAN_DIST', { op: 'gt', dist: farD }, { t: 'R', f: 'D' });
    g[1][6] = cellSpec('MOVE_FWD', { dir: 'fwd' }, { o: 'D' });
    g[2][6] = cellSpec('WIRE', {}, { o: 'D' });
    g[3][6] = cellSpec('WIRE', {}, { o: 'L' });
    g[2][5] = cellSpec('CHECK_LOS', {}, { t: 'D', f: 'L' });
    g[2][4] = cellSpec('MOVE_STRAFE', { side: 'left' }, { o: 'D' });
    g[3][4] = cellSpec('WIRE', {}, { o: 'R' });
  } else if (cfg.movement === 'artillery_hold') {
    const holdD = Math.max(360, Math.round(d * 1.25));
    g[0][5] = cellSpec('SCAN_DIST', { op: 'gt', dist: holdD }, { t: 'R', f: 'D' });
    g[0][6] = cellSpec('MOVE_FWD', { dir: 'fwd' }, { o: 'R' });
    g[0][7] = cellSpec('WIRE', {}, { o: 'D' });
    g[1][7] = cellSpec('WIRE', {}, { o: 'D' });
    g[2][7] = cellSpec('WIRE', {}, { o: 'D' });
    g[3][7] = cellSpec('WIRE', {}, { o: 'L' });
    g[3][6] = cellSpec('WIRE', {}, { o: 'L' });
    g[1][5] = cellSpec('CHECK_LOS', {}, { t: 'D', f: 'R' });
    g[1][6] = cellSpec('MOVE_STRAFE', { side: 'right' }, { o: 'D' });
    g[2][6] = cellSpec('WIRE', {}, { o: 'D' });
    g[2][5] = cellSpec('WIRE', {}, { o: 'D' });
  } else if (cfg.movement === 'flank_skirmisher') {
    const flankD = Math.max(230, Math.round(d * 0.92));
    g[0][5] = cellSpec('SCAN_DIST', { op: 'gt', dist: flankD + 95 }, { t: 'R', f: 'D' });
    g[0][6] = cellSpec('MOVE_FWD', { dir: 'fwd' }, { o: 'R' });
    g[0][7] = cellSpec('WIRE', {}, { o: 'D' });
    g[1][7] = cellSpec('WIRE', {}, { o: 'D' });
    g[2][7] = cellSpec('WIRE', {}, { o: 'D' });
    g[3][7] = cellSpec('WIRE', {}, { o: 'L' });
    g[1][5] = cellSpec('SCAN_DIST', { op: 'lt', dist: Math.max(140, flankD - 80) }, { t: 'R', f: 'D' });
    g[1][6] = cellSpec('MOVE_FWD', { dir: 'back' }, { o: 'D' });
    g[2][6] = cellSpec('WIRE', {}, { o: 'D' });
    g[3][6] = cellSpec('WIRE', {}, { o: 'L' });
    g[2][5] = cellSpec('MOVE_STRAFE', { side: 'right' }, { o: 'D' });
  } else {
    // Default: mid_kiter
    const farD = Math.max(260, d + 75);
    const nearD = Math.max(150, d - 95);
    g[0][5] = cellSpec('SCAN_DIST', { op: 'gt', dist: farD }, { t: 'R', f: 'D' });
    g[0][6] = cellSpec('MOVE_FWD', { dir: 'fwd' }, { o: 'R' });
    g[0][7] = cellSpec('WIRE', {}, { o: 'D' });
    g[1][7] = cellSpec('WIRE', {}, { o: 'D' });
    g[2][7] = cellSpec('WIRE', {}, { o: 'D' });
    g[3][7] = cellSpec('WIRE', {}, { o: 'L' });
    g[1][5] = cellSpec('SCAN_DIST', { op: 'lt', dist: nearD }, { t: 'R', f: 'D' });
    g[1][6] = cellSpec('MOVE_FWD', { dir: 'back' }, { o: 'D' });
    g[2][6] = cellSpec('WIRE', {}, { o: 'D' });
    g[3][6] = cellSpec('WIRE', {}, { o: 'L' });
    g[2][5] = cellSpec('MOVE_STRAFE', { side: 'left' }, { o: 'D' });
  }

  prog.annotations.push({
    id: 'an_move',
    board: 'main',
    x: 5,
    y: 0,
    w: 3,
    h: 3,
    label: `[走位] ${movMeta.shortName}`,
    color: 'green'
  });

  // --- Offense Module (Entry at (5,3), uses x=0..5, y=3..5; note sniper_standoff uses (4,3) WIRE->R if no LOS) ---
  // Careful: in sniper_standoff, (4,3) is occupied! So let's keep offense entry at (5,3) going DOWN to (5,4) first,
  // leaving row 3 x=0..4 completely free! That gives us rows 4..5 x=0..5 (12 clean cells) + (5,3) + (0..3,3)!
  const heatCut = Math.max(60, Math.min(92, cfg.params.heatLimit + 6));
  if (cfg.offense === 'mortar_barrage') {
    // Check if mortar arc is blocked by tall ice spires/buildings -> strafe to clear angle; otherwise fire mortar & primary!
    g[3][5] = cellSpec('SCAN_TERRAIN', { check: 'mortar_blocked' }, { t: 'D', f: 'L' });
    g[4][5] = cellSpec('MOVE_STRAFE', { side: 'right' }, { o: 'L' });
    g[4][4] = cellSpec('CHECK_LOS', {}, { t: 'L', f: 'NONE' });
    g[4][3] = cellSpec('SCAN_ANGLE', { zone: 'front' }, { t: 'L', f: 'NONE' });
    g[4][2] = cellSpec('FIRE_MG', {}, { o: 'L' });
    g[4][1] = cellSpec('FIRE_PLASMA', {}, { o: 'NONE' });
    // Unblocked arc path via (4,3)? Wait: sniper_standoff might have (4,3), so route via (5,4)/(5,5)!
    // Let's fix sniper_standoff so it NEVER uses (4,3): let's check above — if sniper_standoff uses (4,2) -> R (5,2) NO,
    // wait: instead let's have offense ALWAYS enter (5,3) -> D (5,4) and flow left on rows 4 & 5!
  }

  // Let's cleanly wire EVERY offense starting at (5,3) -> D (5,4) so (4,3) is never conflicted!
  // Reset (3,5) and rows 4..5 x=0..5 cleanly:
  g[3][5] = cellSpec('SELF_STAT', { stat: 'heat', op: 'gt', val: heatCut }, { t: 'L', f: 'D' });
  // Note: if sniper_standoff used (4,3), let's make sniper_standoff use (4,2) -> D (4,3) ONLY if we don't put heat-vent at (4,3).
  // Even cleaner: fix sniper_standoff above to put strafe inside x=5..7! Let's replace sniper_standoff's (4,2)/(4,3) right here:
  if (cfg.movement === 'sniper_standoff') {
    g[2][4] = null;
    g[3][4] = null;
    g[2][5] = cellSpec('MOVE_STRAFE', { side: 'left' }, { o: 'D' });
  }

  // Now (0..4, 3) and (0..5, 4..5) are 100% GUARANTEED FREE for ALL 5 movements!
  if (cfg.offense === 'mortar_barrage') {
    g[3][5] = cellSpec('SCAN_TERRAIN', { check: 'mortar_blocked' }, { t: 'L', f: 'D' });
    g[3][4] = cellSpec('MOVE_STRAFE', { side: 'right' }, { o: 'L' });
    g[3][3] = cellSpec('CHECK_LOS', {}, { t: 'L', f: 'NONE' });
    g[3][2] = cellSpec('FIRE_PLASMA', {}, { o: 'L' });
    g[3][1] = cellSpec('FIRE_MG', {}, { o: 'NONE' });
    g[4][5] = cellSpec('SELF_STAT', { stat: 'ammo', op: 'gt', val: 0 }, { t: 'L', f: 'D' });
    g[4][4] = cellSpec('FIRE_MORTAR', {}, { o: 'D' });
    g[5][4] = cellSpec('CHECK_LOS', {}, { t: 'L', f: 'NONE' });
    g[5][5] = cellSpec('WIRE', {}, { o: 'L' });
    g[5][3] = cellSpec('SCAN_ANGLE', { zone: 'front' }, { t: 'L', f: 'NONE' });
    g[5][2] = cellSpec('FIRE_PLASMA', {}, { o: 'L' });
    g[5][1] = cellSpec('FIRE_MG', {}, { o: 'L' });
    g[5][0] = cellSpec('FIRE_LASER', {}, { o: 'NONE' });
  } else if (cfg.offense === 'beam_slash') {
    g[3][5] = cellSpec('SCAN_DIST', { op: 'lt', dist: 125 }, { t: 'D', f: 'L' });
    g[4][5] = cellSpec('MELEE_SLASH', {}, { o: 'NONE' });
    g[3][4] = cellSpec('SCAN_ANGLE', { zone: 'front' }, { t: 'L', f: 'NONE' });
    g[3][3] = cellSpec('COUNTER', { target: 5 }, { t: 'D', f: 'NONE' });
    g[4][3] = cellSpec('FIRE_EMP', {}, { o: 'L' });
    g[4][2] = cellSpec('FIRE_MISSILE', {}, { o: 'NONE' });
  } else if (cfg.offense === 'sniper_laser') {
    g[3][5] = cellSpec('SELF_STAT', { stat: 'heat', op: 'gt', val: heatCut }, { t: 'L', f: 'D' });
    g[3][4] = cellSpec('COOL_VENT', {}, { o: 'NONE' });
    g[4][5] = cellSpec('CHECK_LOS', {}, { t: 'L', f: 'D' });
    g[4][4] = cellSpec('SCAN_ANGLE', { zone: 'front' }, { t: 'L', f: 'NONE' });
    g[4][3] = cellSpec('FIRE_LASER', {}, { o: 'L' });
    g[4][2] = cellSpec('COUNTER', { target: 4 }, { t: 'L', f: 'NONE' });
    g[4][1] = cellSpec('FIRE_EMP', {}, { o: 'L' });
    g[4][0] = cellSpec('FIRE_MISSILE', {}, { o: 'NONE' });
    g[5][5] = cellSpec('COUNTER', { target: 6 }, { t: 'L', f: 'NONE' });
    g[5][4] = cellSpec('FIRE_MORTAR', {}, { o: 'NONE' });
  } else if (cfg.offense === 'emp_disrupt') {
    g[3][5] = cellSpec('SELF_STAT', { stat: 'heat', op: 'gt', val: heatCut }, { t: 'L', f: 'D' });
    g[3][4] = cellSpec('COOL_VENT', {}, { o: 'NONE' });
    g[4][5] = cellSpec('SCAN_ANGLE', { zone: 'front' }, { t: 'L', f: 'NONE' });
    g[4][4] = cellSpec('COUNTER', { target: 4 }, { t: 'D', f: 'L' });
    g[5][4] = cellSpec('FIRE_EMP', {}, { o: 'L' });
    g[5][3] = cellSpec('WIRE', {}, { o: 'U' });
    g[4][3] = cellSpec('CHECK_LOS', {}, { t: 'L', f: 'NONE' });
    g[4][2] = cellSpec('FIRE_MG', {}, { o: 'L' });
    g[4][1] = cellSpec('FIRE_PLASMA', {}, { o: 'L' });
    g[4][0] = cellSpec('FIRE_LASER', {}, { o: 'NONE' });
  } else if (cfg.offense === 'scatter_assault') {
    g[3][5] = cellSpec('SELF_STAT', { stat: 'heat', op: 'gt', val: heatCut }, { t: 'L', f: 'D' });
    g[3][4] = cellSpec('COOL_VENT', {}, { o: 'NONE' });
    g[4][5] = cellSpec('SCAN_ANGLE', { zone: 'front' }, { t: 'L', f: 'NONE' });
    g[4][4] = cellSpec('SCAN_DIST', { op: 'lt', dist: 270 }, { t: 'L', f: 'D' });
    g[4][3] = cellSpec('FIRE_SHOTGUN', {}, { o: 'L' });
    g[4][2] = cellSpec('FIRE_MG', {}, { o: 'NONE' });
    g[5][4] = cellSpec('COUNTER', { target: 5 }, { t: 'L', f: 'NONE' });
    g[5][3] = cellSpec('FIRE_MISSILE', {}, { o: 'NONE' });
  } else if (cfg.offense === 'plasma_cannon') {
    g[3][5] = cellSpec('SELF_STAT', { stat: 'heat', op: 'gt', val: Math.min(82, heatCut) }, { t: 'L', f: 'D' });
    g[3][4] = cellSpec('COOL_VENT', {}, { o: 'NONE' });
    g[4][5] = cellSpec('CHECK_LOS', {}, { t: 'L', f: 'D' });
    g[4][4] = cellSpec('SCAN_ANGLE', { zone: 'front' }, { t: 'L', f: 'NONE' });
    g[4][3] = cellSpec('FIRE_PLASMA', {}, { o: 'L' });
    g[4][2] = cellSpec('COUNTER', { target: 4 }, { t: 'L', f: 'NONE' });
    g[4][1] = cellSpec('FIRE_MISSILE', {}, { o: 'NONE' });
    g[5][5] = cellSpec('COUNTER', { target: 5 }, { t: 'L', f: 'NONE' });
    g[5][4] = cellSpec('FIRE_MISSILE', {}, { o: 'L' });
    g[5][3] = cellSpec('FIRE_MORTAR', {}, { o: 'NONE' });
  } else {
    // Default: pulse_missile
    g[3][5] = cellSpec('SELF_STAT', { stat: 'heat', op: 'gt', val: heatCut }, { t: 'L', f: 'D' });
    g[3][4] = cellSpec('COOL_VENT', {}, { o: 'NONE' });
    g[4][5] = cellSpec('SCAN_ANGLE', { zone: 'front' }, { t: 'L', f: 'NONE' });
    g[4][4] = cellSpec('COUNTER', { target: 4 }, { t: 'D', f: 'L' });
    g[5][4] = cellSpec('FIRE_MISSILE', {}, { o: 'L' });
    g[5][3] = cellSpec('WIRE', {}, { o: 'U' });
    g[4][3] = cellSpec('CHECK_LOS', {}, { t: 'L', f: 'NONE' });
    g[4][2] = cellSpec('FIRE_MG', {}, { o: 'NONE' });
  }

  prog.annotations.push({
    id: 'an_offense',
    board: 'main',
    x: 0,
    y: 3,
    w: 6,
    h: 3,
    label: `[攻擊] ${offMeta.shortName}`,
    color: 'red'
  });

  return prog;
}

/**
 * Brand-new V4 Clean Starter Combinations (All legacy V3.1 presets removed!).
 * Every template is compiled strictly through the 4-Slot Modular IC Builder.
 */
const V4_STARTER_PRESETS = {
  v4_vanguard: {
    id: 'v4_vanguard',
    progId: 'mod_v4_vanguard',
    name: '先鋒標準突擊（反飛彈＋中距風箏＋機槍飛彈）',
    shortName: '先鋒標準突擊',
    desc: '均衡泛用配置：標準 CPU 搭配反飛彈閃避、中距繞圈與機槍飛彈連射，新手最佳起手！',
    chassisId: 'balanced',
    primaryWeapon: 'mg',
    secondaryWeapon: 'missile',
    auxModule: 'none',
    armorType: 'standard',
    cpuTier: 'standard',
    modularConfig: {
      defense: 'missile_dodge',
      aux: 'none',
      movement: 'mid_kiter',
      offense: 'pulse_missile',
      params: { engageDist: 340, heatLimit: 76, shieldHpPct: 85 }
    }
  },
  v4_hover_ewar: {
    id: 'v4_hover_ewar',
    progId: 'mod_v4_hover_ewar',
    name: '獵犬氣墊電戰（控溫＋ECM壓制＋游擊迫擊砲）',
    shortName: '獵犬氣墊電戰',
    desc: '無視泥沼減速的氣墊游擊機！自動偵測高柱換角轟迫擊砲，並開 ECM 癱瘓敵方飛彈。',
    chassisId: 'hover',
    primaryWeapon: 'mg',
    secondaryWeapon: 'mortar',
    auxModule: 'ecm',
    armorType: 'standard',
    cpuTier: 'advanced',
    modularConfig: {
      defense: 'heat_guard',
      aux: 'ecm_jammer',
      movement: 'flank_skirmisher',
      offense: 'mortar_barrage',
      params: { engageDist: 360, heatLimit: 72, shieldHpPct: 80 }
    }
  },
  v4_quad_sniper: {
    id: 'v4_quad_sniper',
    progId: 'mod_v4_quad_sniper',
    name: '鐵蜘蛛神盾狙擊（護盾管理＋搶高地＋狙擊雷射）',
    shortName: '鐵蜘蛛神盾狙擊',
    desc: '制高點遠程砲台：自動搶佔高地、開關能量護盾，在大戰場遠距以狙擊雷射精準點殺。',
    chassisId: 'quad',
    primaryWeapon: 'laser',
    secondaryWeapon: 'emp',
    auxModule: 'shield',
    armorType: 'reactive',
    cpuTier: 'advanced',
    modularConfig: {
      defense: 'aegis_shield',
      aux: 'highground_scout',
      movement: 'sniper_standoff',
      offense: 'sniper_laser',
      params: { engageDist: 480, heatLimit: 70, shieldHpPct: 85 }
    }
  },
  v4_blade_striker: {
    id: 'v4_blade_striker',
    progId: 'mod_v4_blade_striker',
    name: '影隼光束突擊（泥沼脫困＋貼身突進＋光束斬擊）',
    shortName: '影隼光束突擊',
    desc: '高機動近戰刺客：踩到泥沼自動跳躍脫困，直衝貼身揮舞破盾光束刃！',
    chassisId: 'light',
    primaryWeapon: 'blade',
    secondaryWeapon: 'emp',
    auxModule: 'overdrive',
    armorType: 'composite',
    cpuTier: 'standard',
    modularConfig: {
      defense: 'none',
      aux: 'terrain_evade',
      movement: 'close_rusher',
      offense: 'beam_slash',
      params: { engageDist: 260, heatLimit: 78, shieldHpPct: 80 }
    }
  }
};

function buildPresetProgram(presetId) {
  const tpl = V4_STARTER_PRESETS[presetId] || V4_STARTER_PRESETS.v4_vanguard;
  return compileModularProgram(tpl.modularConfig, {
    id: tpl.progId,
    name: tpl.name,
    cpuTier: tpl.cpuTier
  });
}

function buildEnemyModularProgram(enemyDef) {
  if (enemyDef && enemyDef.modularConfig) {
    return compileModularProgram(enemyDef.modularConfig, {
      id: `enemy_mod_${enemyDef.name || 'unit'}`,
      name: `${enemyDef.name || '敵機'} AI`
    });
  }
  return buildPresetProgram(enemyDef?.preset || 'v4_vanguard');
}
