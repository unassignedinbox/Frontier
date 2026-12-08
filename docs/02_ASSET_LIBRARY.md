# 02 — Asset Library Design

> Every asset the simulation needs, specified before the level is built.
> Each asset = **visual sprite** (top-down, canvas-drawn + SVG source in `assets/sprites/`) + **data card** (`assets/data/units.json`) + **behaviour** (AI / player control) + **historical note**.
> Naming: `ALL_` = Allied, `GER_` = German, `OBS_` = obstacle, `TER_` = terrain, `FX_` = effects, `UI_` = interface.

---

## Design principles

1. **Top-down readability first.** At a glance: olive = Allied armour, grey-green = German concrete, rust = mines/obstacles, blue = sea. Turrets rotate independently so "where it's shooting" is always visible.
2. **One silhouette per asset.** No two assets share a hull shape. Aircraft are distinguished by wing shape + invasion stripes (black/white) — historically accurate and instantly readable.
3. **Damage states, not just HP bars.** Tanks smoke → burn; bunkers crack → collapse; mines are invisible until triggered (with a subtle "suspected" marker only when a Crab/engineer is near).
4. **Data-driven.** All stats live in JSON so the level designer (and the player, in the Asset Library tab) can tune without touching code.

---

## A. Allied armour (player-controlled)

| ID | Asset | Visual (top-down) | Key stats (sim) | Behaviour / special |
|---|---|---|---|---|
| `ALL_SHERMAN` | M4 Sherman | Olive hull, long 75 mm barrel, white star, invasion stripes on rear deck | HP 100, speed 55, gun dmg 22, range 260, cooldown 1.4 s | Workhorse. Auto-fires at nearest enemy in range. |
| `ALL_SHERMAN_DD` | Sherman DD | Sherman hull + canvas screen (raised in water, lowered on land), prop wash in sea | HP 90, speed 48 (38 swimming), gun dmg 20 | Starts **in the sea**. Player chooses launch point: far = safer approach, **swamp risk in rough water**; close = arrives under fire. Screen lowers on beaching. |
| `ALL_SHERMAN_CRAB` | Sherman Crab | Sherman + flail cylinder at front (spinning chains), dust cloud when flailing | HP 110, speed 34, gun dmg 16 | **Flail arc** (front 60°, 70 px): detonates Tellermines safely, clears wire. Slow, must lead the advance through minefields. |
| `ALL_SHERMAN_RHINO` | Sherman Rhino / Bulldozer | Sherman + dozer blade / hedgehog prongs at front | HP 120, speed 42, gun dmg 18 | **Crushes** hedgehogs & Belgian Gates on contact, fills anti-tank ditch segment. |
| `ALL_CROCODILE` | Churchill Crocodile | Long Churchill hull, flame nozzle, fuel trailer behind | HP 130, speed 36, flame dmg 40 (short range 150) | **Flamethrower**: massive bonus vs bunkers/nests/infantry, weak vs armour. Short range = must close in. |
| `ALL_LCT` | Landing Craft, Tank | Flat barge, ramp down on beach | HP 200, immobile once beached | Spawns tanks at the waterline (reinforcements). Vulnerable to mines/hedgehogs if player beaches it carelessly. |

## B. Allied aircraft (callable strikes)

All aircraft: spawn off-map (south/sea side), fly a straight run over the target, attack, exit. **Flak 88s can shoot them down** (strike lost, cooldown still runs).

| ID | Asset | Visual | Attack | Cooldown | Historical note |
|---|---|---|---|---|---|
| `AIR_P47` | P-47 Thunderbolt | Big radial-engine fighter, invasion stripes, US star | **Strafe**: 8× .50 cal line along flight path, dmg 8/tick | 18 s | "Jug" — rugged, best vs soft targets & nests. |
| `AIR_SPITFIRE` | Spitfire Mk IX | Elliptical wing, RAF roundels | **Rocket/cannon**: 4× rockets, dmg 30 each, precise | 12 s | Fast, precise, fragile. 55 squadrons on D-Day. |
| `AIR_TYPHOON` | Hawker Typhoon | Thick-wing fighter-bomber, RAF roundels | **Rocket salvo**: 8× 60 lb rockets, dmg 26 each | 22 s | Tank-buster; bonus vs AT guns/bunkers. |
| `AIR_B17` | B-17 Flying Fortress | 4-engine bomber, wide wing, formation of 3 | **Carpet bomb**: 12 bombs in a spread, dmg 45 AoE | 45 s | Huge AoE, inaccurate — don't drop on your own tanks. |

## C. German defences (AI)

| ID | Asset | Visual | Stats (sim) | Behaviour |
|---|---|---|---|---|
| `GER_WN_BUNKER` | WN Bunker (Regelbau 612/669) | Grey concrete block, firing slit, 75 mm gun | HP 320, gun dmg 26, range 340, cooldown 2.2 s | **Objective target.** Fires at tanks/infantry in range. Small slit = reduced hit chance from the front. Destroying it opens its draw. |
| `GER_MG_NEST` | MG Nest / Tobruk | Circular concrete pit, MG barrel | HP 90, dmg 6 (rapid), range 220 | Suppresses infantry/tank crews; cheap and numerous. Flammable (Crocodile bonus). |
| `GER_PAK40` | Pak 40 AT Gun | Low-profile gun + shield, camouflage net | HP 110, dmg 34 (AP), range 380 | Anti-tank specialist. Priority target for Typhoon/P-47. |
| `GER_FLAK88` | Flak 88 | Large gun on concrete base, high barrel | HP 140, dmg 18 vs tanks, **anti-air** | Shoots at aircraft overhead (can down strikes) + tanks. |
| `GER_MORTAR` | Mortar / Artillery | Tube + sandbag ring, indirect | HP 80, AoE dmg 20, telegraphed | Lobs shells at beach/shelf with a visible target marker + delay. Forces movement. |
| `GER_INF` | Grenadier squad | Small grey figures (abstracted) | HP 40 | Light fire vs tanks; mainly flavour + Crocodile food. (Abstracted — no gore.) |

## D. Mines & obstacles

| ID | Asset | Visual | Effect |
|---|---|---|---|
| `OBS_TELLERMINE` | Tellermine 42 | **Invisible** when buried; faint disc when suspected | Triggers within 26 px of a tank: 55 dmg + track damage (speed −50% for 6 s). Crab flail clears safely. |
| `OBS_HEDGEHOG` | Czech Hedgehog | Rusty steel caltrop (✳ shape) | Blocks tanks (collision). Rhino/bulldozer crushes; gunfire breaks it (HP 40). |
| `OBS_BELGIAN_GATE` | Belgian Gate / Element C | Steel grill frame | Blocks tanks + landing craft. HP 90. Mined variant explodes when shot. |
| `OBS_MINED_STAKE` | Mined Stake / Log Ramp | Angled log in surf | Damages LCTs/DDs in shallow water; shot = mine explosion. |
| `OBS_WIRE` | Concertina Wire | Coiled wire sprite | Slows tanks 30% while crossing; Crab clears. |
| `OBS_AT_DITCH` | Anti-tank Ditch + Wall | Dark trench + concrete wall across draw | Impassable until Rhino fills a segment or bunker destroyed. |
| `OBS_ROMMEL_ASPARAGUS` | Rommel's Asparagus | Tall wooden poles inland | Blocks aircraft? No — blocks **glider/infantry** routes; visual + light collision inland. |

## E. Terrain & environment

| ID | Asset | Visual |
|---|---|---|
| `TER_SEA` | English Channel | Animated blue gradient, whitecaps, DD wakes |
| `TER_SURF` | Surf zone | Foam line, shallow turquoise |
| `TER_SAND` | Omaha sand flats | Pale sand, shingle bank, craters, wreck markers |
| `TER_SHELF` | Beach shelf | Firmer sand, seawall, wire line |
| `TER_BLUFF` | Bluffs | Steep grassy slope with shadow, gullies |
| `TER_DRAW` | The 5 Draws (D-1, D-3, E-1, E-3, F-1) | Gaps in the bluffs with roads — the only way off the beach |
| `TER_INLAND` | Bocage / villages | Green fields, hedgerows, Norman houses |
| `TER_SKY` | Overcast D-Day sky | Grey-blue, drifting cloud shadows |

## F. Effects & UI

| ID | Asset | Notes |
|---|---|---|
| `FX_EXPLOSION` | Explosion | Particle burst + shockwave ring + smoke. Procedural (no sprites needed). |
| `FX_TRACER` | Tracer / muzzle flash | Lines + glow; colour-coded (Allied amber, German red). |
| `FX_SMOKE` | Smoke / burning wreck | Tank damage states. |
| `FX_FLAK` | Flak burst | Black puffs around aircraft. |
| `FX_WAKE` | DD / LCT wake | Foam trail in sea. |
| `UI_HUD` | HUD | H-Hour clock, objectives, tank roster, air cooldowns, minimap, facts ticker. |
| `UI_ASSET_CARD` | Asset card | In-game Asset Library tab: SVG icon + stats + history. |

---

## SVG sprite sources (`assets/sprites/`)

Hand-authored top-down SVGs (viewBox 0 0 64 64, facing up/north = −y):
`sherman.svg`, `sherman_dd.svg`, `sherman_crab.svg`, `sherman_rhino.svg`, `crocodile.svg`, `p47.svg`, `spitfire.svg`, `typhoon.svg`, `b17.svg`, `wn_bunker.svg`, `mg_nest.svg`, `pak40.svg`, `flak88.svg`, `hedgehog.svg`, `belgian_gate.svg`, `tellermine.svg`, `lct.svg`.

The game itself draws procedurally on canvas (so turrets/rotations animate), but the SVGs are the canonical art source and are shown in the Asset Library tab.

## Data files

- `assets/data/units.json` — every unit/defence/aircraft stat above (single source of truth; game loads it).
- `assets/data/level_omaha.json` — spawn positions, WN locations, minefields, obstacle lines, draws, objectives.

## Audio (procedural, WebAudio — no files)

Gunfire (filtered noise burst), explosion (low sine + noise), flail (rhythmic clank), aircraft flyover (band-passed noise swell), mine strike (sharp crack + rumble). Toggleable; off by default in some browsers until first interaction.
