# D-Day / Omaha Beach — Research File
### Working base for *Operation Neptune — Omaha Beach* tactical simulation

Compiled 2026-12-08. Figures below are drawn from secondary and popular-historical sources
(Wikipedia, HyperWar "Omaha Beachhead", D-Day Overlord, history.army.mil, PBS, HistoryNet)
and are intended as **a defensible modelling baseline**, not as a primary-source monograph.
Where a number is contested, a range is given and the game picks a single documented value so
scenarios stay reproducible. Every unit or weapon in the asset library cites the row it comes from.

---

## 1. Setting — the sector

| Item | Value | Notes |
|---|---|---|
| Assault date | 6 June 1944, H-Hour 06:30 | Omaha + Utah at 06:30; British beaches 07:00–07:30 |
| Beach length | ~8 km (10 km of coastline, 5 mi) | Vierville-sur-Mer (W) to Sainte-Honorine-des-Pertes (E) |
| Tidal flat | ~300 m average exposed at low water | Tidal range ~18 ft (5.5 m); low water 05:25, high water 11:00 |
| Shingle bank | 2.5 m (8 ft) high, up to 15 m deep | Impassable to vehicles; natural first cover |
| Sea wall | 1.5–4 m high | Western half, stone; east, timber |
| Beach flat behind shingle | up to 200 m deep at centre | Minefields + concertina wire |
| Bluffs | 30–50 m high | Dominated entire beach |
| Draws (exits) | D-1, D-3, E-1, E-3, F-1 (west→east) | Anti-tank ditches / Toben built across most |
| Assault sectors | Able, Baker, Charlie, Dog Green/White/Red, Easy Green/Red, Fox Green/Red | 10 sectors |

## 2. Defence — the Atlantic Wall on Omaha

Omaha was held by the **716th Static Infantry Division** reinforced in March 1944 by the
**352nd Infantry Division** (a mobile field division moved up from Saint-Lô). Strongpoints
were *Widerstandsnester* (WN, "resistance nests") numbered **WN-60** (east) to **WN-74** (west).
Sources differ slightly on the exact count; five companies manned 15 WNs.

**Aggregate totals given for the Omaha sector:**
- 8 concrete bunkers with ≥75 mm artillery
- 35 pillboxes
- 18 anti-tank guns
- 6 mortar pits
- 35 Nebelwerfer (rocket-launcher) positions (sector-wide claim; treat as inland)
- 85 machine-gun nests
- 6 tank-turret Tobruks (Renault R35 / FT-17 turrets)
- Behind them: the **Houtteville battery** (4×105 mm howitzers, ~5 km inland, spotted by
  observers on the bluffs) and the Pointe du Hoc / Longues-sur-Mer batteries on the flanks.

**Weapon mix found in WNs:** 5 cm PaK 38 / KwK 39 anti-tank guns on pedestal mounts
(Sockellafette) in open emplacements or R667 casemates; 7.5 cm field guns (Belgian, in H669
casemates) for enfilade fire along the beach; 8 cm sGrW 34 mortars and 5 cm fortress mortars in
Tobruk pits; MG 34/42 in Tobruks, trenches and twin AA mounts; 2 cm Flak 38; captured Polish
wz.30 water-cooled MGs; static flamethrowers (WN-62 had two remote-operated fougasses at the
anti-tank ditch).

### 2.1 Worked example — WN-62 (the strongest position, E-3 draw / Colleville)
- ~250 m across, 12–50 m above the beach; garrison roughly 27 (716th) + 13 (352nd) = ~40 men
- 2 × Type H669 casemates, 7.5 cm field guns; **one armed** on D-Day, enfilading the beach NW
- 5 cm KwK (ex-Panzer III) in an H667 small casemate facing down the E-3 draw — disabled at
  least one Sherman that tried to leave the beach
- One or two 5 cm KwK on open pedestal mounts covering the beach and draw
- 2 × Tobruk Vf 61a for 5 cm fortress mortars; 2 × Tobruk Vf 58c for MG
- 8 cm GrW 34 mortar in a Vf 69 double ringstand (unarmed on D-Day)
- Twin MG 34 on Doppellafette (AA mount) on the crest, plus Polish wz.30 MGs in trenches
- Anti-tank ditch 1.5 m deep × 2 m wide, partially flooded, with two remote flamethrowers
- Perimeter: concertina wire, anti-personnel mines on the slope, communication trenches

The position was breached at **~08:25** by G/16th Infantry (1st ID) — infantry infiltrated
dead ground and flanked the trenches from the rear; engineers followed through.

### 2.2 Concrete (for asset scale)
| Structure | Role | Footprint / wall | Concrete |
|---|---|---|---|
| R667 *Kleinstschartenstand* | 5 cm KwK casemate, enfilade | 6.8 × 6.4 m, 1.5 m walls+roof | ~165 m³ |
| H669 | field-gun casemate, 60° embrasure | ~9 × 7 m | ~380–600 t |
| H667 | "garage" gun casemate, wide embrasure | 2 m category-B walls | — |
| Vf 58c / Vf 58d Tobruk | MG ring-stand | 1.5 m concrete, flush to ground | — |
| Vf 61a Tobruk | 5 cm fortress mortar | small ringstand | — |
| Vf 67 *Panzerstellung* | tank-turret ring-stand | larger Tobruk | — |
| R501 / R502 | group shelter / double shelter | troop bunkers on the crest | — |
| R613/R614 | artillery observation post w/ bell | command & spotting | — |

## 3. Beach obstacles — four bands

Measured from the high-water line (HyperWar, *Omaha Beachhead*):

1. **~250 m out:** 200 **Belgian gates** (*Cointet*, "Element C"): 3 m high, ~2.7 m wide,
   1 350 kg roller-mounted steel gates, Teller mines lashed to uprights.
2. **~220 m out:** a near-continuous line of **log ramps / Hemmbalken** angled seaward, every
   third capped with a **Teller mine**.
3. **~190 m out:** ~450 mined **posts/ramps** designed to hole or flip landing craft (some with
   steel spikes).
4. **~150 m out:** continuous line of **Czech hedgehogs** — 3 rail sections welded at 90°,
   1.5–1.7 m high, 200–250 kg, designed to gut landing-craft hulls and stall tanks.

**No mines were buried in the tidal sands** on Omaha (they would have been swept by tide);
minefields began **behind** the shingle, plus improvised devices: rock *fougasses* (TNT under
rock, trip-wire fired), trip-wire mines, French "buttercup" and "mustard pot" mines.
Warning signs were posted. Dummy fields of scrap iron existed — great fog-of-war material.

### 3.1 Mines
| Mine | Type | Size | Charge | Trigger | User |
|---|---|---|---|---|---|
| **Tellermine 35** | AT, steel plate | Ø33 cm × 10 cm, 13.6 kg | 5.2 kg TNT | ~160 kg pressure | beach obstacles, buried |
| **Tellermine 42** | AT | Ø32 cm, 8.0 kg | 4.5 kg Amatol | ~250 kg pressure | obstacles, minefields |
| **Tellermine 43** | AT | Ø30 cm, 8.8 kg | 5.0 kg | ~250 kg | late war |
| **S-mine 35** ("Bouncing Betty") | AP | 13 cm × 10 cm, 4 kg | 182 g + shrapnel | 7 kg trip / pressure | wire lines, slopes |
| **Stockmine 43** | AP stake mine | wooden stake | ~100 g + shrapnel | tripwire | beach flat |
| **Pilzkopf / "mushroom"** | AT, pressure plate | dome | ~5 kg | vehicle load | exposed tidal |
| **Teller mine on post/ramp** | AT, mine on obstacle | — | 5.2 kg | craft/tank contact | tidal bands 1–3 |

Modelling note: only *vehicle-weight* triggers set off Teller mines; infantry walk past them.
Salt-water corrosion made an unknown share of tidal-zone mines inert — we model a **dud chance**.

## 4. Obstacle clearance plan (Engineers)
- **Special Engineer Task Force** (5th & 6th ESB, 146th & 299th ECB, attached to 1st ID/29th ID)
  landed with the first wave to blow 16 lanes (8 per assault group), marked by flag buoys.
- Tidal window: lane clearance had to finish before 10:30 (2 h before high water) or the
  follow-up fleet would be impaled on the obstacles.
- On Omaha **six gaps** were opened (4 in Easy Red/16th RCT zone, 1 Dog White, 1 Easy Green).
- Because the first wave landed early/strayed, infantry took cover *behind* the same obstacles
  the engineers needed to blow. Loss of equipment and casualties slowed everything.

## 5. 29th Infantry Division — western half
- **116th Infantry Regiment** (Virginia National Guard), 1st & 3rd Bn assault, 2nd Bn follow-up.
  **A/116** lost ~two-thirds of its men in minutes on **Dog Green** in front of WN-70/72
  (depicted opening of *Saving Private Ryan*). **G/116** came in ~900 m east of its target on
  **Dog White**, finding smoke from grass fires and lighter fire.
- **115th Infantry Regiment** (2nd & 3rd Bn) landed from 10:00, later waves.
- **121st Engineer Battalion**; **110th Field Artillery** (105 mm, landed later).
- Divisional artillery could not fire in support — guns were still afloat or ashore without ammo.

## 6. 1st Infantry Division — eastern half
- **16th Infantry Regiment** (1st & 2nd Bn assault, 3rd Bn follow-up ~11:45). **E/16** and
  **F/16** came in at **Easy Red**; **L/16** at Fox Green. **G/16** (follow-up) later pushed
  through to breach WN-62 by 08:25.
- **18th Infantry Regiment** landed from 11:45 onward.
- **5th Special Engineer Brigade** (146th, 299th ECB) — obstacle clearance.
- **741st Tank Battalion** (A co. deep-wading M4 + dozers, B & C co. DD) supported the 16th RCT.

## 7. Armour
| Unit | Equipment | Fate | Lesson |
|---|---|---|---|
| **741st Tank Battalion** (16th RCT, east) | 32 × DD Sherman + wading Shermans + bulldozers | 29 DD launched at ~6 000 yd; **27 sank**, 2 swam in; 3 landed dry from a broken-ramp LCT. 5 of 32 reached shore. By nightfall 3 runners, 48 lost. | Launch distance and sea state matter more than training |
| **743rd Tank Battalion** (116th RCT, west) | 32 × DD Sherman | Commander judged sea too rough, **carried all DDs to the beach** | Good judgement saved the western armour |
| **70th Tank Battalion** (Utah) | DD Sherman | 27/28 reached shore, launched ~1 000 yd out | Contrast case → mission objective "Utah rule: launch ≤1 000 yd" |
| **1st Hussars etc.** (Juno) | DD Sherman | 21/29 | — |

DD tank characteristics: Straussler Duplex Drive; canvas screen raised by compressed air in
~15 min; ~1 m freeboard; two propellers driven from the tracks → **~4 kn** (7.4 km/h) in water;
commander steers with a tiller from a platform behind the turret; screen dropped on landing.
DD limitations: **Force 3 sea state** max; tears in the screen = sinking; sprocket teeth
removed from US conversions to stop sand clogging.

Other armour: **M4A1 Sherman** (75 mm M3, 2 × .30 cal, AA .50 cal; 50 mm hull front, 75 mm
turret front), **M5A1 Stuart** (37 mm), **Crab flail** and **dozer** variants (British
specialised armour was not usually on Omaha), **M8 Greyhound**, **M3 half-track**, **M10
Wolverine**, **LVT-2** used in follow-up waves.

## 8. Landing craft
| Craft | Troops | Speed | Draft | Notes |
|---|---|---|---|---|
| **LCVP (Higgins)** | 36 (typically 30–32) | 9 kn | 0.8 m fwd | bow ramp, 2 × .30 cal; broached/took water in the swell |
| **LCA** | 35 | 10 kn | — | British, used for some waves |
| **LCT Mk V** | 4–6 tanks | 8 kn | 1.2 m | 16 LCTs carried 64 DD tanks, first wave |
| **LCT(A)** | 2 tanks + bulldozers | — | — | armoured, close support |
| **LST** | 20 tanks | 10 kn | — | follow-up |
| **DUKW** | 25 men / 2.5 t | 5.5 kn | — | artillery (105 mm) and supplies |
| **Rhino ferry / Mulberry** | vehicles | — | — | artificial harbour from 7 June |

Naval fire support: 2 US battleships (**Texas**, **Arkansas**), 7 cruisers (US/UK/FR),
destroyers **~12–13** on call, plus LCG/rocket craft. Destroyers closed to **~1 000 yd** to
engage bunkers point-blank from 09:50 onward — decisive. **USS Texas** dueled WN-71.

## 9. Air
- **9th Air Force**: B-26 Marauders, A-20 Havocs — medium/low bombers; **P-47 Thunderbolts**
  (4th/56th/78th FG, 8th AF) flew armed reconnaissance and fighter cover; 3 squadrons over the
  beaches at all times.
- Heavy bombers (8th AF B-17/B-24) hit inland targets; beach bombing was delayed to avoid
  short drops on the fleet → bombs fell **inland of the bluffs** (an intentional safety margin),
  cratering the beach flat but leaving most strongpoints intact. Smoke, haze and a 10/10 cloud
  deck limited close air support for hours.
- Result: air power mattered for **interdiction** (Seine bridges, rail, reinforcements) far
  more than for direct bunker destruction. Model it as: accurate attacks on inland batteries
  and counter-attack columns, poor accuracy on bunkers, plus smoke that blinds both sides.
- Airborne (82nd/101st, IX Troop Carrier C-47s) dropped before 02:00 to seal the Cotentin.

## 10. German reserves & counter-attacks
- **352nd ID** counter-attack at Colleville-sur-Mer failed at 15:26 (GR 916); St-Laurent-
  sur-Mer fell by 17:10. Commander of 352nd repeatedly ordered counter-attacks.
- Houtteville battery at noon had to fire **one gun at a time** due to ammunition shortage.
- German response was slow partly because Rommel was absent (at home for Hitler's birthday),
  and reserves were held on the wrong assumptions.

## 11. Casualties
- Omaha: ~**2 400–3 000 US casualties** on 6 June (≈1 000 killed), the bloodiest of the five
  beaches. German losses on Omaha est. 1 200.
- The "first 20 minutes" of A/116 on Dog Green: of ~200 men, ~90 dead or dying, 66 wounded.

## 12. Timing model used by the simulation (H-hour = 06:30)

| Time | Phase | Event |
|---|---|---|
| 04:30 | Naval | Bombardment group turns on transit line |
| 05:35 | Naval | Battleships open fire, 40-minute prep |
| 05:50 | Air | B-26 waves bomb the bluffs (drift inland) |
| 06:00 | Sea | LCTs lower ramps; 741st DD tanks launched (6 000 yd) — sinking |
| 06:05 | Air | Fighter-bomber sweep over the bluffs, smoke |
| 06:30 | H | LCVP/ LCA first wave touch down; obstacles mined, wire, MG fire |
| 06:35 | Wave 2 | Engineer demolition teams and follow-up rifle coys |
| 06:45 | Beach | Landing craft start broaching on obstacles |
| 07:00 | German | 352nd ID registers the landings, requests release of reserves |
| 07:35 | East | 3/726 reports penetration at Fox Green (WN-62) |
| 08:25 | East | G/16 breaches WN-62 |
| 09:00 | West | WN-60 (Fox Red) silenced |
| 09:20 | Naval | Huebner orders 28-minute destroyer barrage |
| 09:50 | Naval | Destroyers close to 1 000 yd |
| 10:15 | Naval | 2 × 75 mm at WN-62 destroyed |
| 10:30 | Beach | Six gaps open; tide kills further clearance |
| 11:45 | Follow-up | 18th Infantry + 2nd Bn 116th land |
| 12:00 | German | Houtteville battery short of ammo — single-gun salvoes |
| 14:13 | Naval | USS Harding suppresses Vierville church tower OP |
| 15:26 | Counter | GR 916 counter-attack at Colleville fails |
| 17:10 | Beach | St-Laurent-sur-Mer held by US troops |
| 19:40 | Dusk | German barrage on the beach |

**Beach exit objectives** for the game (each draw opens → follow-up forces pour inland):
D-1 (Vierville), D-3 (les Moulins), E-1 (St-Laurent), E-3 (Colleville), F-1 (Cabourg).

---

## Sources consulted
- HyperWar, *American Forces in Action: Omaha Beachhead (6 June–13 June 1944)*, ch. 2–3
- history.army.mil, *Omaha Beachhead — D Day: The Landings* (ch. 3)
- Wikipedia: *Omaha Beach*, *741st Tank Battalion*, *Heinrich Severloh*, *DD tank*
- D-Day Overlord — bunker typology (Regelbau series), Atlantic Wall
- 6juin1944.com — Omaha strongpoints WN-60 … WN-74
- worldwar2-sof.com — WN-62 / WN-66 defensive inventories
- PBS / Secrets of the Dead, "D-Day: Clues & Evidence"; HistoryNet, *Mines Used on D-Day*
- NARKE / IX Fighter Command discussion of 9th AF fighter-bomber missions over Omaha
- Charles Herrick Books — DD tanks of Omaha Beach; The Sherman Tank Site — DD fittings

## Research gaps / what we would need a museum visit for
- Exact 3-view drawings of R667/H669 (we model from photographic proportions)
- Confirmed garrison rosters per WN (we use the documented 716th + 352nd splits)
- Real LCVP plan dimensions beyond Length 10.9 m / beam 3.3 m / 36-man load
- Sonar-quality seabed bathymetry at low water for the tidal flat slope
