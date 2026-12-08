# 03 — Level Design: "Omaha — Easy Red" (Playable Level)

> One level, built from the research (§01) and asset library (§02). Playable in 3D at
> `index.html`; technical notes in §04. A run lasts ~10 minutes of play (06:30 → 12:00).

---

## Level fantasy

You are the Allied armour commander at **H-Hour, 06:30, 6 June 1944**, on the **Easy Red / Dog Red** sector of Omaha Beach. Your DD tanks are in the Channel, your infantry is pinned on the sand, and five German **Widerstandsnester** (WN-62, 64, 66, 68, 70) dominate the bluffs. **Break the Atlantic Wall: destroy the WN bunkers, clear the mines, and open the draws** — using tanks, Hobart's Funnies, and callable airpower.

---

## Map layout (top-down, north up)

```
  N ↑  INLAND (Bocage, Vierville / St-Laurent)   ← objective depth
  ─────────────────────────────────────────────
  BLUFFS  ▓▓▓▓  D-1 ▓▓▓▓  D-3 ▓▓▓▓  E-1 ▓▓▓▓  E-3 ▓▓▓▓  F-1 ▓▓▓▓
          WN-62      WN-64      WN-66      WN-68      WN-70   (bunkers on bluffs)
  ── seawall + concertina wire ─────────────────
  SHELF (mined, mortar-registered)
  ── shingle bank ─────────────────────────────
  SAND FLATS (85 MG positions sweep this)
  ── hedgehogs / Belgian gates / mined stakes ──
  SURF
  ─────────────────────────────────────────────
  SEA  ← DD tanks + LCTs start here
  S ↓
```

- **World size:** 2600 × 1600 px. Camera pans (drag / WASD / minimap) and zooms (wheel).
- **Draws** are the only gaps in the bluff band. Each draw is guarded by a WN bunker + anti-tank ditch/wall + minefield. Destroy the WN → ditch/wall can be filled/cleared → tanks can exit inland.
- **Minefields:** 3 belts — (1) beach shelf, (2) draw approaches, (3) WN perimeters. Hidden. Crab flails and mine strikes reveal them.

---

## Objectives (win / lose)

**WIN:** Destroy all **5 WN bunkers** AND get at least **2 tanks inland** (through any 2 draws) before **12:00** (H+5:30).
**LOSE:** All tanks destroyed, OR clock runs out with <2 tanks inland.

**Bonus objectives (score):**
- Open all 5 draws (+500 each)
- No tank lost to mines (+300 "Crab discipline")
- Down a Flak 88 with tanks before it downs a strike (+150)
- Finish before 10:00 (+250 "Ahead of schedule")

---

## Phases (mirrors the real plan)

| Phase | Clock | What happens |
|---|---|---|
| **1. Landing** | 06:30–06:50 | DD tanks in the sea (choose launch distance — swamp risk vs fire risk). LCTs beach reinforcements. Infantry abstracted as background suppression. |
| **2. Assault** | 06:50–09:30 | Beach obstacles + MG nests + mortars active. Crab leads through mines; Rhino crushes hedgehogs/gates; Crocodile burns nests. Air support comes online. |
| **3. Breakthrough** | 09:30–12:00 | WN bunkers + Pak 40s + Flak 88s defend the draws. B-17 carpet bombing + Typhoon rockets crack bunkers. Push through 2 draws to win. |

---

## Player controls

| Input | Action |
|---|---|
| **Left-click** tank | Select (Shift-click = add). Click empty ground = move. Tanks auto-fire at enemies in range. |
| **Right-click / M** | Move selected tanks to point (formation offset). |
| **1 / 2 / 3 / 4** | Select air strike: P-47 / Spitfire / Typhoon / B-17. Then **click target** on the map. |
| **Space** | Pause. **F** = follow selected. **+ / −** or wheel = zoom. Drag = pan. |
| **1–6** | Quick-select tank by roster slot. |
| **H** | Toggle Asset Library / Research / Level tabs. |

**Combined-arms loop (the intended solution):**
1. **Crab first** through the shelf minefield (flail clears mines safely).
2. **Rhino** crushes hedgehogs/gates to open lanes.
3. **Shermans** suppress MG nests / Pak 40s from range.
4. **Crocodile** closes in and flames the WN bunker's slit.
5. **P-47** strafes nests, **Typhoon** rockets the Pak 40, **B-17** carpets the WN cluster (watch friendly fire!), **Spitfire** picks off the Flak 88 so the next strike survives.
6. Push through the draw, fill the ditch, go inland.

---

## Difficulty & tuning

- **Bunkers** are tough (320 HP) but their slit reduces frontal damage — flank them or bomb them.
- **Mines** deal 55 dmg (more than half a Sherman's HP) — one careless push can cripple a platoon. That's the point.
- **Flak 88s** make airpower a risk/reward choice: kill the flak first, or accept losing a strike.
- **Mortars** are telegraphed (red marker + 2 s delay) so the player can move.
- Restart is instant; seed is fixed per run so players can learn the minefields (like real engineers marking maps).

---

## What the level teaches (history in gameplay)

- Why the **DD launch distance** mattered (Omaha vs Gold/Juno).
- Why **Hobart's Funnies** existed — each one solves a specific obstacle (flail→mines, Rhino→hedgehogs, Crocodile→bunkers).
- Why **airpower** was decisive but not magic (B-17 inaccuracy, flak risk, P-47 survivability).
- Why the **draws** were the whole battle — no draw, no beachhead.

---

## File map

```
index.html                  ← the playable level (open in browser / live preview)
docs/01_RESEARCH_DDAY.md    ← research
docs/02_ASSET_LIBRARY.md    ← asset library design
docs/03_LEVEL_DESIGN.md     ← this file
assets/data/units.json      ← all unit stats (loaded by the game)
assets/data/level_omaha.json← level layout (loaded by the game)
assets/sprites/*.svg        ← canonical top-down sprite sources
```
