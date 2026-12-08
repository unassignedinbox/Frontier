// ---------------------------------------------------------------------------
// assets/soldiers.js — low-poly infantry for US and German forces
//
// ~14 primitives per figure. Faces are deliberately omitted — at sim scale the
// silhouette + helmet + webbing reads as a soldier, and it renders in a few
// hundred triangles. Variants: rifleman, BAR/MG gunner, medic, engineer,
// officer, prone casualty, tank crew.
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { PAL } from '../lib/palette.js';
import { Kit, rnd } from '../lib/geo.js';

export const US_TYPES = ['rifleman', 'bar', 'medic', 'engineer', 'officer', 'crew'];
export const GER_TYPES = ['rifleman', 'mg42', 'sniper', 'officer', 'crew'];

function legs(k, c) {
  k.box(0.16, 0.42, 0.17, c, { x: -0.11, y: 0.21 });
  k.box(0.16, 0.42, 0.17, c, { x: 0.11, y: 0.21 });
  k.box(0.18, 0.09, 0.24, PAL.boot, { x: -0.11, y: 0.045, z: 0.02 });
  k.box(0.18, 0.09, 0.24, PAL.boot, { x: 0.11, y: 0.045, z: 0.02 });
}

function torsoUS(k, type) {
  const t = PAL.uniformUsa;
  k.box(0.42, 0.46, 0.24, t, { y: 0.65 });
  // webbing: two shoulder straps + belt
  k.box(0.07, 0.44, 0.26, PAL.webbingUsa, { x: -0.11, y: 0.66 });
  k.box(0.07, 0.44, 0.26, PAL.webbingUsa, { x: 0.11, y: 0.66 });
  k.box(0.44, 0.07, 0.26, PAL.webbingUsa, { y: 0.5 });
  // arms
  k.box(0.13, 0.4, 0.15, t, { x: -0.28, y: 0.63, rz: 0.08 });
  k.box(0.13, 0.4, 0.15, t, { x: 0.28, y: 0.63, rz: -0.08 });
  // head + M1 helmet
  k.box(0.17, 0.16, 0.17, PAL.skinLight, { y: 0.98 });
  k.sphere(0.155, PAL.helmetUsa, { y: 1.08 }, 7, 4);
  k.box(0.32, 0.035, 0.32, PAL.helmetUsa, { y: 1.03 });
  k.box(0.34, 0.05, 0.34, PAL.helmetNet, { y: 1.0 });

  // unique kit per role
  if (type === 'rifleman' || type === 'engineer') {
    k.box(0.07, 0.07, 0.86, PAL.gunmetal, { x: 0.2, y: 0.7, z: 0.3, ry: 0.25 });
    k.box(0.09, 0.09, 0.3, PAL.woodPost, { x: 0.16, y: 0.7, z: 0.05, ry: 0.25 });
    k.box(0.18, 0.22, 0.1, PAL.canvas, { x: -0.2, y: 0.58, z: -0.15 });
    if (type === 'engineer') {
      k.box(0.06, 0.3, 0.36, PAL.oliveDrabLight, { x: 0.16, y: 0.9, z: -0.16 });
      k.box(0.4, 0.06, 0.4, PAL.oliveDrabDark, { x: 0.16, y: 1.03, z: -0.16 });
    }
  } else if (type === 'bar') {
    // BAR / .30 cal with bipod
    k.box(0.08, 0.08, 1.0, PAL.gunmetal, { x: 0.12, y: 0.72, z: 0.4, ry: 0.1 });
    k.box(0.22, 0.14, 0.2, PAL.gunmetal, { x: 0.12, y: 0.7, z: 0.05 });
    k.box(0.02, 0.2, 0.02, PAL.gunmetal, { x: 0.12, y: 0.6, z: 0.75 });
    k.box(0.22, 0.24, 0.1, PAL.canvasDark, { x: -0.2, y: 0.58, z: -0.16 });
  } else if (type === 'medic') {
    k.box(0.3, 0.24, 0.1, PAL.canvas, { x: 0.02, y: 0.62, z: 0.2 });
    k.box(0.1, 0.2, 0.11, PAL.usFlagRed, { x: 0.02, y: 0.62, z: 0.21 });
    k.box(0.2, 0.1, 0.11, PAL.usFlagRed, { x: 0.02, y: 0.62, z: 0.21 });
    k.box(0.32, 0.05, 0.3, PAL.usStar, { x: 0.02, y: 1.06, z: 0.0 });
  } else if (type === 'officer') {
    k.box(0.07, 0.07, 0.3, PAL.gunmetal, { x: 0.2, y: 0.6, z: 0.1 });
    k.box(0.3, 0.02, 0.02, PAL.usStar, { y: 0.86, z: 0.13 });
    // map case and binoculars
    k.box(0.12, 0.14, 0.06, PAL.woodPost, { x: -0.2, y: 0.72, z: 0.14 });
    k.box(0.14, 0.08, 0.06, PAL.gunmetal, { y: 1.0, z: 0.13 });
  } else if (type === 'crew') {
    // tanker's bib overall, soft helmet
    k.sphere(0.15, PAL.canvas, { y: 1.06 }, 7, 4);
    k.box(0.44, 0.5, 0.26, PAL.canvas, { y: 0.66 });
    k.box(0.12, 0.3, 0.12, PAL.skinLight, { x: -0.27, y: 0.6 });
    k.box(0.12, 0.3, 0.12, PAL.skinLight, { x: 0.27, y: 0.6 });
  }
}

function torsoGER(k, type) {
  const t = PAL.uniformGer;
  k.box(0.42, 0.46, 0.24, t, { y: 0.65 });
  k.box(0.07, 0.42, 0.26, PAL.webbingGer, { x: -0.1, y: 0.66 });
  k.box(0.07, 0.42, 0.26, PAL.webbingGer, { x: 0.1, y: 0.66 });
  k.box(0.44, 0.07, 0.26, PAL.webbingGer, { y: 0.5 });
  k.box(0.13, 0.4, 0.15, t, { x: -0.28, y: 0.63 });
  k.box(0.13, 0.4, 0.15, t, { x: 0.28, y: 0.63 });
  k.box(0.17, 0.16, 0.17, PAL.skinLight, { y: 0.98 });
  // Stahlhelm
  k.cyl(0.16, 0.19, 0.16, 8, PAL.helmetGer, { y: 1.08 });
  k.box(0.3, 0.03, 0.3, PAL.helmetGer, { y: 1.0 });

  if (type === 'rifleman') {
    k.box(0.06, 0.06, 0.95, PAL.gunmetal, { x: 0.2, y: 0.7, z: 0.3, ry: 0.2 });
    k.box(0.08, 0.12, 0.4, PAL.woodPostDark, { x: 0.16, y: 0.68, z: 0.02, ry: 0.2 });
  } else if (type === 'mg42') {
    k.box(0.1, 0.12, 0.9, PAL.gunmetal, { x: 0.12, y: 0.72, z: 0.38 });
    // ammo box
    k.box(0.24, 0.2, 0.2, PAL.feldgrauDark, { x: 0.24, y: 0.62, z: 0.02 });
    k.box(0.02, 0.24, 0.02, PAL.gunmetal, { x: 0.12, y: 0.58, z: 0.78 });
  } else if (type === 'sniper') {
    k.box(0.06, 0.06, 1.0, PAL.gunmetal, { x: 0.2, y: 0.72, z: 0.32, ry: 0.15 });
    k.box(0.05, 0.05, 0.3, PAL.gunmetal, { x: 0.2, y: 0.78, z: 0.4, ry: 0.15 });
  } else if (type === 'officer') {
    k.box(0.16, 0.12, 0.1, PAL.gunmetal, { y: 0.72, z: 0.14 });
    k.box(0.3, 0.02, 0.02, PAL.gerFlagRed, { y: 0.88, z: 0.13 });
  } else if (type === 'crew') {
    k.cyl(0.2, 0.21, 0.22, 8, PAL.feldgrauDark, { y: 1.05 });
    k.box(0.4, 0.1, 0.1, PAL.panzerDunkelgelb, { y: 0.89, z: 0.02 });
  }
}

/**
 * Build a soldier figure.
 * @param {object} o
 * @param {'us'|'ger'} o.side
 * @param {string} o.type        rifleman | bar/mg42 | medic | engineer | officer | crew
 * @param {'stand'|'prone'|'kneel'} o.pose
 * @param {boolean} o.casualty   paint muted, lay on the ground
 */
export function buildSoldier({ side = 'us', type = 'rifleman', pose = 'stand', casualty = false } = {}) {
  const k = new Kit();
  const uniform = side === 'us' ? PAL.uniformUsa : PAL.uniformGer;
  legs(k, casualty ? PAL.uniformUsaDark : uniform);
  if (side === 'us') torsoUS(k, type); else torsoGER(k, type);

  if (casualty) {
    k.add(new THREE.BoxGeometry(0, 0, 0), uniform); // anchor for deterministic merge order
  }

  const mesh = k.mesh();
  const g = new THREE.Group();
  g.name = casualty ? 'casualty' : `${side}-${type}`;

  if (casualty) {
    // lay the figure out; splay limbs slightly by a cheap shear
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.16;
    mesh.rotation.z = rnd(-0.25, 0.25);
    if (side === 'us') darken(mesh, 0.78);
  } else if (pose === 'prone') {
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.16;
    mesh.position.z = -0.3;
  } else if (pose === 'kneel') {
    mesh.scale.y = 0.72;
    mesh.rotation.x = 0.06;
  }

  g.add(mesh);
  g.userData.kind = 'soldier';
  g.userData.side = side;
  g.userData.type = type;
  g.userData.pose = pose;
  g.userData.casualty = casualty;
  g.userData.muzzle = new THREE.Object3D();
  g.userData.muzzle.position.set(0.2, 0.72, 0.95);
  g.add(g.userData.muzzle);
  return g;
}

function darken(mesh, f) {
  const col = mesh.geometry.attributes.color;
  if (!col) return;
  for (let i = 0; i < col.array.length; i++) col.array[i] *= f;
  col.needsUpdate = true;
}

export const SOLDIER_BUILDERS = { us: buildSoldier, ger: buildSoldier };
