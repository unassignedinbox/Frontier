# Asset Library — Design

Every sprite in the simulation is drawn **procedurally in code**
(`js/assets.js`) — no image files. That keeps the game sharp at any zoom,
lets variants (DD screen up/down, Crab flail spinning, flaps/propellers)
animate, and makes the library itself a deliverable: press **Asset Library**
in-game to browse every asset with its stats and historical note.

## Conventions

| Rule | Detail |
|---|---|
| Orientation | Sprites are drawn facing **up** (north). The engine rotates the context by `heading + π/2`. Static structures (bunkers, obstacles) are drawn facing the sea (down) and are not rotated. |
| Scale | 1 world px ≈ 1.5 m at default zoom. Sherman ≈ 44×26 px, P-47 ≈ 56 px span, casemate ≈ 72×44 px. |
| Markings | US white star in turret/wings; German Balkenkreuz on turret sides; **invasion stripes** (3 white / 2 black bands) on every Allied aircraft wing & rear fuselage, exactly as applied 5–6 June 1944. |
| Factions | Allied = olive drab / grey-blue air. German = panzer grey-green, concrete grey with camouflage wash. |
| Stats | Each asset carries `hp, speed, dmg, rof (shots/sec), range, armor` used directly by the engine (`js/game.js`) — the library *is* the balance sheet. |
| Animation hooks | Draw functions receive `(ctx, w, h, unit, t)`. `unit.state` drives variants: DD screen raised/lowered, Crab flail spin, track marks, prop blur, parachute canopy, muzzle flash. |

## Catalog (40 assets)

### Allied armour — `cat: tank`
| id | Asset | Role in game |
|---|---|---|
| `sherman` | M4 Sherman 75 mm | Standard medium tank |
| `sherman_firefly` | Sherman Firefly 17-pdr | Panther/Tiger killer, scarce |
| `sherman_dd` | Sherman DD amphibious | Swims ashore past obstacles; may swamp |
| `sherman_crab` | Sherman Crab flail | Clears mine lanes ahead of itself |
| `churchill_avre` | Churchill AVRE | Petard mortar demolishes bunkers |
| `sherman_dozer` | Sherman dozer / bulldozer | Clears obstacles & wire (US D-Day type) |

### German armour — `cat: tank`
| id | Asset | Role in game |
|---|---|---|
| `pz4` | Panzer IV Ausf. H | Standard counter-attack tank |
| `panther` | Panther Ausf. A | Heavy counter-attack, frontal armour |
| `tiger` | Tiger I | Rare late boss unit (labelled as such) |

### Aircraft — `cat: aircraft`
| id | Asset | Role in game |
|---|---|---|
| `p47` | P-47 Thunderbolt | Strafe + bomb sortie |
| `typhoon` | Hawker Typhoon | Rocket anti-armour sortie |
| `spitfire` | Spitfire Mk IX | CAP / flak suppression umbrella |
| `b26` | B-26 Marauder | Level bomb run, area suppression |
| `c47` | C-47 Skytrain | Paratroop drop |
| `waco` | Waco CG-4A glider | Infantry + jeep landing inland |
| `horsa` | Airspeed Horsa glider | Larger glider landing inland |

### Bunkers & fixed guns — `cat: bunker`
| id | Asset | Role in game |
|---|---|---|
| `casemate75` | 75 mm gun casemate (H669) | WN strongpoint core, very tough |
| `mg_bunker` | MG pillbox | Sustained infantry fire, suppressible |
| `tobruk` | Tobruk MG pit | Cheap open MG ring position |
| `pak40` | 75 mm PaK 40 AT gun | Tank killer in open pit |
| `mortar` | 50 mm mortar pit | Indirect fire onto beach |
| `nebelwerfer` | Nebelwerfer 41 | Rocket barrage onto beach/draws |
| `obs_bunker` | Observation bunker | Spotting: boosts German range while alive |

### Obstacles & mines — `cat: obstacle`
| id | Asset | Role in game |
|---|---|---|
| `hedgehog` | Czech hedgehog | Blocks vehicles & landing craft |
| `belgian_gate` | Belgian Gate (Element C) | Blocks landing craft in surf |
| `tetrahedron` | Tetrahedral obstacle | Blocks vehicles, often mined |
| `mined_post` | Hemmbalken + Teller mine | Explodes on impact |
| `teller_mine` | Teller anti-tank mine | Buried; destroys tracks/tanks |
| `smine` | S-mine (anti-personnel) | Buried; hurts infantry squads |
| `barbed_wire` | Barbed / concertina wire | Stops infantry & vehicles until cleared |
| `asparagus` | Rommel's asparagus | Inland poles; wrecks gliders/paratroops |
| `at_ditch` | Anti-tank ditch | Terrain barrier at draws |

### Ships & infantry — `cat: ship` / `cat: infantry`
| id | Asset | Role in game |
|---|---|---|
| `lcvp` | LCVP Higgins boat | Delivers infantry waves |
| `lct` | LCT tank landing craft | Delivers tank waves |
| `destroyer` | Fletcher-class destroyer | Offshore naval gunfire support |
| `infantry` | Rifle squad | Core assault infantry |
| `rangers` | US Rangers | Elite assault, cliff/draw climbing |
| `engineers` | Combat engineers | Clear mines/obstacles/wire |
| `paratrooper` | Paratrooper (canopy) | Descends under canopy, then infantry |
| `fallschirmjager` | Fallschirmjäger squad | German inland counter-attack infantry |

## Level use

`js/level.js` references assets **by id only** — e.g. a WN strongpoint is
`{type:'casemate75'}`, the obstacle belt is rows of `hedgehog` /
`belgian_gate` / `mined_post`, minefields are `teller_mine` grids. Retuning
the battle = retuning stats here; re-skinning = replacing a draw function.
