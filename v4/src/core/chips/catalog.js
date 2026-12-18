const DIRS                         = {
  U: { dx: 0, dy: -1, arrow: '▲', label: '上' },
  R: { dx: 1, dy: 0, arrow: '▶', label: '右' },
  D: { dx: 0, dy: 1, arrow: '▼', label: '下' },
  L: { dx: -1, dy: 0, arrow: '◀', label: '左' },
  NONE: { dx: 0, dy: 0, arrow: '·', label: '終止' }
};
const CHIP_CATALOG                            = {
  // =========================================================================
  // Control & Memory (7)
  // =========================================================================
  START: {
    type: 'START', name: '起點', en: 'START', short: '起點',
    cat: 'control', catLabel: '流程控制', branch: false, fixed: true,
    desc: '每個 AI 運算週期（每秒 10 次）都會從這裡出發，沿著箭頭依序執行判斷、移動與攻擊。',
    tip: '把最緊急的「來襲彈道閃避」或「避障礙」排在靠近起點的位置，確保最優先響應。',
    defaultParams: () => ({}),
    paramLabel: () => '週期起點'
  },
  WIRE: {
    type: 'WIRE', name: '導線轉角', en: 'WIRE', short: '導線',
    cat: 'control', catLabel: '流程控制', branch: false,
    desc: '純粹傳導訊號的轉接格，不執行任何動作，用來轉彎或匯流多條邏輯分支。',
    tip: '用導線將「移動模組」與「開火模組」清楚分區，整體流程圖會更好讀也更好除錯。',
    defaultParams: () => ({}),
    paramLabel: () => '訊號傳導'
  },
  COUNTER: {
    type: 'COUNTER', name: '計數器', en: 'COUNTER', short: '計數器',
    cat: 'control', catLabel: '流程控制', branch: true,
    desc: '每次經過此格計數 +1；達到目標次數歸零並走「是（綠）」，其餘時間走「否（紅）」。',
    tip: '用來控制攻擊節奏（如每 4 拍射一輪飛彈）或規律左右變向蛇行。',
    defaultParams: () => ({ target: 4 }),
    paramLabel: (p) => `每${p.target}次`
  },
  RANDOM: {
    type: 'RANDOM', name: '隨機分支', en: 'RANDOM', short: '隨機',
    cat: 'control', catLabel: '流程控制', branch: true,
    desc: '依指定機率隨機分流（使用確定性種子，可完整重播）：抽中走「是」，否則走「否」。',
    tip: '加入適度隨機橫移或武器切換，讓對手無法預判你的走位。',
    defaultParams: () => ({ chance: 50 }),
    paramLabel: (p) => `${p.chance}%`
  },
  CALL_SUB: {
    type: 'CALL_SUB', name: '呼叫副程式', en: 'CALL SUB', short: '副程式',
    cat: 'control', catLabel: '流程控制', branch: false,
    desc: '暫時跳進「副程式 A」或「副程式 B」子晶片盤完整執行完畢後，再回到此格的出口方向繼續走！',
    tip: '把「避牆＋防彈閃避」封裝成副程式 A，主盤就能多出大量空間專心寫進攻策略（需標準／高階 CPU）。',
    defaultParams: () => ({ sub: 'subA' }),
    paramLabel: (p) => p.sub === 'subB' ? '呼叫 B' : '呼叫 A'
  },
  FLAG_SET: {
    type: 'FLAG_SET', name: '設定旗標', en: 'SET FLAG', short: '設旗標',
    cat: 'control', catLabel: '流程控制', branch: false,
    desc: '將機體內建記憶體旗標 F1～F4 設為「開 (ON)」、「關 (OFF)」或「反轉 (TOGGLE)」。',
    tip: '打造真正狀態機！例如血量低於 35% 時把 F1 設為開，進入「殘血拉距撤退模式」。',
    defaultParams: () => ({ flag: 'F1', op: 'on' }),
    paramLabel: (p) => `${p.flag}:${{ on: '開', off: '關', toggle: '反轉' }[String(p.op)] || '開'}`
  },
  FLAG_CHECK: {
    type: 'FLAG_CHECK', name: '檢查旗標', en: 'CHK FLAG', short: '查旗標',
    cat: 'control', catLabel: '流程控制', branch: true,
    desc: '檢查記憶體旗標 F1～F4 目前是否為「開 (ON)」：開啟走「是（綠）」，關閉走「否（紅）」。',
    tip: '搭配「設定旗標」與「計數器」，可以實現長週期陣型切換（例如左翼繞行 20 拍後換右翼）。',
    defaultParams: () => ({ flag: 'F1' }),
    paramLabel: (p) => `${p.flag}=開?`
  },

  // =========================================================================
  // Sensors & Conditions (10)
  // =========================================================================
  SCAN_ANGLE: {
    type: 'SCAN_ANGLE', name: '敵人方位', en: 'ENEMY DIR', short: '敵方位',
    cat: 'sensor', catLabel: '偵測判斷', branch: true,
    desc: '判斷目前鎖定敵機位於我方機體的相對方位（正前方 ±22°、左側、右側或後方）。',
    tip: '開火前檢查「正前方」可大幅提升命中率並避免白白累積熱量。',
    defaultParams: () => ({ zone: 'front' }),
    paramLabel: (p) => ({ front: '正前方', left: '在左側', right: '在右側', rear: '在後方' }[String(p.zone)] || '正前方')
  },
  SCAN_DIST: {
    type: 'SCAN_DIST', name: '敵人距離', en: 'ENEMY DIST', short: '敵距離',
    cat: 'sensor', catLabel: '偵測判斷', branch: true,
    desc: '量測與目前鎖定敵機的直線距離（公尺），比較小於或大於閾值。',
    tip: '近距散彈機可用「<120m 開散彈」，中距風箏機可用「<140m 後退 / >250m 前進」。',
    defaultParams: () => ({ op: 'lt', dist: 180 }),
    paramLabel: (p) => `${p.op === 'lt' ? '<' : '>'}${p.dist}m`
  },
  SCAN_CONE: {
    type: 'SCAN_CONE', name: '扇形雷達', en: 'RADAR CONE', short: '扇形掃',
    cat: 'sensor', catLabel: '偵測判斷', branch: true,
    desc: '在指定相對方向、視野角度與距離內掃描敵機，並可選擇是否要求無掩體視線遮擋。',
    tip: '點選此晶片時戰場會即時繪製其偵測扇形，讓你直覺調整角度與射程。',
    defaultParams: () => ({ dir: 'front', fov: 60, range: 280, requireLOS: true }),
    paramLabel: (p) => `${{ front: '前', left: '左', right: '右', rear: '後', all: '全' }[String(p.dir)] || '前'}${p.fov}°/${p.range}`
  },
  SCAN_WALL: {
    type: 'SCAN_WALL', name: '障礙偵測', en: 'WALL SCAN', short: '避障礙',
    cat: 'sensor', catLabel: '偵測判斷', branch: true,
    desc: '向指定相對方向發射三束近距測距光束，偵測場地邊界或戰術掩體。',
    tip: '偵測到前方有牆時可接「側橫移」或「跳躍推進（輕雙足限定）」快速脫困！',
    defaultParams: () => ({ dir: 'front', range: 68 }),
    paramLabel: (p) => `${{ front: '前', left: '左', right: '右', rear: '後' }[String(p.dir)] || '前'}${p.range}m`
  },
  SCAN_THREAT: {
    type: 'SCAN_THREAT', name: '來襲彈道', en: 'THREAT WARN', short: '彈預警',
    cat: 'sensor', catLabel: '偵測判斷', branch: true,
    desc: '偵測周圍指定半徑內是否有敵方飛彈或砲彈正朝自己飛來。',
    tip: '觸發「是」時立刻接「推進衝刺」或「跳躍推進」，是反制飛彈海的王牌解法。',
    defaultParams: () => ({ range: 135 }),
    paramLabel: (p) => `半徑${p.range}m`
  },
  SELF_STAT: {
    type: 'SELF_STAT', name: '自身狀態', en: 'SELF STAT', short: '自狀態',
    cat: 'sensor', catLabel: '偵測判斷', branch: true,
    desc: '檢查自身的裝甲 HP%、熱量 Heat%、推進能源 EN%、護盾值 Shield% 或剩餘副武彈藥數。',
    tip: '熱量超過 78% 時轉接「主動排熱」，或 EN 低於 25% 時暫時關閉能量護盾保命！',
    defaultParams: () => ({ stat: 'heat', op: 'gt', val: 80 }),
    paramLabel: (p) => {
      const s = { hp: '血', heat: '熱', en: '能', shield: '盾', missiles: '彈' }[String(p.stat)] || '熱';
      const u = p.stat === 'missiles' ? '' : '%';
      return `${s}${p.op === 'lt' ? '<' : '>'}${p.val}${u}`;
    }
  },
  CHECK_LOS: {
    type: 'CHECK_LOS', name: '掩體與射界', en: '3D LINE OF SIGHT', short: '查射界',
    cat: 'sensor', catLabel: '偵測判斷', branch: true,
    desc: '進行 3D 地形山坡、岩塊遮擋與底盤俯仰射角檢查：視線暢通且在射角內走「是」，被山坡／岩石擋住或超出俯仰角走「否」。',
    tip: '被山坡或岩石擋住時把「否」接到側橫移或「曲射迫擊砲」，重戰車俯角不足時也能自動繞位！',
    defaultParams: () => ({}),
    paramLabel: () => '3D射界通?'
  },
  ENEMY_STAT: {
    type: 'ENEMY_STAT', name: '敵方狀態', en: 'ENEMY STAT', short: '敵狀態',
    cat: 'sensor', catLabel: '偵測判斷', branch: true,
    desc: '偵測目前鎖定敵機的狀態：裝甲 HP%、是否過熱、是否展開能量護盾或正受干擾。',
    tip: '發現敵方「開護盾」時切近戰光束刃破盾，發現「過熱中」就衝刺收頭！',
    defaultParams: () => ({ check: 'hp_lt', val: 35 }),
    paramLabel: (p) => {
      if (p.check === 'overheated') return '敵過熱?';
      if (p.check === 'shield_on') return '敵開盾?';
      if (p.check === 'jammed') return '敵受擾?';
      return `敵血${p.check === 'hp_gt' ? '>' : '<'}${p.val}%`;
    }
  },
  SCAN_ALLY: {
    type: 'SCAN_ALLY', name: '隊友偵測', en: 'ALLY SCAN', short: '掃隊友',
    cat: 'sensor', catLabel: '偵測判斷', branch: true,
    desc: '偵測指定距離內是否有友方 OKE（3v3 小隊編隊專用）。',
    tip: '距離太近（如 <80m）時散開橫移，可避免兩架機甲擠在一起互相擋槍或同吃迫擊砲。',
    defaultParams: () => ({ op: 'lt', dist: 90 }),
    paramLabel: (p) => `友${p.op === 'lt' ? '<' : '>'}${p.dist}m`
  },
  ALLY_STAT: {
    type: 'ALLY_STAT', name: '隊友狀態', en: 'ALLY STAT', short: '隊友況',
    cat: 'sensor', catLabel: '偵測判斷', branch: true,
    desc: '檢查 3v3 友軍小隊狀態：存活友機數是否低於門檻，或是否有隊友殘血。',
    tip: '例如「存活友機 < 2」時切換成保守風箏，或「友軍最低血量 < 40%」時主動壓上吸引火力！',
    defaultParams: () => ({ check: 'alive_lt', val: 2 }),
    paramLabel: (p) => p.check === 'min_hp_lt' ? `友血<${p.val}%` : `友存<${p.val}機`
  },
  SCAN_COVER: {
    type: 'SCAN_COVER', name: '掩體偵測', en: 'COVER SCAN', short: '掃掩體',
    cat: 'sensor', catLabel: '偵測判斷', branch: true,
    desc: '偵測機體周圍指定半徑內是否存在高岩壁或矮岩丘掩體，用來判斷地形優勢。',
    tip: '狙擊機與迫擊砲機可依掩體位置調整走位；近戰刺客發現身旁有岩丘時可藉機跳躍繞背！',
    defaultParams: () => ({ range: 120 }),
    paramLabel: (p) => `掩體<${p.range}m`
  },
  SCAN_STATUS: {
    type: 'SCAN_STATUS', name: '電戰與護盾', en: 'EWAR STATUS', short: '電戰盾況',
    cat: 'sensor', catLabel: '偵測判斷', branch: true,
    desc: '檢查戰術模組與電子戰狀態：自身開盾中、ECM 冷卻就緒、敵方開盾、敵受干擾或自身受 EMP 影響。',
    tip: '將「ECM 就緒?」接在「來襲彈道」或近身突入前，可在關鍵瞬間廢掉敵方飛彈海！',
    defaultParams: () => ({ check: 'self_ecm_ready' }),
    paramLabel: (p) =>
      ({
        self_shield_on: '自開盾?',
        self_ecm_ready: 'ECM就緒?',
        enemy_shield_on: '敵開盾?',
        enemy_jammed: '敵受擾?',
        self_emp: '自受EMP?'
      }[String(p.check)] || 'ECM就緒?')
  },
  SCAN_ELEVATION: {
    type: 'SCAN_ELEVATION', name: '地形與射角', en: 'ELEVATION / ARC', short: '高地射角',
    cat: 'sensor', catLabel: '偵測判斷', branch: true,
    desc: '偵測外星地形高低差與底盤俯仰射角：是否高於敵機、低於敵機、身處高坡，或敵機是否落在本機俯仰射角範圍內！',
    tip: '履帶重戰車俯角較小（-11°），檢查「在射角內?」走「否」時改射飛彈／迫擊砲或倒退拉平角度！',
    defaultParams: () => ({ check: 'in_pitch_arc' }),
    paramLabel: (p) =>
      ({
        in_pitch_arc: '在射角內?',
        higher_than_enemy: '高於敵機?',
        lower_than_enemy: '低於敵機?',
        on_high_ground: '身處高地?'
      }[String(p.check)] || '在射角內?')
  },
  SCAN_TERRAIN: {
    type: 'SCAN_TERRAIN', name: '地質與高柱', en: 'TERRAIN / SPIRE', short: '地質高柱',
    cat: 'sensor', catLabel: '偵測判斷', branch: true,
    desc: '偵測減速地質帶（融冰泥沼／硫磺灰／碎石瓦礫）以及迫擊砲曲射彈道是否被巨型冰柱、冷卻塔或企業大樓阻擋！',
    tip: '雙足機踩入減速帶時可立即「跳躍」脫困；迫擊砲被高柱擋住時可「側移」換角度再轟！',
    defaultParams: () => ({ check: 'in_slow_zone' }),
    paramLabel: (p) =>
      ({
        in_slow_zone: '身處泥沼?',
        slow_ahead: '前方泥沼?',
        mortar_blocked: '迫砲受阻?'
      }[String(p.check)] || '身處泥沼?')
  },

  // =========================================================================
  // Target & Movement (6)
  // =========================================================================
  TARGET_LOCK: {
    type: 'TARGET_LOCK', name: '目標選擇', en: 'TARGET LOCK', short: '鎖目標',
    cat: 'move', catLabel: '移動控制', branch: false,
    desc: '切換 3v3 戰場中的目標鎖定策略：最近敵機、血量最低（集火收頭）、重甲優先或跟隨 1 號機目標。',
    tip: '全隊掛上「血量最低」或「跟隨隊長」就能在 3v3 瞬間達成三機集火秒殺！',
    defaultParams: () => ({ policy: 'lowest_hp' }),
    paramLabel: (p) => ({
      nearest: '最近敵',
      lowest_hp: '集火殘血',
      heavy_first: '優先重甲',
      leader_target: '跟隨隊長'
    }[String(p.policy)] || '集火殘血')
  },
  MOVE_FWD: {
    type: 'MOVE_FWD', name: '前進／後退', en: 'MOVE F/B', short: '前後移',
    cat: 'move', catLabel: '移動控制', branch: false,
    desc: '沿機體正面直線前進或向後倒退；設定出口可繼續串連「瞄準」與「開火」。',
    tip: '移動與開火可在同一週期串連執行，實現流暢的邊跑邊射。',
    defaultParams: () => ({ dir: 'fwd' }),
    paramLabel: (p) => p.dir === 'back' ? '向後退' : '向前進'
  },
  MOVE_STRAFE: {
    type: 'MOVE_STRAFE', name: '側向橫移', en: 'STRAFE', short: '側橫移',
    cat: 'move', catLabel: '移動控制', branch: false,
    desc: '維持正面朝向並向左或向右平移，氣墊機「獵犬」的側移速度特別快！',
    tip: '搭配「瞄準敵人」串連，就能自動繞著對手進行經典的圓弧風箏走位。',
    defaultParams: () => ({ side: 'left' }),
    paramLabel: (p) => p.side === 'right' ? '右橫移' : '左橫移'
  },
  TURN: {
    type: 'TURN', name: '轉向控制', en: 'TURN / AIM', short: '轉向',
    cat: 'move', catLabel: '移動控制', branch: false,
    desc: '旋轉機體朝向：自動瞄準鎖定目標、固定左／右轉（繞牆用）或背離敵人脫戰。',
    tip: '重裝履帶機轉速較慢，需要預留拉距空間；輕裝雙足幾乎可即時跟瞄。',
    defaultParams: () => ({ mode: 'aim' }),
    paramLabel: (p) => ({ aim: '瞄準敵', left: '左旋轉', right: '右旋轉', away: '背離敵' }[String(p.mode)] || '瞄準敵')
  },
  BOOST: {
    type: 'BOOST', name: '推進衝刺', en: 'BOOST DASH', short: '衝刺閃',
    cat: 'move', catLabel: '移動控制', branch: false,
    desc: '消耗 35 點推進能源（EN），朝指定相對方向瞬間高速閃避移動，有效甩開追蹤飛彈。',
    tip: '能源不足或冷卻中會自動略過不阻斷流程，最適合接在「來襲彈道」的綠色分支後。',
    defaultParams: () => ({ dir: 'right' }),
    paramLabel: (p) => ({ left: '左閃衝', right: '右閃衝', fwd: '前突進', back: '後急撤' }[String(p.dir)] || '右閃衝')
  },
  JUMP_JET: {
    type: 'JUMP_JET', name: '跳躍推進', en: 'JUMP JET', short: '跳躍越障',
    cat: 'move', catLabel: '移動控制', branch: false,
    desc: '消耗 45 點 EN 進行短暫滯空跳躍，可飛越低矮掩體並閃避一般直射彈道！（限雙足機體）',
    tip: '輕裝「影隼」與「先鋒」專屬神技！被敵方壓在掩體後時直接跳越包抄或躲過電漿砲。',
    defaultParams: () => ({ dir: 'fwd' }),
    paramLabel: (p) => ({ fwd: '前躍越障', left: '左躍閃避', right: '右躍閃避', back: '後躍拉距' }[String(p.dir)] || '前躍越障')
  },

  // =========================================================================
  // Weapons & Tactical Modules (11)
  // =========================================================================
  FIRE_MG: {
    type: 'FIRE_MG', name: '脈衝機槍', en: 'PULSE MG', short: '脈衝槍',
    cat: 'weapon', catLabel: '武裝攻擊', branch: false,
    desc: '高速連射脈衝彈，無限彈藥且產熱低，中近距離最穩定的持續輸出武器。',
    tip: '需要主武器裝備脈衝機槍，或作為所有機體的標準副武器連射壓制。',
    defaultParams: () => ({}),
    paramLabel: () => '高速連射'
  },
  FIRE_MISSILE: {
    type: 'FIRE_MISSILE', name: '追蹤飛彈', en: 'MISSILE', short: '追飛彈',
    cat: 'weapon', catLabel: '武裝攻擊', branch: false,
    desc: '發射弧線導引追蹤飛彈，中遠距離威脅極大，但彈藥有限且可能受敵方 ECM 干擾。',
    tip: '建議將出口連往主武器晶片：即使飛彈打空，仍會順暢自動切換直射武器開火！',
    defaultParams: () => ({}),
    paramLabel: () => '導引彈頭'
  },
  FIRE_PLASMA: {
    type: 'FIRE_PLASMA', name: '重型電漿', en: 'PLASMA CANNON', short: '電漿砲',
    cat: 'weapon', catLabel: '武裝攻擊', branch: false,
    desc: '高爆發能量電漿砲，單發傷害極高，但冷卻較長且產熱顯著。',
    tip: '趁敵機過熱、轉身慢或被逼到角落時開火最致命；請搭配熱量檢查晶片防過熱。',
    defaultParams: () => ({}),
    paramLabel: () => '高傷高熱'
  },
  FIRE_SHOTGUN: {
    type: 'FIRE_SHOTGUN', name: '近距散彈', en: 'SHOTGUN', short: '散彈砲',
    cat: 'weapon', catLabel: '武裝攻擊', branch: false,
    desc: '朝前方扇形一次噴射 5 發高速彈丸，近距離（<150m）全中爆發驚人！',
    tip: '非常適合近身突擊型輕裝機或反制繞背敵人，搭配「敵距離 < 145m」使用效果絕佳。',
    defaultParams: () => ({}),
    paramLabel: () => '5發扇形'
  },
  FIRE_LASER: {
    type: 'FIRE_LASER', name: '狙擊雷射', en: 'SNIPER LASER', short: '狙擊雷射',
    cat: 'weapon', catLabel: '武裝攻擊', branch: false,
    desc: '發射超高速瞬發雷射光束（射程 540m），精準無彈道飛行延遲；裝備狙擊雷射主武時傷害最大。',
    tip: '搭配「掩體視線」與「正前方方位」條件使用，並輔以「外掛液冷散熱鰭」維持高射速！',
    defaultParams: () => ({}),
    paramLabel: () => '瞬發光束'
  },
  MELEE_SLASH: {
    type: 'MELEE_SLASH', name: '光束刃斬擊', en: 'BEAM BLADE', short: '光束刃',
    cat: 'weapon', catLabel: '武裝攻擊', branch: false,
    desc: '對前方 78m 扇形範圍發動高熱光束刃斬擊，低產熱耗少許 EN，對能量護盾造成 1.85 倍破盾傷害！',
    tip: '近戰刺客王牌！搭配「敵距離 < 85m」觸發，距離不夠時出口連往脈衝機槍或前進突刺。',
    defaultParams: () => ({}),
    paramLabel: () => '近距破盾'
  },
  FIRE_EMP: {
    type: 'FIRE_EMP', name: 'EMP 干擾彈', en: 'EMP PULSE', short: 'EMP彈',
    cat: 'weapon', catLabel: '武裝攻擊', branch: false,
    desc: '發射電磁干擾彈（需副武掛載 EMP 彈），命中大幅推升敵機 +42 熱量並干擾射控 2.4 秒！',
    tip: '用來強制引爆重砲機過熱當機，或在近戰貼臉前先打一發干擾對手精準度。',
    defaultParams: () => ({}),
    paramLabel: () => '致熱干擾'
  },
  FIRE_MORTAR: {
    type: 'FIRE_MORTAR', name: '曲射迫擊砲', en: 'MORTAR', short: '迫擊砲',
    cat: 'weapon', catLabel: '武裝攻擊', branch: false,
    desc: '以高拋物線發射越牆迫擊砲彈（需副武掛載迫擊砲），無視高矮牆掩體並造成 60m 範圍轟炸！',
    tip: '把「掩體視線 = 否」直接連到迫擊砲，就能站在高牆後方安全轟炸死角內的敵機！',
    defaultParams: () => ({}),
    paramLabel: () => '越牆曲射'
  },
  TOGGLE_SHIELD: {
    type: 'TOGGLE_SHIELD', name: '能量護盾', en: 'AEGIS SHIELD', short: '能量盾',
    cat: 'weapon', catLabel: '武裝攻擊', branch: false,
    desc: '控制「神盾能量護盾」開關（需輔助模組裝備護盾）：展開時吸收 80% 傷害並持續消耗 EN。',
    tip: '建議在「EN < 25%」時關閉護盾避免耗盡推進能量，遭遇彈道預警或正面對射時立即展開！',
    defaultParams: () => ({ mode: 'on' }),
    paramLabel: (p) => (p.mode === 'off' ? '關閉護盾' : '展開護盾')
  },
  ACTIVATE_ECM: {
    type: 'ACTIVATE_ECM', name: 'ECM 干擾場', en: 'ECM JAMMER', short: 'ECM干擾',
    cat: 'weapon', catLabel: '武裝攻擊', branch: false,
    desc: '啟動「ECM 電子干擾莢艙」（需輔助模組裝備 ECM），4.5 秒內干擾來襲飛彈追蹤並降低敵方準度！',
    tip: '在 3v3 團戰交鋒或被飛彈鎖定時立刻啟動，可保護自己大幅減傷並干擾整片區域的追蹤飛彈。',
    defaultParams: () => ({}),
    paramLabel: () => '干擾飛彈'
  },
  COOL_VENT: {
    type: 'COOL_VENT', name: '主動排熱', en: 'COOL VENT', short: '強制排熱',
    cat: 'weapon', catLabel: '武裝攻擊', branch: false,
    desc: '本週期主動抑制武器開火並開啟散熱閥，以 2.2 倍速度急速降低機體熱量！',
    tip: '重砲流必備！當「熱量 > 75%」時主動排熱 1 秒，比硬撐到 100% 過熱強制當機划算得多。',
    defaultParams: () => ({}),
    paramLabel: () => '2.2x散熱'
  }
};
const ALL_CHIP_TYPES = Object.keys(CHIP_CATALOG)              ;
