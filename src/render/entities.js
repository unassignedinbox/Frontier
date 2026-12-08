// ---------------------------------------------------------------------------
// render/entities.js — sim → scene binding
//
// Maintains one three.js object per sim entity and syncs transforms, turret
// yaw, screen state, wrecks and effects. Also handles the *instanced* soldier
// rendering: every squad is a handful of figures rebuilt only when it changes
// state, so a 400-man beach stays smooth.
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { buildAsset } from '../assets/index.js';
import * as SOLDIER_MODULE from '../assets/soldiers.js';
import { warMaterial } from '../lib/geo.js';
import { heightAt } from '../map/terrain.js';
import { PAL } from '../lib/palette.js';
import { SIDE } from '../sim/battle.js';

const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3(1, 1, 1);
const _m = new THREE.Matrix4();

export class EntityView {
  constructor({ scene, effects, audio, level }) {
    this.scene = scene;
    this.effects = effects;
    this.audio = audio;
    this.level = level;
    this.root = new THREE.Group();
    this.root.name = 'entities';
    scene.add(this.root);

    this.views = new Map();       // entity.id -> { obj, ...}
    this.soldierPool = new SoldierPool(scene);
    this.debrisPool = [];
    this.backgroundCraft = [];
    this.aircraft = [];
    this.ships = new Map();
    this.time = 0;
    this.beachFocus = new THREE.Vector3(0, 0, 20);
    this.selected = null;
  }

  select(entity) {
    if (this.selected?.obj) this.selected.obj.traverse((o) => {
      if (o.material?.emissive?.setHex && o.userData.origEmissive !== false) o.material.emissive.setHex(0x000000);
    });
    this.selected = entity ? this.views.get(entity.id) : null;
  }

  sync(battle, dt) {
    this.time += dt;
    // ------------------------------------------------------------ squads
    for (const sq of battle.squads) {
      let v = this.views.get(sq.id);
      if (!v && sq.alive && sq.state !== 'sea') {
        v = { kind: 'squad', squad: sq };
        this.views.set(sq.id, v);
      }
      if (!v) continue;
      this.soldierPool.syncSquad(sq, this.time);
      if (!sq.alive) {
        this.soldierPool.removeSquad(sq.id);
      }
    }
    // ------------------------------------------------------------ emplacements
    for (const e of battle.emplacements) {
      let v = this.views.get(e.id);
      if (!v) {
        const obj = this._findEmplacementObject(e);
        v = { obj, emplacement: e, baseY: obj?.position.y };
        if (obj) {
          obj.userData.simEntity = e;
          obj.traverse((o) => { if (o.isMesh) o.userData.clickable = e; });
        }
        this.views.set(e.id, v);
      }
      if (v.obj) {
        // destroyed bunkers: darken + drop a smoke column
        if (!e.alive && !v.wrecked) {
          v.wrecked = true;
          v.obj.traverse((o) => {
            if (o.isMesh && o.material && o.material.vertexColors) {
              // bake a heavy scorch by cloning material once
              o.material = o.material.clone();
              o.material.color.multiplyScalar(0.35);
            }
          });
          this.effects.smokeColumn(new THREE.Vector3(e.x, e.y, e.z), 10, 3.5);
          this.effects.explosion(new THREE.Vector3(e.x, e.y + 1, e.z), { size: 1.8 });
        }
      }
    }
    // ------------------------------------------------------------ vehicles
    for (const veh of battle.vehicles) {
      let v = this.views.get(veh.id);
      if (!v && veh.alive) {
        const obj = this._buildVehicle(veh);
        this.root.add(obj);
        v = { obj, vehicle: veh };
        this.views.set(veh.id, v);
      }
      if (!v?.obj) continue;
      const o = v.obj;
      o.position.set(veh.x, veh.y - (veh.state === 'afloat' || veh.state === 'wading' ? 1.1 : 0), veh.z);
      if (veh.heading !== undefined) o.rotation.y = veh.heading;
      // DD screen visibility — search by node name since parts refer to the turret
      if (o.userData._ddScreen === undefined) {
        o.userData._ddScreen = o.getObjectByName('ddScreen') || null;
      }
      const screen = o.userData._ddScreen;
      if (screen) screen.visible = veh.ddScreen !== false;
      // sunk: leave a marker and remove the body
      if (veh.state === 'sunk' && !v.sunk) {
        v.sunk = true;
        o.visible = true;
        o.position.y = -1.6;            // sunk to the hull, screen topside
        o.rotation.z = 0.35;
        this.effects.splash(new THREE.Vector3(veh.x, 0.2, veh.z), 1.5);
        // bubbles / oil slick
        this.effects.splash(new THREE.Vector3(veh.x, 0, veh.z), 1.4);
        const marker = new THREE.Mesh(
          new THREE.RingGeometry(2, 3.2, 16),
          new THREE.MeshBasicMaterial({ color: 0x1a1a18, transparent: true, opacity: 0.5, side: THREE.DoubleSide }),
        );
        marker.rotation.x = -Math.PI / 2;
        marker.position.set(veh.x, 0.55, veh.z);
        this.root.add(marker);
      }
      if (veh.state === 'disabled' && !v.wrecked) {
        v.wrecked = true;
        o.traverse((mesh) => {
          if (mesh.isMesh && mesh.material && mesh.material.vertexColors) {
            mesh.material = mesh.material.clone();
            mesh.material.color.multiplyScalar(0.3);
          }
        });
        this.effects.explosion(new THREE.Vector3(veh.x, veh.y + 1, veh.z), { size: 1.4 });
        this.effects.smokeColumn(new THREE.Vector3(veh.x, veh.y + 1, veh.z), 6, 2);
      }
      // track dust
      if (veh.alive && veh.z > 30 && Math.random() < dt * 2) {
        this.effects.dust(new THREE.Vector3(veh.x, veh.y, veh.z), 1.4, 2);
      }
    }
    // ------------------------------------------------------------ craft
    for (const c of battle.crafts) {
      let v = this.views.get(c.id);
      if (!v) {
        const obj = buildAsset('lcvp');
        obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        this.root.add(obj);
        v = { obj, craft: c };
        this.views.set(c.id, v);
        // engine audio hook is created lazily near the camera in Game
      }
      const o = v.obj;
      if (!c.alive) {
        if (o.visible) {
          this.effects.splash(new THREE.Vector3(c.x, 0.4, c.z), 1.2);
          o.visible = false;
        }
        continue;
      }
      o.position.set(c.x, Math.max(0.1, c.y), c.z);
      o.rotation.y = c.heading;
      // ramp animation on unload
      const t = c.state === 'unloading'
        ? Math.min(1, c.unloadT / 0.8)
        : c.state === 'retiring' ? Math.max(0, 1 - c.unloadT / 3) : 0;
      if (o.userData.rampDoor) o.userData.rampDoor.rotation.x = -t * 1.3;
      // bow wave
      if (c.state === 'approach' && Math.random() < dt * 6) {
        this.effects.splashes.spawn({
          x: c.x + Math.sin(c.heading) * 4, y: 0.35, z: c.z + Math.cos(c.heading) * 4,
          vx: -Math.sin(c.heading) * 1.4, vy: 0.9, vz: -Math.cos(c.heading) * 1.4,
          life: 0.9, size: 0.4, size1: 0.9, color: 0xdfe8e4, grav: -9,
        });
      }
      // beach crash / broach visual
      if (c.broached && !v.broachHint) {
        v.broachHint = true;
        o.rotation.z = 0.28;
      }
    }
    // ------------------------------------------------------------ aircraft
    this._syncAircraft(battle, dt);
    // ------------------------------------------------------------ beach background life
    this._syncShips(battle, dt);
    this._syncAmbient(dt);
  }

  _findEmplacementObject(e) {
    // match by position among strongpoint object anchors stored by the level
    const anchors = this.level.strongpoints || [];
    for (const s of anchors) {
      if (s.sp.id === e.nestId && Math.abs(s.gun.x - e.x) < 0.5 && Math.abs(s.gun.z - e.z) < 0.5) {
        return s.obj;
      }
    }
    return new THREE.Group();
  }

  _buildVehicle(veh) {
    const id = veh.variant || 'm4a1-sherman';
    const obj = buildAsset(id);
    if (veh.ddScreen) {
      // ensure the screen is visible on DD variants
      obj.traverse((o) => { if (o.name === 'ddScreen') o.visible = true; });
    }
    obj.userData.parts = obj.userData.parts || {};
    return obj;
  }

  _syncShips(battle, dt) {
    for (const s of this.level.ships || []) {
      if (!this.ships.has(s.id)) this.ships.set(s.id, s);
      const obj = s.obj;
      obj.position.y = 0.25 + Math.sin(this.time * 0.24 + s.x) * 0.35;
      obj.rotation.z = Math.sin(this.time * 0.17 + s.z) * 0.012;
      // muzzle flash during naval barrages
      if (battle.navalActive && Math.random() < dt * 0.9) {
        const muzzle = new THREE.Vector3(
          s.x + Math.sin(obj.rotation.y) * 60, 8.5, s.z + Math.cos(obj.rotation.y) * 60,
        );
        this.effects.muzzle(muzzle, 0xffd9a0, 4);
        this.effects.smoke.spawn({
          x: muzzle.x, y: muzzle.y, z: muzzle.z, vx: 0, vy: 0.6, vz: 0,
          life: 5, size: 3, size1: 11, color: 0x8d887c, grav: 0.1, drag: 0.4,
        });
        if (this.audio) this.audio.cannon(this._pan(s.x), 4000);
      }
    }
  }

  _syncAircraft(battle, dt) {
    for (const a of battle.aircraft) {
      let v = this.views.get(a.id);
      if (!v) continue;
    }
    // handled by Game.spawnSortie; nothing to sync here
  }

  _syncAmbient(dt) {
    // slow drift of the sea
    if (this.level.sea) {
      const t = this.time * 0.05;
      this.level.sea.position.z = -1620 + Math.sin(t) * 1.5;
    }
    // grass fire smoke on the bluff had a huge effect at Omaha — model it as
    // periodic columns from the scrub
    if (Math.random() < dt * 0.5) {
      const x = -300 + Math.random() * 700;
      const z = 120 + Math.random() * 80;
      this.effects.ambientSmoke(new THREE.Vector3(x, heightAt(x, z), z));
    }
  }

  spawnAircraft({ type = 'p47', count = 3, target, onRelease }) {
    const group = new THREE.Group();
    const planes = [];
    for (let i = 0; i < count; i++) {
      const p = buildAsset(type === 'b26' ? 'b26' : 'p47d');
      const spread = type === 'b26' ? 26 : 16;
      p.position.set((i - count / 2) * spread, 0, -i * spread * 0.7);
      p.rotation.y = Math.PI;
      group.add(p);
      planes.push(p);
    }
    const from = new THREE.Vector3(target.x - 2400, 220, -2600);
    group.position.copy(from);
    this.scene.add(group);
    const speed = type === 'b26' ? 120 : 160;
    const dir = new THREE.Vector3(target.x, 40, target.z).sub(from).normalize();
    const audioEngine = this.audio?.aircraftEngine();
    let released = false;
    const view = {
      group, planes, target, speed, dir, released, t: 0, audioEngine,
      update: (dt) => {
        view.t += dt;
        group.position.addScaledVector(dir, speed * dt);
        group.lookAt(group.position.clone().add(dir));
        // slight bank and altitude
        group.position.y = 220 - Math.min(150, view.t * 40);
        if (audioEngine) {
          const rel = group.position.distanceTo(this.beachFocus);
          audioEngine.setGain(Math.max(0, 1 - rel / 2200));
          audioEngine.setPitch(1 - rel / 4000);
          audioEngine.setPan(this._pan(group.position.x));
        }
        if (!released && group.position.distanceTo(new THREE.Vector3(target.x, 40, target.z)) < 260) {
          released = true;
          onRelease?.(new THREE.Vector3(target.x, 0, target.z));
          audioEngine?.stop();
          this.scene.remove(group);
          view.done = true;
        }
        if (!view.done && view.t > 40) {
          audioEngine?.stop();
          this.scene.remove(group);
          view.done = true;
        }
      },
    };
    this.aircraft.push(view);
    return view;
  }

  _pan(x) {
    // simple pan by x relative to the camera-ish focus
    return Math.max(-1, Math.min(1, (x - this.beachFocus.x) / 600));
  }

  updateAircraft(dt) {
    for (const a of this.aircraft) a.update(dt);
    this.aircraft = this.aircraft.filter((a) => !a.done);
  }

  dispose() {
    this.scene.remove(this.root);
    this.soldierPool.dispose();
  }
}

// ---------------------------------------------------------------------------
// SoldierPool — every living squad drawn as a few figures on the ground
// ---------------------------------------------------------------------------
export class SoldierPool {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.name = 'soldiers';
    scene.add(this.root);
    this.squads = new Map();
    this.geoCache = new Map();
    this.maxFigures = 700;
    this.count = 0;
  }

  _geo(side, type, pose) {
    const key = `${side}:${pose}`;
    if (!this.geoCache.has(key)) {
      const { buildSoldier } = SOLDIER_MODULE;
      const fig = buildSoldier({ side, type: side === 'us' ? 'rifleman' : 'rifleman', pose });
      let geo = null;
      fig.traverse((o) => { if (o.isMesh && !geo) geo = o.geometry; });
      this.geoCache.set(key, geo);
    }
    return this.geoCache.get(key);
  }

  _geoFor(meshCountKey, side) {
    return this._geo(side, 'rifleman', 'stand');
  }

  syncSquad(sq, time) {
    let entry = this.squads.get(sq.id);
    const desired = Math.max(1, Math.ceil(sq.men / 3));
    if (!entry) {
      const geo = this._geo(sq.side, 'rifleman', sq.suppression > 0.55 ? 'prone' : 'stand');
      const mesh = new THREE.InstancedMesh(geo, warMaterial(), 12);
      mesh.count = Math.min(12, desired);
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.name = `squad:${sq.unit}`;
      this.root.add(mesh);
      entry = { mesh, squad: sq, lastMen: sq.men, lastPose: sq.state };
      this.squads.set(sq.id, entry);
    }
    if (entry.lastMen !== sq.men || entry.lastPose !== sq.state) {
      entry.mesh.count = Math.min(12, Math.max(1, Math.ceil(sq.men / 3)));
      entry.lastMen = sq.men;
      entry.lastPose = sq.state;
    }
    // place figures in a loose blob
    const n = entry.mesh.count;
    const spread = sq.suppression > 0.6 ? 1.6 : sq.state === 'fighting' ? 3.2 : 4.6;
    const prone = sq.suppression > 0.55 || sq.state === 'fighting';
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + sq.id * 0.7;
      const r = (i / n) * spread + 0.4;
      const x = sq.x + Math.cos(a) * r + Math.sin(time * 0.6 + i) * 0.15;
      const z = sq.z + Math.sin(a) * r * 0.7 + Math.cos(time * 0.5 + i) * 0.15;
      const y = heightAt(x, z);
      _q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a + (prone ? 0 : Math.PI));
      const scale = prone ? 1 : 1;
      _s.set(scale, prone ? 0.55 : 1, scale);
      _v.set(x, y, z);
      _m.compose(_v, _q, _s);
      entry.mesh.setMatrixAt(i, _m);
    }
    entry.mesh.instanceMatrix.needsUpdate = true;
  }

  removeSquad(id) {
    const e = this.squads.get(id);
    if (e) {
      this.root.remove(e.mesh);
      this.squads.delete(id);
    }
  }

  dispose() {
    this.scene.remove(this.root);
  }
}
