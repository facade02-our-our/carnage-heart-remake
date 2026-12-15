import { createEmptyIntent, evaluateChipProgram, selectTargetForMech } from '../chips/vm.ts';
import { SeededRandom } from '../prng.ts';
import type {
  ArenaDef,
  ArmorTypeId,
  AuxModuleId,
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
import {
  ARMOR_TYPES,
  AUX_MODULES,
  CHASSIS_CATALOG,
  PRIMARY_WEAPONS,
  SECONDARY_WEAPONS,
  computeEffectiveChassisStats
} from './chassis.ts';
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
  auxModule?: AuxModuleId;
  armorType?: ArmorTypeId;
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
  private smokeAccum = 0;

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
      beams: [],
      slashes: [],
      shockwaves: [],
      killFeed: [],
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
    const auxModule: AuxModuleId = cfg.auxModule ?? 'none';
    const armorType: ArmorTypeId = cfg.armorType ?? 'standard';
    const eff = computeEffectiveChassisStats(cfg.chassisId, auxModule, armorType);
    const sec = SECONDARY_WEAPONS[cfg.secondaryWeapon];
    const maxHp = Math.round(eff.hp * (cfg.hpScale ?? 1));
    const startHp = Math.max(1, Math.round(maxHp * (cfg.hpRatio ?? 1)));

    return {
      id: cfg.id,
      name: cfg.name,
      team: cfg.team,
      slotIndex,
      chassisId: cfg.chassisId,
      primaryWeapon: cfg.primaryWeapon,
      secondaryWeapon: cfg.secondaryWeapon,
      auxModule,
      armorType,
      x,
      y,
      vx: 0,
      vy: 0,
      angle,
      hp: startHp,
      maxHp,
      heat: 0,
      overheated: false,
      en: eff.enMax,
      enMax: eff.enMax,
      shield: eff.shieldMax,
      shieldMax: eff.shieldMax,
      shieldActive: false,
      ecmTimer: 0,
      ecmCd: 0,
      empDebuffTimer: 0,
      hitFlashTimer: 0,
      muzzleFlashTimer: 0,
      muzzleFlashKind: null,
      missiles: sec.ammo,
      mgCd: 0,
      missileCd: 0,
      plasmaCd: 0,
      shotgunCd: 0,
      laserCd: 0,
      bladeCd: 0,
      empCd: 0,
      mortarCd: 0,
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

  private pushKillFeed(text: string, colorKey: string): void {
    if (!this.emitVfx) return;
    this.state.killFeed.unshift({ time: this.state.time, text, colorKey });
    if (this.state.killFeed.length > 5) this.state.killFeed.length = 5;
  }

  private spawnParticles(
    x: number,
    y: number,
    count: number,
    colorKey: string,
    speed = 110,
    life = 0.4,
    z = 16,
    vz = 26
  ): void {
    if (!this.emitVfx) return;
    for (let i = 0; i < count; i++) {
      const a = this.rng.next() * Math.PI * 2;
      const sp = speed * (0.35 + this.rng.next() * 0.75);
      this.state.particles.push({
        x,
        y,
        z,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        vz: vz * (0.5 + this.rng.next()),
        life: life * (0.6 + this.rng.next() * 0.6),
        maxLife: life,
        size: 2 + this.rng.next() * 2.5,
        colorKey
      });
    }
  }

  private applyDamageToMech(
    target: MechRuntimeState,
    rawDmg: number,
    attacker: MechRuntimeState | null,
    opts?: { shieldBreakMult?: number; isSplash?: boolean; empHeat?: number; hitColor?: string }
  ): void {
    if (!target.alive) return;
    const arm = ARMOR_TYPES[target.armorType] || ARMOR_TYPES.standard;
    let dmg = opts?.isSplash ? Math.max(1, Math.round(rawDmg * arm.splashResist)) : Math.max(1, Math.round(rawDmg));
    let shielded = false;

    if (target.shieldActive && target.shield > 0) {
      shielded = true;
      const breakMult = opts?.shieldBreakMult ?? 1.0;
      const desiredAbsorb = dmg * 0.8;
      const shieldCost = desiredAbsorb * breakMult;
      if (target.shield >= shieldCost) {
        target.shield -= shieldCost;
        dmg = Math.max(1, Math.round(dmg * 0.2));
      } else {
        const coveredRatio = target.shield / Math.max(1, shieldCost);
        target.shield = 0;
        target.shieldActive = false;
        dmg = Math.max(1, Math.round(dmg * (1 - 0.8 * coveredRatio)));
        if (this.emitVfx) {
          this.state.shockwaves.push({
            x: target.x,
            y: target.y,
            z: 18,
            maxRadius: 42,
            colorKey: 'plasma',
            life: 0.34,
            maxLife: 0.34
          });
          this.pushKillFeed(`${target.name} 護盾擊破！`, 'plasma');
        }
      }
    }

    target.hp = Math.max(0, target.hp - dmg);
    target.hitFlashTimer = 0.14;
    target.stats.dmgTaken += dmg;

    if (attacker) {
      attacker.stats.hits += 1;
      attacker.stats.dmgDealt += dmg;
    }

    // Apply EMP thermal spike & FCS jamming if applicable
    if (opts?.empHeat && opts.empHeat > 0) {
      const addedHeat = Math.round(opts.empHeat * arm.empResist);
      const wasOver = target.overheated;
      target.heat = Math.min(100, target.heat + addedHeat);
      target.empDebuffTimer = Math.max(target.empDebuffTimer, 2.4);
      if (target.heat >= 100) {
        target.overheated = true;
        target.shieldActive = false;
        if (!wasOver) this.pushKillFeed(`⚡ ${target.name} 遭 EMP 過熱當機！`, 'emp');
      }
      if (this.emitVfx) {
        this.state.popups.push({
          x: target.x,
          y: target.y - CHASSIS_CATALOG[target.chassisId].radius - 18,
          text: `EMP +${addedHeat}熱`,
          life: 0.8,
          maxLife: 0.8,
          colorKey: 'emp'
        });
      }
    }

    if (this.emitVfx) {
      this.state.popups.push({
        x: target.x + (this.rng.next() - 0.5) * 14,
        y: target.y - CHASSIS_CATALOG[target.chassisId].radius - 6,
        text: shielded ? `盾-${dmg}` : `-${dmg}`,
        life: 0.65,
        maxLife: 0.65,
        colorKey: shielded ? 'plasma' : opts?.hitColor || (attacker?.team === 'player' ? 'warning' : 'enemy')
      });
    }

    if (target.hp <= 0) {
      target.alive = false;
      target.shieldActive = false;
      this.spawnParticles(target.x, target.y, 28, 'enemy', 180, 0.7, 16, 55);
      this.spawnParticles(target.x, target.y, 12, 'warning', 140, 0.55, 18, 45);
      if (this.emitVfx) {
        this.state.shockwaves.push({
          x: target.x,
          y: target.y,
          z: 14,
          maxRadius: 56,
          colorKey: 'warning',
          life: 0.42,
          maxLife: 0.42
        });
      }
      this.pushKillFeed(
        `${attacker ? attacker.name : '戰場'} 擊毀 ${target.name}`,
        target.team === 'enemy' ? 'success' : 'enemy'
      );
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

    // 2a. Pre-pass: apply shield mode toggles simultaneously before any hitscan/weapon fires
    for (const m of s.mechs) {
      if (!m.alive) continue;
      if (m.auxModule === 'shield' && m.shieldMax > 0) {
        if (m.intent.shieldMode === 'on' && !m.overheated && m.shield > 8 && m.en > 6) {
          m.shieldActive = true;
        } else if (m.intent.shieldMode === 'off') {
          m.shieldActive = false;
        }
      } else {
        m.shieldActive = false;
      }
    }

    // 2. Update Mechs
    for (const m of s.mechs) {
      if (!m.alive) continue;
      const ch = CHASSIS_CATALOG[m.chassisId];
      const aux = AUX_MODULES[m.auxModule] || AUX_MODULES.none;
      const eff = computeEffectiveChassisStats(m.chassisId, m.auxModule, m.armorType);

      m.mgCd = Math.max(0, m.mgCd - dt);
      m.missileCd = Math.max(0, m.missileCd - dt);
      m.plasmaCd = Math.max(0, m.plasmaCd - dt);
      m.shotgunCd = Math.max(0, m.shotgunCd - dt);
      m.laserCd = Math.max(0, m.laserCd - dt);
      m.bladeCd = Math.max(0, m.bladeCd - dt);
      m.empCd = Math.max(0, m.empCd - dt);
      m.mortarCd = Math.max(0, m.mortarCd - dt);
      m.dashCd = Math.max(0, m.dashCd - dt);
      m.jumpCd = Math.max(0, m.jumpCd - dt);
      m.ecmCd = Math.max(0, m.ecmCd - dt);
      m.ecmTimer = Math.max(0, m.ecmTimer - dt);
      m.empDebuffTimer = Math.max(0, m.empDebuffTimer - dt);
      m.hitFlashTimer = Math.max(0, m.hitFlashTimer - dt);
      m.muzzleFlashTimer = Math.max(0, m.muzzleFlashTimer - dt);

      // Energy Shield drain & recharge
      if (m.auxModule === 'shield' && m.shieldMax > 0) {
        if (m.shieldActive) {
          m.en = Math.max(0, m.en - aux.shieldDrainPerSec * dt);
          if (m.en <= 1 || m.shield <= 0 || m.overheated) {
            m.shieldActive = false;
          }
        } else {
          m.shield = Math.min(m.shieldMax, m.shield + aux.shieldRegenPerSec * dt);
        }
      }

      // ECM Jammer activation (requires auxModule === 'ecm')
      if (
        m.intent.activateEcm &&
        m.auxModule === 'ecm' &&
        m.ecmCd <= 0 &&
        m.ecmTimer <= 0 &&
        m.en >= aux.ecmEnCost &&
        !m.overheated
      ) {
        m.en -= aux.ecmEnCost;
        m.ecmTimer = aux.ecmDuration;
        m.ecmCd = aux.ecmCooldown;
        if (this.emitVfx) {
          s.shockwaves.push({
            x: m.x,
            y: m.y,
            z: 20,
            maxRadius: 125,
            colorKey: 'emp',
            life: 0.48,
            maxLife: 0.48
          });
        }
      }

      // EN Regen (reduced while shield active)
      const enRegenRate = m.shieldActive ? eff.enRegen * 0.35 : eff.enRegen;
      m.en = Math.min(m.enMax, m.en + enRegenRate * dt);

      // Thermal dissipation
      let coolMult = 1.0;
      if (m.overheated) coolMult = 1.25;
      else if (m.intent.coolVent) coolMult = 2.2;
      m.heat = Math.max(0, m.heat - eff.heatCool * coolMult * dt);
      if (m.overheated && m.heat <= 35) m.overheated = false;

      // Turn toward target
      const { enemy } = selectTargetForMech(m, s.mechs);
      if (m.intent.turnMode === 'aim' && enemy) {
        const diff = normAngle(Math.atan2(enemy.y - m.y, enemy.x - m.x) - m.angle);
        const maxT = eff.turnRate * dt;
        m.angle = normAngle(m.angle + Math.max(-maxT, Math.min(maxT, diff)));
      } else if (m.intent.turnMode === 'away' && enemy) {
        const diff = normAngle(Math.atan2(m.y - enemy.y, m.x - enemy.x) - m.angle);
        const maxT = eff.turnRate * dt;
        m.angle = normAngle(m.angle + Math.max(-maxT, Math.min(maxT, diff)));
      } else if (m.intent.turnMode === 'left') {
        m.angle = normAngle(m.angle - eff.turnRate * dt);
      } else if (m.intent.turnMode === 'right') {
        m.angle = normAngle(m.angle + eff.turnRate * dt);
      }

      // Jump Jet trigger (bipedal chassis only; vaults low cover & dodges low projectiles)
      if (m.intent.jumpDir && ch.canJump && m.jumpCd <= 0 && m.dashTimer <= 0 && m.en >= 45 && !m.overheated) {
        const offsets = { fwd: 0, right: Math.PI / 2, back: Math.PI, left: -Math.PI / 2 };
        const jAngle = m.angle + offsets[m.intent.jumpDir];
        m.en -= 45;
        m.heat = Math.min(100, m.heat + 10);
        m.jumpCd = 2.2;
        m.jumpTimer = 0.44;
        m.jumpVx = Math.cos(jAngle) * (eff.speed * 1.9);
        m.jumpVy = Math.sin(jAngle) * (eff.speed * 1.9);
        this.spawnParticles(m.x, m.y, 12, 'accent', 140, 0.35, 8, 22);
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
        this.spawnParticles(m.x, m.y, 10, 'player', 130, 0.3, 12, 16);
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
          const sp = eff.speed * moveScale * speedBoost * (m.intent.moveFwd < 0 ? 0.85 : 1.0);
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

      // Mortar shell detonates on arrival (life <= 0) with high-arc splash damage!
      if (p.kind === 'mortar') {
        if (this.emitVfx && p.trail) {
          p.trail.push({ x: p.x, y: p.y });
          if (p.trail.length > 16) p.trail.shift();
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.life <= 0) {
          const blastR = p.blastRadius ?? 60;
          const owner = s.mechs.find((m) => m.id === p.ownerId) ?? null;
          for (const m of s.mechs) {
            if (!m.alive || m.team === p.team) continue;
            const d = dist2D(p.x, p.y, m.x, m.y);
            if (d <= blastR + CHASSIS_CATALOG[m.chassisId].radius) {
              const falloff = Math.max(0.45, 1 - (d / (blastR + 24)) * 0.55);
              this.applyDamageToMech(m, p.dmg * falloff, owner, { isSplash: true, hitColor: 'warning' });
            }
          }
          this.spawnParticles(p.x, p.y, 18, 'warning', 155, 0.48, 8, 52);
          if (this.emitVfx) {
            s.shockwaves.push({
              x: p.x,
              y: p.y,
              z: 6,
              maxRadius: blastR,
              colorKey: 'warning',
              life: 0.36,
              maxLife: 0.36
            });
          }
          s.projectiles.splice(i, 1);
        }
        continue;
      }

      if (p.life <= 0) {
        s.projectiles.splice(i, 1);
        continue;
      }

      if (p.kind === 'missile' || p.kind === 'emp') {
        const target =
          s.mechs.find((m) => m.id === p.targetId && m.alive) ||
          s.mechs.find((m) => m.team !== p.team && m.alive);
        // Enemy ECM Jammer disrupts homing lock!
        const jammed = target ? target.ecmTimer > 0 : false;
        if (target && !jammed) {
          const desired = Math.atan2(target.y - p.y, target.x - p.x);
          const diff = normAngle(desired - p.angle);
          const maxT = p.turnRate * dt;
          p.angle = normAngle(p.angle + Math.max(-maxT, Math.min(maxT, diff)));
          p.vx = Math.cos(p.angle) * p.speed;
          p.vy = Math.sin(p.angle) * p.speed;
        } else if (jammed) {
          p.angle = normAngle(p.angle + Math.sin(s.time * 18 + p.id) * 1.4 * dt);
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
        this.spawnParticles(p.x, p.y, p.kind === 'mg' ? 4 : 9, p.kind === 'emp' ? 'emp' : 'warning', 95, 0.28);
        s.projectiles.splice(i, 1);
        continue;
      }

      let hitMech: MechRuntimeState | null = null;
      for (const m of s.mechs) {
        if (!m.alive || m.team === p.team) continue;
        // Airborne mechs dodge flat non-homing shots briefly
        if (m.jumpTimer > 0 && p.kind !== 'missile' && p.kind !== 'emp') continue;
        const r = CHASSIS_CATALOG[m.chassisId].radius;
        if (dist2D(p.x, p.y, m.x, m.y) <= r + p.radius) {
          hitMech = m;
          break;
        }
      }

      if (hitMech) {
        const owner = s.mechs.find((m) => m.id === p.ownerId) ?? null;
        this.applyDamageToMech(hitMech, p.dmg, owner, {
          empHeat: p.empHeat,
          hitColor: p.kind === 'emp' ? 'emp' : p.kind === 'plasma' ? 'plasma' : undefined
        });
        this.spawnParticles(
          p.x,
          p.y,
          p.kind === 'mg' || p.kind === 'shotgun' ? 5 : 13,
          p.kind === 'emp' ? 'emp' : p.kind === 'plasma' ? 'plasma' : 'warning',
          120,
          0.32
        );
        if (p.kind === 'emp' && this.emitVfx) {
          s.shockwaves.push({
            x: p.x,
            y: p.y,
            z: 16,
            maxRadius: 46,
            colorKey: 'emp',
            life: 0.34,
            maxLife: 0.34
          });
        }
        s.projectiles.splice(i, 1);
      }
    }

    // 5. Update VFX (zero RNG usage in ambient smoke to preserve strict determinism)
    if (this.emitVfx) {
      this.smokeAccum += dt;
      if (this.smokeAccum >= 0.14) {
        this.smokeAccum -= 0.14;
        for (const m of s.mechs) {
          if (!m.alive) {
            const ang = (s.time * 3.1 + m.slotIndex * 2.1) % (Math.PI * 2);
            s.particles.push({
              x: m.x + Math.cos(ang) * 5,
              y: m.y + Math.sin(ang) * 5,
              z: 8,
              vx: Math.cos(ang) * 10,
              vy: Math.sin(ang) * 10,
              vz: 30,
              life: 0.85,
              maxLife: 0.85,
              size: 4.2,
              colorKey: 'smoke'
            });
          } else if (m.hp / m.maxHp < 0.35 || m.overheated) {
            const ang = (s.time * 4.7 + m.slotIndex) % (Math.PI * 2);
            s.particles.push({
              x: m.x + Math.cos(ang) * 4,
              y: m.y + Math.sin(ang) * 4,
              z: 18,
              vx: Math.cos(ang) * 14,
              vy: Math.sin(ang) * 14,
              vz: 26,
              life: 0.55,
              maxLife: 0.55,
              size: 3.2,
              colorKey: m.overheated ? 'warning' : 'smoke'
            });
          }
        }
      }

      for (let i = s.particles.length - 1; i >= 0; i--) {
        const pt = s.particles[i];
        pt.life -= dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        if (pt.z !== undefined && pt.vz !== undefined) pt.z += pt.vz * dt;
        pt.vx *= 0.94;
        pt.vy *= 0.94;
        if (pt.life <= 0) s.particles.splice(i, 1);
      }
      if (s.particles.length > 260) {
        s.particles.splice(0, s.particles.length - 260);
      }
      for (let i = s.popups.length - 1; i >= 0; i--) {
        const pop = s.popups[i];
        pop.life -= dt;
        pop.y -= 24 * dt;
        if (pop.life <= 0) s.popups.splice(i, 1);
      }
      for (let i = s.beams.length - 1; i >= 0; i--) {
        s.beams[i].life -= dt;
        if (s.beams[i].life <= 0) s.beams.splice(i, 1);
      }
      for (let i = s.slashes.length - 1; i >= 0; i--) {
        s.slashes[i].life -= dt;
        if (s.slashes[i].life <= 0) s.slashes.splice(i, 1);
      }
      for (let i = s.shockwaves.length - 1; i >= 0; i--) {
        s.shockwaves[i].life -= dt;
        if (s.shockwaves[i].life <= 0) s.shockwaves.splice(i, 1);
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

  private getSpreadFactor(m: MechRuntimeState, enemy: MechRuntimeState | null): number {
    const ch = CHASSIS_CATALOG[m.chassisId];
    let factor = 1 / ch.stability;
    if (m.empDebuffTimer > 0) factor *= 2.3;
    if (enemy && enemy.ecmTimer > 0) factor *= 2.2;
    return factor;
  }

  private handleWeaponFiring(m: MechRuntimeState, enemy: MechRuntimeState | null): void {
    const ch = CHASSIS_CATALOG[m.chassisId];
    const s = this.state;
    const spreadFactor = this.getSpreadFactor(m, enemy);

    // Pulse MG (always available as standard fallback, strongest when primary === 'mg')
    if (m.intent.fireMG && m.mgCd <= 0) {
      const spec = PRIMARY_WEAPONS.mg;
      const dmg = m.primaryWeapon === 'mg' ? spec.dmg : Math.round(spec.dmg * 0.78);
      m.mgCd = spec.cd;
      m.heat = Math.min(100, m.heat + spec.heat);
      if (m.heat >= 100) m.overheated = true;
      m.muzzleFlashTimer = 0.08;
      m.muzzleFlashKind = 'mg';
      const a = m.angle + (this.rng.next() - 0.5) * spec.spread * spreadFactor;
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
      m.muzzleFlashTimer = 0.11;
      m.muzzleFlashKind = 'shotgun';
      for (let k = 0; k < spec.pellets; k++) {
        const frac = (k / (spec.pellets - 1) - 0.5) * spec.spread;
        const jitter = (this.rng.next() - 0.5) * 0.04 * spreadFactor;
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
      m.muzzleFlashTimer = 0.13;
      m.muzzleFlashKind = 'plasma';
      const a = m.angle + (this.rng.next() - 0.5) * spec.spread * spreadFactor;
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

    // Sniper Laser (instant raycast beam — strongest when primary === 'laser')
    if (m.intent.fireLaser && m.laserCd <= 0) {
      const spec = PRIMARY_WEAPONS.laser;
      const dmg = m.primaryWeapon === 'laser' ? spec.dmg : Math.round(spec.dmg * 0.72);
      const maxRange = spec.range ?? 540;
      m.laserCd = spec.cd;
      m.heat = Math.min(100, m.heat + spec.heat);
      if (m.heat >= 100) m.overheated = true;
      m.muzzleFlashTimer = 0.16;
      m.muzzleFlashKind = 'laser';
      m.stats.shots += 1;

      const a = m.angle + (this.rng.next() - 0.5) * spec.spread * spreadFactor;
      const startX = m.x + Math.cos(m.angle) * (ch.radius + 8);
      const startY = m.y + Math.sin(m.angle) * (ch.radius + 8);
      const stepDist = 6;
      let endX = startX;
      let endY = startY;
      let hitTarget: MechRuntimeState | null = null;

      for (let d = stepDist; d <= maxRange; d += stepDist) {
        const px = startX + Math.cos(a) * d;
        const py = startY + Math.sin(a) * d;
        if (px < 6 || px > s.arena.width - 6 || py < 6 || py > s.arena.height - 6) {
          endX = px;
          endY = py;
          break;
        }
        let wallHit = false;
        for (const ob of s.arena.obstacles) {
          if (px >= ob.x && px <= ob.x + ob.w && py >= ob.y && py <= ob.y + ob.h) {
            wallHit = true;
            break;
          }
        }
        if (wallHit) {
          endX = px;
          endY = py;
          this.spawnParticles(px, py, 7, 'laser', 110, 0.28);
          break;
        }
        for (const cand of s.mechs) {
          if (!cand.alive || cand.team === m.team) continue;
          const r = CHASSIS_CATALOG[cand.chassisId].radius + 3;
          if (dist2D(px, py, cand.x, cand.y) <= r) {
            hitTarget = cand;
            endX = px;
            endY = py;
            break;
          }
        }
        if (hitTarget) break;
        endX = px;
        endY = py;
      }

      if (hitTarget) {
        this.applyDamageToMech(hitTarget, dmg, m, { hitColor: 'laser' });
        this.spawnParticles(endX, endY, 12, 'laser', 145, 0.34);
      }

      if (this.emitVfx) {
        s.beams.push({
          x1: startX,
          y1: startY,
          x2: endX,
          y2: endY,
          z: 17,
          colorKey: m.team === 'player' ? 'laser' : 'enemy',
          width: m.primaryWeapon === 'laser' ? 4.4 : 2.8,
          life: 0.24,
          maxLife: 0.24
        });
      }
    }

    // Beam Blade Melee Slash (close-range shield-breaking crescent arc!)
    if (m.intent.meleeSlash && m.bladeCd <= 0 && m.en >= (PRIMARY_WEAPONS.blade.enCost ?? 14)) {
      const spec = PRIMARY_WEAPONS.blade;
      const dmg = m.primaryWeapon === 'blade' ? spec.dmg : Math.round(spec.dmg * 0.65);
      const reach = spec.range ?? 78;
      m.bladeCd = spec.cd;
      m.en -= spec.enCost ?? 14;
      m.heat = Math.min(100, m.heat + spec.heat);
      if (m.heat >= 100) m.overheated = true;
      m.muzzleFlashTimer = 0.16;
      m.muzzleFlashKind = 'blade';
      m.stats.shots += 1;

      if (this.emitVfx) {
        s.slashes.push({
          x: m.x,
          y: m.y,
          angle: m.angle,
          radius: reach,
          arc: 1.95,
          colorKey: m.team === 'player' ? 'blade' : 'enemy',
          life: 0.22,
          maxLife: 0.22
        });
      }

      for (const cand of s.mechs) {
        if (!cand.alive || cand.team === m.team) continue;
        const d = dist2D(m.x, m.y, cand.x, cand.y);
        if (d <= reach + CHASSIS_CATALOG[cand.chassisId].radius) {
          const rel = Math.abs(normAngle(Math.atan2(cand.y - m.y, cand.x - m.x) - m.angle));
          if (rel <= 1.05) {
            this.applyDamageToMech(cand, dmg, m, {
              shieldBreakMult: spec.shieldBreakMult ?? 1.85,
              hitColor: 'blade'
            });
            this.spawnParticles(cand.x, cand.y, 14, 'blade', 150, 0.36);
          }
        }
      }
    }

    // Homing Missile (requires secondary missile / heavy_missile and ammo > 0)
    if (
      m.intent.fireMissile &&
      m.missileCd <= 0 &&
      m.missiles > 0 &&
      (m.secondaryWeapon === 'missile' || m.secondaryWeapon === 'heavy_missile')
    ) {
      const spec = SECONDARY_WEAPONS[m.secondaryWeapon];
      const count = Math.min(spec.salvo, m.missiles);
      m.missiles -= count;
      m.missileCd = spec.cd;
      m.heat = Math.min(100, m.heat + spec.heat);
      if (m.heat >= 100) m.overheated = true;
      m.muzzleFlashTimer = 0.12;
      m.muzzleFlashKind = 'missile';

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
          maxLife: 3.1,
          targetId: enemy ? enemy.id : null,
          trail: this.emitVfx ? [] : undefined
        });
        m.stats.shots += 1;
      }
    }

    // EMP Pulse Pod (requires secondary === 'emp' and ammo > 0)
    if (m.intent.fireEmp && m.empCd <= 0 && m.missiles > 0 && m.secondaryWeapon === 'emp') {
      const spec = SECONDARY_WEAPONS.emp;
      m.missiles -= 1;
      m.empCd = spec.cd;
      m.heat = Math.min(100, m.heat + spec.heat);
      if (m.heat >= 100) m.overheated = true;
      m.muzzleFlashTimer = 0.14;
      m.muzzleFlashKind = 'emp';
      const launchAngle = m.angle;
      s.projectiles.push({
        id: s.nextProjId++,
        kind: 'emp',
        team: m.team,
        ownerId: m.id,
        x: m.x + Math.cos(launchAngle) * (ch.radius + 6),
        y: m.y + Math.sin(launchAngle) * (ch.radius + 6),
        vx: Math.cos(launchAngle) * spec.speed,
        vy: Math.sin(launchAngle) * spec.speed,
        speed: spec.speed,
        angle: launchAngle,
        turnRate: spec.turnRate,
        dmg: spec.dmg,
        radius: 6,
        life: 2.6,
        maxLife: 2.6,
        empHeat: spec.empHeat ?? 42,
        targetId: enemy ? enemy.id : null,
        trail: this.emitVfx ? [] : undefined
      });
      m.stats.shots += 1;
    }

    // Artillery Mortar (requires secondary === 'mortar' and ammo > 0; flies OVER all walls!)
    if (m.intent.fireMortar && m.mortarCd <= 0 && m.missiles > 0 && m.secondaryWeapon === 'mortar') {
      const spec = SECONDARY_WEAPONS.mortar;
      m.missiles -= 1;
      m.mortarCd = spec.cd;
      m.heat = Math.min(100, m.heat + spec.heat);
      if (m.heat >= 100) m.overheated = true;
      m.muzzleFlashTimer = 0.16;
      m.muzzleFlashKind = 'mortar';

      const tx = enemy
        ? enemy.x + enemy.vx * 0.25
        : Math.max(30, Math.min(s.arena.width - 30, m.x + Math.cos(m.angle) * 260));
      const ty = enemy
        ? enemy.y + enemy.vy * 0.25
        : Math.max(30, Math.min(s.arena.height - 30, m.y + Math.sin(m.angle) * 260));
      const clampedTx = Math.max(24, Math.min(s.arena.width - 24, tx));
      const clampedTy = Math.max(24, Math.min(s.arena.height - 24, ty));
      const d = Math.max(60, dist2D(m.x, m.y, clampedTx, clampedTy));
      const flightTime = Math.max(0.45, Math.min(2.1, d / spec.speed));
      const ang = Math.atan2(clampedTy - m.y, clampedTx - m.x);

      s.projectiles.push({
        id: s.nextProjId++,
        kind: 'mortar',
        team: m.team,
        ownerId: m.id,
        x: m.x,
        y: m.y,
        vx: (clampedTx - m.x) / flightTime,
        vy: (clampedTy - m.y) / flightTime,
        speed: d / flightTime,
        angle: ang,
        turnRate: 0,
        dmg: spec.dmg,
        radius: 6,
        life: flightTime,
        maxLife: flightTime,
        highAltitude: true,
        blastRadius: spec.blastRadius ?? 60,
        targetX: clampedTx,
        targetY: clampedTy,
        targetId: enemy ? enemy.id : null,
        trail: this.emitVfx ? [] : undefined
      });
      m.stats.shots += 1;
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
 * and automated test balancing suites (typically finishes in < 5ms).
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
