// ---------------------------------------------------------------------------
// game.js — the orchestrator: scene, sim, views, UI, input, camera
//
// One Game owns everything. The sim (sim/battle.js) is pure logic; this class
// is the glue:
//   • renders the level and drives the camera
//   • steps the clock → feeds events to the sim, audio, effects and HUD
//   • binds sim events to explosions, tracers, wrecks and sound
//   • handles player orders (select squad → order advance / suppress / support)
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { Renderer } from './render/renderer.js';
import { CameraRig } from './render/camera.js';
import { Level } from './map/builder.js';
import { heightAt, sectorAt, DRAWS, drawMask } from './map/terrain.js';
import { Battle, SIDE, Squad, Vehicle } from './sim/battle.js';
import { DDayClock, SCHEDULE, clockToSeconds, sunAt, formatClock, H_HOUR } from './sim/clock.js';
import { Effects } from './lib/effects.js';
import { audio } from './lib/audio.js';
import { EntityView } from './render/entities.js';
import { HUD, phaseName, tideLevel } from './ui/hud.js';
import { Codex } from './ui/codex.js';
import { TacticalTable } from './ui/table.js';
import { BRIEFING, SORTIES, FIRE_SUPPORT, STRONGPOINTS, OBJECTIVES } from './map/level.js';
import { buildAsset } from './assets/index.js';
import { rnd } from './lib/geo.js';
import { WEAPONS } from './sim/weapons.js';

const INTRO_TIME = clockToSeconds('05:35');

export class Game {
  constructor(container) {
    this.container = container;
    this.renderer = new Renderer(container);
    this.rig = new CameraRig(this.renderer.camera, this.renderer.canvas);
    this.rig.setMode('beach');
    this.scene = this.renderer.scene;
    this.level = new Level(this.scene).build();
    // pull the entity-view and effects in after the scene exists
    this.effects = new Effects(this.scene);
    this.view = new EntityView({
      scene: this.scene, effects: this.effects, audio, level: this.level,
    });
    this.clock = new DDayClock(INTRO_TIME);
    this.battle = null;
    this.started = false;
    this.speed = 1;
    this.selectedUnit = null;
    this.hovered = null;
    this.briefing = BRIEFING;
    this.soundOn = false;
    this._lastT = 0;
    this._accFade = 0;
    this._endShown = false;
    this._assetsBuilt = {};

    this.hud = new HUD(this);
    this.hud.setIntro();
    this.codex = new Codex({
      grid: document.getElementById('codex-grid'),
      nav: document.getElementById('codex-nav'),
      detail: document.getElementById('codex-detail'),
      onPick: () => {},
    });
    this.table = new TacticalTable(this);

    this._buildAmbient();
    this._bindInput();
    this.clock.onEvent((type, data) => this._onClock(type, data));
    this._frameLoop();
    // expose the test surface
    window.__frontier = this;
  }

  // ------------------------------------------------------------------ boot
  async startFromIntro() {
    document.getElementById('modal-intro').classList.add('hidden');
    if (!this.soundOn) {
      try { await audio.init(); this.soundOn = true; } catch (e) { /* audio is optional */ }
    }
    this._startBattle();
    this.started = true;
    this.hud.hint('Landing craft are 1.6 km out. Click a squad to select it; right-click ground to move it.');
    audio.horn();
    this.rig.shake(0.35, 1.4);
  }

  _startBattle() {
    this.battle = new Battle({ clock: this.clock });
    this._wireBattle();
    // emplacement objects already exist in the level; bind them by proximity
    this._bindEmplacements();
    this.battle.emitEvent('brief', null, 'Force O is 55 minutes from the beach. Gunfire support is on call.');
  }

  _bindEmplacements() {
    // match sim emplacements to level strongpoint objects so hits can colour them
    for (const sp of this.level.strongpoints) {
      const e = this.battle.emplacements.find((x) => x.nestId === sp.sp.id
        && Math.abs(x.x - sp.gun.x) < 0.6 && Math.abs(x.z - sp.gun.z) < 0.6);
      if (e) sp.obj.userData.sim = e;
    }
  }

  _wireBattle() {
    const b = this.battle;
    b.on('event', (ev) => {
      if (['wave', 'exit-open', 'gap-cleared', 'counter-attack', 'craft-sunk', 'broach'].includes(ev.type)) {
        this._flash(ev.type, ev.text);
      }
    });
    b.on('fire', ({ src, target, kind }) => this._onFire(src, target, kind));
    b.on('blast', ({ src, target, weapon }) => this._onBlast(src, target, weapon));
    b.on('naval-strike', ({ weapon, target, shipName }) => this._onNaval(weapon, target, shipName));
    b.on('air-strike', ({ target, type, count, weapon }) => this._onAirStrike(target, type, count, weapon));
    b.on('exit-open', (o) => this._onExitOpen(o));
  }

  // ------------------------------------------------------------------ ambient
  _buildAmbient() {
    // a few pre-placed craft and wrecks ahead of the beach for scale
    this.ambientCraft = [];
    for (let i = 0; i < 14; i++) {
      const c = buildAsset('lcvp');
      c.position.set(rnd(-500, 420), 0.1, rnd(-1600, -260));
      c.rotation.y = Math.PI + rnd(-0.5, 0.5);
      this.scene.add(c);
      this.ambientCraft.push(c);
    }
    // anti-landing stakes and patrol wreckage already in the band; add a couple of
    // pre-sunk DD silhouettes on the tidal flat as a story beat
    for (let i = 0; i < 4; i++) {
      const wreck = buildAsset('m4a1-dd');
      const x = rnd(60, 260), z = rnd(-700, -420);
      wreck.position.set(x, 0.25, z);
      wreck.rotation.z = rnd(0.4, 0.9);
      wreck.rotation.y = rnd(0, 6.28);
      this.scene.add(wreck);
    }
  }

  // ------------------------------------------------------------------ events
  _onClock(type, e) {
    if (type === 'event' && this.battle) {
      this.battle.emitEvent('schedule', null, `${e.title} — ${e.text}`);
      this._toast(e);
      if (e.id === 'dd-launch') this._ddLaunch();
      if (e.id === 'dd-losses') this._ddSink();
      if (e.id === 'h-hour') { this.rig.shake(0.9, 2.2); this.hud.hint('H-Hour. The ramps are dropping.'); }
      if (e.id === 'followup') this._followup();
      if (e.id === 'counterattack') this._germanCounter();
    }
    // sorties: Battle._fireSupport() resolves their damage; this only flies the aircraft
    for (const s of SORTIES) {
      if (Math.abs(clockToSeconds(s.t) - this.clock.t) < 3 && !this._sortieDone?.has(s.id)) {
        this._sortieDone = this._sortieDone || new Set();
        this._sortieDone.add(s.id);
        this._flySortie(s);
      }
    }
    // naval barrage during the two windows
    if (this.clock.t > clockToSeconds('05:35') && this.clock.t < clockToSeconds('06:15')) this._navalBarrage(0.5);
    if (this.clock.t > clockToSeconds('09:20') && this.clock.t < clockToSeconds('09:48')) { this._navalBarrage(1.4); this.rig.shake(0.25, 0.4); }
    if (this.clock.t > clockToSeconds('09:50') && this.clock.t < clockToSeconds('17:00')) this._destroyerFire();
  }

  _toast(e) {
    let el = document.getElementById('toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      document.body.appendChild(el);
    }
    el.innerHTML = `<span class="toast-time">${e.t}</span><span class="toast-title">${e.title}</span>
      <p>${e.text}</p>`;
    el.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => el.classList.remove('show'), 11000);
  }

  _flash(kind, text) {
    let el = document.getElementById('alert');
    if (!el) {
      el = document.createElement('div');
      el.id = 'alert';
      document.body.appendChild(el);
    }
    el.innerHTML = `<b>${kind.replace('-', ' ')}</b> ${text}`;
    el.classList.add('show');
    clearTimeout(this._flashTimer);
    this._flashTimer = setTimeout(() => el.classList.remove('show'), 4500);
  }

  // ------------------------------------------------------------------ DD tanks
  _ddLaunch() {
    if (!this.battle) return;
    const eastXs = [70, 110, 150, 200];
    for (const x of eastXs) {
      const v = new Vehicle({
        x: x + rnd(-20, 20), z: -1900, variant: 'm4a1-dd', state: 'afloat',
        speed: 1.9, ddScreen: true, name: `741st DD (${x > 0 ? 'Easy Red' : 'Fox Green'})`,
        weaponId: 'm3gun', armour: 51, hp: 260, side: SIDE.US,
      });
      v.y = -0.2;
      this.battle.add(v);
      this.effects.splash(new THREE.Vector3(v.x, 0.2, v.z), 0.8);
    }
    // the 743rd carried their tanks all the way in
    for (const x of [-430, -350, -250, -120]) {
      const v = new Vehicle({
        x, z: -380, variant: 'm4a1-sherman', state: 'beached',
        speed: 3.2, name: '743rd Sherman', weaponId: 'm3gun', armour: 51, hp: 260, side: SIDE.US,
        route: [{ x: x + 8, z: 46 }, { x: x + 26, z: 96 }],
      });
      this.battle.add(v);
    }
    this._flash('DD launch', '29 DD Shermans of the 741st are in the water 6 000 yd out. The screens are failing.');
  }

  _ddSink() {
    if (!this.battle) return;
    let sunk = 0;
    for (const v of this.battle.vehicles) {
      if (v.variant === 'm4a1-dd' && v.state === 'afloat' && sunk < 4) {
        if (Math.random() < 0.85) {
          v.state = 'sunk'; v.alive = false; v.drowned = true; sunk++;
          this.effects.splash(new THREE.Vector3(v.x, 0.2, v.z), 1.8);
          this.effects.smoke.spawn({
            x: v.x, y: 0.6, z: v.z, vy: 1, life: 8, size: 1, size1: 4, color: 0x3a3a34, grav: 0.1, drag: 0.5,
          });
          this.battle.emitEvent('vehicle-loss', v, 'A DD Sherman founders. The crew gets out; the tank does not.');
        }
      }
    }
    this._flash('armour lost', 'Two DD tanks have swum ashore. The rest of the eastern armour is on the bottom.');
  }

  _followup() {
    if (!this.battle) return;
    this.battle.emitEvent('followup', null, '18th Infantry and follow-up waves are running in. The beach is still under fire.');
  }

  _germanCounter() {
    if (!this.battle) return;
    for (let i = 0; i < 3; i++) {
      const sq = new Squad({
        side: SIDE.DE, men: 30, x: 170 + i * 50, z: 660,
        name: 'GR 916', unit: 'GR 916', weaponId: 'mg42', profile: 0.7,
      });
      sq.state = 'advancing';
      sq.movingTo = { x: 190, z: 430 };
      sq.cover = 0.2;
      this.battle.add(sq);
    }
  }

  // ------------------------------------------------------------------ fire
  _onFire(src, target, kind) {
    // the sim can resolve hundreds of rounds a second; draw a representative sample
    this._fxBudget = (this._fxBudget ?? 0);
    if (this._fxBudget >= 26) return;
    this._fxBudget++;
    const from = new THREE.Vector3(src.x, (src.y ?? heightAt(src.x, src.z)) + (src.kind === 'squad' ? 1.2 : 1.5), src.z);
    const to = new THREE.Vector3(target.x, (target.y ?? heightAt(target.x, target.z)) + (target.kind === 'squad' ? 0.9 : 1.1), target.z);
    if (kind === 'mg' || kind === 'at' || kind === 'tank' || kind === 'auto') {
      this.effects.tracer(from, to, {
        count: kind === 'mg' ? 4 : 2,
        speed: kind === 'at' || kind === 'tank' ? 620 : 450,
        color: src.side === SIDE.DE ? 0xffc870 : 0xffe2a8,
      });
      this.effects.muzzle(from, src.side === SIDE.DE ? 0xffc060 : 0xffe0a0, kind === 'mg' ? 0.6 : 1.2);
      if (Math.random() < 0.55) this.effects.impact(to, { count: this.effectsHit(kind) });
    } else if (Math.random() < 0.3) {
      this.effects.muzzle(from, 0xffe0a0, 0.4);
    }
    const d = this.rig.target.distanceTo(from);
    if (kind === 'at' || kind === 'tank') audio.cannon(this._pan(src.x), d);
    else if (kind === 'mg') {
      if (src.side === SIDE.DE) audio.crabMG42(this._pan(src.x), d);
      else audio.machineGun(this._pan(src.x), d);
    } else if (Math.random() < 0.3) audio.rifle(this._pan(src.x), d);
    // camera shake when a tank gun fires nearby
    if ((kind === 'at' || kind === 'tank') && d < 120) this.rig.shake(0.16, 0.3);
  }

  effectsHit(kind) { return kind === 'mg' ? 4 : 8; }

  _onBlast(src, target, weapon) {
    if ((this._blastBudget = (this._blastBudget ?? 0) + 1) > 8) return;
    const p = new THREE.Vector3(target.x, (target.y ?? heightAt(target.x, target.z)) + 0.4, target.z);
    this.effects.explosion(p, { size: weapon.kind === 'artillery' ? 1.6 : 0.9 });
    const d = this.rig.target.distanceTo(p);
    audio.explosion(this._pan(p.x), d, weapon.kind === 'artillery' ? 1.2 : 0.7);
    if (d < 100) this.rig.shake(0.3, 0.45);
  }

  _onNaval(weapon, target, shipName) {
    const p = new THREE.Vector3(target.x, heightAt(target.x, target.z), target.z);
    this.effects.explosion(p, { size: 2.4 });
    for (let i = 0; i < 3; i++) {
      setTimeout(() => {
        const q = p.clone().add(new THREE.Vector3(rnd(-14, 14), 0, rnd(-14, 14)));
        q.y = heightAt(q.x, q.z);
        this.effects.explosion(q, { size: 1.1 });
        this._crater(q);
        audio.explosion(this._pan(q.x), this.rig.target.distanceTo(q), 1.5);
      }, 420 + i * 380);
    }
    this._flash('naval gunfire', `${shipName} engages: ${weapon.name}.`);
    this.rig.shake(0.25, 0.6);
  }

  _onAirStrike(target, type, count, weapon) {
    this._flash('air support', `${count} × ${type === 'p47' ? 'P-47' : 'B-26'} rolling in on the bluffs.`);
  }

  _navalBarrage(strength) {
    if (!this.battle) return;
    this.battle.navalActive = true;
    // ambient shellfire on the bluffs
    if (Math.random() < 0.12 * strength) {
      const sp = STRONGPOINTS[Math.floor(Math.random() * STRONGPOINTS.length)];
      const x = sp.x + rnd(-50, 50), z = sp.z + rnd(-20, 60);
      const p = new THREE.Vector3(x, heightAt(x, z), z);
      this.effects.explosion(p, { size: 1.1, color: 0xffb35a });
      this._crater(p, 0.6);
      audio.artillery(this._pan(x), this.rig.target.distanceTo(p));
      if (Math.random() < 0.5) this.rig.shake(0.1, 0.3);
    }
    // damage is resolved by Battle._fireSupport(); this method is the visual layer only
  }

  _destroyerFire() {
    // from 09:50 the destroyers close the beach: the sim resolves the hits, this is the show
    if (Math.random() > 0.03) return;
    if (!this.battle) return;
    const alive = this.battle.emplacements.filter((e) => e.alive && e.nestId);
    if (!alive.length) return;
    const e = alive[Math.floor(Math.random() * alive.length)];
    const p = new THREE.Vector3(e.x, e.y, e.z);
    this.effects.explosion(p, { size: 1.6 });
    this._crater(p, 0.7);
    audio.cannon(this._pan(e.x), this.rig.target.distanceTo(p));
  }

  _crater(p, scale = 1) {
    this._craterCount = (this._craterCount || 0) + 1;
    if (this._craterCount > 90) return;
    const c = buildAsset('crater');
    c.position.set(p.x, heightAt(p.x, p.z) + 0.02, p.z);
    c.scale.setScalar(scale * rnd(0.6, 1.3));
    c.rotation.y = rnd(0, 6.28);
    this.scene.add(c);
  }

  _flySortie(s) {
    if (!this.view) return;
    this.view.spawnAircraft({
      type: s.type, count: s.n, target: s.target,
      onRelease: (at) => {
        const impact = new THREE.Vector3(at.x + rnd(-60, 60), 0, at.z + s.drift);
        for (let i = 0; i < 4; i++) {
          const p = impact.clone().add(new THREE.Vector3(rnd(-70, 70), 0, rnd(-60, 60)));
          p.y = heightAt(p.x, p.z);
          this.effects.explosion(p, { size: s.type === 'b26' ? 2.1 : 1.4 });
          this._crater(p, s.type === 'b26' ? 1.5 : 1);
          audio.explosion(this._pan(p.x), this.rig.target.distanceTo(p), 1.6);
        }
        this.rig.shake(0.2, 0.5);
      },
    });
    this.battle.emitEvent('sortie', null, `${s.n} × ${s.type === 'b26' ? 'B-26 Marauder' : 'P-47 Thunderbolt'} — ${s.label}`);
  }

  // ------------------------------------------------------------------ exits
  _onExitOpen(o) {
    this._flash('EXIT OPEN', `${o.label} — ${o.unlocks} released.`);
    this.effects.dust(new THREE.Vector3(o.x, heightAt(o.x, o.z), o.z), 6, 16);
    this.rig.shake(0.12, 0.4);
    if (this.battle.objectives.filter((x) => x.open).length >= 5) {
      this.battle.emitEvent('victory', null, 'All five exits are open. Omaha Beach is in American hands.');
    }
  }

  // ------------------------------------------------------------------ input
  _bindInput() {
    const cv = this.renderer.canvas;
    this.ray = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    let downAt = null;

    cv.addEventListener('pointerdown', (e) => {
      downAt = { x: e.clientX, y: e.clientY, button: e.button };
    });
    cv.addEventListener('pointerup', (e) => {
      if (!downAt) return;
      const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y);
      if (moved > 5 || !this.battle) { downAt = null; return; }
      if (e.button === 2) {
        this._orderMove(e);
      } else if (e.button === 0) {
        this._clickSelect(e);
      }
      downAt = null;
    });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('pointermove', (e) => {
      if (!this.battle) return;
      this._hover(e);
    });
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space') { e.preventDefault(); this.togglePause(); }
      if (e.code === 'KeyT') this.openTable();
      if (e.code === 'KeyC') this.hud.openCodex();
      if (e.code === 'Escape') {
        this.hud.closeCodex();
        this.table.close();
        document.getElementById('modal-brief')?.classList.add('hidden');
      }
      if (e.code === 'Digit1') this.setSpeed(1);
      if (e.code === 'Digit2') this.setSpeed(2);
      if (e.code === 'Digit3') this.setSpeed(4);
      if (e.code === 'Digit4') this.setSpeed(8);
      if (e.code === 'Digit5') this.setSpeed(32);
      if (e.code === 'KeyF') this.rig.setMode(this.rig.mode === 'beach' ? 'command' : 'beach');
    });
  }

  _pickGround(e) {
    const r = this.renderer.canvas.getBoundingClientRect();
    this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.renderer.camera);
    const hit = this.ray.intersectObject(this.level.terrain, false);
    return hit[0]?.point || null;
  }

  _clickSelect(e) {
    const p = this._pickGround(e);
    if (!p) return;
    // nearest squad within 40 m
    let best = null, bd = 42;
    for (const s of this.battle.squads) {
      if (!s.alive || s.side !== SIDE.US) continue;
      const d = Math.hypot(s.x - p.x, s.z - p.z);
      if (d < bd) { bd = d; best = s; }
    }
    if (best) this.selectUnit(best.id);
    else {
      // maybe a nest
      let nest = null, nd = 30;
      for (const em of this.battle.emplacements) {
        const d = Math.hypot(em.x - p.x, em.z - p.z);
        if (d < nd) { nd = d; nest = em; }
      }
      if (nest) {
        this.selectedUnit = null;
        this.hud.hint(`${nest.nestId} — ${nest.label} · ${nest.armed ? 'armed' : 'unarmed'} · ${Math.round(nest.hp)} hp · ${nest.state}`);
        this.rig.focusOn(nest.x, nest.z);
        if (this.view) this.view.select(nest);
      } else {
        this.selectedUnit = null;
        this.hud.hint('Drag to orbit · right-click ground to move a selected squad');
      }
    }
  }

  _orderMove(e) {
    const sq = this.selectedUnit;
    if (!sq || !sq.alive) { this.hud.hint('Select a squad first.'); return; }
    const p = this._pickGround(e);
    if (!p) return;
    sq.movingTo = { x: p.x, z: p.z };
    sq.target = null;
    sq.state = 'advancing';
    sq.actionTimer = 0.4;
    this.effects.dust(new THREE.Vector3(p.x, heightAt(p.x, p.z), p.z), 2.4, 8);
    this.hud.hint(`${sq.unit} moving to ${sectorAt(p.x)}.`);
    audio.click();
  }

  _hover(e) {
    const p = this._pickGround(e);
    if (!p) { this.hud.setCursorLabel(null); return; }
    // nest labels are the most useful hover read-out
    let nest = null, nd = 34;
    for (const em of this.battle.emplacements) {
      if (!em.alive) continue;
      const d = Math.hypot(em.x - p.x, em.z - p.z);
      if (d < nd) { nd = d; nest = em; }
    }
    const label = nest ? `${nest.nestId} · ${nest.label} · ${Math.round(nest.hp)}hp`
      : `${sectorAt(p.x)} · ${Math.round(p.z)} m`;
    this.hud.setCursorLabel(label, e.clientX, e.clientY);
  }

  selectUnit(id) {
    this.selectedUnit = this.battle.squads.find((s) => s.id === id) || null;
    if (this.selectedUnit) {
      this.hud.hint(`${this.selectedUnit.unit || this.selectedUnit.name} — ${this.selectedUnit.men} men · ${this.selectedUnit.state} · morale ${Math.round(this.selectedUnit.morale * 100)}%`);
      this.rig.focusOn(this.selectedUnit.x, this.selectedUnit.z);
    }
  }

  order(kind) {
    if (!this.battle) return;
    const sq = this.selectedUnit;
    switch (kind) {
      case 'advance': {
        if (!sq) { this.hud.hint('Select a squad to advance.'); return; }
        const obj = this.battle.nearestObjective(sq.x, sq.z);
        sq.movingTo = obj ? { x: obj.x, z: obj.z - 22 } : { x: sq.x, z: sq.z + 40 };
        sq.state = 'advancing';
        sq.target = null;
        break;
      }
      case 'suppress': {
        if (!sq) { this.hud.hint('Select a squad to suppress.'); return; }
        const nest = this.battle.nearestEnemy(sq, 260);
        if (nest) { sq.target = nest; this.hud.hint(`${sq.unit} suppressing ${nest.nestId || nest.label}.`); }
        break;
      }
      case 'naval': {
        const p = sq ? { x: sq.x + 24, z: sq.z + 40 } : { x: 0, z: 100 };
        this.battle.callNavalStrike('naval5', p, 'USS Frankford');
        break;
      }
      case 'air': {
        const p = sq ? { x: sq.x + 30, z: sq.z + 120 } : { x: 120, z: 260 };
        const sortie = { type: 'p47', n: 3, target: p, drift: 30, weapon: 'bomb500', label: 'P-47s strafe the crest for you.' };
        this.battle.airStrike('bomb500', p, 3);
        this._flySortie(sortie);
        break;
      }
      case 'engineers':
        this.hud.hint('Engineers work their own lanes. Suppress the nests covering them.');
        break;
    }
  }

  // ------------------------------------------------------------------ camera helpers
  togglePause() {
    this.clock.paused = !this.clock.paused;
    const b = document.getElementById('btn-pause');
    if (b) b.textContent = this.clock.paused ? '▶' : '❚❚';
  }

  setSpeed(s) {
    this.speed = s;
    this.clock.setSpeed(s);
    document.querySelectorAll('#speed-group button').forEach((x) => {
      x.classList.toggle('active', Number(x.dataset.speed) === s);
    });
  }

  toggleSound() {
    this.soundOn = !this.soundOn;
    audio.setMute(!this.soundOn);
    return !this.soundOn;
  }

  openTable() { this.table.open(); }

  jumpTo(t) {
    this.clock.jumpTo(t);
    if (this.battle) {
      this.battle.t = t;
      this.battle.emitEvent('jump', null, `Time set to ${formatClock(t)}.`);
    }
    this.table.sync();
  }

  focusObjective(id) {
    const o = OBJECTIVES.find((x) => x.id === id);
    if (o) this.rig.focusOn(o.x, o.z);
  }

  // ------------------------------------------------------------------ frame
  _frameLoop() {
    const step = (ts) => {
      requestAnimationFrame(step);
      const dt = Math.min(0.05, this._lastT ? (ts - this._lastT) / 1000 : 0.016);
      this._lastT = ts;
      try {
        this._update(dt);
        this.renderer.render(dt);
      } catch (e) {
        console.error('[frame]', e);
        // never let one bad frame kill the renderer
      }
    };
    requestAnimationFrame(step);
  }

  _update(dt) {
    if (!this.started) {
      this.rig.orbitIdle(dt);
    } else {
      this.clock.update(dt);
      // per-frame budget for the effects layer: the sim resolves every round,
      // the renderer draws a representative sample of them
      this._fxBudget = 0;
      this._blastBudget = 0;
      this.battle.update(dt, this.speed);
      this.view.sync(this.battle, dt);
      this.view.updateAircraft(dt);
      // sync emplacement visuals by damage state
      this._syncEmplacements();
      // camera: follow the selected unit loosely
      if (this.selectedUnit && this.selectedUnit.alive) {
        // handled by focusOn on selection; no per-frame follow to keep free look
      }
    }
    this.effects.update(dt);
    // clock-driven sky and tide
    const sun = sunAt(this.clock.t);
    this.renderer.setSky(sun);
    this.renderer.beachFocus = this.rig.target;
    this.effects.smoke.mesh.material.opacity = 0.34 + 0.1 * (1 - sun.elevation);
    this.view.beachFocus.copy(this.rig.target);
    // HUD at 10 Hz
    this._hudAcc = (this._hudAcc || 0) + dt;
    if (this.started && this._hudAcc > 0.1) {
      this._hudAcc = 0;
      this.hud.update(this.battle, this.clock);
      this._checkEnd();
    }
  }

  _syncEmplacements() {
    for (const sp of this.level.strongpoints) {
      const e = sp.obj.userData.sim;
      if (!e) continue;
      if (!e.alive && !sp.destroyed) {
        sp.destroyed = true;
        sp.obj.traverse((o) => {
          if (o.isMesh && o.material && !o.userData.isWreck) {
            o.material = o.material.clone();
            o.material.color.multiplyScalar(0.4);
          }
        });
        this.effects.explosion(new THREE.Vector3(e.x, e.y + 1, e.z), { size: 1.6 });
        this.effects.smokeColumn(new THREE.Vector3(e.x, e.y, e.z), 12, 4);
        this._crater(new THREE.Vector3(e.x, e.y, e.z), 1.4);
      }
      // suppression shimmer: sway the muzzle a touch
      if (e.alive && e.suppression > 0.5) {
        sp.obj.rotation.z = Math.sin(performance.now() * 0.01) * 0.004;
      }
    }
  }

  _checkEnd() {
    if (!this.battle || this._endShown) return;
    const open = this.battle.objectives.filter((o) => o.open).length;
    const clockH = this.clock.t / 3600;
    if (open >= 5 || clockH >= 20) {
      this._endShown = true;
      this.clock.paused = true;
      const s = this.battle.stats;
      const victory = open >= 5;
      this.hud.showEnd({
        title: victory ? 'The beachhead holds' : 'Dusk, 6 June 1944',
        body: `
          <p class="lead">${open} of 5 exits open. ${s.usLanded} men landed; ${s.usCasualties} became casualties.</p>
          <div class="stat-grid">
            <div><b>${s.usCasualties}</b><span>US casualties</span></div>
            <div><b>${s.vehiclesLost}</b><span>vehicles lost</span></div>
            <div><b>${s.craftsLost}</b><span>craft lost</span></div>
            <div><b>${this.battle.gaps.filter((g) => g.cleared).length}/8</b><span>lanes cleared</span></div>
            <div><b>${Math.round(s.shellsFired)}</b><span>rounds fired</span></div>
            <div><b>${s.deCasualties}</b><span>German casualties</span></div>
          </div>
          <p class="hist">Historically: 2 400–3 000 US casualties on Omaha, ~1 000 dead. The 741st lost 27 of 32 DD tanks. WN-62 fell at 08:25; <i>Colleville draw was trafficable by mid-afternoon.</i></p>
          <p class="quote">"There are two kinds of people who are staying on this beach: those who are dead and those who are going to die. Now let's get the hell out of here." — Col. George A. Taylor, 16th Infantry</p>`,
      });
    }
  }

  _pan(x) { return Math.max(-1, Math.min(1, (x - this.rig.target.x) / 600)); }
}
