// ---------------------------------------------------------------------------
// render/camera.js — cinematic strategy camera
//
// Orbit with drag, zoom with wheel, pan with WASD / edge drag. Three framings:
//   'beach'   low oblique from the sea, the Saving Private Ryan angle
//   'orbit'   high three-quarter over the bluffs
//   'command' top-down command view for ordering squads
// Camera shake is a decaying spring, used by H-Hour, naval fire and bombs.
// ---------------------------------------------------------------------------
import * as THREE from 'three';

export class CameraRig {
  constructor(camera, canvas) {
    this.camera = camera;
    this.canvas = canvas;
    this.target = new THREE.Vector3(0, 6, 20);
    this._targetGoal = this.target.clone();
    this.distance = 280;
    this.distanceGoal = 280;
    this.yaw = 0.12;
    this.yawGoal = 0.12;
    this.pitch = 0.42;
    this.pitchGoal = 0.42;
    this.mode = 'beach';
    this.shakeAmp = 0;
    this.shakeT = 0;
    this.dragging = false;
    this.dragged = false;
    this.lastX = 0; this.lastY = 0;
    this.idleT = 0;
    this.autoPulse = 0;
    this.keys = new Set();
    this._bind();
  }

  _bind() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      this.dragging = true;
      this.dragged = false;
      this.lastX = e.clientX; this.lastY = e.clientY;
      c.setPointerCapture?.(e.pointerId);
    });
    window.addEventListener('pointerup', () => { this.dragging = false; });
    window.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastX, dy = e.clientY - this.lastY;
      if (Math.abs(dx) + Math.abs(dy) > 3) this.dragged = true;
      this.lastX = e.clientX; this.lastY = e.clientY;
      this.yawGoal -= dx * 0.005;
      this.pitchGoal = Math.min(1.35, Math.max(0.08, this.pitchGoal + dy * 0.003));
    });
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.distanceGoal = Math.min(1600, Math.max(18, this.distanceGoal * (1 + Math.sign(e.deltaY) * 0.12)));
    }, { passive: false });
    window.addEventListener('keydown', (e) => this.keys.add(e.code));
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
  }

  shake(amp = 0.5, seconds = 0.8) {
    this.shakeAmp = Math.max(this.shakeAmp, amp);
    this.shakeT = Math.max(this.shakeT, seconds);
  }

  focusOn(x, z, dist = 150) {
    this._targetGoal.set(x, 6, z);
    this.distanceGoal = Math.min(this.distanceGoal, dist);
  }

  setMode(mode) {
    this.mode = mode;
    if (mode === 'command') { this.pitchGoal = 1.25; this.distanceGoal = 420; }
    if (mode === 'orbit') { this.pitchGoal = 0.62; this.distanceGoal = 620; }
    if (mode === 'beach') { this.pitchGoal = 0.3; this.distanceGoal = 220; }
  }

  orbitIdle(dt) {
    this.idleT += dt;
    this.yawGoal += dt * 0.02;
    this.distanceGoal = 320 + Math.sin(this.idleT * 0.11) * 80;
    this.pitchGoal = 0.36 + Math.sin(this.idleT * 0.07) * 0.08;
    this._targetGoal.set(Math.sin(this.idleT * 0.05) * 120, 8, 40);
    this.update(dt);
  }

  update(dt) {
    // keyboard pan, camera-relative
    const panSpeed = this.distance * 0.55 * dt;
    const f = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const r = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    if (this.keys.has('KeyW')) this._targetGoal.addScaledVector(f, panSpeed);
    if (this.keys.has('KeyS')) this._targetGoal.addScaledVector(f, -panSpeed);
    if (this.keys.has('KeyA')) this._targetGoal.addScaledVector(r, -panSpeed);
    if (this.keys.has('KeyD')) this._targetGoal.addScaledVector(r, panSpeed);

    // smooth toward goals
    const k = 1 - Math.pow(0.0016, dt);
    this.target.lerp(this._targetGoal, k);
    this.distance += (this.distanceGoal - this.distance) * k;
    this.yaw += (this.yawGoal - this.yaw) * k;
    this.pitch += (this.pitchGoal - this.pitch) * k;

    // keep the camera on the beach
    this._targetGoal.x = Math.max(-720, Math.min(640, this._targetGoal.x));
    this._targetGoal.z = Math.max(-380, Math.min(600, this._targetGoal.z));

    // shake
    let sx = 0, sy = 0, sz = 0;
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const a = this.shakeAmp * this.shakeT;
      sx = (Math.random() - 0.5) * a;
      sy = (Math.random() - 0.5) * a;
      sz = (Math.random() - 0.5) * a;
      this.shakeAmp *= 0.94;
    }

    const p = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch),
    ).multiplyScalar(this.distance);
    this.camera.position.copy(this.target).add(p).add(new THREE.Vector3(sx, sy, sz));
    // never go below the waves
    this.camera.position.y = Math.max(1.6, this.camera.position.y);
    this.camera.lookAt(this.target.x + sx * 0.4, this.target.y + sy * 0.4, this.target.z + sz * 0.4);

    // subtle breathing of the handheld feel
    this.autoPulse += dt;
    const breathe = Math.sin(this.autoPulse * 0.7) * 0.0006 * this.distance;
    this.camera.position.y += breathe;
  }
}
