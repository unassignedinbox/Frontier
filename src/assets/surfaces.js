// ---------------------------------------------------------------------------
// assets/surfaces.js — ground clutter, vegetation, and small set dressing
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { PAL } from '../lib/palette.js';
import { Kit, TAU, rnd } from '../lib/geo.js';

/** Shingle bank: a woven band of small stones along the beach. */
export function buildShingleBank({ length = 20, height = 1.6, depth = 5 } = {}) {
  const g = new THREE.Group();
  const k = new Kit();
  // a wedge of gravel
  k.wedge(depth, height, length, PAL.shingle, { rx: 0, ry: Math.PI / 2, x: 0, y: 0, z: 0 });
  // scattered larger stones on the face
  for (let i = 0; i < 34; i++) {
    const x = rnd(-depth / 2, depth / 2);
    const y = rnd(0, height);
    const z = rnd(-length / 2, length / 2);
    k.sphere(rnd(0.03, 0.09), rnd() > 0.5 ? PAL.shingleLight : PAL.shingle, { x, y, z }, 5, 3);
  }
  g.add(k.mesh());
  g.userData.kind = 'ground';
  return g;
}

/** Grass tuft cluster and a small dune-grass patch used on the bluffs. */
export function buildGrassTuft({ count = 8 } = {}) {
  const k = new Kit();
  for (let i = 0; i < count; i++) {
    const a = rnd(0, TAU), r = rnd(0, 0.5);
    const h = rnd(0.15, 0.4);
    const c = rnd() > 0.6 ? PAL.grassDry : PAL.grass;
    k.cone(0.012, h, 3, c, { x: Math.cos(a) * r, z: Math.sin(a) * r, y: h / 2, rz: rnd(-0.3, 0.3) });
    k.cone(0.012, h * 0.8, 3, c, { x: Math.cos(a) * r + 0.04, z: Math.sin(a) * r - 0.03, y: h / 2, rz: rnd(-0.3, 0.3) });
  }
  const g = k.mesh();
  g.userData.kind = 'ground';
  return g;
}

/** Low Normandy scrub / bush for the bluff tops. */
export function buildScrub({ r = 0.8 } = {}) {
  const k = new Kit();
  for (let i = 0; i < 5; i++) {
    const a = rnd(0, TAU), rr = rnd(0, r * 0.5);
    k.sphere(rnd(r * 0.3, r * 0.6), rnd() > 0.5 ? PAL.bluffScrub : PAL.hedgeGreen, {
      x: Math.cos(a) * rr, y: rnd(0.2, 0.5), z: Math.sin(a) * rr,
    }, 6, 4);
  }
  const g = k.mesh();
  g.userData.kind = 'ground';
  return g;
}

/** Poplar / wind-bent tree for the bluff crests. */
export function buildTree({ h = 5 } = {}) {
  const k = new Kit();
  k.cyl(0.12, 0.2, h * 0.55, 6, PAL.woodPostDark, { y: h * 0.28 });
  for (let i = 0; i < 6; i++) {
    const a = rnd(0, TAU), r = rnd(0, h * 0.12);
    k.sphere(rnd(0.7, 1.3), rnd() > 0.5 ? PAL.hedgeGreen : PAL.hedgeDark, {
      x: Math.cos(a) * r, y: h * rnd(0.55, 0.95), z: Math.sin(a) * r,
    }, 6, 4);
  }
  const g = k.mesh();
  g.userData.kind = 'ground';
  return g;
}

/** A Norman stone farmhouse on the crest — ruins or intact. */
export function buildFarmhouse({ ruined = false } = {}) {
  const k = new Kit();
  const W = 7, D = 5, H = 3.4;
  k.box(W, H, D, PAL.bluffRock, { y: H / 2 });
  if (!ruined) {
    k.wedge(W + 0.4, 1.8, D + 0.4, PAL.roadEdge, { y: H, ry: 0 });
    k.box(0.8, 0.8, 0.1, PAL.woodPostDark, { y: H * 0.4, z: D / 2 + 0.02 });
    k.box(1.0, 1.4, 0.1, PAL.woodPostDark, { x: -2, y: H * 0.35, z: D / 2 + 0.02 });
    k.cyl(0.2, 0.25, 1.4, 6, PAL.bluffRock, { x: W / 2 - 1, y: H + 1.6, z: 0 });
  } else {
    // collapsed roof beams and breached walls
    for (let i = 0; i < 5; i++) {
      k.cyl(0.09, 0.14, rnd(2, 4), 5, PAL.woodPostDark, {
        x: rnd(-W / 2, W / 2), y: rnd(0.3, 1.4), z: rnd(-D / 2, D / 2), rz: rnd(-1, 1), rx: rnd(-0.6, 0.6),
      });
    }
    k.box(W * 0.5, H * 0.4, D + 0.1, PAL.bluffRock, { x: W * 0.2, y: H * 0.7 });
    k.box(2, 1.2, 0.3, PAL.hedgeDark, { x: -W * 0.2, y: 0.6, z: D / 2 });
  }
  const g = k.mesh();
  g.userData.kind = 'building';
  return g;
}

/** Crater — a dark bowl with a spoil rim, used for the naval bombardment. */
export function buildCrater({ r = 2 } = {}) {
  const k = new Kit();
  k.cyl(r, r * 0.75, 0.5, 10, PAL.earthDark, { y: -0.2 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    k.sphere(rnd(0.2, 0.45), PAL.earth, { x: Math.cos(a) * r, y: rnd(0, 0.15), z: Math.sin(a) * r }, 5, 4);
  }
  const g = k.mesh();
  g.userData.kind = 'ground';
  g.userData.cover = 0.55;
  return g;
}

/** Sandbag emplacement ring for infantry positions. */
export function buildSandbagRing({ r = 1.6, layers = 2 } = {}) {
  const k = new Kit();
  const n = 18;
  for (let l = 0; l < layers; l++) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      k.box(0.42, 0.22, 0.28, (i + l) % 2 ? PAL.sandbag : PAL.sandbagDark, {
        x: Math.cos(a) * r, y: 0.12 + l * 0.22, z: Math.sin(a) * r, ry: -a + Math.PI / 2,
      });
    }
  }
  const g = k.mesh();
  g.userData.kind = 'cover';
  g.userData.cover = 0.75;
  return g;
}

/** Slit trench segment — a dark cut with sandbag lips. */
export function buildSlitTrench({ length = 6 } = {}) {
  const k = new Kit();
  k.box(length, 1.0, 1.2, PAL.earthDark, { y: -0.45 });
  k.box(length, 0.3, 0.4, PAL.earth, { y: 0.1, z: 0.75 });
  k.box(length, 0.3, 0.4, PAL.earth, { y: 0.1, z: -0.75 });
  const g = k.mesh();
  g.userData.kind = 'cover';
  g.userData.cover = 0.8;
  return g;
}

/** Ruined beach villa with a German canteen sign (WN-62's seaside house). */
export function buildVilla({ destroyed = false } = {}) {
  const k = new Kit();
  k.box(8, 5.5, 6, 0x9a8f78, { y: 2.75 });
  k.wedge(8.6, 2.2, 6.6, PAL.roadEdge, { y: 5.5 });
  for (let i = 0; i < 3; i++) {
    k.box(1.2, 1.4, 0.15, PAL.hedgeDark, { x: -2.4 + i * 2.4, y: 3.3, z: 3.05 });
    k.box(1.2, 1.4, 0.15, PAL.hedgeDark, { x: -2.4 + i * 2.4, y: 1.2, z: 3.05 });
  }
  if (destroyed) {
    k.box(6, 3, 3, PAL.earthDark, { x: 1, y: 1.5, z: 1.5, rz: 0.15 });
    k.cyl(0.16, 0.2, 4, 5, PAL.woodPostDark, { x: -2, y: 3.5, rz: 0.7, rx: 0.3 });
  }
  const g = k.mesh();
  g.userData.kind = 'building';
  g.userData.cover = 0.9;
  return g;
}

/** Signpost, mille borne, road marker — flavour for the inland roads. */
export function buildSignpost() {
  const k = new Kit();
  k.cyl(0.06, 0.08, 2.4, 6, PAL.woodPost, { y: 1.2 });
  k.box(0.9, 0.24, 0.04, PAL.usStar, { x: 0.42, y: 2.1, ry: 0.2 });
  k.box(0.8, 0.2, 0.04, PAL.usStar, { x: 0.36, y: 1.78, ry: -0.3 });
  const g = k.mesh();
  g.userData.kind = 'decor';
  return g;
}

export const SURFACE_BUILDERS = {
  shingle: buildShingleBank, grasstuft: buildGrassTuft, scrub: buildScrub, tree: buildTree,
  farmhouse: buildFarmhouse, crater: buildCrater, sandbags: buildSandbagRing,
  trench: buildSlitTrench, villa: buildVilla, signpost: buildSignpost,
};
