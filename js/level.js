/* ============================================================================
   LEVEL — "Omaha Beach, 6 June 1944"  (Operation Neptune)
   ----------------------------------------------------------------------------
   Compressed-scale reconstruction of the Omaha sector WN-60 → WN-74:
   sea → obstacle belt → sand flat → shingle/seawall → bluffs with four
   draws → inland fields, bocage and villages. North is UP (inland).
   All placements reference the asset library by id (js/assets.js).
   ========================================================================== */
(function (global) {
'use strict';

const W = 2600, H = 1500;            // world size (px)
/* Terrain bands (y down = seaward). Sea at the bottom, France at the top. */
const BANDS = {
  sea:      { y0: 1090, y1: 1500 },
  surf:     { y0: 960,  y1: 1090 },   // obstacle belt in the shallows
  beach:    { y0: 790,  y1: 960 },    // wet sand
  shingle:  { y0: 745,  y1: 790 },    // shingle bank + seawall
  sandflat: { y0: 635,  y1: 745 },    // open no-man's-land (300–400 yd IRL)
  bluff:    { y0: 505,  y1: 635 },    // 100 ft bluffs, drawn with gaps at draws
  inland:   { y0: 0,    y1: 505 },
};
const DRAWS = [
  { id:'D-1', name:'Vierville',   x: 430 },
  { id:'D-3', name:'Les Moulins', x: 1180 },
  { id:'D-1b',name:'Ruquet (E-1)',x: 1680 },
  { id:'E-3', name:'Colleville',  x: 2120 },
];
function nearDraw(x, pad){ return DRAWS.some(d=>Math.abs(d.x-x)<(pad||90)); }

/* deterministic pseudo-random so the level is identical every load */
let seed = 19440606;
function rnd(){ seed=(seed*1103515245+12345)&0x7fffffff; return seed/0x7fffffff; }
function rr(a,b){ return a+rnd()*(b-a); }

function buildLevel(){
  seed = 19440606;
  const structures=[], obstacles=[], mines=[], decor=[];

  /* ---- German strongpoints (Widerstandsnester) on the bluff line ---- */
  function strongpoint(id,name,cx,opts){
    opts=opts||{};
    structures.push({asset:'casemate75', x:cx, y:560, wn:id, wnName:name});
    if(opts.secondGun) structures.push({asset:'casemate75', x:cx+120, y:585, wn:id, wnName:name});
    structures.push({asset:'obs_bunker', x:cx-110, y:530, wn:id, wnName:name});
    structures.push({asset:'mg_bunker', x:cx-70, y:600, wn:id, wnName:name});
    structures.push({asset:'mg_bunker', x:cx+85, y:605, wn:id, wnName:name});
    structures.push({asset:'pak40', x:cx+45, y:640, wn:id, wnName:name});
    structures.push({asset:'mortar', x:cx-160, y:560, wn:id, wnName:name});
    if(opts.nebel) structures.push({asset:'nebelwerfer', x:cx+170, y:540, wn:id, wnName:name});
    for(let i=0;i<3;i++) structures.push({asset:'tobruk', x:cx-190+i*180+rr(-15,15), y:625+rr(-8,18), wn:id, wnName:name});
    // trench decor ring
    for(let i=0;i<7;i++) decor.push({kind:'trench', x:cx-200+i*62, y:575+((i%2)?26:-14)});
  }
  strongpoint('WN-74','Vierville', 430, {});
  strongpoint('WN-70','Les Moulins', 1180, {nebel:true});
  strongpoint('WN-66','St-Laurent', 1680, {});
  strongpoint('WN-62','Colleville', 2120, {secondGun:true, nebel:true}); // the famous one — hardest

  /* scattered beach defences between strongpoints */
  for(const x of [250, 800, 1450, 2400]){
    structures.push({asset:'tobruk', x:x, y:620, wn:'beach', wnName:'Beach defences'});
    structures.push({asset:'mg_bunker', x:x+70, y:595, wn:'beach', wnName:'Beach defences'});
  }
  structures.push({asset:'pak40', x:960, y:645, wn:'beach', wnName:'Beach defences'});
  structures.push({asset:'pak40', x:1920, y:645, wn:'beach', wnName:'Beach defences'});

  /* ---- Beach obstacle belt (seaward → shore), per RESEARCH §7 ---- */
  // Belgian Gates furthest out, then mined posts, hedgehogs, tetrahedra.
  for(let x=90;x<W-60;x+=92)  obstacles.push({asset:'belgian_gate', x:x+rr(-12,12), y:1035+rr(-8,8), rot:rr(-0.12,0.12)});
  for(let x=130;x<W-60;x+=118) obstacles.push({asset:'mined_post',  x:x+rr(-14,14), y:985+rr(-8,8), rot:rr(-0.3,0.3)});
  for(let x=80;x<W-60;x+=74)  obstacles.push({asset:'hedgehog',    x:x+rr(-16,16), y:935+rr(-10,10), rot:rr(0,3.1)});
  for(let x=160;x<W-60;x+=132) obstacles.push({asset:'tetrahedron', x:x+rr(-14,14), y:890+rr(-8,8), rot:rr(-0.2,0.2)});
  // a second hedgehog rank right at the shingle
  for(let x=110;x<W-60;x+=96) if(!nearDraw(x,60)) obstacles.push({asset:'hedgehog', x:x+rr(-12,12), y:825+rr(-6,6), rot:rr(0,3.1)});

  /* ---- Wire along the seawall (gaps only at the draws) ---- */
  for(let x=60;x<W-40;x+=46){
    if(nearDraw(x,70)) continue;
    obstacles.push({asset:'barbed_wire', x:x, y:758, rot:0});
  }
  /* ---- Anti-tank ditches across the draw mouths ---- */
  for(const d of DRAWS){
    for(let i=-3;i<=3;i++){ if(i===0) continue;
      obstacles.push({asset:'at_ditch', x:d.x+i*44, y:648, rot:0}); }
  }

  /* ---- Minefields ---- */
  // Teller mines: dense on the sand flat & at draw mouths, sparser inland on the road
  function tellerField(cx,cy,rad,n){
    for(let i=0;i<n;i++){
      const x=cx+rr(-rad,rad), y=cy+rr(-rad*0.4,rad*0.4);
      mines.push({asset:'teller_mine', x:x, y:y});
    }
  }
  for(const d of DRAWS) tellerField(d.x, 690, 150, 9);
  tellerField(700, 720, 220, 12); tellerField(1450, 715, 220, 12); tellerField(2380, 710, 150, 8);
  tellerField(1200, 420, 320, 12); // inland road junction
  // S-mines sprinkled on the bluff slopes (anti-personnel)
  for(let i=0;i<70;i++){
    const x=rr(80,W-80), y=rr(520,630);
    if(nearDraw(x,60)) continue;
    mines.push({asset:'smine', x:x, y:y});
  }

  /* ---- Rommel's asparagus fields inland (glider hazards) ---- */
  const asparagusFields=[{x:300,y:250,r:130},{x:1250,y:210,r:150},{x:2050,y:260,r:140},{x:800,y:330,r:100}];
  for(const f of asparagusFields){
    for(let i=0;i<26;i++){
      const a=rr(0,6.28), d=rr(0,f.r);
      obstacles.push({asset:'asparagus', x:f.x+Math.cos(a)*d, y:f.y+Math.sin(a)*d*0.7, rot:rr(0,3)});
    }
    decor.push({kind:'asparagusField', x:f.x, y:f.y, r:f.r});
  }

  /* ---- Villages, bocage, roads, trees (decor + cover) ---- */
  function village(cx,cy,n,name){
    decor.push({kind:'villageLabel', x:cx, y:cy-46, name:name});
    for(let i=0;i<n;i++) decor.push({kind:'house', x:cx+rr(-130,130), y:cy+rr(-55,55), rot:rr(-0.4,0.4), s:rr(0.85,1.25)});
  }
  village(2120,300,10,'COLLEVILLE-SUR-MER');
  village(430,290,8,'VIERVILLE-SUR-MER');
  village(1680,320,7,'ST-LAURENT');
  village(1180,350,5,'LES MOULINS');
  decor.push({kind:'church', x:2140, y:275});
  // bocage hedgerows: field boundaries inland (vehicles slowed)
  for(let i=0;i<26;i++){
    decor.push({kind:'bocage', x:rr(120,W-120), y:rr(90,470), w:rr(90,220), horiz:rnd()>0.45});
  }
  for(let i=0;i<60;i++) decor.push({kind:'tree', x:rr(60,W-60), y:rr(60,490)});

  /* ---- Allied offshore squadron (static backdrop + naval guns) ---- */
  const ships=[
    {asset:'destroyer', x:500,  y:1380, heading:0},
    {asset:'destroyer', x:1250, y:1420, heading:0},
    {asset:'destroyer', x:2000, y:1370, heading:0},
  ];

  /* ---- Objectives ---- */
  const objectives=[
    {id:'wn62', label:'Destroy WN-62 (Colleville)', wn:'WN-62', done:false},
    {id:'wn66', label:'Destroy WN-66 (St-Laurent)', wn:'WN-66', done:false},
    {id:'wn70', label:'Destroy WN-70 (Les Moulins)', wn:'WN-70', done:false},
    {id:'draws',label:'Seize 2 of 4 draws (get armour off the beach)', need:2, done:false},
    {id:'road', label:'Hold the bluff-top road with armour/infantry', done:false},
  ];

  return { W,H,BANDS,DRAWS,structures,obstacles,mines,decor,ships,objectives,
           asparagusFields };
}

/* ---- Scripted waves & timeline (game clock starts 05:30) ---- */
const WAVES=[
  { at:'05:36', do:'dd_wave',   msg:'DD Shermans launched 6 km out — swimming for Omaha… (historically most sank; the gamble is yours)' },
  { at:'06:30', do:'h_hour',    msg:'H-HOUR 06:30 — first infantry waves ashore: Dog Green, Easy Red, Fox Green…' },
  { at:'06:38', do:'wave2',     msg:'Second wave ashore with engineers, Crab flail & dozer tanks on LCTs' },
  { at:'06:52', do:'rangers',   msg:'Rangers land at the western bluff (Pointe du Hoc flank) — they can climb where others cannot' },
  { at:'07:10', do:'wave3',     msg:'LCTs beach follow-up Shermans & Fireflies' },
  { at:'07:30', do:'pz_wave',   msg:'German counter-attack: Panzer IVs from the east inland!' },
  { at:'08:05', do:'panther',   msg:'Panthers arrive — frontal armour shrugs off 75 mm. Use Fireflies, air & naval fire!' },
  { at:'08:50', do:'para_wave', msg:'German Fallschirmjäger counter-attack inland' },
  { at:'09:40', do:'tiger',     msg:'A Tiger I has been spotted on the Colleville road — rare, but catastrophic if ignored' },
  { at:'10:15', do:'wave4',     msg:'Follow-up waves ashore — the beachhead must be secure by 12:00' },
];
/* Air/naval abilities available to the player (cooldowns in seconds). */
const ABILITIES=[
  {id:'p47',      name:'P-47 Strafe',      icon:'✈', cd:18, cost:0,  desc:'8×.50 cal strafe on target (light armour)'},
  {id:'typhoon',  name:'Typhoon Rockets',  icon:'🚀', cd:30, cost:0,  desc:'Rocket salvo — anti-armour'},
  {id:'b26',      name:'B-26 Bomb Run',    icon:'💣', cd:45, cost:0,  desc:'Level bombing run — suppresses bunkers'},
  {id:'naval',    name:'Naval Bombardment',icon:'⚓', cd:50, cost:0,  desc:'Destroyer/battleship shells (danger close!)'},
  {id:'c47',      name:'Paratroop Drop',   icon:'🪂', cd:60, cost:0,  desc:'C-47 drop behind the bluffs'},
  {id:'glider',   name:'Glider Landing',   icon:'🛩', cd:70, cost:0,  desc:'Waco/Horsa gliders land inland (beware asparagus)'},
  {id:'spitfire', name:'Spitfire CAP',     icon:'🛡', cd:40, cost:0,  desc:'Air umbrella: suppresses German flak 30 s'},
];

global.LEVEL_BUILD=buildLevel; global.LEVEL_WAVES=WAVES; global.LEVEL_ABILITIES=ABILITIES;
global.LEVEL_META={ W,H,BANDS,DRAWS };
})(window);
