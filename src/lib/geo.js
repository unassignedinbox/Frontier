// ---------------------------------------------------------------------------
// geo.js — low-poly geometry kit for the Frontier asset library
//
// Everything in the library is assembled from simple primitives, baked into a
// single BufferGeometry with vertex colours. That keeps the whole beach (dozens
// of vehicles, hundreds of obstacles, thousands of soldiers) cheap to draw while
// each asset stays editable as code.
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;
export const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);

/** three.js Color (linear working space) from a hex number or css string. */
export function color(c) {
  return c instanceof THREE.Color ? c.clone() : new THREE.Color(c);
}

/** Give a geometry a uniform vertex colour. */
export function paint(geo, c) {
  const cc = color(c);
  const count = geo.attributes.position.count;
  if (!geo.attributes.color) {
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  }
  const attr = geo.attributes.color;
  const arr = attr.array;
  for (let i = 0; i < count; i++) {
    arr[i * 3] = cc.r; arr[i * 3 + 1] = cc.g; arr[i * 3 + 2] = cc.b;
  }
  attr.needsUpdate = true;
  return geo;
}

/** Darken / lighten a geometry's vertex colours (weathering pass). */
export function shade(geo, k) {
  const a = geo.attributes.color;
  if (!a) return geo;
  for (let i = 0; i < a.array.length; i++) a.array[i] *= k;
  a.needsUpdate = true;
  return geo;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();

function transform(geo, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1 } = {}) {
  _e.set(rx, ry, rz);
  _q.setFromEuler(_e);
  _v.set(x, y, z);
  _s.set(sx, sy, sz);
  _m.compose(_v, _q, _s);
  geo.applyMatrix4(_m);
  return geo;
}

/**
 * Kit — accumulates coloured primitives, then merges them into one geometry.
 *
 *   const k = new Kit();
 *   k.box(2, 1, 4, 0x3b4a2a, { y: 1 });
 *   k.cyl(0.4, 0.4, 3, 8, 0x222222, { z: 2, rx: Math.PI / 2 });
 *   const mesh = k.mesh();               // MeshStandardMaterial(vertexColors)
 */
export class Kit {
  constructor() { this.geos = []; }

  /** Add an arbitrary geometry (ownership is taken, it is transformed + painted). */
  add(geo, c, t = {}) {
    transform(geo, t);
    paint(geo, c);
    this.geos.push(geo);
    return this;
  }

  box(w, h, d, c, t) {
    return this.add(new THREE.BoxGeometry(w, h, d), c, t);
  }

  cyl(rTop, rBot, h, seg, c, t) {
    return this.add(new THREE.CylinderGeometry(rTop, rBot, h, seg), c, t);
  }

  sphere(r, c, t, seg = 8, rings = 6) {
    return this.add(new THREE.SphereGeometry(r, seg, rings), c, t);
  }

  cone(r, h, seg, c, t) {
    return this.add(new THREE.ConeGeometry(r, h, seg), c, t);
  }

  /** Angular wedge used for bunker embrasures, ramps, glacis plates. */
  wedge(w, h, d, c, t) {
    const g = new THREE.BufferGeometry();
    // triangular prism, length d along z
    const hw = w / 2, hd = d / 2;
    const verts = new Float32Array([
      // back face (sloped)
      -hw, 0, -hd, hw, 0, -hd, hw, h, -hd,
      -hw, 0, -hd, hw, h, -hd, -hw, h, -hd,
      // top
      -hw, h, -hd, hw, h, -hd, hw, h, hd,
      -hw, h, -hd, hw, h, hd, -hw, h, hd,
      // bottom
      -hw, 0, -hd, hw, 0, hd, hw, 0, -hd,
      -hw, 0, -hd, -hw, 0, hd, hw, 0, hd,
      // left
      -hw, 0, -hd, -hw, h, -hd, -hw, h, hd,
      -hw, 0, -hd, -hw, h, hd, -hw, 0, hd,
      // right
      hw, 0, -hd, hw, h, hd, hw, h, -hd,
      hw, 0, -hd, hw, 0, hd, hw, h, hd,
    ]);
    g.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((verts.length / 3) * 2), 2));
    g.computeVertexNormals();
    return this.add(g, c, t);
  }

  /** Flat quad, useful for flags, decals, markings. */
  quad(w, h, c, t) {
    const g = new THREE.PlaneGeometry(w, h);
    return this.add(g, c, t);
  }

  /** Take another kit's geometry wholesale (with optional placement). */
  merge(other, t) {
    for (const g of other.geos) {
      const gg = g.clone();
      if (t) transform(gg, t);
      this.geos.push(gg);
    }
    other.geos.length = 0;
    return this;
  }

  build() {
    const list = this.geos.map((g) => {
      const ng = g.index ? g.toNonIndexed() : g;
      if (!ng.attributes.uv) {
        ng.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(ng.attributes.position.count * 2), 2));
      }
      for (const key of Object.keys(ng.attributes)) {
        if (!['position', 'normal', 'uv', 'color'].includes(key)) ng.deleteAttribute(key);
      }
      ng.computeVertexNormals();
      return ng;
    });
    const merged = mergeGeometries(list, false);
    merged.computeBoundingSphere();
    this.geos = list;
    return merged;
  }

  /** Convenience: merge and wrap in a mesh using the shared war material. */
  mesh(material) {
    const mesh = new THREE.Mesh(this.build(), material || warMaterial());
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
}

let _warMat = null;
/** Shared material for every baked-colour asset (one material, many meshes). */
export function warMaterial() {
  if (!_warMat) {
    _warMat = new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.86, metalness: 0.08, flatShading: false,
    });
    _warMat.name = 'war-material';
  }
  return _warMat;
}

/** A quick merged mesh out of a builder callback. */
export function kitMesh(fn, mat) {
  const k = new Kit();
  fn(k);
  return k.mesh(mat);
}

export { mergeGeometries, transform };
