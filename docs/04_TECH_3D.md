# 04 — The 3D build (technical notes)

How the playable demo is put together: what is simulated, what is drawn, and why the
numbers are what they are.

---

## 1. Two layers

| Layer | File(s) | Runs in |
|---|---|---|
| **Simulation** — units, orders, gunnery, mines, aircraft, objectives, clock | `src3d/sim.js`, `src3d/terrain.js` | browser **and** node |
| **Presentation** — scene, meshes, shaders, effects, HUD, camera | `src3d/world.js`, `models.js`, `fx.js`, `main.js`, `audio.js` | browser only |

`sim.js` never imports three.js. That is deliberate: the entire battle can be stepped
headlessly (`tools/simtest.mjs`), which is how the difficulty was tuned.

```
        ┌──────────────┐   events   ┌───────────────┐
 input ─►  Sim.update  ├───────────► │ FX / HUD /    │
        │  units, fire │  fx.tracer │ camera / audio│
        │  mines, air  │  fx.boom   └───────────────┘
        └──────┬───────┘
               │ state read every frame (positions, hp, turrets, orders)
        ┌──────▼───────┐
        │ syncUnits()  │ instanced meshes, wrecks, health bars
        └──────────────┘
```

The sim emits short-lived **events** (`fire`, `explosion`, `impact`, `smoke`, `splash`,
`bomb`, `flail`, `blocked`, `mortar`, `lane`) which the renderer turns into visuals and
audio and then drains. Adding an effect never touches the simulation.

---

## 2. The terrain

`terrain.js` is a pure function `terrainHeight(x, z)`, 1 unit = 1 metre:

| z | feature | gradient |
|---|---|---|
| < 0 | sea, sloping to −8 m | ~1 % |
| 0 – 196 | sand flats (wet near the waterline, dry above) | ~3 % |
| 196 – 250 | shingle bank, sea wall, shelf | ~9 % |
| 250 – 292 | **bluffs, 8 m → 46 m** | **~90 % — impassable to armour** |
| > 292 | plateau with scrub | ~2 % |

Five **draws** (D‑1, D‑3, E‑1, E‑3, F‑1) are carved out with compact-support falloff,
producing valleys whose floor climbs at **~26 %** — the only driveable route inland.
Every tank's movement checks the grade over a **3 m span** (not the 0.1 m step), so sand
ripples never read as cliffs while the bluff face always does.

The mesh is built once: 4.6 m grid, vertex colours from `groundColor()` (wet sand →
sand → shingle → dirt/grass/rock by height and slope, plus chalk on the steepest faces),
plus a near-white detail map so the tiling never asserts itself, and ~7 000 instanced
scrub tufts and 900 rocks to break the silhouette.

## 3. Water and sky

- **Sea** — a Custom `ShaderMaterial`: three crossing swell trains give an analytic
  normal for sun glint; two noise bands plus a hard surf line give breakers; the colour
  runs deep teal → shallow green; alpha drops near the shore so the sand shows through.
- **Sky** — a gradient dome with a sun glow, matched to a `THREE.Fog` horizon so distant
  terrain dissolves instead of ending.
- **Hinterland** — a plateau plane beyond the playfield. Without it you can see the sea
  *behind* the bluffs, which looks absurd from a raised camera.

## 4. Units

Every model is primitives — boxes, cylinders, cones, extruded ellipses. Named parts are
attached to `group.userData` so the sync pass can drive them:

| `userData` | Used for |
|---|---|
| `turretGroup` | turret yaw independent of hull |
| `screen` | DD flotation screen (visible only while swimming) |
| `flail` / `drum` | Crab boom + spinning drum |
| `blade` | Rhino prongs |
| `trailer` | Crocodile fuel trailer |
| `prop` | aircraft propeller |

Tanks are aligned to the terrain normal (`setFromUnitVectors(up, normal)`) and yawed by
`-facing`; hulls are built facing **+X**.

**Wrecks**: on death the group keeps its geometry but every material is swapped to a
shared charred one, the hull is tilted, and a permanent smoke emitter starts. No material
is mutated, so it costs nothing.

## 5. Combat model (numbers that matter)

| | HP | Range | Damage | Reload | Armour |
|---|---|---|---|---|---|
| Sherman / DD | 235 / 200 | 130 m | 26 | 1.5 s | — |
| Crab | 215 | 115 m | 20 | 1.6 s | — |
| Rhino | 235 | 115 m | 22 | 1.7 s | — |
| Crocodile | 245 | 68 m | 40 (×1.35 vs structures) | 1.3 s | — |
| WN bunker | 1050 | 205 m | 3.0 | 1.0 s | 0.62 |
| MG nest | 230 | 148 m | 1.7 | 0.6 s | 0.35 |
| Pak 40 | 260 | 195 m | 22 | 5.0 s | 0.20 |
| Flak 88 | 300 | 245 m | 20 | 5.2 s | 0.25 |
| 81 mm mortar | 150 | 320 m | 20 (splash) | 8.0 s | 0.15 |

- Fire requires **line of sight** sampled across the heightfield, so the bluffs are real
  cover and a gun on the crest can shoot down into the beach.
- Flames ignore concrete (`u.flame` path), shells lose `armour` of their damage.
- Aircraft damage is reduced by `armour × 0.92` — bombs crack bunkers, but not for free.
- Flak 88s have an 18 % chance per sortie, within 270 m, to abort a strike.
- Mines: a track hit costs ~42–72 HP and halves speed; the Crab clears a 9 m radius.
- Mortars are telegraphed (`mortar` event → dashed ring in the HUD) and land 1.6 s later.

## 6. Time

`t` is **seconds of gameplay**; the H-Hour clock is compressed:

```
clock = 06:30 + t × (330 min / 600 s)      // 33× — ten minutes of play shows 5½ hours
```

The deadline is `t = 600 s`. Tanks move at a real 3–5 m/s, so the 1 200 m beach takes
about four minutes to cross — the clock is narrative, the movement is not.

## 7. Performance

- Instanced meshes for obstacles (4 draw calls), wire, mines, infantry, scrub, rocks,
  craters, particles (2 draw calls), tracers and flashes.
- Vehicles are individual groups (~30 meshes each) — the only place draw calls scale with
  unit count, and there are at most ~15 tanks and 30 defences.
- Shadow map 2048², ortho volume 300 m, re-centred on the camera focus every frame.
- Terrain ray-picking marches the analytic heightfield (≈700 samples) instead of testing
  50 000 triangles on every mouse move.
- 514 draw calls / ~440 k triangles in the busiest test frame.

## 8. Sound

`audio.js` synthesises everything with WebAudio: filtered noise bursts for gunfire,
a sine drop plus noise for explosions, a swept band-pass for the aircraft pass, and a
low-passed noise loop with a slow LFO for the surf. Nothing is loaded from disk.

## 9. Verification

The demo was exercised headlessly in Chromium (SwiftShader) during development — page
errors, console errors, selection, orders, air strikes, the win condition and the
after-action screen were all driven from script. For balance, `tools/simtest.mjs` plays
the whole battle with a scripted commander at 30 ticks/second and reports the outcome.

```
$ node tools/simtest.mjs 1944
outcome: {"result":"win","t":384.8,...}
sim time: 6.4 minutes   NaN check: ok
```
