// fx.js — pooled visual effects: particles, tracer beams, explosions, smoke, splashes.
import * as THREE from 'three';

const BEAM_AXIS = new THREE.Vector3(1, 0, 0);
const BEAM_DIR = new THREE.Vector3();
const MAX_PARTICLES = 3000;
const MAX_TRACERS = 220;
const MAX_FLASH = 48;

const PARTICLE_VS = `
  attribute float aSize;
  attribute vec3 aColor;
  attribute float aAlpha;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * (420.0 / max(-mv.z, 1.0));
    gl_Position = projectionMatrix * mv;
  }`;
const PARTICLE_FS = `
  uniform sampler2D uMap;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec4 t = texture2D(uMap, gl_PointCoord);
    if (t.a < 0.01) discard;
    gl_FragColor = vec4(vColor, t.a * vAlpha);
  }`;

export class FX {
  constructor(scene, tex, craters) {
    this.scene = scene;
    this.craters = craters;
    this.time = 0;

    // ---------------- particles
    this.parts = [];
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.parts.push({ alive: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 1, r: 1, g: 1, b: 1, drag: 0.96, grav: 0, fade: 1, grow: 0 });
    }
    this.posArr = new Float32Array(MAX_PARTICLES * 3);
    this.sizeArr = new Float32Array(MAX_PARTICLES);
    this.colArr = new Float32Array(MAX_PARTICLES * 3);
    this.alphaArr = new Float32Array(MAX_PARTICLES);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.posArr, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.sizeArr, 1));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.colArr, 3));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphaArr, 1));
    geo.setDrawRange(0, 0);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 5000);

    this.pmat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: tex.smoke } },
      vertexShader: PARTICLE_VS,
      fragmentShader: PARTICLE_FS,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    this.points = new THREE.Points(geo, this.pmat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);

    // additive glow layer (fire, sparks, tracers flash)
    const geo2 = geo.clone();
    geo2.setAttribute('position', new THREE.BufferAttribute(this.posArr, 3));
    const gmat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: tex.glow } },
      vertexShader: PARTICLE_VS,
      fragmentShader: PARTICLE_FS,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    // separate buffers so the two layers don't fight: additive draws from its own arrays
    this.aPos = new Float32Array(MAX_PARTICLES * 3);
    this.aSize = new Float32Array(MAX_PARTICLES);
    this.aCol = new Float32Array(MAX_PARTICLES * 3);
    this.aAlpha = new Float32Array(MAX_PARTICLES);
    geo2.setAttribute('position', new THREE.BufferAttribute(this.aPos, 3));
    geo2.setAttribute('aSize', new THREE.BufferAttribute(this.aSize, 1));
    geo2.setAttribute('aColor', new THREE.BufferAttribute(this.aCol, 3));
    geo2.setAttribute('aAlpha', new THREE.BufferAttribute(this.aAlpha, 1));
    geo2.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 5000);
    this.glowGeo = geo2;
    this.glowPoints = new THREE.Points(geo2, gmat);
    this.glowPoints.frustumCulled = false;
    this.glowPoints.renderOrder = 6;
    scene.add(this.glowPoints);

    // ---------------- tracer beams
    const beamGeo = new THREE.BoxGeometry(1, 0.07, 0.07);
    beamGeo.translate(0.5, 0, 0);
    this.beamMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
    this.beams = new THREE.InstancedMesh(beamGeo, this.beamMat, MAX_TRACERS);
    this.beams.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_TRACERS * 3), 3);
    this.beams.frustumCulled = false;
    this.beams.renderOrder = 7;
    scene.add(this.beams);
    this.tracers = [];
    for (let i = 0; i < MAX_TRACERS; i++) this.tracers.push({ alive: false, t: 0, dur: 0.1, fx: 0, fy: 0, fz: 0, tx: 0, ty: 0, tz: 0, len: 6, r: 1, g: 0.9, b: 0.6 });
    this.tracerCursor = 0;

    // ---------------- explosion flashes
    const flashGeo = new THREE.SphereGeometry(1, 12, 10);
    this.flashMat = new THREE.MeshBasicMaterial({ color: 0xffcf88, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    this.flashes = new THREE.InstancedMesh(flashGeo, this.flashMat, MAX_FLASH);
    this.flashes.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_FLASH * 3), 3);
    this.flashes.frustumCulled = false;
    this.flashes.renderOrder = 8;
    scene.add(this.flashes);
    this.flashPool = [];
    for (let i = 0; i < MAX_FLASH; i++) this.flashPool.push({ alive: false, t: 0, dur: 0.35, x: 0, y: 0, z: 0, size: 4 });
    this.flashCursor = 0;

    this.dummy = new THREE.Object3D();
    this.smokeEmitters = [];
    this.light = new THREE.PointLight(0xffb060, 0, 220, 2);
    this.light.visible = false;
    scene.add(this.light);
    this.lightTimer = 0;
  }

  // ------------------------------------------------------------ particle spawn
  spawn(p) {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const q = this.parts[(this._c = ((this._c || 0) + 1) % MAX_PARTICLES)];
      if (!q.alive) {
        Object.assign(q, p, { alive: true, life: 0 });
        return q;
      }
    }
    return null;
  }

  puff(x, y, z, opts = {}) {
    const {
      count = 6, speed = 4, spread = 1.0, size = 3, life = 1.4,
      color = [0.55, 0.52, 0.46], rise = 1.4, gravity = 0.2, drag = 0.93,
      sizeGrow = 3, additive = false, dir = null,
    } = opts;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const up = Math.random() * 1.6;
      const sp = speed * (0.4 + Math.random() * 0.8);
      const p = {
        x, y, z,
        vx: Math.cos(a) * spread * sp + (dir ? dir.x * speed * 0.6 : 0),
        vy: rise * (0.4 + Math.random()) + up,
        vz: Math.sin(a) * spread * sp + (dir ? dir.z * speed * 0.6 : 0),
        max: life * (0.7 + Math.random() * 0.6),
        size: size * (0.7 + Math.random() * 0.7),
        r: color[0], g: color[1], b: color[2],
        drag, grav: gravity, grow: sizeGrow, additive,
      };
      this.spawn(p);
    }
  }

  tracer(from, to, kind = 'gun') {
    let len = 7, dur = 0.13, col = [1.0, 0.86, 0.55];
    if (kind === 'mg') { len = 8; dur = 0.11; col = [1.0, 0.92, 0.62]; }
    else if (kind === 'at') { len = 22; dur = 0.16; col = [1.0, 0.75, 0.45]; }
    else if (kind === 'flak') { len = 26; dur = 0.18; col = [1.0, 0.68, 0.35]; }
    else if (kind === 'tank') { len = 16; dur = 0.15; col = [1.0, 0.82, 0.5]; }
    else if (kind === 'air') { len = 20; dur = 0.14; col = [1.0, 0.9, 0.7]; }
    const t = this.tracers[this.tracerCursor];
    this.tracerCursor = (this.tracerCursor + 1) % MAX_TRACERS;
    Object.assign(t, {
      alive: true, t: 0, dur,
      fx: from.x, fy: from.y, fz: from.z,
      tx: to.x, ty: to.y, tz: to.z, len, r: col[0], g: col[1], b: col[2],
    });
  }

  flash(x, y, z, size, dur = 0.3, color = [1, 0.8, 0.5]) {
    const f = this.flashPool[this.flashCursor];
    this.flashCursor = (this.flashCursor + 1) % MAX_FLASH;
    Object.assign(f, { alive: true, t: 0, dur, x, y, z, size });
    f.r = color[0]; f.g = color[1]; f.b = color[2];
    if (dur > 0.3) {
      this.light.position.set(x, y + 6, z);
      this.light.intensity = size * 6;
      this.light.distance = size * 12;
      this.light.visible = true;
      this.lightTimer = 0.22;
    }
  }

  smokeColumn(x, y, z, size = 1.6) {
    this.smokeEmitters.push({ x, y, z, size, acc: 0, t: 0 });
  }

  explosion(x, y, z, radius = 5, kind = 'ground') {
    const big = radius > 12;
    this.flash(x, y, z, radius * 0.26, big ? 0.26 : 0.18, [1.0, 0.72, 0.38]);
    // fireball
    this.puff(x, y + radius * 0.2, z, {
      count: big ? 26 : 12, speed: radius * 1.4, spread: 1.0, size: radius * 0.55,
      life: 0.55, color: [1.0, 0.62, 0.22], rise: 2.2, gravity: -1.2, drag: 0.88, sizeGrow: 1.2, additive: true,
    });
    // sparks
    this.puff(x, y + 0.4, z, {
      count: big ? 22 : 10, speed: radius * 3.2, spread: 1.0, size: radius * 0.12,
      life: 0.7, color: [1.0, 0.85, 0.45], rise: 3.5, gravity: 9, drag: 0.99, sizeGrow: 0, additive: true,
    });
    // smoke
    this.puff(x, y + radius * 0.3, z, {
      count: big ? 22 : 10, speed: radius * 1.1, spread: 1.0, size: radius * 0.7,
      life: 2.4, color: [0.28, 0.26, 0.24], rise: 2.6, gravity: -0.6, drag: 0.94, sizeGrow: 5,
    });
    // dirt
    if (kind !== 'air') {
      this.puff(x, y + 0.3, z, {
        count: big ? 14 : 7, speed: radius * 2.0, spread: 1.0, size: radius * 0.18,
        life: 1.6, color: [0.42, 0.35, 0.24], rise: 3.0, gravity: 6, drag: 0.98, sizeGrow: 0.4,
      });
      if (this.craters && radius > 3) this.craters.add(x, z, radius * (0.55 + Math.random() * 0.25));
    }
  }

  splash(x, z, big = false) {
    this.puff(x, 0.3, z, {
      count: big ? 26 : 12, speed: 5, spread: 1.0, size: big ? 2.6 : 1.3,
      life: 1.3, color: [0.92, 0.94, 0.93], rise: big ? 9 : 5, gravity: 9, drag: 0.96, sizeGrow: 1.4,
    });
  }

  dust(x, y, z, size = 2) {
    this.puff(x, y + 0.4, z, { count: 5, speed: 2.2, spread: 1, size, life: 1.2, color: [0.52, 0.45, 0.33], rise: 0.9, gravity: 0.4, drag: 0.9, sizeGrow: 2 });
  }

  muzzle(x, y, z) {
    this.flash(x, y, z, 1.6, 0.09, [1, 0.9, 0.6]);
    this.puff(x, y, z, { count: 4, speed: 5, spread: 0.5, size: 1.2, life: 0.5, color: [0.5, 0.48, 0.42], rise: 0.6, gravity: -0.4, drag: 0.85, sizeGrow: 3 });
  }

  flameJet(x, y, z, dir, len) {
    for (let i = 0; i < 6; i++) {
      const t = Math.random();
      const px = x + dir.x * len * t, pz = z + dir.z * len * t;
      this.puff(px, y + Math.random() * 0.6, pz, {
        count: 1, speed: 2.5, spread: 0.6, size: 2.6 + Math.random() * 2, life: 0.5,
        color: [1.0, 0.55 + Math.random() * 0.3, 0.15], rise: 2.4, gravity: -2.5, drag: 0.9, sizeGrow: 3.5, additive: true,
      });
    }
    this.flash(x + dir.x * len * 0.6, y + 0.5, z + dir.z * len * 0.6, 2.4, 0.12, [1, 0.6, 0.2]);
  }

  update(dt) {
    this.time += dt;
    // particles
    let n = 0, gn = 0;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const q = this.parts[i];
      if (!q.alive) continue;
      q.life += dt;
      if (q.life >= q.max) { q.alive = false; continue; }
      q.vy += q.grav * dt;
      q.vx *= Math.pow(q.drag, dt * 60);
      q.vy *= Math.pow(q.drag, dt * 60);
      q.vz *= Math.pow(q.drag, dt * 60);
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.z += q.vz * dt;
      if (q.y < 0.05) { q.y = 0.05; q.vy *= -0.15; q.vx *= 0.7; q.vz *= 0.7; }
      const k = q.life / q.max;
      const alpha = Math.sin(Math.min(1, k * 1.15) * Math.PI) * (1 - k * 0.35);
      const size = q.size * (1 + q.grow * k);
      if (q.additive) {
        this.aPos[gn * 3] = q.x; this.aPos[gn * 3 + 1] = q.y; this.aPos[gn * 3 + 2] = q.z;
        this.aSize[gn] = size;
        this.aCol[gn * 3] = q.r; this.aCol[gn * 3 + 1] = q.g; this.aCol[gn * 3 + 2] = q.b;
        this.aAlpha[gn] = Math.max(0, alpha);
        gn++;
      } else {
        this.posArr[n * 3] = q.x; this.posArr[n * 3 + 1] = q.y; this.posArr[n * 3 + 2] = q.z;
        this.sizeArr[n] = size;
        this.colArr[n * 3] = q.r; this.colArr[n * 3 + 1] = q.g; this.colArr[n * 3 + 2] = q.b;
        this.alphaArr[n] = Math.max(0, alpha * 0.9);
        n++;
      }
    }
    const g = this.points.geometry;
    g.setDrawRange(0, n);
    g.attributes.position.needsUpdate = true;
    g.attributes.aSize.needsUpdate = true;
    g.attributes.aColor.needsUpdate = true;
    g.attributes.aAlpha.needsUpdate = true;

    this.glowGeo.setDrawRange(0, gn);
    this.glowGeo.attributes.position.needsUpdate = true;
    this.glowGeo.attributes.aSize.needsUpdate = true;
    this.glowGeo.attributes.aColor.needsUpdate = true;
    this.glowGeo.attributes.aAlpha.needsUpdate = true;

    // tracers
    const d = this.dummy;
    for (let i = 0; i < MAX_TRACERS; i++) {
      const t = this.tracers[i];
      if (!t.alive) {
        d.position.set(0, -1000, 0);
        d.scale.setScalar(0.0001);
        d.rotation.set(0, 0, 0);
        d.updateMatrix();
        this.beams.setMatrixAt(i, d.matrix);
        this.beams.setColorAt(i, new THREE.Color(0, 0, 0));
        continue;
      }
      t.t += dt;
      if (t.t >= t.dur) { t.alive = false; i--; continue; }
      const k = t.t / t.dur;
      const hx = t.fx + (t.tx - t.fx) * k;
      const hy = t.fy + (t.ty - t.fy) * k;
      const hz = t.fz + (t.tz - t.fz) * k;
      const dx = t.tx - t.fx, dy = t.ty - t.fy, dz = t.tz - t.fz;
      const dist = Math.hypot(dx, dy, dz) || 1;
      const len = Math.min(t.len, dist * 0.5);
      d.position.set(hx - (dx / dist) * len, hy - (dy / dist) * len, hz - (dz / dist) * len);
      // the beam geometry runs along +X: align that axis with the shot direction
      d.quaternion.setFromUnitVectors(BEAM_AXIS, BEAM_DIR.set(dx / dist, dy / dist, dz / dist));
      const fade = 1 - k * 0.5;
      d.scale.set(len, fade, fade);
      d.updateMatrix();
      this.beams.setMatrixAt(i, d.matrix);
      this.beams.setColorAt(i, new THREE.Color(t.r * fade, t.g * fade, t.b * fade));
    }
    this.beams.instanceMatrix.needsUpdate = true;
    if (this.beams.instanceColor) this.beams.instanceColor.needsUpdate = true;

    // flashes
    for (let i = 0; i < MAX_FLASH; i++) {
      const f = this.flashPool[i];
      if (!f.alive) {
        d.position.set(0, -1000, 0);
        d.scale.setScalar(0.0001);
        d.rotation.set(0, 0, 0);
        d.updateMatrix();
        this.flashes.setMatrixAt(i, d.matrix);
        if (this.flashes.instanceColor) this.flashes.setColorAt(i, new THREE.Color(0, 0, 0));
        continue;
      }
      f.t += dt;
      if (f.t >= f.dur) { f.alive = false; i--; continue; }
      const k = f.t / f.dur;
      const s = f.size * (0.5 + k * 0.9);
      d.position.set(f.x, f.y, f.z);
      d.rotation.set(0, 0, 0);
      d.scale.setScalar(s);
      d.updateMatrix();
      this.flashes.setMatrixAt(i, d.matrix);
      if (this.flashes.instanceColor) {
        const a = (1 - k) * (1 - k);
        this.flashes.setColorAt(i, new THREE.Color(1 * a, 0.75 * a, 0.4 * a));
      }
    }
    this.flashes.instanceMatrix.needsUpdate = true;
    if (this.flashes.instanceColor) this.flashes.instanceColor.needsUpdate = true;

    // smoke columns
    for (const s of this.smokeEmitters) {
      s.acc += dt;
      s.t += dt;
      while (s.acc > 0.16) {
        s.acc -= 0.16;
        this.puff(s.x + (Math.random() - 0.5) * 2, s.y + 1, s.z + (Math.random() - 0.5) * 2, {
          count: 1, speed: 0.8, spread: 1, size: 2.2 * s.size,
          life: 4.5, color: [0.18, 0.17, 0.16], rise: 5.5, gravity: -0.35, drag: 0.985, sizeGrow: 7,
        });
      }
    }

    if (this.lightTimer > 0) {
      this.lightTimer -= dt;
      this.light.intensity *= 0.86;
      if (this.lightTimer <= 0) this.light.visible = false;
    }
  }
}
