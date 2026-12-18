const CHASSIS_WEIGHT_RANK                         = {
  heavy: 5,
  quad: 4,
  hover: 3,
  balanced: 2,
  light: 1
};
function createEmptyIntent()             {
  return {
    moveFwd: 0,
    strafe: 0,
    turnMode: null,
    boostDir: null,
    jumpDir: null,
    fireMG: false,
    fireMissile: false,
    firePlasma: false,
    fireShotgun: false,
    fireLaser: false,
    meleeSlash: false,
    fireEmp: false,
    fireMortar: false,
    shieldMode: null,
    activateEcm: false,
    coolVent: false
  };
}
function selectTargetForMech(
  mech                  ,
  allMechs                    
)                                                   {
  const enemies = allMechs.filter((m) => m.alive && m.team !== mech.team);
  if (enemies.length === 0) {
    mech.lockedTargetId = null;
    return { enemy: null, dist: Infinity };
  }

  let chosen                   = enemies[0];
  const policy = mech.targetPolicy;

  if (policy === 'leader_target') {
    const leader = allMechs.find(
      (m) => m.alive && m.team === mech.team && m.slotIndex === 0 && m.id !== mech.id
    );
    if (leader && leader.lockedTargetId) {
      const leaderTarget = enemies.find((e) => e.id === leader.lockedTargetId);
      if (leaderTarget) {
        mech.lockedTargetId = leaderTarget.id;
        return { enemy: leaderTarget, dist: dist2D(mech.x, mech.y, leaderTarget.x, leaderTarget.y) };
      }
    }
  }

  if (policy === 'lowest_hp') {
    chosen = enemies.reduce((best, cur) => (cur.hp / cur.maxHp < best.hp / best.maxHp ? cur : best));
  } else if (policy === 'heavy_first') {
    chosen = enemies.reduce((best, cur) => {
      const rCur = CHASSIS_WEIGHT_RANK[cur.chassisId] || 0;
      const rBest = CHASSIS_WEIGHT_RANK[best.chassisId] || 0;
      if (rCur !== rBest) return rCur > rBest ? cur : best;
      return dist2D(mech.x, mech.y, cur.x, cur.y) < dist2D(mech.x, mech.y, best.x, best.y)
        ? cur
        : best;
    });
  } else {
    // Default: nearest
    chosen = enemies.reduce((best, cur) =>
      dist2D(mech.x, mech.y, cur.x, cur.y) < dist2D(mech.x, mech.y, best.x, best.y) ? cur : best
    );
  }

  mech.lockedTargetId = chosen.id;
  return { enemy: chosen, dist: dist2D(mech.x, mech.y, chosen.x, chosen.y) };
}

function getBoardGrid(mech                  , board         )                  {
  const spec = CPU_SPECS[mech.program.cpuTier];
  if (board === 'main') return mech.program.mainGrid;
  if (board === 'subA') return spec.subCount >= 1 ? (mech.program.subA ?? null) : null;
  if (board === 'subB') return spec.subCount >= 2 ? (mech.program.subB ?? null) : null;
  return null;
}
function evaluateChipProgram(
  mech                  ,
  state             ,
  rng              
)       {
  const intent = createEmptyIntent();
  const trace              = [];
  const activeSensors                        = [];

  const getTargetSnapshot = () => {
    const { enemy, dist } = selectTargetForMech(mech, state.mechs);
    let relAngle = 0;
    if (enemy) {
      relAngle = normAngle(Math.atan2(enemy.y - mech.y, enemy.x - mech.x) - mech.angle);
    }
    return { enemy, enemyDist: dist, relAngle };
  };

  let targetSnap = getTargetSnapshot();

  const runBoard = (board         , maxSteps        , allowSubCall         ) => {
    const grid = getBoardGrid(mech, board);
    if (!grid || grid.length === 0 || grid[0].length === 0) return;

    const h = grid.length;
    const w = grid[0].length;
    const visited = new Set        ();
    let cx = 0;
    let cy = 0;

    for (let step = 0; step < maxSteps; step++) {
      if (cx < 0 || cx >= w || cy < 0 || cy >= h) break;
      const cell = grid[cy][cx];
      if (!cell) break;

      const cellKey = `${board}:${cx},${cy}`;
      if (visited.has(cellKey)) break;
      visited.add(cellKey);

      const def = CHIP_CATALOG[cell.type];
      const p = cell.params || {};
      let nextDir      = 'NONE';
      let branchResult                 = null;
      let desc = def.name;

      switch (cell.type) {
        case 'START':
        case 'WIRE':
          nextDir = cell.outDir || 'NONE';
          break;

        case 'COUNTER': {
          const target = Math.max(2, Number(p.target) || 4);
          const cur = (mech.counters[cellKey] || 0) + 1;
          if (cur >= target) {
            mech.counters[cellKey] = 0;
            branchResult = true;
          } else {
            mech.counters[cellKey] = cur;
            branchResult = false;
          }
          desc = `計數(${branchResult ? target : cur}/${target})`;
          nextDir = branchResult ? cell.trueDir || 'NONE' : cell.falseDir || 'NONE';
          break;
        }

        case 'RANDOM': {
          const pct = Math.max(1, Math.min(99, Number(p.chance) || 50));
          branchResult = rng.chance(pct);
          desc = `隨機(${pct}%)`;
          nextDir = branchResult ? cell.trueDir || 'NONE' : cell.falseDir || 'NONE';
          break;
        }

        case 'CALL_SUB': {
          const subId          = p.sub === 'subB' ? 'subB' : 'subA';
          desc = subId === 'subB' ? '呼叫副程式B' : '呼叫副程式A';
          trace.push({ board, x: cx, y: cy, type: cell.type, desc, branchResult: null });
          if (allowSubCall) {
            runBoard(subId, 24, false); // Non-recursive safe call
          }
          nextDir = cell.outDir || 'NONE';
          if (nextDir === 'NONE' || !DIRS[nextDir]) return;
          cx += DIRS[nextDir].dx;
          cy += DIRS[nextDir].dy;
          continue;
        }

        case 'FLAG_SET': {
          const fk = (['F1', 'F2', 'F3', 'F4'].includes(String(p.flag)) ? String(p.flag) : 'F1')   
                  
                  
                  
                  ;
          const op = String(p.op || 'on');
          if (op === 'on') mech.flags[fk] = true;
          else if (op === 'off') mech.flags[fk] = false;
          else mech.flags[fk] = !mech.flags[fk];
          desc = `設旗標(${fk}=${mech.flags[fk] ? '開' : '關'})`;
          nextDir = cell.outDir || 'NONE';
          break;
        }

        case 'FLAG_CHECK': {
          const fk = (['F1', 'F2', 'F3', 'F4'].includes(String(p.flag)) ? String(p.flag) : 'F1')   
                  
                  
                  
                  ;
          branchResult = !!mech.flags[fk];
          desc = `查旗標(${fk})`;
          nextDir = branchResult ? cell.trueDir || 'NONE' : cell.falseDir || 'NONE';
          break;
        }

        case 'TARGET_LOCK': {
          const pol = String(p.policy || 'nearest')                    ;
          mech.targetPolicy = pol;
          targetSnap = getTargetSnapshot();
          desc = `鎖目標(${def.paramLabel(p)})`;
          nextDir = cell.outDir || 'NONE';
          break;
        }

        case 'SCAN_ANGLE': {
          const deg = (targetSnap.relAngle * 180) / Math.PI;
          if (!targetSnap.enemy) {
            branchResult = false;
          } else if (p.zone === 'front') {
            branchResult = Math.abs(deg) <= 22;
          } else if (p.zone === 'left') {
            branchResult = deg < -22 && deg > -155;
          } else if (p.zone === 'right') {
            branchResult = deg > 22 && deg < 155;
          } else {
            branchResult = Math.abs(deg) >= 135;
          }
          desc = `敵方位(${def.paramLabel(p)})`;
          nextDir = branchResult ? cell.trueDir || 'NONE' : cell.falseDir || 'NONE';
          break;
        }

        case 'SCAN_DIST': {
          const threshold = Number(p.dist) || 180;
          if (!targetSnap.enemy) branchResult = false;
          else branchResult = p.op === 'lt' ? targetSnap.enemyDist < threshold : targetSnap.enemyDist > threshold;
          desc = `敵距(${def.paramLabel(p)})`;
          nextDir = branchResult ? cell.trueDir || 'NONE' : cell.falseDir || 'NONE';
          break;
        }

        case 'SCAN_CONE': {
          const range = Number(p.range) || 280;
          const fov = Number(p.fov) || 60;
          const fovRad = (fov * Math.PI) / 180;
          const offsets                         = {
            front: 0,
            right: Math.PI / 2,
            rear: Math.PI,
            left: -Math.PI / 2,
            all: 0
          };
          const dir = String(p.dir || 'front');
          const offset = offsets[dir] ?? 0;
          if (!targetSnap.enemy || targetSnap.enemyDist > range) {
            branchResult = false;
          } else {
            const inAngle = dir === 'all' ? true : Math.abs(normAngle(targetSnap.relAngle - offset)) <= fovRad / 2;
            const losOk = p.requireLOS
              ? hasLineOfSight3D(
                  state.arena,
                  mech.x,
                  mech.y,
                  mech.z + 15,
                  targetSnap.enemy.x,
                  targetSnap.enemy.y,
                  targetSnap.enemy.z + 15
                )
              : true;
            branchResult = inAngle && losOk;
          }
          activeSensors.push({ kind: 'cone', dir, fov, range, hit: branchResult });
          desc = `扇形掃(${def.paramLabel(p)})`;
          nextDir = branchResult ? cell.trueDir || 'NONE' : cell.falseDir || 'NONE';
          break;
        }

        case 'SCAN_WALL': {
          const range = Number(p.range) || 68;
          const offsets                         = {
            front: 0,
            right: Math.PI / 2,
            rear: Math.PI,
            left: -Math.PI / 2
          };
          const baseAngle = mech.angle + (offsets[String(p.dir || 'front')] ?? 0);
          const { width, height, obstacles } = state.arena;
          const hit =
            rayHitsWallOrObstacle(mech.x, mech.y, baseAngle, range, width, height, obstacles) ||
            rayHitsWallOrObstacle(mech.x, mech.y, baseAngle - 0.35, range * 0.88, width, height, obstacles) ||
            rayHitsWallOrObstacle(mech.x, mech.y, baseAngle + 0.35, range * 0.88, width, height, obstacles);
          branchResult = hit;
          activeSensors.push({ kind: 'wall', angle: baseAngle, range, hit });
          desc = `障礙(${def.paramLabel(p)})`;
          nextDir = branchResult ? cell.trueDir || 'NONE' : cell.falseDir || 'NONE';
          break;
        }

        case 'SCAN_THREAT': {
          const range = Number(p.range) || 135;
          let threat = false;
          for (const proj of state.projectiles) {
            if (proj.team === mech.team) continue;
            if (dist2D(mech.x, mech.y, proj.x, proj.y) <= range) {
              const dot = (mech.x - proj.x) * proj.vx + (mech.y - proj.y) * proj.vy;
              if (dot > 0 || proj.kind === 'missile' || proj.kind === 'mortar') {
                threat = true;
                break;
              }
            }
          }
          branchResult = threat;
          activeSensors.push({ kind: 'threat', range, hit: threat });
          desc = `彈預警(${range}m)`;
          nextDir = branchResult ? cell.trueDir || 'NONE' : cell.falseDir || 'NONE';
          break;
        }

        case 'SELF_STAT': {
          let cur = 0;
          if (p.stat === 'hp') cur = (mech.hp / mech.maxHp) * 100;
          else if (p.stat === 'heat') cur = mech.heat;
          else if (p.stat === 'en') cur = (mech.en / mech.enMax) * 100;
          else if (p.stat === 'shield') cur = mech.shieldMax > 0 ? (mech.shield / mech.shieldMax) * 100 : 0;
          else if (p.stat === 'missiles') cur = mech.missiles;
          const val = Number(p.val) || 0;
          branchResult = p.op === 'lt' ? cur < val : cur > val;
          desc = `自狀態(${def.paramLabel(p)})`;
          nextDir = branchResult ? cell.trueDir || 'NONE' : cell.falseDir || 'NONE';
          break;
        }

        case 'CHECK_LOS': {
          if (!targetSnap.enemy) {
            branchResult = false;
          } else {
            const los3d = hasLineOfSight3D(
              state.arena,
              mech.x,
              mech.y,
              mech.z + 15,
              targetSnap.enemy.x,
              targetSnap.enemy.y,
              targetSnap.enemy.z + 15
            );
            const pitchDeg = getAimPitchDeg(
              mech.x,
              mech.y,
              mech.z + 15,
              targetSnap.enemy.x,
              targetSnap.enemy.y,
              targetSnap.enemy.z + 15
            );
            const limits = getWeaponPitchLimits(mech.chassisId, mech.primaryWeapon);
            branchResult = los3d && pitchDeg >= limits.minPitchDeg && pitchDeg <= limits.maxPitchDeg;
          }
          desc = '3D射界';
          nextDir = branchResult ? cell.trueDir || 'NONE' : cell.falseDir || 'NONE';
          break;
        }

        case 'ENEMY_STAT': {
          if (!targetSnap.enemy) {
            branchResult = false;
          } else if (p.check === 'overheated') {
            branchResult = targetSnap.enemy.overheated;
          } else if (p.check === 'shield_on') {
            branchResult = targetSnap.enemy.shieldActive && targetSnap.enemy.shield > 0;
          } else if (p.check === 'jammed') {
            branchResult = targetSnap.enemy.empDebuffTimer > 0;
          } else {
            const hpPct = (targetSnap.enemy.hp / targetSnap.enemy.maxHp) * 100;
            const val = Number(p.val) || 35;
            branchResult = p.check === 'hp_gt' ? hpPct > val : hpPct < val;
          }
          desc = `敵狀態(${def.paramLabel(p)})`;
          nextDir = branchResult ? cell.trueDir || 'NONE' : cell.falseDir || 'NONE';
          break;
        }

        case 'SCAN_ALLY': {
          const threshold = Number(p.dist) || 90;
          const allies = state.mechs.filter((m) => m.alive && m.team === mech.team && m.id !== mech.id);
          if (allies.length === 0) {
            branchResult = false;
          } else {
            const minD = Math.min(...allies.map((a) => dist2D(mech.x, mech.y, a.x, a.y)));
            branchResult = p.op === 'gt' ? minD > threshold : minD < threshold;
          }
          activeSensors.push({ kind: 'ally', range: threshold, hit: branchResult });
          desc = `掃隊友(${def.paramLabel(p)})`;
          nextDir = branchResult ? cell.trueDir || 'NONE' : cell.falseDir || 'NONE';
          break;
        }

        case 'ALLY_STAT': {
          const allies = state.mechs.filter((m) => m.alive && m.team === mech.team);
          const val = Number(p.val) || 2;
          if (p.check === 'min_hp_lt') {
            const others = allies.filter((a) => a.id !== mech.id);
            const minHp = others.length
              ? Math.min(...others.map((a) => (a.hp / a.maxHp) * 100))
              : 100;
            branchResult = minHp < val;
          } else {
            branchResult = allies.length < val;
          }
          desc = `隊友況(${def.paramLabel(p)})`;
          nextDir = branchResult ? cell.trueDir || 'NONE' : cell.falseDir || 'NONE';
          break;
        }

        case 'SCAN_COVER': {
          const range = Number(p.range) || 120;
          let nearCover = false;
          for (const ob of state.arena.obstacles) {
            const cxOb = Math.max(ob.x, Math.min(mech.x, ob.x + ob.w));
            const cyOb = Math.max(ob.y, Math.min(mech.y, ob.y + ob.h));
            if (dist2D(mech.x, mech.y, cxOb, cyOb) <= range) {
              nearCover = true;
              break;
            }
          }
          branchResult = nearCover;
          activeSensors.push({ kind: 'cover', range, hit: nearCover });
          desc = `掃掩體(${range}m)`;
          nextDir = branchResult ? cell.trueDir || 'NONE' : cell.falseDir || 'NONE';
          break;
        }

        case 'SCAN_STATUS': {
          const chk = String(p.check || 'self_ecm_ready');
          if (chk === 'self_shield_on') {
            branchResult = mech.shieldActive && mech.shield > 0;
          } else if (chk === 'self_ecm_ready') {
            branchResult = mech.auxModule === 'ecm' && mech.ecmCd <= 0 && mech.ecmTimer <= 0 && mech.en >= 26;
          } else if (chk === 'enemy_shield_on') {
            branchResult = !!(targetSnap.enemy && targetSnap.enemy.shieldActive && targetSnap.enemy.shield > 0);
          } else if (chk === 'enemy_jammed') {
            branchResult = !!(targetSnap.enemy && targetSnap.enemy.empDebuffTimer > 0);
          } else if (chk === 'self_emp') {
            branchResult = mech.empDebuffTimer > 0;
          } else {
            branchResult = false;
          }
          desc = `電戰盾況(${def.paramLabel(p)})`;
          nextDir = branchResult ? cell.trueDir || 'NONE' : cell.falseDir || 'NONE';
          break;
        }

        case 'SCAN_ELEVATION': {
          const chk = String(p.check || 'in_pitch_arc');
          if (chk === 'on_high_ground') {
            branchResult = getTerrainHeight(state.arena, mech.x, mech.y) >= 14;
          } else if (!targetSnap.enemy) {
            branchResult = false;
          } else if (chk === 'higher_than_enemy') {
            branchResult = mech.z > targetSnap.enemy.z + 5;
          } else if (chk === 'lower_than_enemy') {
            branchResult = mech.z < targetSnap.enemy.z - 5;
          } else {
            const pitchDeg = getAimPitchDeg(
              mech.x,
              mech.y,
              mech.z + 15,
              targetSnap.enemy.x,
              targetSnap.enemy.y,
              targetSnap.enemy.z + 15
            );
            const limits = getWeaponPitchLimits(mech.chassisId, mech.primaryWeapon);
            branchResult = pitchDeg >= limits.minPitchDeg && pitchDeg <= limits.maxPitchDeg;
          }
          desc = `高地射角(${def.paramLabel(p)})`;
          nextDir = branchResult ? cell.trueDir || 'NONE' : cell.falseDir || 'NONE';
          break;
        }

        case 'SCAN_TERRAIN': {
          const chk = String(p.check || 'in_slow_zone');
          if (chk === 'in_slow_zone') {
            branchResult = !!getTerrainZoneAt(state.arena, mech.x, mech.y);
          } else if (chk === 'slow_ahead') {
            const ax = mech.x + Math.cos(mech.angle) * 75;
            const ay = mech.y + Math.sin(mech.angle) * 75;
            branchResult = !!getTerrainZoneAt(state.arena, ax, ay);
          } else if (chk === 'mortar_blocked') {
            if (!targetSnap.enemy) {
              branchResult = false;
            } else {
              branchResult = isMortarArcBlocked(
                state.arena,
                mech.x,
                mech.y,
                mech.z + 22,
                targetSnap.enemy.x,
                targetSnap.enemy.y,
                targetSnap.enemy.z + 4
              );
            }
          } else {
            branchResult = false;
          }
          desc = `地質高柱(${def.paramLabel(p)})`;
          nextDir = branchResult ? cell.trueDir || 'NONE' : cell.falseDir || 'NONE';
          break;
        }

        case 'MOVE_FWD':
          intent.moveFwd = p.dir === 'back' ? -1 : 1;
          desc = p.dir === 'back' ? '後退' : '前進';
          nextDir = cell.outDir || 'NONE';
          break;

        case 'MOVE_STRAFE':
          intent.strafe = p.side === 'right' ? 1 : -1;
          desc = p.side === 'right' ? '右橫移' : '左橫移';
          nextDir = cell.outDir || 'NONE';
          break;

        case 'TURN':
          intent.turnMode = (String(p.mode || 'aim')                          );
          desc = def.paramLabel(p);
          nextDir = cell.outDir || 'NONE';
          break;

        case 'BOOST':
          intent.boostDir = (String(p.dir || 'right')                          );
          desc = `衝刺(${def.paramLabel(p)})`;
          nextDir = cell.outDir || 'NONE';
          break;

        case 'JUMP_JET':
          intent.jumpDir = (String(p.dir || 'fwd')                         );
          desc = `跳躍(${def.paramLabel(p)})`;
          nextDir = cell.outDir || 'NONE';
          break;

        case 'FIRE_MG':
          intent.fireMG = true;
          desc = '射擊:脈衝槍';
          nextDir = cell.outDir || 'NONE';
          break;

        case 'FIRE_MISSILE':
          intent.fireMissile = true;
          desc = '射擊:追飛彈';
          nextDir = cell.outDir || 'NONE';
          break;

        case 'FIRE_PLASMA':
          intent.firePlasma = true;
          desc = '射擊:電漿砲';
          nextDir = cell.outDir || 'NONE';
          break;

        case 'FIRE_SHOTGUN':
          intent.fireShotgun = true;
          desc = '射擊:散彈砲';
          nextDir = cell.outDir || 'NONE';
          break;

        case 'FIRE_LASER':
          intent.fireLaser = true;
          desc = '射擊:狙擊雷射';
          nextDir = cell.outDir || 'NONE';
          break;

        case 'MELEE_SLASH':
          intent.meleeSlash = true;
          desc = '近戰:光束刃';
          nextDir = cell.outDir || 'NONE';
          break;

        case 'FIRE_EMP':
          intent.fireEmp = true;
          desc = '射擊:EMP彈';
          nextDir = cell.outDir || 'NONE';
          break;

        case 'FIRE_MORTAR':
          intent.fireMortar = true;
          desc = '射擊:迫擊砲';
          nextDir = cell.outDir || 'NONE';
          break;

        case 'TOGGLE_SHIELD':
          intent.shieldMode = p.mode === 'off' ? 'off' : 'on';
          desc = intent.shieldMode === 'off' ? '關閉護盾' : '展開護盾';
          nextDir = cell.outDir || 'NONE';
          break;

        case 'ACTIVATE_ECM':
          intent.activateEcm = true;
          desc = '啟動ECM';
          nextDir = cell.outDir || 'NONE';
          break;

        case 'COOL_VENT':
          intent.coolVent = true;
          desc = '主動排熱';
          nextDir = cell.outDir || 'NONE';
          break;
      }

      trace.push({ board, x: cx, y: cy, type: cell.type, desc, branchResult });

      if (!nextDir || nextDir === 'NONE' || !DIRS[nextDir]) break;
      cx += DIRS[nextDir].dx;
      cy += DIRS[nextDir].dy;
    }
  };

  runBoard('main', 40, true);

  mech.intent = intent;
  mech.lastTrace = trace;
  mech.lastActiveSensors = activeSensors;
}
