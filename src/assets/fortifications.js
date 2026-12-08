// ---------------------------------------------------------------------------
// assets/fortifications.js — Atlantic Wall structures
//
// Every builder returns a THREE.Group positioned so the ORIGIN IS THE GROUND
// PLANE at the centre of the structure. Front (+Z) is the direction of fire.
//
// Structures (per docs/RESEARCH.md §2):
//   H669  field-gun casemate, 60° embrasure, 7.5 cm enfilade gun
//   R667  Kleinstschartenstand, 5 cm KwK, thick side wall to sea, 1.5 m concrete
//   H667  wider "garage" gun casemate
//   Vf58c Tobruk  MG ring-stand
//   Vf61a Tobruk  5 cm fortress mortar
//   Vf67 Panzerstellung  Tobruk with a tank turret
//   R501/R502  group shelters on the crest
//   R613 artillery observation post (bell) for Houtteville spotting
//   open pedestal 5 cm PaK 38 emplacement, 2 cm Flak 38 pedestal
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { PAL } from '../lib/palette.js';
import { Kit, TAU, DEG } from '../lib/geo.js';
import { buildR35Turret } from './vehicles.js';

const DISP = (kit, w = 1.2, h = 0.5, d = 1.2, y = 0) => {
  // dark firing slit / embrasure cut into a wall
  kit.box(w, h, d, PAL.embrasure, { y });
};

/** Weathering: a few concrete spall + rust patches around a bunker base. */
function weatherBase(kit) {
  kit.box(0.02, 0.02, 0.02, PAL.concreteStain, { x: 0, y: 0, z: 0 }); // keeps merge order deterministic
}

/**
 * Regelbau R667 — small enfilade casemate for a 5 cm KwK.
 * 6.8 × 6.4 m, 1.5 m walls. `facing` is handled by the caller.
 */
export function buildR667({ side = 1 } = {}) {
  const g = new THREE.Group();
  g.name = 'R667 casemate';
  const k = new Kit();
  const W = 6.8, D = 6.4, H = 2.7, T = 1.5;
  // main body
  k.box(W, H, D, PAL.concrete, { y: H / 2 });
  // roof slab, slightly overhanging
  k.box(W + 0.4, 0.35, D + 0.4, PAL.concreteDark, { y: H + 0.12 });
  // massive seaward wing wall (the R667 signature)
  k.box(0.9, H + 0.9, D + 2.6, PAL.concrete, { x: -side * (W / 2 + 0.25), y: (H + 0.9) / 2, z: 0.6 });
  // embrasure on the firing side
  DISP(k, 1.5, 0.55, 0.9, 1.55);
  k.box(1.9, 0.35, 0.5, PAL.concreteDark, { y: 1.95, z: D / 2 + 0.1 });
  // stepped lip below the slit
  k.box(2.1, 0.5, 0.9, PAL.concrete, { y: 0.3, z: D / 2 + 0.2 });
  // rear entrance + steel door recess
  k.box(1.2, 1.9, 0.4, PAL.concreteShadow, { y: 0.95, z: -D / 2 - 0.1 });
  k.box(0.95, 1.75, 0.12, PAL.steelDoor, { y: 0.9, z: -D / 2 - 0.28 });
  k.box(0.1, 0.4, 0.1, PAL.gunmetal, { x: 0.3, y: 0.9, z: -D / 2 - 0.36 });
  // rear protective corridor walls
  k.box(0.5, 1.5, 2.2, PAL.concrete, { x: -0.9, y: 0.75, z: -D / 2 - 1.1 });
  k.box(0.5, 1.5, 2.2, PAL.concrete, { x: 0.9, y: 0.75, z: -D / 2 - 1.1 });
  // 5 cm KwK on pedestal inside the embrasure
  k.cyl(0.5, 0.55, 0.9, 12, PAL.concreteDark, { y: 0.45, z: D / 2 - 0.9 });
  k.box(0.75, 0.5, 0.8, PAL.feldgrau, { y: 1.1, z: D / 2 - 0.9 });
  k.cyl(0.05, 0.06, 2.2, 7, PAL.barrelSteel, { y: 1.2, z: D / 2 - 0.9 + 1.1, rx: Math.PI / 2 });
  k.box(0.6, 0.5, 0.08, PAL.flakShield, { y: 1.25, z: D / 2 - 0.35 });
  // camouflage netting posts
  for (const [x, z] of [[-2.6, -2.6], [2.6, -2.6], [-2.6, 2.4], [2.6, 2.4]]) {
    k.cyl(0.05, 0.05, 0.5, 5, PAL.woodPostDark, { x, y: H + 0.45, z });
  }
  k.box(W - 0.4, 0.04, D - 0.4, PAL.hedgeDark, { y: H + 0.65 });
  weatherBase(k);
  const m = k.mesh();
  g.add(m);
  g.userData.muzzle = new THREE.Object3D();
  g.userData.muzzle.position.set(0, 1.2, D / 2 + 1.2);
  g.add(g.userData.muzzle);
  g.userData.kind = 'casemate';
  g.userData.armour = 99;
  return g;
}

/** Regelbau H669 — field-gun casemate with a tall 60° embrasure. */
export function buildH669({ armed = true, gunType = '75mm' } = {}) {
  const g = new THREE.Group();
  g.name = 'H669 casemate';
  const k = new Kit();
  const W = 8.6, D = 7.4, H = 3.2, T = 2.1;
  k.box(W, H, D, PAL.concrete, { y: H / 2 });
  k.box(W + 0.6, 0.4, D + 0.6, PAL.concreteDark, { y: H + 0.15 });
  // wide angled embrasure (gap between cheek blocks)
  k.box(2.9, 1.0, 0.6, PAL.embrasure, { y: 1.75, z: D / 2 });
  // cheek blocks around the embrasure
  k.box(2.4, H, 1.2, PAL.concrete, { x: -(2.9 / 2 + 1.2), y: H / 2, z: D / 2 - 0.6 });
  k.box(2.4, H, 1.2, PAL.concrete, { x: (2.9 / 2 + 1.2), y: H / 2, z: D / 2 - 0.6 });
  k.box(2.9, H - 2.1, 1.2, PAL.concrete, { y: H - (H - 2.1) / 2, z: D / 2 - 0.6 });
  // interior floor slope / gun platform
  k.box(5.5, 0.5, 3.0, PAL.concreteShadow, { y: 0.25, z: 0.3 });
  if (armed) {
    // 7.5 cm field gun on a pedestal mount (Belgian 7.5 cm in German service)
    k.cyl(0.7, 0.8, 0.5, 12, PAL.steelDoor, { y: 0.45, z: 0.6 });
    k.box(0.9, 0.7, 1.0, PAL.feldgrau, { y: 0.95, z: 0.6 });
    k.cyl(0.06, 0.08, 3.0, 8, PAL.barrelSteel, { y: 1.25, z: 2.2, rx: Math.PI / 2 });
    k.box(1.2, 0.9, 0.12, PAL.flakShield, { y: 1.2, z: 1.25 });
  } else {
    // unfinished — shuttering and rebar
    for (let i = 0; i < 6; i++) {
      k.cyl(0.02, 0.02, 0.8, 4, PAL.hedgehogRust, { x: -1.2 + i * 0.5, y: H + 0.5, z: D / 2 - 0.3 });
    }
    k.box(2.8, 0.1, 0.1, PAL.woodPost, { y: H + 0.8, z: D / 2 - 0.2 });
  }
  // rear door
  k.box(1.3, 2.0, 0.4, PAL.concreteShadow, { y: 1.0, z: -D / 2 - 0.1 });
  k.box(1.0, 1.85, 0.12, PAL.steelDoor, { y: 0.95, z: -D / 2 - 0.3 });
  // camouflage
  for (const [x, z] of [[-3.4, -3.0], [3.4, -3.0], [-3.4, 2.6], [3.4, 2.6]]) {
    k.cyl(0.05, 0.05, 0.5, 5, PAL.woodPostDark, { x, y: H + 0.5, z });
  }
  k.box(W - 0.6, 0.05, D - 0.6, PAL.hedgeDark, { y: H + 0.72 });
  weatherBase(k);
  g.add(k.mesh());
  g.userData.muzzle = new THREE.Object3D();
  g.userData.muzzle.position.set(0, 1.25, D / 2 + 1.6);
  g.add(g.userData.muzzle);
  g.userData.kind = 'casemate';
  g.userData.armed = armed;
  g.userData.gunType = gunType;
  g.userData.armour = 120;
  return g;
}

/** Regelbau H667 — wide "garage" gun casemate. */
export function buildH667({ armed = true } = {}) {
  const g = new THREE.Group();
  g.name = 'H667 casemate';
  const k = new Kit();
  const W = 9.6, D = 7.0, H = 3.0;
  k.box(W, H, D, PAL.concrete, { y: H / 2 });
  k.box(W + 0.5, 0.4, D + 0.5, PAL.concreteDark, { y: H + 0.15 });
  k.box(3.6, 1.3, 0.7, PAL.embrasure, { y: 1.7, z: D / 2 });
  k.box(2.6, H, 1.4, PAL.concrete, { x: -3.4, y: H / 2, z: D / 2 - 0.7 });
  k.box(2.6, H, 1.4, PAL.concrete, { x: 3.4, y: H / 2, z: D / 2 - 0.7 });
  k.box(3.6, 0.9, 1.4, PAL.concrete, { y: 2.55, z: D / 2 - 0.7 });
  if (armed) {
    k.cyl(0.06, 0.075, 2.8, 8, PAL.barrelSteel, { y: 1.4, z: 2.3, rx: Math.PI / 2 });
    k.box(0.9, 0.7, 0.9, PAL.feldgrau, { y: 1.15, z: 0.8 });
  }
  k.box(1.4, 2.0, 0.4, PAL.concreteShadow, { y: 1.0, z: -D / 2 - 0.1 });
  k.box(1.1, 1.9, 0.1, PAL.steelDoor, { y: 0.95, z: -D / 2 - 0.28 });
  weatherBase(k);
  g.add(k.mesh());
  g.userData.muzzle = new THREE.Object3D();
  g.userData.muzzle.position.set(0, 1.4, D / 2 + 1.5);
  g.add(g.userData.muzzle);
  g.userData.kind = 'casemate';
  g.userData.armour = 120;
  return g;
}

/**
 * Vf 58c Tobruk — MG ring-stand with a concrete ring, armoured shield and a
 * sunken crew niche. `armed` false leaves an empty ring (documented on WN-66).
 */
export function buildTobrukMG({ armed = true } = {}) {
  const g = new THREE.Group();
  g.name = 'Vf58c Tobruk';
  const k = new Kit();
  // ring
  k.cyl(1.55, 1.7, 0.9, 16, PAL.concrete, { y: 0.45 });
  k.cyl(1.15, 1.15, 0.95, 16, PAL.concreteShadow, { y: 0.42 });
  // stepped recess at the bottom of the ring
  k.cyl(0.95, 0.95, 0.2, 16, PAL.concreteDark, { y: 0.1 });
  // crew shelter arm behind the ring
  k.box(1.5, 1.1, 1.6, PAL.concrete, { z: -1.9, y: 0.55 });
  k.box(1.7, 0.15, 1.8, PAL.concreteDark, { z: -1.9, y: 1.12 });
  k.box(0.55, 0.9, 0.1, PAL.steelDoor, { z: -2.72, y: 0.45 });
  if (armed) {
    // MG 34 on a ring mount with an armoured shield
    k.cyl(0.12, 0.14, 0.8, 8, PAL.gunmetal, { y: 0.85 });
    k.box(0.7, 0.55, 0.12, PAL.flakShield, { y: 1.05, z: 0.35 });
    k.box(0.08, 0.08, 0.6, PAL.gunmetal, { y: 1.05, z: 0.7 });
    k.box(0.12, 0.16, 0.2, PAL.gunmetal, { y: 1.05, z: 0.32 });
  }
  weatherBase(k);
  g.add(k.mesh());
  g.userData.kind = 'tobruk';
  g.userData.muzzle = new THREE.Object3D();
  g.userData.muzzle.position.set(0, 1.05, 1.0);
  g.add(g.userData.muzzle);
  g.userData.armour = 60;
  return g;
}

/** Vf 61a Tobruk — 5 cm fortress mortar. */
export function buildTobrukMortar({ armed = true } = {}) {
  const g = new THREE.Group();
  g.name = 'Vf61a Tobruk';
  const k = new Kit();
  k.cyl(1.35, 1.5, 0.8, 16, PAL.concrete, { y: 0.4 });
  k.cyl(0.85, 0.85, 0.85, 16, PAL.concreteShadow, { y: 0.38 });
  k.cyl(0.5, 0.55, 0.25, 12, PAL.concreteDark, { y: 0.16 });
  k.box(1.3, 1.0, 1.4, PAL.concrete, { z: -1.8, y: 0.5 });
  k.box(1.5, 0.15, 1.6, PAL.concreteDark, { z: -1.8, y: 1.05 });
  if (armed) {
    // short, fat mortar barrel angled skyward
    k.cyl(0.11, 0.13, 0.9, 8, PAL.barrelSteel, { y: 0.95, rx: -0.55 });
    k.box(0.35, 0.18, 0.35, PAL.feldgrau, { y: 0.55 });
  }
  weatherBase(k);
  g.add(k.mesh());
  g.userData.kind = 'tobruk';
  g.userData.mortar = true;
  g.userData.armour = 60;
  return g;
}

/**
 * Vf 67 Panzerstellung — larger Tobruk carrying a Renault R35 turret.
 * Returns the group, with the turret as a named child so it can rotate.
 */
export function buildPanzerstellung({ turret = true } = {}) {
  const g = new THREE.Group();
  g.name = 'Vf67 Panzerstellung';
  const k = new Kit();
  k.cyl(2.0, 2.2, 0.9, 18, PAL.concrete, { y: 0.45 });
  k.cyl(1.35, 1.35, 1.0, 18, PAL.concreteShadow, { y: 0.32 });
  k.box(1.8, 1.2, 1.9, PAL.concrete, { z: -2.4, y: 0.6 });
  k.box(2.0, 0.2, 2.1, PAL.concreteDark, { z: -2.4, y: 1.25 });
  k.box(0.7, 1.0, 0.12, PAL.steelDoor, { z: -3.35, y: 0.5 });
  g.add(k.mesh());
  if (turret) {
    const t = buildR35Turret();
    t.position.y = 0.86;
    t.name = 'tankTurret';
    g.add(t);
    g.userData.turret = t;
  }
  g.userData.kind = 'tobruk';
  g.userData.muzzle = new THREE.Object3D();
  g.userData.muzzle.position.set(0, 1.2, 2.0);
  g.add(g.userData.muzzle);
  g.userData.armour = 70;
  return g;
}

/** R501 group shelter — the "20-man bunker" on the crest. */
export function buildShelter({ size = 'R501' } = {}) {
  const g = new THREE.Group();
  g.name = size;
  const k = new Kit();
  const W = size === 'R502' ? 10 : 7.4, D = size === 'R502' ? 8 : 6.2, H = 3.0;
  k.box(W, H, D, PAL.concrete, { y: H / 2 });
  k.box(W + 0.5, 0.35, D + 0.5, PAL.concreteDark, { y: H + 0.14 });
  // entrance
  k.box(1.4, 2.0, 0.4, PAL.concreteShadow, { y: 1.0, z: D / 2 + 0.1 });
  k.box(1.1, 1.9, 0.1, PAL.steelDoor, { y: 0.95, z: D / 2 + 0.3 });
  // side firing ports
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      DISP(k, 0.5, 0.4, 0.2, 1.7);
    }
  }
  // roof details: ventilators, a small bell cupola
  k.cyl(0.22, 0.25, 0.4, 8, PAL.concreteDark, { x: -1.5, y: H + 0.4, z: -1 });
  k.cyl(0.55, 0.6, 0.55, 10, PAL.concrete, { x: 1.8, y: H + 0.45, z: 1 });
  k.cyl(0.12, 0.12, 0.25, 8, PAL.gunmetal, { x: 1.8, y: H + 0.85, z: 1 });
  weatherBase(k);
  g.add(k.mesh());
  g.userData.kind = 'shelter';
  g.userData.armour = 100;
  return g;
}

/** R613 artillery observation post with bell, for directing the Houtteville guns. */
export function buildObservationPost() {
  const g = new THREE.Group();
  g.name = 'R613 observation post';
  const k = new Kit();
  const W = 6.2, D = 5.2, H = 3.4;
  k.box(W, H, D, PAL.concrete, { y: H / 2 });
  k.box(W + 0.5, 0.3, D + 0.5, PAL.concreteDark, { y: H + 0.12 });
  // armoured observation bell
  const bell = new THREE.CylinderGeometry(1.15, 1.3, 1.1, 14);
  k.add(bell, PAL.steelDoor, { y: H + 0.7 });
  k.cyl(0.35, 0.42, 0.3, 12, PAL.gunmetal, { y: H + 1.32 });
  // observation slits around the bell
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    DISP(k, 0.42, 0.16, 0.2, H + 0.8);
  }
  // range-finder mast stub
  k.cyl(0.06, 0.06, 1.6, 6, PAL.gunmetal, { x: 1.6, y: H + 0.8 });
  k.box(0.9, 0.1, 0.1, PAL.gunmetal, { x: 1.6, y: H + 1.55 });
  weatherBase(k);
  g.add(k.mesh());
  g.userData.kind = 'observation';
  g.userData.armour = 120;
  return g;
}

/** Open pedestal emplacement — 5 cm PaK 38 on a Sockellafette. */
export function buildPakEmplacement({ gun = '50mm' } = {}) {
  const g = new THREE.Group();
  g.name = '5cm PaK 38 pedestal';
  const k = new Kit();
  // circular concrete platform with sandbag parapet
  k.cyl(2.4, 2.6, 0.35, 16, PAL.concreteDark, { y: 0.17 });
  for (let i = 0; i < 29; i++) {
    const a = (i / 29) * TAU;
    k.box(0.55, 0.28, 0.34, i % 2 ? PAL.sandbag : PAL.sandbagDark, {
      x: Math.cos(a) * 2.25, y: 0.42, z: Math.sin(a) * 2.25, ry: -a + Math.PI / 2,
    });
    if (i % 2 === 0) {
      k.box(0.5, 0.26, 0.32, PAL.sandbagDark, {
        x: Math.cos(a) * 2.22, y: 0.68, z: Math.sin(a) * 2.22, ry: -a + Math.PI / 2,
      });
    }
  }
  // pedestal + gun
  k.cyl(0.4, 0.55, 0.9, 10, PAL.steelDoor, { y: 0.8 });
  k.box(0.7, 0.55, 0.75, PAL.feldgrau, { y: 1.4 });
  const len = gun === '75mm' ? 2.9 : 2.3;
  k.cyl(0.055, 0.07, len, 8, PAL.barrelSteel, { y: 1.5, z: len / 2 + 0.25, rx: Math.PI / 2 });
  k.box(1.1, 0.75, 0.1, PAL.flakShield, { y: 1.5, z: 0.55 });
  // ready ammunition
  for (let i = 0; i < 4; i++) {
    k.box(0.35, 0.2, 0.5, PAL.feldgrauDark, { x: 1.5 + (i % 2) * 0.4, y: 0.45, z: -1.2 + i * 0.12, ry: 0.3 });
  }
  k.box(0.8, 0.06, 0.8, PAL.earthDark, { x: -1.5, y: 0.36, z: 1.2 });
  weatherBase(k);
  g.add(k.mesh());
  g.userData.muzzle = new THREE.Object3D();
  g.userData.muzzle.position.set(0, 1.5, len + 0.4);
  g.add(g.userData.muzzle);
  g.userData.kind = 'gun';
  g.userData.gunType = gun;
  g.userData.armour = 0;
  return g;
}

/** 2 cm Flak 38 on a pedestal, sandbagged. */
export function buildFlak38() {
  const g = new THREE.Group();
  g.name = '2cm Flak 38';
  const k = new Kit();
  k.cyl(1.9, 2.0, 0.3, 14, PAL.concreteDark, { y: 0.15 });
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * TAU;
    k.box(0.5, 0.24, 0.3, i % 2 ? PAL.sandbag : PAL.sandbagDark, {
      x: Math.cos(a) * 1.8, y: 0.36, z: Math.sin(a) * 1.8, ry: -a + Math.PI / 2,
    });
  }
  k.cyl(0.35, 0.5, 0.9, 10, PAL.feldgrau, { y: 0.7 });
  k.box(0.5, 0.35, 0.6, PAL.feldgrau, { y: 1.25 });
  // twin-tube look of the Flak 38 with its perforated barrel jacket
  k.cyl(0.09, 0.11, 1.7, 8, PAL.barrelSteel, { y: 1.45, z: 0.9, rx: Math.PI / 2 - 0.25 });
  k.cyl(0.13, 0.13, 0.4, 8, PAL.barrelSteel, { y: 1.45, z: 1.7, rx: Math.PI / 2 - 0.25 });
  k.cyl(0.28, 0.28, 0.05, 10, PAL.flakShield, { y: 1.4, z: 0.35, rx: 1.2 });
  // seat and traverse gear
  k.box(0.3, 0.1, 0.3, PAL.rubber, { x: 0.4, y: 1.15, z: -0.3 });
  k.cyl(0.04, 0.04, 0.5, 6, PAL.gunmetal, { x: -0.3, y: 1.2, z: -0.2, rx: 0.9 });
  weatherBase(k);
  g.add(k.mesh());
  g.userData.muzzle = new THREE.Object3D();
  g.userData.muzzle.position.set(0, 1.6, 1.9);
  g.add(g.userData.muzzle);
  g.userData.kind = 'aa';
  g.userData.antiAir = true;
  g.userData.armour = 0;
  return g;
}

/** Twin MG 34 on a Doppellafette AA mount (WN-62 crest). */
export function buildTwinMG() {
  const g = new THREE.Group();
  g.name = 'Twin MG34 AA mount';
  const k = new Kit();
  k.cyl(1.2, 1.3, 0.25, 12, PAL.concreteDark, { y: 0.13 });
  k.cyl(0.1, 0.12, 0.9, 8, PAL.gunmetal, { y: 0.65 });
  k.box(0.8, 0.35, 0.22, PAL.feldgrau, { y: 1.15 });
  for (const sx of [-0.16, 0.16]) {
    k.box(0.08, 0.08, 0.9, PAL.gunmetal, { x: sx, y: 1.18, z: 0.55 });
  }
  k.box(0.6, 0.4, 0.08, PAL.flakShield, { y: 1.2, z: 0.2 });
  // ammo cans
  k.box(0.22, 0.28, 0.16, PAL.feldgrauDark, { x: 0.45, y: 0.95, z: -0.05 });
  k.box(0.22, 0.28, 0.16, PAL.feldgrauDark, { x: -0.45, y: 0.95, z: -0.05 });
  g.add(k.mesh());
  g.userData.muzzle = new THREE.Object3D();
  g.userData.muzzle.position.set(0, 1.18, 1.0);
  g.add(g.userData.muzzle);
  g.userData.kind = 'mg';
  g.userData.antiAir = true;
  g.userData.armour = 0;
  return g;
}

/** 8 cm sGrW 34 mortar in an open field pit. */
export function buildMortarPit() {
  const g = new THREE.Group();
  g.name = '8cm GrW 34 pit';
  const k = new Kit();
  k.cyl(1.5, 1.6, 0.4, 12, PAL.earthDark, { y: 0.05 });
  k.cyl(1.25, 1.25, 0.3, 12, PAL.earth, { y: 0.1 });
  // baseplate + tube
  k.cyl(0.45, 0.45, 0.1, 10, PAL.gunmetal, { y: 0.2 });
  k.cyl(0.06, 0.08, 1.4, 8, PAL.barrelSteel, { y: 0.9, rx: -0.35 });
  k.box(0.16, 0.3, 0.12, PAL.gunmetal, { y: 0.3, z: 0.5 });
  // bipod
  k.cyl(0.03, 0.03, 0.9, 5, PAL.gunmetal, { x: 0.18, y: 0.95, z: 0.15, rz: 0.25 });
  k.cyl(0.03, 0.03, 0.9, 5, PAL.gunmetal, { x: -0.18, y: 0.95, z: 0.15, rz: -0.25 });
  // bomb crates and rounds
  k.box(0.7, 0.35, 0.45, PAL.feldgrauDark, { x: 1.1, y: 0.3, z: -0.8, ry: 0.4 });
  for (let i = 0; i < 3; i++) {
    k.cyl(0.05, 0.05, 0.3, 6, PAL.barrelSteel, { x: -0.8 - i * 0.15, y: 0.3, z: 0.9, rx: Math.PI / 2 });
  }
  g.add(k.mesh());
  g.userData.kind = 'mortar';
  g.userData.mortar = true;
  g.userData.armour = 0;
  return g;
}

/** Static flamethrower (fougasse) emplacement covering the anti-tank ditch. */
export function buildFlamethrower() {
  const g = new THREE.Group();
  g.name = 'Static flamethrower';
  const k = new Kit();
  k.box(1.4, 1.0, 1.4, PAL.concrete, { y: 0.5 });
  k.box(1.6, 0.12, 1.6, PAL.concreteDark, { y: 1.05 });
  k.box(0.18, 0.18, 1.0, PAL.gunmetal, { y: 0.8, z: 0.8, rx: 0.18 });
  k.cyl(0.08, 0.08, 0.5, 6, PAL.gunmetal, { y: 0.72, z: 1.2, rx: Math.PI / 2 });
  // fuel drums behind
  k.cyl(0.35, 0.35, 0.9, 10, PAL.steelDoor, { x: 0.9, y: 0.5, z: -0.8, rz: Math.PI / 2 });
  k.cyl(0.35, 0.35, 0.9, 10, PAL.steelDoor, { x: 0.9, y: 0.5, z: -1.75, rz: Math.PI / 2 });
  g.add(k.mesh());
  g.userData.kind = 'flame';
  g.userData.muzzle = new THREE.Object3D();
  g.userData.muzzle.position.set(0, 0.8, 1.4);
  g.add(g.userData.muzzle);
  g.userData.armour = 40;
  return g;
}

/** Seawall sections — western half stone, eastern timber. */
export function seawallSection({ width = 6, kind = 'stone' } = {}) {
  const g = new THREE.Group();
  const k = new Kit();
  if (kind === 'stone') {
    k.box(width, 1.6, 1.1, PAL.stoneWall, { y: 0.8 });
    for (let i = 0; i < 8; i++) {
      k.box(width / 8 - 0.04, 0.14, 0.05, PAL.concreteDark, { x: -width / 2 + (i + 0.5) * width / 8, y: 0.9, z: 0.56 });
    }
    k.box(width + 0.06, 0.12, 1.2, PAL.concrete, { y: 1.62 });
    // tide stain
    k.box(width, 0.5, 0.02, PAL.hedgeDark, { y: 0.3, z: -0.56 });
  } else {
    // timber sea wall / embankment with vertical planks
    for (let i = 0; i < Math.round(width / 0.35); i++) {
      k.box(0.3, 1.3, 0.16, i % 2 ? PAL.woodPost : PAL.woodPostDark, { x: -width / 2 + (i + 0.5) * width / Math.round(width / 0.35), y: 0.7 });
    }
    k.box(width, 0.14, 0.3, PAL.woodPostDark, { y: 1.35 });
  }
  g.add(k.mesh());
  g.userData.kind = 'wall';
  g.userData.cover = kind === 'stone' ? 0.95 : 0.7;
  return g;
}

/** Shingle bank reinforcement — rows of timber posts with wire. */
export function shinglePosts({ width = 12 } = {}) {
  const g = new THREE.Group();
  const k = new Kit();
  for (let i = 0; i < Math.round(width / 1.0); i++) {
    k.cyl(0.09, 0.11, 1.5, 6, PAL.woodPost, { x: -width / 2 + i * 1.0, y: 0.75 });
    k.box(1.0, 0.02, 0.02, PAL.gunmetal, { x: -width / 2 + i * 1.0 + 0.5, y: 1.2 });
  }
  g.add(k.mesh());
  return g;
}

export const FORTIFICATION_BUILDERS = {
  r667: buildR667,
  h669: buildH669,
  h667: buildH667,
  tobrukMG: buildTobrukMG,
  tobrukMortar: buildTobrukMortar,
  panzerstellung: buildPanzerstellung,
  shelter: buildShelter,
  observation: buildObservationPost,
  pak: buildPakEmplacement,
  flak: buildFlak38,
  twinmg: buildTwinMG,
  mortar: buildMortarPit,
  flame: buildFlamethrower,
  seawall: seawallSection,
};

export { DEG };
