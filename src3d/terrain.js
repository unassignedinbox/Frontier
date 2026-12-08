// terrain.js — Omaha Beach heightfield (pure math, no three.js, runs in node)
// Coordinate system: X = along the beach (west -> east), Z = inland, Y = up. 1 unit = 1 metre.
// Sea is at negative Z, the bluffs and plateau at large positive Z.

export const WORLD = {
  halfWidth: 640,      // playable x in [-halfWidth, halfWidth]
  zSea: -620,
  zInland: 620,
  waterLevel: 0,
  plateau: 46,
  shingleZ: 196,
  bluffZ: 250,
  bluffTopZ: 292,
};

// The five draws (gaps) that vehicles can use to climb the bluffs.
export const DRAWS = [
  { id: 'D-1', x: -430, wn: 'WN-62' },
  { id: 'D-3', x: -215, wn: 'WN-64' },
  { id: 'E-1', x: 0, wn: 'WN-66' },
  { id: 'E-3', x: 215, wn: 'WN-68' },
  { id: 'F-1', x: 430, wn: 'WN-70' },
];

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);

function hash2(ix, iz) {
  let h = Math.imul(ix | 0, 374761393) + Math.imul(iz | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

export function noise2(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const u = smooth(fx), v = smooth(fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}

export function fbm(x, z, oct = 4, gain = 0.5, lac = 2) {
  let amp = 1, freq = 1, sum = 0, norm = 0;
  for (let i = 0; i < oct; i++) {
    sum += amp * noise2(x * freq, z * freq);
    norm += amp;
    amp *= gain;
    freq *= lac;
  }
  return sum / norm;
}

// Base (un-drawed) profile of the beach.
function baseProfile(z) {
  if (z <= -30) {
    // seabed sloping down and away from the waterline
    return -0.35 + (z + 30) * 0.0135;
  }
  if (z <= WORLD.shingleZ) {
    // flat sand: barely perceptible slope, a few low dunes
    const t = (z + 30) / (WORLD.shingleZ + 30);
    return -0.35 + t * 6.1;
  }
  if (z <= WORLD.bluffZ) {
    // shingle bank / sea wall / shelf
    const t = (z - WORLD.shingleZ) / (WORLD.bluffZ - WORLD.shingleZ);
    return 5.75 + smooth(t) * 2.5;
  }
  if (z <= WORLD.bluffTopZ) {
    // the bluffs: ~45 m of near-vertical chalk and scrub, impassable to armour
    const t = (z - WORLD.bluffZ) / (WORLD.bluffTopZ - WORLD.bluffZ);
    return 8.25 + smooth(t) * (WORLD.plateau - 8.25);
  }
  return WORLD.plateau;
}

export function terrainHeight(x, z) {
  let h = baseProfile(z);

  // broad undulation so the beach is not a perfect plane
  h += (fbm(x * 0.0045 + 11.3, z * 0.0045 - 4.7, 3) - 0.5) * (z < 240 ? 1.1 : 5.0);

  // dune / shingle ridge detail
  if (z > 150 && z < 260) {
    h += Math.max(0, (fbm(x * 0.02, z * 0.02, 3) - 0.45)) * 2.2;
  }

  // bluff face detail (gullies, erosion)
  if (z > WORLD.bluffZ - 24 && z < WORLD.bluffTopZ + 50) {
    // eroded gullies and buttresses: bigger amplitude, higher frequency
    const gully = fbm(x * 0.018 + 7.1, z * 0.018 + 2.2, 4) - 0.5;
    h += gully * 9.0;
    h -= Math.max(0, (fbm(x * 0.05 + 3.3, 1.7, 3) - 0.45)) * 3.2;   // vertical gullies
    h += (fbm(x * 0.075, z * 0.075, 3) - 0.5) * 2.0;
    h += (fbm(x * 0.18, z * 0.18, 2) - 0.5) * 0.7;
  }

  // sand bank undulation (broad enough for the 7 m terrain grid to show)
  if (z > -60 && z < 260) {
    h += Math.sin(x * 0.021 + 1.3) * Math.cos(z * 0.017) * 0.22;
    h += (fbm(x * 0.03, z * 0.03, 3) - 0.5) * 0.5;
    h += (fbm(x * 0.09, z * 0.09, 2) - 0.5) * 0.22;
  }

  // Carve the five draws: compact valleys with a driveable ramp up to the plateau.
  if (z > WORLD.bluffZ - 4) {
    const floor = Math.min(WORLD.plateau, 8.25 + Math.max(0, z - WORLD.bluffZ) * 0.26);
    let m = 0;
    for (let i = 0; i < DRAWS.length; i++) {
      const dx = x - DRAWS[i].x;
      const w = 40 + 16 * clamp((z - WORLD.bluffZ) / 130, 0, 1);
      const q = 1 - (dx * dx) / (w * w);
      if (q > 0) m = Math.max(m, q * q);
    }
    if (m > 0) h = lerp(h, Math.min(h, floor), m * 0.95);
  }

  return h;
}

// Central-difference slope (rise over run) of the heightfield.
export function terrainSlope(x, z) {
  const e = 2.0;
  const hx = terrainHeight(x + e, z) - terrainHeight(x - e, z);
  const hz = terrainHeight(x, z + e) - terrainHeight(x, z - e);
  return Math.sqrt(hx * hx + hz * hz) / (2 * e);
}

export function terrainNormal(x, z, out) {
  const e = 2.0;
  const hx = terrainHeight(x + e, z) - terrainHeight(x - e, z);
  const hz = terrainHeight(x, z + e) - terrainHeight(x, z - e);
  const nx = -hx, ny = 2 * e, nz = -hz;
  const len = Math.hypot(nx, ny, nz) || 1;
  if (out) { out.set(nx / len, ny / len, nz / len); return out; }
  return { x: nx / len, y: ny / len, z: nz / len };
}

export function isSea(x, z) {
  return terrainHeight(x, z) < WORLD.waterLevel - 0.05;
}

export function waterDepth(x, z) {
  return WORLD.waterLevel - terrainHeight(x, z);
}

// Distance from the waterline (positive inland).
export function isBeach(x, z) {
  return z > -40 && z < WORLD.bluffZ;
}

export function dist2(ax, az, bx, bz) {
  const dx = ax - bx, dz = az - bz;
  return dx * dx + dz * dz;
}

// Line of sight across the terrain (used so bunkers can't shoot through the bluffs).
export function hasLOS(ax, ay, az, bx, by, bz) {
  const steps = 14;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = lerp(ax, bx, t);
    const z = lerp(az, bz, t);
    const y = lerp(ay, by, t);
    if (terrainHeight(x, z) > y + 1.2) return false;
  }
  return true;
}

export function groundColor(x, z, h, slope) {
  // returns [r,g,b] 0..1 ; used for terrain vertex colours
  const sand = [0.72, 0.63, 0.46];
  const drySand = [0.79, 0.71, 0.55];
  const wetSand = [0.50, 0.44, 0.34];
  const shingle = [0.55, 0.51, 0.45];
  const dirt = [0.42, 0.35, 0.25];
  const grass = [0.29, 0.36, 0.16];
  const rock = [0.33, 0.31, 0.27];

  const patch = fbm(x * 0.013 + 5.5, z * 0.013 - 2.2, 3);
  let c;
  if (h < 0.5) {
    const t = clamp((0.5 - h) / 2.4, 0, 1);
    c = mix(sand, wetSand, t);
  } else if (z < WORLD.shingleZ - 14) {
    c = mix(sand, drySand, clamp((patch - 0.35) * 1.4, 0, 1));
  } else if (z < WORLD.bluffZ + 6) {
    c = mix(drySand, shingle, smooth(clamp((z - (WORLD.shingleZ - 20)) / 46, 0, 1)));
  } else {
    c = mix(dirt, grass, clamp((h - 8) / 16, 0, 1) * clamp((patch - 0.14) * 1.9, 0, 1));
    const rocky = smooth(clamp((slope - 0.36) / 0.38, 0, 1));
    c = mix(c, rock, rocky);
    // exposed chalk / sand streaks on the steepest faces
    const chalk = smooth(clamp((slope - 0.78) / 0.35, 0, 1)) * clamp((patch - 0.35) * 2.2, 0, 1);
    c = mix(c, [0.58, 0.55, 0.47], chalk * 0.75);
  }
  // subtle large-scale mottling + fine grain
  const n1 = (fbm(x * 0.035, z * 0.035, 3) - 0.5) * 0.10;
  const n2 = (fbm(x * 0.22, z * 0.22, 2) - 0.5) * 0.05;
  const v = 1 + n1 + n2;
  return [clamp(c[0] * v, 0, 1), clamp(c[1] * v, 0, 1), clamp(c[2] * v, 0, 1)];
}

function mix(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

export function formatClock(minutes) {
  // minutes since 00:00
  const total = 6 * 60 + 30 + minutes;
  const h = Math.floor(total / 60) % 24;
  const m = Math.floor(total % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
