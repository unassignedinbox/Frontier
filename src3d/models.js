// models.js — every vehicle, gun and obstacle is built from primitives (no external models).
// Convention: models face +X. A unit with heading `f` gets rotation.y = -f.
import * as THREE from 'three';

const box = (w, h, d, mat, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};
const cyl = (rt, rb, h, seg, mat, x = 0, y = 0, z = 0, axis = 'y') => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  if (axis === 'x') m.rotation.z = Math.PI / 2;
  if (axis === 'z') m.rotation.x = Math.PI / 2;
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};

export function makeMaterials(tex) {
  const T = tex || {};
  const std = (o) => new THREE.MeshStandardMaterial(o);
  return {
    olive:      std({ color: 0x7b7f52, roughness: 0.8, metalness: 0.08, map: T.metal || null }),
    oliveDark:  std({ color: 0x545936, roughness: 0.85, metalness: 0.08 }),
    oliveLight: std({ color: 0x8d9163, roughness: 0.78, metalness: 0.08 }),
    steel:      std({ color: 0x54544e, roughness: 0.55, metalness: 0.65 }),
    darkSteel:  std({ color: 0x2b2b29, roughness: 0.6,  metalness: 0.6 }),
    track:      std({ color: 0x46433a, roughness: 0.88, metalness: 0.3 }),
    rubber:     std({ color: 0x1b1b1a, roughness: 0.95 }),
    canvas:     std({ color: 0x8f8b72, roughness: 0.95, side: THREE.DoubleSide }),
    concrete:   std({ color: 0xb9b5a8, roughness: 0.92, metalness: 0.02, map: T.concrete || null }),
    concreteDk: std({ color: 0x928f85, roughness: 0.94 }),
    earth:      std({ color: 0x6b573c, roughness: 1.0 }),
    sandbag:    std({ color: 0xa3926a, roughness: 1.0 }),
    german:     std({ color: 0x64654e, roughness: 0.85, metalness: 0.12 }),
    germanDark: std({ color: 0x47483a, roughness: 0.9, metalness: 0.18 }),
    rust:       std({ color: 0x7d5638, roughness: 0.95, metalness: 0.2 }),
    wood:       std({ color: 0x7d6444, roughness: 0.95 }),
    glass:      std({ color: 0x2e3d4a, roughness: 0.2, metalness: 0.4 }),
    black:      std({ color: 0x111111, roughness: 0.6 }),
    red:        std({ color: 0x7a1f1f, roughness: 0.8 }),
    white:      std({ color: 0xd8d6c8, roughness: 0.85 }),
    brass:      std({ color: 0x9c7a3a, roughness: 0.45, metalness: 0.8 }),
    netting:    std({ color: 0x585a3c, roughness: 1.0, transparent: true, opacity: 0.92 }),
    usaf:       std({ color: 0x4d5343, roughness: 0.6, metalness: 0.4 }),
    usafLight:  std({ color: 0x767c6a, roughness: 0.55, metalness: 0.35 }),
    raf:        std({ color: 0x51573f, roughness: 0.6, metalness: 0.4 }),
    rafLight:   std({ color: 0x6f755c, roughness: 0.55, metalness: 0.35 }),
    prop:       std({ color: 0x1a1a18, roughness: 0.8, transparent: true, opacity: 0.35 }),
  };
}

// ---------------------------------------------------------------- tanks
function roadWheels(group, M, halfWidth, y, radius, count, span) {
  for (let s = -1; s <= 1; s += 2) {
    for (let i = 0; i < count; i++) {
      const x = -span / 2 + (span / (count - 1)) * i;
      const w = cyl(radius, radius, 0.26, 10, M.darkSteel, x, y, s * halfWidth, 'z');
      group.add(w);
      const hub = cyl(radius * 0.45, radius * 0.45, 0.3, 8, M.steel, x, y, s * halfWidth, 'z');
      group.add(hub);
    }
    // track run
    const track = box(span + 1.4, 0.5, 0.46, M.track, 0, y - 0.02, s * halfWidth);
    group.add(track);
    // track sag / top run
    group.add(box(span + 0.6, 0.16, 0.44, M.track, 0, y + radius * 0.82, s * halfWidth));
    // drive sprocket + idler
    group.add(cyl(radius * 0.95, radius * 0.95, 0.34, 10, M.steel, span / 2 + 0.35, y, s * halfWidth, 'z'));
    group.add(cyl(radius * 0.8, radius * 0.8, 0.34, 10, M.steel, -span / 2 - 0.3, y, s * halfWidth, 'z'));
  }
}

export function buildSherman(kind, M) {
  const g = new THREE.Group();
  const hull = new THREE.Group();
  g.add(hull);
  hull.add(box(5.9, 1.05, 2.55, M.olive, 0, 1.15, 0));       // upper hull
  hull.add(box(5.2, 0.55, 2.3, M.oliveDark, 0, 0.72, 0));      // lower hull
  const glacis = box(1.5, 1.2, 2.45, M.olive, 2.4, 1.05, 0);
  glacis.rotation.z = -0.55;
  hull.add(glacis);
  hull.add(box(1.1, 0.55, 2.3, M.oliveDark, -2.55, 1.0, 0));   // rear plate
  // rear engine deck: louvred grille, not a black hole
  for (let i = 0; i < 4; i++) {
    hull.add(box(1.35, 0.07, 0.22, M.steel, -1.7, 1.7, -0.6 + i * 0.4));
  }
  hull.add(box(1.5, 0.06, 1.75, M.oliveDark, -1.7, 1.66, 0));
  // fenders over the tracks
  hull.add(box(5.4, 0.1, 0.62, M.oliveDark, 0, 1.6, 1.16));
  hull.add(box(5.4, 0.1, 0.62, M.oliveDark, 0, 1.6, -1.16));
  // stowage
  hull.add(box(0.9, 0.35, 0.7, M.oliveDark, -1.1, 1.82, 0.75));
  hull.add(box(0.7, 0.3, 0.55, M.oliveDark, -0.4, 1.8, -0.85));
  // spare track links on the glacis
  for (let i = 0; i < 3; i++) hull.add(box(0.2, 0.16, 0.9, M.track, 1.95 - i * 0.02, 1.62 - i * 0.16, 0.2 + i * 0.55));

  roadWheels(hull, M, 1.22, 0.62, 0.36, 6, 4.1);

  // turret
  const turret = new THREE.Group();
  turret.position.set(0.25, 1.72, 0);
  hull.add(turret);
  turret.add(cyl(1.12, 1.2, 0.92, 10, M.olive, 0, 0.46, 0));
  turret.add(cyl(0.68, 0.78, 0.36, 10, M.oliveLight, 0, 0.96, 0)); // commander cupola
  turret.add(box(0.5, 0.22, 0.4, M.darkSteel, -0.1, 0.98, 0.3));    // hatch
  turret.add(box(1.0, 0.7, 1.1, M.olive, 0.95, 0.4, 0));            // mantlet
  const barrel = cyl(0.1, 0.13, 3.6, 10, M.darkSteel, 2.5, 0.42, 0, 'x');
  turret.add(barrel);
  turret.add(cyl(0.17, 0.17, 0.5, 8, M.darkSteel, 4.25, 0.42, 0, 'x')); // muzzle brake
  // roof MG
  turret.add(cyl(0.05, 0.05, 0.9, 6, M.darkSteel, 0.2, 1.2, 0.35, 'x'));
  g.userData = { turretGroup: turret, barrel, hullGroup: hull, kind };

  if (kind === 'dd') {
    // canvas flotation screen: a tall box around the hull
    const screen = new THREE.Group();
    const sw = 2.75, sl = 3.0, sh = 1.6;
    screen.add(box(sl * 2, sh, 0.08, M.canvas, 0, 1.9, sw));
    screen.add(box(sl * 2, sh, 0.08, M.canvas, 0, 1.9, -sw));
    screen.add(box(0.08, sh, sw * 2, M.canvas, sl, 1.9, 0));
    screen.add(box(0.08, sh, sw * 2, M.canvas, -sl, 1.9, 0));
    for (let i = -2; i <= 2; i++) {
      screen.add(box(0.06, 0.06, sw * 2, M.steel, i * 1.1, 2.7, 0));
      screen.add(box(0.06, 0.5, 0.06, M.steel, i * 1.1, 2.45, sw));
      screen.add(box(0.06, 0.5, 0.06, M.steel, i * 1.1, 2.45, -sw));
    }
    screen.name = 'ddScreen';
    g.add(screen);
    // twin propellers + rudders at the stern
    g.add(cyl(0.16, 0.16, 0.5, 8, M.steel, -3.1, 0.55, 0.9, 'x'));
    g.add(cyl(0.16, 0.16, 0.5, 8, M.steel, -3.1, 0.55, -0.9, 'x'));
    g.userData.screen = screen;
  }

  if (kind === 'crab') {
    // flail booms, drum and chains
    const flail = new THREE.Group();
    flail.position.set(3.6, 0, 0);
    const armL = box(2.6, 0.14, 0.14, M.steel, 0.4, 1.5, 1.1);
    armL.rotation.z = -0.42;
    const armR = armL.clone(); armR.position.z = -1.1;
    flail.add(armL, armR);
    const drum = cyl(0.34, 0.34, 2.6, 12, M.steel, 1.55, 0.95, 0, 'z');
    flail.add(drum);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const chain = box(0.07, 0.9, 0.07, M.darkSteel, 1.55 + Math.cos(a) * 0.32, 0.55 + Math.sin(a) * 0.32, -1.1 + (i % 7) * 0.36);
      flail.add(chain);
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), M.steel);
      bead.position.set(1.55 + Math.cos(a) * 0.32, 0.08, -1.1 + (i % 7) * 0.36);
      flail.add(bead);
    }
    flail.name = 'flail';
    g.add(flail);
    g.userData.flail = flail;
    g.userData.drum = drum;
  }

  if (kind === 'rhino') {
    // Culin pronged dozer blade
    const blade = new THREE.Group();
    blade.position.set(3.15, 0.9, 0);
    const plate = box(0.22, 1.5, 3.4, M.steel, 0, 0, 0);
    plate.rotation.z = 0.28;
    blade.add(plate);
    for (let i = -2; i <= 2; i++) {
      const prong = new THREE.Mesh(new THREE.ConeGeometry(0.13, 1.1, 5), M.steel);
      prong.rotation.z = -Math.PI / 2;
      prong.position.set(0.6, -0.5, i * 0.72);
      blade.add(prong);
    }
    blade.add(box(0.5, 0.16, 3.0, M.darkSteel, -0.3, -0.95, 0));
    blade.name = 'blade';
    g.add(blade);
    g.userData.blade = blade;
  }

  if (kind === 'crocodile') {
    // Churchill-style tall hull is already chunky: exaggerate with extra armour
    hull.add(box(5.0, 0.28, 3.0, M.oliveDark, -0.2, 1.72, 0));
    hull.add(box(1.2, 1.0, 2.9, M.olive, -2.4, 1.25, 0));
    // flame nozzle instead of a long gun
    barrel.scale.set(1, 1, 0.55);
    turret.add(box(0.5, 0.3, 0.3, M.darkSteel, 2.2, 0.38, 0.4));
    // fuel trailer behind
    const trailer = new THREE.Group();
    trailer.position.set(-4.6, 0, 0);
    trailer.add(box(2.2, 1.1, 1.9, M.oliveDark, 0, 0.85, 0));
    trailer.add(box(2.0, 0.2, 1.7, M.olive, 0, 1.45, 0));
    for (let s = -1; s <= 1; s += 2) {
      trailer.add(cyl(0.4, 0.4, 0.26, 10, M.rubber, -0.4, 0.42, s * 1.0, 'z'));
      trailer.add(cyl(0.4, 0.4, 0.26, 10, M.rubber, 0.55, 0.42, s * 1.0, 'z'));
    }
    trailer.add(box(0.4, 0.25, 0.25, M.steel, 1.3, 0.7, 0));
    g.add(trailer);
    g.userData.trailer = trailer;
  }
  return g;
}

// ---------------------------------------------------------------- german defences
export function buildBunker(M, opts = {}) {
  const g = new THREE.Group();
  const w = opts.w || 10.5, h = 3.8, d = 8.5;
  // main casemate, half-buried at the rear
  g.add(box(w, h, d, M.concrete, 0, h / 2 - 1.2, 0));
  g.add(box(w + 1.2, 0.5, d + 1.0, M.concreteDk, 0, h - 1.1, 0)); // roof lip
  // embrasure facing the sea (-X)
  const slit = box(0.5, 0.85, 3.4, M.black, -w / 2 - 0.02, h - 1.9, 0);
  g.add(slit);
  g.add(box(0.35, 0.35, 4.2, M.concreteDk, -w / 2 - 0.1, h - 2.45, 0));
  // gun barrel in the embrasure
  const gun = cyl(0.14, 0.18, 3.0, 8, M.darkSteel, -w / 2 - 1.4, h - 1.9, 0, 'x');
  gun.rotation.z = 0.04;
  g.add(gun);
  // entrance / rear extension
  g.add(box(3.4, 2.4, 3.0, M.concreteDk, 2.6, 0.2, -d / 2 - 1.0));
  g.add(box(1.2, 1.9, 0.2, M.black, 2.6, 0.3, -d / 2 - 2.55));
  // sandbags along the front
  for (let i = 0; i < 9; i++) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.42, 7, 5), M.sandbag);
    s.scale.set(1.3, 0.7, 1);
    s.position.set(-w / 2 - 0.4, h - 2.55, -3.4 + i * 0.85);
    s.castShadow = true;
    g.add(s);
  }
  // camouflage netting on top
  const net = box(w * 0.7, 0.12, d * 0.7, M.netting, 0.6, h - 0.8, 0);
  g.add(net);
  // ventilation pipe
  g.add(cyl(0.2, 0.2, 0.9, 6, M.darkSteel, 1.6, h - 0.4, 1.2));
  g.userData.isStructure = true;
  return g;
}

export function buildMG(M) {
  const g = new THREE.Group();
  // Tobruk-style ring of concrete
  g.add(cyl(1.55, 1.75, 0.95, 12, M.concrete, 0, 0.25, 0));
  g.add(cyl(1.2, 1.2, 0.3, 12, M.concreteDk, 0, 0.78, 0));
  g.add(cyl(1.35, 1.35, 0.08, 12, M.earth, 0, 0.88, 0));
  // sandbag lip
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.34, 6, 5), M.sandbag);
    s.scale.set(1.25, 0.65, 1);
    s.position.set(Math.cos(a) * 1.35, 0.95, Math.sin(a) * 1.35);
    s.rotation.y = -a;
    g.add(s);
  }
  // MG42 on a tripod
  g.add(cyl(0.05, 0.05, 0.75, 5, M.darkSteel, 0, 1.25, 0));
  g.add(box(1.1, 0.14, 0.16, M.darkSteel, 0.15, 1.55, 0));
  g.add(box(0.5, 0.22, 0.1, M.darkSteel, -0.25, 1.5, 0));
  g.add(cyl(0.05, 0.04, 0.9, 6, M.black, 0.75, 1.55, 0, 'x'));
  g.userData.isStructure = true;
  return g;
}

export function buildPak40(M) {
  const g = new THREE.Group();
  // split trail
  const t1 = box(2.6, 0.16, 0.2, M.german, -0.9, 0.35, 0.45);
  t1.rotation.y = 0.16;
  const t2 = box(2.6, 0.16, 0.2, M.german, -0.9, 0.35, -0.45);
  t2.rotation.y = -0.16;
  g.add(t1, t2);
  // wheels
  for (let s = -1; s <= 1; s += 2) {
    g.add(cyl(0.55, 0.55, 0.26, 12, M.rubber, 0.1, 0.62, s * 0.95, 'z'));
    g.add(cyl(0.22, 0.22, 0.28, 8, M.steel, 0.1, 0.62, s * 0.95, 'z'));
  }
  // carriage + shield
  g.add(box(1.2, 0.5, 0.8, M.german, 0.2, 0.75, 0));
  const shield = box(0.12, 1.15, 1.9, M.germanDark, 0.55, 1.05, 0);
  shield.rotation.z = 0.12;
  g.add(shield);
  // barrel + muzzle brake
  const barrel = cyl(0.085, 0.1, 3.4, 8, M.darkSteel, 1.9, 1.15, 0, 'x');
  g.add(barrel);
  g.add(box(0.34, 0.2, 0.22, M.darkSteel, 3.5, 1.15, 0));
  g.add(cyl(0.14, 0.14, 0.4, 8, M.darkSteel, 0.7, 1.15, 0, 'x'));
  g.userData.barrel = barrel;
  return g;
}

export function buildFlak88(M) {
  const g = new THREE.Group();
  // cruciform platform
  const p1 = box(4.2, 0.22, 0.5, M.germanDark, 0, 0.3, 0);
  const p2 = box(0.5, 0.22, 4.2, M.germanDark, 0, 0.3, 0);
  g.add(p1, p2);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    g.add(cyl(0.16, 0.16, 0.5, 6, M.steel, Math.cos(a) * 2.0, 0.2, Math.sin(a) * 2.0));
  }
  g.add(cyl(1.1, 1.3, 0.5, 10, M.german, 0, 0.62, 0));
  // pedestal + shield
  g.add(cyl(0.55, 0.7, 0.9, 8, M.german, 0, 1.2, 0));
  const shield = box(0.14, 1.5, 2.1, M.germanDark, 0.55, 1.75, 0);
  shield.rotation.z = 0.16;
  g.add(shield);
  // elevating barrel
  const cradle = new THREE.Group();
  cradle.position.set(0.3, 1.85, 0);
  cradle.rotation.z = 0.16;
  const barrel = cyl(0.09, 0.13, 5.2, 8, M.darkSteel, 2.2, 0, 0, 'x');
  cradle.add(barrel);
  cradle.add(box(0.6, 0.26, 0.26, M.darkSteel, 4.9, 0, 0));
  cradle.add(cyl(0.26, 0.26, 0.7, 8, M.darkSteel, 0.7, 0, 0, 'x'));
  g.add(cradle);
  g.userData.barrel = barrel;
  g.userData.cradle = cradle;
  return g;
}

export function buildMortar(M) {
  const g = new THREE.Group();
  g.add(cyl(0.7, 0.8, 0.16, 10, M.germanDark, 0, 0.1, 0));
  const tube = cyl(0.11, 0.13, 1.5, 8, M.darkSteel, 0, 0.75, 0);
  tube.rotation.z = 0.28;
  g.add(tube);
  g.add(cyl(0.05, 0.05, 1.1, 5, M.german, -0.4, 0.55, 0.2));
  g.add(box(0.5, 0.14, 0.5, M.german, -0.45, 0.7, 0.2));
  // ammo crates
  g.add(box(0.7, 0.4, 0.5, M.wood, 0.9, 0.2, 0.6));
  g.add(box(0.7, 0.4, 0.5, M.wood, 0.9, 0.6, 0.6));
  return g;
}

// ---------------------------------------------------------------- obstacles
export function buildHedgehog(M) {
  const g = new THREE.Group();
  const len = 2.4, th = 0.16;
  for (let i = 0; i < 3; i++) {
    const beam = box(len, th, th, M.rust, 0, 0, 0);
    beam.rotation.z = Math.PI / 4;
    beam.rotation.x = (i / 3) * Math.PI;
    g.add(beam);
  }
  // second pair rotated to make the classic 6-beam star
  for (let i = 0; i < 3; i++) {
    const beam = box(len, th, th, M.rust, 0, 0, 0);
    beam.rotation.z = -Math.PI / 4;
    beam.rotation.x = (i / 3) * Math.PI + Math.PI / 3;
    g.add(beam);
  }
  g.position.y = 0.75;
  const wrap = new THREE.Group();
  wrap.add(g);
  return wrap;
}

export function buildBelgianGate(M) {
  const g = new THREE.Group();
  const h = 2.9, w = 3.1;
  const t = 0.14;
  g.add(box(t, h, t, M.rust, -w / 2, h / 2, -0.5));
  g.add(box(t, h, t, M.rust, w / 2, h / 2, -0.5));
  g.add(box(t, h, t, M.rust, -w / 2, h / 2, 0.5));
  g.add(box(t, h, t, M.rust, w / 2, h / 2, 0.5));
  g.add(box(w, t, t, M.rust, 0, h, -0.5));
  g.add(box(w, t, t, M.rust, 0, h, 0.5));
  g.add(box(w, t, t, M.rust, 0, 0.1, -0.5));
  g.add(box(w, t, t, M.rust, 0, 0.1, 0.5));
  g.add(box(t, h * 0.9, t, M.rust, 0, h / 2, -0.5));
  g.add(box(t, h * 0.9, t, M.rust, 0, h / 2, 0.5));
  // cross bracing
  const d1 = box(Math.hypot(w, h) * 0.85, 0.09, 0.09, M.rust, 0, h / 2, -0.5);
  d1.rotation.z = Math.atan2(h, w) * 1.1;
  const d2 = d1.clone(); d2.rotation.z = -d1.rotation.z;
  g.add(d1, d2);
  return g;
}

export function buildStake(M) {
  const g = new THREE.Group();
  const log = cyl(0.14, 0.18, 3.4, 7, M.wood, 0, 0, 0);
  log.rotation.z = 1.05;
  g.add(log);
  // Tellermine lashed on top
  const mine = cyl(0.42, 0.42, 0.16, 12, M.germanDark, 1.42, 1.3, 0);
  mine.rotation.z = 0.25;
  g.add(mine);
  g.add(cyl(0.12, 0.12, 0.2, 8, M.brass, 1.42, 1.42, 0));
  return g;
}

export function buildRamp(M) {
  const g = new THREE.Group();
  const log = cyl(0.16, 0.2, 4.2, 7, M.wood, 0, 0, 0);
  log.rotation.z = 0.62;
  g.add(log);
  const plank = box(3.0, 0.12, 2.4, M.wood, 1.2, 1.25, 0);
  plank.rotation.z = 0.28;
  g.add(plank);
  // mine on the ramp
  g.add(cyl(0.4, 0.4, 0.14, 12, M.germanDark, 2.0, 1.55, 0));
  return g;
}

export function buildWireSegment(M) {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.035, 4, 12), M.steel);
    coil.rotation.y = Math.PI / 2;
    coil.position.set(i * 1.2 - 1.2, 0.55, 0);
    g.add(coil);
    const coil2 = coil.clone();
    coil2.rotation.y = Math.PI / 2;
    coil2.position.y = 0.62 + (i % 2) * 0.1;
    g.add(coil2);
  }
  g.add(box(0.08, 1.1, 0.08, M.wood, -1.4, 0.55, 0));
  g.add(box(0.08, 1.1, 0.08, M.wood, 1.4, 0.55, 0));
  return g;
}

export function buildMine(M) {
  const g = new THREE.Group();
  const body = cyl(0.34, 0.36, 0.12, 12, M.germanDark, 0, 0.06, 0);
  g.add(body);
  g.add(cyl(0.1, 0.1, 0.07, 8, M.brass, 0, 0.14, 0));
  g.visible = false; // hidden until discovered by a flail or a track
  return g;
}

// ---------------------------------------------------------------- aircraft
function wingEllipse(M, span, chord, mat, thickness = 0.16) {
  const shape = new THREE.Shape();
  shape.ellipse(0, 0, chord / 2, span / 2, 0, Math.PI * 2, false, 0);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 20 });
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  return m;
}

export function buildP47(M) {
  const g = new THREE.Group();
  const fus = cyl(0.62, 0.5, 7.2, 12, M.usaf, 0, 0, 0, 'x');
  g.add(fus);
  // radial engine cowling
  g.add(cyl(0.78, 0.72, 1.3, 14, M.usafLight, 3.2, 0, 0, 'x'));
  g.add(cyl(0.6, 0.6, 0.2, 14, M.black, 3.9, 0, 0, 'x'));
  // wings
  const wing = wingEllipse(M, 12.4, 2.5, M.usaf, 0.2);
  wing.position.set(0.6, -0.1, 0);
  g.add(wing);
  // tail
  g.add(box(1.4, 0.14, 4.3, M.usaf, -3.1, 0.05, 0));
  const fin = box(1.3, 2.2, 0.14, M.usaf, -3.3, 0.9, 0);
  g.add(fin);
  g.add(box(1.0, 0.1, 1.8, M.usaf, -3.4, 0.9, 0));
  // bubble canopy
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.glass);
  canopy.scale.set(1.5, 0.9, 1);
  canopy.position.set(0.5, 0.45, 0);
  g.add(canopy);
  // prop
  const prop = new THREE.Group();
  prop.position.set(4.05, 0, 0);
  for (let i = 0; i < 4; i++) {
    const blade = box(0.12, 1.5, 0.24, M.darkSteel, 0, 0, 0);
    blade.rotation.x = (i / 4) * Math.PI * 2;
    prop.add(blade);
  }
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.5, 20), M.prop);
  disc.rotation.y = Math.PI / 2;
  prop.add(disc);
  g.add(prop);
  g.userData.prop = prop;
  return g;
}

export function buildSpitfire(M) {
  const g = new THREE.Group();
  g.add(cyl(0.45, 0.36, 6.2, 12, M.raf, 0, 0, 0, 'x'));
  g.add(cyl(0.52, 0.4, 1.4, 12, M.rafLight, 3.0, 0, 0, 'x')); // Merlin cowling
  const wing = wingEllipse(M, 11.2, 2.3, M.raf, 0.16);
  wing.position.set(0.4, -0.12, 0);
  g.add(wing);
  g.add(box(1.2, 0.12, 3.6, M.raf, -2.9, 0.05, 0));
  g.add(box(1.1, 2.0, 0.12, M.raf, -3.0, 0.85, 0));
  g.add(box(0.9, 0.1, 1.5, M.raf, -3.1, 0.85, 0));
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.glass);
  canopy.scale.set(1.6, 0.85, 1);
  canopy.position.set(0.6, 0.36, 0);
  g.add(canopy);
  // elliptical wing tips are the giveaway: add radiators under the wings
  g.add(box(0.7, 0.3, 0.6, M.rafLight, 0.3, -0.28, 1.5));
  g.add(box(0.7, 0.3, 0.6, M.rafLight, 0.3, -0.28, -1.5));
  const prop = new THREE.Group();
  prop.position.set(3.85, 0, 0);
  for (let i = 0; i < 4; i++) {
    const blade = box(0.1, 1.6, 0.2, M.darkSteel, 0, 0, 0);
    blade.rotation.x = (i / 4) * Math.PI * 2;
    prop.add(blade);
  }
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.6, 20), M.prop);
  disc.rotation.y = Math.PI / 2;
  prop.add(disc);
  g.add(prop);
  g.userData.prop = prop;
  return g;
}

export function buildTyphoon(M) {
  const g = new THREE.Group();
  g.add(cyl(0.55, 0.42, 7.4, 12, M.raf, 0, 0, 0, 'x'));
  g.add(cyl(0.62, 0.5, 1.5, 12, M.rafLight, 3.3, 0, 0, 'x'));
  // chin radiator - the Typhoon's signature
  g.add(box(2.0, 0.7, 1.0, M.rafLight, 2.6, -0.55, 0));
  const wing = wingEllipse(M, 12.6, 3.0, M.raf, 0.26);
  wing.position.set(-0.1, -0.05, 0);
  g.add(wing);
  g.add(box(1.6, 0.14, 4.0, M.raf, -3.1, 0.05, 0));
  g.add(box(1.4, 2.1, 0.14, M.raf, -3.4, 0.9, 0));
  g.add(box(1.1, 0.1, 1.9, M.raf, -3.5, 0.9, 0));
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.glass);
  canopy.scale.set(1.7, 1.0, 1);
  canopy.position.set(0.5, 0.4, 0);
  g.add(canopy);
  // rocket rails under the wings
  for (let s = -1; s <= 1; s += 2) {
    for (let i = 0; i < 4; i++) {
      const rocket = box(1.1, 0.13, 0.13, M.darkSteel, -0.4, -0.3, s * (1.6 + i * 0.62));
      g.add(rocket);
    }
  }
  const prop = new THREE.Group();
  prop.position.set(4.15, 0, 0);
  for (let i = 0; i < 4; i++) {
    const blade = box(0.12, 1.7, 0.26, M.darkSteel, 0, 0, 0);
    blade.rotation.x = (i / 4) * Math.PI * 2;
    prop.add(blade);
  }
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.7, 20), M.prop);
  disc.rotation.y = Math.PI / 2;
  prop.add(disc);
  g.add(prop);
  g.userData.prop = prop;
  return g;
}

export function buildB17(M) {
  const g = new THREE.Group();
  g.add(cyl(0.75, 0.6, 15.0, 12, M.usafLight, 0, 0, 0, 'x'));
  g.add(cyl(0.7, 0.72, 1.8, 12, M.usaf, 7.0, 0, 0, 'x'));   // nose
  const wing = wingEllipse(M, 31, 4.2, M.usaf, 0.3);
  wing.position.set(1.4, 0.1, 0);
  g.add(wing);
  // four engines
  for (let s = -1; s <= 1; s += 2) {
    for (let i = 0; i < 2; i++) {
      const ex = 1.4 + (i === 0 ? 2.6 : -2.6);
      const ez = s * (i === 0 ? 5.2 : 9.0);
      g.add(cyl(0.62, 0.55, 2.6, 10, M.usaf, ex + 0.6, -0.5, ez, 'x'));
      g.add(cyl(0.5, 0.5, 0.3, 10, M.black, ex + 1.9, -0.5, ez, 'x'));
      const p = new THREE.Group();
      p.position.set(ex + 1.95, -0.5, ez);
      for (let b = 0; b < 3; b++) {
        const blade = box(0.1, 1.3, 0.18, M.darkSteel, 0, 0, 0);
        blade.rotation.x = (b / 3) * Math.PI * 2;
        p.add(blade);
      }
      g.add(p);
    }
  }
  // tail
  g.add(box(2.0, 0.2, 9.0, M.usaf, -6.4, 0.2, 0));
  g.add(box(1.8, 3.0, 0.2, M.usaf, -6.8, 1.6, 0));
  g.add(box(1.2, 0.2, 2.6, M.usaf, -7.0, 1.6, 0));
  // turrets
  const turretMats = M.glass;
  const tb = new THREE.Mesh(new THREE.SphereGeometry(0.62, 10, 8), turretMats);
  tb.position.set(1.2, -0.7, 0);
  g.add(tb);
  // olive drab + markings
  g.add(box(0.1, 0.1, 2.0, M.white, -1.0, 0.22, 4.2));
  return g;
}

// ---------------------------------------------------------------- landing craft
export function buildLCT(M) {
  const g = new THREE.Group();
  const L = 21, W = 6.6;
  // hull: flat bottom, flared sides, blunt bow with a lowered ramp
  g.add(box(L, 0.7, W * 0.86, M.darkSteel, -0.6, 0.35, 0));
  g.add(box(L, 1.9, 0.36, M.oliveLight, -0.6, 1.35, W / 2 - 0.2));
  g.add(box(L, 1.9, 0.36, M.oliveLight, -0.6, 1.35, -W / 2 + 0.2));
  g.add(box(0.4, 1.9, W, M.oliveLight, -L / 2 + 0.4, 1.35, 0));
  // armoured bulwark along the tank deck
  g.add(box(L * 0.55, 0.9, 0.16, M.olive, 1.5, 2.5, W / 2 - 0.2));
  g.add(box(L * 0.55, 0.9, 0.16, M.olive, 1.5, 2.5, -W / 2 + 0.2));
  // deck
  g.add(box(L - 1.2, 0.14, W - 0.9, M.oliveDark, -0.4, 1.9, 0));
  // bow ramp, hinged down onto the sand
  const ramp = box(0.3, 2.9, W - 1.0, M.steel, L / 2 - 2.2, 1.5, 0);
  ramp.rotation.z = -1.05;
  g.add(ramp);
  g.add(box(0.22, 0.5, W - 1.2, M.darkSteel, L / 2 - 0.2, 2.1, 0));
  // ramp winch cables
  g.add(box(3.2, 0.06, 0.06, M.darkSteel, L / 2 - 3.6, 2.6, 2.0));
  g.add(box(3.2, 0.06, 0.06, M.darkSteel, L / 2 - 3.6, 2.6, -2.0));
  // wheelhouse aft
  g.add(box(3.6, 2.4, 3.0, M.oliveLight, -L / 2 + 3.4, 2.6, 0));
  g.add(box(3.9, 0.22, 3.3, M.oliveDark, -L / 2 + 3.4, 3.9, 0));
  g.add(box(0.1, 0.7, 1.4, M.glass, -L / 2 + 1.6, 3.1, 0));
  // stern engine housing + exhaust
  g.add(box(2.2, 1.2, 2.4, M.darkSteel, -L / 2 + 0.6, 2.0, 0));
  g.add(cyl(0.2, 0.2, 1.2, 6, M.black, -L / 2 + 0.6, 3.0, 0.8));
  // deck cargo
  g.add(box(1.4, 0.8, 1.0, M.wood, 4.0, 2.35, 1.6));
  g.add(box(1.4, 0.8, 1.0, M.wood, 4.0, 2.35, -1.6));
  // landing markings
  g.add(box(L * 0.4, 0.04, W * 0.42, M.white, 2.6, 1.98, 0));
  return g;
}

// ---------------------------------------------------------------- small bits
export function buildSandbagWall(M, len = 4) {
  const g = new THREE.Group();
  for (let i = 0; i < len * 3; i++) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.34, 6, 5), M.sandbag);
    s.scale.set(1.3, 0.7, 1);
    s.position.set((i % (len * 3)) * 0.5 - len * 0.75, 0.25 + Math.floor(i / (len * 3)) * 0.4, (i % 2) * 0.2);
    s.castShadow = true;
    g.add(s);
  }
  return g;
}

export function buildDestroyer(M) {
  const g = new THREE.Group();
  const L = 110, W = 12;
  g.add(box(L, 6, W * 0.72, M.steel, 0, 1.5, 0));
  const bow = box(16, 6, W * 0.6, M.steel, L / 2 - 2, 1.5, 0);
  bow.rotation.y = 0;
  g.add(bow);
  g.add(box(L * 0.9, 1.2, W * 0.8, M.darkSteel, 0, 4.4, 0));
  // superstructure
  g.add(box(16, 6, 8, M.steel, 6, 7.5, 0));
  g.add(box(9, 4, 7, M.darkSteel, 10, 12, 0));
  g.add(box(3, 8, 2.4, M.steel, 12, 17, 0));
  // funnels
  g.add(cyl(2.2, 2.4, 5.5, 10, M.darkSteel, -2, 10, 0));
  g.add(cyl(2.2, 2.4, 5.5, 10, M.darkSteel, -12, 10, 0));
  // turrets
  for (const x of [26, 16, -26]) {
    g.add(cyl(3.0, 3.2, 2.0, 10, M.steel, x, 6.0, 0));
    g.add(cyl(0.35, 0.4, 9, 8, M.darkSteel, x + 6, 6.6, 0, 'x'));
  }
  // mast
  g.add(cyl(0.3, 0.3, 14, 6, M.steel, 3, 22, 0));
  return g;
}

export function buildBarrageBalloon(M) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(3.2, 12, 10), M.steel);
  body.scale.set(1, 1.35, 1);
  g.add(body);
  for (let i = 0; i < 3; i++) {
    const fin = box(1.6, 1.6, 0.1, M.steel, 0, -4.2, 0);
    fin.rotation.y = (i / 3) * Math.PI;
    g.add(fin);
  }
  return g;
}
