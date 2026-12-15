import { createEmptyIntent, evaluateChipProgram, selectTargetForMech } from '../chips/vm.ts';
import { SeededRandom } from '../prng.ts';
import type {
  ArenaDef,
  BattleResult,
  BattleState,
  ChassisId,
  ChipProgram,
  MechRuntimeState,
  ObstacleRect,
  PrimaryWeaponId,
  SecondaryWeaponId,
  TeamId
} from '../types.ts';
import { CHASSIS_CATALOG, PRIMARY_WEAPONS, SECONDARY_WEAPONS } from './chassis.ts';
import { dist2D, normAngle } from './geometry.ts';

export const AI_TICK_DT = 0.1; // 10 Hz AI evaluation
export const FIXED_PHYSICS_DT = 1 / 60; // 60 Hz deterministic physics

export interface MechSpawnConfig {
  id: string;
  name: string;
  team: TeamId;
  chassisId: ChassisId;
  primaryWeapon: PrimaryWeaponId;
  secondaryWeapon: SecondaryWeaponId;
  program: ChipProgram;
  hpRatio?: number;
  hpScale?: number;
}

function resolveCircleRect(mech: MechRuntimeState, rect: ObstacleRect): void {
  const ch = CHASSIS_CATALOG[mech.chassisId];
  const closestX = Math.max(rect.x, Math.min(mech.x, rect.x + rect.w));
  const closestY = Math.max(rect.y, Math.min(mech.y, rect.y + rect.h));
  const dx = mech.x - closestX;
  const dy = mech.y - closestY;
  const distSq = dx * dx + dy * dy;
  const r = ch.radius;

  if (distSq < r * r) {
    const d = Math.sqrt(distSq);
    if (d > 1e-4) {
      const push = r - d;
      mech.x += (dx / d) * push;
      mech.y += (dy / d) * push;
    } else {
      const leftPen = Math.abs(mech.x - rect.x);
      const rightPen = Math.abs(rect.x + rect.w - mech.x);
      const topPen = Math.abs(mech.y - rect.y);
      const botPen = Math.abs(rect.y + rect.h - mech.y);
      const minP = Math.min(leftPen, rightPen, topPen, botPen);
      if (minP === leftPen) mech.x = rect.x - r;
      else if (minP === rightPen) mech.x = rect.x + rect.w + r;
      else if (minP === topPen) mech.y = rect.y - r;
      else mech.y = rect.y + rect.h + r;
    }
  }
}

export class BattleSimulation {
  public readonly state: BattleState;
  private readonly rng: SeededRandom;
  private readonly emitVfx: boolean;

  constructor(
    arena: ArenaDef,
    playerUnits: MechSpawnConfig[],
    enemyUnits: MechSpawnConfig[],
    seed = 1337,
    options?: { maxTime?: number; emitVfx?: boolean }
  ) {
    this.rng = new SeededRandom(seed);
    this.emitVfx = options?.emitVfx ?? true;

    const mechs: MechRuntimeState[] = [];
    playerUnits.slice(0, 3).forEach((cfg, idx) => {
      const sp = arena.playerSpawns[idx % arena.playerSpawns.length];
      mechs.push(this.buildMech(cfg, idx, sp.x, sp.y, sp.angle));
    });
    enemyUnits.slice(0, 3).forEach((cfg, idx) => {
      const sp = arena.enemySpawns[idx % arena.enemySpawns.length];
      mechs.push(this.buildMech(cfg, idx, sp.x, sp.y, sp.angle));
    });

    this.state = {
      seed,
      arena,
      mechs,
      projectiles: [],
      particles: [],
      popups: [],
      nextProjId: 1,
      time: 0,
      maxTime: options?.maxTime ?? 90,
      tickAccum: 0,
      tickCount: 0,
      winner: null
    };
  }

  private buildMech(
    cfg: MechSpawnConfig,
    slotIndex: number,
    x: number,
    y: number,
    angle: number
  ): MechRuntimeState {
    const ch = CHASSIS_CATALOG[cfg.chassisId];
    const sec = SECONDARY_WEAPONS[cfg.secondaryWeapon];
    const maxHp = Math.round(ch.hp * (cfg.hpScale ?? 1));
    const startHp = Math.max(1, Math.round(maxHp * (cfg.hpRatio ?? 1)));

    return {
      id: cfg.id,
      name: cfg.name,
      team: cfg.team,
      slotIndex,
      chassisId: cfg.chassisId,
      primaryWeapon: cfg.primaryWeapon,
      secondaryWeapon: cfg.secondaryWeapon,
      x,
      y,
      vx: 0,
      vy: 0,
      angle,
      hp: startHp,
      maxHp,
      heat: 0,
      overheated: false,
      en: ch.enMax,
      enMax: ch.enMax,
      missiles: sec.ammo,
      mgCd: 0,
      missileCd: 0,
      plasmaCd: 0,
      shotgunCd: 0,
      dashCd: 0,
      dashTimer: 0,
      dashVx: 0,
      dashVy: 0,
      jumpCd: 0,
      jumpTimer: 0,
      jumpVx: 0,
      jumpVy: 0,
      alive: true,
      program: cfg.program,
      counters: {},
      flags: { F1: false, F2: false, F3: false, F4: false },
      targetPolicy: 'nearest',
      lockedTargetId: null,
      intent: createEmptyIntent(),
      lastTrace: [],
      lastActiveSensors: [],
      stats: { shots: 0, hits: 0, dmgDealt: 0, dmgTaken: 0 }
    };
  }

  private spawnParticles(x: number, y: number, count: number, colorKey: string, speed = 110, life = 0.4): void {
    if (!this.emitVfx) return;
    for (let i = 0; i < count; i++) {
      const a = this.rng.next() * Math.PI * 2;
      const sp = speed * (0.35 + this.rng.next() * 0.75);
      this.state.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: life * (0.6 + this.rng.next() * 0.6),
        maxLife: life,
        size: 2 + this.rng.next() * 2.5,
        colorKey
      });
    }
  }

  /** Advance simulation by dt seconds (deterministic when called with FIXED_PHYSICS_DT). */
  public step(dt: number): void {
    const s = this.state;
    if (s.winner) return;

    s.time += dt;
    s.tickAccum += dt;

    // 1. Evaluate AI Chips at fixed 10 Hz
    while (s.tickAccum >= AI_TICK_DT) {
      s.tickAccum -= AI_TICK_DT;
      s.tickCount += 1;
      for (const m of s.mechs) {
        if (m.alive) evaluateChipProgram(m, s, this.rng);
      }
    }

    // 2. Update Mechs
    for (const m of s.mechs) {
      if (!m.alive) continue;
      const ch = CHASSIS_CATALOG[m.chassisId];

      m.mgCd = Math.max(0, m.mgCd - dt);
      m.missileCd = Math.max(0, m.missileCd - dt);
      m.plasmaCd = Math.max(0, m.plasmaCd - dt);
      m.shotgunCd = Math.max(0, m.shotgunCd - dt);
      m.dashCd = Math.max(0, m.dashCd - dt);
      m.jumpCd = Math.max(0, m.jumpCd - dt);

      m.en = Math.min(m.enMax, m.en + ch.enRegen * dt);

      let coolMult = 1.0;
      if (m.overheated) coolMult = 1.25;
      else if (m.intent.coolVent) coolMult = 2.2;
      m.heat = Math.max(0, m.heat - ch.heatCool * coolMult * dt);
      if (m.overheated && m.heat <= 35) m.overheated = false;

      // Turn toward target
      const { enemy } = selectTargetForMech(m, s.mechs);
      if (m.intent.turnMode === 'aim' && enemy) {
        const diff = normAngle(Math.atan2(enemy.y - m.y, enemy.x - m.x) - m.angle);
        const maxT = ch.turnRate * dt;
        m.angle = normAngle(m.angle + Math.max(-maxT, Math.min(maxT, diff)));
      } else if (m.intent.turnMode === 'away' && enemy) {
        const diff = normAngle(Math.atan2(m.y - enemy.y, m.x - enemy.x) - m.angle);
        const maxT = ch.turnRate * dt;
        m.angle = normAngle(m.angle + Math.max(-maxT, Math.min(maxT, diff)));
      } else if (m.intent.turnMode === 'left') {
        m.angle = normAngle(m.angle - ch.turnRate * dt);
      } else if (m.intent.turnMode === 'right') {
        m.angle = normAngle(m.angle + ch.turnRate * dt);
      }

      // Jump Jet trigger (bipedal chassis only; vaults low cover & dodges low projectiles)
      if (m.intent.jumpDir && ch.canJump && m.jumpCd <= 0 && m.dashTimer <= 0 && m.en >= 45 && !m.overheated) {
        const offsets = { fwd: 0, right: Math.PI / 2, back: Math.PI, left: -Math.PI / 2 };
        const jAngle = m.angle + offsets[m.intent.jumpDir];
        m.en -= 45;
        m.heat = Math.min(100, m.heat + 10);
        m.jumpCd = 2.2;
        m.jumpTimer = 0.44;
        m.jumpVx = Math.cos(jAngle) * (ch.speed * 1.9);
        m.jumpVy = Math.sin(jAngle) * (ch.speed * 1.9);
        this.spawnParticles(m.x, m.y, 12, 'accent', 140, 0.35);
      }

      // Boost Dash trigger
      if (m.intent.boostDir && m.dashCd <= 0 && m.jumpTimer <= 0 && m.en >= 35 && !m.overheated) {
        const offsets = { fwd: 0, right: Math.PI / 2, back: Math.PI, left: -Math.PI / 2 };
        const dAngle = m.angle + offsets[m.intent.boostDir];
        m.en -= 35;
        m.heat = Math.min(100, m.heat + 8);
        m.dashCd = 1.05;
        m.dashTimer = 0.22;
        m.dashVx = Math.cos(dAngle) * ch.dashSpeed;
        m.dashVy = Math.sin(dAngle) * ch.dashSpeed;
        this.spawnParticles(m.x, m.y, 10, 'player', 130, 0.3);
      }

      // Velocity & Movement
      const moveScale = m.overheated ? 0.65 : 1.0;
      if (m.jumpTimer > 0) {
        m.jumpTimer = Math.max(0, m.jumpTimer - dt);
        m.vx = m.jumpVx;
        m.vy = m.jumpVy;
      } else if (m.dashTimer > 0) {
        m.dashTimer = Math.max(0, m.dashTimer - dt);
        m.vx = m.dashVx;
        m.vy = m.dashVy;
      } else {
        const fx = Math.cos(m.angle) * m.intent.moveFwd;
        const fy = Math.sin(m.angle) * m.intent.moveFwd;
        const rx = -Math.sin(m.angle) * m.intent.strafe * ch.strafeMult;
        const ry = Math.cos(m.angle) * m.intent.strafe * ch.strafeMult;
        const dx = fx + rx;
        const dy = fy + ry;
        const mag = Math.hypot(dx, dy);
        if (mag > 0.001) {
          const speedBoost = Math.min(1.25, mag);
          const sp = ch.speed * moveScale * speedBoost * (m.intent.moveFwd < 0 ? 0.85 : 1.0);
          m.vx = (dx / mag) * sp;
          m.vy = (dy / mag) * sp;
        } else {
          m.vx *= 0.8;
          m.vy *= 0.8;
        }
      }

      m.x += m.vx * dt;
      m.y += m.vy * dt;

      // Arena wall bounds
      const pad = ch.radius + 8;
      m.x = Math.max(pad, Math.min(s.arena.width - pad, m.x));
      m.y = Math.max(pad, Math.min(s.arena.height - pad, m.y));

      // Obstacle collisions (skip low cover while airborne via JUMP_JET!)
      for (const ob of s.arena.obstacles) {
        if (m.jumpTimer > 0 && ob.low) continue;
        resolveCircleRect(m, ob);
      }

      // Weapons (suppressed while overheated or actively venting heat)
      if (!m.overheated && !m.intent.coolVent) {
        this.handleWeaponFiring(m, enemy);
      }
    }

    // 3. Mech-to-Mech soft separation
    for (let i = 0; i < s.mechs.length; i++) {
      for (let j = i + 1; j < s.mechs.length; j++) {
        const a = s.mechs[i];
        const b = s.mechs[j];
        if (!a.alive || !b.alive) continue;
        if (a.jumpTimer > 0 || b.jumpTimer > 0) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const minD = CHASSIS_CATALOG[a.chassisId].radius + CHASSIS_CATALOG[b.chassisId].radius + 2;
        if (d < minD && d > 1e-4) {
          const push = (minD - d) * 0.5;
          a.x -= (dx / d) * push;
          a.y -= (dy / d) * push;
          b.x += (dx / d) * push;
          b.y += (dy / d) * push;
        }
      }
    }

    // 4. Update Projectiles
    for (let i = s.projectiles.length - 1; i >= 0; i--) {
      const p = s.projectiles[i];
      p.life -= dt;
      if (p.life <= 0) {
        s.projectiles.splice(i, 1);
        continue;
      }

      if (p.kind === 'missile') {
        const target =
          s.mechs.find((m) => m.id === p.targetId && m.alive) ||
          s.mechs.find((m) => m.team !== p.team && m.alive);
        if (target) {
          const desired = Math.atan2(target.y - p.y, target.x - p.x);
          const diff = normAngle(desired - p.angle);
          const maxT = p.turnRate * dt;
          p.angle = normAngle(p.angle + Math.max(-maxT, Math.min(maxT, diff)));
          p.vx = Math.cos(p.angle) * p.speed;
          p.vy = Math.sin(p.angle) * p.speed;
        }
        if (this.emitVfx && p.trail) {
          p.trail.push({ x: p.x, y: p.y });
          if (p.trail.length > 14) p.trail.shift();
        }
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.x < 6 || p.x > s.arena.width - 6 || p.y < 6 || p.y > s.arena.height - 6) {
        this.spawnParticles(p.x, p.y, 4, 'muted', 60, 0.22);
        s.projectiles.splice(i, 1);
        continue;
      }

      let blocked = false;
      for (const ob of s.arena.obstacles) {
        if (p.x >= ob.x && p.x <= ob.x + ob.w && p.y >= ob.y && p.y <= ob.y + ob.h) {
          blocked = true;
          break;
        }
      }
      if (blocked) {
        this.spawnParticles(p.x, p.y, p.kind === 'mg' ? 4 : 9, 'warning', 95, 0.28);
        s.projectiles.splice(i, 1);
        continue;
      }

      let hitMech: MechRuntimeState | null = null;
      for (const m of s.mechs) {
        if (!m.alive || m.team === p.team) continue;
        // Airborne mechs dodge flat non-homing shots briefly
        if (m.jumpTimer > 0 && p.kind !== 'missile') continue;
        const r = CHASSIS_CATALOG[m.chassisId].radius;
        if (dist2D(p.x, p.y, m.x, m.y) <= r + p.radius) {
          hitMech = m;
          break;
        }
      }

      if (hitMech) {
        hitMech.hp = Math.max(0, hitMech.hp - p.dmg);
        hitMech.stats.dmgTaken += p.dmg;
        const owner = s.mechs.find((m) => m.id === p.ownerId);
        if (owner) {
          owner.stats.hits += 1;
          owner.stats.dmgDealt += p.dmg;
        }
        if (this.emitVfx) {
          s.popups.push({
            x: hitMech.x + (this.rng.next() - 0.5) * 14,
            y: hitMech.y - CHASSIS_CATALOG[hitMech.chassisId].radius - 6,
            text: `-${p.dmg}`,
            life: 0.65,
            maxLife: 0.65,
            colorKey: p.team === 'player' ? 'warning' : 'enemy'
          });
        }
        this.spawnParticles(
          p.x,
          p.y,
          p.kind === 'mg' || p.kind === 'shotgun' ? 5 : 13,
          p.kind === 'plasma' ? 'plasma' : 'warning',
          120,
          0.32
        );
        if (hitMech.hp <= 0) {
          hitMech.alive = false;
          this.spawnParticles(hitMech.x, hitMech.y, 26, 'enemy', 175, 0.65);
        }
        s.projectiles.splice(i, 1);
      }
    }

    // 5. Update VFX
    if (this.emitVfx) {
      for (let i = s.particles.length - 1; i >= 0; i--) {
        const pt = s.particles[i];
        pt.life -= dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= 0.94;
        pt.vy *= 0.94;
        if (pt.life <= 0) s.particles.splice(i, 1);
      }
      for (let i = s.popups.length - 1; i >= 0; i--) {
        const pop = s.popups[i];
        pop.life -= dt;
        pop.y -= 24 * dt;
        if (pop.life <= 0) s.popups.splice(i, 1);
      }
    }

    // 6. Victory Check
    const pAlive = s.mechs.filter((m) => m.team === 'player' && m.alive).length;
    const eAlive = s.mechs.filter((m) => m.team === 'enemy' && m.alive).length;
    if (eAlive === 0) s.winner = 'player';
    else if (pAlive === 0) s.winner = 'enemy';
    else if (s.time >= s.maxTime) {
      const pSum = s.mechs.filter((m) => m.team === 'player').reduce((acc, m) => acc + m.hp / m.maxHp, 0);
      const eSum = s.mechs.filter((m) => m.team === 'enemy').reduce((acc, m) => acc + m.hp / m.maxHp, 0);
      s.winner = pSum >= eSum ? 'player' : 'enemy';
    }
  }

  private handleWeaponFiring(m: MechRuntimeState, enemy: MechRuntimeState | null): void {
    const ch = CHASSIS_CATALOG[m.chassisId];
    const s = this.state;

    // Pulse MG (always available as standard fallback, strongest when primary === 'mg')
    if (m.intent.fireMG && m.mgCd <= 0) {
      const spec = PRIMARY_WEAPONS.mg;
      const dmg = m.primaryWeapon === 'mg' ? spec.dmg : Math.round(spec.dmg * 0.78);
      m.mgCd = spec.cd;
      m.heat = Math.min(100, m.heat + spec.heat);
      if (m.heat >= 100) m.overheated = true;
      const a = m.angle + ((this.rng.next() - 0.5) * spec.spread) / ch.stability;
      s.projectiles.push({
        id: s.nextProjId++,
        kind: 'mg',
        team: m.team,
        ownerId: m.id,
        x: m.x + Math.cos(m.angle) * (ch.radius + 6),
        y: m.y + Math.sin(m.angle) * (ch.radius + 6),
        vx: Math.cos(a) * spec.speed,
        vy: Math.sin(a) * spec.speed,
        speed: spec.speed,
        angle: a,
        turnRate: 0,
        dmg,
        radius: 3.5,
        life: 1.45,
        targetId: null
      });
      m.stats.shots += 1;
    }

    // Shotgun (strongest when primary === 'shotgun', or lighter tactical burst otherwise)
    if (m.intent.fireShotgun && m.shotgunCd <= 0) {
      const spec = PRIMARY_WEAPONS.shotgun;
      const dmg = m.primaryWeapon === 'shotgun' ? spec.dmg : Math.round(spec.dmg * 0.75);
      m.shotgunCd = spec.cd;
      m.heat = Math.min(100, m.heat + spec.heat);
      if (m.heat >= 100) m.overheated = true;
      for (let k = 0; k < spec.pellets; k++) {
        const frac = (k / (spec.pellets - 1) - 0.5) * spec.spread;
        const jitter = (this.rng.next() - 0.5) * 0.04;
        const a = m.angle + frac + jitter;
        s.projectiles.push({
          id: s.nextProjId++,
          kind: 'shotgun',
          team: m.team,
          ownerId: m.id,
          x: m.x + Math.cos(m.angle) * (ch.radius + 5),
          y: m.y + Math.sin(m.angle) * (ch.radius + 5),
          vx: Math.cos(a) * spec.speed,
          vy: Math.sin(a) * spec.speed,
          speed: spec.speed,
          angle: a,
          turnRate: 0,
          dmg,
          radius: 3,
          life: 0.42, // Short-range punch
          targetId: null
        });
        m.stats.shots += 1;
      }
    }

    // Heavy Plasma
    if (m.intent.firePlasma && m.plasmaCd <= 0) {
      const spec = PRIMARY_WEAPONS.plasma;
      const dmg = m.primaryWeapon === 'plasma' ? spec.dmg : Math.round(spec.dmg * 0.8);
      m.plasmaCd = spec.cd;
      m.heat = Math.min(100, m.heat + spec.heat);
      if (m.heat >= 100) m.overheated = true;
      const a = m.angle + ((this.rng.next() - 0.5) * spec.spread) / ch.stability;
      s.projectiles.push({
        id: s.nextProjId++,
        kind: 'plasma',
        team: m.team,
        ownerId: m.id,
        x: m.x + Math.cos(m.angle) * (ch.radius + 7),
        y: m.y + Math.sin(m.angle) * (ch.radius + 7),
        vx: Math.cos(a) * spec.speed,
        vy: Math.sin(a) * spec.speed,
        speed: spec.speed,
        angle: a,
        turnRate: 0,
        dmg,
        radius: 6.5,
        life: 1.9,
        targetId: null
      });
      m.stats.shots += 1;
    }

    // Homing Missile (requires secondary missile ammo > 0)
    if (m.intent.fireMissile && m.missileCd <= 0 && m.missiles > 0 && m.secondaryWeapon !== 'none') {
      const spec = SECONDARY_WEAPONS[m.secondaryWeapon];
      const count = Math.min(spec.salvo, m.missiles);
      m.missiles -= count;
      m.missileCd = spec.cd;
      m.heat = Math.min(100, m.heat + spec.heat);
      if (m.heat >= 100) m.overheated = true;

      for (let i = 0; i < count; i++) {
        const sideSign = count === 1 ? 0 : i === 0 ? -1 : 1;
        const launchAngle = normAngle(m.angle + sideSign * 0.36);
        s.projectiles.push({
          id: s.nextProjId++,
          kind: 'missile',
          team: m.team,
          ownerId: m.id,
          x: m.x + Math.cos(launchAngle) * (ch.radius + 5),
          y: m.y + Math.sin(launchAngle) * (ch.radius + 5),
          vx: Math.cos(launchAngle) * spec.speed,
          vy: Math.sin(launchAngle) * spec.speed,
          speed: spec.speed,
          angle: launchAngle,
          turnRate: spec.turnRate,
          dmg: spec.dmg,
          radius: 5,
          life: 3.1,
          targetId: enemy ? enemy.id : null,
          trail: this.emitVfx ? [] : undefined
        });
        m.stats.shots += 1;
      }
    }
  }

  public getResult(): BattleResult {
    const s = this.state;
    const players = s.mechs.filter((m) => m.team === 'player');
    const enemies = s.mechs.filter((m) => m.team === 'enemy');
    const avg = (list: MechRuntimeState[]) =>
      list.length ? list.reduce((acc, m) => acc + m.hp / m.maxHp, 0) / list.length : 0;

    return {
      winner: s.winner ?? 'player',
      duration: s.time,
      ticks: s.tickCount,
      playerSurvivors: players.filter((m) => m.alive).length,
      enemySurvivors: enemies.filter((m) => m.alive).length,
      playerAvgHpRatio: avg(players),
      enemyAvgHpRatio: avg(enemies),
      mechSummaries: s.mechs.map((m) => ({
        id: m.id,
        team: m.team,
        alive: m.alive,
        hpRatio: m.hp / m.maxHp,
        dmgDealt: m.stats.dmgDealt,
        accuracy: m.stats.shots > 0 ? m.stats.hits / m.stats.shots : 0
      }))
    };
  }
}

/**
 * Headless ultra-fast deterministic battle resolver for Grand Strategy auto-resolve
 * and automated Vitest balancing suites (typically finishes in < 5ms).
 */
export function autoResolveBattle(
  arena: ArenaDef,
  playerUnits: MechSpawnConfig[],
  enemyUnits: MechSpawnConfig[],
  seed = 1337
): BattleResult {
  const sim = new BattleSimulation(arena, playerUnits, enemyUnits, seed, { emitVfx: false });
  while (!sim.state.winner) {
    sim.step(FIXED_PHYSICS_DT);
  }
  return sim.getResult();
}
