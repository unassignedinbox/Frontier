// ---------------------------------------------------------------------------
// map/level.js — the Omaha Beach level layout
//
// This file is the "level" as data: strongpoints, weapon positions, obstacle
// bands, the draw objectives, the American landing schedule and the defensive
// AI posture. The builder in src/map/builder.js turns it into three.js objects
// and the sim reads the same data for combat resolution.
//
// Layout follows docs/RESEARCH.md: WN-60 (east) → WN-74 (west) across the
// beach, with WN-62 (E-3 draw) as the anchor position.
// ---------------------------------------------------------------------------
import { DRAWS, WORLD } from './terrain.js';

export const BEACH = {
  xMin: -600, xMax: 460,
  seaZ: WORLD.seaZ, lowWaterZ: WORLD.lowWaterZ, highWaterZ: 0,
  shingleZ: 20, seawallZ: 38, flatEndZ: 112, bluffStartZ: 116, bluffEndZ: 296,
};

/**
 * Widerstandsnester — the resistance nests.
 * `guns` entries are weapon objects: { weapon, x, z, y?, facing?, asset? }
 * z < 0 would be water; all nests sit on or above the shingle.
 */
export const STRONGPOINTS = [
  {
    id: 'WN-60', name: 'WN-60', sector: 'Fox Red', draw: 'F-1', x: 408, z: 80,
    garrison: 24, difficulty: 0.55,
    role: 'Eastern flank nest covering the F-1 draw and the Cabourg road.',
    guns: [
      { weapon: 'pak38', asset: 'pak38', x: 396, z: 60, facing: -1.55 },
      { weapon: 'mgnest', asset: 'tobruk-mg', x: 412, z: 54, facing: -1.4 },
      { weapon: 'mg42', asset: 'tobruk-mg', x: 420, z: 92, facing: -1.0 },
      { weapon: 'grw34', asset: 'mortar-pit', x: 400, z: 108, facing: 0 },
    ],
  },
  {
    id: 'WN-61', name: 'WN-61', sector: 'Fox Green', draw: null, x: 300, z: 70,
    garrison: 16, difficulty: 0.35,
    role: 'Light nest watching the eastern end of Fox Green.',
    guns: [
      { weapon: 'mg42', asset: 'tobruk-mg', x: 292, z: 52, facing: -1.3 },
      { weapon: 'flak38', asset: 'flak38', x: 312, z: 66, facing: -1.6 },
    ],
  },
  {
    id: 'WN-62', name: 'WN-62', sector: 'Fox Green / Easy Red', draw: 'E-3', x: 214, z: 150,
    garrison: 40, difficulty: 0.95, anchor: true,
    role: 'The strongest position on Omaha: two H669 casemates, an H667, a 5 cm pedestal gun, twin MG 34 AA, Tobruks — and the E-3 draw.',
    guns: [
      { weapon: 'feld75', asset: 'h669', x: 196, z: 118, facing: -2.2, y: 9, armed: true,
        label: '75 mm casemate (armed — enfilade along the beach)' },
      { weapon: 'feld75', asset: 'h669', x: 226, z: 124, facing: -2.2, y: 9, armed: false,
        label: '75 mm casemate (empty, unfinished)' },
      { weapon: 'kwk39', asset: 'h667', x: 214, z: 178, facing: Math.PI, y: 19,
        label: '5 cm KwK in H667 — covers the E-3 draw' },
      { weapon: 'pak38', asset: 'pak38', x: 190, z: 96, facing: -1.9, y: 5 },
      { weapon: 'twinmg', asset: 'twin-mg34', x: 208, z: 140, facing: -1.65, y: 15 },
      { weapon: 'mg42', asset: 'tobruk-mg', x: 232, z: 108, facing: -1.5, y: 7 },
      { weapon: 'pak38mm', asset: 'tobruk-mortar', x: 220, z: 96, facing: 0, y: 5 },
      { weapon: 'grw34', asset: 'mortar-pit', x: 200, z: 164, facing: 0, y: 17 },
    ],
    flags: { flamethrower: true, ditch: true, observer: true },
    observer: { x: 218, z: 186, y: 21 },
  },
  {
    id: 'WN-63', name: 'WN-63', sector: 'Easy Red', draw: null, x: 130, z: 96,
    garrison: 18, difficulty: 0.4,
    role: 'Company HQ and radio station behind the E-3 shoulder.',
    guns: [
      { weapon: 'mg42', asset: 'tobruk-mg', x: 124, z: 74, facing: -1.5 },
      { weapon: 'pak38', asset: 'pak38', x: 140, z: 86, facing: -1.7 },
    ],
  },
  {
    id: 'WN-64', name: 'WN-64', sector: 'Easy Red', draw: null, x: 60, z: 120,
    garrison: 20, difficulty: 0.45,
    role: 'Nest above Easy Red with a 7.62 cm gun and mortars.',
    guns: [
      { weapon: 'feld75', asset: 'h669', x: 52, z: 128, facing: -2.4, y: 12, armed: false },
      { weapon: 'grw34', asset: 'mortar-pit', x: 70, z: 112, facing: 0, y: 10 },
      { weapon: 'mg42', asset: 'tobruk-mg', x: 56, z: 100, facing: -1.4, y: 8 },
    ],
  },
  {
    id: 'WN-65', name: 'WN-65', sector: 'Easy Red', draw: null, x: -10, z: 88,
    garrison: 22, difficulty: 0.5,
    role: 'Light sector nest; an R667 with a 5 cm KwK faces the water.',
    guns: [
      { weapon: 'kwk39', asset: 'r667', x: -4, z: 84, facing: -1.9 },
      { weapon: 'pak38', asset: 'pak38', x: -20, z: 70, facing: -1.7 },
      { weapon: 'mg42', asset: 'tobruk-mg', x: -2, z: 66, facing: -1.4 },
    ],
  },
  {
    id: 'WN-66', name: 'WN-66', sector: 'Easy Green', draw: 'E-1', x: -74, z: 150,
    garrison: 26, difficulty: 0.7,
    role: 'Guards the E-1/St-Laurent draw with a 600 m flooded anti-tank ditch. One R35 turret still on its truck.',
    guns: [
      { weapon: 'pak38', asset: 'pak38', x: -86, z: 84, facing: -1.8 },
      { weapon: 'r35gun', asset: 'panzerstellung', x: -60, z: 122, facing: -1.6, y: 11 },
      { weapon: 'grw34', asset: 'mortar-pit', x: -80, z: 148, facing: 0, y: 16 },
      { weapon: 'mg42', asset: 'tobruk-mg', x: -66, z: 96, facing: -1.3, y: 7 },
    ],
    flags: { ditch: true },
  },
  {
    id: 'WN-67', name: 'WN-67', sector: 'Easy Green', draw: null, x: -140, z: 74,
    garrison: 14, difficulty: 0.3,
    role: 'Small sector nest with a mortar Tobruk.',
    guns: [
      { weapon: 'pak38mm', asset: 'tobruk-mortar', x: -146, z: 62, facing: 0 },
      { weapon: 'mg42', asset: 'tobruk-mg', x: -132, z: 58, facing: -1.5 },
    ],
  },
  {
    id: 'WN-68', name: 'WN-68', sector: 'Dog Red', draw: null, x: -210, z: 110,
    garrison: 20, difficulty: 0.45,
    role: 'Nest on the Dog Red shoulder with anti-tank guns in open emplacements.',
    guns: [
      { weapon: 'pak38', asset: 'pak38', x: -218, z: 94, facing: -1.8 },
      { weapon: 'feld75', asset: 'h669', x: -200, z: 124, facing: -2.3, y: 11, armed: false },
      { weapon: 'mg42', asset: 'tobruk-mg', x: -204, z: 80, facing: -1.4 },
    ],
  },
  {
    id: 'WN-69', name: 'WN-69', sector: 'Dog Red', draw: null, x: -260, z: 60,
    garrison: 12, difficulty: 0.28,
    role: 'Flak nest on the low ground.',
    guns: [
      { weapon: 'flak38', asset: 'flak38', x: -266, z: 52, facing: -1.6 },
      { weapon: 'mg42', asset: 'tobruk-mg', x: -252, z: 64, facing: -1.3 },
    ],
  },
  {
    id: 'WN-70', name: 'WN-70', sector: 'Dog White', draw: null, x: -336, z: 92,
    garrison: 24, difficulty: 0.55,
    role: 'The nest that caught A/116 on Dog Green: MG and Pak fire straight down the beach.',
    guns: [
      { weapon: 'pak38', asset: 'pak38', x: -344, z: 78, facing: -1.75 },
      { weapon: 'mg42', asset: 'tobruk-mg', x: -330, z: 72, facing: -1.5 },
      { weapon: 'feld75', asset: 'h669', x: -326, z: 106, facing: -2.2, y: 9, armed: false },
    ],
  },
  {
    id: 'WN-71', name: 'WN-71', sector: 'Dog White', draw: 'D-3', x: -292, z: 170,
    garrison: 28, difficulty: 0.65,
    role: 'Covers the Les Moulins draw (D-3). Dueled by USS Texas at 3 000 yd.',
    guns: [
      { weapon: 'kwk39', asset: 'r667', x: -286, z: 150, facing: -1.9, y: 8 },
      { weapon: 'pak38', asset: 'pak38', x: -300, z: 118, facing: -1.7 },
      { weapon: 'mg42', asset: 'tobruk-mg', x: -282, z: 100, facing: -1.4 },
      { weapon: 'grw34', asset: 'mortar-pit', x: -304, z: 160, facing: 0, y: 10 },
    ],
  },
  {
    id: 'WN-72', name: 'WN-72', sector: 'Dog Green', draw: null, x: -400, z: 86,
    garrison: 22, difficulty: 0.6,
    role: 'The strongpoint behind the Vierville shingle. A/116 was cut down in its fire lane.',
    guns: [
      { weapon: 'mg42', asset: 'tobruk-mg', x: -392, z: 66, facing: -1.4 },
      { weapon: 'pak38', asset: 'pak38', x: -410, z: 78, facing: -1.7 },
      { weapon: 'grw34', asset: 'mortar-pit', x: -404, z: 104, facing: 0 },
    ],
  },
  {
    id: 'WN-73', name: 'WN-73', sector: 'Dog Green', draw: null, x: -470, z: 120,
    garrison: 18, difficulty: 0.5,
    role: 'Western shoulder, covering the beach road to Vierville.',
    guns: [
      { weapon: 'kwk39', asset: 'r667', x: -464, z: 112, facing: -1.9, y: 6 },
      { weapon: 'mg42', asset: 'tobruk-mg', x: -478, z: 96, facing: -1.5 },
    ],
  },
  {
    id: 'WN-74', name: 'WN-74', sector: 'Dog Green', draw: 'D-1', x: -540, z: 190,
    garrison: 26, difficulty: 0.6,
    role: 'Guards the D-1 Vierville draw — the western-most exit on Omaha.',
    guns: [
      { weapon: 'pak38', asset: 'pak38', x: -548, z: 150, facing: -1.8 },
      { weapon: 'feld75', asset: 'h669', x: -524, z: 180, facing: -2.1, y: 13, armed: true },
      { weapon: 'mg42', asset: 'tobruk-mg', x: -534, z: 130, facing: -1.4, y: 5 },
    ],
    flags: { ditch: true },
  },
];

/** The five draws — the objectives that decide the battle. */
export const OBJECTIVES = DRAWS.map((d, i) => {
  const nest = STRONGPOINTS.find((s) => s.draw === d.name);
  return {
    id: `exit-${d.name}`,
    draw: d.name,
    name: d.name,
    x: d.x,
    z: 90,
    label: {
      'D-1': 'Vierville draw', 'D-3': 'Les Moulins draw', 'E-1': 'St-Laurent draw',
      'E-3': 'Colleville draw', 'F-1': 'Cabourg draw',
    }[d.name],
    guardedBy: nest ? nest.id : null,
    // what opening the exit unlocks
    unlocks: i % 2 === 0 ? 'tank company (Shermans + dozers)' : 'field artillery (105 mm)',
    open: false,
    progress: 0,
  };
});

/**
 * Obstacle bands. Each entry places objects along the whole beach front.
 * band.z is the centre line; `jitterZ` gives natural drift.
 */
export const OBSTACLE_BANDS = [
  { id: 'gates', z: -250, jitterZ: 7, xStep: 22, asset: 'belgian-gate', density: 0.92, mines: 0.7, obstructCraft: true },
  { id: 'ramps', z: -205, jitterZ: 5, xStep: 26, asset: 'log-ramp', density: 0.88, mines: 0.9, obstructCraft: true },
  { id: 'posts', z: -172, jitterZ: 4, xStep: 9, asset: 'mined-post', density: 0.95, mines: 0.8, obstructCraft: true },
  { id: 'hedgehogs', z: -142, jitterZ: 3, xStep: 6, asset: 'hedgehog', density: 0.97, mines: 0.15, obstructCraft: true },
];

/** The gap in the obstacle belt for each sector's landing — the engineers' problem. */
export const CLEARANCE_GAPS = [
  { x: -430, id: 'Dog Green Gap 1' },
  { x: -350, id: 'Dog White Gap 2' },
  { x: -250, id: 'Dog Red Gap 3' },
  { x: -120, id: 'Easy Green Gap 4' },
  { x: 10, id: 'Easy Red Gap 5' },
  { x: 110, id: 'Easy Red Gap 6' },
  { x: 230, id: 'Fox Green Gap 7' },
  { x: 350, id: 'Fox Red Gap 8' },
];

/** Minefields behind the shingle: anti-personnel + AT, with dud fields. */
export const MINEFIELDS = [
  { x: -500, z: 58, w: 120, d: 26, type: 'mixed', density: 0.7 },
  { x: -330, z: 54, w: 110, d: 22, type: 'ap', density: 0.8 },
  { x: -210, z: 62, w: 90, d: 20, type: 'at', density: 0.5 },
  { x: -40, z: 56, w: 130, d: 24, type: 'mixed', density: 0.65 },
  { x: 120, z: 60, w: 100, d: 22, type: 'ap', density: 0.75 },
  { x: 270, z: 54, w: 110, d: 20, type: 'mixed', density: 0.6 },
  { x: 400, z: 66, w: 90, d: 24, type: 'at', density: 0.45 },
  { x: 60, z: 150, w: 160, d: 30, type: 'dummy', density: 1.0 },
];

/** Wire lines: the first barrier behind the shingle. */
export const WIRE_LINES = [
  { x0: -600, x1: 460, z: 44, kind: 'concertina' },
  { x0: -560, x1: -320, z: 34, kind: 'concertina', elevated: true }, // on the sea wall, western end
  { x0: -60, x1: 260, z: 48, kind: 'concertina' },
];

/** Bluff-top scenery and defensive works. */
export const BLUFF_WORKS = [
  { asset: 'seawall', x: -520, z: 36, kind: 'stone', repeatEvery: 6, from: -600, to: -180 },
  { asset: 'seawall', x: 80, z: 37, kind: 'timber', repeatEvery: 6, from: 20, to: 460 },
  { asset: 'r613-op', x: 218, z: 190 },
  { asset: 'r501-shelter', x: 240, z: 205 },
  { asset: 'r501-shelter', x: -80, z: 210 },
  { asset: 'r501-shelter', x: -520, z: 230 },
  { asset: 'flamethrower', x: 204, z: 170 },
  { asset: 'flamethrower', x: 226, z: 168 },
  { asset: 'slit-trench', x: 214, z: 160 },
  { asset: 'slit-trench', x: 196, z: 150 },
  { asset: 'farmhouse', x: 300, z: 340, ruined: true },
  { asset: 'farmhouse', x: -300, z: 380, ruined: false },
  { asset: 'villa', x: 180, z: 44, ruined: false, name: 'WN-62 canteen villa' },
  { asset: 'villa', x: -120, z: 46, ruined: true },
];

/**
 * American assault plan. The landing waves are the "player's" side: the game
 * spawns craft on the sea lane, they swim in, beach, and the infantry begins.
 */
export const WAVES = [
  {
    id: 'wave-1', name: 'First wave', t: '06:30',
    craft: [
      { x: -430, sector: 'Dog Green', regiment: '116th RCT', unit: 'A/116', men: 32, delay: 0, ddTanks: 4, engineer: false },
      { x: -350, sector: 'Dog White', regiment: '116th RCT', unit: 'G/116', men: 32, delay: 40 },
      { x: -250, sector: 'Dog Red', regiment: '116th RCT', unit: 'F/116', men: 32, delay: 70 },
      { x: -120, sector: 'Easy Green', regiment: '116th RCT', unit: 'E/116', men: 32, delay: 110 },
      { x: 10, sector: 'Easy Red', regiment: '16th RCT', unit: 'E/16', men: 32, delay: 20 },
      { x: 110, sector: 'Easy Red', regiment: '16th RCT', unit: 'F/16', men: 32, delay: 55 },
      { x: 230, sector: 'Fox Green', regiment: '16th RCT', unit: 'L/16', men: 32, delay: 90 },
      { x: 350, sector: 'Fox Red', regiment: '16th RCT', unit: 'I/16', men: 32, delay: 130 },
    ],
  },
  {
    id: 'wave-2', name: 'Second wave (engineers)', t: '06:42',
    craft: [
      { x: -430, sector: 'Dog Green', regiment: '146th ECB', unit: 'Demo team 1', men: 12, delay: 0, engineer: true },
      { x: -250, sector: 'Dog Red', regiment: '299th ECB', unit: 'Demo team 2', men: 12, delay: 20, engineer: true },
      { x: 10, sector: 'Easy Red', regiment: '146th ECB', unit: 'Demo team 3', men: 12, delay: 35, engineer: true },
      { x: 230, sector: 'Fox Green', regiment: '299th ECB', unit: 'Demo team 4', men: 12, delay: 50, engineer: true },
    ],
  },
  {
    id: 'wave-3', name: 'Third wave (support)', t: '07:00',
    craft: [
      { x: -350, sector: 'Dog White', regiment: '116th RCT', unit: 'H/116', men: 32, delay: 0 },
      { x: -120, sector: 'Easy Green', regiment: '116th RCT', unit: 'B/116', men: 32, delay: 45 },
      { x: 110, sector: 'Easy Red', regiment: '16th RCT', unit: 'G/16', men: 32, delay: 30 },
    ],
  },
  {
    id: 'wave-4', name: 'Follow-up (11:45)', t: '11:45',
    craft: [
      { x: -250, sector: 'Dog Red', regiment: '18th RCT', unit: '1/18 Co A', men: 36, delay: 0, tanks: 2 },
      { x: 110, sector: 'Easy Red', regiment: '18th RCT', unit: '1/18 Co C', men: 36, delay: 60, tanks: 2 },
    ],
  },
];

/** Landing craft spawn lane: craft start here and run in to their sector gap. */
export const SEA_LANE = { z: -2100, approachSpeed: 4.5 };

/** Naval fire support group — the ships that will save the beach. */
export const FIRE_SUPPORT = [
  { id: 'texas', name: 'USS Texas', asset: 'uss-texas', weapon: 'naval14', x: -900, z: -2900, arrives: '05:35', target: 'WN-71' },
  { id: 'arkansas', name: 'USS Arkansas', asset: 'uss-texas', weapon: 'naval14', x: 620, z: -3100, arrives: '05:35', target: 'WN-60' },
  { id: 'frankford', name: 'USS Frankford', asset: 'fletcher-destroyer', weapon: 'naval5', x: -420, z: -1900, arrives: '05:35', target: 'WN-72' },
  { id: 'mccook', name: 'USS McCook', asset: 'fletcher-destroyer', weapon: 'naval5', x: -40, z: -1700, arrives: '05:35', target: 'WN-65' },
  { id: 'harding', name: 'USS Harding', asset: 'fletcher-destroyer', weapon: 'naval5', x: 360, z: -1500, arrives: '05:35', target: 'WN-62' },
  { id: 'thompson', name: 'USS Thompson', asset: 'fletcher-destroyer', weapon: 'naval5', x: 700, z: -1800, arrives: '07:00', target: 'WN-60' },
];

/** Naval bombardment windows: the pre-H-hour softening, then the observed fire. */
export const NAVAL_BARRAGE = [
  { id: 'prep-1', from: '05:35', to: '06:15', label: 'Pre-H-hour bombardment — 14-inch and 5-inch on the bluff line' },
  { id: 'prep-2', from: '09:20', to: '09:48', label: 'Observed fire — destroyers close the beach and take the casemates under fire' },
];

/** Air support sorties: timed, with accuracy and the historic drift long. */
export const SORTIES = [
  {
    id: 'b26-1', type: 'b26', n: 3, t: '05:50', weapon: 'bombMedium',
    target: { x: 0, z: 420 }, drift: 320, label: 'B-26 Marauders — bombs fall long, inland of the bluffs',
  },
  {
    id: 'p47-sweep', type: 'p47', n: 4, t: '06:05', weapon: 'bomb500',
    target: { x: 200, z: 260 }, drift: 60, strafe: true, label: 'P-47 sweep — scattered bombs on the crest',
  },
  {
    id: 'p47-west', type: 'p47', n: 3, t: '09:30', weapon: 'bomb500',
    target: { x: -300, z: 220 }, drift: 40, strafe: true, label: 'P-47s hit the Vierville shoulder',
  },
  {
    id: 'p47-counter', type: 'p47', n: 4, t: '15:15', weapon: 'bomb500',
    target: { x: 200, z: 700 }, drift: 30, strafe: true, label: 'P-47s break up the counter-attack at Colleville',
  },
];

/** German reinforcement triggers: if the exits are not open by these times, bad things come. */
export const GERMAN_THREATS = [
  { t: '09:00', id: 'reserve-alert', text: '352nd Division asks for release of the panzer reserve.' },
  { t: '11:00', id: 'panzer-warning', text: 'A Panzer IV company is reported moving from Bayeux — ETA two hours.' },
  { t: '15:00', id: 'counter-attack', text: 'Grenadier Regiment 916 counter-attacks toward Colleville.' },
];

/** The commander's starting situation report. */
export const BRIEFING = {
  title: 'Operation Neptune — Omaha Beach',
  subtitle: '0600, 6 June 1944 · Force O assault, Easy Red / Fox Green',
  lines: [
    'You command the first wave on Omaha. The plan says the beach is already cratered by the air force and the bunkers are dead.',
    'The plan is wrong. The bombers dropped long, the naval barrage is lifting, and 27 of the 32 DD tanks have sunk on the run-in.',
    'Your job is not to win the beach. It is to stay alive on it long enough for the engineers to blow the obstacles, for the destroyers to come close, and for the exits to open.',
    'Five draws are your objectives. Every one of them is covered by fire from a Widerstandsnest.',
  ],
  rules: [
    'Land the waves and keep men moving off the water line — the tide is coming in.',
    'Suppress a nest with fire before you assault it; unsuppressed Tobruks will cut a squad to pieces.',
    'Use the destroyers and the air support. They are slow to arrive and seldom accurate, but they are the only heavy fire you have.',
    'Blow the obstacle lanes with engineers before 10:30, or the follow-up fleet will be impaled on them.',
    'Open the draws. That is the only victory condition that matters.',
  ],
};
