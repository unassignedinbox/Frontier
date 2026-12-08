// ---------------------------------------------------------------------------
// assets/vehicles.js — armoured vehicle builders
//
// Each builder returns a THREE.Group whose +Z axis is FORWARD (the direction the
// gun points) and whose origin sits on the ground between the tracks. Callers
// find named sub-objects via group.userData.parts (turret, gun, wheels …).
//
// Scale: 1 unit = 1 metre.
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { PAL } from '../lib/palette.js';
import { Kit, warMaterial, TAU } from '../lib/geo.js';

const S = {
  // M4A1 Sherman (75 mm) — L 5.9 m hull, 2.6 m wide, 2.7 m tall with turret
  m4: { hullW: 2.62, hullL: 5.88, hullH: 0.95, trackW: 0.42, trackH: 0.72, trackL: 4.6, wheelR: 0.34 },
  // M5A1 Stuart — L 4.8 m
  m5: { hullW: 2.24, hullL: 4.42, hullH: 0.66, trackW: 0.30, trackH: 0.5, trackL: 3.5, wheelR: 0.30 },
  // Panzer IV H
  p4: { hullW: 2.88, hullL: 5.9, hullH: 1.0, trackW: 0.4, trackH: 0.78, trackL: 4.4, wheelR: 0.42 },
  // Renault R35 (turret donor + captured vehicle)
  r35: { hullW: 1.95, hullL: 4.0, hullH: 0.9, trackW: 0.28, trackH: 0.6, trackL: 3.0, wheelR: 0.3 },
};

function tracks(kit, s, cTrack = PAL.rubber, cBogie = PAL.oliveDrabDark) {
  const { hullW, trackW, trackH, trackL, wheelR } = s;
  const x = hullW / 2 + trackW / 2;
  for (const sx of [-1, 1]) {
    // track run
    kit.box(trackW, trackH, trackL, cTrack, { x: sx * x, y: wheelR + 0.06 });
    // top return run
    kit.box(trackW * 0.9, 0.12, trackL * 0.96, PAL.gunmetal, { x: sx * x, y: wheelR + trackH - 0.02 });
    // road wheels
    const n = Math.max(3, Math.floor(trackL / (wheelR * 1.55)));
    for (let i = 0; i < n; i++) {
      const z = -trackL / 2 + wheelR + i * ((trackL - wheelR * 2) / (n - 1));
      kit.cyl(wheelR, wheelR, trackW * 0.55, 10, cBogie, { x: sx * x, y: wheelR, z, rz: Math.PI / 2 });
      kit.cyl(wheelR * 0.42, wheelR * 0.42, trackW * 0.6, 8, PAL.gunmetal, { x: sx * x, y: wheelR, z, rz: Math.PI / 2 });
    }
    // drive sprocket + idler
    kit.cyl(wheelR * 0.85, wheelR * 0.85, trackW * 0.6, 8, PAL.gunmetal, { x: sx * x, y: wheelR + 0.22, z: trackL / 2 - 0.1, rz: Math.PI / 2 });
    kit.cyl(wheelR * 0.75, wheelR * 0.75, trackW * 0.6, 8, PAL.gunmetal, { x: sx * x, y: wheelR + 0.22, z: -trackL / 2 + 0.25, rz: Math.PI / 2 });
  }
}

function star(kit, r, x, y, z, ry = 0) {
  // five points, flattened onto the hull top
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    kit.box(r * 0.72, 0.02, r * 0.22, PAL.usStar, { x: x + Math.sin(a + ry) * r * 0.4, z: z + Math.cos(a + ry) * r * 0.4, y });
  }
}

function hullSherman(kit, s, color = PAL.oliveDrab) {
  const { hullW, hullL, hullH } = s;
  kit.box(hullW, hullH, hullL, color, { y: hullH / 2 + 0.4 });
  // upper hull slopes: cast-nose M4A1 look
  kit.wedge(hullW * 0.96, hullH * 0.55, hullL * 0.9, color, { y: hullH + 0.32, z: 0.05 });
  kit.box(hullW * 0.72, 0.7, hullL * 0.36, color, { y: hullH + 0.75, z: -0.95 });
  // glacis plate
  kit.box(hullW * 0.94, 0.5, 1.0, color, { y: hullH + 0.45, z: hullL / 2 - 0.55, rx: -0.32 });
  // fenders
  for (const sx of [-1, 1]) {
    kit.box(0.42, 0.1, hullL * 0.94, PAL.oliveDrabDark, { x: sx * (hullW / 2 + 0.24), y: hullH + 0.55, z: 0 });
    kit.box(0.16, 0.22, 0.5, PAL.oliveDrabDark, { x: sx * (hullW / 2 + 0.24), y: hullH + 0.7, z: hullL / 2 - 0.6 });
  }
  // rear deck + engine grille
  kit.box(hullW * 0.9, 0.12, hullL * 0.3, PAL.oliveDrabDark, { y: hullH + 0.46, z: -hullL * 0.32 });
  for (let i = 0; i < 7; i++) {
    kit.box(hullW * 0.74, 0.05, 0.06, PAL.gunmetal, { y: hullH + 0.53, z: -hullL * 0.32 + (i - 3) * 0.16 });
  }
  // hatch + periscopes
  kit.cyl(0.32, 0.32, 0.07, 12, PAL.oliveDrabLight, { x: 0.55, y: hullH + 0.92, z: 0.6 });
  kit.box(0.16, 0.1, 0.18, PAL.gunmetal, { x: -0.7, y: hullH + 1.0, z: 1.0 });
  kit.box(0.16, 0.1, 0.18, PAL.gunmetal, { x: -0.7, y: hullH + 1.0, z: 0.5 });
  // stowage: packs and a rolled tarp
  kit.box(0.5, 0.28, 0.7, PAL.canvas, { x: -0.8, y: hullH + 0.7, z: -0.4 });
  kit.cyl(0.18, 0.18, 1.2, 8, PAL.canvasDark, { y: hullH + 0.62, z: -0.45, rz: Math.PI / 2 });
  // tools along the side
  kit.box(1.5, 0.05, 0.12, PAL.gunmetal, { x: -hullW / 2 - 0.05, y: hullH + 0.5, z: -0.2, rz: 0.06 });
  return kit;
}

function turretSherman(kit, color = PAL.oliveDrab, isFirefly = false) {
  const g = new THREE.Group();
  const k = new Kit();
  // cast turret body
  k.cyl(0.86, 0.98, 0.62, 14, color, { y: 0.31 });
  k.box(1.5, 0.55, 1.4, color, { y: 0.3, z: -0.1 });
  // mantlet
  k.box(0.8, 0.5, 0.5, color, { y: 0.36, z: 1.02, rx: -0.12 });
  // gun: M3 75 mm (or 17-pdr)
  const len = isFirefly ? 3.4 : 2.6;
  k.cyl(0.075, 0.095, len, 8, PAL.barrelSteel, { y: 0.36, z: 1.1 + len / 2, rx: Math.PI / 2 });
  k.cyl(0.13, 0.13, 0.4, 8, PAL.barrelSteel, { y: 0.36, z: 1.15 + len * 0.86, rx: Math.PI / 2 });
  // commander's hatch + AA MG
  k.cyl(0.3, 0.3, 0.08, 10, PAL.oliveDrabLight, { x: -0.25, y: 0.64, z: -0.12 });
  k.box(0.07, 0.07, 0.7, PAL.gunmetal, { x: 0.52, y: 0.82, z: 0.25 });
  k.box(0.1, 0.16, 0.3, PAL.gunmetal, { x: 0.52, y: 0.84, z: -0.05 });
  // smoke mortar
  k.cyl(0.04, 0.04, 0.18, 6, PAL.gunmetal, { x: 0.3, y: 0.7, z: 0.42, rx: 0.5 });
  // turret number plate
  k.box(0.36, 0.2, 0.02, PAL.usStar, { x: 0.62, y: 0.3, z: 0.55, ry: 0.4 });
  const tur = k.mesh();
  tur.name = 'turret';
  g.add(tur);
  // gun muzzle anchor for effects
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.36, 1.15 + len);
  muzzle.name = 'muzzle';
  g.add(muzzle);
  g.userData.parts = { barrel: tur, muzzle };
  return g;
}

/** M4A1 Sherman, 75 mm. Optionally with DD screen or deep-wading trunks. */
export function buildSherman({ variant = 'm4a1', color = PAL.oliveDrab, markings = true } = {}) {
  const s = S.m4;
  const group = new THREE.Group();
  group.name = 'Sherman M4A1';

  const k = new Kit();
  tracks(k, s);
  hullSherman(k, s, color);
  if (markings) star(k, 0.42, 0, s.hullH + 0.98, -0.6);
  // pioneer tools, canteens, spare track links on the glacis
  for (let i = 0; i < 5; i++) {
    k.box(0.12, 0.16, 0.1, PAL.gunmetal, { x: -0.9 + i * 0.16, y: s.hullH + 0.66, z: s.hullL / 2 - 0.1 });
  }
  // bump code (blue/red numerals as dabs — the classic look from a distance)
  k.box(0.3, 0.18, 0.02, PAL.usBumperBlue, { x: -0.9, y: 0.55, z: s.hullL / 2 - 0.06, ry: 0.02 });
  k.box(0.18, 0.16, 0.02, PAL.usBumperRed, { x: -0.62, y: 0.55, z: s.hullL / 2 - 0.06 });

  const hullMesh = k.mesh();
  hullMesh.name = 'hull';
  group.add(hullMesh);

  const turret = turretSherman({}, color);
  turret.position.set(0, s.hullH + 0.88, -0.25);
  group.add(turret);

  // DD flotation screen (collapsed / raised is handled by the sim)
  let ddScreen = null;
  if (variant === 'dd') {
    const sk = new Kit();
    const w = s.hullW / 2 + 0.52, l = s.hullL / 2 + 0.42, h = 1.25;
    // frame
    for (const [x, z] of [[-w, -l], [w, -l], [-w, l], [w, l]]) {
      sk.cyl(0.04, 0.04, h, 5, PAL.oliveDrabDark, { x, y: 0.5 + h / 2, z });
    }
    // canvas curtain
    sk.box(w * 2, h, 0.06, PAL.canvas, { y: 0.5 + h / 2, z: -l });
    sk.box(w * 2, h, 0.06, PAL.canvas, { y: 0.5 + h / 2, z: l });
    sk.box(0.06, h, l * 2, PAL.canvas, { x: -w, y: 0.5 + h / 2 });
    sk.box(0.06, h, l * 2, PAL.canvas, { x: w, y: 0.5 + h / 2 });
    // screen top rail
    sk.box(w * 2 + 0.1, 0.06, 0.1, PAL.oliveDrabDark, { y: 0.5 + h, z: -l });
    sk.box(w * 2 + 0.1, 0.06, 0.1, PAL.oliveDrabDark, { y: 0.5 + h, z: l });
    // twin propellers at the stern
    for (const sx of [-1, 1]) {
      sk.cyl(0.05, 0.05, 0.3, 6, PAL.gunmetal, { x: sx * 0.55, y: 0.34, z: -l - 0.18, rx: Math.PI / 2 });
      sk.cyl(0.16, 0.16, 0.03, 3, PAL.barrelSteel, { x: sx * 0.55, y: 0.34, z: -l - 0.32, rx: Math.PI / 2 });
    }
    ddScreen = sk.mesh();
    ddScreen.name = 'ddScreen';
    group.add(ddScreen);
  }

  if (variant === 'wading') {
    const wk = new Kit();
    // deep wading trunks: air intake + exhaust stack
    wk.box(0.5, 1.5, 0.5, PAL.oliveDrabDark, { x: 0.35, y: 1.5, z: -s.hullL / 2 + 0.45 });
    wk.box(0.36, 1.2, 0.36, PAL.oliveDrabDark, { x: -0.85, y: 1.3, z: -1.3 });
    wk.cyl(0.1, 0.1, 0.4, 6, PAL.gunmetal, { x: 0.35, y: 2.3, z: -s.hullL / 2 + 0.45 });
    const trunks = wk.mesh();
    trunks.name = 'wadingTrunks';
    group.add(trunks);
  }

  if (variant === 'dozer') {
    const dk = new Kit();
    dk.box(3.1, 0.9, 0.14, PAL.oliveDrabDark, { y: 0.42, z: s.hullL / 2 + 0.62, rx: -0.12 });
    dk.box(0.18, 0.18, 0.9, PAL.gunmetal, { x: 1.2, y: 0.7, z: s.hullL / 2 + 0.25, rx: 0.4 });
    dk.box(0.18, 0.18, 0.9, PAL.gunmetal, { x: -1.2, y: 0.7, z: s.hullL / 2 + 0.25, rx: 0.4 });
    dk.box(2.6, 0.28, 0.2, PAL.gunmetal, { y: 0.86, z: s.hullL / 2 + 0.45 });
    const blade = dk.mesh();
    blade.name = 'dozerBlade';
    group.add(blade);
  }

  group.userData.parts = { ...turret.userData.parts, hull: hullMesh, ddScreen };
  group.userData.stats = { mass: 30.3, hp: 400, speedRoad: 38, speedSoft: 12, hullArmor: 51, turretArmor: 76 };
  group.userData.assetId = 'm4a1-sherman';
  return group;
}

/** M5A1 Stuart light tank. */
export function buildStuart({ color = PAL.oliveDrab } = {}) {
  const s = S.m5;
  const group = new THREE.Group();
  group.name = 'M5A1 Stuart';
  const k = new Kit();
  tracks(k, s);
  k.box(s.hullW * 0.94, s.hullH, s.hullL * 0.94, color, { y: s.hullH / 2 + 0.32 });
  k.box(s.hullW * 0.72, 0.5, s.hullL * 0.4, color, { y: s.hullH + 0.5, z: -0.2 });
  k.box(s.hullW * 0.9, 0.34, 0.9, color, { y: s.hullH + 0.35, z: s.hullL / 2 - 0.5, rx: -0.25 });
  // turret
  k.cyl(0.62, 0.7, 0.5, 12, color, { y: s.hullH + 0.85, z: -0.1 });
  k.cyl(0.05, 0.06, 1.9, 7, PAL.barrelSteel, { y: s.hullH + 0.9, z: 0.7, rx: Math.PI / 2 });
  k.box(0.3, 0.24, 0.05, PAL.usStar, { x: 0.5, y: s.hullH + 0.6, z: 0.2 });
  const mesh = k.mesh();
  mesh.name = 'hull';
  group.add(mesh);
  group.userData.assetId = 'm5a1-stuart';
  group.userData.stats = { mass: 15.2, hp: 296, speedRoad: 58, speedSoft: 15, hullArmor: 38, turretArmor: 38 };
  return group;
}

/** Panzer IV Ausf. H, dunkelgelb with green/brown camo patches. */
export function buildPanzerIV() {
  const s = S.p4;
  const group = new THREE.Group();
  group.name = 'Panzer IV H';
  const k = new Kit();
  // tracks + schürzen side skirts
  const x = s.hullW / 2 + s.trackW / 2;
  for (const sx of [-1, 1]) {
    k.box(s.trackW, s.trackH, s.trackL, PAL.rubber, { x: sx * x, y: s.trackH / 2 + 0.04 });
    for (let i = 0; i < 8; i++) {
      const z = -s.trackL / 2 + 0.4 + i * ((s.trackL - 0.8) / 7);
      k.cyl(0.3, 0.3, s.trackW * 0.7, 8, PAL.panzerGrau, { x: sx * x, y: 0.36, z, rz: Math.PI / 2 });
    }
    // Schürzen
    k.box(0.05, 0.62, s.trackL * 0.86, PAL.panzerDunkelgelb, { x: sx * (x + 0.28), y: 0.98 });
  }
  k.box(s.hullW, s.hullH, s.hullL, PAL.panzerDunkelgelb, { y: s.hullH / 2 + 0.42 });
  // upper hull + driver's plate
  k.box(s.hullW * 0.92, 0.6, s.hullL * 0.68, PAL.panzerDunkelgelb, { y: s.hullH + 0.72, z: -0.35 });
  k.box(s.hullW * 0.86, 0.62, 0.9, PAL.panzerDunkelgelb, { y: s.hullH + 0.6, z: s.hullL / 2 - 0.7, rx: -0.2 });
  // camo patches
  k.box(s.hullW * 0.5, 0.02, 0.6, PAL.panzerGreen, { x: 0.3, y: s.hullH + 1.03, z: -0.4 });
  k.box(s.hullW * 0.4, 0.02, 0.5, PAL.panzerBrown, { x: -0.4, y: s.hullH + 1.03, z: 0.1 });
  // turret + L/48 main gun
  k.cyl(0.86, 0.98, 0.6, 12, PAL.panzerDunkelgelb, { y: s.hullH + 1.42, z: -0.3 });
  k.box(0.9, 0.62, 1.1, PAL.panzerDunkelgelb, { y: s.hullH + 1.4, z: 0.4 });
  k.cyl(0.09, 0.11, 3.2, 8, PAL.barrelSteel, { y: s.hullH + 1.45, z: 2.0, rx: Math.PI / 2 });
  k.cyl(0.16, 0.16, 0.3, 8, PAL.barrelSteel, { y: s.hullH + 1.45, z: 3.4, rx: Math.PI / 2 });
  // turret Schürzen
  k.box(1.9, 0.6, 0.06, PAL.panzerDunkelgelb, { y: s.hullH + 1.4, z: 0.95 });
  // command cupola
  k.cyl(0.32, 0.36, 0.34, 10, PAL.panzerDunkelgelb, { x: -0.35, y: s.hullH + 1.85, z: -0.5 });
  // cross marking on the hull side
  k.box(0.36, 0.36, 0.02, 0x1c1c1a, { x: s.hullW / 2 + 0.01, y: s.hullH + 0.8, z: -0.5, ry: Math.PI / 2 });
  k.box(0.36, 0.08, 0.02, PAL.panzerDunkelgelb, { x: s.hullW / 2 + 0.02, y: s.hullH + 0.8, z: -0.5, ry: Math.PI / 2 });
  k.box(0.08, 0.36, 0.02, PAL.panzerDunkelgelb, { x: s.hullW / 2 + 0.02, y: s.hullH + 0.8, z: -0.5, ry: Math.PI / 2 });
  const mesh = k.mesh();
  mesh.name = 'hull';
  group.add(mesh);
  group.userData.assetId = 'panzer-iv-h';
  group.userData.stats = { mass: 25, hp: 300, speedRoad: 38, speedSoft: 9, hullArmor: 80, turretArmor: 50 };
  return group;
}

/** Renault R35 — small captured French tank used by occupation troops. */
export function buildR35() {
  const s = S.r35;
  const group = new THREE.Group();
  group.name = 'Renault R35';
  const k = new Kit();
  tracks(k, s, PAL.rubber, PAL.panzerGrau);
  k.box(s.hullW * 0.94, s.hullH * 0.7, s.hullL * 0.9, PAL.panzerGrau, { y: s.hullH * 0.6 });
  k.wedge(s.hullW * 0.9, 0.5, s.hullL * 0.7, PAL.panzerGrau, { y: s.hullH * 0.7, z: 0.1 });
  // cast APX turret with SA18 37 mm
  k.cyl(0.62, 0.7, 0.62, 12, PAL.panzerGrau, { y: s.hullH + 0.75, z: 0.1 });
  k.cyl(0.05, 0.06, 0.9, 7, PAL.barrelSteel, { y: s.hullH + 0.78, z: 0.9, rx: Math.PI / 2 });
  const mesh = k.mesh();
  group.add(mesh);
  group.userData.assetId = 'renault-r35';
  return group;
}

/** Just the R35 turret, for the Vf 67 Panzerstellung Tobruk. */
export function buildR35Turret() {
  const g = new THREE.Group();
  const k = new Kit();
  k.cyl(0.72, 0.78, 0.7, 12, PAL.panzerGrau, { y: 0.35 });
  k.cyl(0.06, 0.07, 0.95, 7, PAL.barrelSteel, { y: 0.4, z: 0.8, rx: Math.PI / 2 });
  k.box(0.3, 0.16, 0.05, 0x1c1c1a, { x: 0.55, y: 0.4, z: 0.2, ry: 0.3 });
  const m = k.mesh();
  g.add(m);
  g.userData.muzzle = new THREE.Object3D();
  g.userData.muzzle.position.set(0, 0.4, 1.3);
  g.add(g.userData.muzzle);
  return g;
}

/** Sd.Kfz. 251 half-track — German infantry carrier, appears as a threat marker. */
export function buildHalftrack() {
  const g = new THREE.Group();
  g.name = 'SdKfz 251';
  const k = new Kit();
  k.box(1.8, 0.55, 5.4, PAL.panzerDunkelgelb, { y: 0.75 });
  k.wedge(1.7, 0.7, 1.4, PAL.panzerDunkelgelb, { y: 1.0, z: 2.1, rx: -0.15 });
  k.box(1.5, 0.65, 2.8, PAL.panzerDunkelgelb, { y: 1.55, z: -0.6 });
  k.box(1.5, 0.06, 2.6, PAL.panzerGreen, { y: 1.88, z: -0.6 });
  for (const sx of [-1, 1]) {
    k.cyl(0.4, 0.4, 0.28, 9, PAL.rubber, { x: sx * 0.85, y: 0.42, z: 1.7, rz: Math.PI / 2 });
    k.box(0.3, 0.55, 3.4, PAL.rubber, { x: sx * 1.0, y: 0.32, z: -0.8 });
  }
  const m = k.mesh();
  g.add(m);
  g.userData.assetId = 'sd-kfz-251';
  return g;
}

export const VEHICLE_BUILDERS = {
  sherman: buildSherman,
  stuart: buildStuart,
  panzer4: buildPanzerIV,
  r35: buildR35,
  halftrack: buildHalftrack,
};

export { warMaterial };
