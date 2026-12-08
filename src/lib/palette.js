// ---------------------------------------------------------------------------
// palette.js — shared colours + procedural surface textures
//
// The palette is a data table so every builder (vehicles, bunkers, terrain, UI
// swatches) draws from the same swatches. Textures are generated on a canvas at
// boot so the project ships no binaries.
// ---------------------------------------------------------------------------
import * as THREE from 'three';

export const PAL = {
  // ------- armour -------
  oliveDrab: 0x3f4a2e,
  oliveDrabLight: 0x55603b,
  oliveDrabDark: 0x2f3823,
  hullDust: 0x6b6a4d,
  usStar: 0xe8e6d8,
  usBumperBlue: 0x2b4a7a,
  usBumperRed: 0x8a2b2b,
  rubber: 0x1e1f1b,
  gunmetal: 0x2a2c28,
  barrelSteel: 0x3a3d38,
  canvas: 0x6b6a4a,
  canvasDark: 0x54543b,

  // ------- German -------
  feldgrau: 0x4a5242,
  feldgrauDark: 0x3a4034,
  panzerDunkelgelb: 0x8a7a48,
  panzerGrau: 0x54595c,
  panzerGreen: 0x3f4a35,
  panzerBrown: 0x5c4630,
  concrete: 0x8d8a7c,
  concreteDark: 0x6b6a5e,
  concreteShadow: 0x565549,
  concreteStain: 0x6f7362,
  steelDoor: 0x5c6158,
  embrasure: 0x0d0d0c,
  earth: 0x5c4f37,
  earthDark: 0x453b2a,
  sandbag: 0x8a7a55,
  sandbagDark: 0x6f6244,
  woodPost: 0x5b4630,
  woodPostDark: 0x40301f,
  hedgehogSteel: 0x4a423a,
  hedgehogRust: 0x5e3f2c,
  belgianGate: 0x4c443c,
  teller: 0x4a4a42,
  tellerRim: 0x5e5a4a,
  smoke: 0x77736a,
  flakShield: 0x5f6355,

  // ------- terrain -------
  wetSand: 0x8a7a5e,
  sand: 0xa7977a,
  drySand: 0xb7a888,
  shingle: 0x8e8878,
  shingleLight: 0xa8a292,
  grass: 0x5b6135,
  grassDry: 0x77743f,
  bluffDirt: 0x6b5d42,
  bluffRock: 0x75685a,
  bluffScrub: 0x4e5632,
  hedgeGreen: 0x3d4a26,
  hedgeDark: 0x2c351b,
  road: 0x8a8272,
  roadEdge: 0x6f6858,
  stoneWall: 0x8a8272,
  waterDeep: 0x22414a,
  waterShallow: 0x3f6a6e,
  seaFoam: 0xd8d9cf,

  // ------- people / kit -------
  uniformUsa: 0x5b5b43,
  uniformUsaDark: 0x47472f,
  helmetUsa: 0x4c5238,
  helmetNet: 0x3c422e,
  webbingUsa: 0x6d6a4b,
  skinLight: 0xb08a6a,
  skinDark: 0x7b5a3f,
  boot: 0x2a241a,
  uniformGer: 0x4a5242,
  helmetGer: 0x3f4638,
  webbingGer: 0x2d2f26,

  // ------- air / sea -------
  p47Alu: 0x9a9c95,
  p47Olive: 0x4a4f3a,
  p47Invasion: 0xdedad0,
  p47Dark: 0x2e332a,
  canopyGlass: 0x78909a,
  usnGrey: 0x5c6668,
  usnGreyLight: 0x859093,
  hullRed: 0x5a2a22,
  lcvpHull: 0x5a6150,
  lcvpRamp: 0x4a5042,
  lcvpInterior: 0x3f4438,
  lcvpWood: 0x6a5a40,
  rafBlue: 0x1f3f8a,
  usFlagRed: 0xa32d2d,
  usFlagBlue: 0x1f3a6e,
  gerFlagRed: 0xa32d2d,
};

/** Simple linear map helper used by the canvas texture generators. */
function lerpHex(a, b, t) {
  const ca = new THREE.Color(a), cb = new THREE.Color(b);
  return ca.lerp(cb, t);
}

function canvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}

/** Deterministic value-noise so textures look the same every run. */
function noiseFn(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

export function sandyTexture({ base = PAL.sand, spots = PAL.drySand, size = 256, seed = 7, grain = 900 } = {}) {
  const c = canvas(size), x = c.getContext('2d');
  const r = noiseFn(seed);
  x.fillStyle = `#${colorHex(base)}`;
  x.fillRect(0, 0, size, size);
  for (let i = 0; i < grain; i++) {
    const t = r();
    x.fillStyle = `rgba(${t > 0.5 ? 255 : 0},${t > 0.5 ? 245 : 0},${t > 0.5 ? 220 : 0},${0.02 + r() * 0.06})`;
    x.fillRect(r() * size, r() * size, 1 + r() * 2, 1 + r() * 2);
  }
  for (let i = 0; i < 40; i++) {
    x.strokeStyle = `rgba(${hexRGB(spots)},0.08)`;
    x.lineWidth = 1 + r() * 3;
    x.beginPath();
    const y = r() * size;
    x.moveTo(0, y);
    x.bezierCurveTo(size * 0.3, y + 6 - r() * 12, size * 0.6, y - 6 + r() * 12, size, y + 4 - r() * 8);
    x.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function concreteTexture({ base = PAL.concrete, size = 256, seed = 3 } = {}) {
  const c = canvas(size), x = c.getContext('2d');
  const r = noiseFn(seed);
  x.fillStyle = `#${colorHex(base)}`;
  x.fillRect(0, 0, size, size);
  for (let i = 0; i < 700; i++) {
    const t = r();
    const g = 80 + Math.floor(t * 90);
    x.fillStyle = `rgba(${g},${g},${g - 6},${0.05 + r() * 0.1})`;
    const w = 2 + r() * 14;
    x.fillRect(r() * size, r() * size, w, w * (0.3 + r()));
  }
  // form-work seams
  for (let i = 1; i < 4; i++) {
    x.strokeStyle = 'rgba(20,20,16,0.10)';
    x.lineWidth = 1.5;
    x.beginPath();
    x.moveTo(i * size / 4, 0);
    x.lineTo(i * size / 4, size);
    x.stroke();
  }
  // water staining, vertical streaks
  for (let i = 0; i < 24; i++) {
    x.fillStyle = `rgba(30,34,24,${0.03 + r() * 0.07})`;
    const w = 1 + r() * 6;
    x.fillRect(r() * size, r() * size * 0.4, w, r() * size * 0.6);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function hexRGB(n) {
  const c = new THREE.Color(n);
  return `${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)}`;
}
function colorHex(n) {
  const c = new THREE.Color(n);
  const conv = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0');
  // text canvas expects sRGB hex of the sRGB representation; Color is linear, so convert back
  const srgb = c.clone().convertLinearToSRGB();
  return `${conv(srgb.r)}${conv(srgb.g)}${conv(srgb.b)}`;
}
export { colorHex, hexRGB, lerpHex };
