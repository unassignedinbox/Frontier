# D-Day Research — Operation Neptune, 6 June 1944

> Research compiled before design. This file is the historical basis for the
> asset library (`js/assets.js`) and the level (`js/level.js`). Game scale is
> compressed for playability; the notes below flag where that happens.

## 1. The operation in one paragraph

On 6 June 1944 the Allies launched Operation Overlord / Neptune — the largest
amphibious invasion in history. More than 156,000 Allied troops landed by sea
on five beaches (Utah, Omaha, Gold, Juno, Sword) or parachuted/glided behind
German lines, supported by ~11,590 aircraft and ~6,938 ships and landing
craft [3](https://www.usatoday.com/story/graphics/2024/06/05/d-day-as-it-happened/). The
assault was preceded shortly after midnight by airborne landings, then from
05:00 by naval and aerial bombardment, with H-Hour at the American beaches
(Utah/Omaha) at **06:30** [2](https://www.mvtdday.org.uk/d-day-as-it-happened.html).

## 2. Level choice: Omaha Beach (with a Utah flank)

The level is **Omaha Beach**, the westernmost of the two American beaches and
by far the hardest fight:

- Omaha was an ~8 km (5 mi) section from west of Sainte-Honorine-des-Pertes to
  east of Vierville-sur-Mer. The objective was a beachhead 8 km deep linking
  Gold (east) to Utah/VII Corps (west) [1](https://en.wikipedia.org/wiki/Omaha_Beach).
- Defenders were elements of the **352nd Infantry Division** (Grenadier
  Regiments 916/914/726) plus 352nd Artillery — veteran troops, not the
  static 716th Division Allied intelligence had expected. Of 12,020 men,
  ~6,800 were combat troops spread over 53 km [1](https://en.wikipedia.org/wiki/Omaha_Beach).
- Coastal defence was concentrated in **15 strongpoints,
  Widerstandsnester (WN) WN-60 (east) to WN-74 (west)**, mostly guarding the
  entrances to the "draws" (valley exits through the bluffs), protected by
  minefields and wire [1](https://en.wikipedia.org/wiki/Omaha_Beach).
- Fixed armament included **8 concrete gun casemates, 35 pillboxes, 60+ light
  artillery pieces, 18 anti-tank guns, 85 machine-gun emplacements**, mortars
  and Nebelwerfer rocket launchers, all interconnected by trenches and tunnels
  [1](https://en.wikipedia.org/wiki/Omaha_Beach) [5](http://blog.bayoupigeon.com/2019/06/ww-ii-d-day-june-6-1944-75th.html).
- **WN-62** (overlooking the Colleville draw, ~332 × 324 m) is the famous
  strongpoint: two H669 casemates (one with a 75 mm gun), a 50 mm AT gun,
  50 mm mortars, a twin MG34 on an AA mount, and Polish MGs [5](http://blog.bayoupigeon.com/2019/06/ww-ii-d-day-june-6-1944-75th.html).
- Terrain, west→east sectors: Charlie, Dog Green, Dog White, Dog Red, Easy
  Green, Easy Red, Fox Green, Fox Red. A ~300–400 yd open sand flat, a shingle
  bank, a 5 ft seawall, barbed wire, then bluffs rising ~100 ft crowned by
  bunkers [2](https://warfarehistorynetwork.com/article/d-day-landing-at-omaha-beach/).
- The four tactically vital draws at Omaha: **D-1 Vierville (west), D-3 Les
  Moulins, E-1 Ruquet (St-Laurent), E-3 Colleville (east)** — the only ways
  armour could leave the beach [5](http://blog.bayoupigeon.com/2019/06/ww-ii-d-day-june-6-1944-75th.html).
- H-Hour 06:30 on a flooding tide, preceded by 40 min naval + 30 min aerial
  bombardment; DD tanks were to arrive 5 minutes *before* H-Hour
  [1](https://en.wikipedia.org/wiki/Omaha_Beach). In the event, 29 of 32 DD
  Shermans launched ~6 km out at Omaha sank in the heavy seas [2](https://www.mvtdday.org.uk/d-day-as-it-happened.html) —
  the simulation models this as a historical toggle/risk, not a scripted loss.
- By nightfall ~34,000 Americans had landed at Omaha at a cost of ~2,400
  casualties, but the beachhead was shallow and two small footholds only
  [1](https://en.wikipedia.org/wiki/Omaha_Beach) [4](https://www.historytools.org/stories/into-the-jaws-of-death-the-story-behind-an-iconic-d-day-photo).

**West flank (optional flavour in-game):** Pointe du Hoc, 6.5 km west of
Omaha's centre — 155 mm guns in casemates/open pits on a 35 m cliff, assaulted
by the 2nd/5th Rangers from 07:30 [3](https://en.wikipedia.org/wiki/Pointe_du_Hoc).
In the level it appears as a Ranger objective marker on the western bluff.

**Utah context (for the airborne phase):** Utah's first troops landed 06:30,
~2,000 yd south of their intended zone near Exit 2 (Grande Dune), where
defences were weaker [1](https://en.wikipedia.org/wiki/Utah_Beach). 101st
Airborne dropped from ~01:30 and 82nd from ~02:30 to seize causeways through
the flooded farmland behind Utah and bridges over the Douve/Merderet
[1](https://en.wikipedia.org/wiki/Utah_Beach). The game's paratroop/glider
ability behind the bluffs is modelled on this.

## 3. Timeline used by the level's clock

| Time | Event |
|---|---|
| 00:10–00:16 | Pathfinders mark DZs; first British gliders seize Orne bridges [2](https://www.mvtdday.org.uk/d-day-as-it-happened.html) |
| 01:30 / 02:30 | 101st / 82nd Airborne drop behind Utah [1](https://en.wikipedia.org/wiki/Utah_Beach) |
| 05:00–05:35 | Battleships/destroyers open fire; German batteries reply; DD tanks launched ~6 km out [2](https://www.mvtdday.org.uk/d-day-as-it-happened.html) |
| 05:58 | Sunrise — grey, wind 3–4, low cloud/drizzle [2](https://www.mvtdday.org.uk/d-day-as-it-happened.html) |
| 06:09–06:27 | ~300 B-26 Marauders bomb Utah defences at low level [1](https://en.wikipedia.org/wiki/Utah_Beach) |
| **06:30** | **H-Hour Utah & Omaha** [3](https://www.usatoday.com/story/graphics/2024/06/05/d-day-as-it-happened/) |
| 07:10–07:30 | Rangers land at Pointe du Hoc; climb the cliff [2](https://www.mvtdday.org.uk/d-day-as-it-happened.html) |
| 09:50 | US destroyers close in and shell strongpoints at point-blank range [3](https://www.usatoday.com/story/graphics/2024/06/05/d-day-as-it-happened/) |
| 10:15 | Naval fire destroys guns at Colleville / Pointe de la Percée [2](https://www.mvtdday.org.uk/d-day-as-it-happened.html) |
| 11:00+ | Progress inland at all sectors — even Omaha [2](https://www.mvtdday.org.uk/d-day-as-it-happened.html) |

The simulation starts at **05:30** (pre-H-Hour bombardment) and compresses the
morning into playable minutes; the clock still shows historical times.

## 4. Tanks — Allied

- **M4 Sherman (75 mm):** the standard Allied medium tank. ~33 tons, 75 mm
  armour max, 38–46 km/h, crew of 5, short-barrelled low-velocity 75 mm gun —
  excellent HE weapon, fast turret traverse and gyrostabiliser, but by June
  1944 outclassed by Panther/Tiger frontal armour [1](https://www.britannica.com/technology/Sherman-tank) [3](https://www.rdgmuseum.org.uk/history-and-research/tanks-and-vehicles/the-1940s/the-m4-sherman-medium-tank/).
- **Sherman DD ("Duplex Drive"):** canvas flotation screen, propellers in the
  water, tracks on land; launched miles offshore to give the first infantry
  immediate tank support. Easily swamped — most sank at Omaha
  [1](https://www.iwm.org.uk/history/the-funny-tanks-of-d-day).
- **Sherman Firefly:** British up-gunning with the 17-pounder (76.2 mm) —
  the one Allied tank gun that could kill Panther/Tiger frontally, but scarce
  [3](https://www.rdgmuseum.org.uk/history-and-research/tanks-and-vehicles/the-1940s/the-m4-sherman-medium-tank/).
- **Sherman Crab (flail):** rotating drum with weighted chains that beat the
  ground ahead of the tank, detonating buried mines and clearing wire
  [2](https://www.iwm.org.uk/history/the-funny-tanks-of-d-day) [4](https://www.pbs.org/wnet/secrets/d-day-clues-and-evidence/7145/).
- **Churchill AVRE:** turret replaced by a 290 mm Petard spigot mortar firing
  a 40 lb "flying dustbin" bomb — built to demolish concrete bunkers and
  obstacles at ~150 yd [1](https://en.wikipedia.org/wiki/Hobart's_Funnies).
  AVREs also carried fascines, the ARK ramp carrier and the "Bobbin" carpet
  for soft sand/clay that could bog down tanks [2](https://www.iwm.org.uk/history/the-funny-tanks-of-d-day).
- **"Hobart's Funnies"** collectively: specialist AFVs of the 79th Armoured
  Division developed after Dieppe (1942) proved standard tanks could not deal
  with mines, obstacles and fortifications [1](https://www.iwm.org.uk/history/the-funny-tanks-of-d-day).
  Note for accuracy: at the *American* beaches only DD tanks and Sherman
  bulldozers were used on D-Day itself; Crabs/AVREs mostly served the British
  beaches [1](https://en.wikipedia.org/wiki/Hobart's_Funnies). The game includes
  Crab/AVRE as a "what-if / attached support" option and says so in its card.

## 5. Tanks & guns — German

- **Panzer IV:** the backbone medium tank of 1944 (75 mm KwK 40 L/48,
  ~25 tons) [1](https://www.britannica.com/technology/Sherman-tank). Used as the
  level's standard counter-attack tank.
- **Panther (Pz V):** 75 mm high-velocity gun that penetrated a Sherman at all
  battlefield ranges, 100 mm sloped frontal armour, wide tracks — superior to
  the Sherman in gun/armour, slower turret, less reliable
  [2](https://news.yahoo.com/america-vs-nazi-germany-tank-002600927.html).
  Only ~6,000 built vs ~50,000 Shermans [2](https://news.yahoo.com/america-vs-nazi-germany-tank-002600927.html) —
  hence numbers vs quality is a core game dynamic.
- **Tiger (Pz VI):** 88 mm gun, very heavy armour; rare in Normandy on D-Day
  itself. Included as a late "heavy counter-attack" boss unit and labelled as
  such, not as a standard Omaha defender.
- **Pak 40 (75 mm PaK 40) / 50 mm AT guns** in casemates and open pits — the
  beach's real tank-killers on D-Day were these fixed guns, mortars and MGs,
  not panzers [1](https://en.wikipedia.org/wiki/Omaha_Beach).
- Some bunkers reused **VK 30.01(H) tank turrets with 75 mm L/24 guns** —
  modelled by the casemate asset's turret-ring variant
  [1](https://en.wikipedia.org/wiki/Omaha_Beach).

## 6. Aircraft

- **P-47 Thunderbolt:** huge, rugged fighter-bomber ("Jug"), 8 × .50 cal,
  bombs/rockets; patrolled the coast and strafed ground targets all day,
  absorbing heavy flak damage [1](https://www.sonsoflibertymuseum.org/aircraft-on-dday.cfm) [4](https://www.smithsonianmag.com/air-space-magazine/day-after-d-day-180954668/).
- **Hawker Typhoon:** low-altitude fighter-bomber, feared for its 8-rocket
  salvos against armour and strongpoints; provided close air support
  [1](https://www.sonsoflibertymuseum.org/aircraft-on-dday.cfm).
- **Spitfire:** air superiority/CAP over the beaches — 55 squadrons took part
  5–7 June [1](https://www.sonsoflibertymuseum.org/aircraft-on-dday.cfm). In-game:
  flak suppression + anti-aircraft umbrella that reduces German AA effectiveness.
- **B-26 Marauder:** twin-engine medium bomber flying low (~<6,000 ft)
  parallel to the shore; ~300 bombed Utah immediately before H-Hour with
  telling accuracy [1](https://www.sonsoflibertymuseum.org/aircraft-on-dday.cfm) [1](https://en.wikipedia.org/wiki/Utah_Beach).
- **C-47 Skytrain:** the airborne workhorse — 821 C-47s (with 516 gliders)
  airlifted 13,348 US paratroopers on the night of 5/6 June, in
  "Vee-of-Vees" formations at 500–1,000 ft, wearing black-and-white invasion
  stripes [3](https://www.thisdayinaviation.com/5-june-1944/) [5](https://airandspace.si.edu/stories/editorial/d-day-and-douglas-c-47).
- **Waco CG-4A / Airspeed Horsa gliders:** Waco carried 13 troops or a jeep /
  75 mm howitzer; the larger Horsa (88 ft span) carried up to 25 troops
  [1](https://www.sonsoflibertymuseum.org/aircraft-on-dday.cfm).
- All Allied aircraft wore **invasion stripes** — a key visual identifier
  reproduced in every aircraft sprite.

## 7. Beach obstacles & mines (the Atlantic Wall at the waterline)

Rommel expected a high-tide landing, so obstacles were laid between the tide
marks; the Allies landed at low tide, exposing them (but lengthening the
infantry's open-beach dash) [3](https://www.history.uscg.mil/Browse-by-Topic/Conflicts/World-War-II/D-Day-June-6-1944-Normandy/) [5](https://en.wikipedia.org/wiki/Rommel's_asparagus):

- **Belgian Gates ("Element C"):** welded steel frames 6–10 ft high, up to
  3 tons, on concrete rollers, prongs sometimes mine-tipped — furthest seaward
  line, ~150 m out [1](https://www.historyonthenet.com/atlantic-wall) [2](https://academic.mu.edu/meissnerd/atlanticwall.html).
- **Mined posts / Hemmbalken:** logs/rails angled seaward with a **Teller
  mine** on top (~20 lb mine, ~11 lb explosive, ~330 lb pressure to detonate;
  blows tracks off a tank) ~100 m out [1](https://www.historyonthenet.com/atlantic-wall) [4](https://www.pbs.org/wnet/secrets/d-day-clues-and-evidence/7145/).
- **Tetrahedra:** pyramid frames with up to 3 mines on the seaward leg
  [1](https://www.historyonthenet.com/atlantic-wall).
- **Czech hedgehogs:** 3–4 steel rails welded at the centre — impale a landing
  craft or block a tank; gaps between them were pre-sighted by mortars/AT guns
  [1](https://www.historyonthenet.com/atlantic-wall) [4](https://www.pbs.org/wnet/secrets/d-day-clues-and-evidence/7145/).
- By 13 May 1944: **517,000 obstacles laid, 31,000 armed with mines**
  [2](https://academic.mu.edu/meissnerd/atlanticwall.html).
- **Buried Teller mines** in the sand above the shingle (millions laid along
  the coast — Rommel had wanted 300 million; ~4 million were laid)
  [4](https://www.pbs.org/wnet/secrets/d-day-clues-and-evidence/7145/), plus
  anti-personnel S-mines on the bluffs, barbed/concertina wire, and **anti-tank
  ditches** (2 m deep) behind the seawall, pre-registered by artillery
  [2](https://academic.mu.edu/meissnerd/atlanticwall.html).
- **Rommel's asparagus (Rommelspargel):** 4–5 m poles (some mine-tipped, every
  third log) planted in inland fields against gliders/paratroopers
  [5](https://en.wikipedia.org/wiki/Rommel's_asparagus) — in-game hazard for
  glider/paratroop drops inland.

## 8. Bunkers & strongpoints

- Standard-spec concrete works: heavy casemates for 100–210 mm coastal guns,
  smaller MG/artillery pillboxes, Tobruk open pits, mortar pits, observation
  bunkers — steel-reinforced, some thick enough to resist bomber/naval hits
  [1](https://www.historyonthenet.com/atlantic-wall).
- ~15,000 concrete bunkers along the Wall by some counts; at Omaha, 8 gun
  casemates + 4 open heavy positions + 35 pillboxes + 85 MG nests
  [1](https://en.wikipedia.org/wiki/Omaha_Beach) [4](https://www.pbs.org/wnet/secrets/d-day-clues-and-evidence/7145/).
- Key gameplay fact: bombardment often only *suppressed* defenders — when it
  lifted, dazed crews emerged from deep bunkers and manned their guns
  [2](https://warfarehistorynetwork.com/article/d-day-landing-at-omaha-beach/).
  The simulation therefore gives bunkers heavy damage resistance but a
  "suppression" state: stunned/silenced while under fire, dangerous again
  when the player looks away.

## 9. Landing craft & ships (context assets)

LCVP (Higgins boat) infantry craft, LCT tank landing craft, and the offshore
bombardment group (battleships, cruisers, destroyers that closed to
point-blank range by 09:50) [3](https://www.usatoday.com/story/graphics/2024/06/05/d-day-as-it-happened/) [2](https://www.mvtdday.org.uk/d-day-as-it-happened.html).
Naval gunfire is a player ability with a long cooldown and generous splash —
historically powerful but inaccurate enough to endanger friendly troops.

## 10. Design takeaways for the simulation

1. **Mines and obstacles are units, not decoration** — they block, channel
   and attrit. The Crab flail and Engineers exist to clear lanes; DD tanks
   avoid the obstacle belt by swimming past it (with swamping risk).
2. **Bunkers need suppression + close assault/AVRE/naval fire**, not just HP
   — mirrors §8.
3. **Air power is a timed, scarce resource** (sorties with cooldowns):
   P-47 strafe (cheap, light), Typhoon rockets (anti-armour), B-26 bomb run
   (area, suppression), C-47 paratroops & gliders (inland seizure).
4. **German strength is fixed defences + a delayed armoured counter-attack**
   (Pz IVs, then Panthers) arriving mid-morning — the player must secure a
   draw before it lands.
5. **Win condition = historical objective:** clear lanes through the draws,
   destroy/silence WN-62, WN-66 and WN-70, and hold the bluff-top road.
   **Lose condition:** the beachhead is destroyed / too many waves lost by
   the end of the morning (the moment Bradley considered evacuating Omaha).
