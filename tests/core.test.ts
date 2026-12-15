import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ARENA_CATALOG } from '../src/core/battle/arenas.ts';
import { CHASSIS_CATALOG, calculateModelCost } from '../src/core/battle/chassis.ts';
import {
  BattleSimulation,
  FIXED_PHYSICS_DT,
  autoResolveBattle,
  type MechSpawnConfig
} from '../src/core/battle/engine.ts';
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

describe('Carnage Heart Core Engine (M1)', () => {
  it('defines all 28 planned chips with Traditional Chinese metadata', () => {
    assert.equal(ALL_CHIP_TYPES.length, 28);
    for (const type of ALL_CHIP_TYPES) {
      const def = CHIP_CATALOG[type];
      assert.ok(def.name.length > 0, `Missing name for ${type}`);
      assert.ok(def.desc.length > 5, `Missing desc for ${type}`);
      assert.ok(def.tip.length > 5, `Missing tip for ${type}`);
      assert.equal(typeof def.paramLabel(def.defaultParams()), 'string');
    }
  });

  it('passes static AI linter with zero errors or warnings on all built-in presets', () => {
    const presets: PresetId[] = [
      'basic_tracker',
      'standard_kiter',
      'advanced_squad_ace',
      'shotgun_rusher',
      'heavy_artillery'
    ];
    for (const id of presets) {
      const prog = buildPresetProgram(id);
      const issues = lintChipProgram(prog);
      assert.deepEqual(issues, [], `Preset ${id} had lint issues: ${JSON.stringify(issues)}`);
    }
  });

  it('static linter detects broken arrows, unreachable chips, invalid subroutines, and loops', () => {
    const prog = createEmptyProgram('lint_test', 'Test', 'basic');
    prog.mainGrid[0][0] = cellSpec('START', {}, { o: 'R' });
    prog.mainGrid[0][1] = cellSpec('CALL_SUB', { sub: 'subA' }, { o: 'U' }); // Invalid sub + out of bounds
    prog.mainGrid[3][3] = cellSpec('FIRE_MG', {}, { o: 'NONE' }); // Orphan

    const issues = lintChipProgram(prog);
    const codes = issues.map((i) => i.code);
    assert.ok(codes.includes('INVALID_SUB'));
    assert.ok(codes.includes('OUT_OF_BOUNDS'));
    assert.ok(codes.includes('UNREACHABLE'));

    // Unconditional loop check
    const loopProg = createEmptyProgram('loop_test', 'Loop', 'basic');
    loopProg.mainGrid[0][0] = cellSpec('START', {}, { o: 'R' });
    loopProg.mainGrid[0][1] = cellSpec('WIRE', {}, { o: 'D' });
    loopProg.mainGrid[1][1] = cellSpec('WIRE', {}, { o: 'R' });
    loopProg.mainGrid[1][2] = cellSpec('WIRE', {}, { o: 'U' });
    loopProg.mainGrid[0][2] = cellSpec('WIRE', {}, { o: 'L' });
    assert.ok(lintChipProgram(loopProg).some((i) => i.code === 'POTENTIAL_LOOP'));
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

  it('computes chassis + weapon + CPU production cost and build turns accurately', () => {
    assert.equal(Object.keys(CHASSIS_CATALOG).length, 5);
    const cheapLight = calculateModelCost('light', 'mg', 'none', 'basic');
    const eliteHeavy = calculateModelCost('heavy', 'plasma', 'heavy_missile', 'advanced');
    assert.equal(cheapLight.buildCost, 800);
    assert.equal(cheapLight.buildTurns, 1);
    assert.equal(eliteHeavy.buildCost, 1900 + 320 + 340 + 600);
    assert.equal(eliteHeavy.buildTurns, 2);
  });

  it('produces 100% deterministic 3v3 battle outcomes for identical seeds and runs fast', () => {
    const aceProg = buildPresetProgram('advanced_squad_ace');
    const basicProg = buildPresetProgram('basic_tracker');

    const makePlayers = (): MechSpawnConfig[] => [
      { id: 'p1', name: 'P1', team: 'player', chassisId: 'balanced', primaryWeapon: 'mg', secondaryWeapon: 'heavy_missile', program: aceProg },
      { id: 'p2', name: 'P2', team: 'player', chassisId: 'hover', primaryWeapon: 'mg', secondaryWeapon: 'missile', program: aceProg },
      { id: 'p3', name: 'P3', team: 'player', chassisId: 'quad', primaryWeapon: 'plasma', secondaryWeapon: 'missile', program: aceProg }
    ];
    const makeEnemies = (): MechSpawnConfig[] => [
      { id: 'e1', name: 'E1', team: 'enemy', chassisId: 'light', primaryWeapon: 'mg', secondaryWeapon: 'missile', program: basicProg },
      { id: 'e2', name: 'E2', team: 'enemy', chassisId: 'balanced', primaryWeapon: 'mg', secondaryWeapon: 'missile', program: basicProg },
      { id: 'e3', name: 'E3', team: 'enemy', chassisId: 'light', primaryWeapon: 'mg', secondaryWeapon: 'none', program: basicProg }
    ];

    const t0 = performance.now();
    const res1 = autoResolveBattle(ARENA_CATALOG.io_foundry, makePlayers(), makeEnemies(), 2026);
    const elapsedMs = performance.now() - t0;
    const res2 = autoResolveBattle(ARENA_CATALOG.io_foundry, makePlayers(), makeEnemies(), 2026);

    assert.deepEqual(res1, res2);
    assert.equal(res1.winner, 'player');
    assert.ok(res1.duration > 2 && res1.duration < 90);
    assert.ok(elapsedMs < 150, `Expected <150ms, got ${elapsedMs.toFixed(2)}ms`);
  });

  it('supports JUMP_JET vaulting over low cover for bipedal mechs', () => {
    const prog = createEmptyProgram('jump_test', 'Jump', 'basic');
    prog.mainGrid[0][0] = cellSpec('START', {}, { o: 'R' });
    prog.mainGrid[0][1] = cellSpec('JUMP_JET', { dir: 'fwd' }, { o: 'NONE' });

    const sim = new BattleSimulation(
      ARENA_CATALOG.europa_icefield,
      [{ id: 'p1', name: 'Jumper', team: 'player', chassisId: 'light', primaryWeapon: 'mg', secondaryWeapon: 'none', program: prog }],
      [{ id: 'e1', name: 'Dummy', team: 'enemy', chassisId: 'heavy', primaryWeapon: 'mg', secondaryWeapon: 'none', program: createEmptyProgram('d', 'D', 'basic') }],
      99
    );

    for (let i = 0; i < 12; i++) sim.step(FIXED_PHYSICS_DT);
    assert.ok(sim.state.mechs[0].jumpTimer > 0);
    assert.ok(sim.state.mechs[0].en < 100);
  });

  it('preserves chips safely when upgrading or downgrading CPU tiers', async () => {
    const { convertProgramCpuTier } = await import('../src/ui/storage.ts');
    const basic = buildPresetProgram('basic_tracker');
    const upgraded = convertProgramCpuTier(basic, 'advanced');
    assert.equal(upgraded.mainGrid.length, 10);
    assert.equal(upgraded.mainGrid[0].length, 12);
    assert.ok(upgraded.subA && upgraded.subA.length === 6);
    assert.ok(upgraded.subB && upgraded.subB.length === 6);
    assert.equal(upgraded.mainGrid[0][1]?.type, 'SCAN_WALL');

    const downgraded = convertProgramCpuTier(upgraded, 'basic');
    assert.equal(downgraded.mainGrid.length, 6);
    assert.equal(downgraded.mainGrid[0].length, 8);
    assert.equal(downgraded.subA, undefined);
    assert.equal(downgraded.mainGrid[0][1]?.type, 'SCAN_WALL');
  });
});
