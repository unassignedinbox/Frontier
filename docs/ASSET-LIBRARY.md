# The asset library — design

Stage two of the brief: after the research, design the reusable asset library;
only then build the level out of it.

This document specifies **how the art is authored, merged and shipped**, and
**why the library is shaped the way it is**. The catalogue itself is
machine-readable (`src/assets/index.js` → `listAssets()` / `libraryInfo()`), and
the in-app Codex reads the same table, so this document never goes stale on
numbers that code can report.

```
src/assets/
  vehicles.js        tanks, half-tracks            (8)
  naval_air.js       landing craft, ships, aircraft (8)
  fortifications.js  bunkers, Tobruks, guns, wall   (14)
  obstacles.js       beach obstacles and mines      (11)
  soldiers.js        infantry figures, both sides   (11)
  surfaces.js        shingle bank, scrub, craters…  (9)
  index.js           registry, data cards, thumbnails
```

61 assets, ~30.6 k triangles total, one draw call per placed object.

---

## 1. The constraint that drove the whole design

A real-time Normandy beach is a **density** problem, not a detail problem. The
reference photographs of Omaha show:

- 4 obstacle bands stretching 8 km, with roughly 200 Belgian gates, 450 mined
  ramps, and thousands of mined posts and hedgehogs;
- 15 strongpoints, each with several weapons, trenches, wire and bunkers;
- several thousand men on a 300 m-deep strip of sand.

In a browser budget that rules out individual meshes per item. Two decisions
followed, and they are the core of the library:

### (a) Every asset is one merged, vertex-coloured geometry

No asset is a scene graph of textured parts. Each builder assembles primitives
into a `Kit`, and `geo.js` merges them into a single `BufferGeometry` whose
colours live in a per-vertex `color` attribute.

```js
const k = new Kit();
k.box(w, h, d, x, y, z, PAL.fieldgrey);   // parts push transformed geometry
k.cyl(r, r, h, seg, x, y, z, PAL.gunmetal, rx, ry, rz);
const geometry = k.build();               // merged, normals recomputed
```

Consequences, all of them good for this project:

| Property | Result |
|---|---|
| One geometry, one material | one draw call per object |
| Colour in the vertices | no atlas, no texture memory, no UV authoring |
| No textures at all | no decoding cost, no load time, no VRAM pressure |
| Merged by a shared function | consistent scale (1 unit = 1 m) and orientation (+Z forward) |
| Deterministic output | the build is byte-stable, tests can count triangles |

The palette is the only global art direction (`lib/palette.js`): field grey,
gunmetal, concrete, sand, shingle, canvas, rust. Because there is no texture
detail, **silhouette and value contrast do all the work** — a Tobruk ring has to
be readable at 300 m as a dark ring in pale sand. Every builder is authored
against that test first.

### (b) Instancing for anything placed more than a handful of times

The library is split into *hero* assets (built as geometry, placed a few dozen
times: bunkers, ships, tanks) and *scatter* assets (placed thousands of times:
mines, hedgehogs, wire, grass). Scatter never leaves `map/builder.js` as
objects — it becomes `InstancedMesh` batches:

```js
// one InstancedMesh per obstacle type across the whole beach
const hedgehogs = new THREE.InstancedMesh(hedgehogGeo, mat, 1200);
```

So the cost profile is:

- **hero assets** — count × 1 draw call, low hundreds of triangles each
- **scatter** — 1 draw call per type, regardless of count

That is what makes the four obstacle belts affordable at all.

---

## 2. Why these 61 and not others

The library is organised by **what the level needs to tell the story**, not by
what a model shop would sell. Each category answers a question the beach asks.

### `fortifications` (14) — the German side of the equation

The research (see `RESEARCH.md`) established the real typology, and the library
follows it exactly rather than inventing generic "bunkers":

- **R667** — the small 5 cm KwK casemate, 1.5 m walls, firing enfilade along the
  beach. This is the asset that makes the beach lethal: its slit faces *down the
  shoreline*, not out to sea, so its field of fire overlaps the neighbouring
  sector. The model therefore has one narrow embrasure on its long face.
- **H669** — the wide-embrasure 7.5 cm casemate, two at WN-62, one armed.
- **H667** — the deep "garage" casemate with a 60° embrasure.
- **Vf58c Tobruk** (MG) and **Vf61a Tobruk** (5 cm mortar) — concrete rings flush
  with the ground. Modelled deliberately flat and low: their whole design point
  is that you cannot see them until they fire, which the sim implements
  (`concealed` + `exposure`).
- **Vf67 Panzerstellung** — R35 turret in a ring. Six were built at Omaha.
- **R501 shelter**, **R613 observation post** — the command-and-control layer; the
  OP is what walks the Houtteville 105s onto the sand.
- **PaK 38**, **Flak 38**, **twin MG 34**, **8 cm mortar pit**, **fougasse**,
  **seawall** — the weapon set that actually appears on Omaha.

Each of these carries a **data card** (2+ historical facts plus a source) that
the Codex renders. That requirement came from the research stage: a bunker is
not just a mesh, it is a claim about 6 June 1944, and the app lets the user check
the claim.

### `obstacles` (11) — the four bands

The obstacle set is a 1:1 map of the documented bands, because the *sequencing* of
the bands is the level design:

| Band | Distance from shore | Assets |
|---|---|---|
| Element C | ~250 m out | Belgian gates (mined at the uprights) |
| Log posts | +30 m | mined posts, Teller mines |
| Ramps | +30 m | log ramps with mines on the tip |
| Hedgehogs | ~150 m from shore | Czech hedgehogs |

Plus the inland layer the exits run into: anti-tank ditch, concertina, S-mines,
Stockmines, rock fougasse, dragon's teeth.

**Teller mines are separate assets from the obstacles they sit on.** That is
deliberate: a mined post is "post + mine", and the sim can therefore destroy the
mine without destroying the post, and the engineers clear the mine while the post
stays as an obstacle. The same field drives the beach texture of the tidal flat.

### `vehicles` (8) — the DD tank story

The armour set exists to make one specific decision playable: *do you float the
Shermans or carry them in?*

- `m4a1-dd` — the Duplex Drive tank, canvas screen and twin propellers modelled
  distinctly because the screen is the thing that fails;
- `m4a1-sherman` — the dry variant for the 743rd, which carried theirs;
- `m4a1-wading` — deep-wading intakes and exhaust stack;
- `m4a1-dozer` — blade, for the exits;
- `m5a1-stuart`, plus the German side: `panzer-iv-h`, `renault-r35` (also the
  turret donor for the Panzerstellung), `sd-kfz-251`.

The vehicles module is the only one with **sub-part naming** (`ddScreen`), because
the renderer animates that part specifically: the screen drops when the tank
reaches the sand.

### `naval_air` (8) — the fire-support layer

LCVP, LCT Mk V, LST, DUKW, Fletcher destroyer, USS Texas, P-47D, B-26. The ships
are the same builders at larger scale; the two battleship types differ in
turret layout because the Codex makes claims about their guns.

### `soldiers` (11) — the human scale

One merged mesh per figure, built from the same Kit. Six US types (rifleman, BAR,
medic, engineer, officer, crew) and five German (rifleman, MG 42, sniper,
officer, casemate crew). Three poses — **standing, prone, casualty** — generated
by rotating the assembled body, so a squad of twelve on the beach costs twelve
small meshes and the renderer can show men going to ground reactively.

The soldier is the library's tightest budget: ~450 triangles each, because at
worst-case density a single frame may show several hundred figures.

### `surfaces` (9) — the ground that has to read

Shingle bank, dune grass, scrub, trees, farmhouse, villa, crater, sandbags,
slit trench. These are the assets that make the beach *legible*: the shingle bank
is the first cover (and the sim uses exactly that line), the craters become
foxholes, the scrub smoke is a documented feature of the morning.

---

## 3. The data card contract

Every entry in the registry is:

```js
{
  id: 'r667',
  name: 'Regelbau R667 casemate',
  category: 'fortification',
  note: '…one sentence of what it is…',
  build: () => buildR667(),          // → merged BufferGeometry
  data: [                            // 2+ attested facts
    'Kleinstschartenstand — the smallest standard gun casemate…',
    '550+ built; virtually immune to naval gunfire.',
  ],
  source: '…',                       // where the facts come from
  tris: 420,                         // measured at build time
}
```

`libraryInfo(id)` returns the card; `assetThumbnail(id)` renders a small canvas
preview by spinning the same geometry; `libraryStats()` reports counts and total
triangles. **The Codex and the build report read the same table**, which is why
the harness can assert "61 assets, ≥2 facts each, every one sourced" and mean it.

This is the point of the design: the asset library is not a folder of meshes, it
is a **catalogue of attested objects**, and the same data that draws the bunker
explains it.

---

## 4. How the level consumes the library

`map/builder.js` is the only consumer, and it uses the library in exactly three
ways:

1. **Hero placement** — `buildAsset(id)` per instance for strongpoints, ships,
   and the villa cluster.
2. **Instanced scatter** — mines, posts, hedgehogs, concertina, grass, scrub,
   built once as geometry and drawn thousands of times.
3. **Thumbnails** — the Codex renders every asset through the same builders, so
   the reference library and the battlefield cannot drift apart.

The level never reaches into a builder. If the beach needs something the library
does not have, it is added to the catalogue with its data card first — the same
discipline the research stage imposed on the design.

---

## 5. Budget, measured

| Category | Assets | Triangles (approx.) |
|---|---|---|
| Fortifications | 14 | 8 900 |
| Obstacles | 11 | 5 200 |
| Vehicles | 8 | 7 100 |
| Naval / air | 8 | 5 400 |
| Infantry | 11 | 4 950 (≈450 each) |
| Surfaces | 9 | 4 100 |
| **Total** | **61** | **≈30 600** |

A full-beach frame — every bunker, four obstacle bands, the fleet, the aircraft,
a few hundred soldiers — stays inside the instance budget because scatter is
instanced and every hero asset is a single merged mesh.
