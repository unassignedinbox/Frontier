// ---------------------------------------------------------------------------
// assets/index.js — ASSET LIBRARY registry
//
// A single catalogue of every model, its real-world data card and the source
// reference in docs/RESEARCH.md. This is what powers:
//   • the codex screen (the library view inside the game)
//   • `window.Frontier.library.list()` / `.info(id)` / `.build(id)`
//   • the level builder, which refers to assets by id
//
// Units: metres, kilograms, km/h, rounds/minute, millimetres of armour.
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { PAL } from '../lib/palette.js';
import { Kit, warMaterial } from '../lib/geo.js';
import { buildSherman, buildStuart, buildPanzerIV, buildR35, buildHalftrack } from './vehicles.js';
import {
  buildR667, buildH669, buildH667, buildTobrukMG, buildTobrukMortar, buildPanzerstellung,
  buildShelter, buildObservationPost, buildPakEmplacement, buildFlak38, buildTwinMG,
  buildMortarPit, buildFlamethrower, seawallSection,
} from './fortifications.js';
import {
  buildHedgehog, buildBelgianGate, buildLogRamp, buildMinedPost, buildConcertina,
  buildFougasse, buildATDitch, buildMineCluster, buildBuriedTeller, buildSMine,
  buildStockMine, buildTellerMine, buildDragonTeeth,
} from './obstacles.js';
import {
  buildLCVP, buildLCT, buildLST, buildDUKW, buildDestroyer, buildBattleship, buildP47, buildB26,
} from './naval_air.js';
import { buildSoldier } from './soldiers.js';
import { SURFACE_BUILDERS } from './surfaces.js';

export const CATEGORIES = [
  { id: 'tank', label: 'Armour', blurb: 'The tanks that had to get off the sand.' },
  { id: 'landing', label: 'Landing craft', blurb: 'Higgins boats and the ships that carried them.' },
  { id: 'air', label: 'Aircraft', blurb: 'Ninth Air Force and the fighter-bomber umbrella.' },
  { id: 'fortification', label: 'Fortifications', blurb: 'Regelbau casemates, Tobruks, field guns.' },
  { id: 'obstacle', label: 'Obstacles & mines', blurb: 'Four bands of steel and explosive.' },
  { id: 'infantry', label: 'Infantry', blurb: 'The men on the sand.' },
  { id: 'scene', label: 'Ground & scenery', blurb: 'Terrain dressing for the level.' },
];

/**
 * @typedef {object} AssetDef
 * @property {string} id
 * @property {string} name
 * @property {string} category
 * @property {() => THREE.Group|THREE.Mesh} build
 * @property {object} data   real-world data card (shown in codex)
 * @property {string} note   1–2 sentence description
 * @property {string} source section of docs/RESEARCH.md
 */

/** @type {AssetDef[]} */
export const ASSETS = [
  // ---------------------------------------------------------------- ARMOUR
  {
    id: 'm4a1-sherman', name: 'M4A1 Sherman', category: 'tank', scale: 1,
    build: () => buildSherman({ variant: 'm4a1' }),
    note: 'The workhorse of the American armoured force. Cast hull, 75 mm M3 gun. On Omaha the Shermans were supposed to land minutes before the infantry.',
    data: { Length: '5.88 m', Width: '2.62 m', Height: '2.74 m', Mass: '30.3 t', Crew: '5',
      Armament: '75 mm M3; 2 × .30 cal; .50 cal AA', 'Hull armour': '51 mm', 'Turret armour': '76 mm',
      Speed: '38 km/h road, 12 km/h soft sand', Unit: '741st / 743rd Tank Bn (Omaha)' },
    source: 'docs/RESEARCH.md §7',
  },
  {
    id: 'm4a1-dd', name: 'Sherman DD (Duplex Drive)', category: 'tank', scale: 1,
    build: () => buildSherman({ variant: 'dd' }),
    note: 'A Sherman wrapped in a canvas flotation screen and driven by two propellers. Planned launch range 6 000 yd at Omaha — 27 of 29 launched sank.',
    data: { Length: '6.3 m (screen up)', Width: '3.0 m', Mass: '30.3 t', Screen: 'Canvas on inflatable struts, ~1 m freeboard',
      'Water speed': '4 kn (7.4 km/h)', Limit: 'Force 3 sea state', Launched: '741st Bn: 29 → 2 swam ashore',
      Contrast: 'Utah: 27 of 28 landed, launched ~1 000 yd out' },
    source: 'docs/RESEARCH.md §7',
  },
  {
    id: 'm4a1-dozer', name: 'Sherman dozer', category: 'tank', scale: 1,
    build: () => buildSherman({ variant: 'dozer' }),
    note: 'A Sherman with a hydraulic blade, sent to clear lanes and bulldoze exits. Several were lost in the surf before ever touching the shingle.',
    data: { Blade: '3.1 m, hydraulic', Role: 'Beach clearance, exit breaching', Unit: '741st Tank Bn (platoon)' },
    source: 'docs/RESEARCH.md §7',
  },
  {
    id: 'm4a1-wading', name: 'Sherman (deep wading)', category: 'tank', scale: 1,
    build: () => buildSherman({ variant: 'wading' }),
    note: 'Fitted with raised air intakes and an exhaust stack so it could be driven off an LCT into chest-deep water.',
    data: { Fording: '≈2.4 m', Kit: 'Air intake trunk, exhaust stack, waterproofing', Unit: 'A/741st Tank Bn' },
    source: 'docs/RESEARCH.md §7',
  },
  {
    id: 'm5a1-stuart', name: 'M5A1 Stuart', category: 'tank', scale: 1,
    build: () => buildStuart({}),
    note: 'Light tank used on the follow-up waves and for beach traffic control.',
    data: { Length: '4.42 m', Mass: '15.2 t', Crew: '4', Armament: '37 mm M6; .30 cal', Armour: '38 mm', Speed: '58 km/h' },
    source: 'docs/RESEARCH.md §7',
  },
  {
    id: 'panzer-iv-h', name: 'Panzerkampfwagen IV Ausf. H', category: 'tank', scale: 1,
    build: () => buildPanzerIV(),
    note: 'The German reserve armour in the Cotentin. Not present on the beach on D-Day — a threat marker for the counter-attack.',
    data: { Length: '7.0 m (with gun)', Mass: '25 t', Crew: '5', Armament: '75 mm KwK 40 L/48', Armour: '80 mm hull, 50 mm turret', Speed: '38 km/h' },
    source: 'docs/RESEARCH.md §10',
  },
  {
    id: 'renault-r35', name: 'Renault R35', category: 'tank', scale: 1,
    build: () => buildR35(),
    note: 'Captured French light tank, widely used by occupation troops. Its APX turret was also bolted into Tobruk pits as a static strongpoint.',
    data: { Length: '4.0 m', Mass: '10.6 t', Crew: '2', Armament: '37 mm SA18; 7.5 mm MG', Armour: '40 mm', 'Turrets reused': '6 tank-turret Tobruks on Omaha' },
    source: 'docs/RESEARCH.md §2',
  },
  {
    id: 'sd-kfz-251', name: 'Sd.Kfz. 251 half-track', category: 'tank', scale: 1,
    build: () => buildHalftrack(),
    note: 'German armoured personnel carrier. Would carry the grenadier counter-attack to the bluffs if reserves were released.',
    data: { Crew: '3 + 10', Armament: '1–2 × MG 42', Armour: '8–15 mm' },
    source: 'docs/RESEARCH.md §10',
  },
  // -------------------------------------------------------------- LANDING
  {
    id: 'lcvp', name: 'LCVP (Higgins boat)', category: 'landing', scale: 1,
    build: () => buildLCVP({ troops: true }),
    note: 'The boat that won the war, in Eisenhower\'s phrase. Thirty men packed into a plywood box with a steel ramp and a coxswain who took a guess at the beach.',
    data: { Length: '10.9 m', Beam: '3.3 m', Load: '36 troops or 1 jeep + 12', Speed: '9 kn', Draft: '0.8 m (forward)',
      Armament: '2 × .30 cal', Built: '23 000+', Ramp: 'Steel bow ramp, cable-operated' },
    source: 'docs/RESEARCH.md §8',
  },
  {
    id: 'lct-mk5', name: 'LCT Mk V', category: 'landing', scale: 1,
    build: () => buildLCT({ tanks: 4 }),
    note: 'Tank landing craft. Sixteen of them carried the 64 DD Shermans of the first wave; the decision to drop or carry the screens was made on their decks.',
    data: { Length: '36 m', Beam: '9.8 m', Load: '4–6 tanks', Speed: '8 kn', Complement: '~13 crew', Omaha: '16 LCTs, 64 DD tanks' },
    source: 'docs/RESEARCH.md §7–8',
  },
  {
    id: 'lst', name: 'LST (Landing Ship, Tank)', category: 'landing', scale: 1,
    build: () => buildLST(),
    note: 'The follow-up heavyweight: 20 tanks or a whole road column. The beach exits were useless without them, and they were useless until the exits were open.',
    data: { Length: '100 m', Beam: '15.6 m', Load: '20 tanks or 1 000 t', Speed: '11 kn', Draft: '1.2 m forward' },
    source: 'docs/RESEARCH.md §8',
  },
  {
    id: 'dukw', name: 'DUKW amphibious truck', category: 'landing', scale: 1,
    build: () => buildDUKW({ withGun: false }),
    note: 'The "Duck" carried the 105 mm howitzers from ship to shore. Getting artillery ashore mattered more than getting more men ashore.',
    data: { Length: '8.3 m', Load: '2.5 t or 25 men', Speed: '80 km/h road, 5.5 kn water', Role: 'Artillery & supply ferry' },
    source: 'docs/RESEARCH.md §8',
  },
  {
    id: 'fletcher-destroyer', name: 'Fletcher-class destroyer', category: 'landing', scale: 1,
    build: () => buildDestroyer(),
    note: 'The most useful fire support on D-Day. From 09:50 destroyers closed to ~1 000 yd to shoot bunkers point-blank over open sights.',
    data: { Length: '114 m', Beam: '12 m', Armament: '5 × 5"/38; 10 × 21" torpedo; 40 mm', Speed: '36 kn', Role: 'Close fire support, Omaha' },
    source: 'docs/RESEARCH.md §8',
  },
  {
    id: 'uss-texas', name: 'USS Texas (BB-35)', category: 'landing', scale: 1,
    build: () => buildBattleship(),
    note: 'The old battleship closed to ~3 000 yd and shelled WN-71 and the Colleville battery with her 14-inch guns.',
    data: { Length: '175 m', Beam: '29 m', Armament: '10 × 14"/45; 6 × 5"/51', Launched: '1912', Role: 'Bombardment group flagship, Omaha' },
    source: 'docs/RESEARCH.md §8',
  },
  // ------------------------------------------------------------------ AIR
  {
    id: 'p47d', name: 'P-47D Thunderbolt', category: 'air', scale: 1,
    build: () => buildP47(),
    note: 'The fighter-bomber umbrella. Three squadrons were over the beaches at all times; smoke and low cloud kept them from doing much to the bunkers.',
    data: { Length: '11.1 m', Span: '12.4 m', Armament: '8 × .50 cal; 2 × 500 lb bombs', Speed: '686 km/h',
      Markings: 'Invasion stripes, 5–6 June 1944', Role: 'Air cover + armed recce' },
    source: 'docs/RESEARCH.md §9',
  },
  {
    id: 'b26', name: 'B-26 Marauder', category: 'air', scale: 1,
    build: () => buildB26(),
    note: 'Ninth Air Force medium bomber. On Omaha the bombs went long — an intentional safety margin for the fleet — so most strongpoints survived intact.',
    data: { Length: '17.8 m', Span: '21.6 m', Armament: '11 × .50 cal; 4 000 lb bombs', Speed: '460 km/h',
      Units: '97th–391st Bomb Groups (9th AF)', Result: 'Beach bombing largely missed the defences' },
    source: 'docs/RESEARCH.md §9',
  },
  // --------------------------------------------------------- FORTIFICATION
  {
    id: 'r667', name: 'Regelbau R667 casemate', category: 'fortification', scale: 1,
    build: () => buildR667({}),
    note: 'Kleinstschartenstand — the smallest standard gun casemate, built for a 5 cm KwK firing enfilade along the beach. 550+ built; virtually immune to naval gunfire.',
    data: { Footprint: '6.8 × 6.4 m', Walls: '1.5 m concrete', Concrete: '165 m³', Gun: '5 cm KwK 39 L/60', Embrasure: 'Narrow slit, enfilade', 'Infantry assault': 'Had to be taken by close combat' },
    source: 'docs/RESEARCH.md §2.2',
  },
  {
    id: 'h669', name: 'Regelbau H669 casemate', category: 'fortification', scale: 1,
    build: () => buildH669({ armed: true }),
    variant: 'unarmed',
    buildVariant: () => buildH669({ armed: false }),
    note: 'Field-gun casemate for a 7.5 cm gun, with a wide 60° embrasure so it could sweep the beach. Two stood at WN-62; on D-Day only one was armed.',
    data: { Footprint: '8.6 × 7.4 m', Walls: '2.1 m concrete', Gun: '7.5 cm field gun (Belgian), pedestal', Embrasure: '60°', Omaha: '2 at WN-62, one armed' },
    source: 'docs/RESEARCH.md §2.1–2.2',
  },
  {
    id: 'h667', name: 'Regelbau H667 casemate', category: 'fortification', scale: 1,
    build: () => buildH667({ armed: true }),
    note: 'The wide "garage" casemate. Category-B walls (2 m) that shrugged off battleship shells, an armoured rear door, and one very frank firing slit.',
    data: { Footprint: '9.6 × 7.0 m', Walls: '2.0 m concrete', Gun: '5 cm KwK or 7.5 cm', Embrasure: 'Wide, ~60°', Construction: '~380 m³ concrete, 17 t rebar' },
    source: 'docs/RESEARCH.md §2.2',
  },
  {
    id: 'tobruk-mg', name: 'Vf58c Tobruk (MG)', category: 'fortification', scale: 1,
    build: () => buildTobrukMG({ armed: true }),
    variant: 'empty',
    buildVariant: () => buildTobrukMG({ armed: false }),
    note: 'A concrete ring flush with the ground, one MG team inside. Cheap, fast to build, and almost invisible until it fires.',
    data: { Diameter: '3.1 m', Walls: '≤1.5 m (Class Bl)', Armament: 'MG 34 / MG 42 on ring mount', Shelter: 'Crew niche at the rear' },
    source: 'docs/RESEARCH.md §2.2',
  },
  {
    id: 'tobruk-mortar', name: 'Vf61a Tobruk (5 cm mortar)', category: 'fortification', scale: 1,
    build: () => buildTobrukMortar({ armed: true }),
    note: 'Ringstand with a central concrete platform for the captured French 5 cm fortress mortar. Designed to drop bombs into dead ground the guns could not reach.',
    data: { Armament: '5 cm Festungsgranatwerfer 210(f)', Role: 'Close indirect fire on the beach', Crew: '2' },
    source: 'docs/RESEARCH.md §2.2',
  },
  {
    id: 'panzerstellung', name: 'Vf67 Panzerstellung', category: 'fortification', scale: 1,
    build: () => buildPanzerstellung({ turret: true }),
    note: 'A tank turret set into a concrete ring. Six of these were built on Omaha with R35 turrets; at WN-66 at least one was still on its delivery truck on 6 June.',
    data: { Turret: 'Renault R35 APX', Armament: '37 mm SA18; 7.5 mm MG', Omaha: '6 turret Tobruks', 'WN-66': '1 turret still on the truck, D-Day' },
    source: 'docs/RESEARCH.md §2–2.2',
  },
  {
    id: 'r501-shelter', name: 'Regelbau R501 shelter', category: 'fortification', scale: 1,
    build: () => buildShelter({ size: 'R501' }),
    note: 'The group shelter on the bluff crest — a garrison bunker with a bell cupola, ventilators and a rear door.',
    data: { Footprint: '7.4 × 6.2 m', Walls: '2.0 m concrete', Capacity: '~20 men', Role: 'Garrison, ammunition, command' },
    source: 'docs/RESEARCH.md §2.2',
  },
  {
    id: 'r613-op', name: 'R613 artillery observation post', category: 'fortification', scale: 1,
    build: () => buildObservationPost(),
    note: 'Armoured observation bell looking down on the beach. Its job was to walk the Houtteville 105s onto the sand — the most lethal fire on Omaha.',
    data: { Footprint: '6.2 × 5.2 m', Bell: 'Armoured observation cupola', Role: 'Spotting for Houtteville battery (4 × 105 mm, 5 km inland)' },
    source: 'docs/RESEARCH.md §2.1, §10',
  },
  {
    id: 'pak38', name: '5 cm PaK 38 pedestal', category: 'fortification', scale: 1,
    build: () => buildPakEmplacement({ gun: '50mm' }),
    note: 'The standard anti-tank gun of the strongpoints, mounted on a pedestal to fire over the parapet. Point it at the beach and it can hole a Higgins boat at 1 000 m.',
    data: { Calibre: '50 mm L/60', Mount: 'Sockellafette (pedestal)', Traverse: '360°', Penetration: '~60 mm at 500 m', Omaha: '18 anti-tank guns in the sector' },
    source: 'docs/RESEARCH.md §2',
  },
  {
    id: 'flak38', name: '2 cm Flak 38', category: 'fortification', scale: 1,
    build: () => buildFlak38(),
    note: 'Light automatic cannon in a sandbagged pit. Dangerous to landing craft, infantry — and low-flying Thunderbolts.',
    data: { Calibre: '20 mm', Rate: '420–480 rpm', Ceiling: '3.7 km', Role: 'AA / beach sweeping' },
    source: 'docs/RESEARCH.md §2',
  },
  {
    id: 'twin-mg34', name: 'Twin MG 34 (Doppellafette)', category: 'fortification', scale: 1,
    build: () => buildTwinMG(),
    note: 'The AA mount on WN-62\'s crest. The reason the shingle bank was a killing ground and not a shelter.',
    data: { Armament: '2 × MG 34, 7.92 mm', Rate: '~1 800 rpm combined', Mount: 'Doppellafette AA', Position: 'WN-62 crest' },
    source: 'docs/RESEARCH.md §2.1',
  },
  {
    id: 'mortar-pit', name: '8 cm GrW 34 mortar pit', category: 'fortification', scale: 1,
    build: () => buildMortarPit(),
    note: 'Company mortar in an open pit. Fifteen rounds a minute at 2.5 km, dropping onto men pinned behind the sea wall.',
    data: { Calibre: '81 mm', Range: '2.4 km', Rate: '15 rpm max', Crew: '3' },
    source: 'docs/RESEARCH.md §2.1',
  },
  {
    id: 'flamethrower', name: 'Static flamethrower (fougasse)', category: 'fortification', scale: 1,
    build: () => buildFlamethrower(),
    note: 'WN-62 covered its anti-tank ditch with two remote-fired flame projectors. Nothing else on the beach terrified the engineers so much.',
    data: { Fuel: '2 × drums', Trigger: 'Remote / electric', Position: 'WN-62 anti-tank ditch' },
    source: 'docs/RESEARCH.md §2.1',
  },
  {
    id: 'seawall', name: 'Seawall section', category: 'fortification', scale: 1,
    build: () => seawallSection({ kind: 'stone' }),
    note: 'The only cover on the beach: 1.5–4 m of stone wall, with concertina wire along the top at the western end.',
    data: { Height: '1.5–4 m', Length: '6 m section', Material: 'Stone (west), timber (east)' },
    source: 'docs/RESEARCH.md §1',
  },
  // ------------------------------------------------------------ OBSTACLES
  {
    id: 'hedgehog', name: 'Czech hedgehog', category: 'obstacle', scale: 1,
    build: () => buildHedgehog(),
    note: 'Three lengths of railway rail welded at right angles. Tipped over it is still an obstacle; upright it guts a landing craft.',
    data: { Height: '1.5–1.7 m', Mass: '200–250 kg', Material: 'Steel rail / angle iron', Band: '~150 m from high water' },
    source: 'docs/RESEARCH.md §3',
  },
  {
    id: 'belgian-gate', name: 'Belgian gate (Cointet)', category: 'obstacle', scale: 1,
    build: () => buildBelgianGate(),
    note: 'A 3 m steel hurdle on rollers, mined at the uprights. The outermost band on Omaha — a wall of girders in the surf.',
    data: { Height: '3.0 m', Width: '2.7 m', Mass: '1 350 kg', Mount: 'Rollers', Band: '~250 m from high water', Mines: 'Teller mines on uprights' },
    source: 'docs/RESEARCH.md §3',
  },
  {
    id: 'log-ramp', name: 'Log ramp (Hemmbalken)', category: 'obstacle', scale: 1,
    build: () => buildLogRamp(),
    note: 'A braced log ramp with a Teller mine on the tip. The idea was to ride up under a Higgins boat and blow the bottom out of it.',
    data: { Length: '4.4 m', Material: 'Timber, braced', Mines: '1 × Tellermine', Band: '~190–220 m' },
    source: 'docs/RESEARCH.md §3',
  },
  {
    id: 'mined-post', name: 'Mined post', category: 'obstacle', scale: 1,
    build: () => buildMinedPost(),
    note: 'A log driven into the sand at an angle, Teller mine strapped to the seaward tip. Cheap, fast, and it stopped the tide of boats.',
    data: { Length: '3.2 m', Mines: '1 × Tellermine', Band: '~190–220 m', Corrosion: 'Many duds from salt water' },
    source: 'docs/RESEARCH.md §3',
  },
  {
    id: 'concertina', name: 'Concertina wire', category: 'obstacle', scale: 1,
    build: () => buildConcertina({ length: 30 }),
    note: 'Loose coils behind the shingle. Deliberately slack — you cannot climb over slack wire, you must cut it.',
    data: { Length: '30 m run', Position: 'Behind shingle / on sea wall', Effect: 'Infantry must clear or flank' },
    source: 'docs/RESEARCH.md §3',
  },
  {
    id: 'at-ditch', name: 'Anti-tank ditch', category: 'obstacle', scale: 1,
    build: () => buildATDitch({}),
    note: '1.5 m deep and 2 m wide, partially flooded, dug across the mouth of a draw to trap tanks pushing inland. Often covered by a flamethrower.',
    data: { Depth: '1.5 m', Width: '2.0 m', Length: '12 m section (up to 600 m at WN-66)', Cover: 'Flamethrowers, direct fire' },
    source: 'docs/RESEARCH.md §2.1',
  },
  {
    id: 'teller-mine', name: 'Tellermine 35 / 42', category: 'obstacle', scale: 1,
    build: () => buildMineCluster({ count: 3 }),
    note: 'The classic German anti-tank mine: a steel plate full of TNT, triggered by 160–250 kg of pressure. A man can walk over it; a Sherman cannot.',
    data: { Diameter: '32–33 cm', Mass: '8–13.6 kg', Charge: '4.5–5.2 kg', Trigger: '160–250 kg pressure', Variants: 'T-Mi 35, 42, Pilzkopf' },
    source: 'docs/RESEARCH.md §3.1',
  },
  {
    id: 's-mine', name: 'S-mine 35 ("Bouncing Betty")', category: 'obstacle', scale: 1,
    build: () => buildSMine(),
    note: 'Tripwire-fired; it launches itself to chest height before detonating. The reason men advanced with wire cutters and a tight face.',
    data: { Mass: '4 kg', Charge: '182 g TNT + shrapnel', Trigger: '7 kg tripwire', 'Kill radius': '~20 m' },
    source: 'docs/RESEARCH.md §3.1',
  },
  {
    id: 'stockmine', name: 'Stockmine 43', category: 'obstacle', scale: 1,
    build: () => buildStockMine(),
    note: 'A wooden stake with a shrapnel charge on top. Cheap enough to lay by the thousand and scattered along the bluff slopes.',
    data: { Height: '~0.8 m', Charge: '~100 g + shrapnel', Trigger: 'Tripwire' },
    source: 'docs/RESEARCH.md §3.1',
  },
  {
    id: 'fougasse', name: 'Rock fougasse', category: 'obstacle', scale: 1,
    build: () => buildFougasse(),
    note: 'TNT buried under a pile of rocks, wired to a tripwire in the concertina. A homemade claymore of the Atlantic Wall.',
    data: { Charge: 'Field-expedient TNT', Trigger: 'Tripwire or electric', Position: 'Wire lines behind the shingle' },
    source: 'docs/RESEARCH.md §3',
  },
  {
    id: 'dragon-teeth', name: 'Dragon\'s teeth', category: 'obstacle', scale: 1,
    build: () => buildDragonTeeth({}),
    note: 'Concrete pyramids covering inland roads and draws. Not on the beach on D-Day but everywhere the exits led.',
    data: { Rows: '2', Height: '0.9 m', Purpose: 'Shore up the anti-tank wall' },
    source: 'docs/RESEARCH.md §3',
  },
  // -------------------------------------------------------------- INFANTRY
  ...(() => {
    const list = [];
    const usTypes = [
      ['rifleman', 'US rifleman', 'M1 Garand, M1 helmet, gas mask bag. Twice the weight of a rifleman should carry.'],
      ['bar', 'US BAR gunner', 'Browning Automatic Rifle — the squad\'s base of fire, and the man everyone watched for.'],
      ['medic', 'US medic', 'A white circle and a red cross, and no weapon. The most exposed men on the beach.'],
      ['engineer', 'US combat engineer', 'Bangalore torpedoes, satchel charges, mine detectors. Six gaps in the obstacle belt was the whole plan.'],
      ['officer', 'US platoon commander', 'A Thompson, a map, and about 30 men who would follow him.'],
      ['crew', 'US tank crewman', 'A fibre helmet and a coverall — the men who had to decide whether to swim their tanks in.'],
    ];
    for (const [t, name, note] of usTypes) {
      list.push({
        id: `us-${t}`, name, category: 'infantry', scale: 1,
        build: () => buildSoldier({ side: 'us', type: t }),
        buildProne: () => buildSoldier({ side: 'us', type: t, pose: 'prone' }),
        buildCasualty: () => buildSoldier({ side: 'us', type: t, casualty: true }),
        note,
        data: { Side: 'US V Corps', Weapon: t === 'bar' ? 'BAR M1918A2' : t === 'medic' ? 'None' : t === 'engineer' ? 'M1 + demolitions' : t === 'officer' ? 'M1A1 Thompson' : 'M1 Garand',
          Unit: '1st / 29th Infantry Divisions', Load: '~40–60 kg assault kit' },
        source: 'docs/RESEARCH.md §5–6',
      });
    }
    const gerTypes = [
      ['rifleman', 'German grenadier', 'Feldgrau, Kar 98k, and a fixed position. Many were 18-year-old conscripts of the 716th.'],
      ['mg42', 'German MG 42 gunner', 'The weapon that defined the beach. 1 200 rpm — the sound was described as tearing canvas.'],
      ['sniper', 'German sniper', 'Sited in the dead ground above the shingle, with a scoped Kar 98k.'],
      ['officer', 'German battery commander', 'Rangefinder, telephone, and the authority to call the Houtteville guns.'],
      ['crew', 'German casemate crew', 'The men behind the 2 m of concrete, firing 5 cm enfilade down the beach.'],
    ];
    for (const [t, name, note] of gerTypes) {
      list.push({
        id: `ger-${t}`, name, category: 'infantry', scale: 1,
        build: () => buildSoldier({ side: 'ger', type: t }),
        buildProne: () => buildSoldier({ side: 'ger', type: t, pose: 'prone' }),
        buildCasualty: () => buildSoldier({ side: 'ger', type: t, casualty: true }),
        note,
        data: { Side: 'Wehrmacht, 716th / 352nd ID', Weapon: t === 'mg42' ? 'MG 42, 7.92 mm' : t === 'sniper' ? 'Kar 98k + ZF39 scope' : 'Kar 98k',
          Unit: 'WN garrisons', Note: 'Static units stiffened by the 352nd ID' },
        source: 'docs/RESEARCH.md §2, §10',
      });
    }
    return list;
  })(),
  // ---------------------------------------------------------------- SCENE
  {
    id: 'shingle-bank', name: 'Shingle bank', category: 'scene', scale: 1,
    build: () => buildShingleBankVisual(),
    note: 'Eight feet of loose stone between the tidal flat and the seawall. Impassable to vehicles, and the first place a man could breathe.',
    data: { Height: '~2.5 m', Depth: 'up to 15 m', Material: '3-inch shingle', Traffic: 'Not passable to vehicles' },
    source: 'docs/RESEARCH.md §1',
  },
  {
    id: 'grass-tuft', name: 'Dune grass tuft', category: 'scene', scale: 1,
    build: () => SURFACE_BUILDERS.grasstuft({}),
    note: 'The only green in the beach zone, and a marker of where the sand ends and the bluff begins.',
    data: { Height: '0.15–0.4 m', Place: 'Shingle crest / bluff slopes' }, source: '—',
  },
  {
    id: 'scrub', name: 'Bluff scrub', category: 'scene', scale: 1,
    build: () => SURFACE_BUILDERS.scrub({}),
    note: 'Low dense bushes on the bluffs that caught fire from the bombardment and smoked the beach for the whole morning.',
    data: { Height: '0.5–1.5 m', Place: 'Bluff crest and slopes' }, source: 'docs/RESEARCH.md §9',
  },
  {
    id: 'tree', name: 'Wind-bent tree', category: 'scene', scale: 1,
    build: () => SURFACE_BUILDERS.tree({}),
    note: 'Norman hedgerow trees along the crest. At WN-62 the villa and trees gave the garrison a canteen and a shade.',
    data: { Height: '4–8 m', Place: 'Bluff crest, hedgerows' }, source: '—',
  },
  {
    id: 'farmhouse', name: 'Norman farmhouse', category: 'scene', scale: 1,
    build: () => SURFACE_BUILDERS.farmhouse({ ruined: false }),
    variant: 'ruined',
    buildVariant: () => SURFACE_BUILDERS.farmhouse({ ruined: true }),
    note: 'Stone houses behind the beach flats. Every one of them was fought for house by house on the way inland.',
    data: { Footprint: '7 × 5 m', Height: '3.4 m + roof', Material: 'Stone, tile', Place: 'St-Laurent, Colleville, Vierville' },
    source: 'docs/RESEARCH.md §1',
  },
  {
    id: 'villa', name: 'Beach villa', category: 'scene', scale: 1,
    build: () => SURFACE_BUILDERS.villa({ destroyed: false }),
    variant: 'ruined',
    buildVariant: () => SURFACE_BUILDERS.villa({ destroyed: true }),
    note: 'The seaside houses along the western end of the shingle. The German garrison used one at WN-62 as a canteen.',
    data: { Footprint: '8 × 6 m', Height: '5.5 m', Material: 'Render / stone', Role: 'WN-62 canteen' },
    source: 'docs/RESEARCH.md §2.1',
  },
  {
    id: 'crater', name: 'Shell crater', category: 'scene', scale: 1,
    build: () => SURFACE_BUILDERS.crater({}),
    note: 'The naval bombardment left hundreds of these on the beach flat. They became foxholes within minutes.',
    data: { Radius: '1.5–4 m', Depth: '0.5–1 m', Makes: 'Fragmentation shelter' }, source: 'docs/RESEARCH.md §9',
  },
  {
    id: 'sandbags', name: 'Sandbag ring', category: 'scene', scale: 1,
    build: () => SURFACE_BUILDERS.sandbags({}),
    note: 'A hasty position dug above the beach. Used by both sides and abandoned by both sides.',
    data: { Diameter: '3.2 m', Cover: '0.75 (fragmentation)' }, source: '—',
  },
  {
    id: 'slit-trench', name: 'Slit trench', category: 'scene', scale: 1,
    build: () => SURFACE_BUILDERS.trench({}),
    note: 'The German trench system linked every weapon in a strongpoint, and it was how the garrison moved without exposing itself.',
    data: { Length: '6 m', Depth: '0.9 m', Cover: '0.8' }, source: 'docs/RESEARCH.md §2.1',
  },
];

function buildShingleBankVisual() {
  return SURFACE_BUILDERS.shingle({ length: 20, height: 1.6, depth: 5 });
}

// ---------------------------------------------------------------------------
// library API
// ---------------------------------------------------------------------------
const byId = new Map(ASSETS.map((a) => [a.id, a]));

export function getAsset(id) {
  return byId.get(id) || null;
}

/** Build a live object for an asset id, with variant support. */
export function buildAsset(id, opts = {}) {
  const def = byId.get(id);
  if (!def) {
    console.warn('[library] unknown asset', id);
    return fallbackMesh(id);
  }
  const obj = opts.variant === 'variant' && def.buildVariant ? def.buildVariant() : def.build(opts);
  obj.name = obj.name || def.name;
  obj.userData.assetId = id;
  obj.userData.category = def.category;
  obj.traverse((o) => {
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
  });
  return obj;
}

function fallbackMesh(id) {
  // a bright magenta cube so a missing asset is obvious in-scene but never breaks a run
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xff00aa, wireframe: true }));
  m.userData.missing = id;
  return m;
}

/** The codex view of the library. */
export function libraryInfo(id) {
  const d = byId.get(id);
  if (!d) return null;
  return { id: d.id, name: d.name, category: d.category, note: d.note, data: d.data, source: d.source };
}

export function listAssets(category) {
  return ASSETS.filter((a) => !category || a.category === category)
    .map((a) => ({ id: a.id, name: a.name, category: a.category, note: a.note }));
}

export function libraryStats() {
  const counts = {};
  for (const a of ASSETS) counts[a.category] = (counts[a.category] || 0) + 1;
  return { total: ASSETS.length, counts };
}

/** Render a single asset to a small offscreen canvas for the codex cards. */
export function assetThumbnail(id, size = 220, { yaw = 0.7, pitch = 0.42 } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(size, size, false);
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = false;
  const scene = new THREE.Scene();
  scene.background = null;
  const obj = buildAsset(id);
  scene.add(obj);
  const box = new THREE.Box3().setFromObject(obj);
  const center = box.getCenter(new THREE.Vector3());
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  obj.position.sub(center);

  const k = new Kit();
  // contact-shadow disc
  const disc = new THREE.Mesh(new THREE.CircleGeometry(sphere.radius * 1.15, 24),
    new THREE.MeshBasicMaterial({ color: 0x1a1a16, transparent: true, opacity: 0.35, depthWrite: false }));
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = -(sphere.radius * 0.82);
  scene.add(disc);

  scene.add(new THREE.HemisphereLight(0xd8e0e6, 0x4a4034, 1.15));
  const dir = new THREE.DirectionalLight(0xfff0d8, 2.1);
  dir.position.set(3, 6, 4);
  scene.add(dir);
  const rim = new THREE.DirectionalLight(0x8899bb, 0.8);
  rim.position.set(-4, 2, -5);
  scene.add(rim);

  const cam = new THREE.PerspectiveCamera(34, 1, 0.1, 400);
  const r = sphere.radius * 2.55;
  cam.position.set(
    Math.sin(yaw) * Math.cos(pitch) * r,
    Math.sin(pitch) * r + sphere.radius * 0.1,
    Math.cos(yaw) * Math.cos(pitch) * r,
  );
  cam.lookAt(0, 0, 0);
  renderer.render(scene, cam);
  const url = renderer.domElement.toDataURL('image/png');
  renderer.dispose();
  scene.traverse((o) => { if (o.isMesh) o.geometry?.dispose?.(); });
  return url;
}

export { warMaterial, PAL };
