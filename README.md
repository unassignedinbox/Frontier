# FRONTIER — Omaha Beach, 6 June 1944

A real-time 3D simulation of H-Hour on Omaha Beach. Not a game with a Normandy
skin: a **model of the beach as the sources describe it**, with the men, the
strongpoints, the obstacle belts, the tides and the fire-support schedule all
running off one clock.

Built with three.js, no textures, no downloaded models — every object is
generated in code from a documented asset library.

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # headless harness: 556 checks, no browser required
```

---

## What is being simulated

| Layer | What it does |
|---|---|
| **Terrain** | 300 m of tidal flat, the shingle bank, the seawall, bluffs rising to 40 m, and the five draws that are the only way off the beach |
| **Fortifications** | 15 strongpoints (WN-60 … WN-74) with their real weapon fits — 48 emplacements including R667 casemates, H669 7.5 cm casemates, Tobruks, R35 turret pits, PaK 38s, mortars and a twin MG 34 AA mount |
| **Obstacles** | Four documented belts — Belgian gates, mined log posts, ramps, hedgehogs — plus inland minefields, concertina and an anti-tank ditch. Engineers clear lanes through them |
| **Armour** | Sherman DDs that either swim or drown, deep-wading tanks, dozer tanks, and the 743rd's decision to carry theirs in |
| **Air** | B-26s whose bombs fall long (as they did), P-47 sweeps and strafing runs, timed to the clock |
| **Naval** | USS Texas, USS Arkansas, four destroyers; the two bombardment windows; destroyers closing to 1 000 yd from 09:50 to shoot bunkers over open sights |
| **Infantry** | Squads of 12–32 men with suppression, morale, cover, engineers and close assault. They pin, recover, and push again |
| **Mines** | Teller mines on the obstacles and in the belts, S-mines and Stockmines behind the shingle |
| **The tide** | Low water 05:25, high 11:00. The usable beach narrows all morning, which is the reason the schedule is as brutal as it is |

## Controls

| Input | Action |
|---|---|
| Drag | Orbit the camera |
| Scroll | Zoom (18 m – 1 600 m) |
| W A S D | Pan |
| Left click | Select a squad (or inspect a strongpoint) |
| Right click | Move the selected squad |
| `1`–`5` | Time speed |
| Space | Pause |
| `T` | Tactical table (beach map, timeline) |
| `C` | Codex — every asset with its historical data card |
| `F` | Cycle camera mode (beach / orbit / command) |
| Esc | Close |

Orders for the selected squad: **advance**, **suppress**, **naval fire**, **air
strike**. Engineers work their own lanes — suppress the nests covering them and
the gaps open.

## The shape of the morning

The sim follows the documented timetable and the documented failures:

- **05:35** — bombardment opens. The plan assumes the bunkers are destroyed. They
  are not.
- **05:50** — B-26s bomb. The bombs fall 300 m long, inland of the bluffs.
- **06:30 H-Hour** — the first wave grounds. The DDs of the 741st launch at
  6 000 yd and sink; the 743rd keeps theirs on the LCT decks.
- **06:42** — engineers land with the demo charges, and are pinned on the shingle.
- **07:00–09:00** — the beach is a killing ground. Small units work forward in
  twos and threes, not as a line.
- **09:20–09:48** — observed naval fire.
- **09:50** — destroyers close the beach and start silencing casemates.
- **Afternoon** — the draws are forced one at a time.

Historically the beach was not "won" by a wave; it was won by small groups
finding the dead ground and the engineers blowing the wire. The sim models that:
squads that stay in the open die, squads that use the shingle and the craters
survive and keep moving.

## Architecture

```
src/
  sim/         pure logic, no rendering, no DOM — runs headless in tests
    clock.js     D-Day clock, the event schedule, sun position
    weapons.js   weapon tables, direct-fire / blast / anti-tank resolution
    battle.js    squads, emplacements, vehicles, craft, the battle loop
  map/         the beach itself
    terrain.js   heightfield, sectors, draws
    level.js     WN-60…74, objectives, obstacle bands, waves, fire support
    builder.js   instanced scatter, strongpoint placement, ships
  assets/      the asset library (see docs/ASSET-LIBRARY.md)
  render/      renderer, camera rig, entity view (soldier pools, wrecks)
  ui/          HUD, codex, tactical table
  game.js      the orchestrator that binds sim ↔ render ↔ UI
```

**The sim is headless by design.** `test/harness.mjs` runs a full day of battle
05:35 → 13:00 in a few seconds with DOM and WebGL stubbed out, and asserts the
morning produces plausible outcomes: men get ashore, the beach costs casualties,
the assault is not wiped out, strongpoints fall, squads get suppressed, exits
open, lanes get cleared. That is how the balance was tuned — not by clicking
around in a browser.

```
after 05:35→13:00: 352 landed · 49 casualties · 0/48 guns intact
                  · 4/5 exits · 7/8 gaps · 273 062 fire events
```

## Documentation

- **[docs/RESEARCH.md](docs/RESEARCH.md)** — the historical research the whole
  thing is built on: the strongpoint typology, the obstacle belts, the DD tank
  losses, the naval timetable, with sources.
- **[docs/ASSET-LIBRARY.md](docs/ASSET-LIBRARY.md)** — the asset library design:
  the merged-vertex-colour constraint, the instancing strategy, the catalogue and
  its data-card contract.

Three stages, in order: **research → asset library → level**.

## Accuracy and its limits

The weapon fits, obstacle bands, unit identities, timetables and failure modes
are sourced. Where sources disagree, the sim picks the better-attested figure and
the Codex says so. Where a mechanic had to be invented to make a real-time model
work — suppression decay, the per-event casualty cap, the engagement discipline
that stops 48 guns concentrating on one squad — it is a **model**, chosen to
produce the documented *shape* of the morning rather than a body-count
reconstruction. The sim is not a casualty estimator.

Casualty figures in the HUD are the sim's own; the historical totals for Omaha
(roughly 2 400 casualties on the day) are in the Codex, not implied by the
counter.
