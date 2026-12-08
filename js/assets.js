/* ============================================================================
   D-DAY ASSET LIBRARY  —  Operation Neptune, 6 June 1944
   ----------------------------------------------------------------------------
   All sprites are drawn procedurally (top-down) so the library stays sharp
   at any zoom and variants can animate (DD screen, Crab flail, prop blur…).
   Convention: sprites face UP. The engine rotates ctx by heading+PI/2.
   Every entry carries the combat stats the engine uses — this file IS the
   balance sheet. Historical notes summarise docs/RESEARCH.md.
   ========================================================================== */
(function (global) {
'use strict';

function rr(ctx,x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}
function star(ctx,x,y,r,fill){ctx.save();ctx.fillStyle=fill;ctx.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,rad=i%2?r*0.45:r;const px=x+Math.cos(a)*rad,py=y+Math.sin(a)*rad;i?ctx.lineTo(px,py):ctx.moveTo(px,py);}ctx.closePath();ctx.fill();ctx.restore();}
function crossDE(ctx,x,y,s){ctx.save();ctx.translate(x,y);ctx.fillStyle='#e8e8e8';ctx.fillRect(-s,-s*0.32,s*2,s*0.64);ctx.fillRect(-s*0.32,-s,s*0.64,s*2);ctx.fillStyle='#222';ctx.fillRect(-s*0.62,-s*0.18,s*1.24,s*0.36);ctx.fillRect(-s*0.18,-s*0.62,s*0.36,s*1.24);ctx.restore();}
function stripes(ctx,x,y,w,h,vertical){
  // invasion stripes: 3 white / 2 black bands
  ctx.save();const cols=['#f2f2f2','#151515','#f2f2f2','#151515','#f2f2f2'];const n=5;
  for(let i=0;i<n;i++){ctx.fillStyle=cols[i];
    if(vertical) ctx.fillRect(x+w*i/n,y,w/n,h); else ctx.fillRect(x,y+h*i/n,w,h/n);}
  ctx.restore();
}

/* ---------------- generic tank painter ---------------- */
function drawTank(ctx,w,h,o){
  const u=o.unit||{}, t=o.t||0;
  // tracks
  ctx.fillStyle=o.track||'#2b2b26';
  rr(ctx,-w/2,-h/2,w*0.24,h,3);ctx.fill(); rr(ctx,w/2-w*0.24,-h/2,w*0.24,h,3);ctx.fill();
  ctx.strokeStyle='rgba(0,0,0,.45)';ctx.lineWidth=1;
  for(let y=-h/2+4;y<h/2-2;y+=5){ctx.beginPath();ctx.moveTo(-w/2+1,y);ctx.lineTo(-w/2+w*0.24-1,y);ctx.moveTo(w/2-w*0.24+1,y);ctx.lineTo(w/2-1,y);ctx.stroke();}
  // hull
  ctx.fillStyle=o.hull; rr(ctx,-w*0.34,-h/2+2,w*0.68,h-4,4);ctx.fill();
  ctx.fillStyle='rgba(255,255,255,.10)'; rr(ctx,-w*0.34,-h/2+2,w*0.68,h*0.3,4);ctx.fill();
  ctx.strokeStyle='rgba(0,0,0,.5)';ctx.lineWidth=1.2; rr(ctx,-w*0.34,-h/2+2,w*0.68,h-4,4);ctx.stroke();
  // engine deck vents
  ctx.fillStyle='rgba(0,0,0,.28)';
  for(let i=-1;i<=1;i++) ctx.fillRect(i*w*0.11-3,h*0.22,6,h*0.2);
  // turret (rotated by turret angle relative to hull)
  ctx.save();ctx.rotate(o.turret||0);
  const tw=w*(o.turretW||0.52), th=h*(o.turretH||0.5), ty=-h*0.08;
  // barrel
  ctx.fillStyle=o.barrel||'#3a3a32';ctx.fillRect(-2.2,ty-th/2-(o.barrelLen||16),4.4,(o.barrelLen||16)+th*0.4);
  if(o.muzzle) {ctx.fillRect(-3.4,ty-th/2-(o.barrelLen||16)-2,6.8,5);}
  // mantlet
  ctx.fillStyle='#22251f';rr(ctx,-6,ty-th/2-3,12,8,2);ctx.fill();
  ctx.fillStyle=o.turretColor||o.hull; rr(ctx,-tw/2,ty-th/2,tw,th,6);ctx.fill();
  ctx.strokeStyle='rgba(0,0,0,.55)';rr(ctx,-tw/2,ty-th/2,tw,th,6);ctx.stroke();
  ctx.fillStyle='rgba(255,255,255,.12)';rr(ctx,-tw/2,ty-th/2,tw,th*0.35,6);ctx.fill();
  // cupola / hatch
  ctx.fillStyle='rgba(0,0,0,.3)';ctx.beginPath();ctx.arc(tw*0.18,ty+th*0.12,4.2,0,7);ctx.fill();
  if(o.mark==='US') star(ctx,-tw*0.16,ty+th*0.1,5.2,'rgba(240,240,230,.92)');
  if(o.mark==='DE') crossDE(ctx,-tw*0.18,ty+th*0.08,4.6);
  ctx.restore();
  if(u.flash>0){ctx.save();ctx.globalAlpha=Math.min(1,u.flash*8);ctx.fillStyle='#ffd76a';ctx.beginPath();ctx.arc(0,-h*0.62,9,0,7);ctx.fill();ctx.restore();}
}

/* ---------------- generic aircraft painter (top-down, faces up) ---------------- */
function drawPlane(ctx,w,h,o){
  const u=o.unit||{}, t=o.t||0;
  ctx.lineJoin='round';
  // wings
  ctx.fillStyle=o.wing;
  ctx.beginPath();
  if(o.elliptical){ // Spitfire
    ctx.moveTo(0,-h*0.06);ctx.bezierCurveTo(w*0.42,-h*0.2,w*0.5,h*0.02,w*0.5,h*0.14);
    ctx.bezierCurveTo(w*0.3,h*0.22,0,h*0.2,0,h*0.2);
    ctx.bezierCurveTo(-w*0.3,h*0.22,-w*0.5,h*0.14,-w*0.5,h*0.02);
    ctx.bezierCurveTo(-w*0.42,-h*0.2,0,-h*0.06,0,-h*0.06);
  } else {
    ctx.moveTo(-w/2,h*0.02);ctx.lineTo(-w*0.12,-h*0.1);ctx.lineTo(-w*0.12,h*0.16);ctx.lineTo(-w/2,h*0.2);ctx.closePath();
    ctx.moveTo(w/2,h*0.02);ctx.lineTo(w*0.12,-h*0.1);ctx.lineTo(w*0.12,h*0.16);ctx.lineTo(w/2,h*0.2);ctx.closePath();
  }
  ctx.fill();ctx.strokeStyle='rgba(0,0,0,.4)';ctx.lineWidth=1;ctx.stroke();
  // invasion stripes on wings
  if(o.stripes!==false){stripes(ctx,-w*0.44,-h*0.02,w*0.17,h*0.24,true);stripes(ctx,w*0.27,-h*0.02,w*0.17,h*0.24,true);}
  // tail
  ctx.fillStyle=o.wing;
  ctx.beginPath();ctx.moveTo(-w*0.22,h*0.5);ctx.lineTo(0,h*0.34);ctx.lineTo(w*0.22,h*0.5);ctx.lineTo(w*0.13,h*0.5);ctx.lineTo(0,h*0.42);ctx.lineTo(-w*0.13,h*0.5);ctx.closePath();ctx.fill();ctx.stroke();
  // fuselage
  ctx.fillStyle=o.body;
  ctx.beginPath();ctx.moveTo(0,-h/2);
  ctx.bezierCurveTo(w*0.13,-h*0.3,w*0.12,h*0.1,w*0.08,h*0.44);
  ctx.bezierCurveTo(w*0.04,h*0.52,0,h*0.52,0,h*0.52);
  ctx.bezierCurveTo(-w*0.04,h*0.52,-w*0.08,h*0.44,-w*0.12,h*0.1);
  ctx.bezierCurveTo(-w*0.13,-h*0.3,0,-h/2,0,-h/2);ctx.fill();
  ctx.strokeStyle='rgba(0,0,0,.45)';ctx.stroke();
  if(o.stripes!==false) stripes(ctx,-w*0.085,h*0.3,w*0.17,h*0.14,true);
  // engines + props
  const engines=o.engines||[-0.2,0.2];
  engines.forEach(function(ex){
    const exx=ex*w, eyy=-h*0.08;
    ctx.fillStyle=o.body;ctx.beginPath();ctx.ellipse(exx,eyy,w*0.055,h*0.13,0,0,7);ctx.fill();ctx.stroke();
    if(o.props!==false){
      ctx.save();ctx.globalAlpha=0.35+0.12*Math.sin(t*40+exx);ctx.fillStyle='#ddd';
      ctx.fillRect(exx-1.2,eyy-h*0.16,2.4,h*0.32);ctx.restore();
    }
  });
  // canopy
  ctx.fillStyle=o.canopy||'#9fd4e8';
  ctx.beginPath();ctx.ellipse(0,-h*0.16,w*0.07,h*0.11,0,0,7);ctx.fill();
  ctx.strokeStyle='rgba(0,0,0,.35)';ctx.stroke();
  if(o.mark==='US') star(ctx,0,h*0.08,w*0.09,'rgba(240,240,230,.9)');
  if(o.rockets){ctx.fillStyle='#555';for(const s of[-1,1])for(let i=0;i<4;i++)ctx.fillRect(s*w*0.3-2,-h*0.06+i*5,4,3);}
  if(o.bombs){ctx.fillStyle='#3c3c34';for(const s of[-1,1]){ctx.beginPath();ctx.ellipse(s*w*0.24,h*0.1,3.4,6,0,0,7);ctx.fill();}}
}

/* ---------------- bunker / obstacle helpers ---------------- */
function concrete(ctx,w,h,camo){
  ctx.fillStyle='#8f8f88';rr(ctx,-w/2,-h/2,w,h,5);ctx.fill();
  ctx.strokeStyle='#5c5c56';ctx.lineWidth=2;rr(ctx,-w/2,-h/2,w,h,5);ctx.stroke();
  ctx.fillStyle='rgba(90,95,70,.55)';
  ctx.beginPath();ctx.ellipse(-w*0.22,-h*0.2,w*0.2,h*0.2,0.6,0,7);ctx.fill();
  ctx.beginPath();ctx.ellipse(w*0.25,h*0.12,w*0.16,h*0.18,-0.4,0,7);ctx.fill();
  if(camo){ctx.fillStyle='rgba(70,76,52,.5)';for(let i=0;i<5;i++){ctx.beginPath();ctx.ellipse(-w/2+8+i*(w-16)/4,-h/2+7,w*0.09,h*0.1,i,0,7);ctx.fill();}}
  ctx.fillStyle='rgba(255,255,255,.14)';rr(ctx,-w/2+3,-h/2+3,w-6,h*0.3,4);ctx.fill();
}
function embrasure(ctx,w,y){ctx.fillStyle='#141410';rr(ctx,-w*0.3,y,w*0.6,7,3);ctx.fill();ctx.fillStyle='#3a3a34';rr(ctx,-w*0.36,y-3,w*0.72,4,2);ctx.fill();}

/* ============================================================================
   THE CATALOG
   ========================================================================== */
const A = {};
function def(id,name,cat,faction,role,stats,draw,note){A[id]={id,name,cat,faction,role,note:note||'',draw,...stats};}

/* ---- Allied tanks ---- */
def('sherman','M4 Sherman (75 mm)','tank','ALLIED','Medium tank — infantry support', {hp:130,speed:52,dmg:16,rof:0.68,range:235,armor:0.35},
 (ctx,w,h,o)=>drawTank(ctx,w,h,{hull:'#5b613f',turretColor:'#646a45',track:'#33322b',barrelLen:15,mark:'US',...o}),
 'Standard Allied medium. Fast turret, good HE gun; its 75 mm struggles vs Panther/Tiger frontal armour.');
def('sherman_firefly','Sherman Firefly (17-pdr)','tank','ALLIED','Anti-tank tank', {hp:120,speed:50,dmg:38,rof:0.4,range:285,armor:0.35},
 (ctx,w,h,o)=>{drawTank(ctx,w,h,{hull:'#5f6543',turretColor:'#6a704c',track:'#33322b',barrelLen:27,muzzle:true,turretW:0.5,mark:'US',...o});
   ctx.save();ctx.rotate((o.unit&&o.unit.turret)||0);ctx.fillStyle='#4b5038';rr(ctx,-8,10,16,10,3);ctx.fill();ctx.restore();},
 'British 17-pounder up-gunning — the one Allied tank gun that kills Panthers frontally. Scarce.');
def('sherman_dd','Sherman DD (Duplex Drive)','tank','ALLIED','Amphibious tank', {hp:115,speed:44,dmg:16,rof:0.68,range:235,armor:0.3,swims:true},
 (ctx,w,h,o)=>{const u=o.unit||{};const raised=u.ddScreen!==false;
   if(raised){ctx.save();ctx.fillStyle='#7a7d63';rr(ctx,-w/2-4,-h/2-5,w+8,h+10,6);ctx.fill();ctx.strokeStyle='#4c4f3c';ctx.lineWidth=2;rr(ctx,-w/2-4,-h/2-5,w+8,h+10,6);ctx.stroke();
     ctx.strokeStyle='rgba(0,0,0,.35)';for(let x=-w/2;x<=w/2;x+=8){ctx.beginPath();ctx.moveTo(x,-h/2-5);ctx.lineTo(x,h/2+5);ctx.stroke();}ctx.restore();}
   drawTank(ctx,w,h,{hull:'#5b613f',turretColor:'#646a45',track:'#33322b',barrelLen:15,mark:'US',...o});},
 'Canvas flotation screen + propellers. Swims ashore past the obstacle belt — but heavy seas swamped most DDs at Omaha.');
def('sherman_crab','Sherman Crab (flail)','tank','ALLIED','Mine-clearing flail tank', {hp:135,speed:36,dmg:13,rof:0.6,range:225,armor:0.35,clearsMines:true},
 (ctx,w,h,o)=>{drawTank(ctx,w,h,{hull:'#565c3c',turretColor:'#5f6543',track:'#33322b',barrelLen:15,mark:'US',...o});
   const u=o.unit||{},t=o.t||0,spin=u.flail? (t*18)%6.28 : 0.6;
   ctx.save();ctx.translate(0,-h/2-8);ctx.rotate(spin);
   ctx.fillStyle='#6e6e66';ctx.fillRect(-w*0.52,-3,w*1.04,6);
   ctx.strokeStyle='#222';ctx.lineWidth=1.6;
   for(let x=-w*0.5;x<=w*0.5;x+=7){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+4,9);ctx.stroke();ctx.fillStyle='#333';ctx.beginPath();ctx.arc(x+4,9,2,0,7);ctx.fill();}
   ctx.restore();
   ctx.fillStyle='#3c3c34';ctx.fillRect(-w*0.3,-h/2-1,5,10);ctx.fillRect(w*0.3-5,-h/2-1,5,10);},
 'Rotating chain flail beats buried mines loose ahead of the tank. A Hobart "Funny" — used mainly on British beaches.');
def('churchill_avre','Churchill AVRE','tank','ALLIED','Assault Vehicle Royal Engineers', {hp:190,speed:30,dmg:55,rof:0.22,range:200,armor:0.55,bunkerBuster:true},
 (ctx,w,h,o)=>{drawTank(ctx,w,h,{hull:'#4e5638',turretColor:'#57603f',track:'#2e2d27',barrelLen:8,turretW:0.56,turretH:0.42,mark:'US',...o});
   // fascine bundle on front + Petard stub
   ctx.fillStyle='#8a6f45';for(let i=0;i<5;i++){ctx.beginPath();ctx.ellipse(-w*0.3+i*w*0.15,-h/2+4,w*0.09,4,0,0,7);ctx.fill();}
   ctx.strokeStyle='#5d4a2c';for(let i=0;i<5;i++){ctx.beginPath();ctx.ellipse(-w*0.3+i*w*0.15,-h/2+4,w*0.09,4,0,0,7);ctx.stroke();}},
 '290 mm Petard spigot mortar fires a 40 lb "flying dustbin" to demolish bunkers. Very heavy armour, very slow.');
def('sherman_dozer','Sherman Dozer','tank','ALLIED','Bulldozer tank', {hp:130,speed:44,dmg:14,rof:0.65,range:225,armor:0.4,clearsObstacles:true},
 (ctx,w,h,o)=>{drawTank(ctx,w,h,{hull:'#5b613f',turretColor:'#646a45',track:'#33322b',barrelLen:15,mark:'US',...o});
   ctx.fillStyle='#77705a';rr(ctx,-w*0.55,-h/2-7,w*1.1,9,2);ctx.fill();ctx.strokeStyle='#454138';rr(ctx,-w*0.55,-h/2-7,w*1.1,9,2);ctx.stroke();},
 'Armoured bulldozer blade shoves aside hedgehogs, gates and wire. The Funnies-type the US actually used on D-Day.');

/* ---- German tanks ---- */
def('pz4','Panzer IV Ausf. H','tank','GERMAN','Medium tank', {hp:150,speed:46,dmg:24,rof:0.45,range:255,armor:0.42},
 (ctx,w,h,o)=>drawTank(ctx,w,h,{hull:'#5a5f4e',turretColor:'#646857',track:'#2c2c28',barrelLen:21,muzzle:true,mark:'DE',...o}),
 'The Wehrmacht\u2019s 1944 workhorse: long 75 mm gun, skirt armour. Standard Normandy counter-attack tank.');
def('panther','Panther Ausf. A','tank','GERMAN','Heavy-medium tank', {hp:240,speed:48,dmg:36,rof:0.38,range:295,armor:0.68},
 (ctx,w,h,o)=>drawTank(ctx,w,h,{hull:'#53584a',turretColor:'#5d6252',track:'#2a2a26',barrelLen:28,muzzle:true,turretW:0.54,mark:'DE',...o}),
 'Sloped 100 mm glacis + high-velocity 75 mm that penetrates any Sherman. Only ~6,000 built — quality vs Allied numbers.');
def('tiger','Tiger I','tank','GERMAN','Heavy tank (rare)', {hp:360,speed:34,dmg:52,rof:0.3,range:310,armor:0.78},
 (ctx,w,h,o)=>drawTank(ctx,w,h,{hull:'#4c5044',turretColor:'#565a4c',track:'#262622',barrelLen:30,muzzle:true,turretW:0.6,turretH:0.54,mark:'DE',...o}),
 '88 mm gun, very heavy armour. Rare in Normandy on D-Day itself — included as a late heavy counter-attack.');

/* ---- Aircraft ---- */
def('p47','P-47 Thunderbolt','aircraft','ALLIED','Fighter-bomber sortie', {hp:90,speed:230,dmg:20,rof:3.2,range:60,armor:0.3},
 (ctx,w,h,o)=>drawPlane(ctx,w,h,{body:'#6b6f66',wing:'#5c6058',engines:[-0.09],mark:'US',bombs:true,...o}),
 '"Jug": huge, rugged, 8×.50 cal + bombs. Strafed and bombed Normandy all day, absorbing flak damage.');
def('typhoon','Hawker Typhoon','aircraft','ALLIED','Rocket fighter-bomber', {hp:85,speed:235,dmg:34,rof:1.4,range:70,armor:0.3},
 (ctx,w,h,o)=>drawPlane(ctx,w,h,{body:'#5d6455',wing:'#4e5448',engines:[-0.09],mark:'US',rockets:true,...o}),
 'Feared 8-rocket salvos made it the Allies\u2019 premier tank-buster and close-air-support aircraft.');
def('spitfire','Spitfire Mk IX','aircraft','ALLIED','Fighter / CAP umbrella', {hp:70,speed:250,dmg:10,rof:3.5,range:60,armor:0.15,suppressAA:true},
 (ctx,w,h,o)=>drawPlane(ctx,w,h,{body:'#707a68',wing:'#626b5a',engines:[-0.07],elliptical:true,mark:'US',...o}),
 'Elliptical-wing air-superiority fighter. 55 Spitfire squadrons flew the invasion air umbrella.');
def('b26','B-26 Marauder','aircraft','ALLIED','Medium bomber', {hp:150,speed:205,dmg:65,rof:0.5,range:90,armor:0.3},
 (ctx,w,h,o)=>drawPlane(ctx,w,h,{body:'#666a5e',wing:'#585c52',engines:[-0.22,0.22],mark:'US',...o}),
 'Twin-engine medium bomber flying low along the shore; ~300 bombed Utah just before H-Hour.');
def('c47','C-47 Skytrain','aircraft','ALLIED','Paratroop transport', {hp:140,speed:180,dmg:0,rof:0,range:0,armor:0.2,dropsParatroops:true},
 (ctx,w,h,o)=>drawPlane(ctx,w,h,{body:'#6a6d60',wing:'#5a5e54',engines:[-0.24,0.24],mark:'US',...o}),
 '821 C-47s carried 13,348 US paratroopers on the night of 5/6 June in "Vee-of-Vees" at 500–1,000 ft.');
def('waco','Waco CG-4A Glider','aircraft','ALLIED','Troop/cargo glider', {hp:60,speed:150,dmg:0,rof:0,range:0,armor:0.05,glider:true},
 (ctx,w,h,o)=>drawPlane(ctx,w,h,{body:'#8a8668',wing:'#7a765c',engines:[],props:false,canopy:'#cfc9a8',mark:'US',...o}),
 'Carried 13 troops, or a jeep, or a 75 mm howitzer. Silent, vulnerable — and decisive when it landed intact.');
def('horsa','Airspeed Horsa Glider','aircraft','ALLIED','Large troop glider', {hp:90,speed:150,dmg:0,rof:0,range:0,armor:0.05,glider:true},
 (ctx,w,h,o)=>{ctx.save();ctx.scale(1.25,1.35);drawPlane(ctx,w,h,{body:'#7d7a5e',wing:'#6e6b52',engines:[],props:false,canopy:'#cfc9a8',mark:'US',...o});ctx.restore();},
 'Larger British glider: up to 25 troops, jeeps or a 6-pdr AT gun. 300+ Horsas landed on D-Day.');

/* ---- Bunkers & fixed guns (face the sea = down-screen) ---- */
function bunkerDraw(kind){return function(ctx,w,h,o){
  const u=o.unit||{};
  concrete(ctx,w,h,true);
  if(kind==='casemate'){
    // gun barrel protruding seaward (down)
    ctx.fillStyle='#33332e';ctx.fillRect(-3.4,h/2-2,6.8,20);
    ctx.fillStyle='#222';ctx.beginPath();ctx.arc(0,h/2+17,4.4,0,7);ctx.fill();
    embrasure(ctx,w*0.8,h/2-9);
    ctx.fillStyle='rgba(0,0,0,.28)';ctx.beginPath();ctx.arc(-w*0.22,-h*0.14,7,0,7);ctx.fill(); // vent dome
    // reused tank-turret ring (VK 30.01 turret with 75mm L/24 at some WN positions)
    ctx.strokeStyle='#6d6d66';ctx.lineWidth=3;ctx.beginPath();ctx.arc(w*0.24,-h*0.2,w*0.16,0,7);ctx.stroke();
  } else if(kind==='mg'){
    embrasure(ctx,w*0.72,h/2-10);
    ctx.fillStyle='#222';ctx.fillRect(-1.6,h/2-4,3.2,13); // MG barrel
    ctx.fillStyle='rgba(0,0,0,.25)';rr(ctx,-w*0.3,-h*0.32,w*0.6,h*0.26,4);ctx.fill();
  } else if(kind==='obs'){
    ctx.fillStyle='#7c7c74';ctx.beginPath();ctx.arc(0,0,w*0.24,0,7);ctx.fill();ctx.strokeStyle='#555';ctx.stroke();
    ctx.fillStyle='#141410';ctx.beginPath();ctx.arc(0,h*0.08,w*0.1,0,7);ctx.fill();
    ctx.fillStyle='#8f8f88';ctx.beginPath();ctx.arc(0,-w*0.05,w*0.09,0,7);ctx.fill();
    embrasure(ctx,w*0.5,h/2-9);
  }
  if(u&&u.suppressed>0){ctx.fillStyle='rgba(255,210,90,.85)';ctx.font='bold 13px sans-serif';ctx.textAlign='center';ctx.fillText('✦',0,-h/2-4);}
};}
def('casemate75','75 mm Gun Casemate (H669)','bunker','GERMAN','WN strongpoint core', {hp:300,speed:0,dmg:20,rof:0.2,range:255,armor:0.85,bunker:true},
 bunkerDraw('casemate'),'Steel-reinforced concrete casemate. WN-62 had two H669s; some positions reused VK 30.01 tank turrets. Needs AVRE/naval fire or suppression + assault.');
def('mg_bunker','MG Pillbox','bunker','GERMAN','Machine-gun bunker', {hp:190,speed:0,dmg:4,rof:1.8,range:215,armor:0.75,bunker:true},
 bunkerDraw('mg'),'Interlocking MG fire across the beach — the weapon that made Omaha\u2019s open sand so deadly. Suppression silences it while shells fall.');
def('obs_bunker','Observation Bunker','bunker','GERMAN','Fire-direction bunker', {hp:230,speed:0,dmg:3,rof:1,range:340,armor:0.8,bunker:true,spotter:true},
 bunkerDraw('obs'),'Cupola observation post (e.g. Pointe du Hoc H636). While it stands, German artillery ranges accurately. Kill it to blind the strongpoint.');
def('tobruk','Tobruk MG Pit','bunker','GERMAN','Open MG ring pit', {hp:65,speed:0,dmg:4,rof:1.5,range:210,armor:0.3,bunker:true},
 (ctx,w,h,o)=>{ctx.fillStyle='#6d6a5e';ctx.beginPath();ctx.arc(0,0,w/2,0,7);ctx.fill();
   ctx.fillStyle='#3c3a32';ctx.beginPath();ctx.arc(0,0,w*0.36,0,7);ctx.fill();
   ctx.strokeStyle='#8f8f88';ctx.lineWidth=4;ctx.beginPath();ctx.arc(0,0,w*0.46,0,7);ctx.stroke();
   ctx.fillStyle='#222';ctx.fillRect(-2,w*0.18,4,13);
   ctx.fillStyle='#4a4a42';ctx.beginPath();ctx.arc(0,-w*0.1,4,0,7);ctx.fill();},
 'Small open concrete ring for a single MG or mortar — cheap, numerous (85 MG nests at Omaha), vulnerable to HE.');
def('pak40','PaK 40 — 75 mm AT Gun','bunker','GERMAN','Anti-tank gun pit', {hp:80,speed:0,dmg:24,rof:0.34,range:250,armor:0.25,bunker:true},
 (ctx,w,h,o)=>{ctx.fillStyle='#5c5c54';ctx.beginPath();ctx.ellipse(0,0,w*0.42,h*0.3,0,0,7);ctx.fill();
   ctx.fillStyle='#4a4a40';ctx.beginPath();ctx.moveTo(-w*0.4,h*0.16);ctx.lineTo(0,-h*0.05);ctx.lineTo(w*0.4,h*0.16);ctx.lineTo(w*0.4,h*0.3);ctx.lineTo(-w*0.4,h*0.3);ctx.closePath();ctx.fill(); // shield
   ctx.fillStyle='#2c2c28';ctx.fillRect(-3,-4,6,h*0.62);ctx.fillStyle='#1a1a18';ctx.beginPath();ctx.arc(0,h*0.6,4,0,7);ctx.fill();
   ctx.fillStyle='#3a3a34';ctx.beginPath();ctx.arc(0,-2,5,0,7);ctx.fill();},
 'The beach\u2019s real tank-killer on D-Day: 18 AT guns at Omaha. Open pit — deadly but fragile.');
def('mortar','50 mm Mortar Pit','bunker','GERMAN','Mortar position', {hp:55,speed:0,dmg:6,rof:0.38,range:300,armor:0.2,bunker:true,indirect:true},
 (ctx,w,h,o)=>{ctx.fillStyle='#6d6a5e';ctx.beginPath();ctx.arc(0,0,w/2,0,7);ctx.fill();
   ctx.fillStyle='#333128';ctx.beginPath();ctx.arc(0,0,w*0.34,0,7);ctx.fill();
   ctx.save();ctx.rotate(0.7);ctx.fillStyle='#222';rr(ctx,-3,-h*0.3,6,h*0.4,3);ctx.fill();ctx.restore();
   ctx.fillStyle='#8f8f88';for(let i=0;i<4;i++){ctx.beginPath();ctx.arc(-w*0.28+i*w*0.18,h*0.3,3.4,0,7);ctx.fill();}},
 'Mortars registered on the shingle and seawall dropped bombs on troops pinned there — indirect fire in-game.');
def('nebelwerfer','Nebelwerfer 41','bunker','GERMAN','Rocket launcher', {hp:70,speed:0,dmg:10,rof:0.22,range:320,armor:0.25,bunker:true,indirect:true},
 (ctx,w,h,o)=>{ctx.fillStyle='#55554c';rr(ctx,-w*0.42,-h*0.3,w*0.84,h*0.6,4);ctx.fill();
   for(let r=0;r<2;r++)for(let c=0;c<3;c++){ctx.fillStyle='#1c1c1a';ctx.beginPath();ctx.arc(-w*0.24+c*w*0.24,-h*0.12+r*h*0.26,6.5,0,7);ctx.fill();ctx.strokeStyle='#8a8a80';ctx.lineWidth=2;ctx.stroke();}
   ctx.fillStyle='#3a3a34';ctx.fillRect(-3,h*0.3,6,10);},
 'Six-barrel 150 mm rocket projector. Area weapon — its scream announced every barrage onto the beach.');

/* ---- Obstacles & mines ---- */
def('hedgehog','Czech Hedgehog','obstacle','GERMAN','Beach obstacle', {hp:9999,speed:0,dmg:0,rof:0,range:0,armor:1,blocks:true,vehicleBlock:true},
 (ctx,w,h,o)=>{ctx.strokeStyle='#4c4c46';ctx.lineWidth=5;ctx.lineCap='round';
   const ends=[[0,-1],[0.87,0.5],[-0.87,0.5],[0.3,0.15],[-0.3,-0.2]];
   ctx.beginPath();ctx.moveTo(0,0);
   ends.forEach(e=>{ctx.moveTo(0,0);ctx.lineTo(e[0]*w*0.48,e[1]*h*0.48);});ctx.stroke();
   ctx.fillStyle='#33332e';ctx.beginPath();ctx.arc(0,0,4.5,0,7);ctx.fill();
   ctx.strokeStyle='rgba(255,255,255,.25)';ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(-2,-2);ctx.lineTo(-w*0.3,-h*0.34);ctx.stroke();},
 'Three steel rails welded at the centre. Impales landing craft, stops tanks dead — gaps between hedgehogs were pre-sighted by AT guns.');
def('belgian_gate','Belgian Gate (Element C)','obstacle','GERMAN','Beach obstacle', {hp:9999,speed:0,dmg:0,rof:0,range:0,armor:1,blocks:true,vehicleBlock:true},
 (ctx,w,h,o)=>{ctx.strokeStyle='#56564e';ctx.lineWidth=4;rr(ctx,-w/2,-h*0.32,w,h*0.64,3);ctx.stroke();
   ctx.lineWidth=2.4;for(let i=1;i<5;i++){ctx.beginPath();ctx.moveTo(-w/2+i*w/5,-h*0.32);ctx.lineTo(-w/2+i*w/5,h*0.32);ctx.stroke();}
   ctx.beginPath();ctx.moveTo(-w/2,-h*0.1);ctx.lineTo(w/2,-h*0.1);ctx.moveTo(-w/2,h*0.12);ctx.lineTo(w/2,h*0.12);ctx.stroke();
   ctx.fillStyle='#6d6d64';ctx.beginPath();ctx.arc(-w*0.3,h*0.36,4,0,7);ctx.arc(w*0.3,h*0.36,4,0,7);ctx.fill();},
 'Welded steel frame up to 10 ft tall and 3 tons, on concrete rollers — the furthest-seaward obstacle line, prongs sometimes mine-tipped.');
def('tetrahedron','Tetrahedral Obstacle','obstacle','GERMAN','Beach obstacle', {hp:9999,speed:0,dmg:0,rof:0,range:0,armor:1,blocks:true,vehicleBlock:true},
 (ctx,w,h,o)=>{ctx.strokeStyle='#4c4c46';ctx.lineWidth=4.4;ctx.lineJoin='round';
   ctx.beginPath();ctx.moveTo(0,-h*0.44);ctx.lineTo(w*0.44,h*0.36);ctx.lineTo(-w*0.44,h*0.36);ctx.closePath();ctx.stroke();
   ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(0,-h*0.44);ctx.lineTo(0,h*0.36);ctx.moveTo(-w*0.44,h*0.36);ctx.lineTo(w*0.2,-h*0.02);ctx.lineTo(w*0.44,h*0.36);ctx.stroke();},
 'Pyramid frame with up to three mines on the seaward leg, at several heights to strike a landing craft\u2019s bow or keel.');
def('mined_post','Hemmbalken + Teller Mine','obstacle','GERMAN','Mined beach obstacle', {hp:9999,speed:0,dmg:55,rof:0,range:26,armor:1,blocks:true,mine:true},
 (ctx,w,h,o)=>{ctx.strokeStyle='#6d5a3c';ctx.lineWidth=7;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-w*0.2,h*0.42);ctx.lineTo(w*0.16,-h*0.3);ctx.stroke();
   ctx.strokeStyle='#59482e';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-w*0.2,h*0.42);ctx.lineTo(w*0.16,-h*0.3);ctx.stroke();
   // Teller mine on top
   ctx.fillStyle='#4a4a42';ctx.beginPath();ctx.arc(w*0.16,-h*0.32,7.5,0,7);ctx.fill();ctx.strokeStyle='#222';ctx.lineWidth=1.4;ctx.stroke();
   ctx.fillStyle='#2c2c28';ctx.beginPath();ctx.arc(w*0.16,-h*0.32,3,0,7);ctx.fill();},
 'Angled log/rail driven into the sand, Teller mine bolted to its top. A landing craft striking at high tide detonates it under the hull.');
def('teller_mine','Teller Mine (AT)','obstacle','GERMAN','Buried anti-tank mine', {hp:9999,speed:0,dmg:55,rof:0,range:20,armor:1,mine:true},
 (ctx,w,h,o)=>{const u=o.unit||{};const revealed=u.revealed||(o&&o.revealed);
   ctx.fillStyle=revealed?'#55554c':'rgba(90,80,60,0.0)';
   ctx.beginPath();ctx.arc(0,0,8,0,7);ctx.fill();
   if(revealed){ctx.strokeStyle='#2c2c28';ctx.lineWidth=1.6;ctx.stroke();
     ctx.fillStyle='#33332e';ctx.beginPath();ctx.arc(0,0,3.4,0,7);ctx.fill();
     ctx.beginPath();ctx.moveTo(0,-8);ctx.lineTo(0,8);ctx.moveTo(-8,0);ctx.lineTo(8,0);ctx.stroke();}},
 'Buried AT mine: ~11 lb of explosive under ~330 lb pressure — blows tracks off a tank. Toggle "Reveal mines" to see them; Crabs & engineers clear lanes.');
def('smine','S-Mine (AP)','obstacle','GERMAN','Buried anti-personnel mine', {hp:9999,speed:0,dmg:16,rof:0,range:16,armor:1,mine:true,antiInfantry:true},
 (ctx,w,h,o)=>{const u=o.unit||{};const revealed=u.revealed||(o&&o.revealed);
   if(!revealed) return;
   ctx.fillStyle='#5c5c54';ctx.beginPath();ctx.arc(0,0,4,0,7);ctx.fill();
   ctx.strokeStyle='#333';ctx.lineWidth=1.4;for(let i=0;i<3;i++){const a=i*2.1;ctx.beginPath();ctx.moveTo(Math.cos(a)*4,Math.sin(a)*4);ctx.lineTo(Math.cos(a)*8,Math.sin(a)*8);ctx.stroke();}},
 'Bounding anti-personnel mine sown on the bluffs. Little threat to tanks — deadly to infantry squads and engineers.');
def('barbed_wire','Barbed / Concertina Wire','obstacle','GERMAN','Beach obstacle', {hp:9999,speed:0,dmg:0,rof:0,range:0,armor:1,blocks:true,infantryBlock:true},
 (ctx,w,h,o)=>{ctx.strokeStyle='#3f3f3a';ctx.lineWidth=2;
   for(let r=-1;r<=1;r++){ctx.beginPath();for(let x=-w/2;x<=w/2;x+=5){const y=r*h*0.22+Math.sin(x*0.5+r)*3;x===-w/2?ctx.moveTo(x,y):ctx.lineTo(x,y);}ctx.stroke();}
   ctx.fillStyle='#222';for(let x=-w/2+3;x<w/2;x+=9)for(let r=-1;r<=1;r++){ctx.fillRect(x,r*h*0.22-1,2,2);}},
 'Loose concertina wire at the seawall — harder to cross tangled than taut. Bangalore torpedoes and dozer blades opened gaps.');
def('asparagus','Rommel\u2019s Asparagus','obstacle','GERMAN','Air-landing obstacle', {hp:9999,speed:0,dmg:40,rof:0,range:18,armor:1,blocks:true,antiGlider:true},
 (ctx,w,h,o)=>{ctx.fillStyle='#6d5a3c';ctx.beginPath();ctx.arc(0,0,5,0,7);ctx.fill();
   ctx.strokeStyle='#59482e';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(w*0.3,-h*0.34);ctx.stroke();
   ctx.fillStyle='#4a4a42';ctx.beginPath();ctx.arc(w*0.3,-h*0.34,4.4,0,7);ctx.fill();},
 '4–5 m poles (every third mine-tipped) planted in inland fields to wreck gliders and paratroopers. Drop zones marked red are covered by these.');
def('at_ditch','Anti-Tank Ditch','obstacle','GERMAN','Terrain barrier', {hp:9999,speed:0,dmg:0,rof:0,range:0,armor:1,blocks:true,vehicleBlock:true},
 (ctx,w,h,o)=>{ctx.fillStyle='#4a4234';rr(ctx,-w/2,-h*0.3,w,h*0.6,6);ctx.fill();
   ctx.fillStyle='#2e2a22';rr(ctx,-w/2+4,-h*0.18,w-8,h*0.36,5);ctx.fill();
   ctx.fillStyle='rgba(255,255,255,.12)';ctx.fillRect(-w/2+4,-h*0.18,w-8,3);},
 'Two-metre ditch behind the seawall, pre-registered by mortars and AT guns. Tanks must find a crossing at a draw or be bridged.');

/* ---- Ships ---- */
def('lcvp','LCVP Higgins Boat','ship','ALLIED','Landing craft', {hp:90,speed:55,dmg:0,rof:0,range:0,armor:0.2,amphibious:true},
 (ctx,w,h,o)=>{ctx.fillStyle='#5c6058';rr(ctx,-w*0.4,-h/2,w*0.8,h,5);ctx.fill();ctx.strokeStyle='#33352f';ctx.lineWidth=1.6;rr(ctx,-w*0.4,-h/2,w*0.8,h,5);ctx.stroke();
   ctx.fillStyle='#46483f';rr(ctx,-w*0.34,-h/2+3,w*0.68,h*0.22,3);ctx.fill(); // bow ramp
   ctx.fillStyle='#3a3c36';for(let i=0;i<6;i++)ctx.fillRect(-w*0.26,-h*0.16+i*h*0.11,w*0.52,3);
   star(ctx,0,h*0.3,5,'rgba(240,240,230,.85)');},
 'The shallow-draft Higgins boat that put infantry on the sand. 32-man assault sections, one per craft.');
def('lct','LCT — Landing Craft, Tank','ship','ALLIED','Tank landing craft', {hp:220,speed:42,dmg:0,rof:0,range:0,armor:0.35,amphibious:true},
 (ctx,w,h,o)=>{ctx.fillStyle='#54584e';rr(ctx,-w*0.44,-h/2,w*0.88,h,4);ctx.fill();ctx.strokeStyle='#2f312c';ctx.lineWidth=2;rr(ctx,-w*0.44,-h/2,w*0.88,h,4);ctx.stroke();
   ctx.fillStyle='#40423a';rr(ctx,-w*0.38,-h/2+3,w*0.76,h*0.16,3);ctx.fill();
   ctx.fillStyle='#4e5244';for(let i=0;i<3;i++)rr(ctx,-w*0.3+i*w*0.22,h*0.02,w*0.16,h*0.3,3),ctx.fill();
   ctx.fillStyle='#3c3e36';rr(ctx,-w*0.2,h*0.34,w*0.4,h*0.12,2);ctx.fill();},
 'Flat-bottomed tank landing craft — beached bow-first so Shermans could drive straight off the ramp.');
def('destroyer','Fletcher-class Destroyer','ship','ALLIED','Naval gunfire support', {hp:420,speed:36,dmg:48,rof:0.5,range:900,armor:0.35},
 (ctx,w,h,o)=>{
   // long narrow hull, bow up
   ctx.fillStyle='#6a7076';ctx.beginPath();
   ctx.moveTo(0,-h/2);ctx.bezierCurveTo(w*0.32,-h*0.3,w*0.3,h*0.25,w*0.2,h/2);
   ctx.lineTo(-w*0.2,h/2);ctx.bezierCurveTo(-w*0.3,h*0.25,-w*0.32,-h*0.3,0,-h/2);ctx.fill();
   ctx.strokeStyle='#3c4148';ctx.lineWidth=1.6;ctx.stroke();
   ctx.fillStyle='rgba(255,255,255,.22)';ctx.fillRect(-w*0.16,-h*0.42,w*0.1,h*0.8);
   // turrets fore & aft (twin 5-inch mounts)
   ctx.fillStyle='#565c62';
   rr(ctx,-w*0.16,-h*0.34,w*0.32,h*0.12,3);ctx.fill();rr(ctx,-w*0.16,h*0.22,w*0.32,h*0.12,3);ctx.fill();
   ctx.strokeStyle='#2c3036';ctx.lineWidth=1.4;rr(ctx,-w*0.16,-h*0.34,w*0.32,h*0.12,3);ctx.stroke();rr(ctx,-w*0.16,h*0.22,w*0.32,h*0.12,3);ctx.stroke();
   ctx.fillStyle='#222';ctx.fillRect(-1.6,-h*0.42,3.2,10);ctx.fillRect(-1.6,h*0.3,3.2,10);
   // bridge / superstructure amidships
   ctx.fillStyle='#787f86';rr(ctx,-w*0.2,-h*0.08,w*0.4,h*0.2,3);ctx.fill();ctx.strokeStyle='#3c4148';rr(ctx,-w*0.2,-h*0.08,w*0.4,h*0.2,3);ctx.stroke();
   ctx.fillStyle='#2c3036';ctx.fillRect(-w*0.12,-h*0.02,w*0.24,4);
   // funnel
   ctx.fillStyle='#4c5258';rr(ctx,-w*0.1,h*0.13,w*0.2,h*0.08,2);ctx.fill();
   star(ctx,0,-h*0.18,4.4,'rgba(240,240,230,.9)');
   // wake
   ctx.strokeStyle='rgba(255,255,255,.4)';ctx.lineWidth=2;
   ctx.beginPath();ctx.moveTo(-w*0.22,h*0.2);ctx.lineTo(-w*0.34,h/2+7);ctx.moveTo(w*0.22,h*0.2);ctx.lineTo(w*0.34,h/2+7);ctx.stroke();},
 'Destroyers closed to point-blank range off Omaha by 09:50 and fired into strongpoints over open sights. In-game: the Naval Bombardment ability (danger close to friendlies).');

/* ---- Infantry ---- */
function drawSquad(ctx,w,h,o){
  const cols=o.cols||['#6a6a52','#5d5d49','#77775e'];
  const spots=[[-0.3,-0.25],[0.28,-0.3],[0,0.05],[-0.32,0.3],[0.3,0.28]];
  spots.forEach(function(s,i){
    const x=s[0]*w,y=s[1]*h;
    ctx.fillStyle=cols[i%3];ctx.beginPath();ctx.arc(x,y,4.6,0,7);ctx.fill();
    ctx.fillStyle=o.helmet||'#4c4c3e';ctx.beginPath();ctx.arc(x,y,3.1,0,7);ctx.fill();
    ctx.strokeStyle='#2c2c24';ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+6,y-4);ctx.stroke();
  });
}
def('infantry','Rifle Squad','infantry','ALLIED','Assault infantry', {hp:80,speed:34,dmg:5,rof:1.6,range:150,armor:0.05,infantry:true},
 (ctx,w,h,o)=>drawSquad(ctx,w,h,{helmet:'#54543f',...o}),
 'A 32-man assault section abstracted to a squad. Crosses the sand flat, climbs bluffs, clears bunkers at close range.');
def('rangers','US Rangers','infantry','ALLIED','Elite assault infantry', {hp:92,speed:40,dmg:8,rof:2,range:165,armor:0.08,infantry:true,climbs:true},
 (ctx,w,h,o)=>drawSquad(ctx,w,h,{helmet:'#4a4636',cols:['#5d5a44','#6d6850','#4f4c3a'],...o}),
 'Pointe du Hoc Rangers: scaled 100 ft cliffs on D-Day morning. In-game they ignore bluff/ditch penalties.');
def('engineers','Combat Engineers','infantry','ALLIED','Mine/obstacle clearance', {hp:72,speed:32,dmg:4,rof:1.4,range:140,armor:0.08,infantry:true,clearsMines:true,clearsObstacles:true},
 (ctx,w,h,o)=>{drawSquad(ctx,w,h,{helmet:'#5a5340',...o});
   ctx.fillStyle='#8a7a52';rr(ctx,-w*0.5,h*0.28,w,5,2);ctx.fill();},
 'Naval demolition & engineer teams cleared lanes through obstacles and mines under fire — the men who made the beach usable.');
def('paratrooper','Paratrooper','infantry','ALLIED','Airborne infantry', {hp:62,speed:36,dmg:6,rof:1.8,range:155,armor:0.05,infantry:true},
 (ctx,w,h,o)=>{const u=o.unit||{};
   if(u.airborne){ // canopy view
     ctx.fillStyle='#d8d2b8';ctx.beginPath();ctx.arc(0,0,w*0.52,0,7);ctx.fill();
     ctx.strokeStyle='#9a9478';ctx.lineWidth=1.4;ctx.beginPath();ctx.arc(0,0,w*0.52,0,7);ctx.stroke();
     for(let i=0;i<6;i++){const a=i*Math.PI/3;ctx.beginPath();ctx.moveTo(Math.cos(a)*w*0.5,Math.sin(a)*w*0.5);ctx.lineTo(0,0);ctx.stroke();}
     ctx.fillStyle='#6a6a52';ctx.beginPath();ctx.arc(0,0,4,0,7);ctx.fill();
   } else drawSquad(ctx,w,h,{helmet:'#54543f',...o});},
 'Dropped by C-47 from 500–1,000 ft after midnight to seize causeways and bridges behind Utah. Scattered drops are modelled with landing scatter.');
def('fallschirmjager','Fallschirmjäger Squad','infantry','GERMAN','German paratroop infantry', {hp:66,speed:36,dmg:7,rof:1.9,range:160,armor:0.06,infantry:true},
 (ctx,w,h,o)=>drawSquad(ctx,w,h,{helmet:'#3f4238',cols:['#5a5d4e','#4e5244','#66685a'],...o}),
 'German airborne infantry thrown in as inland counter-attack troops once the beachhead threatens the bluff line.');

/* ---------------- assemble & export ---------------- */
const CATS=['tank','aircraft','bunker','obstacle','ship','infantry'];
const CAT_LABEL={tank:'Tanks & AFVs',aircraft:'Aircraft',bunker:'Bunkers & Fixed Guns',obstacle:'Obstacles & Mines',ship:'Ships & Landing Craft',infantry:'Infantry'};
global.ASSETS=A; global.ASSET_CATS=CATS; global.ASSET_CAT_LABEL=CAT_LABEL;
global.ASSET_LIST=CATS.flatMap(c=>Object.values(A).filter(a=>a.cat===c));
})(window);
