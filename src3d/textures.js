// textures.js — all textures are generated procedurally at runtime (no external art).
import * as THREE from 'three';

function canvas(size = 512) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}

function valueNoise(ctx, size, cells, alpha, tint) {
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const grid = new Float32Array((cells + 1) * (cells + 1));
  for (let i = 0; i < grid.length; i++) grid[i] = Math.random();
  const at = (x, y) => grid[(y % cells) * (cells + 1) + (x % cells)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const fx = (x / size) * cells, fy = (y / size) * cells;
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      const tx = fx - x0, ty = fy - y0;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const v = (at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx) * (1 - sy) + (at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx) * sy;
      const i = (y * size + x) * 4;
      const n = v * alpha + (1 - alpha) * 0.5;
      d[i] = Math.min(255, tint[0] * n * 2);
      d[i + 1] = Math.min(255, tint[1] * n * 2);
      d[i + 2] = Math.min(255, tint[2] * n * 2);
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

function finish(c, repeat = 1) {
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 4;
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeSandTexture() {
  // near-white: this map only modulates the terrain's vertex colours
  const s = 512, c = canvas(s), ctx = c.getContext('2d');
  ctx.fillStyle = '#f0ece2';
  ctx.fillRect(0, 0, s, s);
  valueNoise(ctx, s, 6, 0.22, [238, 234, 224]);
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * s, y = Math.random() * s, r = Math.random() * 1.5 + 0.3;
    const v = 205 + Math.random() * 45;
    ctx.fillStyle = `rgba(${v},${v * 0.99},${v * 0.95},${0.1 + Math.random() * 0.25})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 7);
    ctx.fill();
  }
  return finish(c, 1);
}

export function makeDetailTexture() {
  // very light grain: this map only modulates the terrain's vertex colours,
  // so it must stay close to white or the whole beach turns to mud.
  const s = 512, c = canvas(s), ctx = c.getContext('2d');
  ctx.fillStyle = '#fbfbfb';
  ctx.fillRect(0, 0, s, s);
  valueNoise(ctx, s, 48, 0.06, [251, 251, 251]);
  for (let i = 0; i < 9000; i++) {
    const v = 238 + Math.random() * 17;
    ctx.fillStyle = `rgba(${v},${v},${v},${0.12 + Math.random() * 0.2})`;
    ctx.fillRect(Math.random() * s, Math.random() * s, 0.8 + Math.random() * 1.6, 0.8 + Math.random() * 1.6);
  }
  for (let i = 0; i < 900; i++) {
    const v = 228 + Math.random() * 24;
    ctx.fillStyle = `rgba(${v},${v},${v},0.25)`;
    ctx.beginPath();
    ctx.arc(Math.random() * s, Math.random() * s, 0.5 + Math.random() * 1.2, 0, 7);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeGrassTexture() {
  const s = 512, c = canvas(s), ctx = c.getContext('2d');
  ctx.fillStyle = '#5e6236';
  ctx.fillRect(0, 0, s, s);
  valueNoise(ctx, s, 10, 0.5, [95, 105, 60]);
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * s, y = Math.random() * s;
    ctx.fillStyle = `rgba(${60 + Math.random() * 60},${70 + Math.random() * 60},${30 + Math.random() * 40},0.5)`;
    ctx.fillRect(x, y, 1.4, 2.5 + Math.random() * 2);
  }
  return finish(c, 34);
}

export function makeConcreteTexture() {
  const s = 512, c = canvas(s), ctx = c.getContext('2d');
  ctx.fillStyle = '#e8e6df';
  ctx.fillRect(0, 0, s, s);
  valueNoise(ctx, s, 6, 0.3, [226, 224, 216]);
  for (let i = 0; i < 1200; i++) {
    const x = Math.random() * s, y = Math.random() * s, r = Math.random() * 3 + 0.5;
    const v = 190 + Math.random() * 50;
    ctx.fillStyle = `rgba(${v},${v - 2},${v - 8},0.22)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 7);
    ctx.fill();
  }
  // formwork seams
  ctx.strokeStyle = 'rgba(180,178,170,0.5)';
  ctx.lineWidth = 2;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(0, (s / 4) * i);
    ctx.lineTo(s, (s / 4) * i);
    ctx.stroke();
  }
  return finish(c, 3);
}

export function makeMetalTexture() {
  const s = 256, c = canvas(s), ctx = c.getContext('2d');
  ctx.fillStyle = '#f2f2ee';
  ctx.fillRect(0, 0, s, s);
  valueNoise(ctx, s, 10, 0.18, [240, 240, 236]);
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = `rgba(${205 + Math.random() * 40},${200 + Math.random() * 40},${190 + Math.random() * 40},${Math.random() * 0.16})`;
    ctx.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 14, 1 + Math.random() * 2);
  }
  // weld / plate seams
  ctx.strokeStyle = 'rgba(200,200,195,0.35)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(0, Math.random() * s);
    ctx.lineTo(s, Math.random() * s);
    ctx.stroke();
  }
  return finish(c, 2);
}

export function makeCraterTexture() {
  const s = 256, c = canvas(s), ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(s / 2, s / 2, 4, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(28,22,16,0.95)');
  g.addColorStop(0.42, 'rgba(52,42,30,0.75)');
  g.addColorStop(0.72, 'rgba(96,82,60,0.35)');
  g.addColorStop(1, 'rgba(120,104,78,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  // thrown earth
  for (let i = 0; i < 260; i++) {
    const a = Math.random() * Math.PI * 2, r = 0.45 + Math.random() * 0.5;
    const x = s / 2 + Math.cos(a) * r * s * 0.5, y = s / 2 + Math.sin(a) * r * s * 0.5;
    ctx.fillStyle = `rgba(${60 + Math.random() * 40},${50 + Math.random() * 34},${36 + Math.random() * 24},${0.2 + Math.random() * 0.4})`;
    ctx.beginPath();
    ctx.arc(x, y, 1 + Math.random() * 3.5, 0, 7);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeSmokeTexture() {
  const s = 128, c = canvas(s), ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.85)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

export function makeGlowTexture() {
  const s = 128, c = canvas(s), ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,240,190,0.9)');
  g.addColorStop(0.6, 'rgba(255,150,60,0.35)');
  g.addColorStop(1, 'rgba(255,90,20,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  return new THREE.CanvasTexture(c);
}

export function makeFlagTexture() {
  const c = canvas(64);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1b2a4a';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#c8c8c8';
  for (let i = 0; i < 13; i += 2) ctx.fillRect(0, (i / 13) * 64, 64, 64 / 13);
  ctx.fillStyle = '#8c1c22';
  ctx.fillRect(0, 0, 26, 34);
  const tex = new THREE.CanvasTexture(c);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
