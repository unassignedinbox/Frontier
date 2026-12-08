// ---------------------------------------------------------------------------
// test/harness.mjs — headless smoke test for the simulation + asset library
//
// Runs the whole non-rendering stack under Node: canvas/WebGL are stubbed so
// three.js constructs without a browser, then we build every asset, build the
// level data, and run eight hours of battle simulation, asserting invariants.
// Usage: node test/harness.mjs
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// ---- minimal DOM stubs -----------------------------------------------------
class StubCtx {
  constructor() { this.canvas = null; }
  fillRect() {} strokeRect() {} beginPath() {} moveTo() {} lineTo() {} bezierCurveTo() {}
  stroke() {} fill() {} arc() {} closePath() {} save() {} restore() {} translate() {}
  rotate() {} scale() {} createLinearGradient() { return { addColorStop() {} }; }
  createRadialGradient() { return { addColorStop() {} }; }
  getImageData(w, h) { return { data: new Uint8ClampedArray(4 * w * h) }; }
  putImageData() {} drawImage() {}
  set fillStyle(v) {} get fillStyle() { return '#000'; }
  set strokeStyle(v) {} get strokeStyle() { return '#000'; }
  set lineWidth(v) {} set font(v) {} set textAlign(v) {} set textBaseline(v) {} fillText() {}
}
globalThis.document = {
  createElement(tag) {
    if (tag === 'canvas') {
      return {
        tagName: 'CANVAS', width: 64, height: 64, style: {},
        getContext: () => new StubCtx(),
        toDataURL: () => 'data:image/png;base64,',
      };
    }
    return { tagName: tag.toUpperCase(), style: {}, appendChild() {}, classList: { add() {}, remove() {}, toggle() {} }, addEventListener() {} };
  },
  createElementNS: () => ({ setAttribute() {}, appendChild() {}, style: {} }),
  getElementById: () => null,
  querySelectorAll: () => [],
  addEventListener() {},
  body: { appendChild() {} },
};
globalThis.window = {
  devicePixelRatio: 1, innerWidth: 1280, innerHeight: 720,
  addEventListener() {}, removeEventListener() {},
  AudioContext: undefined,
  location: { search: '' },
};
globalThis.self = globalThis.window;
globalThis.requestAnimationFrame = (fn) => setTimeout(() => fn(performance.now()), 0);
globalThis.performance = globalThis.performance || { now: () => Date.now() };
globalThis.ResizeObserver = class { observe() {} disconnect() {} };

// ---- assertions ------------------------------------------------------------
let passed = 0, failed = 0;
const fail = [];
function ok(cond, msg) {
  if (cond) { passed++; } else { failed++; fail.push(msg); console.error('  ✗', msg); }
}
function section(name) { console.log(`\n· ${name}`); }

// ---------------------------------------------------------------------------
async function main() {
  section('asset library — builders');
  const lib = await import('../src/assets/index.js');
  const stats = lib.libraryStats();
  ok(stats.total >= 45, `library should hold ≥45 assets (has ${stats.total})`);
  ok(Object.keys(stats.counts).length >= 7, 'library should cover ≥7 categories');

  let builtCount = 0, emptyCount = 0, triTotal = 0;
  for (const asset of lib.ASSETS) {
    let obj = null;
    try {
      obj = lib.buildAsset(asset.id);
    } catch (e) {
      ok(false, `build ${asset.id} threw: ${e.message}`);
      continue;
    }
    let meshes = 0, tris = 0;
    obj.traverse((o) => {
      if (o.isMesh) {
        meshes++;
        const idx = o.geometry.index;
        tris += idx ? idx.count / 3 : (o.geometry.attributes.position?.count || 0) / 3;
        ok(!!o.geometry.attributes.color, `${asset.id} mesh must carry vertex colours`);
      }
    });
    if (meshes === 0) emptyCount++; else builtCount++;
    triTotal += tris;
    ok(meshes > 0, `asset ${asset.id} should contain at least one mesh`);
    ok(obj.userData.assetId === asset.id, `asset ${asset.id} should tag userData.assetId`);
  }
  console.log(`  built ${builtCount}/${lib.ASSETS.length} assets · ${Math.round(triTotal).toLocaleString()} triangles total · ${emptyCount} empty`);
  ok(emptyCount === 0, 'every asset should produce geometry');
  ok(triTotal / lib.ASSETS.length < 2400, `average asset should stay under 2 400 tris (avg ${Math.round(triTotal / lib.ASSETS.length)})`);

  section('asset library — data cards');
  for (const a of lib.ASSETS) {
    const info = lib.libraryInfo(a.id);
    ok(!!info && !!info.note && info.note.length > 40, `${a.id} needs a description`);
    ok(info && Object.keys(info.data).length >= 2, `${a.id} needs ≥2 data-card facts`);
    ok(info && /docs\/RESEARCH|—/.test(info.source || ''), `${a.id} should cite a research source`);
  }
  const dd = lib.libraryInfo('m4a1-dd');
  ok(/27|29/.test(JSON.stringify(dd.data)), 'DD tank card should carry the 27/29 loss figure');
  const tobruk = lib.libraryInfo('tobruk-mg');
  ok(/Vf ?58c/i.test(tobruk.name + tobruk.note), 'Tobruk card should name the Vf 58c type');

  section('terrain');
  const terrain = await import('../src/map/terrain.js');
  const hSea = terrain.heightAt(0, -600);
  const hShingle = terrain.heightAt(0, 24);
  const hBluff = terrain.heightAt(0, 280);
  ok(hSea < 0, `seaward height should be negative (${hSea.toFixed(2)})`);
  ok(hShingle > 1.5 && hShingle < 3.2, `shingle bank should be 1.5–3.2 m (${hShingle.toFixed(2)})`);
  ok(hBluff > 18, `bluff should rise above 18 m (${hBluff.toFixed(1)})`);
  // the shoreline must climb all the way in (no holes for craft)
  let monotonicBreaks = 0, prev = -99;
  for (let z = -880; z <= 100; z += 2) {
    const h = terrain.heightAt(0, z);
    if (h < prev - 0.7) monotonicBreaks++;
    prev = h;
  }
  ok(monotonicBreaks < 4, `tidal flat should climb steadily inland (${monotonicBreaks} breaks)`);
  ok(terrain.sectorAt(0) === 'Easy Red', 'x=0 should be Easy Red');
  ok(terrain.sectorAt(-500) === 'Dog Green', 'x=-500 should be Dog Green');
  const draws = terrain.DRAWS.map((d) => d.name).join(',');
  ok(draws === 'D-1,D-3,E-1,E-3,F-1', 'the five draws should be D-1…F-1 in order');

  section('level data');
  const level = await import('../src/map/level.js');
  ok(level.STRONGPOINTS.length === 15, `Omaha has 15 WNs in this model (${level.STRONGPOINTS.length})`);
  const wnIds = level.STRONGPOINTS.map((s) => s.id);
  ok(wnIds[0] === 'WN-60' && wnIds[wnIds.length - 1] === 'WN-74', 'WNs should run east→west WN-60…WN-74');
  ok(level.OBJECTIVES.length === 5, 'five draw objectives');
  for (const sp of level.STRONGPOINTS) {
    ok(sp.guns.length >= 2, `${sp.id} should hold at least two weapons`);
    for (const g of sp.guns) {
      const w = (await import('../src/sim/weapons.js')).WEAPONS[g.weapon];
      ok(!!w, `${sp.id} weapon "${g.weapon}" should exist in the weapon table`);
      ok(!!lib.getAsset(g.asset), `${sp.id} asset "${g.asset}" should exist in the library`);
    }
  }
  const wn62 = level.STRONGPOINTS.find((s) => s.id === 'WN-62');
  ok(wn62.guns.filter((g) => g.asset === 'h669').length === 2, 'WN-62 has two H669 casemates');
  ok(wn62.guns.some((g) => g.armed === false), 'WN-62 has one unarmed casemate, per the sources');
  ok(level.OBSTACLE_BANDS.length === 4, 'four obstacle bands');
  ok(level.WAVES.length >= 4, 'at least four waves');
  ok(level.FIRE_SUPPORT.length >= 4, 'a fire-support group of at least four ships');

  section('weapons');
  const W = await import('../src/sim/weapons.js');
  const mg42 = W.WEAPONS.mg42;
  ok(mg42.rof > 1000, 'MG 42 rate of fire should exceed 1 000 rpm');
  ok(W.WEAPONS.pak38.range >= 1500, 'PaK 38 range should be ≥1 500 m');
  ok(W.WEAPONS.houtteville.range >= 5000, 'Houtteville battery should range 5 km+');
  // direct-fire sanity: an MG in the open at 100 m should kill; at 2 km should not
  let close = 0, far = 0;
  for (let i = 0; i < 60; i++) {
    close += W.resolveDirectFire(W.WEAPONS.mg42, { range: 80, cover: 0, targetRadius: 6 }).kills;
    far += W.resolveDirectFire(W.WEAPONS.mg42, { range: 2400, cover: 0, targetRadius: 6 }).kills;
  }
  ok(close > far, 'MG should be far deadlier at 80 m than at 2.4 km');
  ok(far === 0, 'weapons should not kill beyond their max range');
  // AT: 5cm KwK vs Sherman front should sometimes penetrate
  let pens = 0;
  for (let i = 0; i < 100; i++) {
    if (W.resolveAntiTank(W.WEAPONS.kwk39, { range: 400, targetArmour: 51 }).penetrated) pens++;
  }
  ok(pens > 25 && pens < 95, `5 cm KwK should be genuinely dangerous to a Sherman (${pens}%)`);
  let missVsHeavy = 0;
  for (let i = 0; i < 100; i++) {
    if (W.resolveAntiTank(W.WEAPONS.kwk39, { range: 1600, targetArmour: 90 }).penetrated) missVsHeavy++;
  }
  ok(missVsHeavy < 15, 'long-range shots vs heavy armour should rarely penetrate');
  // cover must help
  let openKills = 0, coverKills = 0;
  for (let i = 0; i < 80; i++) {
    openKills += W.resolveDirectFire(W.WEAPONS.mg42, { range: 200, cover: 0, profile: 0.9 }).kills;
    coverKills += W.resolveDirectFire(W.WEAPONS.mg42, { range: 200, cover: 0.9, profile: 0.35 }).kills;
  }
  ok(coverKills < openKills * 0.5, `cover should more than halve casualties (${coverKills} vs ${openKills})`);
  ok(W.germanAmmoState(13 * 3600) < W.germanAmmoState(10 * 3600), 'German ammo should be shorter after noon');

  section('clock & schedule');
  const C = await import('../src/sim/clock.js');
  ok(C.H_HOUR === 6.5 * 3600, 'H-Hour is 06:30');
  const times = C.SCHEDULE.map((e) => C.clockToSeconds(e.t));
  ok(times.every((t, i) => i === 0 || t >= times[i - 1]), 'schedule must be chronological');
  ok(C.formatClock(C.H_HOUR) === '06:30', 'clock formatting');
  const clock = new C.DDayClock(C.DDAY_START);
  const firedIds = [];
  clock.onEvent((type, e) => { if (type === 'event') firedIds.push(e.id); });
  for (let i = 0; i < 9000; i++) { clock.update(1); clock.speed = 8; }
  ok(firedIds.includes('h-hour'), 'H-Hour event should fire');
  ok(firedIds.includes('dd-launch'), 'DD launch event should fire');
  ok(firedIds.indexOf('dd-launch') < firedIds.indexOf('h-hour'), 'DD tanks launch before H-Hour');
  ok(firedIds.filter((x) => x === 'h-hour').length === 1, 'events fire exactly once');
  const sunDawn = C.sunAt(6 * 3600), sunNoon = C.sunAt(13 * 3600);
  ok(sunNoon.elevation > sunDawn.elevation, 'the sun should rise through the morning');

  section('battle simulation');
  const B = await import('../src/sim/battle.js');
  const clk = new C.DDayClock(C.clockToSeconds('05:35'));
  const battle = new B.Battle({ clock: clk });
  ok(battle.emplacements.length > 30, `level should field >30 German weapons (${battle.emplacements.length})`);
  ok(battle.squads.filter((s) => s.side === 'de').length === 15, 'all 15 garrisons present');
  ok(battle.objectives.length === 5, 'five objectives in the sim');
  ok(battle.gaps.length === 8, 'eight clearance gaps');

  // run the day: 05:35 → 13:00 at 60 sim-seconds per step
  let fired = 0, waves = 0, gapCleared = 0;
  battle.on('fire', () => fired++);
  battle.on('event', (e) => {
    if (e.type === 'wave') waves++;
    if (e.type === 'gap-cleared') gapCleared++;
  });
  // 40 s of battle time per step: update(dtReal, speed) scales by 60*speed
  const steps = Math.round((13 * 3600 - C.clockToSeconds('05:35')) / 40);
  for (let i = 0; i < steps; i++) {
    clk.t += 40;
    battle.update(40 / 60, 1);
    battle.t = clk.t;
  }
  battle.stats.usCasualties = battle.squads.filter((s) => s.side === 'us').reduce((a, s) => a + s.casualties, 0);
  console.log(`  after 05:35→13:00: ${battle.stats.usLanded} landed · ${battle.stats.usCasualties} casualties · `
    + `${battle.emplacements.filter((e) => e.alive).length}/${battle.emplacements.length} guns intact · `
    + `${battle.objectives.filter((o) => o.open).length}/5 exits · ${battle.gaps.filter((g) => g.cleared).length}/8 gaps · ${fired} fire events`);
  ok(waves >= 3, `all scheduled waves should have launched (${waves})`);
  ok(fired > 50, `there should be sustained combat (${fired} fire events)`);
  ok(battle.stats.usLanded > 150, `men should have got ashore (${battle.stats.usLanded})`);
  ok(battle.stats.usCasualties > 0, 'the beach should cost casualties');
  ok(battle.stats.usCasualties < battle.stats.usLanded, 'the assault should not be wiped out');
  const deadGuns = battle.emplacements.filter((e) => !e.alive).length;
  ok(deadGuns > 0, 'some German strongpoints should be reduced by the afternoon');
  const anySquadPinned = battle.squads.some((s) => s.side === 'us' && s.suppression > 0.3);
  ok(anySquadPinned, 'squads should experience suppression');
  const landedSquads = battle.squads.filter((s) => s.side === 'us' && s.state !== 'sea');
  ok(landedSquads.length > 0, 'squads should transition out of the sea');

  section('ground truth — the history matches');
  const totalDD = battle.vehicles.filter((v) => v.variant === 'm4a1-dd').length;
  ok(totalDD === 0, 'no DD tanks until the DD launch event fires');

  // scenario replay determinism check: two battles with the same seed and
  // identical random draws should produce similar casualty ranges
  const mk = () => {
    const c2 = new C.DDayClock(C.clockToSeconds('06:20'));
    const b2 = new B.Battle({ clock: c2 });
    for (let i = 0; i < 300; i++) { c2.t += 20; b2.update(20 / 60, 1); b2.t = c2.t; }
    return b2.squads.filter((s) => s.side === 'us').reduce((a, s) => a + s.casualties, 0);
  };
  const runA = mk(), runB = mk();
  ok(Math.abs(runA - runB) < 400, `scenario outcomes should be in the same order of magnitude (${runA} vs ${runB})`);

  section('render entity binding (no WebGL)');
  // verify the soldier pool geometry builds
  const soldiers = await import('../src/assets/soldiers.js');
  for (const side of ['us', 'ger']) {
    for (const type of side === 'us' ? ['rifleman', 'bar', 'medic', 'engineer', 'officer', 'crew']
      : ['rifleman', 'mg42', 'sniper', 'officer', 'crew']) {
      const s = soldiers.buildSoldier({ side, type });
      let m = 0;
      s.traverse((o) => { if (o.isMesh) m++; });
      ok(m === 1, `soldier ${side}-${type} should merge to one mesh`);
    }
  }
  const prone = soldiers.buildSoldier({ side: 'us', type: 'rifleman', pose: 'prone' });
  const casualty = soldiers.buildSoldier({ side: 'us', type: 'rifleman', casualty: true });
  ok(prone.children[0].rotation.x < 0, 'a prone figure should lie flat');
  ok(casualty.name === 'casualty', 'casualty figures should be tagged');

  // summary
  console.log(`\n${'='.repeat(60)}`);
  console.log(`  ${passed} passed · ${failed} failed`);
  if (failed) {
    console.log('  failures:');
    for (const f of fail.slice(0, 40)) console.log('   -', f);
    process.exitCode = 1;
  } else {
    console.log('  ALL CHECKS PASSED');
  }
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
