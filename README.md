# Frontier — D-Day: Omaha Beach Simulation

A playable, real-time simulation of the D-Day landings at **Omaha Beach,
6 June 1944 (Operation Neptune)**, built in three stages:

1. **Research** — [`docs/RESEARCH.md`](docs/RESEARCH.md): the historical basis
   (timeline, WN strongpoints, Hobart's Funnies, aircraft, the Atlantic Wall
   obstacle/mine system, tank-vs-tank balance), with sources.
2. **Asset library** — [`js/assets.js`](js/assets.js) + [`docs/ASSET_LIBRARY.md`](docs/ASSET_LIBRARY.md):
   40 procedurally-drawn assets (tanks, aircraft, bunkers, obstacles, mines,
   ships, infantry), each with the exact combat stats the engine uses.
   Browse them in-game via the **Asset Library** button (or `L`).
3. **Level** — [`js/level.js`](js/level.js): a compressed-scale Omaha sector
   (WN-62 → WN-74) with sea, obstacle belt, sand flat, seawall, bluffs with
   four draws, villages, bocage, minefields, Rommel's asparagus fields,
   scripted landing waves and a German armoured counter-attack.

## 3D Demo (`demo3d.html`)

A cinematic Three.js reconstruction of the same battle — sculpted Omaha
terrain, 3D bunkers/obstacles/mines, DD Shermans swimming ashore, landing
craft, P-47/Typhoon/B-26/C-47 aircraft passes, paratroop and glider drops,
and the German armoured counter-attack. Orbit freely, jump to camera
presets (Beach, WN-62, D-3 Draw, Aerial), or press **🎬 Cinematic** and let
it fly the whole morning. Strike buttons call in air/naval fire on a chosen
strongpoint (or click any patch of ground to target it). Three.js r160 is
vendored at `js/vendor/three.module.min.js` — no CDN needed.

## Play

Open `index.html` through any static server, e.g.:

```bash
python3 -m http.server 8000
# then visit http://localhost:8000
```

**Objective:** destroy WN-62, WN-66 and WN-70, seize 2 of the 4 draws
(Vierville, Les Moulins, Ruquet, Colleville), and hold the bluff-top road
before 12:00.

- **Drag** to box-select troops/tanks · **Right-click** to move
- **1–7** air/naval abilities (P-47, Typhoon, B-26, naval bombardment,
  paratroops, gliders, Spitfire CAP), then click the target
- **WASD / middle-drag** pan · **wheel** zoom · **Space** pause · **M** reveal mines
- DD Shermans swim in at 05:36 (some may swamp, as at Omaha); Crab flails and
  engineers clear mine lanes; the AVRE's Petard cracks bunkers; Panthers and a
  Tiger counter-attack later in the morning.

## Structure

| File | Purpose |
|---|---|
| `index.html` | UI shell: briefing, toolbar, objectives, log, asset-library overlay |
| `css/style.css` | Field-map UI styling |
| `js/assets.js` | **Asset library** — 40 sprite painters + stats/balance data |
| `js/level.js` | **Level data** — terrain bands, strongpoints, obstacles, mines, waves, timeline |
| `js/game.js` | 2D simulation engine
| `demo3d.html` + `js/demo3d.js` | **3D demo** — Three.js scene, vehicles/aircraft builders, timeline, cinematic camera — movement, combat, suppression, aircraft passes, naval fire, objectives, rendering |
| `docs/RESEARCH.md` | Historical research & sources |
| `docs/ASSET_LIBRARY.md` | Asset catalog & design conventions |

No build step and no dependencies — plain HTML/CSS/JS. In the browser console,
`__ddayState()` returns a snapshot of the battle for debugging.

> In memory of the Allied dead of D-Day and the German and French civilians
> caught in the battle. At Omaha alone, 2,400 Americans were casualties on
> 6 June 1944 — and they still came ashore.
