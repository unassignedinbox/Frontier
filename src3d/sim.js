// sim.js — deterministic gameplay simulation for the Omaha Beach 3D demo.
// Pure JS (no three.js) so the whole battle can be run headlessly in node for testing.
import { terrainHeight, terrainSlope, hasLOS, DRAWS, WORLD, dist2 } from './terrain.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const TANK_STATS = {
  sherman:   { name: 'M4A3 Sherman',        short: 'SHERMAN',   hp: 235, speed: 4.8, turn: 1.6, range: 130, dmg: 26, reload: 1.5, climb: 0.42, armor: 1.0 },
  dd:        { name: 'Sherman DD',          short: 'DD',        hp: 200, speed: 4.4, turn: 1.5, range: 130, dmg: 26, reload: 1.6, climb: 0.40, armor: 1.0, amphibious: true },
  crab:      { name: 'Sherman Crab',        short: 'CRAB',      hp: 215, speed: 3.8, turn: 1.4, range: 115, dmg: 20, reload: 1.6, climb: 0.38, armor: 1.0, flail: true },
  rhino:     { name: 'Sherman Rhino',       short: 'RHINO',     hp: 235, speed: 3.6, turn: 1.3, range: 115, dmg: 22, reload: 1.7, climb: 0.46, armor: 1.1, dozer: true },
  crocodile: { name: 'Churchill Crocodile', short: 'CROCODILE', hp: 245, speed: 3.2, turn: 1.2, range: 68,  dmg: 40, reload: 1.3, climb: 0.35, armor: 1.25, flame: true },
};

export const ENEMY_STATS = {
  wn:     { name: 'WN Resistance Nest', short: 'WN BUNKER', hp: 1050, range: 205, dmg: 3.0, reload: 1.0, armor: 0.62, structural: true, height: 3.4 },
  mg:     { name: 'MG 42 Nest',         short: 'MG NEST',   hp: 230, range: 148, dmg: 1.7, reload: 0.6, armor: 0.35, structural: true, height: 1.2 },
  pak:    { name: 'Pak 40 AT Gun',       short: 'PAK 40',    hp: 260, range: 195, dmg: 22,  reload: 5.0, armor: 0.20, height: 1.1 },
  flak:   { name: 'Flak 88',             short: 'FLAK 88',   hp: 300, range: 245, dmg: 20,  reload: 5.2, armor: 0.25, height: 2.0, antiair: true },
  mortar: { name: '81mm Mortar',         short: 'MORTAR',    hp: 150, range: 320, dmg: 20,  reload: 8.0, armor: 0.15, indirect: true, minRange: 90 },
};

export const AIR_STATS = {
  p47:      { name: 'P-47 Thunderbolt', short: 'P-47',   speed: 125, alt: 145, dmg: 190, radius: 22, cd: 55, uses: Infinity, planes: 2, type: 'strafing' },
  spitfire: { name: 'Spitfire Mk IX',   short: 'SPIT',   speed: 140, alt: 165, dmg: 105, radius: 14, cd: 45, uses: Infinity, planes: 2, type: 'strafing' },
  typhoon:  { name: 'Typhoon Mk IB',    short: 'TYP',    speed: 118, alt: 135, dmg: 300, radius: 17, cd: 80, uses: Infinity, planes: 2, type: 'rockets' },
  b17:      { name: 'B-17 Flying Fortress', short: 'B-17', speed: 95, alt: 265, dmg: 420, radius: 36, cd: 140, uses: 3, planes: 3, type: 'carpet', friendlyFire: true },
};

const ORDER_STOP = 6;

export class Sim {
  constructor(seed = 1944) {
    this.seed = seed;
    this.rng = mulberry32(seed);
    this.reset();
  }

  reset() {
    this.rng = mulberry32(this.seed);
    this.t = 0;                     // seconds of real gameplay since H-Hour
    this.deadline = 600;            // 12:00 on the H-Hour clock (~10 min of play)
    this.clockRate = 330 / 600;     // battle minutes per second of play
    this.units = [];                // allied tanks
    this.enemies = [];              // german defences
    this.obstacles = [];            // beach obstacles (block armour)
    this.mines = [];                // Tellermines (hidden)
    this.infantry = [];             // allied squads (atmosphere + pressure)
    this.aircraft = [];
    this.mortarShots = [];
    this.events = [];
    this.nextId = 1;
    this.outcome = null;
    this.stats = { shots: 0, hits: 0, kills: 0, losses: 0, infantryLost: 0, minesCleared: 0, airStrikes: 0, aircraftLost: 0 };
    this.airCooldown = { p47: 0, spitfire: 0, typhoon: 0, b17: 0 };
    this.airUses = { p47: Infinity, spitfire: Infinity, typhoon: Infinity, b17: AIR_STATS.b17.uses };
    this.reinforcementTimer = 105;
    this.wave = 0;
    this.inland = 0;
    this.messages = [];
    this.objectives = DRAWS.map((d, i) => ({
      id: d.id, x: d.x, wn: d.wn, index: i,
      topZ: 302, // where the WN nest sits
      destroyed: false,
    }));
    this.buildMap();
  }

  // ---------------------------------------------------------------- map setup
  buildMap() {
    const rng = this.rng;
    // --- German defences: one resistance nest per draw, plus supporting weapons
    this.objectives.forEach((obj, i) => {
      const zTop = 300 + rng() * 8;
      this.addEnemy('wn', obj.x + 24, zTop, { objective: obj.id });
      this.addEnemy('mg', obj.x - 34, 288 + rng() * 12);
      this.addEnemy('mg', obj.x + 34, 288 + rng() * 12);
      this.addEnemy('pak', obj.x + (rng() > 0.5 ? 16 : -16), 268 + rng() * 14);
      if (i === 1 || i === 3) this.addEnemy('flak', obj.x + (i === 1 ? 52 : -52), 336 + rng() * 20);
      if (i === 0 || i === 2 || i === 4) this.addEnemy('mortar', obj.x + (rng() - 0.5) * 60, 390 + rng() * 30);
      // a second anti-tank gun covering the mouth of every other draw
      if (i === 2) this.addEnemy('pak', obj.x + 40, 250 + rng() * 10);
    });
    // a couple of forward guns on the shelf, covering the beach
    this.addEnemy('mg', -120, 232);
    this.addEnemy('mg', 128, 232);
    this.addEnemy('pak', -60, 244);
    this.addEnemy('pak', 74, 244);

    // --- beach obstacles in four tidal bands (as at Omaha)
    const bands = [54, 92, 132, 172];
    bands.forEach((z, bi) => {
      for (let x = -560; x <= 560; x += 19) {
        if (rng() > 0.55) continue;
        const jx = x + (rng() - 0.5) * 8;
        const jz = z + (rng() - 0.5) * 7;
        // keep the landing lanes and the draw approaches clearer
        if (Math.abs(((jx % 215) + 215) % 215 - 0) < 34 || Math.abs(((jx % 215) + 215) % 215 - 215) < 34) continue;
        const type = bi === 0 ? (rng() > 0.45 ? 'gate' : 'hedgehog')
          : bi === 1 ? (rng() > 0.5 ? 'hedgehog' : 'stake')
            : bi === 2 ? (rng() > 0.5 ? 'ramp' : 'hedgehog')
              : 'hedgehog';
        this.addObstacle(type, jx, jz);
      }
    });
    // --- Tellermines sown across the shelf and the draw mouths
    for (let i = 0; i < 190; i++) {
      const z = 190 + rng() * 130;
      const x = (rng() - 0.5) * 1180;
      if (Math.abs(((x % 215) + 215) % 215) > 20) continue; // denser in the approaches
      this.mines.push({ id: this.nextId++, x, z, alive: true, revealed: false, armed: true });
    }
    for (let i = 0; i < 110; i++) {
      const x = (rng() - 0.5) * 1180;
      const z = 150 + rng() * 90;
      this.mines.push({ id: this.nextId++, x, z, alive: true, revealed: false, armed: true });
    }
    // --- concertina wire along the shingle bank
    for (let x = -600; x <= 600; x += 6) {
      this.obstacles.push({ id: this.nextId++, type: 'wire', x, z: 202 + Math.sin(x * 0.02) * 3, alive: true, blocks: 'infantry' });
    }

    // --- infantry squads coming ashore
    for (let i = 0; i < 10; i++) {
      this.infantry.push({
        id: this.nextId++,
        x: -520 + i * 116 + (rng() - 0.5) * 40,
        z: 20 + rng() * 60,
        men: 32,
        state: 'advancing',
        targetZ: 205,
        pinned: 0,
        hidden: 0,
      });
    }
  }

  addEnemy(kind, x, z, extra = {}) {
    const s = ENEMY_STATS[kind];
    const e = {
      id: this.nextId++, side: 'german', kind, name: s.name, short: s.short,
      x, z, y: terrainHeight(x, z), hp: s.hp, maxHp: s.hp,
      range: s.range, dmg: s.dmg, reload: s.reload, cd: 1 + this.rng() * s.reload,
      armor: s.armor, alive: true, target: null, facing: Math.PI, flash: 0,
      ...extra,
    };
    this.enemies.push(e);
    return e;
  }

  addObstacle(type, x, z) {
    const o = { id: this.nextId++, type, x, z, alive: true, blocks: 'armour', y: terrainHeight(x, z) };
    this.obstacles.push(o);
    return o;
  }

  addTank(kind, x, z, opts = {}) {
    const s = TANK_STATS[kind];
    const u = {
      id: this.nextId++, side: 'allied', kind, name: s.name, short: s.short,
      x, z, y: terrainHeight(x, z), hp: s.hp, maxHp: s.hp,
      speed: s.speed, turn: s.turn, range: s.range, dmg: s.dmg, reload: s.reload,
      climb: s.climb, armor: s.armor,
      flail: !!s.flail, dozer: !!s.dozer, flame: !!s.flame, amphibious: !!s.amphibious,
      alive: true, facing: 0, turret: 0, cd: 1 + this.rng() * 2, target: null,
      order: null, blocked: false, swimming: false, speedMod: 1, flash: 0,
      track: 0, vet: opts.vet || 1, selected: false,
    };
    // DD tanks come in swimming from the transport area
    if (u.amphibious && opts.swim) {
      u.swimming = true;
      u.order = { type: 'move', x: x + (this.rng() - 0.5) * 30, z: 30 };
    }
    this.units.push(u);
    return u;
  }

  // ---------------------------------------------------------------- helpers
  emit(type, data) { this.events.push({ type, ...data }); }
  log(text, tone = 'info') {
    this.messages.push({ t: this.t, text, tone });
    if (this.messages.length > 60) this.messages.shift();
  }

  aliveTanks() { return this.units.filter((u) => u.alive); }
  aliveEnemies() { return this.enemies.filter((e) => e.alive); }

  enemyById(id) { return this.enemies.find((e) => e.id === id && e.alive); }
  tankById(id) { return this.units.find((u) => u.id === id && u.alive); }

  objectivesLeft() { return this.objectives.filter((o) => !o.destroyed).length; }

  drawOpenFor(z) {
    // best draw alignment for a given position, used by the auto-player
    let best = DRAWS[0], bd = Infinity;
    for (const d of DRAWS) {
      const dd = Math.abs(d.x - 0);
      if (dd < bd) { bd = dd; best = d; }
    }
    return best;
  }

  // ---------------------------------------------------------------- orders
  orderMove(id, x, z, opts = {}) {
    const u = this.tankById(id);
    if (!u) return;
    u.order = { type: 'move', x: clamp(x, -WORLD.halfWidth + 20, WORLD.halfWidth - 20), z: clamp(z, WORLD.zSea + 60, WORLD.zInland - 40), targetId: opts.targetId || null };
    u.blocked = false;
  }

  orderAttack(id, targetId) {
    const u = this.tankById(id);
    if (!u) return;
    u.order = { type: 'attack', targetId };
  }

  stopUnit(id) {
    const u = this.tankById(id);
    if (u) { u.order = null; }
  }

  // ---------------------------------------------------------------- air power
  callAir(kind, x, z) {
    const def = AIR_STATS[kind];
    if (!def) return { ok: false, why: 'unknown aircraft' };
    if (this.airCooldown[kind] > 0) return { ok: false, why: `${def.short} rearming (${Math.ceil(this.airCooldown[kind])}s)` };
    if (this.airUses[kind] <= 0) return { ok: false, why: `no ${def.short} sorties left` };
    if (this.outcome) return { ok: false, why: 'battle over' };

    this.airCooldown[kind] = def.cd;
    if (this.airUses[kind] !== Infinity) this.airUses[kind]--;
    this.stats.airStrikes++;

    const ang = this.rng() * Math.PI * 2;
    const dirX = Math.cos(ang), dirZ = Math.sin(ang);
    const runLength = 1400;
    for (let i = 0; i < def.planes; i++) {
      const off = (i - (def.planes - 1) / 2) * 26;
      this.aircraft.push({
        id: this.nextId++, kind, name: def.short, def,
        t: 0, dur: (runLength / def.speed),
        ox: x - dirX * runLength * 0.5 + dirZ * off,
        oz: z - dirZ * runLength * 0.5 - dirX * off,
        dx: dirX, dz: dirZ,
        tx: x + dirZ * off, tz: z - dirX * off,
        y: def.alt + (i % 2) * 12,
        damaged: false, alive: true, dropped: false, strafed: 0,
        delay: i * 0.35,
      });
    }
    this.log(`${def.name} inbound on target — ${Math.round(x)}, ${Math.round(z)}`, 'air');
    return { ok: true };
  }

  // ---------------------------------------------------------------- tick
  update(dt) {
    if (this.outcome) { this.stepEvents(dt); return; }
    dt = Math.min(dt, 0.25);
    this.t += dt;

    // air cooldowns / sortie availability
    for (const k in this.airCooldown) if (this.airCooldown[k] > 0) this.airCooldown[k] = Math.max(0, this.airCooldown[k] - dt);

    this.updateTanks(dt);
    this.updateEnemies(dt);
    this.updateInfantry(dt);
    this.updateAircraft(dt);
    this.updateMortars(dt);
    this.updateReinforcements(dt);
    this.updateObjectiveState();
    this.updateOutcome();

    if (this.events.length > 900) this.events.splice(0, this.events.length - 900);
  }

  // H-Hour clock, displayed in the HUD and used for the 12:00 deadline
  clockMinutes() { return this.t * this.clockRate; }
  clockSeconds() { return this.clockMinutes() * 60; }

  stepEvents(dt) {
    for (const k in this.airCooldown) if (this.airCooldown[k] > 0) this.airCooldown[k] = Math.max(0, this.airCooldown[k] - dt);
    this.updateAircraft(dt);
  }

  // ---- tanks
  updateTanks(dt) {
    const tanks = this.units;
    for (let i = 0; i < tanks.length; i++) {
      const u = tanks[i];
      if (!u.alive) continue;
      if (u.flash > 0) u.flash = Math.max(0, u.flash - dt * 4);
      u.y = terrainHeight(u.x, u.z);

      if (u.swimming) {
        this.updateSwimming(u, dt);
        continue;
      }

      const speedMod = u.speedMod || 1;
      u.speedMod = Math.min(1, (u.speedMod || 1) + dt * 0.06);

      // movement order
      let moving = false;
      if (u.order) {
        let tx = u.order.x, tz = u.order.z;
        if (u.order.type === 'attack') {
          const e = this.enemyById(u.order.targetId);
          if (!e) u.order = null;
          else { tx = e.x; tz = e.z; }
        }
        if (u.order) {
          const dx = tx - u.x, dz = tz - u.z;
          const d = Math.hypot(dx, dz);
          const stopAt = u.order.type === 'attack' ? u.range * 0.72 : ORDER_STOP;
          if (d > stopAt) {
            const want = Math.atan2(dz, dx);
            u.facing = turnToward(u.facing, want, u.turn * dt);
            const step = u.speed * speedMod * dt;
            const nx = u.x + Math.cos(u.facing) * step;
            const nz = u.z + Math.sin(u.facing) * step;
            // grade check - armour cannot climb the bluffs except in the draws
            const grade = terrainGrade(nx, nz, u.x, u.z);
            if (grade <= u.climb && !this.obstacleBlocked(u, nx, nz)) {
              u.x = clamp(nx, -WORLD.halfWidth + 10, WORLD.halfWidth - 10);
              u.z = clamp(nz, WORLD.zSea + 40, WORLD.zInland - 20);
              moving = true;
              u.track += step;
            } else {
              // try to slide along the obstacle / contour
              const alt = [0.6, -0.6, 1.2, -1.2].map((a) => u.facing + a);
              let moved = false;
              for (const f of alt) {
                const ax = u.x + Math.cos(f) * step, az = u.z + Math.sin(f) * step;
                if (terrainGrade(ax, az, u.x, u.z) <= u.climb && !this.obstacleBlocked(u, ax, az)) {
                  u.x = ax; u.z = az; u.facing = f; moved = true; u.track += step;
                  break;
                }
              }
              if (!moved) {
                if (!u.blocked) {
                  u.blocked = true;
                  if (!u.blockedAt || this.t - u.blockedAt > 2) {
                    u.blockedAt = this.t;
                    this.emit('blocked', { x: u.x, y: u.y, z: u.z });
                  }
                }
              } else u.blocked = false;
            }
          } else if (u.order.type === 'move') {
            u.order = null;
          }
        }
      }
      u.moving = moving;

      // dozer blade / flail work
      if (u.dozer) this.dozerWork(u, dt);
      if (u.flail) this.flailWork(u, dt);

      // mines
      this.mineCheck(u, dt);

      // gunnery
      this.tankFire(u, dt);
    }
  }

  updateSwimming(u, dt) {
    // DD tanks paddling ashore on their screens
    const dx = (u.order ? u.order.x : u.x) - u.x;
    const dz = (u.order ? u.order.z : u.z + 10) - u.z;
    const d = Math.hypot(dx, dz) || 1;
    u.facing = turnToward(u.facing, Math.atan2(dz, dx), u.turn * dt);
    const depth = WORLD.waterLevel - terrainHeight(u.x, u.z);
    const speed = 2.4 * (depth > 1.2 ? 1 : 1.6);
    const nx = u.x + (dx / d) * speed * dt;
    const nz = u.z + (dz / d) * speed * dt;
    u.x = nx; u.z = nz;
    u.y = Math.max(terrainHeight(u.x, u.z), -0.15);
    u.speedMod = 1;

    // historically the far launches drowned: model that risk honestly
    if (depth > 1.6 && u.z < -90 && this.rng() < 0.004 * dt) {
      this.damageTank(u, 999, 'swamped');
      this.emit('splash', { x: u.x, z: u.z, big: true });
      this.log(`${u.short} swamped in the swell — crew lost`, 'bad');
      return;
    }
    if (depth < 0.35) {
      u.swimming = false;
      u.order = { type: 'move', x: u.x + 20, z: 170 };
      this.log(`${u.short} tanks ashore, screen dropped`, 'good');
      this.emit('splash', { x: u.x, z: u.z, big: false });
    }
  }

  tankFire(u, dt) {
    u.cd -= dt;
    // choose a target
    let best = null, bestScore = Infinity;
    const preferStructure = u.order && u.order.type === 'attack';
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d2 = dist2(u.x, u.z, e.x, e.z);
      if (d2 > u.range * u.range) continue;
      if (!hasLOS(u.x, u.y + 1.6, u.z, e.x, e.y + 1.2, e.z)) continue;
      const threat = e.kind === 'pak' || e.kind === 'flak' ? 0.4 : e.kind === 'wn' ? 0.7 : 1.0;
      let score = d2 * threat;
      if (preferStructure && e.id === u.order.targetId) score -= 1e9;
      if (u.flame && e.structural) score -= 4e5;
      if (score < bestScore) { bestScore = score; best = e; }
    }
    u.target = best ? best.id : null;
    if (!best) return;
    // turret slews toward the target
    const want = Math.atan2(best.z - u.z, best.x - u.x);
    u.turret = turnToward(u.turret, wrapAngle(want - u.facing), 2.4 * dt);
    if (u.cd > 0) return;
    if (Math.abs(wrapAngle(want - u.facing - u.turret)) > 0.35) return;
    u.cd = u.reload * (0.9 + this.rng() * 0.2);

    const mx = u.x + Math.cos(u.facing + u.turret) * 3.2;
    const mz = u.z + Math.sin(u.facing + u.turret) * 3.2;
    u.flash = 1;
    this.stats.shots++;
    this.emit('fire', {
      x: mx, y: u.y + 1.9, z: mz,
      tx: best.x, ty: best.y + (best.kind === 'wn' ? 1.6 : 0.9), tz: best.z,
      kind: u.flame ? 'flame' : 'tank', side: 'allied',
    });

    let dmg = u.dmg * (0.9 + this.rng() * 0.2);
    if (u.flame) {
      // burning fuel is devastating against enclosed positions
      dmg *= 1.35;
      this.emit('flame', { x: mx, y: u.y + 1.4, z: mz, tx: best.x, tz: best.z });
    } else {
      dmg *= 1 - best.armor;
    }
    this.stats.hits++;
    this.damageEnemy(best, dmg, u.flame ? 'flame' : 'shell');
  }

  clearDraw(x) {
    for (const o of this.obstacles) {
      if (!o.alive) continue;
      if (Math.abs(o.x - x) < 26 && o.z > 240 && o.z < 380) o.alive = false;
    }
    for (const m of this.mines) {
      if (m.alive && Math.abs(m.x - x) < 26 && m.z > 240 && m.z < 380) m.alive = false;
    }
    // and the immediate beach approach
    for (const m of this.mines) {
      if (m.alive && Math.abs(m.x - x) < 20 && m.z > 180 && m.z <= 240) m.alive = false;
    }
    this.emit('lane', { x, z: 300 });
  }

  damageEnemy(e, dmg, cause) {
    if (!e.alive) return;
    e.hp -= dmg;
    e.flash = 1;
    this.emit('impact', { x: e.x, y: e.y + 1.0, z: e.z, kind: cause });
    if (e.hp <= 0) {
      e.alive = false;
      this.stats.kills++;
      this.emit('explosion', { x: e.x, y: e.y + 1, z: e.z, r: e.kind === 'wn' ? 9 : 5, kind: 'ground' });
      if (e.structural) this.emit('smoke', { x: e.x, y: e.y + 2, z: e.z, permanent: true, size: e.kind === 'wn' ? 3 : 1.4 });
      if (e.kind === 'wn') {
        const obj = this.objectives.find((o) => o.id === e.objective);
        if (obj) {
          obj.destroyed = true;
          // combat engineers gap the draw: obstacles and mines are cleared in the lane
          this.clearDraw(obj.x);
          this.log(`${obj.wn} neutralised — engineers gapping the ${obj.id} draw`, 'good');
          this.emit('objective', { id: obj.id });
        }
      }
    }
  }

  damageTank(u, dmg, cause) {
    if (!u.alive) return;
    u.hp -= dmg;
    u.flash = 1;
    if (u.hp <= 0) {
      u.alive = false;
      u.hp = 0;
      this.stats.losses++;
      this.emit('explosion', { x: u.x, y: u.y + 1, z: u.z, r: 8, kind: 'tank' });
      this.emit('smoke', { x: u.x, y: u.y + 1.5, z: u.z, permanent: true, size: 1.6 });
      this.log(`${u.short} knocked out${cause === 'mine' ? ' by a Tellermine' : cause === 'swamped' ? ' — drowned on the run-in' : ''}`, 'bad');
    }
  }

  // obstacles that stop armour
  obstacleBlocked(u, x, z) {
    for (const o of this.obstacles) {
      if (!o.alive || o.blocks !== 'armour') continue;
      const r = o.type === 'gate' ? 5.2 : o.type === 'ramp' ? 4.6 : 4.0;
      if (dist2(x, z, o.x, o.z) < r * r) {
        if (u.dozer) {
          o.alive = false;
          this.emit('explosion', { x: o.x, y: o.y + 0.6, z: o.z, r: 3, kind: 'dust' });
          this.log('Rhino crushed an obstacle', 'good');
          return false;
        }
        return true;
      }
    }
    return false;
  }

  dozerWork(u, dt) {
    for (const o of this.obstacles) {
      if (!o.alive || o.blocks !== 'armour') continue;
      if (dist2(u.x, u.z, o.x, o.z) < 7 * 7) {
        o.alive = false;
        this.emit('explosion', { x: o.x, y: o.y + 0.6, z: o.z, r: 3, kind: 'dust' });
      }
    }
  }

  flailWork(u, dt) {
    let cleared = 0;
    for (const m of this.mines) {
      if (!m.alive) continue;
      if (dist2(u.x, u.z, m.x, m.z) < 9 * 9) {
        m.alive = false; m.revealed = true;
        cleared++;
        this.stats.minesCleared++;
        if (cleared % 3 === 0) this.emit('explosion', { x: m.x, y: terrainHeight(m.x, m.z) + 0.2, z: m.z, r: 2.2, kind: 'mine' });
      }
    }
    if (cleared) this.emit('flail', { x: u.x, y: u.y, z: u.z });
  }

  mineCheck(u, dt) {
    for (const m of this.mines) {
      if (!m.alive) continue;
      if (dist2(u.x, u.z, m.x, m.z) < 4.5 * 4.5) {
        m.revealed = true;
        m.alive = false;
        this.emit('explosion', { x: m.x, y: terrainHeight(m.x, m.z) + 0.3, z: m.z, r: 3.4, kind: 'mine' });
        // a track hit, not a guaranteed kill: damage and slow the tank
        this.damageTank(u, 42 + this.rng() * 30, 'mine');
        u.speedMod = 0.35;
        u.cd += 2;
        this.log(`${u.short} struck a Tellermine — track damaged`, 'bad');
        return;
      }
    }
  }

  // ---- german defences
  updateEnemies(dt) {
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (e.flash > 0) e.flash = Math.max(0, e.flash - dt * 3);
      e.cd -= dt;
      e.y = terrainHeight(e.x, e.z);

      // engage the closest allied tank with line of sight, else infantry
      let best = null, bd = Infinity;
      for (const u of this.units) {
        if (!u.alive || u.swimming) continue;
        const d2 = dist2(e.x, e.z, u.x, u.z);
        if (d2 > e.range * e.range || d2 < 1) continue;
        if (d2 > bd) continue;
        if (!hasLOS(e.x, e.y + 1.4, e.z, u.x, u.y + 1.4, u.z)) continue;
        bd = d2; best = u;
      }
      // machine-guns also chew up the infantry
      let infantryTarget = null;
      if (e.kind === 'mg' || e.kind === 'wn') {
        for (const s of this.infantry) {
          if (s.men <= 0) continue;
          const d2 = dist2(e.x, e.z, s.x, s.z);
          if (d2 > e.range * e.range) continue;
          if (d2 < bd * 0.5) { infantryTarget = s; break; }
        }
      }
      if (infantryTarget && (!best || this.rng() < 0.55)) {
        if (e.cd <= 0) {
          e.cd = Math.max(1.1, e.reload * 2.2);
          this.emit('fire', {
            x: e.x, y: e.y + 1.3, z: e.z,
            tx: infantryTarget.x, ty: terrainHeight(infantryTarget.x, infantryTarget.z) + 1, tz: infantryTarget.z,
            kind: 'mg', side: 'german',
          });
          const loss = Math.min(infantryTarget.men, this.rng() < 0.55 ? 1 : 0);
          infantryTarget.men -= loss;
          this.stats.infantryLost += loss;
          infantryTarget.pinned = Math.max(infantryTarget.pinned, 3.5);
          infantryTarget.state = 'pinned';
        }
      }
      if (best && e.cd <= 0) {
        e.cd = e.reload * (0.85 + this.rng() * 0.35);
        e.target = best.id;
        e.facing = Math.atan2(best.z - e.z, best.x - e.x);
        const kind = e.kind === 'pak' ? 'at' : e.kind === 'flak' ? 'flak' : e.kind === 'mortar' ? 'mortar' : 'mg';
        this.emit('fire', {
          x: e.x, y: e.y + (e.kind === 'wn' ? 1.7 : 1.0), z: e.z,
          tx: best.x, ty: best.y + 1.2, tz: best.z, kind, side: 'german',
        });
        if (e.kind === 'mortar') {
          this.emit('mortar', { x: best.x, z: best.z, delay: 1.6, r: 12, dmg: e.dmg });
          this.mortarShots.push({ x: best.x, z: best.z, t: 1.6, dmg: e.dmg, r: 12 });
        } else {
          const hitChance = e.kind === 'pak' ? 0.44 : e.kind === 'flak' ? 0.4 : e.kind === 'wn' ? 0.42 : 0.36;
          if (this.rng() < hitChance) {
            let dmg = e.dmg / (best.armor || 1);
            if (e.kind === 'mg') dmg *= 0.4;
            this.damageTank(best, dmg, e.kind);
          }
          this.emit('impact', { x: best.x + (this.rng() - 0.5) * 4, y: best.y + 1, z: best.z + (this.rng() - 0.5) * 4, kind: 'dirt' });
        }
      }
    }
  }

  // ---- infantry (atmosphere + a reason to clear the bunkers)
  updateInfantry(dt) {
    for (const s of this.infantry) {
      if (s.men <= 0) continue;
      s.pinned = Math.max(0, s.pinned - dt);
      if (s.pinned > 0) { s.state = 'pinned'; continue; }
      // squads only push on once the nest covering them is gone
      const nearestWN = this.nearestAliveWN(s.x);
      const pressure = nearestWN ? 1 : 0;
      if (pressure && s.z > 120 && s.z < 240) {
        s.state = 'pinned';
        if (this.rng() < dt * 0.25) s.men = Math.max(0, s.men - 1);
        continue;
      }
      s.state = 'advancing';
      s.z += 1.4 * dt;
      s.x += Math.sin(s.id * 1.7) * 0.15 * dt;
      if (s.z > 190) {
        s.state = 'behind wall';
        s.z = 190;
        // once a draw is open, squads push inland
        const open = this.objectives.find((o) => o.destroyed && Math.abs(o.x - s.x) < 70);
        if (open) { s.z = Math.min(420, s.z + 3 * dt); s.state = 'inland'; }
      }
    }
  }

  nearestAliveWN(x) {
    let best = null, bd = Infinity;
    for (const e of this.enemies) {
      if (!e.alive || e.kind !== 'wn') continue;
      const d = Math.abs(e.x - x);
      if (d < bd) { bd = d; best = e; }
    }
    return bd < 120 ? best : null;
  }

  // ---- aircraft
  updateMortars(dt) {
    for (let i = this.mortarShots.length - 1; i >= 0; i--) {
      const m = this.mortarShots[i];
      m.t -= dt;
      if (m.t > 0) continue;
      this.mortarShots.splice(i, 1);
      this.emit('explosion', { x: m.x, y: terrainHeight(m.x, m.z) + 0.4, z: m.z, r: m.r * 0.7, kind: 'mortar' });
      this.blast(m.x, m.z, m.r, m.dmg, false);
    }
  }

  updateAircraft(dt) {
    for (const a of this.aircraft) {
      if (!a.alive) continue;
      if (a.delay > 0) { a.delay -= dt; continue; }
      a.t += dt;
      const prog = a.t / a.dur;
      if (!a.dropped && prog >= 0.48) {
        a.dropped = true;
        this.resolveAirStrike(a);
      }
      if (prog >= 1) a.alive = false;
    }
    if (this.aircraft.length > 40) this.aircraft = this.aircraft.filter((a) => a.alive);
  }

  resolveAirStrike(a) {
    const def = a.def;
    // Flak 88s get a shot at the formation
    const flaks = this.enemies.filter((e) => e.alive && e.kind === 'flak');
    for (const f of flaks) {
      if (dist2(f.x, f.z, a.tx, a.tz) < 270 * 270 && this.rng() < 0.18) {
        a.damaged = true;
        this.stats.aircraftLost++;
        this.emit('explosion', { x: a.tx, y: a.y, z: a.tz, r: 6, kind: 'air' });
        this.log(`${f.short} hit a ${def.short} — sortie aborted`, 'bad');
        return; // aborted: no ordnance on target
      }
    }
    let dmg = def.dmg * (a.damaged ? 0.5 : 1);
    if (def.type === 'carpet') {
      // three sticks of bombs along the run
      for (let i = -1; i <= 1; i++) {
        const bx = a.tx + a.dx * i * 22;
        const bz = a.tz + a.dz * i * 22;
        this.emit('bomb', { x: bx, z: bz, r: def.radius });
        this.emit('explosion', { x: bx, y: terrainHeight(bx, bz) + 1, z: bz, r: def.radius * 0.8, kind: 'bomb' });
        this.blast(bx, bz, def.radius, dmg * 0.6, true);
      }
    } else {
      this.emit('bomb', { x: a.tx, z: a.tz, r: def.radius });
      this.emit('explosion', { x: a.tx, y: terrainHeight(a.tx, a.tz) + 1, z: a.tz, r: def.radius, kind: def.type === 'rockets' ? 'rocket' : 'bomb' });
      this.blast(a.tx, a.tz, def.radius, dmg, !!def.friendlyFire);
      // strafers also rake the target with .50 cal
      if (def.type === 'strafing') {
        for (let i = 0; i < 8; i++) {
          const sx = a.tx + (this.rng() - 0.5) * 26;
          const sz = a.tz + (this.rng() - 0.5) * 26;
          this.emit('fire', { x: a.tx - a.dx * 55, y: a.y, z: a.tz - a.dz * 55, tx: sx, ty: terrainHeight(sx, sz) + 1, tz: sz, kind: 'air', side: 'allied' });
        }
      }
    }
    this.log(`${def.short} strike on target`, 'air');
  }

  blast(x, z, r, dmg, friendlyFire) {
    let killed = 0;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - x, e.z - z);
      if (d > r) continue;
      const falloff = 1 - (d / r) * 0.6;
      this.damageEnemy(e, dmg * falloff * (1 - e.armor * 0.92), 'bomb');
      killed++;
    }
    if (friendlyFire) {
      for (const u of this.units) {
        if (!u.alive) continue;
        const d = Math.hypot(u.x - x, u.z - z);
        if (d < r * 0.8 && this.rng() < 0.5) {
          this.damageTank(u, 55 + this.rng() * 45, 'bomb');
          this.log('Friendly fire! Bombs fell short on our own armour', 'bad');
        }
      }
    }
    // infantry caught in the open
    for (const s of this.infantry) {
      const d = Math.hypot(s.x - x, s.z - z);
      if (d < r && s.men > 0) s.men = Math.max(0, s.men - Math.floor(this.rng() * 6));
    }
    if (killed) this.stats.hits += killed;
  }

  // ---- reinforcements & objectives
  updateReinforcements(dt) {
    this.reinforcementTimer -= dt;
    if (this.reinforcementTimer > 0) return;
    this.reinforcementTimer = 120;
    const alive = this.aliveTanks().length;
    if (alive >= 5 || this.wave >= 4) return;
    this.wave++;
    const kinds = this.wave === 1 ? ['sherman', 'crab'] : this.wave === 2 ? ['sherman', 'rhino'] : this.wave === 3 ? ['sherman', 'sherman'] : ['crocodile', 'sherman'];
    const lane = [-430, 0, 430, -215][this.wave - 1];
    kinds.forEach((k, i) => {
      this.addTank(k, lane + (i - 0.5) * 26, 34);
      this.emit('splash', { x: lane + i * 26, z: 30, big: false });
    });
    this.log(`Wave ${this.wave} landing: ${kinds.map((k) => TANK_STATS[k].short).join(' + ')} on ${lane === 0 ? 'Easy Red' : lane < 0 ? 'Fox Green' : 'Fox Red'}`, 'good');
  }

  updateObjectiveState() {
    this.inland = this.units.filter((u) => u.alive && u.z > 360).length;
  }

  updateOutcome() {
    if (this.outcome) return;
    const tanksLeft = this.units.filter((u) => u.alive).length;
    const wnLeft = this.objectives.filter((o) => !o.destroyed).length;
    if (wnLeft === 0 && this.inland >= 2) {
      this.outcome = { result: 'win', t: this.t, reason: 'All five resistance nests destroyed and armour through the draws.' };
      this.log('BEACHHEAD SECURED — the draws are open', 'good');
      return;
    }
    if (tanksLeft === 0 && this.wave >= 4) {
      this.outcome = { result: 'lose', t: this.t, reason: 'All armour lost on the beach.' };
      this.log('ASSAULT STALLED — no armour left on Omaha', 'bad');
      return;
    }
    if (this.t >= this.deadline) {
      this.outcome = {
        result: wnLeft === 0 && this.inland >= 2 ? 'win' : 'lose',
        t: this.t,
        reason: wnLeft === 0 ? 'Draws open but insufficient armour inland by 12:00.' : `${wnLeft} resistance nest(s) still holding at 12:00.`,
      };
    }
  }

  // ---- player convenience
  selectedSummary() {
    return this.aliveTanks().map((u) => ({
      id: u.id, kind: u.kind, short: u.short, hp: u.hp, maxHp: u.maxHp, blocked: u.blocked, swimming: u.swimming,
    }));
  }
}

// --- math helpers
export function turnToward(cur, want, maxStep) {
  let d = wrapAngle(want - cur);
  if (Math.abs(d) <= maxStep) return want;
  return wrapAngle(cur + Math.sign(d) * maxStep);
}
export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
function terrainGrade(nx, nz, ox, oz) {
  const d = Math.hypot(nx - ox, nz - oz) || 0.001;
  // a real tank spans several metres: measure the grade over at least 3 m,
  // otherwise every sand ripple and pebble reads as a cliff.
  const span = Math.max(d, 3);
  const ux = (nx - ox) / d, uz = (nz - oz) / d;
  const h0 = (terrainHeight(ox, oz) + terrainHeight(ox + ux * 1.5, oz + uz * 1.5)) * 0.5;
  const h1 = (terrainHeight(nx + ux * span, nz + uz * span) + terrainHeight(nx + ux * span * 0.5, nz + uz * span * 0.5)) * 0.5;
  return Math.abs(h1 - h0) / (span * 1.25);
}
