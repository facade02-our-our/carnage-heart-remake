const AI_TICK_DT = 0.1; // 10 Hz AI evaluation
const FIXED_PHYSICS_DT = 1 / 60; // 60 Hz deterministic physics

                                  
             
               
               
                       
                                 
                                     
                          
                          
                       
                   
                   
 

function resolveCircleRect(mech                  , rect              )       {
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
class BattleSimulation {
                  state             ;
                   rng              ;
                   emitVfx         ;
          smokeAccum = 0;

  constructor(
    arena          ,
    playerUnits                   ,
    enemyUnits                   ,
    seed = 1337,
    options                                          
  ) {
    this.rng = new SeededRandom(seed);
    this.emitVfx = options?.emitVfx ?? true;

    const mechs                     = [];
    playerUnits.slice(0, 3).forEach((cfg, idx) => {
      const sp = arena.playerSpawns[idx % arena.playerSpawns.length];
      mechs.push(this.buildMech(arena, cfg, idx, sp.x, sp.y, sp.angle));
    });
    enemyUnits.slice(0, 3).forEach((cfg, idx) => {
      const sp = arena.enemySpawns[idx % arena.enemySpawns.length];
      mechs.push(this.buildMech(arena, cfg, idx, sp.x, sp.y, sp.angle));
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
      mortarBlockedCount: 0,
      nextProjId: 1,
      time: 0,
      maxTime: options?.maxTime ?? 135,
      tickAccum: 0,
      tickCount: 0,
      winner: null
    };
  }

          buildMech(
    arena          ,
    cfg                 ,
    slotIndex        ,
    x        ,
    y        ,
    angle        
  )                   {
    const auxModule              = cfg.auxModule ?? 'none';
    const armorType              = cfg.armorType ?? 'standard';
    const eff = computeEffectiveChassisStats(cfg.chassisId, auxModule, armorType);
    const sec = SECONDARY_WEAPONS[cfg.secondaryWeapon];
    const maxHp = Math.round(eff.hp * (cfg.hpScale ?? 1));
    const startHp = Math.max(1, Math.round(maxHp * (cfg.hpRatio ?? 1)));
    const startZ = getTerrainHeight(arena, x, y) + (cfg.chassisId === 'hover' ? 4 : 0);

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
      z: startZ,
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
      inTerrainZone: null,
      terrainSpeedMult: 1.0,
      walkPhase: 0,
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

          pushKillFeed(text        , colorKey        )       {
    if (!this.emitVfx) return;
    this.state.killFeed.unshift({ time: this.state.time, text, colorKey });
    if (this.state.killFeed.length > 5) this.state.killFeed.length = 5;
  }

          spawnParticles(
    x        ,
    y        ,
    count        ,
    colorKey        ,
    speed = 110,
    life = 0.4,
    z         ,
    vz = 26
  )       {
    if (!this.emitVfx) return;
    const baseZ = z ?? getTerrainHeight(this.state.arena, x, y) + 14;
    for (let i = 0; i < count; i++) {
      const a = this.rng.next() * Math.PI * 2;
      const sp = speed * (0.35 + this.rng.next() * 0.75);
      this.state.particles.push({
        x,
        y,
        z: baseZ,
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

          computeClampedPitchRad(
    m                  ,
    enemy                         ,
    weaponForArc                 
  )         {
    if (!enemy) return 0;
    const rawDeg = getAimPitchDeg(m.x, m.y, m.z + 15, enemy.x, enemy.y, enemy.z + 15);
    const { minPitchDeg, maxPitchDeg } = getWeaponPitchLimits(m.chassisId, weaponForArc);
    const clamped = Math.max(minPitchDeg, Math.min(maxPitchDeg, rawDeg));
    return (clamped * Math.PI) / 180;
  }

          applyDamageToMech(
    target                  ,
    rawDmg        ,
    attacker                         ,
    opts                                                                                        
  )       {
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
            z: target.z + 18,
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
          z: target.z + 44,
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
        z: target.z + 38,
        text: shielded ? `盾-${dmg}` : `-${dmg}`,
        life: 0.65,
        maxLife: 0.65,
        colorKey: shielded ? 'plasma' : opts?.hitColor || (attacker?.team === 'player' ? 'warning' : 'enemy')
      });
    }

    if (target.hp <= 0) {
      target.alive = false;
      target.shieldActive = false;
      this.spawnParticles(target.x, target.y, 28, 'enemy', 180, 0.7, target.z + 16, 55);
      this.spawnParticles(target.x, target.y, 12, 'warning', 140, 0.55, target.z + 18, 45);
      if (this.emitVfx) {
        this.state.shockwaves.push({
          x: target.x,
          y: target.y,
          z: target.z + 14,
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
         step(dt        )       {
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

    // 2. Update Mechs (with true terrain elevation Z & slope speed physics)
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

      // ECM Jammer activation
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
            z: m.z + 20,
            maxRadius: 125,
            colorKey: 'emp',
            life: 0.48,
            maxLife: 0.48
          });
        }
      }

      // EN Regen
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

      // Jump Jet trigger (bipedal chassis only; vaults low cover & leaps onto hills)
      if (m.intent.jumpDir && ch.canJump && m.jumpCd <= 0 && m.dashTimer <= 0 && m.en >= 45 && !m.overheated) {
        const offsets = { fwd: 0, right: Math.PI / 2, back: Math.PI, left: -Math.PI / 2 };
        const jAngle = m.angle + offsets[m.intent.jumpDir];
        m.en -= 45;
        m.heat = Math.min(100, m.heat + 10);
        m.jumpCd = 2.2;
        m.jumpTimer = 0.44;
        m.jumpVx = Math.cos(jAngle) * (eff.speed * 1.9);
        m.jumpVy = Math.sin(jAngle) * (eff.speed * 1.9);
        this.spawnParticles(m.x, m.y, 12, 'accent', 140, 0.35, m.z + 8, 22);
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
        this.spawnParticles(m.x, m.y, 10, 'player', 130, 0.3, m.z + 12, 16);
      }

      // Velocity & Movement (V4: terrain slope + soft/muddy terrain drag per chassis!)
      const moveScale = m.overheated ? 0.65 : 1.0;
      const curGroundZ = getTerrainHeight(s.arena, m.x, m.y);
      const terrainZone = getTerrainZoneAt(s.arena, m.x, m.y);
      const terrainMult = m.jumpTimer > 0 ? 1.0 : getTerrainSpeedMult(s.arena, m.chassisId, m.x, m.y);
      m.inTerrainZone = terrainZone ? terrainZone.kind : null;
      m.terrainSpeedMult = terrainMult;

      if (m.jumpTimer > 0) {
        m.jumpTimer = Math.max(0, m.jumpTimer - dt);
        m.vx = m.jumpVx;
        m.vy = m.jumpVy;
      } else if (m.dashTimer > 0) {
        m.dashTimer = Math.max(0, m.dashTimer - dt);
        // Dash slightly resisted by deep mud unless hover
        const dashDrag = terrainZone && m.chassisId !== 'hover' ? 0.85 : 1.0;
        m.vx = m.dashVx * dashDrag;
        m.vy = m.dashVy * dashDrag;
      } else {
        const fx = Math.cos(m.angle) * m.intent.moveFwd;
        const fy = Math.sin(m.angle) * m.intent.moveFwd;
        const rx = -Math.sin(m.angle) * m.intent.strafe * ch.strafeMult;
        const ry = Math.cos(m.angle) * m.intent.strafe * ch.strafeMult;
        const dx = fx + rx;
        const dy = fy + ry;
        const mag = Math.hypot(dx, dy);
        if (mag > 0.001) {
          const ux = dx / mag;
          const uy = dy / mag;
          const aheadZ = getTerrainHeight(s.arena, m.x + ux * 16, m.y + uy * 16);
          const slope = (aheadZ - curGroundZ) / 16;
          let slopeFactor = 1.0;
          if (slope > 0.04) {
            slopeFactor = m.chassisId === 'hover' ? Math.max(0.95, 1 - slope * 0.12) : Math.max(0.84, 1 - slope * 0.45);
          } else if (slope < -0.04) {
            slopeFactor = Math.min(1.07, 1 - slope * 0.18);
          }
          const speedBoost = Math.min(1.25, mag);
          const sp =
            eff.speed *
            moveScale *
            slopeFactor *
            terrainMult *
            speedBoost *
            (m.intent.moveFwd < 0 ? 0.85 : 1.0);
          m.vx = ux * sp;
          m.vy = uy * sp;
        } else {
          m.vx *= 0.8;
          m.vy *= 0.8;
        }
      }

      const speedNow = Math.hypot(m.vx, m.vy);
      m.walkPhase = (m.walkPhase + speedNow * dt * 0.075) % (Math.PI * 200);
      if (this.emitVfx && terrainZone && m.jumpTimer <= 0 && speedNow > 25 && this.rng.next() < 0.22) {
        const pCol = terrainZone.kind === 'slush' ? 'player' : terrainZone.kind === 'ash' ? 'warning' : 'muted';
        this.spawnParticles(m.x, m.y, 1, pCol, 36, 0.34, curGroundZ + 3, 24);
      }

      m.x += m.vx * dt;
      m.y += m.vy * dt;

      // Arena wall bounds
      const pad = ch.radius + 10;
      m.x = Math.max(pad, Math.min(s.arena.width - pad, m.x));
      m.y = Math.max(pad, Math.min(s.arena.height - pad, m.y));

      // Obstacle collisions (skip low barriers while jumping, and allow walking under skybridges!)
      for (const ob of s.arena.obstacles) {
        if (ob.kind === 'skybridge') continue;
        if (m.jumpTimer > 0 && ob.low) continue;
        resolveCircleRect(m, ob);
      }

      // Sync true 3D mech altitude (terrain height + jump arc + hover float)
      const nextGroundZ = getTerrainHeight(s.arena, m.x, m.y);
      const jumpArcZ =
        m.jumpTimer > 0 ? Math.max(0, 4 * 52 * (1 - m.jumpTimer / 0.44) * (m.jumpTimer / 0.44)) : 0;
      const hoverZ = m.chassisId === 'hover' ? 5 : 0;
      m.z = nextGroundZ + jumpArcZ + hoverZ;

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

    // 4. Update Projectiles (Full 3D Z-ballistics, tall pillar mortar interception & skybridge clearance!)
    for (let i = s.projectiles.length - 1; i >= 0; i--) {
      const p = s.projectiles[i];
      p.life -= dt;

      // Mortar shell flies in high parabolic arc OVER hills/low walls,
      // BUT tall ice spires, silos, cooling stacks, skyscrapers & skybridges intercept it mid-air!
      if (p.kind === 'mortar') {
        const frac = p.maxLife ? Math.max(0, Math.min(1, 1 - p.life / p.maxLife)) : 0.5;
        const sz = p.startZ ?? 20;
        const ez = p.endZ ?? 6;
        const apexBoost = p.apexBoost ?? 148;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z = sz + (ez - sz) * frac + Math.sin(frac * Math.PI) * apexBoost;
        if (this.emitVfx && p.trail) {
          p.trail.push({ x: p.x, y: p.y, z: p.z });
          if (p.trail.length > 22) p.trail.shift();
        }

        // Check mid-air collision with tall spires / buildings / skybridges!
        const hitTall = frac > 0.06 ? checkMortarObstacleCollision(s.arena, p.x, p.y, p.z) : null;
        if (hitTall) {
          s.mortarBlockedCount += 1;
          this.spawnParticles(p.x, p.y, 16, 'warning', 140, 0.45, p.z, 55);
          if (this.emitVfx) {
            s.shockwaves.push({
              x: p.x,
              y: p.y,
              z: p.z,
              maxRadius: 42,
              colorKey: 'muted',
              life: 0.34,
              maxLife: 0.34
            });
            if (s.killFeed.length === 0 || !s.killFeed[0].text.includes('曲射受阻') || s.time - s.killFeed[0].time > 2.2) {
              s.killFeed.unshift({
                time: s.time,
                text: `🛡️ 迫擊砲曲射彈道遭高空建築／冰柱攔截失效！`,
                team: p.team
              });
              if (s.killFeed.length > 6) s.killFeed.pop();
            }
          }
          s.projectiles.splice(i, 1);
          continue;
        }

        if (p.life <= 0) {
          const impactZ = getTerrainHeight(s.arena, p.x, p.y);
          const blastR = p.blastRadius ?? 76;
          const owner = s.mechs.find((m) => m.id === p.ownerId) ?? null;
          for (const m of s.mechs) {
            if (!m.alive || m.team === p.team) continue;
            const d = dist2D(p.x, p.y, m.x, m.y);
            if (d <= blastR + CHASSIS_CATALOG[m.chassisId].radius) {
              const falloff = Math.max(0.45, 1 - (d / (blastR + 28)) * 0.55);
              this.applyDamageToMech(m, p.dmg * falloff, owner, { isSplash: true, hitColor: 'warning' });
            }
          }
          this.spawnParticles(p.x, p.y, 20, 'warning', 165, 0.5, impactZ + 8, 56);
          if (this.emitVfx) {
            s.shockwaves.push({
              x: p.x,
              y: p.y,
              z: impactZ + 4,
              maxRadius: blastR,
              colorKey: 'warning',
              life: 0.38,
              maxLife: 0.38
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
        const jammed = target ? target.ecmTimer > 0 : false;
        const groundHere = getTerrainHeight(s.arena, p.x, p.y);
        if (target && !jammed) {
          const desired = Math.atan2(target.y - p.y, target.x - p.x);
          const diff = normAngle(desired - p.angle);
          const maxT = p.turnRate * dt;
          p.angle = normAngle(p.angle + Math.max(-maxT, Math.min(maxT, diff)));
          p.vx = Math.cos(p.angle) * p.speed;
          p.vy = Math.sin(p.angle) * p.speed;
          const distToTarget = dist2D(p.x, p.y, target.x, target.y);
          const desiredZ =
            distToTarget < 85 ? target.z + 15 : Math.max(target.z + 16, groundHere + 24);
          p.vz = (desiredZ - p.z) * 5.0;
        } else if (jammed) {
          p.angle = normAngle(p.angle + Math.sin(s.time * 18 + p.id) * 1.4 * dt);
          p.vx = Math.cos(p.angle) * p.speed;
          p.vy = Math.sin(p.angle) * p.speed;
          p.vz = (groundHere + 26 - p.z) * 3.0;
        }
        if (this.emitVfx && p.trail) {
          p.trail.push({ x: p.x, y: p.y, z: p.z });
          if (p.trail.length > 16) p.trail.shift();
        }
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      if (p.x < 6 || p.x > s.arena.width - 6 || p.y < 6 || p.y > s.arena.height - 6) {
        this.spawnParticles(p.x, p.y, 4, 'muted', 60, 0.22, p.z);
        s.projectiles.splice(i, 1);
        continue;
      }

      const groundZ = getTerrainHeight(s.arena, p.x, p.y);

      // Direct-fire hillside impact!
      if (p.kind !== 'missile' && p.kind !== 'emp' && p.z < groundZ + 1.5) {
        this.spawnParticles(p.x, p.y, p.kind === 'mg' ? 4 : 8, 'muted', 85, 0.26, groundZ + 2, 34);
        s.projectiles.splice(i, 1);
        continue;
      }

      // 3D Obstacle / Tower / Skybridge occlusion
      let blocked = false;
      for (const ob of s.arena.obstacles) {
        if (p.x >= ob.x && p.x <= ob.x + ob.w && p.y >= ob.y && p.y <= ob.y + ob.h) {
          if (ob.kind === 'skybridge') {
            const deckLow = groundZ + (ob.underpassZ ?? 58);
            const deckHigh = groundZ + getObstacleHeight(ob);
            if (p.z >= deckLow && p.z <= deckHigh) {
              blocked = true;
              break;
            }
          } else {
            const obTop = groundZ + getObstacleHeight(ob);
            if (p.z < obTop) {
              blocked = true;
              break;
            }
          }
        }
      }
      if (blocked) {
        this.spawnParticles(p.x, p.y, p.kind === 'mg' ? 4 : 9, p.kind === 'emp' ? 'emp' : 'warning', 95, 0.28, p.z);
        s.projectiles.splice(i, 1);
        continue;
      }

      let hitMech                          = null;
      for (const m of s.mechs) {
        if (!m.alive || m.team === p.team) continue;
        if (m.jumpTimer > 0 && p.kind !== 'missile' && p.kind !== 'emp') continue;
        const r = CHASSIS_CATALOG[m.chassisId].radius;
        if (dist2D(p.x, p.y, m.x, m.y) <= r + p.radius) {
          // 3D altitude check: shots flying over/under due to steep elevation/depression miss cleanly!
          const zLow = m.z - 5;
          const zHigh = m.z + 33;
          if (p.kind === 'missile' || p.kind === 'emp' || (p.z >= zLow && p.z <= zHigh)) {
            hitMech = m;
            break;
          }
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
          0.32,
          p.z
        );
        if (p.kind === 'emp' && this.emitVfx) {
          s.shockwaves.push({
            x: p.x,
            y: p.y,
            z: hitMech.z + 16,
            maxRadius: 46,
            colorKey: 'emp',
            life: 0.34,
            maxLife: 0.34
          });
        }
        s.projectiles.splice(i, 1);
      }
    }

    // 5. Update VFX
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
              z: m.z + 8,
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
              z: m.z + 18,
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

          getSpreadFactor(m                  , enemy                         )         {
    const ch = CHASSIS_CATALOG[m.chassisId];
    let factor = 1 / ch.stability;
    if (m.empDebuffTimer > 0) factor *= 2.3;
    if (enemy && enemy.ecmTimer > 0) factor *= 2.2;
    return factor;
  }

          handleWeaponFiring(m                  , enemy                         )       {
    const ch = CHASSIS_CATALOG[m.chassisId];
    const s = this.state;
    const spreadFactor = this.getSpreadFactor(m, enemy);
    const muzzleZ = m.z + 15;

    // Pulse MG (clamped to chassis pitch arc)
    if (m.intent.fireMG && m.mgCd <= 0) {
      const spec = PRIMARY_WEAPONS.mg;
      const dmg = m.primaryWeapon === 'mg' ? spec.dmg : Math.round(spec.dmg * 0.78);
      m.mgCd = spec.cd;
      m.heat = Math.min(100, m.heat + spec.heat);
      if (m.heat >= 100) m.overheated = true;
      m.muzzleFlashTimer = 0.08;
      m.muzzleFlashKind = 'mg';
      const a = m.angle + (this.rng.next() - 0.5) * spec.spread * spreadFactor;
      const pitch = this.computeClampedPitchRad(m, enemy, 'mg');
      const cosP = Math.cos(pitch);
      s.projectiles.push({
        id: s.nextProjId++,
        kind: 'mg',
        team: m.team,
        ownerId: m.id,
        x: m.x + Math.cos(m.angle) * (ch.radius + 6),
        y: m.y + Math.sin(m.angle) * (ch.radius + 6),
        z: muzzleZ,
        vx: Math.cos(a) * cosP * spec.speed,
        vy: Math.sin(a) * cosP * spec.speed,
        vz: Math.sin(pitch) * spec.speed,
        speed: spec.speed,
        angle: a,
        turnRate: 0,
        dmg,
        radius: 3.5,
        life: 1.85,
        targetId: null
      });
      m.stats.shots += 1;
    }

    // Shotgun (generous close-quarters pitch arc)
    if (m.intent.fireShotgun && m.shotgunCd <= 0) {
      const spec = PRIMARY_WEAPONS.shotgun;
      const dmg = m.primaryWeapon === 'shotgun' ? spec.dmg : Math.round(spec.dmg * 0.75);
      m.shotgunCd = spec.cd;
      m.heat = Math.min(100, m.heat + spec.heat);
      if (m.heat >= 100) m.overheated = true;
      m.muzzleFlashTimer = 0.11;
      m.muzzleFlashKind = 'shotgun';
      const pitch = this.computeClampedPitchRad(m, enemy, 'shotgun');
      const cosP = Math.cos(pitch);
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
          z: muzzleZ,
          vx: Math.cos(a) * cosP * spec.speed,
          vy: Math.sin(a) * cosP * spec.speed,
          vz: Math.sin(pitch) * spec.speed,
          speed: spec.speed,
          angle: a,
          turnRate: 0,
          dmg,
          radius: 3,
          life: 0.58,
          targetId: null
        });
        m.stats.shots += 1;
      }
    }

    // Heavy Plasma (clamped to chassis turret pitch arc)
    if (m.intent.firePlasma && m.plasmaCd <= 0) {
      const spec = PRIMARY_WEAPONS.plasma;
      const dmg = m.primaryWeapon === 'plasma' ? spec.dmg : Math.round(spec.dmg * 0.8);
      m.plasmaCd = spec.cd;
      m.heat = Math.min(100, m.heat + spec.heat);
      if (m.heat >= 100) m.overheated = true;
      m.muzzleFlashTimer = 0.13;
      m.muzzleFlashKind = 'plasma';
      const a = m.angle + (this.rng.next() - 0.5) * spec.spread * spreadFactor;
      const pitch = this.computeClampedPitchRad(m, enemy, 'plasma');
      const cosP = Math.cos(pitch);
      s.projectiles.push({
        id: s.nextProjId++,
        kind: 'plasma',
        team: m.team,
        ownerId: m.id,
        x: m.x + Math.cos(m.angle) * (ch.radius + 7),
        y: m.y + Math.sin(m.angle) * (ch.radius + 7),
        z: muzzleZ,
        vx: Math.cos(a) * cosP * spec.speed,
        vy: Math.sin(a) * cosP * spec.speed,
        vz: Math.sin(pitch) * spec.speed,
        speed: spec.speed,
        angle: a,
        turnRate: 0,
        dmg,
        radius: 6.5,
        life: 2.35,
        targetId: null
      });
      m.stats.shots += 1;
    }

    // Sniper Laser (true 3D raycast beam obeying terrain hills, 3D towers & skybridge decks!)
    if (m.intent.fireLaser && m.laserCd <= 0) {
      const spec = PRIMARY_WEAPONS.laser;
      const dmg = m.primaryWeapon === 'laser' ? spec.dmg : Math.round(spec.dmg * 0.72);
      const maxRange = spec.range ?? 880;
      m.laserCd = spec.cd;
      m.heat = Math.min(100, m.heat + spec.heat);
      if (m.heat >= 100) m.overheated = true;
      m.muzzleFlashTimer = 0.16;
      m.muzzleFlashKind = 'laser';
      m.stats.shots += 1;

      const a = m.angle + (this.rng.next() - 0.5) * spec.spread * spreadFactor;
      const pitch = this.computeClampedPitchRad(m, enemy, 'laser');
      const dxDir = Math.cos(a) * Math.cos(pitch);
      const dyDir = Math.sin(a) * Math.cos(pitch);
      const dzDir = Math.sin(pitch);

      const startX = m.x + Math.cos(m.angle) * (ch.radius + 8);
      const startY = m.y + Math.sin(m.angle) * (ch.radius + 8);
      const startZ = muzzleZ + 2;
      const stepDist = 8;
      let endX = startX;
      let endY = startY;
      let endZ = startZ;
      let hitTarget                          = null;

      for (let d = stepDist; d <= maxRange; d += stepDist) {
        const px = startX + dxDir * d;
        const py = startY + dyDir * d;
        const pz = startZ + dzDir * d;
        if (px < 6 || px > s.arena.width - 6 || py < 6 || py > s.arena.height - 6) {
          endX = px;
          endY = py;
          endZ = pz;
          break;
        }
        const gZ = getTerrainHeight(s.arena, px, py);
        if (pz < gZ + 1.5) {
          endX = px;
          endY = py;
          endZ = gZ + 1.5;
          this.spawnParticles(px, py, 6, 'laser', 100, 0.25, endZ);
          break;
        }
        let wallHit = false;
        for (const ob of s.arena.obstacles) {
          if (px >= ob.x && px <= ob.x + ob.w && py >= ob.y && py <= ob.y + ob.h) {
            if (ob.kind === 'skybridge') {
              const deckLow = gZ + (ob.underpassZ ?? 58);
              const deckHigh = gZ + getObstacleHeight(ob);
              if (pz >= deckLow && pz <= deckHigh) {
                wallHit = true;
                break;
              }
            } else if (pz < gZ + getObstacleHeight(ob)) {
              wallHit = true;
              break;
            }
          }
        }
        if (wallHit) {
          endX = px;
          endY = py;
          endZ = pz;
          this.spawnParticles(px, py, 7, 'laser', 110, 0.28, pz);
          break;
        }
        for (const cand of s.mechs) {
          if (!cand.alive || cand.team === m.team) continue;
          const r = CHASSIS_CATALOG[cand.chassisId].radius + 3;
          if (dist2D(px, py, cand.x, cand.y) <= r && pz >= cand.z - 5 && pz <= cand.z + 34) {
            hitTarget = cand;
            endX = px;
            endY = py;
            endZ = pz;
            break;
          }
        }
        if (hitTarget) break;
        endX = px;
        endY = py;
        endZ = pz;
      }

      if (hitTarget) {
        this.applyDamageToMech(hitTarget, dmg, m, { hitColor: 'laser' });
        this.spawnParticles(endX, endY, 12, 'laser', 145, 0.34, endZ);
      }

      if (this.emitVfx) {
        s.beams.push({
          x1: startX,
          y1: startY,
          z1: startZ,
          x2: endX,
          y2: endY,
          z2: endZ,
          z: startZ,
          colorKey: m.team === 'player' ? 'laser' : 'enemy',
          width: m.primaryWeapon === 'laser' ? 4.4 : 2.8,
          life: 0.24,
          maxLife: 0.24
        });
      }
    }

    // Beam Blade Melee Slash (close-range 3D elevation tolerant arc)
    if (m.intent.meleeSlash && m.bladeCd <= 0 && m.en >= (PRIMARY_WEAPONS.blade.enCost ?? 10)) {
      const spec = PRIMARY_WEAPONS.blade;
      const dmg = m.primaryWeapon === 'blade' ? spec.dmg : Math.round(spec.dmg * 0.65);
      const reach = spec.range ?? 86;
      m.bladeCd = spec.cd;
      m.en -= spec.enCost ?? 10;
      m.heat = Math.min(100, m.heat + spec.heat);
      if (m.heat >= 100) m.overheated = true;
      m.muzzleFlashTimer = 0.16;
      m.muzzleFlashKind = 'blade';
      m.stats.shots += 1;

      if (this.emitVfx) {
        s.slashes.push({
          x: m.x,
          y: m.y,
          z: m.z + 16,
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
        if (d <= reach + CHASSIS_CATALOG[cand.chassisId].radius && Math.abs(cand.z - m.z) <= 30) {
          const rel = Math.abs(normAngle(Math.atan2(cand.y - m.y, cand.x - m.x) - m.angle));
          if (rel <= 1.05) {
            this.applyDamageToMech(cand, dmg, m, {
              shieldBreakMult: spec.shieldBreakMult ?? 1.85,
              hitColor: 'blade'
            });
            this.spawnParticles(cand.x, cand.y, 14, 'blade', 150, 0.36, cand.z + 16);
          }
        }
      }
    }

    // Homing Missile (terrain-following, unaffected by turret pitch limits!)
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
          z: m.z + 22,
          vx: Math.cos(launchAngle) * spec.speed,
          vy: Math.sin(launchAngle) * spec.speed,
          vz: 26,
          speed: spec.speed,
          angle: launchAngle,
          turnRate: spec.turnRate,
          dmg: spec.dmg,
          radius: 5,
          life: 4.5,
          maxLife: 4.5,
          targetId: enemy ? enemy.id : null,
          trail: this.emitVfx ? [] : undefined
        });
        m.stats.shots += 1;
      }
    }

    // EMP Pulse Pod (guided, unaffected by pitch limits)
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
        z: m.z + 20,
        vx: Math.cos(launchAngle) * spec.speed,
        vy: Math.sin(launchAngle) * spec.speed,
        vz: 18,
        speed: spec.speed,
        angle: launchAngle,
        turnRate: spec.turnRate,
        dmg: spec.dmg,
        radius: 6,
        life: 3.6,
        maxLife: 3.6,
        empHeat: spec.empHeat ?? 46,
        targetId: enemy ? enemy.id : null,
        trail: this.emitVfx ? [] : undefined
      });
      m.stats.shots += 1;
    }

    // Artillery Mortar (flies high OVER hills & low walls, but intercepted by tall spires/skyscrapers/skybridges!)
    if (m.intent.fireMortar && m.mortarCd <= 0 && m.missiles > 0 && m.secondaryWeapon === 'mortar') {
      const spec = SECONDARY_WEAPONS.mortar;
      m.missiles -= 1;
      m.mortarCd = spec.cd;
      m.heat = Math.min(100, m.heat + spec.heat);
      if (m.heat >= 100) m.overheated = true;
      m.muzzleFlashTimer = 0.16;
      m.muzzleFlashKind = 'mortar';

      const rawTx = enemy
        ? enemy.x + enemy.vx * 0.28
        : Math.max(30, Math.min(s.arena.width - 30, m.x + Math.cos(m.angle) * 420));
      const rawTy = enemy
        ? enemy.y + enemy.vy * 0.28
        : Math.max(30, Math.min(s.arena.height - 30, m.y + Math.sin(m.angle) * 420));
      const rawDist = dist2D(m.x, m.y, rawTx, rawTy);
      const maxMortarRange = 980;
      const scale = rawDist > maxMortarRange ? maxMortarRange / rawDist : 1;
      const tx = m.x + (rawTx - m.x) * scale;
      const ty = m.y + (rawTy - m.y) * scale;
      const clampedTx = Math.max(24, Math.min(s.arena.width - 24, tx));
      const clampedTy = Math.max(24, Math.min(s.arena.height - 24, ty));
      const d = Math.max(70, dist2D(m.x, m.y, clampedTx, clampedTy));
      const flightTime = Math.max(0.5, Math.min(2.8, d / spec.speed));
      const apexBoost = Math.max(115, Math.min(180, 105 + d * 0.1));
      const ang = Math.atan2(clampedTy - m.y, clampedTx - m.x);
      const startZ = m.z + 22;
      const endZ = getTerrainHeight(s.arena, clampedTx, clampedTy) + 4;

      s.projectiles.push({
        id: s.nextProjId++,
        kind: 'mortar',
        team: m.team,
        ownerId: m.id,
        x: m.x,
        y: m.y,
        z: startZ,
        vx: (clampedTx - m.x) / flightTime,
        vy: (clampedTy - m.y) / flightTime,
        vz: 0,
        speed: d / flightTime,
        angle: ang,
        turnRate: 0,
        dmg: spec.dmg,
        radius: 6,
        life: flightTime,
        maxLife: flightTime,
        startZ,
        endZ,
        apexBoost,
        highAltitude: true,
        blastRadius: spec.blastRadius ?? 76,
        targetX: clampedTx,
        targetY: clampedTy,
        targetId: enemy ? enemy.id : null,
        trail: this.emitVfx ? [] : undefined
      });
      m.stats.shots += 1;
    }
  }

         getResult()               {
    const s = this.state;
    const players = s.mechs.filter((m) => m.team === 'player');
    const enemies = s.mechs.filter((m) => m.team === 'enemy');
    const avg = (list                    ) =>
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
function autoResolveBattle(
  arena          ,
  playerUnits                   ,
  enemyUnits                   ,
  seed = 1337
)               {
  const sim = new BattleSimulation(arena, playerUnits, enemyUnits, seed, { emitVfx: false });
  while (!sim.state.winner) {
    sim.step(FIXED_PHYSICS_DT);
  }
  return sim.getResult();
}
