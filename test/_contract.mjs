// Static contract audit: every battle/sim API game.js touches must exist.
import fs from 'node:fs';
import * as THREE from 'three';
globalThis.document = { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => ({}) }), style: {} }) };
globalThis.window = { devicePixelRatio: 1, addEventListener() {} };
const B = await import('../src/sim/battle.js');
const battle = new B.Battle({ clock: { t: 22000 } });

const src = fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
const methods = new Set();
for (const m of src.matchAll(/this\.battle\.([A-Za-z_$][\w$]*)\s*\(/g)) methods.add(m[1]);
const props = new Set();
for (const m of src.matchAll(/this\.battle\.([A-Za-z_$][\w$]*)(?![\w$(])/g)) props.add(m[1]);

let bad = 0;
for (const name of methods) {
  if (typeof battle[name] !== 'function') { console.log(`✗ missing METHOD battle.${name}()`); bad++; }
}
for (const name of props) {
  if (methods.has(name)) continue;
  if (!(name in battle)) { console.log(`✗ missing PROPERTY battle.${name}`); bad++; }
}
// entity surface used by view/HUD
const e = battle.emplacements[0], s = battle.squads[0];
for (const k of ['alive','hp','x','z','y','nestId','label','armed','state','exposure','cover','men','strength','morale','suppression','unit','name','movingTo','progress','cleared','open','unlocks','guardedBy','id'])
  if (!(k in e) && !(k in s) && !(k in battle.gaps[0]) && !(k in battle.objectives[0])) { console.log(`✗ entity field missing: ${k}`); bad++; }
// stats keys HUD reads
for (const k of ['usLanded','usCasualties','vehiclesLost','craftsLost','exitsOpen','navalRounds'])
  if (!(k in battle.stats)) { console.log(`✗ stats.${k} missing`); bad++; }
// exported names game.js imports
for (const n of ['Battle','SIDE','Squad','Vehicle']) if (!(n in B)) { console.log(`✗ export ${n} missing`); bad++; }
console.log(bad ? `\n${bad} contract break(s)` : '✓ game.js ⇄ battle.js contract holds');
function b0(){} 
process.exitCode = bad ? 1 : 0;
