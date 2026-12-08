// ---------------------------------------------------------------------------
// assets/naval_air.js — landing craft, warships and aircraft
//
// LCVP (Higgins) — 36 men, bow ramp, 2 × .30 cal. Forward = +Z (bow toward +Z).
// LCT Mk V — ramp and tank deck; carries 4 Shermans.
// LST — follow-up vehicle ship, 20 tanks.
// DUKW — 2.5 t amphibious truck for the 105 mm howitzers.
// USS Texas (BB-35) and a Fletcher-class destroyer silhouette for fire support.
// P-47 Thunderbolt, B-26 Marauder for the air plan.
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { PAL } from '../lib/palette.js';
import { Kit, TAU, DEG, rnd } from '../lib/geo.js';

/** LCVP — the Higgins boat. 10.9 m × 3.3 m, 36 troops, bow ramp. */
export function buildLCVP({ troops = true } = {}) {
  const g = new THREE.Group();
  g.name = 'LCVP';
  const k = new Kit();
  const L = 10.9, W = 3.3;
  // hull: shallow V, open troop well
  k.box(W, 0.35, L * 0.94, PAL.lcvpHull, { y: 0.18 });
  k.box(W * 0.98, 0.55, 0.14, PAL.lcvpHull, { y: 0.5, z: -L * 0.47 }); // stern board
  // sides
  for (const sx of [-1, 1]) {
    k.box(0.16, 0.85, L * 0.9, PAL.lcvpHull, { x: sx * W / 2, y: 0.75 });
    k.box(0.2, 0.1, L * 0.9, PAL.lcvpWood, { x: sx * W / 2, y: 1.2 });
    // bow flare
    k.box(0.16, 0.85, 1.6, PAL.lcvpHull, { x: sx * W / 2 * 0.86, y: 0.75, z: L * 0.4, ry: sx * 0.24 });
  }
  // interior floor + benches
  k.box(W * 0.86, 0.06, L * 0.86, PAL.lcvpInterior, { y: 0.36 });
  k.box(W * 0.8, 0.1, 0.3, PAL.lcvpWood, { y: 0.55, z: 1.2 });
  k.box(W * 0.8, 0.1, 0.3, PAL.lcvpWood, { y: 0.55, z: -1.8 });
  // bow ramp (hinged down on landing — the sim animates this)
  const rampGeo = new THREE.BoxGeometry(W * 0.94, 1.1, 0.14);
  k.add(rampGeo, PAL.lcvpRamp, { y: 0.85, z: L / 2 - 0.02, rx: -0.16 });
  for (let i = 0; i < 5; i++) {
    k.box(W * 0.9, 0.04, 0.04, PAL.lcvpWood, { y: 0.35 + i * 0.22, z: L / 2 + 0.04, rx: -0.16 });
  }
  // ramp cables
  for (const sx of [-1, 1]) {
    k.box(0.04, 0.04, 1.4, PAL.gunmetal, { x: sx * W * 0.3, y: 1.3, z: L / 2 - 0.7 });
  }
  // stern coxswain's armoured tub and .30 cal mounts
  k.cyl(0.42, 0.46, 0.55, 10, PAL.lcvpRamp, { y: 0.65, z: -L / 2 + 0.9 });
  k.box(0.08, 1.1, 0.08, PAL.gunmetal, { x: 0.5, y: 1.5, z: -L * 0.36 });
  k.box(0.05, 0.05, 0.85, PAL.gunmetal, { x: 0.5, y: 2.0, z: -L * 0.28 });
  k.box(0.05, 0.05, 0.85, PAL.gunmetal, { x: -0.5, y: 2.0, z: -L * 0.28 });
  // wake / waterline stain
  k.box(W * 1.01, 0.1, L * 0.9, PAL.hullRed, { y: 0.06 });
  // troops inside
  if (troops) {
    const tk = new Kit();
    squadSilhouette(tk, 3, 10);
    tk.geos.forEach((geo) => geo.translate(0, 0.4, 0));
    k.merge(tk);
  }
  g.add(k.mesh());
  g.userData.kind = 'lcvp';
  g.userData.assetId = 'lcvp';
  g.userData.ramp = new THREE.Object3D();
  g.userData.ramp.position.set(0, 0.5, L / 2);
  g.add(g.userData.ramp);
  g.userData.length = L;
  return g;
}

/** A block of low-poly helmeted figures for cramming into boats. */
export function squadSilhouette(kit, cols = 3, rows = 10, color = PAL.uniformUsa) {
  const dx = 0.55, dz = 0.62;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = (c - (cols - 1) / 2) * dx + rnd(-0.06, 0.06);
      const z = (r - (rows - 1) / 2) * dz + rnd(-0.08, 0.08);
      kit.box(0.38, 0.55, 0.26, color, { x, y: 0.62, z });
      kit.sphere(0.14, PAL.helmetUsa, { x, y: 1.02, z }, 6, 4);
      kit.box(0.46, 0.3, 0.3, PAL.webbingUsa, { x, y: 0.78, z });
    }
  }
}

/** LCT Mk V — tank landing craft, 4–6 Sherman loads. Forward = +Z toward the ramp. */
export function buildLCT({ tanks = 0 } = {}) {
  const g = new THREE.Group();
  g.name = 'LCT Mk V';
  const k = new Kit();
  const L = 36, W = 9.8;
  // shallow box pontoon hull
  k.box(W, 0.6, L, PAL.lcvpHull, { y: 0.3 });
  k.box(W * 0.98, 0.1, L * 0.98, PAL.lcvpInterior, { y: 0.62 });
  for (const sx of [-1, 1]) {
    k.box(0.3, 1.1, L, PAL.lcvpHull, { x: sx * W / 2, y: 1.1 });
    k.box(0.34, 0.12, L, PAL.lcvpWood, { x: sx * W / 2, y: 1.68 });
  }
  // bow ramp
  k.box(W - 0.4, 1.5, 0.2, PAL.lcvpRamp, { y: 1.0, z: L / 2 - 0.1, rx: -0.1 });
  // stern deck house + twin Oerlikons
  k.box(W * 0.7, 1.6, 4.2, PAL.lcvpHull, { y: 1.4, z: -L / 2 + 2.6 });
  k.box(W * 0.5, 0.9, 2.0, PAL.lcvpRamp, { y: 2.4, z: -L / 2 + 2.6 });
  k.cyl(0.1, 0.1, 0.5, 6, PAL.gunmetal, { x: 1.0, y: 3.0, z: -L / 2 + 4 });
  k.cyl(0.06, 0.06, 0.7, 6, PAL.gunmetal, { x: 1.0, y: 3.3, z: -L / 2 + 3.4, rx: 1.1 });
  // cargo: tanks
  if (tanks > 0) {
    const positions = [[-2.4, -6], [2.4, -6], [-2.4, 0], [2.4, 0], [-2.4, 6], [2.4, 6]];
    for (let i = 0; i < Math.min(tanks, positions.length); i++) {
      k.box(2.6, 0.4, 5.8, PAL.oliveDrabDark, { x: positions[i][0], y: 0.85, z: positions[i][1] });
      k.box(1.8, 0.5, 2.4, PAL.oliveDrab, { x: positions[i][0], y: 1.3, z: positions[i][1] - 0.4 });
    }
  }
  // .30 cal positions along the rail
  for (let i = 0; i < 4; i++) {
    k.cyl(0.07, 0.07, 0.35, 6, PAL.gunmetal, { x: W / 2 - 0.5, y: 1.9, z: -8 + i * 5 });
  }
  g.add(k.mesh());
  g.userData.kind = 'lct';
  g.userData.length = L;
  return g;
}

/** LST — the big follow-up vehicle ship. */
export function buildLST() {
  const g = new THREE.Group();
  g.name = 'LST';
  const k = new Kit();
  const L = 100, W = 15.6;
  k.box(W, 1.2, L, PAL.usnGrey, { y: 0.6 });
  k.box(W * 0.98, 0.2, L * 0.96, PAL.lcvpInterior, { y: 1.2 });
  for (const sx of [-1, 1]) {
    k.box(0.5, 2.2, L, PAL.usnGrey, { x: sx * W / 2, y: 2.2 });
  }
  // bow doors + ramp
  k.box(W - 1, 4.0, 0.6, PAL.usnGrey, { y: 2.6, z: L / 2 });
  // superstructure aft
  k.box(W * 0.86, 6.5, 14, PAL.usnGreyLight, { y: 4.6, z: -L / 2 + 9 });
  k.box(W * 0.7, 4.0, 10, PAL.usnGrey, { y: 9.6, z: -L / 2 + 9 });
  k.cyl(0.25, 0.3, 9, 8, PAL.usnGrey, { x: 2, y: 15, z: -L / 2 + 11 });
  // davits, boats, funnel
  k.cyl(1.1, 1.2, 3.2, 10, PAL.usnGreyLight, { x: -3, y: 8.2, z: -L / 2 + 16 });
  k.box(3.0, 3.0, 6, PAL.usnGrey, { x: W * 0.2, y: 7, z: -L / 2 + 3 });
  g.add(k.mesh());
  g.userData.kind = 'lst';
  g.userData.length = L;
  return g;
}

/** DUKW amphibious truck — 2.5 t, carries a 105 mm howitzer. */
export function buildDUKW({ withGun = false } = {}) {
  const g = new THREE.Group();
  g.name = 'DUKW';
  const k = new Kit();
  k.box(2.4, 0.55, 8.0, PAL.oliveDrab, { y: 0.55 });
  k.box(2.2, 0.9, 2.2, PAL.oliveDrabDark, { y: 1.2, z: -2.6 });
  k.box(1.4, 0.6, 0.3, PAL.oliveDrabDark, { y: 1.9, z: -3.6 });
  // driver's cab
  k.box(2.1, 1.0, 1.5, PAL.oliveDrab, { y: 1.3, z: 1.2 });
  k.box(1.9, 0.5, 1.0, PAL.canopyGlass, { y: 1.9, z: 1.0 });
  // open cargo bed
  k.box(2.1, 0.35, 3.2, PAL.canvas, { y: 2.2 });

  k.box(2.0, 0.5, 3.0, PAL.oliveDrab, { y: 0.2, z: 2.4 });
  for (const sx of [-1, 1]) for (const z of [-2.6, -1.4, 2.2, 3.4]) {
    k.cyl(0.52, 0.52, 0.34, 10, PAL.rubber, { x: sx * 0.95, y: 0.52, z, rz: Math.PI / 2 });
  }
  // propeller + rudder
  k.cyl(0.4, 0.4, 0.16, 8, PAL.gunmetal, { y: 0.85, z: -4.05, rx: Math.PI / 2 });
  if (withGun) {
    k.box(2.0, 0.5, 2.6, PAL.oliveDrab, { y: 0.55, z: -1.2 });
    k.box(1.2, 0.6, 2.4, PAL.oliveDrabDark, { y: 0.95, z: -1.2 });
    k.cyl(0.07, 0.09, 2.6, 8, PAL.barrelSteel, { y: 1.35, z: 1.0, rx: -0.12 });
    for (const sx of [-1, 1]) {
      k.cyl(0.35, 0.35, 0.22, 10, PAL.rubber, { x: sx * 0.85, y: 0.4, z: -0.2, rz: Math.PI / 2 });
    }
  }
  g.add(k.mesh());
  g.userData.kind = 'dukw';
  return g;
}

/** Fletcher-class destroyer, low detail, for the fire-support role. */
export function buildDestroyer() {
  const g = new THREE.Group();
  g.name = 'USS Fletcher';
  const k = new Kit();
  const L = 114, W = 12;
  // hull
  k.box(W, 3.2, L, PAL.usnGrey, { y: 1.6 });
  k.box(W * 0.9, 1.2, L * 0.96, PAL.usnGrey, { y: 3.6 });
  k.box(W * 0.72, 2.2, L * 0.6, PAL.usnGreyLight, { y: 5.0, z: 2 });
  // bow prow
  k.wedge(W, 4, 10, PAL.usnGrey, { y: 1.2, z: L / 2 - 5 });
  // bridge + mast
  k.box(W * 0.6, 4, 8, PAL.usnGreyLight, { y: 8.0, z: 8 });
  k.box(W * 0.5, 3, 5, PAL.usnGrey, { y: 11, z: 8 });
  k.cyl(0.22, 0.3, 12, 6, PAL.usnGrey, { y: 17, z: 9 });
  k.box(8, 0.18, 0.18, PAL.usnGrey, { y: 20, z: 9 });
  // funnels
  for (const z of [-2, -14]) {
    k.cyl(1.6, 1.8, 4.6, 10, PAL.usnGreyLight, { y: 9.4, z });
    k.cyl(1.5, 1.5, 0.3, 10, PAL.gunmetal, { y: 11.7, z });
  }
  // 5"/38 gun mounts fore and aft
  for (const z of [22, -32]) {
    k.cyl(2.0, 2.2, 1.6, 12, PAL.usnGreyLight, { y: 5.6, z });
    k.box(2.6, 1.6, 2.6, PAL.usnGreyLight, { y: 6.6, z });
    k.cyl(0.16, 0.2, 6, 8, PAL.gunmetal, { y: 7.0, z: z + 4.0, rx: Math.PI / 2 - 0.12 });
  }
  // 40 mm tubs
  k.cyl(1.2, 1.2, 0.7, 10, PAL.usnGreyLight, { x: -4, y: 6.4, z: 14 });
  k.cyl(1.2, 1.2, 0.7, 10, PAL.usnGreyLight, { x: 4, y: 6.4, z: -22 });
  // depth charge racks + torpedo tubes
  k.box(2.2, 0.4, 6, PAL.usnGrey, { x: -3, y: 4.6, z: -18 });
  k.box(1.4, 1.0, 3.6, PAL.usnGreyLight, { x: 3, y: 5.2, z: -6 });
  // waterline
  k.box(W * 1.005, 0.5, L * 0.99, PAL.hullRed, { y: 0.25 });
  g.add(k.mesh());
  g.userData.kind = 'warship';
  g.userData.length = L;
  return g;
}

/** USS Texas (BB-35) — battleship silhouette; the big naval fire battery. */
export function buildBattleship() {
  const g = new THREE.Group();
  g.name = 'USS Texas';
  const k = new Kit();
  const L = 175, W = 29;
  k.box(W, 5, L, PAL.usnGrey, { y: 2.5 });
  k.box(W * 0.86, 3, L * 0.92, PAL.usnGreyLight, { y: 6.0 });
  // 14" turrets
  for (const z of [42, 30, -34]) {
    k.cyl(4.4, 4.8, 3.6, 14, PAL.usnGrey, { y: 8.2, z });
    k.box(7, 3.2, 7, PAL.usnGreyLight, { y: 10.6, z });
    for (const sx of [-1.4, 1.4]) {
      k.cyl(0.3, 0.4, 11, 8, PAL.gunmetal, { x: sx, y: 10.8, z: z + 7.5, rx: Math.PI / 2 - 0.1 });
    }
  }
  // superstructure
  k.box(W * 0.52, 8, 30, PAL.usnGreyLight, { y: 13, z: 2 });
  k.box(W * 0.36, 5, 12, PAL.usnGrey, { y: 19, z: 4 });
  k.cyl(0.4, 0.5, 20, 6, PAL.usnGrey, { y: 30, z: 4 });
  k.box(14, 0.25, 0.25, PAL.usnGrey, { y: 36, z: 4 });
  for (const z of [-12, -22]) {
    k.cyl(2.4, 2.6, 9, 10, PAL.usnGreyLight, { y: 12, z });
  }
  // cage masts (Texas fought at Omaha)
  for (const z of [14, -6]) {
    k.cyl(1.0, 1.6, 22, 6, PAL.usnGrey, { y: 30, z });
    k.cyl(0.6, 0.9, 10, 6, PAL.usnGreyLight, { y: 44, z });
  }
  k.box(W * 1.005, 0.8, L * 0.99, PAL.hullRed, { y: 0.4 });
  g.add(k.mesh());
  g.userData.kind = 'warship';
  g.userData.length = L;
  return g;
}

/** P-47 Thunderbolt — the fighter-bomber over the beach. Forward = +Z. */
export function buildP47() {
  const g = new THREE.Group();
  g.name = 'P-47D Thunderbolt';
  const k = new Kit();
  // fuselage: fat barrel
  k.cyl(0.55, 0.62, 6.4, 10, PAL.p47Olive, { z: -0.4, rx: Math.PI / 2 });
  k.cyl(0.62, 0.3, 1.4, 10, PAL.p47Olive, { z: 3.0, rx: Math.PI / 2 });
  k.cyl(0.5, 0.5, 0.5, 10, PAL.p47Dark, { z: 3.6, rx: Math.PI / 2 });
  // radial engine cowl
  k.cyl(0.66, 0.66, 0.8, 12, PAL.p47Olive, { z: 3.4, rx: Math.PI / 2 });
  // invasion stripes (white/black bands) — June 1944
  for (let i = 0; i < 3; i++) {
    k.cyl(0.64, 0.64, 0.26, 10, i % 2 ? PAL.p47Dark : PAL.p47Invasion, { z: -1.4 - i * 0.3, rx: Math.PI / 2 });
  }
  // wings
  k.box(11.6, 0.16, 2.0, PAL.p47Olive, { y: 0.25, z: 0.2 });
  k.box(11.6, 0.08, 1.0, PAL.p47Invasion, { y: 0.34, z: 0.6 });
  k.box(11.6, 0.08, 0.3, PAL.p47Dark, { y: 0.34, z: 1.15 });
  // wing pylons + bombs
  for (const sx of [-1, 1]) {
    k.box(0.2, 0.25, 0.9, PAL.p47Dark, { x: sx * 2.6, y: 0.05, z: 0.2 });
    k.cyl(0.16, 0.16, 0.9, 7, PAL.p47Dark, { x: sx * 2.6, y: -0.25, z: 0.2, rx: Math.PI / 2 });
  }
  // tail
  k.box(4.0, 0.1, 1.3, PAL.p47Olive, { y: 0.6, z: -3.2 });
  k.box(0.1, 1.5, 1.2, PAL.p47Olive, { y: 1.1, z: -3.2 });
  k.box(0.1, 0.7, 0.5, PAL.p47Invasion, { y: 1.7, z: -3.3 });
  // canopy
  k.sphere(0.5, PAL.canopyGlass, { y: 0.52, z: 0.6 }, 8, 6);
  // prop disc
  k.cyl(1.2, 1.2, 0.03, 16, PAL.p47Dark, { z: 3.7 });
  k.cyl(0.08, 0.08, 0.6, 6, PAL.gunmetal, { z: 3.9, rx: Math.PI / 2 });
  g.add(k.mesh());
  g.userData.kind = 'aircraft';
  g.userData.assetId = 'p47d';
  g.userData.prop = new THREE.Object3D();
  g.userData.prop.position.set(0, 0, 3.75);
  g.add(g.userData.prop);
  return g;
}

/** B-26 Marauder — the medium bomber of the 9th Air Force. Forward = +Z. */
export function buildB26() {
  const g = new THREE.Group();
  g.name = 'B-26 Marauder';
  const k = new Kit();
  // fuselage
  k.cyl(0.8, 0.8, 12, 10, PAL.p47Alu, { rx: Math.PI / 2 });
  k.cyl(0.8, 0.35, 1.6, 10, PAL.p47Alu, { z: 6.2, rx: Math.PI / 2 });
  k.cyl(0.85, 0.85, 0.5, 10, PAL.p47Alu, { z: 6.8, rx: Math.PI / 2 });
  // tricycle gear
  k.cyl(0.06, 0.06, 1.4, 6, PAL.gunmetal, { z: 5.0, y: -0.9 });
  for (const sx of [-1, 1]) {
    k.cyl(0.06, 0.06, 1.4, 6, PAL.gunmetal, { x: sx * 2.1, y: -0.9, z: -0.6 });
    k.cyl(0.3, 0.3, 0.16, 8, PAL.rubber, { x: sx * 2.1, y: -1.6, z: -0.6, rz: Math.PI / 2 });
  }
  // wings with nacelles
  k.box(20, 0.3, 3.0, PAL.p47Alu, { y: 0.1, z: -0.6 });
  for (const sx of [-1, 1]) {
    k.cyl(0.6, 0.6, 3.2, 10, PAL.p47Alu, { x: sx * 3.3, y: 0.1, z: -0.4, rx: Math.PI / 2 });
    k.cyl(1.1, 1.1, 0.05, 14, PAL.p47Dark, { x: sx * 3.3, y: 0.1, z: 1.3 });
    k.box(1.5, 0.1, 1.5, PAL.p47Dark, { x: sx * 3.3, y: 0.1, z: -1.8 });
  }
  // triple tail
  for (const sx of [-2.2, 0, 2.2]) {
    k.box(0.12, 1.8, 1.4, PAL.p47Alu, { x: sx, y: 0.8, z: -5.4 });
  }
  k.box(6.4, 0.12, 1.2, PAL.p47Alu, { y: 0.1, z: -5.4 });
  // dorsal turret + canopy
  k.sphere(0.7, PAL.canopyGlass, { y: 0.7, z: 2.6 }, 8, 6);
  k.cyl(0.35, 0.35, 0.4, 8, PAL.p47Alu, { y: 0.85, z: -1.2 });
  // invasion stripes on the wings
  for (const sx of [-1, 1]) {
    k.box(2.2, 0.05, 3.02, PAL.p47Invasion, { x: sx * 6.5, y: 0.26, z: -0.6 });
  }
  g.add(k.mesh());
  g.userData.kind = 'aircraft';
  g.userData.assetId = 'b26';
  return g;
}

export const NAVAL_BUILDERS = {
  lcvp: buildLCVP, lct: buildLCT, lst: buildLST, dukw: buildDUKW,
  destroyer: buildDestroyer, battleship: buildBattleship,
};
export const AIR_BUILDERS = { p47: buildP47, b26: buildB26 };
