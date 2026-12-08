// ---------------------------------------------------------------------------
// sim/battle.js — the battle simulation (headless)
//
// Entity model
//   Squad       12–36 men; suppression, morale, position on the beach
//   Emplacement a German weapon position (casemate gun, Tobruk MG, mortar pit)
//   Vehicle     Sherman (DD / wading / dry), Panzer IV, etc.
//   Craft       LCVP / LCT carrying a squad or tanks
//   Aircraft    handled by the renderer; the sim only applies the damage
//
// Combat design notes
//   • Suppression is a pressure that decays every tick. Only the closest two
//     enemy positions get a clean shot at a squad; the rest are shooting at the
//     same patch of sand. This is the mechanism that stops 48 guns from erasing
//     a 12-man squad in one second.
//   • Small arms cannot destroy a bunker. Only demolition charges, tank guns,
//     naval fire and bombs can. Rifle fire suppresses the crew.
//   • Squads recover, re-form and push on. The beach is survivable if the player
//     suppresses nests and opens the draws.
// ---------------------------------------------------------------------------
import { rnd } from '../lib/geo.js';
import {
  WEAPONS, resolveDirectFire, resolveAntiTank, resolveBlast, germanAmmoState,
} from './weapons.js';
import {
  STRONGPOINTS, OBJECTIVES, CLEARANCE_GAPS, WAVES, FIRE_SUPPORT, SORTIES, NAVAL_BARRAGE,
} from '../map/level.js';
import { heightAt } from '../map/terrain.js';
import { clockToSeconds } from './clock.js';

let ENTITY_ID = 1;
export const SIDE = { US: 'us', DE: 'de' };

// ---------------------------------------------------------------------------
// BASE ENTITY
// ---------------------------------------------------------------------------
class Entity {
  constructor(o = {}) {
    this.id = ENTITY_ID++;
    this.kind = 'entity';
    this.side = SIDE.US;
    this.x = 0; this.z = 0; this.y = 0;
    this.hp = 100; this.maxHp = 100;
    this.alive = true;
    this.name = '';
    Object.assign(this, o);
    this.y = o.y ?? heightAt(this.x, this.z);
  }
  get position() { return { x: this.x, y: this.y, z: this.z }; }
  distanceTo(e) { return Math.hypot(e.x - this.x, e.z - this.z); }
  update() {}
}

// ---------------------------------------------------------------------------
// SQUAD
// ---------------------------------------------------------------------------
const SQUAD_STATE = {
  SEA: 'sea', WADING: 'wading', BEACH: 'beach', ADVANCING: 'advancing',
  FIGHTING: 'fighting', PINNED: 'pinned', DESTROYED: 'destroyed',
};

export class Squad extends Entity {
  constructor(o = {}) {
    super({ side: SIDE.US, kind: 'squad', name: 'Rifle squad', ...o });
    this.men = o.men ?? 12;
    this.maxMen = this.men;
    this.state = o.state || SQUAD_STATE.SEA;
    this.suppression = 0;
    this.incomingPressure = 0;
    this.morale = 0.85;
    this.cover = o.cover ?? 0;
    this.profile = o.profile ?? 0.75;
    this.weapon = WEAPONS[o.weaponId || (o.side === SIDE.US ? 'm1garand' : 'mg42')];
    this.engineer = !!o.engineer;
    this.dugIn = !!o.dugIn;
    this.unit = o.unit || '';
    this.regiment = o.regiment || '';
    this.target = o.target || null;
    this.casualties = 0;
    this.lastHit = -99;
    this.actionTimer = rnd(0.2, 1.2);
    this.fireTimer = rnd(0, 1.5);
    this.movingTo = null;
    this.dwell = 0;
    this.history = [];
    this.progress = 0;
  }

  get strength() { return this.men / this.maxMen; }
  get combatIneffective() { return this.men <= this.maxMen * 0.3; }
  get combatPower() { return this.strength * (1 - this.suppression * 0.6) * (0.4 + this.morale * 0.6); }

  /**
   * Take incoming fire. Kills are capped per event (men are spread out and go to
   * ground), and suppression is delivered through `incomingPressure`.
   */
  hit(dmg, cause = 'fire', now = 0) {
    if (!this.alive || this.state === SQUAD_STATE.SEA || this.state === SQUAD_STATE.DESTROYED) return 0;
    const grounded = 1 - Math.min(0.68, this.suppression * 0.62);
    const coverEffect = this.cover > 0.6 ? 0.42 : this.cover > 0.2 ? 0.7 : 1;
    const cap = Math.min(this.men - 1, Math.max(2, Math.ceil(this.maxMen * 0.14)));
    const killed = Math.max(0, Math.min(cap, Math.round(dmg * grounded * coverEffect)));
    this.men = Math.max(0, this.men - killed);
    this.casualties += killed;
    this.incomingPressure = Math.min(3.4, this.incomingPressure + 0.5 + killed * 0.3);
    this.morale = Math.max(0.05, this.morale - killed * 0.025);
    this.lastHit = now;
    if (this.men <= 0) {
      this.alive = false;
      this.state = SQUAD_STATE.DESTROYED;
    }
    this.history.push({ t: now, cause, killed, men: this.men });
    return killed;
  }

  update(dt, battle) {
    if (!this.alive || this.state === SQUAD_STATE.DESTROYED) return;
    // A squad is only at sea while it is genuinely out in the water.
    if (this.state === SQUAD_STATE.SEA && this.z > -40) this.state = SQUAD_STATE.BEACH;
    if (this.state === SQUAD_STATE.SEA) return;

    this.cover = battle.coverAt(this.x, this.z);

    // ---- suppression: pressure in, decay out --------------------------------
    const pressure = this.incomingPressure;
    this.incomingPressure = 0;
    const decay = 0.085 * dt;
    this.suppression = Math.min(1, Math.max(0, this.suppression + pressure * dt - decay));
    if (pressure < 0.02) this.morale = Math.min(1, this.morale + 0.008 * dt);
    if (this.state === SQUAD_STATE.PINNED && this.suppression < 0.6 && this.men > 3) {
      this.state = SQUAD_STATE.FIGHTING;
    }
    // a squad worn down to a remnant stops being a manoeuvre element
    if (this.combatIneffective && this.state === SQUAD_STATE.ADVANCING) this.state = SQUAD_STATE.FIGHTING;

    // ---- decisions ---------------------------------------------------------
    this.actionTimer -= dt;
    if (this.actionTimer <= 0) {
      this.actionTimer = rnd(0.4, 1.2);
      this._decide(battle);
    }

    // ---- movement ---------------------------------------------------------
    if (this.movingTo) {
      const dx = this.movingTo.x - this.x, dz = this.movingTo.z - this.z;
      const d = Math.hypot(dx, dz);
      if (d < 1.2) this.movingTo = null;
      else {
        // pinned men crawl; suppressed men walk; clear men double
        const spd = (this.state === SQUAD_STATE.PINNED ? 0.35
          : this.suppression > 0.6 ? 0.9 : this.suppression > 0.3 ? 1.6 : 2.6) * dt;
        this.x += (dx / d) * spd;
        this.z += (dz / d) * spd;
        this.y = heightAt(this.x, this.z);
        this.progress = Math.max(this.progress, this.z);
      }
    }

    // ---- fire --------------------------------------------------------------
    this.fireTimer -= dt;
    if (this.fireTimer <= 0) {
      this.fireTimer = rnd(0.8, 2.4);
      if (this.target && this.target.alive) this._fire(battle);
    }

    // engineers work the nearest lane
    if (this.engineer && this.z > -30 && this.z < 78) battle.engineerAction(this, dt);
  }

  _decide(battle) {
    if (this.state === SQUAD_STATE.DESTROYED) return;

    // pinned: stay down, keep firing over the sand
    if (this.state === SQUAD_STATE.PINNED) {
      if (this.suppression < 0.6 && this.men > 3) this.state = SQUAD_STATE.FIGHTING;
      return;
    }

    const target = (this.target && this.target.alive) ? this.target : battle.nearestEnemy(this, 900);
    this.target = target;

    if (!target) {
      // no target: push to the nearest unopened draw
      const obj = battle.nearestObjective(this.x, this.z);
      if (obj) this.movingTo = { x: obj.x + rnd(-16, 16), z: obj.z - 24 };
      if (this.state === SQUAD_STATE.BEACH) this.state = SQUAD_STATE.ADVANCING;
      return;
    }

    const dist = Math.hypot(target.x - this.x, target.z - this.z);

    // engineers: make for the nearest uncleared gap and work it
    if (this.engineer) {
      let gap = null, best = 70;
      for (const g of battle.gaps) {
        if (g.cleared) continue;
        const d = Math.abs(g.x - this.x);
        if (d < best) { best = d; gap = g; }
      }
      if (gap && this.z < 60) {
        this.state = SQUAD_STATE.ADVANCING;
        this.movingTo = { x: gap.x + rnd(-6, 6), z: rnd(40, 52) };
        return;
      }
    }

    // 1. get off the water line — the tide is coming in
    if (this.z < 24) {
      this.state = SQUAD_STATE.ADVANCING;
      this.movingTo = { x: this.x + rnd(-14, 14), z: rnd(44, 56) };
      return;
    }

    // 2. close on the nest, working along the beach rather than straight up
    if (dist > 65 && this.state !== SQUAD_STATE.PINNED) {
      this.state = SQUAD_STATE.ADVANCING;
      const bearing = Math.atan2(target.x - this.x, target.z - this.z);
      const step = Math.min(18, Math.max(6, dist * 0.25));
      this.movingTo = {
        x: this.x + Math.sin(bearing) * step + rnd(-6, 6),
        z: this.z + Math.cos(bearing) * step * 0.7 + rnd(-4, 4),
      };
      this.dwell = 0;
      return;
    }

    // 2b. once up at the wire, work the draw
    if (this.z > 70 && this.z < 130) {
      const obj = battle.nearestObjective(this.x, this.z);
      if (obj && Math.abs(obj.x - this.x) > 20) {
        this.state = SQUAD_STATE.ADVANCING;
        this.movingTo = { x: obj.x + rnd(-24, 24), z: obj.z - 18 };
        return;
      }
    }

    // 3. close assault: grenade and satchel the embrasure
    if (dist <= 65) {
      this.state = SQUAD_STATE.FIGHTING;
      this.movingTo = null;
      if (dist < 30 && this.engineer && Math.random() < 0.06) {
        target.hit(45 + Math.random() * 55, 'demo', battle.now);
        battle.emitEvent('demo', this, `${this.unit} puts a charge into ${target.nestId || 'the position'}.`);
      }
    }
  }

  _fire(battle) {
    const t = this.target;
    if (!t || !t.alive) return;
    if (this.state !== SQUAD_STATE.FIGHTING && this.state !== SQUAD_STATE.ADVANCING) return;
    const dist = Math.hypot(t.x - this.x, t.z - this.z);
    if (dist > this.weapon.range) return;

    if (this.side === SIDE.DE) { this._fireGerman(battle, t, dist); return; }

    // US squads: volume of rifle/MG fire, accuracy scaled by suppression
    const effectiveness = Math.max(0.18, 1 - this.suppression * 0.8);
    const shots = Math.max(1, Math.round(this.men * (this.weapon.burst || 4) * 0.28 * effectiveness));
    const spread = this.weapon.dispersion * (1 + dist / Math.max(200, this.weapon.range)) * 2.0;
    const onTarget = Math.max(0.05, 7 / (7 + spread));
    let hits = 0;
    for (let i = 0; i < Math.min(60, shots); i++) if (Math.random() < onTarget * 0.12) hits++;

    if (t.kind === 'emplacement') {
      // suppression of the crew; only demolition or heavy weapons destroy it
      t.suppression = Math.min(1, t.suppression + hits * 0.04 + 0.02);
      if (dist < 45) t.hit(hits * 0.5, 'smallarms', battle.now);
    } else if (t.kind === 'squad') {
      t.hit(hits * 0.8, 'fire', battle.now);
    }
    battle.emitFire(this, t, { hit: hits > 0, kind: hits > 6 ? 'mg' : 'rifle' });
  }

  /** German garrison squads: MG 42 in a prepared position. */
  _fireGerman(battle, t, dist) {
    const effectiveness = Math.max(0.25, 1 - this.suppression * 0.75);
    const shots = Math.max(2, Math.round(this.men * 1.6 * effectiveness));
    const onTarget = Math.max(0.04, 8 / (8 + 10 * (1 + dist / 500)));
    let hits = 0;
    for (let i = 0; i < Math.min(70, shots); i++) if (Math.random() < onTarget * 0.08) hits++;
    if (t.kind === 'squad') t.hit(hits * 0.55, 'mg', battle.now);
    battle.emitFire(this, t, { hit: hits > 0, kind: 'mg' });
  }
}

// ---------------------------------------------------------------------------
// EMPLACEMENT
// ---------------------------------------------------------------------------
export class Emplacement extends Entity {
  constructor(o = {}) {
    super({ side: SIDE.DE, kind: 'emplacement', ...o });
    this.weapon = typeof o.weapon === 'string' ? WEAPONS[o.weapon] : o.weapon;
    this.asset = o.asset || 'tobruk-mg';
    this.facing = o.facing ?? Math.PI;
    this.armour = o.armour ?? 80;
    this.maxHp = this.hp = o.hp ?? 220;
    this.concealed = o.concealed ?? true;
    this.armed = o.armed !== false;
    this.suppression = 0;
    this.firing = false;
    this.ammo = o.ammo ?? this.weapon.ammo;
    this.state = o.armed === false ? 'unarmed' : 'ready';
    this.nestId = o.nestId || '';
    this.label = o.label || this.weapon.name;
    this.cooldown = rnd(0, 3);
    this.orientation = o.orientation ?? 'toward-sea';
    this.exposure = 0.18;
    this.lastTarget = null;
    this.lastTargetSquad = null;
    this.lastFireT = -99;
    this.lastHit = -99;
  }

  get canFire() {
    return this.alive && this.armed && this.ammo > 0 && this.state !== 'destroyed' && this.suppression <= 0.72;
  }

  update(dt, battle) {
    if (!this.alive || !this.armed) return;
    this.suppression = Math.max(0, this.suppression - dt * (battle.now - this.lastHit < 4 ? 0.015 : 0.05));
    if (!this.canFire) { this.firing = false; return; }

    const ammoFactor = germanAmmoState(battle.t);
    if (Math.random() > ammoFactor * 0.85) { this.firing = false; return; }

    this.cooldown -= dt * (1 - this.suppression * 0.55);
    if (this.cooldown > 0) return;

    const target = this._pickTarget(battle);
    if (!target) { this.firing = false; return; }

    this.cooldown = 1.4 / Math.max(0.15, this.weapon.rof / 10) + rnd(2, 6);
    this.lastTarget = target;
    this.lastTargetSquad = target.kind === 'squad' ? target.id : null;
    this.lastFireT = battle.now;
    this.firing = true;

    // Only the closest two guns get a clean shot at a squad. The rest add noise.
    const engaged = battle.emplacements.filter((o) => o !== this && o.alive
      && o.lastTargetSquad === target.id && battle.now - o.lastFireT < 4).length;
    const clean = engaged < 2;

    const dist = Math.hypot(target.x - this.x, target.z - this.z);
    const aimError = this.suppression * 0.9 + (target.movingTo ? 0.12 : 0);
    const cover = target.cover ?? 0.2;
    const profile = target.profile ?? 0.7;
    const targetRadius = target.kind === 'squad' ? 5 + (target.suppression > 0.5 ? 2 : 0) : 3;

    const kind = this.weapon.kind;

    if ((kind === 'at' || kind === 'tank') && target.kind === 'vehicle') {
      const r = resolveAntiTank(this.weapon, { range: dist, targetArmour: target.armour ?? 51, aimError });
      if (r.penetrated) target.hit(r.damage, 'at', battle.now);
      battle.emitFire(this, target, { hit: r.penetrated, kind: 'at' });
    } else if (kind === 'at' || kind === 'tank') {
      const r = resolveDirectFire(this.weapon, { range: dist, cover, aimError, profile, targetRadius });
      if (target.kind === 'squad') {
        target.hit(r.kills * (clean ? 0.8 : 0.12), 'direct', battle.now);
        if (!clean) target.incomingPressure = Math.min(3.4, target.incomingPressure + 0.12);
      }
      battle.emitFire(this, target, { hit: r.kills > 0, kind: 'at' });
    } else if (kind === 'mortar' || kind === 'artillery' || kind === 'rocket') {
      if (target.kind !== 'squad' || dist > this.weapon.range || dist < (this.weapon.minRange || 0)) {
        this.firing = false;
        return;
      }
      const r = resolveBlast(this.weapon, {
        radius: rnd(0, this.weapon.dispersion * 0.8), cover, profile, targetRadius,
      });
      target.hit(r.kills * (clean ? 0.5 : 0.08), 'artillery', battle.now);
      target.incomingPressure = Math.min(3.4, target.incomingPressure + (clean ? 0.5 : 0.15));
      battle.emitBlast(this, target, this.weapon);
    } else {
      // MG / rifle / auto
      if (dist > this.weapon.range) { this.firing = false; return; }
      const r = resolveDirectFire(this.weapon, { range: dist, cover, aimError, profile, targetRadius });
      if (target.kind === 'squad') {
        target.hit(r.kills * (clean ? 1.0 : 0.14), 'mg', battle.now);
        target.incomingPressure = Math.min(3.4, target.incomingPressure
          + (clean ? 0.35 : 0.1) + (this.weapon.rof > 900 ? 0.16 : 0));
      }
      battle.emitFire(this, target, { hit: r.kills > 0, kind: 'mg' });
    }

    this.ammo -= this.weapon.burst || 1;
    this.exposure = Math.min(1, this.exposure + 0.22);
    battle.exposeEmplacement(this);
  }

  _pickTarget(battle) {
    // Count how many guns are already locked onto each squad this instant.
    const busy = new Map();
    for (const o of battle.emplacements) {
      if (o === this || !o.alive || !o.lastTargetSquad) continue;
      busy.set(o.lastTargetSquad, (busy.get(o.lastTargetSquad) || 0) + 1);
    }
    const candidates = [];
    for (const e of battle.entities) {
      if (!e.alive || e.side !== SIDE.US) continue;
      if (e.kind !== 'squad' && e.kind !== 'vehicle') continue;
      if (e.kind === 'squad' && (e.state === SQUAD_STATE.SEA || e.state === SQUAD_STATE.DESTROYED)) continue;
      const dx = e.x - this.x, dz = e.z - this.z;
      const dist = Math.hypot(dx, dz);
      if (dist > this.weapon.range) continue;
      if (dist < (this.weapon.minRange || 0)) continue;
      // fixed casemate guns face the sea
      if (this.orientation === 'toward-sea' && dz > 25) continue;
      let w = (e.kind === 'vehicle' ? 1.8 : 1.0) * (70 / (dist + 40));
      if (e.state === SQUAD_STATE.WADING) w *= 1.25;
      if (e.suppression > 0.85) w *= 0.25;
      if (e.kind === 'squad' && e.cover > 0.55) w *= 0.5;
      if (e.kind === 'squad' && e.men < 4) w *= 0.2;
      // spread fire: past two guns on a squad, look elsewhere
      const n = busy.get(e.id) || 0;
      if (e.kind === 'squad' && n >= 2) w *= 0.04;
      candidates.push({ e, w });
    }
    if (!candidates.length) return null;
    candidates.sort((a, b) => b.w - a.w);
    return candidates[0].e;
  }

  /** Damage model: only heavy weapons matter; small arms only suppress. */
  hit(dmg, cause, now) {
    if (!this.alive) return;
    this.lastHit = now;
    const effective = (cause === 'naval' || cause === 'bomb' || cause === 'demo' || cause === 'tank')
      ? dmg
      : cause === 'artillery' ? dmg * 0.3
        : dmg * 0.02;
    this.hp = Math.max(0, this.hp - effective);
    this.suppression = Math.min(1, this.suppression + (cause === 'naval' ? 0.5 : cause === 'artillery' ? 0.32 : 0.05));
    if (this.hp <= 0) {
      this.alive = false;
      this.state = 'destroyed';
      this.armed = false;
      this.firing = false;
    }
  }
}

// ---------------------------------------------------------------------------
// VEHICLE
// ---------------------------------------------------------------------------
export class Vehicle extends Entity {
  constructor(o = {}) {
    super({ kind: 'vehicle', side: SIDE.US, ...o });
    this.variant = o.variant || 'm4a1-sherman';
    this.maxHp = this.hp = o.hp ?? 260;
    this.armour = o.armour ?? 51;
    this.weapon = WEAPONS[o.weaponId || (o.side === SIDE.US ? 'm3gun' : 'kwk39')];
    this.state = o.state || 'dry';    // dry | afloat | wading | beached | inland | disabled | sunk
    this.speed = o.speed ?? 3;
    this.ammo = o.ammo ?? 60;
    this.crew = o.crew ?? 5;
    this.ddScreen = !!o.ddScreen;
    this.drowned = false;
    this.cooldown = rnd(1.5, 5);
    this.target = null;
    this.route = o.route || null;
    this.routeIndex = 0;
    this.heading = o.heading ?? 0;
    this.turretYaw = 0;
    this.history = [];
    this.stuckT = 0;
  }

  hit(dmg, cause, now) {
    if (!this.alive) return;
    const p = cause === 'at' || cause === 'tank' ? dmg
      : cause === 'artillery' ? dmg * 0.45
        : cause === 'naval' || cause === 'bomb' ? dmg * 1.2
          : dmg * 0.05;
    this.hp = Math.max(0, this.hp - p);
    this.history.push({ t: now, cause, dmg: Math.round(p), hp: this.hp });
    if (this.hp <= 0) {
      this.alive = false;
      this.state = 'disabled';
    }
  }

  update(dt, battle) {
    if (!this.alive) return;

    // ---- swimming (DD) -----------------------------------------------------
    if (this.state === 'afloat' || this.state === 'wading') {
      this.z += this.speed * dt * 1.8;
      this.y = -0.25 + Math.sin(battle.t * 0.7 + this.id) * 0.06;
      // the screen fails in a 3–4 ft swell: a small per-second chance while swimming
      if (this.ddScreen && Math.random() < 0.0022 * 60 * dt) {
        this.state = 'sunk';
        this.alive = false;
        this.drowned = true;
        battle.emitEvent('vehicle-loss', this, 'A DD Sherman founders. The screen has torn away.');
        return;
      }
      if (this.z > -14) {
        this.state = 'beached';
        if (this.ddScreen) {
          this.ddScreen = false;
          battle.emitEvent('dd-landed', this, 'A DD tank drops her screen and comes off the sand.');
        }
      }
      return;
    }

    // ---- movement along a route -------------------------------------------
    if (this.route) {
      const wp = this.route[this.routeIndex];
      if (wp) {
        const dx = wp.x - this.x, dz = wp.z - this.z;
        const d = Math.hypot(dx, dz);
        if (d < 3) this.routeIndex++;
        else {
          const spd = this.speed * dt;
          this.x += (dx / d) * spd;
          this.z += (dz / d) * spd;
          this.y = heightAt(this.x, this.z);
          this.heading = Math.atan2(dx, dz);
        }
      }
    }

    // ---- fire -------------------------------------------------------------
    this.cooldown -= dt;
    if (this.cooldown > 0) return;
    const target = battle.nearestEnemy(this, this.weapon.range);
    this.target = target;
    if (!target) return;
    this.cooldown = 2.2 / Math.max(0.15, this.weapon.rof / 8) + rnd(2, 5);
    const dist = Math.hypot(target.x - this.x, target.z - this.z);

    if (target.kind === 'emplacement') {
      // a tank cannot see a camouflaged Tobruk until it fires
      if (target.concealed && target.exposure < 0.35) return;
      target.hit(this.weapon.damage * (0.8 + Math.random() * 1.1), 'tank', battle.now);
      battle.emitFire(this, target, { hit: true, kind: 'tank' });
    } else if (target.kind === 'squad' && target.side === SIDE.DE) {
      const r = resolveDirectFire(this.weapon, { range: dist, cover: 0.4, aimError: 0.2, profile: 0.6 });
      target.hit(r.kills, 'tank', battle.now);
      battle.emitFire(this, target, { hit: true, kind: 'tank' });
    }
    this.ammo--;
  }
}

// ---------------------------------------------------------------------------
// LANDING CRAFT
// ---------------------------------------------------------------------------
export class Craft extends Entity {
  constructor(o = {}) {
    super({ kind: 'craft', side: SIDE.US, ...o });
    this.maxHp = this.hp = o.hp ?? 60;
    this.asset = o.asset || 'lcvp';
    this.unit = o.unit || '';
    this.squad = null;
    this.state = 'approach';   // approach | beaching | unloading | retiring | sunk
    this.targetX = o.targetX ?? this.x;
    this.speed = o.speed ?? 3.2;
    this.heading = Math.PI;
    this.unloadT = 0;
    this.damage = 0;
    this.broached = false;
    this.engineAudio = null;
  }

  update(dt, battle) {
    if (!this.alive) return;

    if (this.state === 'approach') {
      const dz = 8 - this.z;
      const dx = this.targetX - this.x;
      const d = Math.hypot(dx, dz);
      if (d < 3) { this.state = 'beaching'; this.unloadT = 0; return; }
      const spd = this.speed * dt * (this.broached ? 0.25 : 1);
      this.x += (dx / d) * spd * 0.5;
      this.z += (dz / d) * spd;
      this.heading = Math.atan2(dx, dz);
      this.y = 0.08 + Math.sin(battle.t * 1.3 + this.id) * 0.1;
      // only the last ~350 m is covered by aimed fire
      if (this.z > -350) {
        const risk = battle.craftIngressRisk(this);
        if (risk > 0) {
          this.damage += risk * dt;
          this.hp -= risk * dt * 22;
          if (this.hp <= 0) this._sink(battle);
        }
      }
    } else if (this.state === 'beaching') {
      this.unloadT += dt;
      if (this.unloadT > 2.0) {
        this.state = 'unloading';
        this.unloadT = 0;
        battle.unloadCraft(this);
      }
    } else if (this.state === 'unloading') {
      this.unloadT += dt;
      if (this.unloadT > 6) this.state = 'retiring';
    } else if (this.state === 'retiring') {
      this.z -= this.speed * dt * 0.95;
      this.heading = 0;
      if (this.z < -1700) this.alive = false;
      if (!this.broached && this.z > -290 && this.z < -120 && Math.random() < 0.0016 * 60 * dt) {
        this.broached = true;
        battle.emitEvent('broach', this, 'A boat hangs up on a hedgehog and broaches in the surf.');
      }
    }
  }

  _sink(battle) {
    this.state = 'sunk';
    this.alive = false;
    battle.stats.craftsLost++;
    battle.emitEvent('craft-sunk', this, `${this.unit}'s boat is hit in the shallows and swamps.`);
    const sq = this.squad;
    if (sq && sq.alive) {
      // the men get out, soaked and without their heavy kit
      sq.men = Math.max(2, Math.round(sq.men * (0.6 + Math.random() * 0.3)));
      sq.suppression = Math.min(0.95, sq.suppression + 0.5);
      sq.state = SQUAD_STATE.WADING;
      sq.x = this.x;
      sq.z = Math.min(10, Math.max(-6, this.z + 3));
      sq.movingTo = { x: this.x + rnd(-16, 16), z: rnd(44, 54) };
      battle.stats.usLanded += sq.men;
      battle.emitEvent('squad-landed', { squad: sq, craft: this });
    }
  }
}

// ---------------------------------------------------------------------------
// THE BATTLE
// ---------------------------------------------------------------------------
export class Battle {
  constructor({ clock, seed = 1 } = {}) {
    this.clock = clock;
    this.t = clock ? clock.t : 6.5 * 3600;
    this.now = 0;
    this.entities = [];
    this.squads = [];
    this.emplacements = [];
    this.vehicles = [];
    this.crafts = [];
    this.events = [];
    this.listeners = new Map();
    this.gaps = CLEARANCE_GAPS.map((g) => ({ ...g, cleared: false, progress: 0 }));
    this.objectives = OBJECTIVES.map((o) => ({ ...o }));
    this.wavesFired = new Set();
    this.shipsFired = new Set();
    this.navalWindows = (NAVAL_BARRAGE || []).map((w) => ({ ...w, fired: false }));
    this.sortiesFired = new Set();
    this.spawnQueue = [];
    this.canPlayerAct = true;
    this.navalActive = false;
    this.stats = {
      usLanded: 0, usCasualties: 0, usKilled: 0, deCasualties: 0,
      vehiclesLanded: 0, vehiclesLost: 0, craftsLost: 0, exitsOpen: 0,
      shellsFired: 0, navalRounds: 0, bombs: 0,
    };
    this._initFromLevel();
  }

  // ---- events -------------------------------------------------------------
  on(evt, fn) {
    if (!this.listeners.has(evt)) this.listeners.set(evt, []);
    this.listeners.get(evt).push(fn);
    return () => {
      const l = this.listeners.get(evt);
      if (l) this.listeners.set(evt, l.filter((f) => f !== fn));
    };
  }
  emit(evt, data) { for (const f of this.listeners.get(evt) || []) f(data); }
  emitEvent(type, entity, text) {
    const ev = { type, t: this.t, text, entity: entity ? { id: entity.id, name: entity.name } : null };
    this.events.unshift(ev);
    if (this.events.length > 240) this.events.pop();
    this.emit('event', ev);
    return ev;
  }
  emitFire(src, target, info = {}) {
    this.stats.shellsFired++;
    this.emit('fire', { src, target, ...info });
  }
  emitBlast(src, target, weapon) { this.emit('blast', { src, target, weapon }); }

  // ---- setup --------------------------------------------------------------
  _initFromLevel() {
    for (const sp of STRONGPOINTS) {
      for (const g of sp.guns) {
        const weaponKey = WEAPONS[g.weapon] ? g.weapon : 'mg34';
        const e = new Emplacement({
          x: g.x, z: g.z, y: g.y ?? heightAt(g.x, g.z),
          weapon: weaponKey,
          asset: g.asset,
          facing: g.facing,
          name: `${sp.id} — ${g.label || WEAPONS[weaponKey].name}`,
          label: g.label || `${sp.id} ${WEAPONS[weaponKey].name}`,
          nestId: sp.id,
          armed: g.armed !== false,
          armour: 80 + sp.difficulty * 160,
          hp: 240 + sp.difficulty * 700,
          orientation: 'toward-sea',
        });
        this.add(e);
      }
      // the garrison: a dug-in German squad on the crest
      const garrison = new Squad({
        side: SIDE.DE, men: sp.garrison, x: sp.x, z: sp.z, y: heightAt(sp.x, sp.z),
        name: `${sp.id} garrison`, unit: sp.id, profile: 0.25,
        weaponId: 'mg42', state: 'fighting',
      });
      garrison.cover = 0.85;
      garrison.dugIn = true;
      this.add(garrison);
    }
  }

  add(e) {
    this.entities.push(e);
    if (e.kind === 'squad') this.squads.push(e);
    else if (e.kind === 'emplacement') this.emplacements.push(e);
    else if (e.kind === 'vehicle') this.vehicles.push(e);
    else if (e.kind === 'craft') this.crafts.push(e);
    return e;
  }

  // ---- terrain / queries --------------------------------------------------
  coverAt(x, z) {
    if (z >= 30 && z < 40) return 0.66;     // against the sea wall
    if (z >= 8 && z < 58) return 0.78;      // the shingle bank
    if (z >= 58 && z < 118) return 0.28;    // beach flat, scraped scrapes
    if (z >= 118) return 0.44;              // bluff scrub and dead ground
    if (z < 8) return 0.06;                 // surf and open tidal flat
    return 0.2;
  }

  nearestEnemy(from, maxRange = 2000) {
    let best = null, bestD = maxRange;
    for (const e of this.entities) {
      if (!e.alive || e.side === from.side) continue;
      if (e.kind === 'craft') continue;
      if (e.kind === 'squad' && (e.state === SQUAD_STATE.SEA || e.state === SQUAD_STATE.DESTROYED)) continue;
      // emplacements reveal themselves by firing
      if (e.kind === 'emplacement' && e.exposure < 0.12 && e.state === 'ready') continue;
      const d = Math.hypot(e.x - from.x, e.z - from.z);
      if (d < bestD) { bestD = d; best = e; }
    }
    return best;
  }

  nearestObjective(x, z) {
    let best = null, bestD = Infinity;
    for (const o of this.objectives) {
      if (o.open) continue;
      const d = Math.hypot(o.x - x, o.z - z);
      if (d < bestD) { bestD = d; best = o; }
    }
    return best;
  }

  exposeEmplacement(e) {
    // the noise and dust of a firing gun suppresses the men near it
    for (const s of this.squads) {
      if (s.side !== SIDE.US || !s.alive) continue;
      if (s.state === SQUAD_STATE.SEA || s.state === SQUAD_STATE.DESTROYED) continue;
      const d = Math.hypot(s.x - e.x, s.z - e.z);
      if (d < 260) s.incomingPressure = Math.min(3.4, s.incomingPressure + 0.05 * (1 - d / 260));
    }
  }

  craftIngressRisk(craft) {
    let risk = 0;
    for (const e of this.emplacements) {
      if (!e.alive || !e.armed) continue;
      const d = Math.hypot(e.x - craft.x, e.z - craft.z);
      if (d < 400) risk += (400 - d) / 400 * (e.weapon.kind === 'at' ? 0.4 : 0.06);
    }
    return risk * 0.3;
  }

  // ---- fire support -------------------------------------------------------
  /** Ship main/secondary battery: fires on the nearest standing WN in its zone. */
  shipFire(ship, weaponId, rounds) {
    const w = WEAPONS[weaponId];
    if (!w) return 0;
    let hitCount = 0;
    for (let i = 0; i < rounds; i++) {
      this.stats.navalRounds++;
      // the target list: any standing gun, weighted toward the ship's assigned nest
      const live = this.emplacements.filter((e) => e.alive);
      if (!live.length) break;
      let target = live.find((e) => e.nestId === ship.target);
      if (!target) target = live[Math.floor(Math.random() * live.length)];
      // spotting error: the first salvo walks in, then the ship gets the range
      const err = rnd(6, 34) * (i < rounds * 0.4 ? 1.6 : 0.7);
      const ang = Math.random() * Math.PI * 2;
      const ix = target.x + Math.cos(ang) * err;
      const iz = target.z + Math.sin(ang) * err;
      const near = this.emplacements.filter((e) => e.alive && Math.hypot(e.x - ix, e.z - iz) < 34);
      for (const e of near) {
        e.hit(w.damage * (0.55 + Math.random() * 0.8) * (1 - Math.hypot(e.x - ix, e.z - iz) / 34), 'naval', this.now);
        hitCount++;
      }
      this.emit('blast', { src: ship, target: { x: ix, z: iz }, weapon: w, naval: true });
    }
    return hitCount;
  }

  airStrike(weaponId, center, count) {
    const w = WEAPONS[weaponId];
    if (!w) return 0;
    this.stats.bombs += count;
    let hits = 0;
    for (let i = 0; i < count; i++) {
      const err = rnd(0, w.dispersion || 60);
      const ang = Math.random() * Math.PI * 2;
      const ix = center.x + Math.cos(ang) * err;
      const iz = center.z + Math.sin(ang) * err;
      const near = this.emplacements.filter((e) => e.alive && Math.hypot(e.x - ix, e.z - iz) < 40);
      for (const e of near) {
        e.hit(w.damage * (0.5 + Math.random() * 0.9), 'bomb', this.now);
        hits++;
      }
      this.emit('blast', { src: null, target: { x: ix, z: iz }, weapon: w, air: true });
    }
    return hits;
  }

  _fireSupport() {
    // ships: each fires its opening bombardment once, then destroyers support the beach
    for (const ship of FIRE_SUPPORT) {
      const key = `open-${ship.id}`;
      if (this.shipsFired.has(key)) continue;
      if (clockToSeconds(ship.arrives) > this.t) continue;
      this.shipsFired.add(key);
      const rounds = ship.weapon === 'naval14' ? 14 : 10;
      this.shipFire(ship, ship.weapon, rounds);
      this.emitEvent('naval-strike', ship, `${ship.name} opens fire on ${ship.target}.`);
    }
    // scheduled bombardment windows
    for (const win of this.navalWindows) {
      if (win.fired) continue;
      if (clockToSeconds(win.to ?? win.from) > this.t) continue;
      win.fired = true;
      for (const ship of FIRE_SUPPORT) {
        const rounds = ship.weapon === 'naval14' ? 8 : 6;
        this.shipFire(ship, ship.id === 'frankford' || ship.id === 'mccook' || ship.id === 'harding' || ship.id === 'thompson' ? 'naval5' : 'naval14', rounds);
      }
      this.emitEvent('naval-strike', null, 'The fleet shifts to observed fire on the bluff positions.');
    }
    // destroyers keep ranging on the closest standing nest after 09:50
    if (this.t > clockToSeconds('09:50') && Math.floor(this.t / 180) !== Math.floor((this.t - 40) / 180)) {
      for (const id of ['harding', 'mccook', 'frankford', 'thompson']) {
        const ship = FIRE_SUPPORT.find((x) => x.id === id);
        if (ship) this.shipFire(ship, 'naval5', 4);
      }
    }
    // aircraft
    for (const s of SORTIES) {
      if (this.sortiesFired.has(s.id)) continue;
      if (clockToSeconds(s.t) > this.t) continue;
      this.sortiesFired.add(s.id);
      const center = {
        x: s.target.x + rnd(-1, 1) * (s.drift || 0),
        z: s.target.z + rnd(-1, 1) * (s.drift || 0),
      };
      this.airStrike(s.weapon, center, s.n);
      this.emitEvent('air-strike', null, s.label);
    }
  }

  // ---- waves --------------------------------------------------------------
  launchWave(wave) {
    for (const c of wave.craft) {
      this.spawnQueue.push({ at: this.now + (c.delay || 0) / 6, craft: { ...c, wave: wave.id } });
    }
    this.wavesFired.add(wave.id);
    this.emitEvent('wave', null, `${wave.name} begins the run-in.`);
  }

  _processQueue() {
    this.spawnQueue.sort((a, b) => a.at - b.at);
    while (this.spawnQueue.length && this.spawnQueue[0].at <= this.now) {
      this.launchCraft(this.spawnQueue.shift().craft);
    }
  }

  launchCraft(c) {
    const startX = c.x + rnd(-8, 8);
    const boat = new Craft({
      x: startX, z: -2000 + rnd(-60, 60),
      targetX: c.x, unit: c.unit, asset: 'lcvp',
      name: `${c.unit} boat`,
    });
    const squad = new Squad({
      side: SIDE.US, men: c.men, x: startX, z: -2000,
      name: c.unit, unit: c.unit, regiment: c.regiment || '',
      engineer: !!c.engineer,
      state: SQUAD_STATE.SEA, profile: 0.95,
      weaponId: 'm1garand',
    });
    boat.squad = squad;
    this.add(boat);
    this.add(squad);
    this.emit('craft-spawn', boat);
    return boat;
  }

  unloadCraft(craft) {
    const sq = craft.squad;
    if (!sq || !sq.alive) return;
    sq.x = craft.x;
    sq.z = craft.z + 2;
    sq.state = SQUAD_STATE.BEACH;
    sq.movingTo = { x: craft.targetX + rnd(-12, 12), z: rnd(44, 56) };
    sq.target = null;
    // a few men drown in the shallows under their kit
    const drown = Math.round(rnd(0, 1.3) * (craft.damage > 0.5 ? 1.6 : 1));
    if (drown > 0) sq.hit(drown, 'drowned', this.now);
    this.stats.usLanded += sq.men;
    this.emit('squad-landed', { squad: sq, craft });
  }

  // ---- engineers ----------------------------------------------------------
  engineerAction(squad, dt = 1) {
    let gap = null, best = 46;
    for (const g of this.gaps) {
      if (g.cleared) continue;
      const d = Math.abs(g.x - squad.x);
      if (d < best) { best = d; gap = g; }
    }
    if (!gap) return;
    // combat engineers work the lane under fire; suppression slows them badly
    // a demo team needs ~6–10 minutes on a lane under fire
    const rate = (1 / 520) * (squad.men / squad.maxMen) * Math.max(0.12, 1 - squad.suppression * 0.85);
    gap.progress = Math.min(1, gap.progress + rate * dt);
    if (gap.progress >= 1) {
      gap.cleared = true;
      this.emitEvent('gap-cleared', squad, `${gap.id} blown open by ${squad.unit}.`);
      this.emit('gap-cleared', gap);
    }
  }

  openExit(objId) {
    const o = this.objectives.find((x) => x.id === objId);
    if (!o || o.open) return;
    o.open = true;
    this.stats.exitsOpen++;
    this.emitEvent('exit-open', null, `${o.label} is open. ${o.unlocks} released.`);
    this.emit('exit-open', o);
  }

  // ---- player orders ------------------------------------------------------
  orderSquad(squad, target) {
    if (!squad || !squad.alive) return;
    squad.target = target;
    squad.state = SQUAD_STATE.ADVANCING;
    squad.actionTimer = 0.2;
  }

  orderSuppress(emplacement) {
    for (const s of this.squads) {
      if (s.side === SIDE.US && s.alive) s.target = emplacement;
    }
  }

  callNavalStrike(weaponId, target, shipName = 'destroyer') {
    const w = WEAPONS[weaponId];
    if (!w) return null;
    this.stats.navalRounds++;
    this.emit('naval-strike', { weapon: w, target, shipName });
    // resolve shortly after (the renderer schedules the visual impact)
    for (const e of this.emplacements) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - target.x, e.z - target.z);
      if (d < 42) e.hit(w.damage * (1 - d / 42), 'naval', this.now);
    }
    return { weapon: w, target };
  }

  callAirStrike(target, { count = 3, weapon = 'bomb500' } = {}) {
    this.stats.bombs += count;
    this.emit('air-strike', { target, count, weapon: WEAPONS[weapon] });
  }

  // ---- main update --------------------------------------------------------
  update(dtReal, speed = 1) {
    // dtReal is seconds of wall-clock time; one real minute of battle is 60× that
    const dt = dtReal * 60 * speed;
    this.t = this.clock ? this.clock.t : this.t + dt;
    this.now += dt;

    // waves fire on the clock
    for (const w of WAVES) {
      if (this.wavesFired.has(w.id)) continue;
      if (clockToSeconds(w.t) <= this.t) this.launchWave(w);
    }
    this._processQueue();
    this._fireSupport();

    // fixed sub-steps keep the model stable at 32×
    const MAX_STEP = 2.5;
    const substeps = Math.min(24, Math.max(1, Math.ceil(dt / MAX_STEP)));
    const sub = dt / substeps;
    for (let step = 0; step < substeps; step++) {
      for (const e of this.entities) {
        if (e.alive) e.update(sub, this);
      }
    }

    // retire craft that got away
    for (const c of this.crafts) {
      if (c.alive && c.state === 'retiring' && c.z < -1650) c.alive = false;
    }

    // objectives: an exit opens when its guarding nest is gone and troops are on the ground
    for (const o of this.objectives) {
      if (o.open) continue;
      const guards = this.emplacements.filter((e) => e.nestId === o.guardedBy && e.alive);
      const attackers = this.squads.filter((s) => s.alive && s.side === SIDE.US
        && (s.state === SQUAD_STATE.FIGHTING || s.state === SQUAD_STATE.ADVANCING)
        && Math.hypot(s.x - o.x, s.z - o.z) < 95);
      if (!guards.length && attackers.length) {
        o.progress = Math.min(1, o.progress + 0.012 * dt * attackers.length);
        if (o.progress >= 1) this.openExit(o.id);
      }
    }

    // stats roll-up
    const us = this.squads.filter((s) => s.side === SIDE.US);
    this.stats.usCasualties = us.reduce((a, s) => a + s.casualties, 0);
    this.stats.usKilled = Math.round(this.stats.usCasualties * 0.42);
    this.stats.deCasualties = this.squads.filter((s) => s.side === SIDE.DE)
      .reduce((a, s) => a + s.casualties, 0);
    this.stats.vehiclesLanded = this.vehicles.filter((v) => v.state !== 'afloat' && v.state !== 'sunk').length;
    this.stats.vehiclesLost = this.vehicles.filter((v) => !v.alive || v.state === 'sunk').length;
    this.stats.craftsLost = this.crafts.filter((c) => !c.alive || c.state === 'sunk').length;
  }

  snapshot() {
    return {
      t: this.t,
      stats: { ...this.stats },
      objectives: this.objectives.map((o) => ({ id: o.id, open: o.open, progress: o.progress })),
      squads: this.squads.filter((s) => s.alive).length,
      emplacements: this.emplacements.filter((e) => e.alive).length,
      gaps: this.gaps.filter((g) => g.cleared).length,
    };
  }
}

export { SQUAD_STATE };
