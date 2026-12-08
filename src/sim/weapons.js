// ---------------------------------------------------------------------------
// sim/weapons.js — weapon data cards + hit resolution
//
// Every weapon used in the sim is defined here with the numbers from
// docs/RESEARCH.md. `resolve*()` functions are pure: they take a distance, an
// aim error and a target descriptor and return the outcome, so the battle math
// is testable outside the renderer.
// ---------------------------------------------------------------------------
import { rnd } from '../lib/geo.js';

/** @typedef {{id:string, name:string, kind:string, damage:number, rof:number,
 *  range:number, dispersion:number, antiAir:boolean, blast:number, minRange?:number}} Weapon
 */

const B = (o) => o;

export const WEAPONS = {
  // --------------------------------------------------------------- German
  mg42: B({
    id: 'mg42', name: 'MG 42', kind: 'mg', damage: 7, rof: 1100, burst: 25,
    range: 1400, dispersion: 4.2, penetratesCover: 0.28, antiAir: false, blast: 0,
    ammo: 1200, note: 'Aim is area fire. Suppresses hard, kills on the flanks.',
  }),
  mg34: B({
    id: 'mg34', name: 'MG 34', kind: 'mg', damage: 7, rof: 800, burst: 22,
    range: 1300, dispersion: 4.6, penetratesCover: 0.26, antiAir: true, blast: 0, ammo: 900,
  }),
  twinmg: B({
    id: 'twinmg', name: 'Twin MG 34 (AA)', kind: 'mg', damage: 8, rof: 1600, burst: 30,
    range: 1400, dispersion: 4.4, penetratesCover: 0.3, antiAir: true, blast: 0, ammo: 1600,
    note: 'The Doppellafette on the crest. Two barrels, enfilading the shingle.',
  }),
  mgnest: B({
    id: 'mgnest', name: 'MG 34 nest', kind: 'mg', damage: 7, rof: 800, burst: 24,
    range: 1200, dispersion: 4.0, penetratesCover: 0.3, antiAir: true, blast: 0, ammo: 900,
  }),
  pak38: B({
    id: 'pak38', name: '5 cm PaK 38', kind: 'at', damage: 55, rof: 12, burst: 1,
    range: 1800, dispersion: 1.4, penetratesCover: 1, antiAir: false, blast: 18, ammo: 60,
    note: 'Point it at the beach: a Higgins boat at 800 m is a certainty. A Sherman at 500 m is not.',
  }),
  kwk39: B({
    id: 'kwk39', name: '5 cm KwK 39 L/60', kind: 'at', damage: 68, rof: 14, burst: 1,
    range: 2000, dispersion: 1.0, penetratesCover: 1, antiAir: false, blast: 20, ammo: 80,
    note: 'The casemate guns. Enfilade fire along the beach, so every round passes through the queue of men.',
  }),
  feld75: B({
    id: 'feld75', name: '7.5 cm field gun', kind: 'at', damage: 96, rof: 8, burst: 1,
    range: 3000, dispersion: 2.0, penetratesCover: 1, antiAir: false, blast: 38, ammo: 45,
  }),
  pak38mm: B({
    id: 'pak38mm', name: '5 cm fortress mortar', kind: 'mortar', damage: 30, rof: 10, burst: 1,
    range: 700, minRange: 40, dispersion: 9, penetratesCover: 0.1, antiAir: false, blast: 26, ammo: 120,
  }),
  grw34: B({
    id: 'grw34', name: '8 cm GrW 34', kind: 'mortar', damage: 38, rof: 15, burst: 1,
    range: 2400, minRange: 120, dispersion: 16, penetratesCover: 0.06, antiAir: false, blast: 32, ammo: 160,
    note: 'Area fire on the dead ground behind the seawall. Kills through the top of the position.',
  }),
  flak38: B({
    id: 'flak38', name: '2 cm Flak 38', kind: 'auto', damage: 12, rof: 420, burst: 30,
    range: 2500, dispersion: 2.6, penetratesCover: 0.5, antiAir: true, blast: 4, ammo: 400,
  }),
  houtteville: B({
    id: 'houtteville', name: 'Houtteville 105 mm battery', kind: 'artillery', damage: 130, rof: 0.25, burst: 1,
    range: 8000, minRange: 300, dispersion: 38, penetratesCover: 0.02, antiAir: false, blast: 60, ammo: 20,
    note: 'Off-map. Fires on pre-registered beach targets until ammunition runs out at noon.',
  }),
  nebelwerfer: B({
    id: 'nebelwerfer', name: 'Nebelwerfer 41 (15 cm)', kind: 'rocket', damage: 90, rof: 6, burst: 6,
    range: 6000, minRange: 400, dispersion: 60, penetratesCover: 0.02, antiAir: false, blast: 50, ammo: 24,
  }),
  r35gun: B({ id: 'r35gun', name: '37 mm SA18 (turret)', kind: 'at', damage: 30, rof: 10, burst: 1, range: 900, dispersion: 3.4, penetratesCover: 0.8, antiAir: false, blast: 8, ammo: 90 }),

  // ---------------------------------------------------------------- Allied
  m1garand: B({ id: 'm1garand', name: 'M1 Garand', kind: 'rifle', damage: 9, rof: 24, burst: 8, range: 450, dispersion: 5.5, penetratesCover: 0.1, antiAir: false, blast: 0, ammo: 80 }),
  bar: B({ id: 'bar', name: 'BAR M1918A2', kind: 'mg', damage: 9, rof: 500, burst: 20, range: 550, dispersion: 4.8, penetratesCover: 0.18, antiAir: false, blast: 0, ammo: 240 }),
  m1919: B({ id: 'm1919', name: '.30 cal M1919', kind: 'mg', damage: 8, rof: 500, burst: 25, range: 900, dispersion: 3.8, penetratesCover: 0.2, antiAir: false, blast: 0, ammo: 500 }),
  thompson: B({ id: 'thompson', name: 'M1A1 Thompson', kind: 'smg', damage: 8, rof: 700, burst: 20, range: 150, dispersion: 8, penetratesCover: 0.05, antiAir: false, blast: 0, ammo: 180 }),
  m2fifty: B({ id: 'm2fifty', name: '.50 cal M2', kind: 'hmg', damage: 14, rof: 500, burst: 30, range: 1600, dispersion: 3.0, penetratesCover: 0.4, antiAir: true, blast: 0, ammo: 600 }),
  m3gun: B({ id: 'm3gun', name: '75 mm M3 (Sherman)', kind: 'tank', damage: 80, rof: 8, burst: 1, range: 2200, dispersion: 1.2, penetratesCover: 1, antiAir: false, blast: 34, ammo: 90 }),
  m6gun: B({ id: 'm6gun', name: '37 mm M6 (Stuart)', kind: 'tank', damage: 30, rof: 12, burst: 1, range: 1200, dispersion: 2.0, penetratesCover: 0.9, antiAir: false, blast: 10, ammo: 100 }),
  fivetenfive: B({ id: 'fivetenfive', name: '105 mm M2 howitzer', kind: 'artillery', damage: 120, rof: 3, burst: 1, range: 11000, minRange: 400, dispersion: 30, penetratesCover: 0.02, antiAir: false, blast: 55, ammo: 60 }),
  naval5: B({ id: 'naval5', name: '5"/38 naval gun', kind: 'naval', damage: 150, rof: 15, burst: 1, range: 16000, minRange: 300, dispersion: 12, penetratesCover: 1, antiAir: true, blast: 48, ammo: 200,
    note: 'The most accurate Allied fire of the day. From 1 000 yd it can put a round through an embrasure.' }),
  naval14: B({ id: 'naval14', name: '14"/45 battleship gun', kind: 'naval', damage: 400, rof: 2, burst: 1, range: 20000, minRange: 800, dispersion: 45, penetratesCover: 1, antiAir: false, blast: 140, ammo: 40 }),
  bomb500: B({ id: 'bomb500', name: '500 lb bomb (P-47)', kind: 'bomb', damage: 220, rof: 0.2, burst: 2, range: 0, dispersion: 55, penetratesCover: 1, antiAir: false, blast: 110, ammo: 2 }),
  bombMedium: B({ id: 'bombMedium', name: '250 lb bomb (B-26)', kind: 'bomb', damage: 160, rof: 0.2, burst: 3, range: 0, dispersion: 90, penetratesCover: 1, antiAir: false, blast: 90, ammo: 3 }),
  bangalore: B({ id: 'bangalore', name: 'Bangalore torpedo', kind: 'demo', damage: 40, rof: 0.5, burst: 1, range: 14, dispersion: 1.5, penetratesCover: 0, antiAir: false, blast: 26, ammo: 2 }),
  satchel: B({ id: 'satchel', name: 'Satchel charge', kind: 'demo', damage: 160, rof: 0.3, burst: 1, range: 12, dispersion: 2, penetratesCover: 1, antiAir: false, blast: 55, ammo: 2 }),
};

/**
 * Resolve a small-arms or direct-fire burst.
 * @param {Weapon} weapon
 * @param {object} o
 * @param {number} o.range        metres to target
 * @param {number} o.targetRadius metres of target spread (squad in the open ≈ 6)
 * @param {number} o.cover        0..1, of the target position
 * @param {number} o.aimError     0..1, from suppression / movement / observer state
 * @param {number} o.profile      0..1, 0 = prone behind sandbags, 1 = standing in the open
 * @returns {{hits:number, suppression:number, kills:number, effect:string}}
 */
export function resolveDirectFire(weapon, { range = 100, targetRadius = 6, cover = 0, aimError = 0.2, profile = 0.5, targetArmour = 0 } = {}) {
  const usable = range <= weapon.range;
  if (!usable) return { hits: 0, suppression: 0, kills: 0, effect: 'out-of-range' };
  // fraction of a burst that lands on target
  const spread = weapon.dispersion * (1 + range / Math.max(200, weapon.range)) * (1 + aimError * 2.2);
  const onTarget = Math.max(0.02, (targetRadius + 2) / (targetRadius + spread));
  const burstPower = weapon.burst * onTarget * (weapon.kind === 'rifle' ? 1 : 1);
  // cover reduces lethality but not suppression (that is the whole point of cover)
  const coverFactor = Math.max(0.06, 1 - cover * (1 - weapon.penetratesCover));
  const profileFactor = 0.35 + profile * 0.9;
  const lethal = burstPower * 0.06 * coverFactor * profileFactor;

  let hits = 0, kills = 0;
  const shots = Math.round(burstPower);
  for (let i = 0; i < Math.min(shots, 60); i++) {
    if (Math.random() < 0.18 * coverFactor * profileFactor) {
      hits++;
      if (Math.random() < 0.22) kills++;
    }
  }
  if (targetArmour > 0) {
    // small arms cannot hurt armour, only suppress the crew
    const pen = weapon.damage / (targetArmour + 1);
    hits = pen > 0.9 ? Math.round(hits * pen) : 0;
    kills = Math.round(hits * 0.08);
  }
  const suppression = Math.min(1, 0.12 + lethal * 0.36 + (weapon.blast > 20 ? 0.25 : 0));
  return { hits, kills, suppression, effect: hits > 0 ? 'hit' : 'suppressed' };
}

/**
 * Resolve a direct anti-tank / tank gun shot at a vehicle.
 * @returns {{penetrated:boolean, damage:number, effect:string}}
 */
export function resolveAntiTank(weapon, { range = 500, targetArmour = 51, aspect = 'front', aimError = 0.2 } = {}) {
  if (range > weapon.range) return { penetrated: false, damage: 0, effect: 'out-of-range' };
  const aspectFactor = aspect === 'front' ? 1 : aspect === 'side' ? 0.62 : 0.5;
  const falloff = Math.max(0.28, 1 - range / (weapon.range * 1.6));
  // `damage` on AT cards is the effective penetration in mm at point-blank range
  const pen = weapon.damage * falloff * (1 - aimError * 0.8) * aspectFactor;
  const dv = targetArmour * (0.92 + Math.random() * 0.16);
  const penetrated = pen > dv;
  return {
    penetrated,
    damage: penetrated ? Math.max(12, Math.round(weapon.damage * 0.9)) : 0,
    suppression: penetrated ? 0 : 0.35,
    effect: penetrated ? 'penetration' : 'ricochet',
  };
}

/**
 * Artillery / mortar / bomb splash. Kills inside the blast radius with a
 * falloff, and is the main suppressor of the beach.
 */
export function resolveBlast(weapon, { radius = 0, targetRadius = 6, cover = 0, profile = 0.5 } = {}) {
  const lethalRadius = Math.max(2, weapon.blast * 0.55);
  const dist = Math.max(0, radius - targetRadius * 0.6);
  const exposure = Math.exp(-Math.pow(dist / lethalRadius, 1.6));
  const coverFactor = Math.max(0.05, 1 - cover * 0.85);
  const kills = Math.round(exposure * coverFactor * (profile + 0.4) * (weapon.damage / 10));
  const suppression = Math.min(1, 0.3 + exposure * 0.85);
  return { kills, suppression, effect: kills > 0 ? 'killed' : 'suppressed', exposure };
}

/** Effective range-to-beach for a position at (x, z): how much of the flat it can see. */
export function fireLaneFrom(x, z, h) {
  // a bunker on the bluff sees roughly 4x its height along the beach
  return { length: h * 14, width: h * 5 };
}

/** German ammunition clock: Houtteville runs short at noon. */
export function germanAmmoState(clockT) {
  const noon = 12 * 3600;
  if (clockT < noon) return 1;
  const hrsAfter = (clockT - noon) / 3600;
  return Math.max(0.08, 1 - hrsAfter * 0.42);
}

/** American ammunition: plenty of small arms, tank shells constrained. */
export function alliedAmmoState(clockT) {
  const h = 6.5 * 3600;
  return clockT < h ? 0.2 : 1;
}
