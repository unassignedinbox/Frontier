# 01 — Research: D-Day / Operation Overlord / Omaha Beach

> **Simulation scope:** 6 June 1944, Omaha Beach sector (Easy Red / Dog Red), 06:30 H-Hour to beachhead secured.
> **Purpose:** Ground the simulation in real terrain, real units, real obstacles, and real airpower — so tanks, aircraft, mines and bunkers behave like history, not like generic RTS units.

---

## 1. The operation in one page

- **Operation Overlord** was the codename for the Battle of Normandy. **Operation Neptune** was the amphibious assault phase — D-Day itself.
- D-Day: **6 June 1944** (postponed 24h from 5 June due to weather; Eisenhower's "OK, let's go" decision).
- Five beaches west→east: **Utah** (US), **Omaha** (US), **Gold** (British), **Juno** (Canadian), **Sword** (British). 156,000 troops landed on Day 1; ~7,000 vessels and landing craft; 11,590 aircraft; 24,000 airborne troops dropped just after midnight.
- Omaha was the bloodiest beach: US 1st & 29th Infantry Divisions, ~34,000 landed, **~2,400 casualties** (killed/wounded/missing). Objective: secure an 8 km-deep beachhead between Port-en-Bessin and the Vire, link Gold (east) and Utah (west).
- Defenders at Omaha: elements of German **352nd Infantry Division** (Grenadier Regiment 916, Col. Ernst Goth) + 352nd Artillery — veteran troops, not the expected second-rate static division. ~12,020 men on a 53 km front, concentrated at strongpoints.

**Simulation takeaway:** Omaha is not a walkover. The player should feel outgunned at H-Hour and win by combined arms: tanks suppress, engineers/airpower crack bunkers, flail tanks clear mines, bulldozers open the draws.

---

## 2. Terrain — Omaha cross-section (west→east sectors, sea→inland)

From the sea inland (Britannica cross-section + US Army reports):

| Zone | Distance / height | What it means for gameplay |
|---|---|---|
| **Sea / surf** | Low-tide line ~300–400 yd offshore | DD tanks swim here; landing craft ground here. Rough seas (up to 6 ft waves vs 1 ft design limit) sank most Omaha DDs. |
| **Intertidal obstacles** | 50–130 yd below high-tide line | 4 overlapping lines: Belgian Gates → mined stakes → log ramps → Czech hedgehogs. See §5. |
| **Sand flats** | 300–400 yd wide, no cover | Killing ground swept by 85 MG positions. Shingle bank (3 ft) is the only cover. |
| **Seawall + wire** | 5 ft wall, concertina wire behind | Tanks/infantry funnelled. Bangalore torpedoes / flails needed. |
| **Shelf** | ~200 yd level sand behind seawall | Staging area; heavily mined, preregistered by mortars. |
| **Bluffs** | 30–50 m (100–170 ft), steep | Dominate the beach. Only 5 **draws** (valleys) allow vehicles off the beach: **D-1, D-3, E-1, E-3, F-1** (west→east). |
| **Inland** | Bocage hedgerows, villages (Vierville, St-Laurent, Colleville) | Objective depth. Anti-tank ditch + wall block draws (e.g. WN-66 at Les Moulins / D-3). |

**Simulation takeaway:** Model the map as horizontal bands (sea → beach → shelf → bluffs → inland) with 5 draw gaps. Tanks that ignore the draws get stuck at the bluffs — exactly as in 1944.

---

## 3. The Atlantic Wall & bunkers

- Hitler's **Atlantic Wall**: 2,400 km from Norway to Spain, 15,000+ bunkers/pillboxes planned, millions of cubic yards of steel-reinforced concrete. Rommel (in charge of strengthening it from Nov 1943) insisted the invasion be stopped **at the waterline** — hence obstacles/mines on the beach itself, not just inland.
- Omaha defences were organised as **Widerstandsnester (WN) — "resistance nests"**, numbered **WN-60 (east) to WN-74 (west)**, at the draws and flanking positions. Each WN: interconnected trenches/tunnels, MG nests, mortars, light artillery (60+ pieces at Omaha), and casemates.
- Key bunker types:
  - **Regelbau 612** — artillery casemate; **Regelbau 669** — anti-tank gun casemate (standardised Todt Organisation designs).
  - **VK 30.01(H) turrets** — obsolete Panzer turrets with 75 mm L/24 guns reused in permanent bunkers at Omaha.
  - **Tobruk pits** — circular concrete one-man / MG / mortar / turret pits, hundreds scattered on the bluff slopes, linked by trenches.
  - **88 mm & 105 mm guns** aimed directly at the beach (not the sea), plus 18 anti-tank guns.
- Walls up to **13 ft thick** (St-Marcouf casemate still firing on D+2 despite bombing). Dummy batteries with telephone poles as fake gun barrels drew Allied bombs.
- By 13 May 1944: **517,000 obstacles laid, 31,000 armed with mines**; Rommel wanted 300M mines, laid ~4–5M. 6.5M wooden stakes ("Rommel's asparagus" inland vs gliders), 1.2M m of wire.

**Simulation takeaway:** Bunkers = high HP, small firing slit (hard to hit except by direct fire / bombs), overlapping fields of fire. Tobruks = cheap, numerous, suppressible. Flak 88s threaten aircraft. Destroying a WN should visibly open its draw.

---

## 4. Tanks — Hobart's Funnies & the Omaha DD disaster

**Hobart's Funnies** (79th Armoured Division, Maj-Gen Percy Hobart) — specialist armour from Dieppe Raid lessons. Americans took only DD tanks + bulldozers; Bradley declined the rest (training/logistics), a decision criticised after Omaha.

| Vehicle | Base | Role on D-Day | Simulation role |
|---|---|---|---|
| **Sherman DD** (Duplex Drive) | M4A1/A4 + canvas flotation screen + twin propellers, 4 kt swim | Swim from LCT ~3 km offshore, support first wave | Amphibious start in sea; **rough-sea risk**: if player launches far out, chance to swamp. Launches close = safe but arrives under fire. |
| **Sherman Crab** | M4 + mine flail (10 ft cylinder, weighted chains) | Detonate mines ahead of the tank | **Mine-clearing**: flail arc ahead destroys Tellermines without triggering them. Slow, vulnerable. |
| **Sherman Bulldozer / Rhino** | M4 + dozer blade / hedgehog "Rhino" prongs | Clear obstacles, fill ditches, cut hedgerows | **Obstacle-clearing**: crushes hedgehogs, pushes Belgian Gates, fills anti-tank ditch at draws. |
| **Churchill Crocodile** | Churchill + flamethrower (trailer fuel) | Burn out bunkers / infantry | **Anti-bunker**: short-range flame = bonus damage vs bunkers/nests, poor vs armour. |
| **Sherman AVRE / Bobbin** | Churchill AVRE (Petard mortar), Bobbin carpet-layer | Blow up walls / lay road over soft sand | Represented as engineer support / objective helper (optional unlock). |
| **Standard M4 Sherman** | 75 mm M3 gun, .50 cal | General support | Workhorse: balanced gun, speed, HP. |

**Omaha DD facts (must be in the sim as a mechanic, not just lore):**
- First wave: 112 tanks (741st & 743rd Tank Bns; 32 DD + 24 others each).
- 741st launched 29 DDs ~3 miles offshore in 6 ft waves: **27 sank, 2 survived**. Remaining tanks landed directly by LCT from ~06:40.
- British/Canadian DDs launched ~700 yd out and mostly succeeded (Gold/Juno/Sword). Lesson: **launch distance matters**.
- Soft blue clay under sand could bog tanks → Bobbin carpet countermeasure.

---

## 5. Mines & beach obstacles (the "steel surf")

Four overlapping lines in the intertidal zone (seaward → shoreward), plus inland minefields:

1. **Belgian Gates ("Element C")** — 3 m wide × 2 m high steel grills, ~1,280 kg, on rollers; propped by triangular frames; 3 prongs on top tipped with mines. Also placed astride draw exits (movable by Germans at night). *Counter: bulldozer / Rhino / direct fire.*
2. **Mined stakes / log ramps** — logs driven seaward at an angle, every 3rd capped with a **Teller mine** (see below); log ramps (one long log on two short logs) with mines on the seaward leg. *Counter: engineers / DD tanks landing close / flail.*
3. **Tetrahedra** — pyramid log frames, up to 3 mines at different heights to hit bow or keel. *Counter: as above.*
4. **Czech Hedgehogs** — 3–4 steel angle/I-beams (1.8–2.1 m) welded into a 6-prong caltrop, 198–240 kg. Impale landing craft; inland, no vehicle can cross. *Counter: Rhino prongs, bulldozer, or shoot them apart.*

**Tellermine 42 (T.Mi.42):** ~20 lb mine, ~11 lb explosive, triggers at ~330 lb pressure (or tilt-rod). Blows tracks off a tank / destroys a jeep / rips an LCT hull. Buried in irregular patterns between shingle and bluffs, around WN perimeters, on draw approaches. **Hidden** — the core tension of the sim: you cannot see them until a Crab flail, a mine strike, or an engineer marks them.

**Other:** anti-tank ditches (2 m deep, preregistered by artillery), concrete anti-tank walls across draw roads (WN-66: 2.7 m high × 1.8 m thick + 600 m ditch at Les Moulins/D-3), concertina wire (loose wire harder to cross than taut), "nutcracker" stake mines.

**Naval Combat Demolition Units (NCDUs):** 16 Gap Assault Teams landed at H-Hour to blow 16× 50-yd gaps through the obstacle belts in 30 min, fully exposed. In the sim: an **engineer demolition** ability / timed objective.

---

## 6. Aircraft — D-Day airpower

Allied air superiority was total: the Luftwaffe barely appeared over the beaches. Aircraft roles were therefore **ground attack, interdiction, and top cover**, not dogfighting.

| Aircraft | Role on D-Day | Stats that matter in the sim |
|---|---|---|
| **P-47 Thunderbolt ("Jug")** | Close air support + interdiction; 8× .50 cal, up to 2,500 lb bombs/rockets; radial engine shrugged off ground fire | **Strafe run**: long line attack, high survivability vs flak. The tanker's best friend — pilots flew "armoured column cover" with radios in command tanks. |
| **Spitfire (Mk IX/XIV)** | Low cover / air umbrella, ground bombing; 55 squadrons Jun 5–7; PR Spitfires for recon | **Fast rocket/cannon run**: short cooldown, precise, fragile vs flak. |
| **B-17 Flying Fortress** | Heavy bombing of beach defences at dawn; 659 B-17s in first wave; 1,350 B-17/B-24 dispatched by 8th AF; 8,000 lb bomb load; cloud cover meant many held fire without visual confirmation | **Carpet bombing**: huge AoE, long cooldown, inaccurate (spread) — great vs WN clusters, risky near your own tanks. |
| **Hawker Typhoon ("Tiffie")** | Tank-busting with 4× 20 mm + 8× 60 lb rockets; "cab-rank" system: squadrons loitered, VCP called them in | **Anti-tank rocket run**: bonus vs bunkers/AT guns, medium cooldown. (British 2TAF; included as a bonus asset.) |
| **C-47 Skytrain** | Paratrooper drops just after midnight; bridge/road sabotage | Represented as opening phase / background, not a callable strike. |

**Flak:** German 88s and light flak were the main threat to aircraft. In the sim, flying over an active Flak 88 risks losing the strike (and its cooldown).

---

## 7. Timeline (H-Hour = 06:30, 6 June 1944)

| Time | Event |
|---|---|
| 00:16–02:00 | Airborne drops (82nd/101st US west, British 6th Airborne east); sabotage bridges/rail. |
| ~05:45 | Naval bombardment begins (40 min); DD tanks launch (Omaha disaster unfolds). |
| ~06:00 | Aerial bombardment (30 min, B-17s etc.); many bombs fell inland due to cloud / safety orders. |
| **06:30** | **H-Hour**: infantry land at low tide to expose obstacles; NCDUs blow gaps. |
| 06:40+ | LCTs land remaining tanks directly on beach. |
| H+2 | Beach defences to be cleared (plan). |
| H+3 | Draws to be opened for vehicle traffic (plan). |
| By nightfall | 34,000 ashore at Omaha; beachhead linked, but objectives (Caumont, Bayeux) not reached. |

**Simulation takeaway:** A 06:30 → 12:00 mission clock with phases (Landing → Assault → Breakthrough) mirrors the real plan vs reality gap.

---

## 8. Sources

- Omaha Beach — Wikipedia (sectors, WN-60–74, 85 MG positions, 60+ artillery, VK 30.01 turrets, 2,400 casualties, 34,000 landed).
- National WWII Museum — "D-Day: The Allies Invade Europe" (Atlantic Wall, 6.5M mines, Higgins boats, DD fiasco).
- Warfare History Network — "D-Day Landing at Omaha Beach" (Dog Green, hedgehogs, shingle, 352nd Division, WN-62 / Franz Gockel).
- Hobart's Funnies — Wikipedia (Crab, DD, AVRE, Crocodile, Bobbin; Bradley's decision).
- DD tank — Wikipedia (741st: 29 launched, 27 sank; 743rd landed by LCT; 6 ft vs 1 ft waves).
- PBS Secrets of the Dead — "D-Day: Clues and Evidence" (Teller mines, hedgehogs, Bobbin, Crab flail, Bangalore torpedo).
- Britannica — "What Allied Troops Encountered at Omaha Beach" (cross-section: gates → stakes → ramps → hedgehogs → shingle → seawall → shelf → bluffs).
- War History — "Atlantic Wall" (Element C / Belgian Gates, mined posts, tetrahedra, hedgehogs, Rommel's asparagus).
- US Military Archive — "Steel Surf" (NCDU gap teams, LCT losses to mines/hedgehogs).
- WorldWar2-SOF — WN-66 / Les Moulins draw D-3 (600 m anti-tank ditch, 2.7 m wall, minefields).
- Sons of Liberty Museum / Benthere Travel — D-Day aircraft (B-17 659 first wave, P-47 8× .50 cal, Spitfire 55 squadrons).
- Smithsonian Air & Space — "The Day After D-Day" (P-47 armoured column cover, cab-rank, 50th FB Group 29 July stats).
- HistoryNet — "Thunderbolts Over Normandy" (Hub Zemke, invasion stripes, 3-sec burst = 23 lb of bullets).

*All gameplay numbers in `assets/data/` are tuned for fun first, history second — but every asset, obstacle and mechanic above maps to a real thing on this page.*
