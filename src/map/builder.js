// ---------------------------------------------------------------------------
// map/builder.js — instantiate the level in three.js
//
// Turns map/level.js data into scene objects:
//   • terrain + sea + cliffs
//   • strongpoint structures and gun assets
//   • the four obstacle bands (instanced meshes with LOD)
//   • minefields (instanced, with dud fields)
//   • wire lines, seawall runs, bluff works
//   • the fire-support ships on the horizon
//
// Returns a Level object with references, spawn point helpers and the
// per-band instance data the renderer animates.
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import {
  heightAt, buildWorld, sectorAt, DRAWS, WORLD, drawMask,
} from './terrain.js';
import {
  STRONGPOINTS, OBSTACLE_BANDS, MINEFIELDS, WIRE_LINES, BLUFF_WORKS, FIRE_SUPPORT,
} from './level.js';
import { buildAsset } from '../assets/index.js';
import { rnd, TAU, Kit, warMaterial } from '../lib/geo.js';
import { PAL } from '../lib/palette.js';

const BEACH_X0 = -620, BEACH_X1 = 470;

export class Level {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.name = 'level';
    scene.add(this.root);
    this.sectorMarkers = [];
    this.strongpoints = [];
    this.obstacles = [];
    this.mines = [];
    this.wire = [];
    this.ships = [];
    this.structures = [];
    this.markers = new THREE.Group();
    this.markers.name = 'markers';
    this.root.add(this.markers);
    this._cache = new Map();
  }

  build() {
    const world = buildWorld();
    this.root.add(world);
    this.world = world;
    this.terrain = world.userData.terrain;
    this.sea = world.userData.sea;

    this._buildSeawall();
    this._buildObstacleBands();
    this._buildMinefields();
    this._buildWire();
    this._buildBluffWorks();
    this._buildStrongpoints();
    this._buildShips();
    this._buildSectorMarkers();
    return this;
  }

  /** Build (and cache) an asset clone. */
  asset(id, opts = {}) {
    const key = opts.variant ? `${id}:${opts.variant}` : id;
    if (!this._cache.has(key)) this._cache.set(key, buildAsset(id, opts));
    return this._cache.get(key).clone(true);
  }

  _seawall() {
    const side = 1;
    const k = new Kit();
    k.box(1, 1, 1, PAL.stoneWall);
    return k.mesh();
  }

  _buildSeawall() {
    const group = new THREE.Group();
    group.name = 'seawall';
    // west: stone wall along the western half
    this._wallRun(group, -600, -180, 36, 'stone');
    // east: timber wall
    this._wallRun(group, -180, -40, 36, 'timber');
    this._wallRun(group, 20, 460, 37, 'timber');
    this.root.add(group);
    this.seawall = group;
  }

  _wallRun(group, x0, x1, z, kind) {
    for (let x = x0; x < x1; x += 6) {
      const g = new THREE.Group();
      const base = this.asset('seawall');
      // adjust material hue per kind by cloning — cheap because it is a shared material
      g.add(base);
      g.position.set(x, heightAt(x, z), z);
      group.add(g);
    }
  }

  /**
   * The four obstacle bands. Each band is one instanced mesh per obstacle type,
   * plus a parallel "mines" array used by the sim for clearance / damage.
   */
  _buildObstacleBands() {
    const byAsset = new Map();
    for (const band of OBSTACLE_BANDS) {
      for (let x = BEACH_X0; x < BEACH_X1; x += band.xStep) {
        if (Math.random() > band.density) continue;
        const jx = x + rnd(-band.xStep * 0.35, band.xStep * 0.35);
        const jz = band.z + rnd(-band.jitterZ, band.jitterZ);
        const y = heightAt(jx, jz);
        const ob = {
          asset: band.asset, band: band.id, x: jx, z: jz, y,
          rotation: rnd(0, TAU), mined: Math.random() < band.mines, cleared: false,
          obstructsCraft: !!band.obstructCraft,
        };
        this.obstacles.push(ob);
        if (!byAsset.has(band.asset)) byAsset.set(band.asset, []);
        byAsset.get(band.asset).push(ob);
      }
    }
    // build one InstancedMesh per obstacle type
    for (const [assetId, list] of byAsset) {
      const proto = this.asset(assetId);
      const mesh = this._instanceFrom(proto, list);
      mesh.name = `obstacles:${assetId}`;
      this.root.add(mesh);
    }
  }

  /** Convert a group prototype into an InstancedMesh using its merged geometry. */
  _instanceFrom(proto, placements, castShadow = true) {
    // flush the prototype to a single merged geometry (preserves colour)
    const geos = [];
    proto.updateMatrixWorld(true);
    proto.traverse((o) => {
      if (o.isMesh) {
        const g = o.geometry.clone();
        g.applyMatrix4(o.matrixWorld);
        geos.push(g);
      }
    });
    const merged = mergeSafe(geos);
    const mesh = new THREE.InstancedMesh(merged, warMaterial(), placements.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3(1, 1, 1);
    const v = new THREE.Vector3();
    placements.forEach((p, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.rotation || 0);
      v.set(p.x, p.y ?? heightAt(p.x, p.z), p.z);
      s.setScalar(p.scale || 1);
      m.compose(v, q, s);
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.userData.placements = placements;
    return mesh;
  }

  _buildMinefields() {
    const group = new THREE.Group();
    group.name = 'minefields';
    this.minefields = [];
    for (const f of MINEFIELDS) {
      const count = Math.round(f.w * f.d * 0.006 * f.density);
      const placements = [];
      for (let i = 0; i < count; i++) {
        const x = f.x + rnd(-f.w / 2, f.w / 2);
        const z = f.z + rnd(-f.d / 2, f.d / 2);
        placements.push({
          x, z, y: heightAt(x, z), rotation: rnd(0, TAU),
          dummy: f.type === 'dummy', type: f.type,
        });
      }
      const proto = this.asset('teller-mine');
      const mesh = this._instanceFrom(proto, placements, false);
      mesh.name = `minefield:${f.type}`;
      group.add(mesh);
      this.minefields.push({ ...f, placements, mesh });
      this.mines.push(...placements.map((p) => ({ ...p, field: f })));
      // warning sign
      const sign = this.asset('signpost');
      sign.position.set(f.x + f.w / 2 * 0.7, heightAt(f.x, f.z) + 0.2, f.z + rnd(-4, 4));
      group.add(sign);
    }
    this.root.add(group);
  }

  _buildWire() {
    const group = new THREE.Group();
    group.name = 'wire';
    for (const line of WIRE_LINES) {
      for (let x = line.x0; x < line.x1; x += 24) {
        const c = this.asset('concertina');
        const z = line.z + rnd(-1, 1);
        c.position.set(x + rnd(-2, 2), heightAt(x, z), z);
        c.rotation.y = rnd(-0.15, 0.15);
        if (line.elevated) c.position.y += 1.35;
        group.add(c);
        this.wire.push({ x, z, line: line.z });
      }
    }
    this.root.add(group);
  }

  _buildBluffWorks() {
    const group = new THREE.Group();
    group.name = 'bluffWorks';
    this.bluffWorks = [];
    for (const w of BLUFF_WORKS) {
      if (w.asset === 'seawall') continue; // handled
      let obj;
      try { obj = this.asset(w.asset, { variant: w.ruined ? 'variant' : undefined }); }
      catch (e) { continue; }
      const y = heightAt(w.x, w.z);
      obj.position.set(w.x, y, w.z);
      obj.rotation.y = rnd(-0.4, 0.4);
      group.add(obj);
      this.bluffWorks.push({ ...w, obj });
    }
    // trenches along the bluff lines
    for (const sp of STRONGPOINTS) {
      for (let i = 0; i < 3; i++) {
        const t = this.asset('slit-trench');
        const x = sp.x + rnd(-24, 24), z = sp.z + rnd(-26, 6);
        t.position.set(x, heightAt(x, z), z);
        t.rotation.y = rnd(0, TAU);
        group.add(t);
      }
      // sandbag positions forward of the nest
      for (let i = 0; i < 2; i++) {
        const sb = this.asset('sandbags');
        const x = sp.x + rnd(-20, 20), z = sp.z - rnd(20, 40);
        sb.position.set(x, heightAt(x, z), z);
        group.add(sb);
      }
    }
    this.root.add(group);
  }

  _buildStrongpoints() {
    const group = new THREE.Group();
    group.name = 'strongpoints';
    for (const sp of STRONGPOINTS) {
      const nestGroup = new THREE.Group();
      nestGroup.name = sp.id;
      nestGroup.userData.strongpoint = sp;
      // bunkers and guns
      for (const g of sp.guns) {
        let obj;
        try {
          obj = this.asset(g.asset, { variant: g.armed === false ? 'variant' : undefined });
        } catch (e) {
          console.warn('missing asset', g.asset, e);
          continue;
        }
        const y = g.y ?? heightAt(g.x, g.z);
        obj.position.set(g.x, y, g.z);
        obj.rotation.y = g.facing ?? Math.PI;
        obj.userData.nestId = sp.id;
        obj.userData.weaponKey = g.weapon;
        nestGroup.add(obj);
        this.strongpoints.push({ sp, gun: g, obj });
      }
      // sandbags and camouflage netting around the nest
      const netting = new Kit();
      netting.box(10, 0.05, 8, PAL.hedgeDark, { y: 2.6 });
      // garrison positions: a couple of slit trenches
      // observation post
      if (sp.flags?.observer) {
        const op = this.asset('r613-op');
        op.position.set(sp.observer.x, heightAt(sp.observer.x, sp.observer.z), sp.observer.z);
        op.rotation.y = Math.PI;
        nestGroup.add(op);
      }
      // flamethrowers on the ditch
      if (sp.flags?.flamethrower) {
        for (let i = 0; i < 2; i++) {
          const f = this.asset('flamethrower');
          const x = sp.x - 18 + i * 12;
          f.position.set(x, heightAt(x, 166), 166);
          f.rotation.y = Math.PI * 0.9;
          nestGroup.add(f);
        }
      }
      // anti-tank ditch across the draw mouth
      if (sp.flags?.ditch) {
        for (let i = 0; i < 4; i++) {
          const d = this.asset('at-ditch');
          const x = sp.x - 24 + i * 13;
          d.position.set(x, heightAt(x, 150), 150);
          nestGroup.add(d);
        }
      }
      group.add(nestGroup);
    }
    this.root.add(group);
  }

  _buildShips() {
    const group = new THREE.Group();
    group.name = 'fleet';
    for (const s of FIRE_SUPPORT) {
      const ship = this.asset(s.asset);
      ship.position.set(s.x, 0.3, s.z);
      ship.rotation.y = Math.PI + rnd(-0.06, 0.06);
      group.add(ship);
      this.ships.push({ ...s, obj: ship });
    }
    this.root.add(group);
  }

  _buildSectorMarkers() {
    // subtle sector boundary posts on the shingle for orientation
    const group = new THREE.Group();
    group.name = 'sectorPosts';
    const k = new Kit();
    const posts = [];
    for (const d of DRAWS) {
      posts.push({ x: d.x, label: d.name });
    }
    for (let i = 0; i <= 7; i++) {
      const x = -620 + i * 156;
      k.cyl(0.08, 0.1, 2.2, 6, PAL.woodPostDark, { x, y: heightAt(x, 24) + 1.1, z: 24 });
    }
    group.add(k.mesh());
    this.root.add(group);
  }

  /** All spawn data the game needs to place craft and the first wave. */
  getSpawnData() {
    return {
      seaLane: -2000,
      beachX: [BEACH_X0, BEACH_X1],
    };
  }

  /** Height at a point (delegates to terrain). */
  groundAt(x, z) { return heightAt(x, z); }

  sectorAt(x) { return sectorAt(x); }
}

import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function mergeSafe(geos) {
  // all geos share the same attribute set from the Kit; fall back defensively
  if (geos.length === 1) return geos[0];
  const normalized = geos.map((g) => {
    const ng = g.index ? g.toNonIndexed() : g;
    if (!ng.attributes.normal) ng.computeVertexNormals();
    if (!ng.attributes.color) {
      ng.setAttribute('color', new THREE.BufferAttribute(new Float32Array(ng.attributes.position.count * 3).fill(0.6), 3));
    }
    if (!ng.attributes.uv) {
      ng.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(ng.attributes.position.count * 2), 2));
    }
    for (const key of Object.keys(ng.attributes)) {
      if (!['position', 'normal', 'uv', 'color'].includes(key)) ng.deleteAttribute(key);
    }
    return ng;
  });
  const merged = mergeGeometries(normalized, false);
  return merged || normalized[0];
}

export { heightAt, sectorAt };
