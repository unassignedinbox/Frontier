// main.js — boots the 3D battle: scene, unit sync, RTS camera, input, HUD.
import * as THREE from 'three';
import { Sim, TANK_STATS, ENEMY_STATS, AIR_STATS } from './sim.js';
import { terrainHeight, terrainNormal, DRAWS, WORLD } from './terrain.js';
import { buildWorld, buildDressing, buildInfantry, buildFleet, buildCraters } from './world.js';
import * as MODELS from './models.js';
import * as TX from './textures.js';
import { FX } from './fx.js';
import { Audio } from './audio.js';

const UP = new THREE.Vector3(0, 1, 0);
const clockEl = (id) => document.getElementById(id);

const state = {
  started: false,
  paused: true,
  speed: 1,
  selected: new Set(),
  targeting: null,
  hoverGround: null,
  hoverUnit: null,
  hoverEnemy: null,
  time: 0,
  feed: [],
  lastTankSync: 0,
};

let renderer, scene, camera, sim, world, dressing, infantry, fleet, craters, fx, audio;
let materials, textures;
const tankMeshes = new Map();
const enemyMeshes = new Map();
const planeMeshes = new Map();
const tankPickables = [];
const enemyPickables = [];
let overlay, octx, minimap, mctx, minimapBase;
let camCtl;

// ------------------------------------------------------------------ camera
class RTSCamera {
  constructor(cam, dom) {
    this.camera = cam;
    this.dom = dom;
    this.target = new THREE.Vector3(0, 10, 172);
    this.dist = 330;
    this.yaw = Math.PI;
    this.pitch = 0.45;
    this.desiredTarget = this.target.clone();
    this.keys = new Set();
    this.dragging = false;
    this.last = { x: 0, y: 0 };
    this.edge = 0;
    this.bind();
  }

  bind() {
    const dom = this.dom;
    dom.addEventListener('pointerdown', (e) => {
      if (e.button === 1 || (e.button === 0 && e.shiftKey && e.altKey)) {
        this.dragging = true;
        this.last.x = e.clientX; this.last.y = e.clientY;
        e.preventDefault();
      }
    });
    window.addEventListener('pointerup', () => { this.dragging = false; });
    window.addEventListener('pointermove', (e) => {
      if (this.dragging) {
        const dx = e.clientX - this.last.x, dy = e.clientY - this.last.y;
        this.last.x = e.clientX; this.last.y = e.clientY;
        this.desiredTarget.x -= (dx / this.dom.clientWidth) * this.dist * 1.4;
        this.desiredTarget.z -= (dy / this.dom.clientHeight) * this.dist * 1.1;
      }
    });
    dom.addEventListener('wheel', (e) => {
      e.preventDefault();
      const f = Math.exp(e.deltaY * 0.0011);
      this.dist = THREE.MathUtils.clamp(this.dist * f, 34, 420);
    }, { passive: false });
    window.addEventListener('keydown', (e) => {
      this.keys.add(e.key.toLowerCase());
      if (e.key === 'q') this.yaw += 0.12;
      if (e.key === 'e') this.yaw -= 0.12;
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
  }

  update(dt) {
    const panSpeed = this.dist * 0.85;
    let mx = 0, mz = 0;
    const k = this.keys;
    if (k.has('w') || k.has('arrowup')) mz -= 1;
    if (k.has('s') || k.has('arrowdown')) mz += 1;
    if (k.has('a') || k.has('arrowleft')) mx -= 1;
    if (k.has('d') || k.has('arrowright')) mx += 1;
    if (mx || mz) {
      const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      this.desiredTarget.addScaledVector(fwd, -mz * panSpeed * dt);
      this.desiredTarget.addScaledVector(right, mx * panSpeed * dt);
    }
    this.desiredTarget.x = THREE.MathUtils.clamp(this.desiredTarget.x, -640, 640);
    this.desiredTarget.z = THREE.MathUtils.clamp(this.desiredTarget.z, -320, 560);
    this.desiredTarget.y = 8;
    this.target.lerp(this.desiredTarget, Math.min(1, dt * 7));

    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const ox = Math.sin(this.yaw) * cp * this.dist;
    const oz = Math.cos(this.yaw) * cp * this.dist;
    this.camera.position.set(this.target.x + ox, this.target.y + sp * this.dist, this.target.z + oz);
    this.camera.lookAt(this.target.x, this.target.y + 4, this.target.z);
  }

  focus(x, z, dist) {
    this.desiredTarget.set(x, 8, z);
    if (dist) this.dist = dist;
  }
}

// ------------------------------------------------------------------ boot
async function boot() {
  const canvas = document.getElementById('scene');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  if ('outputColorSpace' in renderer) renderer.outputColorSpace = THREE.SRGBColorSpace;

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.6, 6000);
  camCtl = new RTSCamera(camera, canvas);

  textures = {
    sand: TX.makeSandTexture(),
    grass: TX.makeGrassTexture(),
    concrete: TX.makeConcreteTexture(),
    metal: TX.makeMetalTexture(),
    detail: TX.makeDetailTexture(),
    crater: TX.makeCraterTexture(),
    smoke: TX.makeSmokeTexture(),
    glow: TX.makeGlowTexture(),
    flag: TX.makeFlagTexture(),
  };
  materials = MODELS.makeMaterials(textures);
  materials.wreck = new THREE.MeshStandardMaterial({ color: 0x2a2724, roughness: 0.95, metalness: 0.2 });

  sim = new Sim(1944);
  setupAssault(sim);

  world = buildWorld(scene, textures, materials);
  dressing = buildDressing(scene, sim, textures, materials);
  infantry = buildInfantry(scene, materials);
  fleet = buildFleet(scene, materials);
  craters = buildCraters(scene, textures);
  fx = new FX(scene, textures, craters);
  audio = new Audio();

  overlay = document.getElementById('overlay');
  octx = overlay.getContext('2d');
  minimap = document.getElementById('minimap');
  mctx = minimap ? minimap.getContext('2d') : null;
  minimapBase = buildMinimapBase();

  // craters from the pre-landing bombardment
  for (let i = 0; i < 42; i++) {
    const x = (Math.random() - 0.5) * 900;
    const z = 20 + Math.random() * 210;
    craters.add(x, z, 2.5 + Math.random() * 4);
  }
  for (let i = 0; i < 14; i++) {
    const x = DRAWS[i % 5].x + (Math.random() - 0.5) * 60;
    const z = 250 + Math.random() * 60;
    craters.add(x, z, 2 + Math.random() * 3);
  }

  // naval bombardment smoke on the horizon
  for (let i = 0; i < 3; i++) {
    fx.smokeColumn(-620 + i * 520, 4, -700 - i * 40, 3.2);
  }
  fx.smokeColumn(-58, 2, 44, 2.2);

  buildHUD();
  bindInput();
  window.addEventListener('resize', onResize);
  onResize();

  document.getElementById('boot')?.classList.add('hidden');
  document.getElementById('briefing')?.classList.remove('hidden');
  renderer.setAnimationLoop(loop);
  window.__frontier = { sim, scene, camera, renderer, fx, state, camCtl, world, THREE };
}

function setupAssault(s) {
  // DD tanks swimming in from the launch point, plus armour landed on the tide line
  s.addTank('dd', -238, -138, { swim: true });
  s.addTank('dd', -18, -152, { swim: true });
  s.addTank('dd', 208, -132, { swim: true });
  s.addTank('sherman', -44, 26);
  s.addTank('crab', 6, 30);
  s.addTank('rhino', 58, 24);
  s.addTank('crocodile', 104, 28);
  s.log('H-Hour 06:30 — 1st and 29th Infantry Divisions land on Easy Red', 'info');
  s.log('DD tanks released 3 miles out. Craft making for the beach.', 'info');
}

// ------------------------------------------------------------------ minimap
const MM = { x0: -640, x1: 640, z0: -300, z1: 600 };
function buildMinimapBase() {
  const c = document.createElement('canvas');
  c.width = 300; c.height = 210;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(c.width, c.height);
  for (let j = 0; j < c.height; j++) {
    for (let i = 0; i < c.width; i++) {
      const x = MM.x0 + (i / c.width) * (MM.x1 - MM.x0);
      const z = MM.z0 + (j / c.height) * (MM.z1 - MM.z0);
      const h = terrainHeight(x, z);
      let r, g, b;
      if (h < 0) { const t = Math.min(1, -h / 6); r = 40 + 30 * (1 - t); g = 70 + 40 * (1 - t); b = 80 + 35 * (1 - t); }
      else if (z < 250) { const t = Math.min(1, h / 8); r = 150 + 40 * t; g = 132 + 34 * t; b = 96 + 26 * t; }
      else { const t = Math.min(1, (z - 250) / 90); r = 92 + 18 * t; g = 96 + 20 * t; b = 62 + 14 * t; }
      const o = (j * c.width + i) * 4;
      img.data[o] = r; img.data[o + 1] = g; img.data[o + 2] = b; img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // draw mouths
  ctx.strokeStyle = 'rgba(255,235,180,0.5)';
  ctx.lineWidth = 2;
  for (const d of DRAWS) {
    const x = ((d.x - MM.x0) / (MM.x1 - MM.x0)) * c.width;
    ctx.beginPath();
    ctx.moveTo(x, ((250 - MM.z0) / (MM.z1 - MM.z0)) * c.height);
    ctx.lineTo(x, ((340 - MM.z0) / (MM.z1 - MM.z0)) * c.height);
    ctx.stroke();
  }
  return c;
}

// ------------------------------------------------------------------ HUD
function buildHUD() {
  const roster = clockEl('roster');
  if (roster) roster.innerHTML = '';
  const airbar = clockEl('airbar');
  if (airbar) {
    airbar.innerHTML = '';
    const keys = ['p47', 'spitfire', 'typhoon', 'b17'];
    keys.forEach((k, i) => {
      const def = AIR_STATS[k];
      const btn = document.createElement('button');
      btn.className = 'air-btn';
      btn.dataset.air = k;
      btn.innerHTML = `<span class="air-key">${i + 1}</span>
        <span class="air-name">${def.short}</span>
        <span class="air-sub">${def.type === 'carpet' ? 'carpet bomb' : def.type === 'rockets' ? 'rockets' : 'strafe'}</span>
        <span class="air-cd" data-cd="${k}">READY</span>`;
      btn.addEventListener('click', () => beginTargeting(k));
      airbar.appendChild(btn);
    });
  }
}

function updateHUD() {
  const clock = clockEl('clock');
  if (clock) {
    const mins = sim.clockMinutes();
    const total = 6 * 60 + 30 + mins;
    const h = Math.floor(total / 60);
    const m = Math.floor(total % 60);
    const s = Math.floor((total % 1) * 60);
    clock.textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    const urgent = mins > 250;
    clock.classList.toggle('urgent', urgent);
  }
  const objEl = clockEl('objectives');
  if (objEl) {
    if (objEl.children.length !== sim.objectives.length) {
      objEl.innerHTML = sim.objectives.map((o) => `<div class="obj" data-obj="${o.id}">
        <span class="obj-dot"></span><span class="obj-id">${o.id}</span><span class="obj-wn">${o.wn}</span></div>`).join('');
    }
    sim.objectives.forEach((o) => {
      const el = objEl.querySelector(`[data-obj="${o.id}"]`);
      if (el) el.classList.toggle('done', o.destroyed);
    });
  }
  const inlandEl = clockEl('inland');
  if (inlandEl) inlandEl.textContent = `${sim.inland}/2`;
  const scoreEl = clockEl('score');
  if (scoreEl) scoreEl.textContent = `${sim.stats.kills} kills · ${sim.stats.losses} lost`;

  // roster
  const roster = clockEl('roster');
  if (roster) {
    const tanks = sim.units.filter((u) => u.alive);
    const ids = new Set(tanks.map((u) => u.id));
    for (const child of Array.from(roster.children)) {
      if (!ids.has(Number(child.dataset.id))) child.remove();
    }
    tanks.forEach((u) => {
      let card = roster.querySelector(`[data-id="${u.id}"]`);
      if (!card) {
        card = document.createElement('button');
        card.className = 'card';
        card.dataset.id = u.id;
        card.innerHTML = `<span class="card-kind">${u.short}</span>
          <span class="card-hp"><i></i></span>
          <span class="card-status"></span>`;
        card.addEventListener('click', (e) => {
          if (!e.shiftKey) state.selected.clear();
          state.selected.add(u.id);
          refreshSelectionUI();
        });
        roster.appendChild(card);
      }
      const pct = Math.max(0, (u.hp / u.maxHp) * 100);
      card.querySelector('.card-hp i').style.width = pct + '%';
      card.querySelector('.card-hp i').style.background = pct > 60 ? '#8fbf6a' : pct > 30 ? '#e0b64a' : '#d4614a';
      card.classList.toggle('selected', state.selected.has(u.id));
      const st = card.querySelector('.card-status');
      st.textContent = u.swimming ? 'SWIMMING' : u.blocked ? 'BLOCKED' : u.flail ? 'FLAIL' : u.dozer ? 'DOZER' : u.flame ? 'FLAME' : '';
    });
  }

  // air buttons
  for (const k of ['p47', 'spitfire', 'typhoon', 'b17']) {
    const cdEl = document.querySelector(`[data-cd="${k}"]`);
    const btn = document.querySelector(`.air-btn[data-air="${k}"]`);
    if (!cdEl) continue;
    const cd = sim.airCooldown[k];
    const uses = sim.airUses[k];
    if (uses <= 0) { cdEl.textContent = 'EXPENDED'; btn?.classList.add('spent'); }
    else if (cd > 0) { cdEl.textContent = `${Math.ceil(cd)}s`; btn?.classList.add('cooling'); }
    else { cdEl.textContent = 'READY'; btn?.classList.remove('cooling', 'spent'); }
    btn?.classList.toggle('armed', state.targeting === k);
  }

  // feed
  const feed = clockEl('feed');
  if (feed) {
    const recent = sim.messages.slice(-5).reverse();
    feed.innerHTML = recent.map((m) => `<div class="feed-line ${m.tone}">
      <span class="feed-t">${fmtClockAt(m.t)}</span>${m.text}</div>`).join('');
  }

  // selection panel
  const panel = clockEl('selPanel');
  if (panel) {
    const sel = sim.units.filter((u) => u.alive && state.selected.has(u.id));
    if (!sel.length) {
      panel.innerHTML = `<div class="panel-empty">No armour selected.<br><span>Click a tank · right-click to move · 1–4 for air support</span></div>`;
    } else if (sel.length === 1) {
      const u = sel[0];
      const s = TANK_STATS[u.kind];
      panel.innerHTML = `<div class="p-title">${s.name}</div>
        <div class="p-row"><span>HULL</span><b>${Math.round(u.hp)} / ${u.maxHp}</b></div>
        <div class="p-bar"><i style="width:${(u.hp / u.maxHp) * 100}%"></i></div>
        <div class="p-row"><span>ARMAMENT</span><b>${u.flame ? 'flamethrower' : '75 mm'}</b></div>
        <div class="p-row"><span>RANGE</span><b>${Math.round(u.range)} m</b></div>
        <div class="p-row"><span>ROLE</span><b>${u.flail ? 'mine flail' : u.dozer ? 'obstacle breaching' : u.flame ? 'bunker assault' : 'gun tank'}</b></div>
        <div class="p-note">${u.swimming ? 'Still swimming — flotation screen up' : u.blocked ? 'Blocked by obstacles — use the Rhino' : u.flail ? 'Clearing mines ahead of the assault' : 'Ready'}</div>`;
    } else {
      panel.innerHTML = `<div class="p-title">${sel.length} tanks selected</div>
        ${sel.map((u) => `<div class="p-row"><span>${u.short}</span><b>${Math.round((u.hp / u.maxHp) * 100)}%</b></div>`).join('')}`;
    }
  }
}

function fmtClockAt(sec) {
  const total = 6 * 60 + 30 + sec * sim.clockRate;
  const h = Math.floor(total / 60), m = Math.floor(total % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

// ------------------------------------------------------------------ sync
function tankRecord(u) {
  let rec = tankMeshes.get(u.id);
  if (!rec) {
    const group = MODELS.buildSherman(u.kind, materials);
    group.userData.unitId = u.id;
    group.userData.isTank = true;
    // selection ring
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(4.2, 5.0, 24),
      new THREE.MeshBasicMaterial({ color: 0x8fffa8, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.2;
    ring.visible = false;
    group.add(ring);
    scene.add(group);
    tankPickables.push(group);
    rec = { group, ring, dead: false };
    tankMeshes.set(u.id, rec);
  }
  return rec;
}

function enemyRecord(e) {
  let rec = enemyMeshes.get(e.id);
  if (!rec) {
    let group;
    if (e.kind === 'wn') group = MODELS.buildBunker(materials, { w: 9 });
    else if (e.kind === 'mg') group = MODELS.buildMG(materials);
    else if (e.kind === 'pak') group = MODELS.buildPak40(materials);
    else if (e.kind === 'flak') group = MODELS.buildFlak88(materials);
    else if (e.kind === 'mortar') group = MODELS.buildMortar(materials);
    else group = MODELS.buildMG(materials);
    group.userData.enemyId = e.id;
    group.userData.isEnemy = true;
    group.position.set(e.x, terrainHeight(e.x, e.z), e.z);
    scene.add(group);
    enemyPickables.push(group);
    rec = { group, dead: false };
    enemyMeshes.set(e.id, rec);
  }
  return rec;
}

const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _n = new THREE.Vector3();

function syncUnits(dt) {
  // ---- allied tanks
  for (const u of sim.units) {
    const rec = tankRecord(u);
    const g = rec.group;
    if (!u.alive) {
      if (!rec.dead) {
        rec.dead = true;
        makeWreck(g, 1.0);
        rec.ring.visible = false;
      }
      g.position.set(u.x, terrainHeight(u.x, u.z) + 0.05, u.z);
      continue;
    }
    const h = u.swimming ? Math.max(terrainHeight(u.x, u.z), WORLD.waterLevel - 0.35) : terrainHeight(u.x, u.z);
    g.position.set(u.x, h + (u.swimming ? Math.sin(state.time * 2.2 + u.id) * 0.12 : 0.05), u.z);
    terrainNormal(u.x, u.z, _n);
    _q1.setFromUnitVectors(UP, u.swimming ? UP : _n);
    _q2.setFromAxisAngle(UP, -u.facing);
    g.quaternion.copy(_q1).multiply(_q2);
    if (g.userData.turretGroup) g.userData.turretGroup.rotation.y = -u.turret;
    if (g.userData.screen) g.userData.screen.visible = u.swimming;
    if (g.userData.flail) {
      g.userData.flail.visible = !u.swimming;
      if (g.userData.drum) g.userData.drum.rotation.z += dt * 18;
    }
    if (g.userData.trailer) g.userData.trailer.visible = true;
    rec.ring.visible = state.selected.has(u.id);
    if (rec.ring.visible) {
      const s = 1 + Math.sin(state.time * 3) * 0.04;
      rec.ring.scale.setScalar(s);
    }
  }

  // ---- german defences
  for (const e of sim.enemies) {
    const rec = enemyRecord(e);
    const g = rec.group;
    if (!e.alive) {
      if (!rec.dead) {
        rec.dead = true;
        makeWreck(g, e.kind === 'wn' ? 1.7 : 1.0);
      }
      continue;
    }
    g.position.set(e.x, terrainHeight(e.x, e.z) - (e.kind === 'wn' ? 0.4 : 0.1), e.z);
    if (e.kind === 'wn') {
      g.rotation.y = 0;
    } else {
      g.rotation.y = -e.facing;
    }
  }

  // ---- aircraft
  const liveIds = new Set();
  for (const a of sim.aircraft) {
    if (!a.alive) continue;
    liveIds.add(a.id);
    let rec = planeMeshes.get(a.id);
    if (!rec) {
      let group;
      if (a.kind === 'p47') group = MODELS.buildP47(materials);
      else if (a.kind === 'spitfire') group = MODELS.buildSpitfire(materials);
      else if (a.kind === 'typhoon') group = MODELS.buildTyphoon(materials);
      else group = MODELS.buildB17(materials);
      group.scale.setScalar(a.kind === 'b17' ? 1.25 : 1.55);
      scene.add(group);
      rec = { group };
      planeMeshes.set(a.id, rec);
    }
    const t = Math.max(0, a.t);
    const dist = t * a.def.speed;
    const x = a.ox + a.dx * dist;
    const z = a.oz + a.dz * dist;
    rec.group.position.set(x, a.y, z);
    rec.group.rotation.set(0, -Math.atan2(a.dz, a.dx), Math.sin(state.time * 2 + a.id) * 0.05);
    if (rec.group.userData.prop) rec.group.userData.prop.rotation.x += dt * 46;
  }
  for (const [id, rec] of planeMeshes) {
    if (!liveIds.has(id)) {
      scene.remove(rec.group);
      planeMeshes.delete(id);
    }
  }

  // ---- infantry
  infantry.update(sim, state.time);
}

function makeWreck(group, scale = 1) {
  const wreckMat = materials.wreck;
  group.traverse((o) => {
    if (o.isMesh && o.material) {
      if (o.geometry && o.geometry.type === 'RingGeometry') { o.visible = false; return; }
      o.material = wreckMat;
    }
  });
  group.rotation.z = (Math.random() - 0.5) * 0.18;
  group.rotation.x = (Math.random() - 0.5) * 0.12;
  group.position.y -= 0.15;
  const p = group.position;
  fx.smokeColumn(p.x, p.y + 1.5 * scale, p.z, scale);
  fx.explosion(p.x, p.y + 1.5 * scale, p.z, 7 * scale, 'tank');
  audio.boom(1.2);
}

// ------------------------------------------------------------------ input
function bindInput() {
  const canvas = renderer.domElement;
  let down = null;

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  canvas.addEventListener('pointerdown', (e) => {
    if (!state.started) return;
    if (e.button === 0) down = { x: e.clientX, y: e.clientY, time: performance.now() };
  });

  canvas.addEventListener('pointerup', (e) => {
    if (!state.started) return;
    if (e.button === 2) {
      issueOrder(e);
      return;
    }
    if (e.button !== 0 || !down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    if (moved > 6) { down = null; return; }
    down = null;
    handleLeftClick(e);
  });

  canvas.addEventListener('pointermove', (e) => {
    const hit = pickGround(e.clientX, e.clientY);
    state.hoverGround = hit;
    if (e.buttons === 0) {
      state.hoverUnit = pickTank(e.clientX, e.clientY);
      state.hoverEnemy = state.hoverUnit ? null : pickEnemy(e.clientX, e.clientY);
    }
  });

  window.addEventListener('keydown', (e) => {
    if (!state.started) return;
    const k = e.key.toLowerCase();
    if (k === ' ') { e.preventDefault(); togglePause(); }
    if (k === 'escape') { state.targeting = null; state.selected.clear(); refreshSelectionUI(); }
    if (k >= '1' && k <= '4') beginTargeting(['p47', 'spitfire', 'typhoon', 'b17'][Number(k) - 1]);
    if (k === 'g') {
      state.selected.clear();
      sim.units.filter((u) => u.alive).forEach((u) => state.selected.add(u.id));
      refreshSelectionUI();
    }
    if (k === 'x') {
      for (const id of state.selected) sim.stopUnit(id);
    }
    if (k === 'f') {
      const sel = sim.units.filter((u) => u.alive && state.selected.has(u.id));
      if (sel.length) camCtl.focus(sel[0].x, sel[0].z, 110);
    }
  });

  document.querySelectorAll('[data-speed]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.speed = Number(btn.dataset.speed);
      document.querySelectorAll('[data-speed]').forEach((b) => b.classList.toggle('on', b === btn));
    });
  });
  clockEl('btnPause')?.addEventListener('click', togglePause);
  clockEl('btnRestart')?.addEventListener('click', restart);
  clockEl('btnSound')?.addEventListener('click', () => {
    const on = !audio.enabled;
    audio.setEnabled(on);
    const b = clockEl('btnSound');
    if (b) b.textContent = on ? 'AUDIO ON' : 'AUDIO OFF';
  });
  clockEl('btnBegin')?.addEventListener('click', begin);
}

function begin() {
  state.started = true;
  state.paused = false;
  document.getElementById('briefing')?.classList.add('hidden');
  document.getElementById('hud')?.classList.remove('hidden');
  audio.init();
  audio.resume();
  audio.setEnabled(true);
  const sb = clockEl('btnSound');
  if (sb) sb.textContent = 'AUDIO ON';
  audio.plane();
  sim.log('Air support on call. Select armour and move it up the beach.', 'air');
}

function togglePause() {
  if (!state.started) return;
  state.paused = !state.paused;
  const b = clockEl('btnPause');
  if (b) b.textContent = state.paused ? 'RESUME' : 'PAUSE';
}

function restart() {
  location.reload();
}

function beginTargeting(kind) {
  if (!state.started) return;
  if (sim.airUses[kind] <= 0) return;
  if (sim.airCooldown[kind] > 0) return;
  state.targeting = state.targeting === kind ? null : kind;
}

const _ray = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _p = new THREE.Vector3();

// March the analytic heightfield instead of testing 50k triangles on every mouse move.
function marchGround(ray) {
  const o = ray.origin, d = ray.direction;
  let t = 0;
  let prev = o.y - terrainHeight(o.x, o.z);
  if (prev < 0) return null;
  for (let i = 0; i < 700; i++) {
    const step = 1.5 + t * 0.012;
    t += step;
    if (t > 4000) break;
    _p.copy(o).addScaledVector(d, t);
    const diff = _p.y - terrainHeight(_p.x, _p.z);
    if (diff <= 0) {
      let lo = t - step, hi = t;
      for (let b = 0; b < 14; b++) {
        const mid = (lo + hi) * 0.5;
        _p.copy(o).addScaledVector(d, mid);
        if (_p.y - terrainHeight(_p.x, _p.z) > 0) lo = mid; else hi = mid;
      }
      _p.copy(o).addScaledVector(d, hi);
      return _p.clone();
    }
    prev = diff;
  }
  return null;
}

function pickGround(cx, cy) {
  const rect = renderer.domElement.getBoundingClientRect();
  _ndc.set(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
  _ray.setFromCamera(_ndc, camera);
  const hit = marchGround(_ray.ray);
  if (hit) return hit;
  // fall back to sea level
  const t = -_ray.ray.origin.y / _ray.ray.direction.y;
  if (t > 0) return _ray.ray.origin.clone().addScaledVector(_ray.ray.direction, t);
  return null;
}

function pickTank(cx, cy) {
  const rect = renderer.domElement.getBoundingClientRect();
  const ndc = new THREE.Vector2(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
  const ray = new THREE.Raycaster();
  ray.setFromCamera(ndc, camera);
  const hits = ray.intersectObjects(tankPickables, true);
  for (const h of hits) {
    let o = h.object;
    while (o && o.userData.unitId === undefined) o = o.parent;
    if (o) {
      const u = sim.tankById(o.userData.unitId);
      if (u) return u;
    }
  }
  return null;
}

function pickEnemy(cx, cy) {
  const rect = renderer.domElement.getBoundingClientRect();
  const ndc = new THREE.Vector2(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
  const ray = new THREE.Raycaster();
  ray.setFromCamera(ndc, camera);
  const hits = ray.intersectObjects(enemyPickables, true);
  for (const h of hits) {
    let o = h.object;
    while (o && o.userData.enemyId === undefined) o = o.parent;
    if (o) {
      const e = sim.enemies.find((x) => x.id === o.userData.enemyId);
      if (e && e.alive) return e;
    }
  }
  return null;
}

function handleLeftClick(e) {
  if (state.targeting) {
    const p = pickGround(e.clientX, e.clientY);
    if (p) {
      const res = sim.callAir(state.targeting, p.x, p.z);
      if (res.ok) {
        audio.plane();
        state.targeting = null;
      } else {
        sim.log(res.why, 'bad');
      }
    }
    return;
  }
  const t = pickTank(e.clientX, e.clientY);
  if (t) {
    if (!e.shiftKey) state.selected.clear();
    state.selected.add(t.id);
    refreshSelectionUI();
    return;
  }
  const en = pickEnemy(e.clientX, e.clientY);
  if (en) {
    state.hoverEnemy = en;
    return;
  }
  if (!e.shiftKey) {
    state.selected.clear();
    refreshSelectionUI();
  }
}

function issueOrder(e) {
  const p = pickGround(e.clientX, e.clientY);
  const sel = sim.units.filter((u) => u.alive && state.selected.has(u.id));
  if (!sel.length) return;
  const enemy = pickEnemy(e.clientX, e.clientY);
  if (enemy) {
    for (const u of sel) sim.orderAttack(u.id, enemy.id);
    fx.flash(enemy.x, enemy.y + 2, enemy.z, 3 * 0.6, 0.25, [1, 0.3, 0.3]);
    return;
  }
  if (!p) return;
  // loose formation offset so tanks don't stack
  const n = sel.length;
  const cols = Math.ceil(Math.sqrt(n));
  sel.forEach((u, i) => {
    const cx = (i % cols) - (cols - 1) / 2;
    const cz = Math.floor(i / cols) - (Math.ceil(n / cols) - 1) / 2;
    sim.orderMove(u.id, p.x + cx * 15, p.z + cz * 15);
  });
  fx.dust(p.x, terrainHeight(p.x, p.z), p.z, 2.2);
  if (audio.ctx) audio.engine();
}

function refreshSelectionUI() {
  updateHUD();
}

// ------------------------------------------------------------------ loop
let lastTime = performance.now();
let hudAccum = 0;

function loop() {
  const now = performance.now();
  let dt = (now - lastTime) / 1000;
  lastTime = now;
  dt = Math.min(dt, 0.06);

  if (state.started && !state.paused && !sim.outcome) {
    sim.update(dt * state.speed);
    consumeEvents();
  } else if (!state.started) {
    // gentle camera drift on the menu
    state.time += dt;
  }
  state.time += dt;

  camCtl.update(dt);
  syncUnits(dt);
  dressing.updateObstacles();
  fleet.update(state.time);
  fx.update(dt);
  world.seaMat.uniforms.uTime.value = state.time;

  // sun follows the camera focus so shadows stay sharp
  const t = camCtl.target;
  world.sun.target.position.set(t.x, 0, t.z);
  world.sun.position.set(t.x - 400, 520, t.z - 540);
  world.sun.target.updateMatrixWorld();

  updateOverlay();
  drawMinimap();

  hudAccum += dt;
  if (hudAccum > 0.12) { hudAccum = 0; updateHUD(); }
  if (sim.outcome && state.started && !document.getElementById('outcome')?.classList.contains('shown')) {
    showOutcome();
  }

  renderer.render(scene, camera);
}

function consumeEvents() {
  for (const ev of sim.events) {
    switch (ev.type) {
      case 'fire': {
        const from = { x: ev.x, y: ev.y, z: ev.z };
        const to = { x: ev.tx, y: ev.ty, z: ev.tz };
        fx.tracer(from, to, ev.kind);
        fx.muzzle(ev.x, ev.y, ev.z);
        if (Math.random() < 0.55) audio.shot(ev.kind);
        break;
      }
      case 'impact':
        fx.dust(ev.x, ev.y - 0.6, ev.z, 1.6);
        if (ev.kind === 'flame') fx.puff(ev.x, ev.y, ev.z, { count: 5, speed: 2, size: 1.8, life: 0.5, color: [1, 0.55, 0.2], additive: true, rise: 1.5, gravity: -2 });
        break;
      case 'explosion':
        fx.explosion(ev.x, ev.y, ev.z, ev.r, ev.kind);
        if (ev.r > 8) audio.boom(1.4);
        else if (Math.random() < 0.6) audio.boom(0.7);
        break;
      case 'smoke':
        fx.smokeColumn(ev.x, ev.y, ev.z, ev.size || 1.5);
        break;
      case 'splash':
        fx.splash(ev.x, ev.z, ev.big);
        if (ev.big) audio.splash();
        break;
      case 'bomb':
        fx.explosion(ev.x, terrainHeight(ev.x, ev.z) + 1, ev.z, ev.r, 'bomb');
        audio.boom(1.6);
        break;
      case 'flail':
        fx.dust(ev.x, ev.y, ev.z, 2.4);
        break;
      case 'blocked':
        fx.dust(ev.x, ev.y, ev.z, 2.0);
        break;
      case 'flame': {
        const dir = new THREE.Vector3(ev.tx - ev.x, 0, ev.tz - ev.z).normalize();
        fx.flameJet(ev.x, ev.y, ev.z, dir, 16);
        audio.shot('flame');
        break;
      }
      case 'objective':
        break;
      case 'lane': {
        for (let i = 0; i < 6; i++) {
          const z = 250 + i * 20;
          fx.dust(ev.x + (Math.random() - 0.5) * 20, terrainHeight(ev.x, z), z, 3);
        }
        break;
      }
      case 'mortar':
        break;
      default:
        break;
    }
  }
  sim.events.length = 0;
}

// ------------------------------------------------------------------ 2D overlay
function onResize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  const dpr = Math.min(window.devicePixelRatio, 2);
  if (overlay) {
    overlay.width = w * dpr;
    overlay.height = h * dpr;
    overlay.style.width = w + 'px';
    overlay.style.height = h + 'px';
    octx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
}

const _v = new THREE.Vector3();
function project(x, y, z) {
  _v.set(x, y, z).project(camera);
  return {
    x: (_v.x * 0.5 + 0.5) * window.innerWidth,
    y: (-_v.y * 0.5 + 0.5) * window.innerHeight,
    visible: _v.z < 1 && _v.z > -1,
  };
}

function updateOverlay() {
  if (!octx) return;
  const w = window.innerWidth, h = window.innerHeight;
  octx.clearRect(0, 0, w, h);
  if (!state.started) return;

  // objective labels
  octx.font = '600 11px ui-monospace, monospace';
  octx.textAlign = 'center';
  for (const o of sim.objectives) {
    const p = project(o.x, terrainHeight(o.x, o.topZ) + 12, o.topZ);
    if (!p.visible) continue;
    octx.fillStyle = o.destroyed ? 'rgba(150,190,150,0.75)' : 'rgba(255,170,150,0.95)';
    octx.fillText(`${o.wn} · ${o.id}`, p.x, p.y);
    if (!o.destroyed) {
      octx.strokeStyle = 'rgba(255,120,100,0.25)';
      octx.lineWidth = 1;
      octx.beginPath();
      octx.arc(p.x, p.y + 4, 13, 0, Math.PI * 2);
      octx.stroke();
    }
  }

  // health bars for selected / damaged units
  const bars = [];
  for (const u of sim.units) {
    if (!u.alive) continue;
    const pct = u.hp / u.maxHp;
    if (!state.selected.has(u.id) && pct > 0.995) continue;
    bars.push({ x: u.x, y: terrainHeight(u.x, u.z) + 5.2, z: u.z, pct, ally: true, sel: state.selected.has(u.id) });
  }
  for (const e of sim.enemies) {
    if (!e.alive) continue;
    if (e.hp / e.maxHp > 0.85) continue;
    bars.push({ x: e.x, y: terrainHeight(e.x, e.z) + (e.kind === 'wn' ? 7 : 4), z: e.z, pct: e.hp / e.maxHp, ally: false, sel: false });
  }
  for (const b of bars) {
    const p = project(b.x, b.y, b.z);
    if (!p.visible) continue;
    const wBar = b.sel ? 44 : 32, hBar = 4;
    octx.fillStyle = 'rgba(0,0,0,0.55)';
    octx.fillRect(p.x - wBar / 2, p.y, wBar, hBar);
    octx.fillStyle = b.ally ? (b.pct > 0.5 ? '#8fdc7a' : b.pct > 0.25 ? '#e8c45a' : '#e06a4a') : '#e06a4a';
    octx.fillRect(p.x - wBar / 2, p.y, wBar * Math.max(0, b.pct), hBar);
    if (b.sel) {
      octx.strokeStyle = 'rgba(255,255,255,0.45)';
      octx.lineWidth = 1;
      octx.strokeRect(p.x - wBar / 2 - 0.5, p.y - 0.5, wBar + 1, hBar + 1);
    }
  }

  // incoming mortar markers
  for (const m of sim.mortarShots) {
    const p = project(m.x, terrainHeight(m.x, m.z) + 0.5, m.z);
    if (!p.visible) continue;
    octx.save();
    octx.translate(p.x, p.y);
    octx.scale(1, 0.45);
    octx.strokeStyle = `rgba(255,90,70,${0.35 + 0.5 * (1 - m.t / 1.6)})`;
    octx.lineWidth = 2;
    octx.setLineDash([6, 6]);
    octx.beginPath();
    octx.arc(0, 0, 26, 0, Math.PI * 2);
    octx.stroke();
    octx.restore();
  }

  // targeting reticle
  if (state.targeting && state.hoverGround) {
    const p = project(state.hoverGround.x, state.hoverGround.y, state.hoverGround.z);
    const def = AIR_STATS[state.targeting];
    octx.strokeStyle = 'rgba(255,220,120,0.9)';
    octx.lineWidth = 2;
    octx.beginPath();
    octx.arc(p.x, p.y, 22, 0, Math.PI * 2);
    octx.stroke();
    octx.beginPath();
    octx.moveTo(p.x - 30, p.y); octx.lineTo(p.x - 10, p.y);
    octx.moveTo(p.x + 10, p.y); octx.lineTo(p.x + 30, p.y);
    octx.moveTo(p.x, p.y - 30); octx.lineTo(p.x, p.y - 10);
    octx.moveTo(p.x, p.y + 10); octx.lineTo(p.x, p.y + 30);
    octx.stroke();
    octx.fillStyle = 'rgba(255,235,180,0.95)';
    octx.font = '600 12px ui-monospace, monospace';
    octx.textAlign = 'center';
    octx.fillText(`${def.short} STRIKE — ${Math.round(def.dmg)} dmg / ${def.radius} m`, p.x, p.y - 38);
  }

  // hovered enemy info
  if (state.hoverEnemy && !state.hoverEnemy.alive) state.hoverEnemy = null;
  if (state.hoverEnemy && state.hoverEnemy.alive) {
    const e = state.hoverEnemy;
    const p = project(e.x, terrainHeight(e.x, e.z) + 6, e.z);
    if (p.visible) {
      octx.fillStyle = 'rgba(12,14,10,0.82)';
      const label = `${e.name}`;
      octx.font = '600 11px ui-monospace, monospace';
      const tw = octx.measureText(label).width + 16;
      octx.fillRect(p.x - tw / 2, p.y - 26, tw, 20);
      octx.fillStyle = '#f0e2c8';
      octx.textAlign = 'center';
      octx.fillText(label, p.x, p.y - 12);
    }
  }
}

let mmAccum = 0;
function drawMinimap() {
  if (!mctx || !minimapBase) return;
  const w = minimap.width, h = minimap.height;
  mctx.clearRect(0, 0, w, h);
  mctx.drawImage(minimapBase, 0, 0, w, h);
  const toX = (x) => ((x - MM.x0) / (MM.x1 - MM.x0)) * w;
  const toY = (z) => ((z - MM.z0) / (MM.z1 - MM.z0)) * h;
  // objectives
  for (const o of sim.objectives) {
    mctx.fillStyle = o.destroyed ? '#7fae7f' : '#e2705a';
    mctx.beginPath();
    mctx.arc(toX(o.x), toY(o.topZ), 4, 0, Math.PI * 2);
    mctx.fill();
    mctx.strokeStyle = 'rgba(0,0,0,0.7)';
    mctx.lineWidth = 1;
    mctx.stroke();
  }
  for (const e of sim.enemies) {
    if (!e.alive) continue;
    mctx.fillStyle = e.kind === 'wn' ? '#ff6b52' : 'rgba(230,120,90,0.85)';
    mctx.fillRect(toX(e.x) - 1.5, toY(e.z) - 1.5, 3, 3);
  }
  for (const u of sim.units) {
    if (!u.alive) continue;
    const sel = state.selected.has(u.id);
    mctx.fillStyle = sel ? '#ffffff' : '#79c8ff';
    mctx.fillRect(toX(u.x) - 2, toY(u.z) - 2, 4.5, 4.5);
  }
  // camera frustum
  const t = camCtl.target;
  mctx.strokeStyle = 'rgba(255,255,255,0.5)';
  mctx.lineWidth = 1;
  mctx.beginPath();
  mctx.arc(toX(t.x), toY(t.z), 14, 0, Math.PI * 2);
  mctx.stroke();
}

// ------------------------------------------------------------------ outcome
function showOutcome() {
  const el = document.getElementById('outcome');
  if (!el) return;
  el.classList.add('shown');
  el.classList.remove('hidden');
  const win = sim.outcome.result === 'win';
  el.querySelector('.oc-title').textContent = win ? 'BEACHHEAD SECURED' : 'ASSAULT STALLED';
  el.querySelector('.oc-title').classList.toggle('win', win);
  el.querySelector('.oc-sub').textContent = sim.outcome.reason;
  el.querySelector('.oc-stats').innerHTML = `
    <div><span>H-HOUR</span><b>${fmtClockAt(sim.t)}</b></div>
    <div><span>NESTS TAKEN</span><b>${sim.objectives.filter((o) => o.destroyed).length} / 5</b></div>
    <div><span>ARMOUR INLAND</span><b>${sim.inland}</b></div>
    <div><span>ENEMY DESTROYED</span><b>${sim.stats.kills}</b></div>
    <div><span>TANKS LOST</span><b>${sim.stats.losses}</b></div>
    <div><span>MINES CLEARED</span><b>${sim.stats.minesCleared}</b></div>`;
  el.querySelector('.oc-btn').addEventListener('click', restart);
  audio.setEnabled(true);
  if (win) { audio.tone(440, 0.5, 0.12, 'sine', 660); }
}

window.addEventListener('error', (e) => {
  const box = document.getElementById('fatal');
  if (!box) return;
  box.classList.remove('hidden');
  box.textContent = 'RUNTIME ERROR — ' + (e.message || e.error) + '\n' + (e.filename || '') + ':' + (e.lineno || '');
});

window.addEventListener('resize', () => { if (renderer) onResize(); });

boot().catch((err) => {
  const box = document.getElementById('fatal');
  if (box) {
    box.classList.remove('hidden');
    box.textContent = 'FAILED TO START — ' + (err && err.message ? err.message : err);
  }
  console.error(err);
});
