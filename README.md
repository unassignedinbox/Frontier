# FRONTIER — Omaha Beach, 6 June 1944

A **real-time 3D combined-arms simulation** of the American landings on Omaha Beach (Easy Red sector), built in the order you asked for: research → asset library → level.

![Omaha Beach](docs/media/omaha-beach.jpg)

## Play it

Open `index.html` in a modern browser — or serve it:

```bash
python3 -m http.server 8000
# http://localhost:8000
```

No build step, no network calls, no external art. Everything — terrain, sea shaders, vehicles, textures, sound — is generated at runtime from code. Three.js r169 is vendored in `vendor/three/`.

## The battle

H-Hour is 06:30. You have until 12:00 (about ten minutes of play) to **destroy all five resistance nests** (WN-62, WN-64, WN-66, WN-68, WN-70) *and* **get two tanks inland** through the draws.

| | |
|---|---|
| **Left click** | select a tank (shift-click to add) |
| **Right click** | move · attack (on an enemy) |
| **WASD / arrows** | pan · **Q/E** rotate · **wheel** zoom · **middle-drag** pan |
| **1 – 4** | call P-47 / Spitfire / Typhoon / B-17, then click the target |
| **G** | select all armour · **X** halt · **F** focus · **Space** pause |

### Combined arms

- **Sherman DD** — swims ashore on its flotation screen. Launch far out and the swell may drown it (27 of 29 DDs sank at Omaha).
- **Crab** — flail clears the Tellermines sown across the shelf.
- **Rhino** — dozer blade crushes hedgehogs and Belgian gates, the only way to open a lane quickly.
- **Crocodile** — flamethrower; ignores most of a bunker's concrete protection, but must get close.
- **P-47 / Typhoon / Spitfire** — strafing and rockets; the **Flak 88s will shoot your aircraft down** if you don't deal with them.
- **B-17** — three carpet-bombing sorties only, and bombs fall short if your own armour is under the target.

Armour **cannot climb the bluffs** — the five draws are the only way inland, and each is swept by a Pak 40 and flanked by machine-gun nests. Kill the anti-tank guns first.

![Assault](docs/media/assault.jpg)

### How it was made

1. **Research** — [`docs/01_RESEARCH_DDAY.md`](docs/01_RESEARCH_DDAY.md): Overlord, Omaha's terrain, the Atlantic Wall, Hobart's Funnies, mines and obstacles, D-Day airpower, with sources.
2. **Asset library** — [`docs/02_ASSET_LIBRARY.md`](docs/02_ASSET_LIBRARY.md) plus machine-readable stats in [`assets/data/units.json`](assets/data/units.json) and canonical top-down sprites in [`assets/sprites/`](assets/sprites). Every 3D vehicle, gun and obstacle in the demo is built from those specs.
3. **Level** — [`docs/03_LEVEL_DESIGN.md`](docs/03_LEVEL_DESIGN.md) and the playable build. The technical breakdown is in [`docs/04_TECH_3D.md`](docs/04_TECH_3D.md).

### Project layout

```
index.html                  the demo (HUD, briefing, import map)
src3d/
  terrain.js                Omaha heightfield: beach, shingle, 46 m bluffs, five draws
  sim.js                    the battle simulation (pure JS, no three.js)
  models.js                 every tank, gun, bunker, aircraft and obstacle, from primitives
  world.js                  terrain mesh, sea shader, sky, scrub, obstacles, infantry
  fx.js                     pooled particles, tracers, explosions, smoke, splashes
  audio.js                  procedural WebAudio (guns, explosions, surf, aircraft)
  main.js                   scene, RTS camera, input, HUD, unit sync
vendor/three/               three.js r169 (MIT)
assets/data, assets/sprites stats + sprite sources
docs/                       research, asset library, level design, tech notes, screenshots
tools/simtest.mjs           headless balance/stability harness (node)
```

### Testing

The simulation runs without a browser, so balance is tuned headlessly:

```bash
node tools/simtest.mjs          # plays a full battle with a scripted commander
node tools/simtest.mjs 7        # different seed
```

It reports the outcome, the H-Hour time of the decision, losses, mines cleared and a NaN check — the shipped build wins with a competent commander at roughly 06:30 + 6–8 min of play, against a ten-minute deadline.

![After action](docs/media/after-action.jpg)
