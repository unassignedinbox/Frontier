// Headless balance + stability test. Run: node tools/simtest.mjs
import { Sim } from '../src3d/sim.js';
import { terrainHeight, terrainSlope, DRAWS } from '../src3d/terrain.js';

const seed = Number(process.argv[2] || 1944);
const sim = new Sim(seed);
console.log('seed', seed);
// --- initial assault force
sim.addTank('dd', -230, -150, { swim: true });
sim.addTank('dd', -20, -165, { swim: true });
sim.addTank('dd', 200, -140, { swim: true });
sim.addTank('sherman', -40, 30);
sim.addTank('crab', 10, 34);
sim.addTank('rhino', 60, 28);
sim.addTank('crocodile', 100, 32);

// --- very small "player" that plays reasonably well, used only for tuning
const bot = {
  lastAir: { p47: -999, spitfire: -999, typhoon: -999, b17: -999 },
  lastOrder: new Map(),
  update() {
    const tanks = sim.aliveTanks();
    for (const u of tanks) {
      const last = this.lastOrder.get(u.id) || -999;
      const needsOrder = !u.order || (u.order.type === 'move' && Math.hypot(u.order.x - u.x, u.order.z - u.z) < 12) || sim.t - last > 12;
      if (!needsOrder) continue;
      this.lastOrder.set(u.id, sim.t);
      let best = null, bd = Infinity;
      for (const e of sim.enemies) {
        if (!e.alive || e.kind !== 'wn') continue;
        const d = Math.abs(e.x - u.x) + Math.abs(e.z - u.z) * 0.3;
        if (d < bd) { bd = d; best = e; }
      }
      if (!best) { sim.orderMove(u.id, u.x, 400); continue; }
      const obj = sim.objectives.find((o) => o.id === best.objective);
      // approach through the draw, then climb to the nest
      const stage = u.z < 250 ? 0 : u.z < 340 ? 1 : 2;
      if (stage === 0) sim.orderMove(u.id, obj.x, 260);
      else if (stage === 1) sim.orderMove(u.id, obj.x, 350);
      else sim.orderMove(u.id, best.x, best.z);
    }
    // air support
    const wn = sim.enemies.find((e) => e.alive && e.kind === 'wn');
    if (wn) {
      for (const k of ['p47', 'typhoon', 'spitfire']) {
        if (sim.t - this.lastAir[k] > sim.airCooldown[k] + 1 && sim.airCooldown[k] <= 0) {
          sim.callAir(k, wn.x, wn.z); this.lastAir[k] = sim.t;
        }
      }
    }
  },
};

// sanity checks on the heightfield
console.log('--- terrain ---');
for (const z of [-300, -100, 0, 100, 196, 250, 300, 330, 400, 500]) {
  console.log(`z=${String(z).padStart(5)}  h=${terrainHeight(0, z).toFixed(1).padStart(6)}  slope=${terrainSlope(0, z).toFixed(2)}  | draw h=${terrainHeight(215, z).toFixed(1).padStart(6)} slope=${terrainSlope(215, z).toFixed(2)}`);
}
console.log('--- battle ---');

let ticks = 0;
const dt = 1 / 30;
const events = {};
while (!sim.outcome && sim.t < 330 * 60) {
  bot.update();
  sim.update(dt);
  for (const e of sim.events) events[e.type] = (events[e.type] || 0) + 1;
  sim.events.length = 0;
  ticks++;
  if (ticks % (30 * 60) === 0) {
    const mins = sim.t / 60;
    console.log(`t+${mins.toFixed(0)}min  tanks=${sim.aliveTanks().length}  wn=${sim.objectives.filter((o) => !o.destroyed).length}  inland=${sim.inland}  kills=${sim.stats.kills}  losses=${sim.stats.losses}  mines=${sim.stats.minesCleared}`);
  }
}

console.log('--- result ---');
console.log('outcome:', JSON.stringify(sim.outcome));
console.log('sim time:', (sim.t / 60).toFixed(1), 'sim minutes');
console.log('stats:', JSON.stringify(sim.stats));
console.log('events:', JSON.stringify(events));
console.log('tanks:', sim.units.map((u) => `${u.short}:${u.alive ? u.hp.toFixed(0) : 'X'}@${u.x.toFixed(0)},${u.z.toFixed(0)}`).join(' '));
console.log('objectives:', sim.objectives.map((o) => `${o.id}:${o.destroyed ? 'open' : 'held'}`).join(' '));
const bad = sim.units.some((u) => !Number.isFinite(u.x) || !Number.isFinite(u.z) || !Number.isFinite(u.hp));
console.log('NaN check:', bad ? 'FAIL' : 'ok');
process.exit(bad ? 1 : 0);
