// ---------------------------------------------------------------------------
// map/terrain.js — the Omaha Beach battlefield
//
// Coordinate convention (metres):
//   +X = EAST  (toward Colleville / Fox Green)
//   +Z = INLAND (toward the bluffs)   — sea is at negative Z
//   +Y = UP
//   x = 0  is the centre of Easy Red, the boundary between the two assault groups.
//
// Profile, sea → inland (Z):
//   -2600 … -900   open Channel
//   -900  …   0    tidal flat (low water at ~-300, mean high water at 0)
//      0  …  38    shingle bank (rises 2.5 m) + seawall
//     38  … 110    beach flat / minefields behind the seawall
//    110  … 300    bluff face rising 30–55 m (five draws cut into it)
//    300  … 1400   plateau, Normandy bocage and villages
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { PAL, sandyTexture, concreteTexture } from '../lib/palette.js';
import { rnd, TAU } from '../lib/geo.js';

export const WORLD = {
  // tidal / beach extents
  seaZ: -900, lowWaterZ: -300, highWaterZ: 0, shingleZ: 20, seaWallZ: 38,
  flatEndZ: 112, bluffStartZ: 116, bluffEndZ: 296, plateauZ: 1400,
  xMin: -1400, xMax: 1400,
};

export const DRAW_NAMES = ['D-1', 'D-3', 'E-1', 'E-3', 'F-1'];
export const DRAW_LABELS = {
  'D-1': 'D-1 · Vierville', 'D-3': 'D-3 · Les Moulins', 'E-1': 'E-1 · St-Laurent',
  'E-3': 'E-3 · Colleville', 'F-1': 'F-1 · Cabourg',
};
/** Draw centres (x) and widths (m). East side holds E-3/Colleville and F-1. */
export const DRAWS = [
  { name: 'D-1', x: -520, width: 60 },
  { name: 'D-3', x: -290, width: 48 },
  { name: 'E-1', x: -60, width: 70 },
  { name: 'E-3', x: 190, width: 54 },
  { name: 'F-1', x: 380, width: 46 },
];

/** Sectors (beachfront names, west → east). */
export const SECTORS = [
  { name: 'Dog Green', x0: -640, x1: -470 },
  { name: 'Dog White', x0: -470, x1: -330 },
  { name: 'Dog Red', x0: -330, x1: -190 },
  { name: 'Easy Green', x0: -190, x1: -60 },
  { name: 'Easy Red', x0: -60, x1: 150 },
  { name: 'Fox Green', x0: 150, x1: 300 },
  { name: 'Fox Red', x0: 300, x1: 470 },
];

// ---------------------------------------------------------------------------
// height field
// ---------------------------------------------------------------------------
function smoothstep(e0, e1, x) {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

// A fixed pseudo-random ridge field for the bluff, deterministic per x.
function ridge(x, seed) {
  return Math.sin(x * 0.013 + seed) * 0.5 + Math.sin(x * 0.031 + seed * 2.3) * 0.28 + Math.sin(x * 0.071 + seed * 0.7) * 0.16;
}

/** bluff height multiplier per x, with the draws cutting the ridge down to the flat */
export function drawMask(x) {
  let m = 1;
  for (const d of DRAWS) {
    const t = 1 - Math.min(1, Math.abs(x - d.x) / (d.width * 1.85));
    if (t > 0) m = Math.min(m, 1 - smoothstep(0, 1, t) * 0.92);
  }
  return m;
}

/** Terrain height at (x, z) — used by terrain mesh, placements and the sim. */
export function heightAt(x, z) {
  // --- sea and tidal flat ---
  if (z < 0) {
    // tidal flat: -900 → 0 rising from -1.2 to +0.15
    const t = Math.min(1, (z + 900) / 900);
    const base = -1.35 + Math.pow(t, 1.6) * 1.55;
    return base + Math.sin(x * 0.0021) * 0.06;
  }
  // --- shingle bank ---
  if (z < WORLD.seaWallZ) {
    const t = smoothstep(WORLD.highWaterZ, WORLD.shingleZ + 4, z);
    const shingle = t * 2.55;
    // subtle lumps in the stone
    return shingle + Math.sin(x * 0.23 + z * 0.11) * 0.05 * t;
  }
  // --- beach flat ---
  if (z < WORLD.flatEndZ) {
    const t = (z - WORLD.seaWallZ) / (WORLD.flatEndZ - WORLD.seaWallZ);
    return 2.35 + t * 1.1 + Math.sin(x * 0.05) * 0.12 + Math.sin(z * 0.09 + x * 0.02) * 0.08;
  }
  // --- bluff face & plateau ---
  const t = smoothstep(WORLD.bluffStartZ, WORLD.bluffEndZ, z);
  const mask = drawMask(x);
  const ridgeH = 30 + 22 * (0.5 + 0.5 * ridge(x * 0.6, 1.7));
  const bluff = t * ridgeH * mask + smoothstep(0.82, 1, t) * 8 * mask;
  const upland = Math.max(0, (z - WORLD.bluffEndZ)) * 0.012;
  // gentle undulation inland
  const und = z > WORLD.bluffEndZ
    ? Math.sin(x * 0.008) * 1.6 + Math.sin(z * 0.006 + 1.1) * 1.2
    : 0;
  return 3.45 + bluff + upland + und;
}

/** Ground albedo at (x, z): sand → shingle → grass/dirt. */
export function colorAt(x, z) {
  const c = new THREE.Color();
  if (z < -40) {
    // wet sand, darker at the sea edge
    const t = smoothstep(-900, -40, z);
    c.copy(new THREE.Color(PAL.wetSand)).lerp(new THREE.Color(PAL.sand), t);
  } else if (z < 34) {
    c.copy(new THREE.Color(PAL.sand)).lerp(new THREE.Color(PAL.drySand), smoothstep(-40, 30, z));
  } else if (z < 52) {
    c.copy(new THREE.Color(PAL.shingle));
  } else if (z < WORLD.flatEndZ) {
    c.copy(new THREE.Color(PAL.sand)).lerp(new THREE.Color(PAL.grassDry), smoothstep(60, 112, z));
  } else {
    const t = smoothstep(WORLD.bluffStartZ, WORLD.bluffEndZ, z);
    const dirt = new THREE.Color(PAL.bluffDirt);
    const grass = new THREE.Color(PAL.grass);
    const mix = 0.45 + 0.5 * (0.5 + 0.5 * Math.sin(x * 0.08 + z * 0.13));
    c.copy(dirt).lerp(grass, Math.min(1, mix * t + 0.05));
    if (z > WORLD.bluffEndZ) c.lerp(new THREE.Color(PAL.grass), 0.35);
  }
  // wet band along the waterline
  if (z < -280 && z > -420) c.lerp(new THREE.Color(PAL.wetSand), 0.4);
  return c;
}

/** Build the terrain mesh. Segmented in Z more finely near the beach. */
export function buildTerrain({ width = 2800, zMin = -1000, zMax = 1500 } = {}) {
  const segX = 220, segZ = 240;
  const geo = new THREE.PlaneGeometry(width, zMax - zMin, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i) + (zMax + zMin) / 2;
    pos.setZ(i, z);
    pos.setY(i, heightAt(x, z));
    colorAt(x, z).toArray(colors, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const sand = sandyTexture({ seed: 11, grain: 1400 });
  sand.repeat.set(120, 120);
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: sand,
    roughness: 0.96,
    metalness: 0.0,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = 'terrain';
  mesh.userData.kind = 'terrain';
  return mesh;
}

/** The sea: a large animated plane with a shore foam band. */
export function buildSea() {
  const geo = new THREE.PlaneGeometry(4000, 1200, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    color: PAL.waterDeep,
    roughness: 0.12,
    metalness: 0.55,
    transparent: true,
    opacity: 0.94,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, 0.42, -1650);
  mesh.name = 'sea';
  mesh.userData.kind = 'sea';

  // foam line at the water's edge
  const foamGeo = new THREE.PlaneGeometry(3000, 26, 1, 1);
  foamGeo.rotateX(-Math.PI / 2);
  const foamMat = new THREE.MeshStandardMaterial({
    color: PAL.seaFoam, transparent: true, opacity: 0.45, roughness: 1,
  });
  const foam = new THREE.Mesh(foamGeo, foamMat);
  foam.position.set(0, 0.46, -905);
  foam.name = 'surf';
  mesh.add(foam);
  mesh.userData.foam = foam;
  return mesh;
}

/** A bluff cliff ribbon facing the sea (visual cliff faces, not heightfield-only). */
export function buildCliffs() {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: PAL.bluffRock, roughness: 1, flatShading: true });
  const matDirt = new THREE.MeshStandardMaterial({ color: PAL.bluffDirt, roughness: 1, flatShading: true });
  for (let x = -950; x < 950; x += 26) {
    if (drawMask(x) < 0.4) continue;
    const z0 = WORLD.bluffStartZ + 6;
    const h = heightAt(x, WORLD.bluffEndZ - 30) - 3.5;
    const g = new THREE.BoxGeometry(27, h, 5.5, 2, 4, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      p.setX(i, p.getX(i) + Math.sin(p.getY(i) * 0.6 + x) * 1.2);
      p.setZ(i, p.getZ(i) + Math.sin(p.getY(i) * 0.9 + x * 0.3) * 1.0);
    }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, Math.random() > 0.5 ? mat : matDirt);
    m.position.set(x, h / 2 + 1.4, z0 + Math.random() * 3);
    m.rotation.z = rnd(-0.05, 0.05);
    m.receiveShadow = true;
    m.castShadow = false;
    group.add(m);
  }
  group.name = 'cliffs';
  return group;
}

/** Build the full terrain stack (terrain + sea + cliffs). */
export function buildWorld() {
  const g = new THREE.Group();
  g.name = 'beach-world';
  const terrain = buildTerrain();
  const sea = buildSea();
  g.add(terrain, sea);
  g.userData.terrain = terrain;
  g.userData.sea = sea;
  return g;
}

/** Sector lookup by x. */
export function sectorAt(x) {
  for (const s of SECTORS) if (x >= s.x0 && x < s.x1) return s.name;
  return x < -640 ? 'Dog Green' : 'Fox Red';
}

export { smoothstep };
