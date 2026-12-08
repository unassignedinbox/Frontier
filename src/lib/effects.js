// ---------------------------------------------------------------------------
// lib/effects.js — instanced battlefield effects
//
// One instanced mesh per effect family (tracers, sparks, smoke puffs, debris,
// splashes, flames) driven by CPU particle pools. Everything is additive or
// standard-blended, so the whole battle costs ~8 draw calls for effects.
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { rnd, TAU } from './geo.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

class ParticlePool {
  constructor(scene, geo, mat, count, { additive = false } = {}) {
    this.mesh = new THREE.InstancedMesh(geo, mat, count);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.renderOrder = additive ? 4 : 2;
    this.cap = count;
    scene.add(this.mesh);
    this.n = 0;
    this.pos = new Float32Array(count * 3);
    this.vel = new Float32Array(count * 3);
    this.life = new Float32Array(count);
    this.maxLife = new Float32Array(count);
    this.size0 = new Float32Array(count);
    this.size1 = new Float32Array(count);
    this.color = new Float32Array(count * 3);
    this.rot = new Float32Array(count * 2); // spin + phase
    this.grav = new Float32Array(count);
    this.drag = new Float32Array(count);
    this.fade = new Float32Array(count);
    this.colors = new Float32Array(count * 3);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(this.colors, 3);
    this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }

  spawn({ x, y, z, vx = 0, vy = 0, vz = 0, life = 1, size = 1, size1 = 1, color = 0xffffff, grav = -9.8, drag = 0.6 } = {}) {
    if (this.n >= this.cap) return;
    const i = this.n++;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = 0; this.maxLife[i] = life;
    this.size0[i] = size; this.size1[i] = size1;
    _c.set(color);
    this.color[i * 3] = _c.r; this.color[i * 3 + 1] = _c.g; this.color[i * 3 + 2] = _c.b;
    this.rot[i * 2] = rnd(0, TAU);
    this.rot[i * 2 + 1] = rnd(-2, 2);
    this.grav[i] = grav;
    this.drag[i] = drag;
  }

  update(dt) {
    let w = 0;
    for (let i = 0; i < this.n; i++) {
      this.life[i] += dt;
      if (this.life[i] >= this.maxLife[i]) continue;
      // clamp against the ground
      if (this.pos[i * 3 + 1] < -2 && this.grav[i] < 0) continue;
      const dr = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[i * 3] *= dr;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * dr + this.grav[i] * dt;
      this.vel[i * 3 + 2] *= dr;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      if (w !== i) this.copy(i, w);
      w++;
    }
    this.n = w;
    for (let i = 0; i < w; i++) this.emit(i);
    this.mesh.count = w;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  copy(from, to) {
    for (let k = 0; k < 3; k++) {
      this.pos[to * 3 + k] = this.pos[from * 3 + k];
      this.vel[to * 3 + k] = this.vel[from * 3 + k];
      this.color[to * 3 + k] = this.color[from * 3 + k];
    }
    this.life[to] = this.life[from];
    this.maxLife[to] = this.maxLife[from];
    this.size0[to] = this.size0[from];
    this.size1[to] = this.size1[from];
    this.grav[to] = this.grav[from];
    this.drag[to] = this.drag[from];
    this.rot[to * 2] = this.rot[from * 2];
    this.rot[to * 2 + 1] = this.rot[from * 2 + 1];
  }

  emit(i) {
    const t = Math.min(1, this.life[i] / this.maxLife[i]);
    const s = this.size0[i] + (this.size1[i] - this.size0[i]) * t;
    _v.set(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]);
    const fade = this.fadeOut ? 1 - t : 1;
    _s.setScalar(s * fade + 0.0001);
    _q.setFromAxisAngle(_up, this.rot[i * 2] + this.rot[i * 2 + 1] * t);
    _m.compose(_v, _q, _s);
    this.mesh.setMatrixAt(i, _m);
    this.mesh.setColorAt(i, _c.setRGB(this.color[i * 3], this.color[i * 3 + 1], this.color[i * 3 + 2]));
  }
}

const _up = new THREE.Vector3(0, 1, 0);

export class Effects {
  constructor(scene) {
    this.scene = scene;
    const dotGeo = new THREE.SphereGeometry(0.5, 5, 4);
    const quadGeo = new THREE.PlaneGeometry(1, 1);

    const tracerMat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const sparkMat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const smokeMat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.42, depthWrite: false,
      side: THREE.DoubleSide, vertexColors: false,
    });
    const debrisMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const splashMat = new THREE.MeshBasicMaterial({ color: 0xdfe8e6, transparent: true, opacity: 0.55, depthWrite: false });

    this.tracers = new ParticlePool(scene, quadGeo, tracerMat, 700, { additive: true });
    this.tracers.fadeOut = true;
    this.sparks = new ParticlePool(scene, dotGeo, sparkMat, 900, { additive: true });
    this.sparks.fadeOut = true;
    this.smoke = new ParticlePool(scene, quadGeo, smokeMat, 520);
    this.smoke.fadeOut = true;
    this.debris = new ParticlePool(scene, new THREE.BoxGeometry(0.6, 0.6, 0.6), debrisMat, 400);
    this.debris.fadeOut = false;
    this.flames = new ParticlePool(scene, quadGeo, flameMat, 260, { additive: true });
    this.flames.fadeOut = true;
    this.splashes = new ParticlePool(scene, dotGeo, splashMat, 240);

    this.wind = new THREE.Vector2(-0.9, 0.55);
    this.time = 0;
  }

  update(dt) {
    this.time += dt;
    this.tracers.update(dt);
    this.sparks.update(dt);
    this.smoke.update(dt);
    this.debris.update(dt);
    this.flames.update(dt);
    this.splashes.update(dt);
  }

  // ---------------------------------------------------------------- effects
  tracer(from, to, { color = 0xffd27a, count = 3, speed = 420, spread = 1.5 } = {}) {
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
    const len = Math.hypot(dx, dy, dz);
    const t = len / speed;
    for (let i = 0; i < count; i++) {
      this.tracers.spawn({
        x: from.x, y: from.y, z: from.z,
        vx: dx / t + rnd(-spread, spread), vy: dy / t + rnd(-spread, spread), vz: dz / t + rnd(-spread, spread),
        life: t, size: 0.55, size1: 0.1, color, grav: -3.2, drag: 0.02,
      });
    }
  }

  muzzle(pos, color = 0xffd9a0, size = 1) {
    this.sparks.spawn({ x: pos.x, y: pos.y, z: pos.z, life: 0.09, size: 0.5 * size, size1: 0.1, color, grav: 0 });
    for (let i = 0; i < 4; i++) {
      this.sparks.spawn({
        x: pos.x, y: pos.y, z: pos.z,
        vx: rnd(-3, 3), vy: rnd(-1, 3), vz: rnd(-3, 3),
        life: rnd(0.2, 0.45), size: 0.09, size1: 0.02, color: 0xffb15a, grav: -4,
      });
    }
    this.smoke.spawn({
      x: pos.x, y: pos.y + 0.1, z: pos.z, vx: 0.4, vy: 1.1, vz: 0.4,
      life: 0.85, size: 0.5 * size, size1: 2.2 * size, color: 0x9a958a, grav: 0.4, drag: 1.6,
    });
  }

  impact(pos, { color = 0x8a7a5e, count = 8, power = 1 } = {}) {
    for (let i = 0; i < count; i++) {
      this.sparks.spawn({
        x: pos.x, y: pos.y, z: pos.z,
        vx: rnd(-4, 4) * power, vy: rnd(1, 6) * power, vz: rnd(-4, 4) * power,
        life: rnd(0.3, 0.8), size: rnd(0.08, 0.2), size1: 0.02, color: i % 3 ? color : 0xffcf8a, grav: -10,
      });
    }
    this.smoke.spawn({
      x: pos.x, y: pos.y + 0.2, z: pos.z, vx: rnd(-0.5, 0.5), vy: 1.2, vz: rnd(-0.5, 0.5),
      life: 1.5, size: 0.7, size1: 3.4, color: 0xa89a80, grav: 0.35, drag: 1.4,
    });
  }

  explosion(pos, { size = 1, water = false, color = 0xffa64a } = {}) {
    const n = Math.round(10 + 18 * size);
    for (let i = 0; i < n; i++) {
      this.flames.spawn({
        x: pos.x + rnd(-0.6, 0.6) * size, y: pos.y + rnd(0, 0.6) * size, z: pos.z + rnd(-0.6, 0.6) * size,
        vx: rnd(-5, 5) * size, vy: rnd(2, 11) * size, vz: rnd(-5, 5) * size,
        life: rnd(0.35, 0.9), size: rnd(0.8, 2.0) * size, size1: 0.2, color: i % 4 === 0 ? 0xfff0b0 : color, grav: -2,
      });
    }
    for (let i = 0; i < 14; i++) {
      this.sparks.spawn({
        x: pos.x, y: pos.y, z: pos.z,
        vx: rnd(-12, 12) * size, vy: rnd(4, 20) * size, vz: rnd(-12, 12) * size,
        life: rnd(0.4, 1.2), size: rnd(0.06, 0.18), size1: 0.01, color: 0xffc470, grav: -18,
      });
    }
    for (let i = 0; i < 10; i++) {
      this.smoke.spawn({
        x: pos.x + rnd(-1, 1) * size, y: pos.y + rnd(0.5, 2.5) * size, z: pos.z + rnd(-1, 1) * size,
        vx: this.wind.x * rnd(0.5, 1.6) + rnd(-1, 1), vy: rnd(0.8, 2.4), vz: this.wind.y * rnd(0.5, 1.6) + rnd(-1, 1),
        life: rnd(4, 9) * size, size: rnd(1.5, 3) * size, size1: rnd(7, 14) * size, color: 0x5b564c, grav: 0.28, drag: 1.1,
      });
    }
    if (water) {
      for (let i = 0; i < 26; i++) {
        this.splashes.spawn({
          x: pos.x + rnd(-1, 1), y: pos.y + 0.3, z: pos.z + rnd(-1, 1),
          vx: rnd(-3, 3), vy: rnd(6, 18) * size, vz: rnd(-3, 3),
          life: rnd(0.7, 1.8), size: rnd(0.3, 0.9), size1: 0.15, color: 0xdde6e2, grav: -11,
        });
      }
    } else {
      for (let i = 0; i < 12; i++) {
        this.debris.spawn({
          x: pos.x, y: pos.y + 0.3, z: pos.z,
          vx: rnd(-8, 8), vy: rnd(5, 16), vz: rnd(-8, 8),
          life: rnd(1.2, 2.4), size: rnd(0.2, 0.6) * size, size1: 0.15, color: i % 2 ? 0x5b4a35 : 0x3a3a34, grav: -14,
        });
      }
    }
  }

  gunSmoke(pos, direction, { intensity = 1 } = {}) {
    this.muzzle(pos, 0xffe0b0, 0.8 * intensity);
  }

  dust(pos, radius = 3, count = 12) {
    for (let i = 0; i < count; i++) {
      const a = rnd(0, TAU), r = rnd(0, radius);
      this.smoke.spawn({
        x: pos.x + Math.cos(a) * r, y: pos.y + 0.2, z: pos.z + Math.sin(a) * r,
        vx: Math.cos(a) * rnd(0.2, 1.4), vy: rnd(0.3, 1.2), vz: Math.sin(a) * rnd(0.2, 1.4),
        life: rnd(2, 4.5), size: rnd(0.6, 1.4), size1: rnd(2.5, 5), color: 0xb2a58c, grav: 0.2, drag: 1.5,
      });
    }
  }

  smokeColumn(pos, height = 12, radius = 3) {
    this.smoke.spawn({
      x: pos.x, y: pos.y + height * 0.5, z: pos.z,
      vx: this.wind.x * 0.6, vy: 2.2, vz: this.wind.y * 0.6,
      life: 14, size: radius, size1: radius * 4.5, color: 0x3d3a34, grav: 0.05, drag: 0.3,
    });
  }

  splash(pos, size = 1) {
    for (let i = 0; i < 18 * size; i++) {
      this.splashes.spawn({
        x: pos.x + rnd(-0.8, 0.8), y: 0.4, z: pos.z + rnd(-0.8, 0.8),
        vx: rnd(-2.5, 2.5), vy: rnd(4, 12) * size, vz: rnd(-2.5, 2.5),
        life: rnd(0.6, 1.4), size: rnd(0.15, 0.5), size1: 0.1, color: 0xe8efec, grav: -12,
      });
    }
  }

  /** Big, slow curtain of smoke for the smoke-and-fire ambience at 06:30. */
  ambientSmoke(pos) {
    this.smoke.spawn({
      x: pos.x + rnd(-20, 20), y: pos.y + rnd(2, 8), z: pos.z + rnd(-10, 10),
      vx: this.wind.x * 1.2, vy: 0.35, vz: this.wind.y * 1.2,
      life: rnd(20, 34), size: rnd(5, 9), size1: rnd(20, 34), color: 0x55514a, grav: 0.05, drag: 0.12,
    });
  }
}
