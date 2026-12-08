// ---------------------------------------------------------------------------
// assets/obstacles.js — beach obstacle bands + mines
//
// Four bands from the high-water line seaward (docs/RESEARCH.md §3):
//   Belgian gates (~250 m) → log ramps / mined posts (~190–220 m) → hedgehogs (~150 m)
// Mines: Tellermine 35/42 (AT, vehicle trigger), S-mine 35 (AP, tripwire),
// Stockmine 43, plus wire and fougasses behind the shingle.
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { PAL } from '../lib/palette.js';
import { Kit, TAU, rnd } from '../lib/geo.js';

/** Teller mine — the flat "plate" mine, 33 cm across. */
export function buildTellerMine({ scale = 1 } = {}) {
  const k = new Kit();
  k.cyl(0.165 * scale, 0.175 * scale, 0.09 * scale, 14, PAL.teller, { y: 0.045 * scale });
  k.cyl(0.13 * scale, 0.13 * scale, 0.03 * scale, 14, PAL.tellerRim, { y: 0.1 * scale });
  k.cyl(0.05 * scale, 0.05 * scale, 0.05 * scale, 8, PAL.gunmetal, { y: 0.14 * scale });
  // carry handle
  k.box(0.16 * scale, 0.02 * scale, 0.03 * scale, PAL.tellerRim, { y: 0.13 * scale, z: 0.06 * scale });
  return k.mesh();
}

/** S-mine 35 "Bouncing Betty" — small can with prongs. */
export function buildSMine() {
  const k = new Kit();
  k.cyl(0.06, 0.065, 0.13, 10, PAL.teller, { y: 0.065 });
  k.cyl(0.062, 0.062, 0.02, 10, PAL.tellerRim, { y: 0.13 });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU;
    k.cyl(0.008, 0.008, 0.09, 4, PAL.gunmetal, { x: Math.cos(a) * 0.035, y: 0.18, z: Math.sin(a) * 0.035 });
  }
  return k.mesh();
}

/** Stockmine 43 — stake-mounted shrapnel mine. */
export function buildStockMine() {
  const k = new Kit();
  k.box(0.07, 0.7, 0.07, PAL.woodPostDark, { y: 0.35 });
  k.box(0.12, 0.2, 0.12, PAL.teller, { y: 0.78 });
  k.box(0.02, 0.1, 0.2, PAL.gunmetal, { y: 0.78, z: 0.1 });
  return k.mesh();
}

/** Mine cluster: several Teller mines half-buried in sand plus a spoil ring. */
export function buildMineCluster({ count = 3, r = 1.2 } = {}) {
  const g = new THREE.Group();
  const k = new Kit();
  k.cyl(r, r * 1.06, 0.06, 12, PAL.earth, { y: 0.02 });
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + rnd(-0.3, 0.3);
    const rr = count === 1 ? 0 : r * 0.45;
    const m = buildTellerMine({});
    m.position.set(Math.cos(a) * rr, 0.02, Math.sin(a) * rr);
    m.rotation.y = rnd(0, TAU);
    g.add(m);
  }
  g.add(k.mesh());
  g.userData.kind = 'mine';
  g.userData.mines = count;
  g.userData.atMine = true;
  return g;
}

/** Single buried Teller mine, just a dusting of earth. */
export function buildBuriedTeller() {
  const g = new THREE.Group();
  const m = buildTellerMine();
  m.position.y = 0.01;
  m.rotation.z = rnd(-0.05, 0.05);
  g.add(m);
  g.userData.kind = 'mine';
  g.userData.mines = 1;
  g.userData.atMine = true;
  g.userData.buried = true;
  return g;
}

/**
 * Czech hedgehog — 3 sections of rail welded at right angles, 1.6 m high.
 * Rotated at random so the silhouette reads even when instanced.
 */
export function buildHedgehog() {
  const k = new Kit();
  const L = 1.95, r = 0.075;
  const angles = [0.62, 0.62, 0.62];
  // three beams: each tilted a little around alternating axes
  const dirs = [
    new THREE.Vector3(0.707, 0.707, 0),
    new THREE.Vector3(-0.707, 0.707, 0),
    new THREE.Vector3(0, 0.707, 0.707),
  ];
  // build as three long boxes crossing the origin
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  for (const d of dirs) {
    const g = new THREE.BoxGeometry(r * 2, L, r * 2);
    q.setFromUnitVectors(up, d.clone().normalize());
    m.makeRotationFromQuaternion(q);
    g.applyMatrix4(m);
    g.translate(0, 0.42, 0);
    k.add(g, rnd(0, 1) > 0.5 ? PAL.hedgehogSteel : PAL.hedgehogRust);
  }
  // welded joint lump
  k.sphere(0.09, PAL.hedgehogRust, { y: 0.42 }, 6, 4);
  const mesh = k.mesh();
  mesh.userData.kind = 'obstacle';
  mesh.userData.obstacle = 'hedgehog';
  return mesh;
}

/** Belgian gate / Cointet element — a 3 m × 2.7 m steel hurdle on rollers. */
export function buildBelgianGate() {
  const k = new Kit();
  const H = 3.0, W = 2.7;
  // roller feet
  for (const sx of [-1, 1]) {
    k.cyl(0.16, 0.16, 0.5, 10, PAL.belgianGate, { x: sx * W * 0.36, y: 0.16, rz: Math.PI / 2 });
    k.box(0.14, 1.4, 0.14, PAL.belgianGate, { x: sx * W * 0.36, y: 0.85 });
  }
  // triangular frame
  k.box(0.13, H * 0.95, 0.13, PAL.belgianGate, { x: -W / 2, y: H * 0.5, rz: 0.16 });
  k.box(0.13, H * 0.95, 0.13, PAL.belgianGate, { x: W / 2, y: H * 0.5, rz: -0.16 });
  k.box(W, 0.13, 0.13, PAL.belgianGate, { y: H * 0.92 });
  // horizontal cross members + angled braces
  for (let i = 0; i < 4; i++) {
    k.box(W * 0.98, 0.09, 0.09, PAL.belgianGate, { y: 0.55 + i * 0.62 });
  }
  k.box(W * 0.98, 0.08, 0.08, PAL.belgianGate, { y: 1.6, rz: 0.55 });
  k.box(W * 0.98, 0.08, 0.08, PAL.belgianGate, { y: 1.6, rz: -0.55 });
  // mine lashed to the upright
  const mine = buildTellerMine();
  mine.position.set(W * 0.18, 1.55, 0.12);
  k.merge({ geos: [mine.geometry], build() { return null; } }); // noop — avoid complexity
  const g = new THREE.Group();
  const mesh = k.mesh();
  mesh.userData.kind = 'obstacle';
  mesh.userData.obstacle = 'gate';
  mesh.userData.mined = true;
  const m2 = buildTellerMine();
  m2.position.set(W * 0.2, 1.5, 0.14);
  g.add(mesh, m2);
  g.userData.kind = 'obstacle';
  g.userData.obstacle = 'gate';
  g.userData.mined = true;
  return g;
}

/** Log ramp / Hemmbalken — a braced log ramp with a Teller mine on the tip. */
export function buildLogRamp() {
  const g = new THREE.Group();
  const k = new Kit();
  // main log, angled seaward
  k.cyl(0.13, 0.16, 4.4, 7, PAL.woodPost, { y: 0.95, rx: 0.42 });
  // brace logs
  k.cyl(0.1, 0.12, 2.0, 6, PAL.woodPostDark, { x: 0.6, y: 0.5, z: -1.2, rz: 0.25, rx: -0.25 });
  k.cyl(0.1, 0.12, 1.8, 6, PAL.woodPostDark, { x: -0.6, y: 0.5, z: -1.4, rz: -0.22, rx: 0.2 });
  // cross piece at the hinge
  k.cyl(0.12, 0.12, 1.5, 6, PAL.woodPost, { y: 0.25, z: -2.0, rz: Math.PI / 2 });
  // steel spike / angle iron on the shoreward face
  k.box(0.1, 1.4, 0.1, PAL.hedgehogRust, { y: 0.8, z: -0.1, rx: 0.42 });
  const mesh = k.mesh();
  mesh.userData.kind = 'obstacle';
  mesh.userData.obstacle = 'ramp';
  mesh.userData.mined = true;
  const mine = buildTellerMine({ scale: 0.9 });
  mine.position.set(0, 2.02, 0.86);
  mine.rotation.x = 0.42;
  g.add(mesh, mine);
  g.userData.kind = 'obstacle';
  g.userData.obstacle = 'ramp';
  g.userData.mined = true;
  return g;
}

/** Mined wooden post (Stolperhindernis), seaward-leaning. */
export function buildMinedPost() {
  const g = new THREE.Group();
  const k = new Kit();
  k.cyl(0.11, 0.14, 3.2, 6, PAL.woodPost, { y: 1.2, rx: 0.32 });
  k.cyl(0.11, 0.11, 0.9, 6, PAL.woodPostDark, { y: 0.3, z: -0.5, rz: Math.PI / 2 });
  const mesh = k.mesh();
  mesh.userData.kind = 'obstacle';
  mesh.userData.obstacle = 'post';
  const mine = buildTellerMine({ scale: 0.9 });
  mine.position.set(0, 2.42, 0.98);
  mine.rotation.x = 0.32;
  g.add(mesh, mine);
  g.userData.kind = 'obstacle';
  g.userData.obstacle = 'post';
  g.userData.mined = true;
  return g;
}

/** "Element C" rear support / tetrahedron for variety. */
export function buildTetrahedron() {
  const k = new Kit();
  const s = 1.0;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      k.box(0.06, 0.06, s * 1.6, PAL.hedgehogSteel, { x: sx * s * 0.5, y: 0, z: 0, rz: 0 });
    }
  }
  const a = Math.PI / 3;
  k.cyl(0.05, 0.05, s * 1.8, 4, PAL.hedgehogSteel, { x: -s * 0.5, y: s * 0.45, rz: a });
  k.cyl(0.05, 0.05, s * 1.8, 4, PAL.hedgehogSteel, { x: s * 0.5, y: s * 0.45, rz: -a });
  k.cyl(0.05, 0.05, s * 1.8, 4, PAL.hedgehogSteel, { y: -s * 0.45 });
  return k.mesh();
}

/** Concertina wire run along a shingle line. */
export function buildConcertina({ length = 30 } = {}) {
  const g = new THREE.Group();
  const k = new Kit();
  const n = Math.round(length / 0.55);
  for (let i = 0; i < n; i++) {
    const x = -length / 2 + i * 0.55;
    // concentric coil look: short offset torus approximations
    const a = i * 1.4;
    k.cyl(0.34, 0.34, 0.04, 8, PAL.gunmetal, { x, y: 0.36 + Math.sin(a) * 0.12, z: Math.cos(a) * 0.2, rx: Math.PI / 2, rz: a });
  }
  // pickets
  for (let i = 0; i <= length; i += 3) {
    k.cyl(0.03, 0.03, 0.9, 5, PAL.hedgehogRust, { x: -length / 2 + i, y: 0.45 });
  }
  g.add(k.mesh());
  g.userData.kind = 'wire';
  g.userData.armour = 0;
  return g;
}

/** Rock fougasse — TNT under a rock pile, tripwire-fired. Great ambush material. */
export function buildFougasse() {
  const g = new THREE.Group();
  const k = new Kit();
  for (let i = 0; i < 9; i++) {
    const a = rnd(0, TAU), r = rnd(0, 0.7);
    k.sphere(rnd(0.12, 0.26), PAL.bluffRock, { x: Math.cos(a) * r, y: rnd(0.05, 0.22), z: Math.sin(a) * r }, 5, 4);
  }
  k.box(0.3, 0.12, 0.3, PAL.gunmetal, { y: 0.06 });
  // tripwire
  k.box(0.01, 0.01, 2.2, PAL.gunmetal, { z: 1.1, y: 0.12 });
  g.add(k.mesh());
  g.userData.kind = 'fougasse';
  g.userData.atMine = true;
  g.userData.armour = 0;
  return g;
}

/** Anti-tank ditch segment (partially flooded, as at WN-62/66). */
export function buildATDitch({ length = 12, width = 2.2, depth = 1.5 } = {}) {
  const g = new THREE.Group();
  const k = new Kit();
  // U-shaped trench cut: three walls
  k.box(length, depth, 0.4, PAL.earthDark, { y: 0, z: -width / 2 });
  k.box(length, depth, 0.4, PAL.earthDark, { y: 0, z: width / 2 });
  k.box(length, depth, 0.2, PAL.earthDark, { y: 0, z: 0 });
  // bank spoil
  k.box(length, 0.3, 0.9, PAL.earth, { y: 0.15, z: width / 2 + 0.6 });
  k.box(length, 0.3, 0.9, PAL.earth, { y: 0.15, z: -width / 2 - 0.6 });
  // water at the bottom
  k.box(length - 0.4, 0.04, width - 0.3, PAL.waterShallow, { y: -depth + 0.35 });
  g.add(k.mesh());
  g.userData.kind = 'ditch';
  g.userData.antiTank = true;
  g.userData.armour = 0;
  return g;
}

/** Tank trap "dragon's teeth" bank for the inland approaches. */
export function buildDragonTeeth({ rows = 2, count = 8 } = {}) {
  const g = new THREE.Group();
  const k = new Kit();
  for (let r = 0; r < rows; r++) {
    for (let i = 0; i < count; i++) {
      k.cone(0.42, 0.9, 4, PAL.concreteDark, { x: -count * 0.9 / 2 + i * 0.9, z: (r - (rows - 1) / 2) * 1.5, ry: 0.4 });
      k.box(0.9, 0.18, 0.9, PAL.concrete, { x: -count * 0.9 / 2 + i * 0.9, y: 0.09, z: (r - (rows - 1) / 2) * 1.5 });
    }
  }
  g.add(k.mesh());
  g.userData.kind = 'dragonTeeth';
  g.userData.antiTank = true;
  return g;
}

export const OBSTACLE_BUILDERS = {
  hedgehog: buildHedgehog,
  gate: buildBelgianGate,
  ramp: buildLogRamp,
  post: buildMinedPost,
  concertina: buildConcertina,
  fougasse: buildFougasse,
  ditch: buildATDitch,
  tetra: buildTetrahedron,
  teller: buildMineCluster,
  dragonTeeth: buildDragonTeeth,
};
