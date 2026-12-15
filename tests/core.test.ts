import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ARENA_CATALOG } from '../src/core/battle/arenas.ts';
import {
  ARMOR_TYPES,
  AUX_MODULES,
  CHASSIS_CATALOG,
  PRIMARY_WEAPONS,
  SECONDARY_WEAPONS,
  calculateModelCost,
  computeEffectiveChassisStats
} from '../src/core/battle/chassis.ts';
import {
  BattleSimulation,
  FIXED_PHYSICS_DT,
  autoResolveBattle,
  type MechSpawnConfig
} from '../src/core/battle/engine.ts';
import {
  buildEncounterForAttack,
  createNewCampaign,
  endCampaignTurn,
  getOwnedCount,
  getPlayerTurnIncome,
  queueProduction,
  resolveEncounterHeadless
} from '../src/core/campaign/campaignEngine.ts';
import { JUPITER_NODES, JUPITER_NODE_MAP } from '../src/core/campaign/jupiterMap.ts';
import { ALL_CHIP_TYPES, CHIP_CATALOG } from '../src/core/chips/catalog.ts';
import { lintChipProgram } from '../src/core/chips/linter.ts';
import {
  buildPresetProgram,
  cellSpec,
  createEmptyProgram,
  type PresetId
} from '../src/core/chips/presets.ts';
import { evaluateChipProgram } from '../src/core/chips/vm.ts';
import { SeededRandom } from '../src/core/prng.ts';
import { TUTORIAL_LESSONS } from '../src/core/tutorial/lessons.ts';
import { convertProgramCpuTier } from '../src/ui/storage.ts';

describe('Carnage Heart Core Engine (M1-v3.0)', () => {
  it('defines all 36 chips with Traditional Chinese metadata', () => {
    assert.equal(ALL_CHIP_TYPES.length, 36);
    for (const type of ALL_CHIP_TYPES) {
      const def = CHIP_CATALOG[type];
      assert.ok(def.name.length > 0);
      assert.ok(def.desc.length > 5);
      assert.ok(def.tip.length > 5);
      assert.equal(typeof def.paramLabel(def.defaultParams()), 'string');
    }
  });

  it('passes static AI linter with zero errors or warnings on all 8 built-in presets', () => {
    const presets: PresetId[] = [
      'basic_tracker',
      'standard_kiter',
      'advanced_squad_ace',
      'shotgun_rusher',
      'heavy_artillery',
      'sniper_aegis',
      'blade_assassin',
      'mortar_ewar'
    ];
    for (const id of presets) {
      const issues = lintChipProgram(buildPresetProgram(id));
      assert.deepEqual(issues, [], `Preset ${id} had lint issues: ${JSON.stringify(issues)}`);
    }
  });

  it('static linter detects broken arrows, unreachable chips, invalid subroutines, loops, and hardware mismatches', () => {
    const prog = createEmptyProgram('lint_test', 'Test', 'basic');
    prog.mainGrid[0][0] = cellSpec('START', {}, { o: 'R' });
    prog.mainGrid[0][1] = cellSpec('CALL_SUB', { sub: 'subA' }, { o: 'U' });
    prog.mainGrid[3][3] = cellSpec('FIRE_MG', {}, { o: 'NONE' });

    const codes = lintChipProgram(prog).map((i) => i.code);
    assert.ok(codes.includes('INVALID_SUB'));
    assert.ok(codes.includes('OUT_OF_BOUNDS'));
    assert.ok(codes.includes('UNREACHABLE'));

    const loopProg = createEmptyProgram('loop_test', 'Loop', 'basic');
    loopProg.mainGrid[0][0] = cellSpec('START', {}, { o: 'R' });
    loopProg.mainGrid[0][1] = cellSpec('WIRE', {}, { o: 'D' });
    loopProg.mainGrid[1][1] = cellSpec('WIRE', {}, { o: 'R' });
    loopProg.mainGrid[1][2] = cellSpec('WIRE', {}, { o: 'U' });
    loopProg.mainGrid[0][2] = cellSpec('WIRE', {}, { o: 'L' });
    assert.ok(lintChipProgram(loopProg).some((i) => i.code === 'POTENTIAL_LOOP'));

    // Hardware mismatch detection for v3.0 modules & weapons
    const sniperProg = buildPresetProgram('sniper_aegis');
    const badHw = lintChipProgram(sniperProg, {
      chassisId: 'quad',
      primaryWeapon: 'laser',
      secondaryWeapon: 'none',
      auxModule: 'none'
    });
    assert.ok(badHw.some((i) => i.code === 'HARDWARE_MISMATCH'));
    const goodHw = lintChipProgram(sniperProg, {
      chassisId: 'quad',
      primaryWeapon: 'laser',
      secondaryWeapon: 'emp',
      auxModule: 'shield'
    });
    assert.deepEqual(goodHw, []);
  });

  it('executes subroutines (subA/subB) and memory flags (F1-F4) accurately in VM', () => {
    const prog = createEmptyProgram('sub_flag_test', 'SubFlag', 'advanced');
    prog.mainGrid[0][0] = cellSpec('START', {}, { o: 'R' });
    prog.mainGrid[0][1] = cellSpec('CALL_SUB', { sub: 'subA' }, { o: 'R' });
    prog.mainGrid[0][2] = cellSpec('FLAG_CHECK', { flag: 'F1' }, { t: 'R', f: 'NONE' });
    prog.mainGrid[0][3] = cellSpec('FIRE_PLASMA', {}, { o: 'NONE' });
    prog.subA![0][0] = cellSpec('START', {}, { o: 'R' });
    prog.subA![0][1] = cellSpec('FLAG_SET', { flag: 'F1', op: 'on' }, { o: 'NONE' });

    const sim = new BattleSimulation(
      ARENA_CATALOG.europa_icefield,
      [{ id: 'p1', name: 'P1', team: 'player', chassisId: 'balanced', primaryWeapon: 'plasma', secondaryWeapon: 'none', program: prog }],
      [{ id: 'e1', name: 'E1', team: 'enemy', chassisId: 'light', primaryWeapon: 'mg', secondaryWeapon: 'none', program: buildPresetProgram('basic_tracker') }],
      42
    );
    evaluateChipProgram(sim.state.mechs[0], sim.state, new SeededRandom(42));
    assert.equal(sim.state.mechs[0].flags.F1, true);
    assert.equal(sim.state.mechs[0].intent.firePlasma, true);
    assert.ok(sim.state.mechs[0].lastTrace.some((t) => t.board === 'subA'));
  });

  it('computes chassis + weapon + aux + armor + CPU cost accurately and preserves chips across CPU tier changes', () => {
    assert.equal(Object.keys(CHASSIS_CATALOG).length, 5);
    assert.equal(Object.keys(PRIMARY_WEAPONS).length, 5);
    assert.equal(Object.keys(SECONDARY_WEAPONS).length, 5);
    assert.equal(Object.keys(AUX_MODULES).length, 5);
    assert.equal(Object.keys(ARMOR_TYPES).length, 3);

    // Backward-compatible 4-arg calls
    assert.equal(calculateModelCost('light', 'mg', 'none', 'basic').buildCost, 800);
    assert.equal(calculateModelCost('heavy', 'plasma', 'heavy_missile', 'advanced').buildCost, 3160);
    // Extended 6-arg calls with aux module & armor
    assert.equal(calculateModelCost('quad', 'laser', 'emp', 'standard', 'shield', 'reactive').buildCost, 3040);

    const effOverdrive = computeEffectiveChassisStats('light', 'overdrive', 'composite');
    assert.ok(effOverdrive.speed > CHASSIS_CATALOG.light.speed);
    assert.ok(effOverdrive.enMax > CHASSIS_CATALOG.light.enMax);

    const effShield = computeEffectiveChassisStats('heavy', 'shield', 'reactive');
    assert.ok(effShield.hp > CHASSIS_CATALOG.heavy.hp);
    assert.equal(effShield.shieldMax, 185);

    const basic = buildPresetProgram('basic_tracker');
    const up = convertProgramCpuTier(basic, 'advanced');
    assert.equal(up.mainGrid.length, 10);
    assert.equal(up.mainGrid[0].length, 12);
    assert.equal(up.mainGrid[0][1]?.type, 'SCAN_WALL');
  });

  it('produces 100% deterministic 3v3 battles and supports JUMP_JET vaulting', () => {
    const aceProg = buildPresetProgram('advanced_squad_ace');
    const basicProg = buildPresetProgram('basic_tracker');
    const players: MechSpawnConfig[] = [
      { id: 'p1', name: 'P1', team: 'player', chassisId: 'balanced', primaryWeapon: 'mg', secondaryWeapon: 'heavy_missile', program: aceProg },
      { id: 'p2', name: 'P2', team: 'player', chassisId: 'hover', primaryWeapon: 'mg', secondaryWeapon: 'missile', program: aceProg },
      { id: 'p3', name: 'P3', team: 'player', chassisId: 'quad', primaryWeapon: 'plasma', secondaryWeapon: 'missile', program: aceProg }
    ];
    const enemies: MechSpawnConfig[] = [
      { id: 'e1', name: 'E1', team: 'enemy', chassisId: 'light', primaryWeapon: 'mg', secondaryWeapon: 'missile', program: basicProg },
      { id: 'e2', name: 'E2', team: 'enemy', chassisId: 'balanced', primaryWeapon: 'mg', secondaryWeapon: 'missile', program: basicProg },
      { id: 'e3', name: 'E3', team: 'enemy', chassisId: 'light', primaryWeapon: 'mg', secondaryWeapon: 'none', program: basicProg }
    ];

    const res1 = autoResolveBattle(ARENA_CATALOG.io_foundry, players, enemies, 2026);
    const res2 = autoResolveBattle(ARENA_CATALOG.io_foundry, players, enemies, 2026);
    assert.deepEqual(res1, res2);
    assert.equal(res1.winner, 'player');

    const jumpProg = createEmptyProgram('j', 'J', 'basic');
    jumpProg.mainGrid[0][0] = cellSpec('START', {}, { o: 'R' });
    jumpProg.mainGrid[0][1] = cellSpec('JUMP_JET', { dir: 'fwd' }, { o: 'NONE' });
    const sim = new BattleSimulation(
      ARENA_CATALOG.europa_icefield,
      [{ id: 'p1', name: 'Jumper', team: 'player', chassisId: 'light', primaryWeapon: 'mg', secondaryWeapon: 'none', program: jumpProg }],
      [{ id: 'e1', name: 'Dummy', team: 'enemy', chassisId: 'heavy', primaryWeapon: 'mg', secondaryWeapon: 'none', program: createEmptyProgram('d', 'D', 'basic') }],
      99
    );
    for (let i = 0; i < 12; i++) sim.step(FIXED_PHYSICS_DT);
    assert.ok(sim.state.mechs[0].jumpTimer > 0);
  });

  it('verifies v3.0 combat mechanics: Sniper Laser, Beam Blade vs Energy Shield, EMP heat spike, ECM jammer, and Mortar over walls', () => {
    // 1. Sniper Laser instant beam vs Aegis Energy Shield
    const laserProg = createEmptyProgram('l_prog', 'Laser', 'basic');
    laserProg.mainGrid[0][0] = cellSpec('START', {}, { o: 'R' });
    laserProg.mainGrid[0][1] = cellSpec('TURN', { mode: 'aim' }, { o: 'R' });
    laserProg.mainGrid[0][2] = cellSpec('FIRE_LASER', {}, { o: 'NONE' });

    const shieldProg = createEmptyProgram('s_prog', 'Shield', 'basic');
    shieldProg.mainGrid[0][0] = cellSpec('START', {}, { o: 'R' });
    shieldProg.mainGrid[0][1] = cellSpec('TOGGLE_SHIELD', { mode: 'on' }, { o: 'NONE' });

    const simLaser = new BattleSimulation(
      ARENA_CATALOG.europa_icefield,
      [{ id: 'p1', name: 'Sniper', team: 'player', chassisId: 'quad', primaryWeapon: 'laser', secondaryWeapon: 'none', program: laserProg }],
      [{ id: 'e1', name: 'Tank', team: 'enemy', chassisId: 'heavy', primaryWeapon: 'mg', secondaryWeapon: 'none', auxModule: 'shield', program: shieldProg }],
      101,
      { emitVfx: true }
    );
    // Move target within 540m range
    simLaser.state.mechs[1].x = 420;
    simLaser.state.mechs[1].y = 250;
    for (let i = 0; i < 12; i++) simLaser.step(FIXED_PHYSICS_DT);
    const tank = simLaser.state.mechs[1];
    assert.equal(tank.shieldActive, true);
    assert.ok(tank.shield < tank.shieldMax, 'Energy shield should absorb laser damage');
    assert.ok(tank.hp < tank.maxHp, '20% damage should penetrate shield');
    assert.ok(simLaser.state.beams.length > 0, 'Laser beam VFX should be emitted');

    // 2. Beam Blade close-range slash + ECM activation
    const bladeProg = createEmptyProgram('b_prog', 'Blade', 'basic');
    bladeProg.mainGrid[0][0] = cellSpec('START', {}, { o: 'R' });
    bladeProg.mainGrid[0][1] = cellSpec('ACTIVATE_ECM', {}, { o: 'R' });
    bladeProg.mainGrid[0][2] = cellSpec('MELEE_SLASH', {}, { o: 'NONE' });

    const simBlade = new BattleSimulation(
      ARENA_CATALOG.europa_icefield,
      [{ id: 'p1', name: 'Blade', team: 'player', chassisId: 'light', primaryWeapon: 'blade', secondaryWeapon: 'none', auxModule: 'ecm', program: bladeProg }],
      [{ id: 'e1', name: 'Dummy', team: 'enemy', chassisId: 'balanced', primaryWeapon: 'mg', secondaryWeapon: 'none', auxModule: 'shield', program: shieldProg }],
      202,
      { emitVfx: true }
    );
    simBlade.state.mechs[1].x = simBlade.state.mechs[0].x + 55;
    simBlade.state.mechs[1].y = simBlade.state.mechs[0].y;
    for (let i = 0; i < 12; i++) simBlade.step(FIXED_PHYSICS_DT);
    assert.ok(simBlade.state.mechs[0].ecmTimer > 0, 'ECM jammer should activate');
    assert.ok(simBlade.state.slashes.length > 0, 'Beam Blade slash VFX should be emitted');
    assert.ok(simBlade.state.mechs[1].shield < 100, 'Beam Blade should heavily shred shields (1.85x)');

    // 3. EMP Pulse heat spike & Artillery Mortar firing over high wall!
    const empMortarProg = createEmptyProgram('em_prog', 'EMP', 'basic');
    empMortarProg.mainGrid[0][0] = cellSpec('START', {}, { o: 'R' });
    empMortarProg.mainGrid[0][1] = cellSpec('FIRE_EMP', {}, { o: 'NONE' });

    const simEmp = new BattleSimulation(
      ARENA_CATALOG.europa_icefield,
      [{ id: 'p1', name: 'EMP', team: 'player', chassisId: 'balanced', primaryWeapon: 'mg', secondaryWeapon: 'emp', program: empMortarProg }],
      [{ id: 'e1', name: 'Target', team: 'enemy', chassisId: 'heavy', primaryWeapon: 'mg', secondaryWeapon: 'none', program: createEmptyProgram('d', 'D', 'basic') }],
      303
    );
    simEmp.state.mechs[1].x = 260;
    simEmp.state.mechs[1].y = 250;
    for (let i = 0; i < 60; i++) simEmp.step(FIXED_PHYSICS_DT);
    assert.ok(simEmp.state.mechs[1].heat > 20 || simEmp.state.mechs[1].empDebuffTimer > 0, 'EMP should spike enemy heat & debuff');

    // Mortar over high center wall in ganymede_citadel
    const mortarProg = createEmptyProgram('mo_prog', 'Mortar', 'basic');
    mortarProg.mainGrid[0][0] = cellSpec('START', {}, { o: 'R' });
    mortarProg.mainGrid[0][1] = cellSpec('FIRE_MORTAR', {}, { o: 'NONE' });
    const simMortar = new BattleSimulation(
      ARENA_CATALOG.ganymede_citadel,
      [{ id: 'p1', name: 'Artillery', team: 'player', chassisId: 'quad', primaryWeapon: 'plasma', secondaryWeapon: 'mortar', program: mortarProg }],
      [{ id: 'e1', name: 'WallHider', team: 'enemy', chassisId: 'balanced', primaryWeapon: 'mg', secondaryWeapon: 'none', program: createEmptyProgram('d', 'D', 'basic') }],
      404
    );
    simMortar.state.mechs[0].x = 300;
    simMortar.state.mechs[0].y = 250;
    simMortar.state.mechs[1].x = 490;
    simMortar.state.mechs[1].y = 250; // High wall at x=380..420 sits directly between them!
    for (let i = 0; i < 90; i++) simMortar.step(FIXED_PHYSICS_DT);
    assert.ok(simMortar.state.mechs[1].hp < simMortar.state.mechs[1].maxHp, 'Mortar must arc over high wall and splash target');

    // 4. Deterministic 3v3 v3.0 showcase battle
    const v3Team: MechSpawnConfig[] = [
      { id: 'p1', name: 'Sniper', team: 'player', chassisId: 'quad', primaryWeapon: 'laser', secondaryWeapon: 'emp', auxModule: 'shield', program: buildPresetProgram('sniper_aegis') },
      { id: 'p2', name: 'Blade', team: 'player', chassisId: 'light', primaryWeapon: 'blade', secondaryWeapon: 'emp', auxModule: 'ecm', armorType: 'composite', program: buildPresetProgram('blade_assassin') },
      { id: 'p3', name: 'Mortar', team: 'player', chassisId: 'heavy', primaryWeapon: 'plasma', secondaryWeapon: 'mortar', auxModule: 'cooler', armorType: 'reactive', program: buildPresetProgram('mortar_ewar') }
    ];
    const enemyPatrol: MechSpawnConfig[] = [
      { id: 'e1', name: 'E1', team: 'enemy', chassisId: 'light', primaryWeapon: 'mg', secondaryWeapon: 'missile', program: buildPresetProgram('basic_tracker') },
      { id: 'e2', name: 'E2', team: 'enemy', chassisId: 'balanced', primaryWeapon: 'mg', secondaryWeapon: 'missile', program: buildPresetProgram('basic_tracker') },
      { id: 'e3', name: 'E3', team: 'enemy', chassisId: 'light', primaryWeapon: 'mg', secondaryWeapon: 'none', program: buildPresetProgram('basic_tracker') }
    ];
    const rA = autoResolveBattle(ARENA_CATALOG.ganymede_citadel, v3Team, enemyPatrol, 7777);
    const rB = autoResolveBattle(ARENA_CATALOG.ganymede_citadel, v3Team, enemyPatrol, 7777);
    assert.deepEqual(rA, rB);
    assert.equal(rA.winner, 'player');
  });
});

describe('Jupiter Grand Strategy Campaign & 5-Lesson Tutorial (M3-M4)', () => {
  it('validates all 15 Jupiter campaign nodes have bidirectional neighbors and valid arenas', () => {
    assert.equal(JUPITER_NODES.length, 15);
    for (const node of JUPITER_NODES) {
      assert.ok(ARENA_CATALOG[node.arenaId], `Invalid arenaId on ${node.id}`);
      assert.ok(node.neighbors.length > 0, `Isolated node ${node.id}`);
      for (const nb of node.neighbors) {
        assert.ok(JUPITER_NODE_MAP[nb], `Missing neighbor ${nb} on ${node.id}`);
        assert.ok(
          JUPITER_NODE_MAP[nb].neighbors.includes(node.id),
          `Non-bidirectional link ${node.id} -> ${nb}`
        );
      }
    }
  });

  it('runs campaign production, free drills, real capture battles, and turn economy accurately', () => {
    const camp = createNewCampaign();
    assert.equal(getOwnedCount(camp), 1);
    const startCredits = camp.credits;

    // Queue a cheap light OKE (800 Cr, 1 turn) at Europa HQ
    const qRes = queueProduction(camp, 'model_light_std', 'europa_hq');
    assert.equal(qRes.ok, true);
    assert.equal(camp.credits, startCredits - 800);

    // Free drill against Europa Outpost must not mutate squad/node state
    const drill = buildEncounterForAttack(camp, 'sq_1', 'europa_outpost', 'drill');
    assert.equal(drill.ok, true);
    resolveEncounterHeadless(camp, drill.encounter!);
    assert.equal(camp.nodes.europa_outpost.owner, 'enemy');
    assert.equal(camp.squads.sq_1.movedThisTurn, false);

    // Real battle captures Europa Outpost and awards bounty
    const attack = buildEncounterForAttack(camp, 'sq_1', 'europa_outpost', 'campaign');
    assert.equal(attack.ok, true);
    const battleRes = resolveEncounterHeadless(camp, attack.encounter!);
    assert.equal(battleRes.winner, 'player');
    assert.equal(camp.nodes.europa_outpost.owner, 'player');
    assert.equal(getOwnedCount(camp), 2);
    assert.equal(camp.squads.sq_1.nodeId, 'europa_outpost');

    // End turn collects income and spawns completed unit into new squad at HQ
    const income = getPlayerTurnIncome(camp);
    const creditsBeforeEnd = camp.credits;
    endCampaignTurn(camp);
    assert.equal(camp.turn, 2);
    assert.equal(camp.credits, creditsBeforeEnd + income);
    assert.equal(camp.productionQueue.length, 0);
    assert.ok(Object.keys(camp.units).length >= 4);
    assert.equal(camp.squads.sq_1.movedThisTurn, false);
  });

  it('verifies all 5 tutorial reference solutions pass linter and win their exam battles', () => {
    assert.equal(TUTORIAL_LESSONS.length, 5);
    for (const lesson of TUTORIAL_LESSONS) {
      const sol = lesson.buildSolution();
      const issues = lintChipProgram(sol);
      assert.deepEqual(issues, [], `Tutorial ${lesson.id} solution had lint issues: ${JSON.stringify(issues)}`);

      const players: MechSpawnConfig[] = Array.from({ length: lesson.squadSize }, (_, i) => ({
        id: `tp_${i}`,
        name: `P${i}`,
        team: 'player',
        chassisId: lesson.playerChassis,
        primaryWeapon: lesson.playerPrimary,
        secondaryWeapon: lesson.playerSecondary,
        program: sol
      }));
      const enemies: MechSpawnConfig[] = lesson.enemies.map((e, i) => ({
        id: `te_${i}`,
        name: e.name,
        team: 'enemy',
        chassisId: e.chassisId,
        primaryWeapon: e.primaryWeapon,
        secondaryWeapon: e.secondaryWeapon,
        program: buildPresetProgram(e.preset),
        hpScale: e.hpScale
      }));

      const res = autoResolveBattle(ARENA_CATALOG[lesson.arenaId], players, enemies, 1000 + lesson.order * 111);
      assert.equal(res.winner, 'player', `Tutorial ${lesson.id} reference solution did not win its exam battle!`);
    }
  });
});
