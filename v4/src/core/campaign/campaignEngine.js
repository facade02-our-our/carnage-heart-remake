function createNewCampaign() {
  const programs = {};
  const models = {};

  for (const tpl of Object.values(V4_STARTER_PRESETS)) {
    const prog = buildPresetProgram(tpl.id);
    programs[prog.id] = prog;
    const modelId = `model_${tpl.id}`;
    models[modelId] = createModelBlueprint(
      modelId,
      tpl.shortName,
      tpl.chassisId,
      tpl.primaryWeapon,
      tpl.secondaryWeapon,
      tpl.cpuTier,
      prog.id,
      tpl.auxModule,
      tpl.armorType
    );
  }

  const nodes = {};
  let uidCounter = 1;
  for (const def of JUPITER_NODES) {
    nodes[def.id] = {
      owner: def.initialOwner,
      enemyGarrison: def.initialGarrison.map((g) => ({
        ...g,
        uid: `en_${uidCounter++}`,
        hpRatio: 1
      }))
    };
  }

  // Starting 3-unit balanced V4 squad at Europa HQ (2x Vanguard + 1x Hover E-War)
  const u1 = { uid: `u_${uidCounter++}`, modelId: 'model_v4_vanguard', hpRatio: 1, kills: 0 };
  const u2 = { uid: `u_${uidCounter++}`, modelId: 'model_v4_vanguard', hpRatio: 1, kills: 0 };
  const u3 = { uid: `u_${uidCounter++}`, modelId: 'model_v4_hover_ewar', hpRatio: 1, kills: 0 };

  const sq1 = {
    id: 'sq_1',
    name: '第一先鋒中隊',
    nodeId: 'europa_hq',
    unitIds: [u1.uid, u2.uid, u3.uid],
    movedThisTurn: false
  };

  return {
    version: 4,
    turn: 1,
    credits: 2400,
    victory: false,
    defeat: false,
    clearedSectors: [],
    nodes,
    productionQueue: [],
    units: { [u1.uid]: u1, [u2.uid]: u2, [u3.uid]: u3 },
    squads: { [sq1.id]: sq1 },
    models,
    programs,
    logs: [
      '【第 1 回合】木星衛星戰役啟動！我方第一先鋒中隊已部署於歐羅巴總部。建議先奪取「冰原前哨站」或「冰下資源礦場」。'
    ],
    nextUid: uidCounter
  };
}
function getPlayerTurnIncome(state               )         {
  let total = 0;
  for (const def of JUPITER_NODES) {
    if (state.nodes[def.id]?.owner === 'player') total += def.income;
  }
  return total;
}
function getOwnedCount(state               )         {
  return JUPITER_NODES.filter((n) => state.nodes[n.id]?.owner === 'player').length;
}
function getSquadsAtNode(state               , nodeId        )          {
  return Object.values(state.squads).filter((s) => s.nodeId === nodeId && s.unitIds.length > 0);
}
function canBuildAtNode(state               , nodeId        )          {
  const def = JUPITER_NODE_MAP[nodeId];
  const rt = state.nodes[nodeId];
  return !!def && rt?.owner === 'player' && (def.kind === 'hq' || def.kind === 'factory');
}
function queueProduction(
  state               ,
  modelId        ,
  targetNodeId        
)                                  {
  const model = state.models[modelId];
  if (!model) return { ok: false, error: '找不到指定的機體型號藍圖。' };
  if (!canBuildAtNode(state, targetNodeId)) {
    return { ok: false, error: '只能在已佔領的「總部」或「兵工廠」據點生產 OKE。' };
  }
  if (state.credits < model.buildCost) {
    return { ok: false, error: `軍費不足（需要 ${model.buildCost} Cr，目前 ${state.credits} Cr）。` };
  }
  state.credits -= model.buildCost;
  state.productionQueue.push({
    id: `prod_${state.nextUid++}`,
    modelId,
    turnsLeft: model.buildTurns,
    targetNodeId,
    paidCost: model.buildCost
  });
  state.logs.unshift(
    `[工廠排程] ${JUPITER_NODE_MAP[targetNodeId].name} 開始量產「${model.name}」（-${model.buildCost} Cr，剩餘 ${model.buildTurns} 回合）。`
  );
  return { ok: true };
}
function cancelProduction(
  state               ,
  orderId        
)                                                    {
  const idx = state.productionQueue.findIndex((o) => o.id === orderId);
  if (idx < 0) return { ok: false, refunded: 0, error: '找不到指定的生產排程。' };
  const [order] = state.productionQueue.splice(idx, 1);
  const model = state.models[order.modelId];
  const refund = order.paidCost ?? model?.buildCost ?? 0;
  state.credits += refund;
  const nodeName = JUPITER_NODE_MAP[order.targetNodeId]?.name || '兵工廠';
  state.logs.unshift(
    `[取消排程] 已取消 ${nodeName} 的「${model?.name || 'OKE'}」量產訂單，全額退還 +${refund} Cr。`
  );
  return { ok: true, refunded: refund };
}
function repairSquadInstant(state               , squadId        )                                                {
  const sq = state.squads[squadId];
  if (!sq) return { ok: false, cost: 0, error: '找不到小隊。' };
  let totalCost = 0;
  for (const uid of sq.unitIds) {
    const u = state.units[uid];
    if (!u || u.hpRatio >= 0.999) continue;
    const model = state.models[u.modelId];
    totalCost += Math.ceil((1 - u.hpRatio) * (model ? model.buildCost * 0.35 : 300));
  }
  if (totalCost === 0) return { ok: false, cost: 0, error: '該小隊目前滿血，無須維修。' };
  if (state.credits < totalCost) return { ok: false, cost: totalCost, error: `維修費不足（需 ${totalCost} Cr）。` };

  state.credits -= totalCost;
  for (const uid of sq.unitIds) {
    if (state.units[uid]) state.units[uid].hpRatio = 1;
  }
  state.logs.unshift(`[緊急整備] ${sq.name} 全機修復完成（-${totalCost} Cr）。`);
  return { ok: true, cost: totalCost };
}
function buildEncounterForAttack(
  state               ,
  squadId        ,
  targetNodeId        ,
  mode                      
)                                                               {
  const sq = state.squads[squadId];
  if (!sq || sq.unitIds.length === 0) return { ok: false, error: '小隊沒有可用機體。' };
  if (mode === 'campaign' && sq.movedThisTurn) return { ok: false, error: '此小隊本回合已行動完畢。' };

  const fromDef = JUPITER_NODE_MAP[sq.nodeId];
  const targetDef = JUPITER_NODE_MAP[targetNodeId];
  const targetRt = state.nodes[targetNodeId];
  if (!fromDef || !targetDef || !targetRt) return { ok: false, error: '無效的目標據點。' };
  if (!fromDef.neighbors.includes(targetNodeId)) return { ok: false, error: '目標據點未與小隊所在地相連。' };
  if (targetRt.owner !== 'enemy') return { ok: false, error: '目標據點已為我方控制。' };

  const playerUnits                    = [];
  for (const uid of sq.unitIds.slice(0, 3)) {
    const u = state.units[uid];
    if (!u) continue;
    const model = state.models[u.modelId];
    const prog = model ? state.programs[model.programId] : undefined;
    if (!model || !prog) continue;
    playerUnits.push({
      id: u.uid,
      name: model.name,
      team: 'player',
      chassisId: model.chassisId,
      primaryWeapon: model.primaryWeapon,
      secondaryWeapon: model.secondaryWeapon,
      auxModule: model.auxModule ?? 'none',
      armorType: model.armorType ?? 'standard',
      program: prog,
      hpRatio: u.hpRatio
    });
  }

  const enemyUnits = targetRt.enemyGarrison.slice(0, 3).map((en) => ({
    id: en.uid,
    name: en.name,
    team: 'enemy',
    chassisId: en.chassisId,
    primaryWeapon: en.primaryWeapon,
    secondaryWeapon: en.secondaryWeapon,
    auxModule: en.auxModule ?? 'none',
    armorType: en.armorType ?? 'standard',
    program: buildEnemyModularProgram(en),
    hpRatio: en.hpRatio,
    hpScale: en.hpScale ?? 1
  }));

  const seed = ((state.turn * 7919 + targetNodeId.length * 131 + sq.unitIds.length * 37) % 89999) + 1000;
  return {
    ok: true,
    encounter: {
      id: `enc_${state.turn}_${targetNodeId}`,
      mode,
      attackerSquadId: sq.id,
      fromNodeId: sq.nodeId,
      targetNodeId,
      arenaId: targetDef.arenaId,
      seed,
      playerUnits,
      enemyUnits
    }
  };
}
function moveSquadFriendly(
  state               ,
  squadId        ,
  targetNodeId        
)                                  {
  const sq = state.squads[squadId];
  if (!sq) return { ok: false, error: '找不到小隊。' };
  if (sq.movedThisTurn) return { ok: false, error: '此小隊本回合已行動。' };
  const fromDef = JUPITER_NODE_MAP[sq.nodeId];
  if (!fromDef.neighbors.includes(targetNodeId)) return { ok: false, error: '目標未與目前據點相連。' };
  if (state.nodes[targetNodeId]?.owner !== 'player') return { ok: false, error: '敵方據點請發動進攻。' };

  sq.nodeId = targetNodeId;
  sq.movedThisTurn = true;
  state.logs.unshift(`[調度] ${sq.name} 進駐 ${JUPITER_NODE_MAP[targetNodeId].name}。`);
  return { ok: true };
}
function applyBattleOutcome(
  state               ,
  encounter                 ,
  result              
)       {
  if (encounter.mode === 'drill') return; // Free tactical drill never mutates campaign state

  const sq = state.squads[encounter.attackerSquadId];
  const targetDef = JUPITER_NODE_MAP[encounter.targetNodeId];
  const targetRt = state.nodes[encounter.targetNodeId];
  if (!sq || !targetDef || !targetRt) return;

  sq.movedThisTurn = true;

  // Apply real HP & casualties to player units
  const survivingPlayerIds           = [];
  for (const sum of result.mechSummaries.filter((m) => m.team === 'player')) {
    const u = state.units[sum.id];
    if (!u) continue;
    if (sum.alive && sum.hpRatio > 0) {
      u.hpRatio = Math.max(0.05, sum.hpRatio);
      if (result.winner === 'player') u.kills += 1;
      survivingPlayerIds.push(u.uid);
    } else {
      delete state.units[sum.id];
    }
  }
  sq.unitIds = survivingPlayerIds;
  if (sq.unitIds.length === 0) {
    delete state.squads[sq.id];
  }

  // Apply real casualties to enemy garrison
  const enemySummaryMap = new Map(
    result.mechSummaries.filter((m) => m.team === 'enemy').map((m) => [m.id, m])
  );
  targetRt.enemyGarrison = targetRt.enemyGarrison
    .map((en) => {
      const s = enemySummaryMap.get(en.uid);
      if (!s) return en;
      return { ...en, hpRatio: s.alive ? Math.max(0.05, s.hpRatio) : 0 };
    })
    .filter((en) => en.hpRatio > 0);

  if (result.winner === 'player') {
    targetRt.owner = 'player';
    targetRt.enemyGarrison = [];
    state.credits += targetDef.bounty;
    if (sq.unitIds.length > 0) {
      sq.nodeId = encounter.targetNodeId;
    }
    state.logs.unshift(
      `[捷報] 成功攻克「${targetDef.name}」！獲得戰利品 +${targetDef.bounty} Cr（我方存活 ${survivingPlayerIds.length} 機）。`
    );

    // Check sector clear bonuses
    const sec = targetDef.sector;
    const allInSectorOwned = JUPITER_NODES.filter((n) => n.sector === sec).every(
      (n) => state.nodes[n.id].owner === 'player'
    );
    if (allInSectorOwned && !state.clearedSectors.includes(sec)) {
      state.clearedSectors.push(sec);
      const bonus = SECTOR_INFO[sec].clearBonus;
      state.credits += bonus;
      state.logs.unshift(`★ 【戰區制霸】${SECTOR_INFO[sec].name}全境解放！頒發特別軍費 +${bonus} Cr！`);
    }

    if (encounter.targetNodeId === 'gany_core') {
      state.victory = true;
      state.logs.unshift('🏆 【戰役勝利】蓋尼米德企業總部核心陷落！你以自製 OKE AI 軍團統一了木星衛星群！');
    }
  } else {
    state.logs.unshift(
      `[戰報] 進攻「${targetDef.name}」失利，殘存機體撤回原陣地（敵軍尚餘 ${targetRt.enemyGarrison.length} 機）。`
    );
  }
}
function resolveEncounterHeadless(
  state               ,
  encounter                 
)               {
  const arena = ARENA_CATALOG[encounter.arenaId] || ARENA_CATALOG.europa_depot;
  const res = autoResolveBattle(arena, encounter.playerUnits, encounter.enemyUnits, encounter.seed);
  applyBattleOutcome(state, encounter, res);
  return res;
}
function endCampaignTurn(state               )       {
  if (state.victory || state.defeat) return;
  state.turn += 1;

  // 1. Collect income
  const income = getPlayerTurnIncome(state);
  state.credits += income;

  // 2. Advance factory production queue
  const remainingQueue                    = [];
  let completedCount = 0;
  for (const order of state.productionQueue) {
    order.turnsLeft -= 1;
    if (order.turnsLeft <= 0) {
      completedCount += 1;
      const uid = `u_${state.nextUid++}`;
      const unit                  = { uid, modelId: order.modelId, hpRatio: 1, kills: 0 };
      state.units[uid] = unit;

      // Place into an existing squad with space (<3) at targetNode, or create a new squad!
      const targetNode =
        state.nodes[order.targetNodeId]?.owner === 'player' ? order.targetNodeId : 'europa_hq';
      const existingSq = Object.values(state.squads).find(
        (s) => s.nodeId === targetNode && s.unitIds.length < 3
      );
      if (existingSq) {
        existingSq.unitIds.push(uid);
      } else {
        const sqId = `sq_${state.nextUid++}`;
        const num = Object.keys(state.squads).length + 1;
        state.squads[sqId] = {
          id: sqId,
          name: `第 ${num} 機動小隊`,
          nodeId: targetNode,
          unitIds: [uid],
          movedThisTurn: false
        };
      }
      const mName = state.models[order.modelId]?.name || 'OKE';
      state.logs.unshift(`[完工出廠] 「${mName}」已於 ${JUPITER_NODE_MAP[targetNode].name} 投入編制！`);
    } else {
      remainingQueue.push(order);
    }
  }
  state.productionQueue = remainingQueue;

  // 3. Reset movement & auto-repair units stationed at HQ / Factory
  for (const sq of Object.values(state.squads)) {
    sq.movedThisTurn = false;
    if (canBuildAtNode(state, sq.nodeId)) {
      for (const uid of sq.unitIds) {
        const u = state.units[uid];
        if (u && u.hpRatio < 1) u.hpRatio = Math.min(1, u.hpRatio + 0.35);
      }
    }
  }

  // 4. Enemy Strategic AI: every 3 turns, reinforce damaged enemy fortresses/factories slightly
  if (state.turn % 3 === 0) {
    for (const def of JUPITER_NODES) {
      const rt = state.nodes[def.id];
      if (rt.owner === 'enemy' && (def.kind === 'factory' || def.kind === 'fortress')) {
        if (rt.enemyGarrison.length < 3 && def.initialGarrison.length > 0) {
          const tpl = def.initialGarrison[rt.enemyGarrison.length % def.initialGarrison.length];
          rt.enemyGarrison.push({ ...tpl, uid: `en_${state.nextUid++}`, hpRatio: 1 });
          state.logs.unshift(`[敵軍動向] 敵方於「${def.name}」補充了 1 架 ${CHASSIS_CATALOG[tpl.chassisId].shortName}。`);
          break; // Keep pacing fair and readable
        }
      }
    }
  }

  state.logs.unshift(
    `【第 ${state.turn} 回合】據點軍費入帳 +${income} Cr${completedCount > 0 ? `，本回合 ${completedCount} 架新機完工` : ''}。`
  );
  if (state.logs.length > 35) state.logs.length = 35;
}
