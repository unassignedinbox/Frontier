/* ============================================================================
   D-DAY SIMULATION ENGINE — Omaha Beach
   Real-time tactical simulation built on the asset library (js/assets.js)
   and the level data (js/level.js). See docs/RESEARCH.md for sources.
   ========================================================================== */
(function(){
'use strict';
const cv=document.getElementById('game'), ctx=cv.getContext('2d');
const mm=document.getElementById('minimap'), mmx=mm.getContext('2d');
const LEVEL=window.LEVEL_BUILD();
const W=LEVEL.W,H=LEVEL.H,BANDS=LEVEL.BANDS,DRAWS=LEVEL.DRAWS;
const $=id=>document.getElementById(id);
const clamp=(v,a,b)=>v<a?a:v>b?b:v, dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const fmtT=m=>{m=Math.floor(m);return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');};

/* ---------------- state ---------------- */
let units=[],structures=[],obstacles=[],mines=[],planes=[],projs=[],parts=[];
let bocageRects=[];
let clockMin=330; // 05:30
let speedMul=1, paused=true, started=false, gameOver=false;
let cam={x:0,y:300,z:0.55};
let selected=[], selSingle=null;
let showMines=false, armedAbility=null, aaSuppressed=0;
let casualties={A:0,G:0}, landed=0;
let dbgStats={shotsA:0,shotsG:0,deaths:[]};
let waveIdx=0, roadHoldTime=0, ddSinkChecked=new Set();
let abilityCD={}; window.LEVEL_ABILITIES.forEach(a=>abilityCD[a.id]=0);
let nextId=1;
const keys={};
let terrainCv=null;

/* ---------------- audio (tiny synth, created on first gesture) ---------------- */
let AC=null;
function initAudio(){ try{ AC=new (window.AudioContext||window.webkitAudioContext)(); }catch(e){ AC=null; } }
function boomSound(big){
  if(!AC) return;
  try{
    const t=AC.currentTime, dur=big?0.5:0.22, buf=AC.createBuffer(1,AC.sampleRate*dur,AC.sampleRate);
    const d=buf.getChannelData(0); for(let i=0;i<d.length;i++) d[i]=(Math.random()*2-1)*(1-i/d.length);
    const src=AC.createBufferSource(); src.buffer=buf;
    const f=AC.createBiquadFilter(); f.type='lowpass'; f.frequency.value=big?320:700;
    const g=AC.createGain(); g.gain.setValueAtTime(big?0.5:0.22,t); g.gain.exponentialRampToValueAtTime(0.001,t+dur);
    src.connect(f);f.connect(g);g.connect(AC.destination); src.start();
  }catch(e){}
}

/* ---------------- logging / UI helpers ---------------- */
function log(msg,cls){
  const el=$('log'), div=document.createElement('div');
  div.innerHTML='<span class="t">'+fmtT(clockMin)+'</span> '+msg;
  if(cls) div.className=cls;
  el.prepend(div);
  while(el.children.length>60) el.lastChild.remove();
}
function setHint(t){ $('hint').textContent=t; }

/* ---------------- entity factories ---------------- */
function makeUnit(asset,faction,x,y,opts){
  opts=opts||{}; const A=window.ASSETS[asset];
  const u={id:nextId++,asset:asset,faction:faction,x:x,y:y,hp:A.hp,maxhp:A.hp,
    heading:opts.heading||(faction==='ALLIED'?-Math.PI/2:Math.PI/2),turret:0,turretTarget:0,
    order:opts.order||null,goal:opts.goal||null,cd:rr2(0.3,1.2),suppressed:0,flash:0,
    state:opts.state||'idle',cargo:opts.cargo||null,airborne:!!opts.airborne,landTarget:opts.landTarget||null,
    flail:false,ddScreen:opts.ddScreen,clearTimer:0,dead:false,
    r: A.cat==='tank'?20 : A.cat==='ship'?30 : A.cat==='aircraft'?26 : 14,
    holdPos:opts.holdPos||false, wobble:Math.random()*10};
  if(u.ddScreen===undefined && asset==='sherman_dd') u.ddScreen=true;
  units.push(u); return u;
}
function rr2(a,b){return a+Math.random()*(b-a);}
function makeStructure(asset,x,y,wn,wnName){
  const A=window.ASSETS[asset];
  const s={id:nextId++,asset:asset,x:x,y:y,hp:A.hp,maxhp:A.hp,cd:rr2(0.5,2),suppressed:0,flash:0,
    wn:wn||'',wnName:wnName||'',dead:false,faction:'GERMAN',heading:Math.PI/2,turret:0,r:asset==='casemate75'?34:asset==='mg_bunker'?26:20,kind:'structure'};
  structures.push(s); return s;
}
function explosion(x,y,size){
  boomSound(size>46);
  for(let i=0;i<size*0.7;i++){
    const a=Math.random()*6.28,sp=rr2(20,size*3.2);
    parts.push({x:x,y:y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp-30,life:rr2(0.3,0.9),max:0.9,type:'fire',size:rr2(2,size*0.16)});
  }
  for(let i=0;i<size*0.45;i++) parts.push({x:x+rr2(-8,8),y:y+rr2(-8,8),vx:rr2(-14,14),vy:rr2(-42,-12),life:rr2(1,2.4),max:2.4,type:'smoke',size:rr2(4,size*0.3)});
  parts.push({x:x,y:y,vx:0,vy:0,life:0.22,max:0.22,type:'flash',size:size*1.15});
}
function splash(x,y){ parts.push({x:x,y:y,vx:0,vy:0,life:0.35,max:0.35,type:'splash',size:14}); }
function smokeTrail(x,y){ parts.push({x:x,y:y,vx:rr2(-6,6),vy:rr2(-26,-12),life:rr2(0.7,1.6),max:1.6,type:'smoke',size:rr2(3,7)}); }

/* ---------------- damage ---------------- */
function applyDamage(t,dmg,srcFaction,kind){
  if(!t||t.dead) return;
  const A=window.ASSETS[t.asset]; let d=dmg;
  d*= (1-(A.armor||0)*0.55);
  if(kind==='mg' && A.cat==='tank') d*=0.25;
  if(kind==='bunkerBuster' && t.kind==='structure') d*=2.6;
  if(kind==='rocket' && A.cat==='tank') d*=1.5;
  if(kind==='he' && A.infantry) d*=1.6;
  if(kind==='shell' && A.infantry) d*=0.55; // dispersed squads vs tank/AT shells
  if(A.infantry&&t.y>=740&&t.y<=798) d*=0.55; // shingle bank / seawall cover
  else if(A.infantry&&t.y>BANDS.sandflat.y0&&t.y<=BANDS.surf.y0) d*=0.82;
  if((kind==='he'||kind==='naval') && t.kind==='structure') d*=1.9; // bombs & heavy shells crack concrete
  if(kind==='shell' && t.kind==='structure') d*=1.5; // HE shellwork
  if(kind==='he' && A.cat==='tank') d*=1.35;
  t.lastKind=kind; t.lastSrc=srcFaction;
  t.hp-=d;
  if(t.kind==='structure'||A.cat==='tank') t.suppressed=Math.max(t.suppressed, kind==='mg'?0.7:((t.kind==='structure'&&(kind==='he'||kind==='naval'))?6.5:3.2));
  if(t.hp<=0) kill(t);
}
function splashDamage(x,y,r,dmg,srcFaction,kind,hitAll){
  explosion(x,y,clamp(r*0.9,26,90));
  const all=[...units,...structures];
  for(const t of all){
    if(t.dead) continue;
    const d=Math.hypot(t.x-x,t.y-y);
    if(d<r+t.r){
      if(!hitAll && t.faction===srcFaction) continue;
      applyDamage(t,dmg*(1-d/(r+t.r)*0.6),srcFaction,kind);
      if(t.faction==='ALLIED' && hitAll && t.hp>0) { /* friendly fire possible */ }
    }
  }
  // blast can clear wire/obstacles & detonate mines harmlessly
  for(const o of obstacles){ if(o.alive && Math.hypot(o.x-x,o.y-y)<r) o.clearHp-=70; }
  for(const m of mines){ if(m.alive && Math.hypot(m.x-x,m.y-y)<r*0.8){ m.alive=false; } }
}
function kill(t){
  t.dead=true;
  if(dbgStats.deaths.length<300) dbgStats.deaths.push({a:t.asset,f:t.faction||'GERMAN',cause:t.lastKind||'?',src:t.lastSrc||'?',x:Math.round(t.x),y:Math.round(t.y),wn:t.wn||''});
  const A=window.ASSETS[t.asset];
  if(t.kind==='structure'){
    explosion(t.x,t.y,70); log('<b>'+A.name+'</b> destroyed'+(t.wn?' ('+t.wn+')':''),'good');
    if(t.faction==='GERMAN') casualties.G++;
  } else {
    if(A.cat==='tank') explosion(t.x,t.y,58);
    else if(A.cat==='ship') { explosion(t.x,t.y,66); splash(t.x,t.y); }
    else explosion(t.x,t.y,24);
    if(t.faction==='ALLIED'){ casualties.A++; if(A.cat==='tank') log(A.name+' lost.','bad'); }
    else { casualties.G++; if(A.cat==='tank') log(A.name+' destroyed!','good'); }
    if(t.asset==='tiger') log('🐅 The Tiger is burning! The Colleville road is ours.','good');
    if(t.asset==='panther') log('Panther knocked out — frontal armour finally beaten.','good');
    units=units.filter(u=>u!==t);
    selected=selected.filter(u=>u!==t); if(selSingle===t) selSingle=null;
  }
}

/* ---------------- terrain logic ---------------- */
function nearDraw(x,pad){ return DRAWS.some(d=>Math.abs(d.x-x)<(pad||95)); }
function drawAt(x){ let best=null,bd=1e9; for(const d of DRAWS){const dd=Math.abs(d.x-x); if(dd<bd){bd=dd;best=d;}} return best; }
function terrainMods(u,x,y){
  const A=window.ASSETS[u.asset];
  let veh=1,inf=1;
  if(y>=BANDS.sea.y0){ veh=A.swims?0.68:0.12; inf=0.5; }
  else if(y>=BANDS.surf.y0){ veh=A.swims?0.85:0.55; inf=0.82; }
  else if(y>=BANDS.beach.y0){ veh=0.78; inf=1.0; }
  else if(y>=BANDS.sandflat.y0){ veh=0.85; inf=1.08; }
  else if(y>=BANDS.bluff.y0){
    if(nearDraw(x,100)){ veh=0.75; inf=0.85; }
    else { veh=0; inf=A.climbs?0.85:0.38; }
  }
  // road along the bluff top
  if(y>412&&y<468){ veh*=1.5; inf*=1.25; }
  // bocage slows vehicles
  if(A.cat==='tank'){ for(const b of bocageRects){ if(x>b.x&&x<b.x+b.w&&y>b.y&&y<b.y+b.h){ veh*=0.45; break; } } }
  return A.cat==='tank'||A.cat==='ship'?veh:inf;
}
function bluffBlocked(u,nx,ny){
  const A=window.ASSETS[u.asset];
  if(A.cat!=='tank') return false;
  if(ny>=BANDS.bluff.y0&&ny<=BANDS.bluff.y1&&!nearDraw(nx,100)) return true;
  return false;
}

/* ---------------- spawning waves ---------------- */
function landingCraft(asset,x,seaY,beachY,cargo){
  const lc=makeUnit(asset,'ALLIED',x,seaY,{heading:-Math.PI/2,cargo:cargo,state:'landing'});
  lc.goal={x:x,y:beachY}; return lc;
}
function releaseCargo(lc){
  if(!lc.cargo) return;
  lc.cargo.forEach((c,i)=>{
    const x=lc.x+rr2(-26,26), y=lc.y-24-i*4;
    const u=makeUnit(c.asset,c.faction||'ALLIED',x,y,{heading:-Math.PI/2});
    if(window.ASSETS[c.asset].cat==='tank') u.ddScreen=false;
    landed++;
    // default attack-move: head for nearest draw then inland
    const d=drawAt(x); u.goal={x:d.x+rr2(-40,40),y:455};
  });
  lc.cargo=null; lc.state='retreat'; lc.goal={x:lc.x,y:H+60};
}
function spawnWave(kind){
  const R=(a,b)=>rr2(a,b);
  if(kind==='dd_wave'){
    let sunk=0,total=9;
    for(let i=0;i<total;i++){
      const x=420+i*180+R(-30,30);
      const dr0=drawAt(x); const u=makeUnit('sherman_dd','ALLIED',x,1240,{heading:-Math.PI/2,goal:{x:dr0.x+R(-50,50),y:455}});
      u.swimTotal=total;
      if(Math.random()<0.30){ u.sinkAtY=R(1120,1200); sunk++; }
      landed++;
    }
    log('9 DD Shermans launched offshore. Heavy seas… historically most sank at Omaha.');
  }
  else if(kind==='h_hour'){
    for(let i=0;i<8;i++){ const x=380+i*240+R(-40,40);
      landingCraft('lcvp',x,1260,1010,[{asset:'infantry'},{asset:'infantry'}]); }
    log('H-Hour! First waves wading ashore under fire.','bad');
  }
  else if(kind==='wave2'){
    for(let i=0;i<5;i++){ const x=520+i*360+R(-30,30);
      landingCraft('lcvp',x,1280,1010,[{asset:'infantry'},{asset:'infantry'}]); }
    landingCraft('lct',800,1320,1040,[{asset:'sherman_crab'}]);
    landingCraft('lct',1150,1340,1040,[{asset:'churchill_avre'}]);
    landingCraft('lct',1500,1320,1040,[{asset:'engineers'},{asset:'engineers'}]);
    landingCraft('lct',2050,1320,1040,[{asset:'sherman_dozer'}]);
    log('Engineers + Crab flail + dozer tanks ashore — clear lanes through the mines!');
  }
  else if(kind==='rangers'){
    for(let i=0;i<3;i++) makeUnit('rangers','ALLIED',190+i*46,860,{goal:{x:330,y:470}});
    log('Rangers on the western bluff — they climb where the bluff stops tanks.','good');
  }
  else if(kind==='wave3'){
    landingCraft('lct',650,1320,1040,[{asset:'sherman'},{asset:'sherman'}]);
    landingCraft('lct',1350,1320,1040,[{asset:'sherman'},{asset:'sherman_firefly'}]);
    landingCraft('lct',2100,1320,1040,[{asset:'sherman'}]);
    log('Follow-up armour ashore, including a 17-pdr Firefly.');
  }
  else if(kind==='pz_wave'){
    for(let i=0;i<4;i++) makeUnit('pz4','GERMAN',2380-i*55,430,{goal:{x:2050,y:760}});
    log('⚠ Panzer IV counter-attack from the east!','bad');
  }
  else if(kind==='panther'){
    for(let i=0;i<3;i++) makeUnit('panther','GERMAN',2450-i*70,400,{goal:{x:1900,y:780}});
    log('⚠ Panthers on the Colleville road — 75 mm shells will bounce. Use Firefly, Typhoons & naval fire!','bad');
  }
  else if(kind==='para_wave'){
    for(let i=0;i<4;i++) makeUnit('fallschirmjager','GERMAN',2300-i*60,330,{goal:{x:1950,y:600}});
    log('Fallschirmjäger counter-attacking inland.','bad');
  }
  else if(kind==='tiger'){
    makeUnit('tiger','GERMAN',2480,420,{goal:{x:2100,y:800}});
    makeUnit('pz4','GERMAN',2400,460,{goal:{x:2050,y:800}});
    log('🐅 A Tiger I on the Colleville road!','bad');
  }
  else if(kind==='wave4'){
    for(let i=0;i<4;i++){ const x=600+i*450+R(-30,30);
      landingCraft('lcvp',x,1280,1010,[{asset:'infantry'},{asset:'infantry'}]); }
    landingCraft('lct',1200,1320,1040,[{asset:'sherman'},{asset:'infantry'}]);
  }
}

/* ---------------- combat helpers ---------------- */
function spotterBonus(){ return structures.some(s=>!s.dead&&s.asset==='obs_bunker')?1.18:1; }
function acquireTarget(u){
  const A=window.ASSETS[u.asset]; if(!A.range) return null;
  const range=A.range*(u.faction==='GERMAN'?spotterBonus():1);
  let best=null,bd=range;
  const foes = u.faction==='ALLIED' ? [...structures.filter(s=>!s.dead),...units.filter(x=>x.faction==='GERMAN')] :
                                     [...units.filter(x=>x.faction==='ALLIED')];
  for(const t of foes){
    if(t.airborne) continue;
    if(window.ASSETS[t.asset].cat==='ship'&&t.state!=='landing') continue;
    const d=Math.hypot(t.x-u.x,t.y-u.y);
    if(d<bd){bd=d;best=t;}
  }
  return best;
}
function fireAt(u,t,kindOverride){
  if(u.faction==='ALLIED')dbgStats.shotsA++;else dbgStats.shotsG++;
  const A=window.ASSETS[u.asset];
  let kind=kindOverride||(A.infantry?'mg':(u.asset==='churchill_avre'?'bunkerBuster':(u.asset==='typhoon'?'rocket':'shell')));
  if(A.infantry&&t.kind==='structure'&&Math.hypot(t.x-u.x,t.y-u.y)<115) kind='bunkerBuster';
  u.cd=1/Math.max(0.05,A.rof)*(u.suppressed>0?(A.cat==='tank'?1.7:2.2):1)*rr2(0.85,1.2);
  u.flash=0.12;
  const sx=u.x+Math.sin(u.heading+u.turret)*24, sy=u.y-Math.cos(u.heading+u.turret)*24;
  projs.push({x:sx,y:sy,tx:t.x,ty:t.y,target:t,dmg:A.dmg,faction:u.faction,kind:kind,speed:kind==='mg'?620:520,life:2.4,arc:0});
  if(kind!=='mg') smokeTrail(sx,sy);
}
function fireIndirect(s){
  const A=window.ASSETS[s.asset];
  // pick an allied cluster
  const allies=units.filter(u=>u.faction==='ALLIED'&&!u.airborne&&window.ASSETS[u.asset].cat!=='ship'&&Math.hypot(u.x-s.x,u.y-s.y)<A.range*1.35);
  if(!allies.length){ s.cd=1.2; return; }
  allies.sort((a,b)=>dist(s,a)-dist(s,b));
  const near=allies.slice(0,Math.min(6,allies.length));
  const t=near[Math.floor(Math.random()*near.length)];
  const tx=t.x+rr2(-30,30), ty=t.y+rr2(-30,30);
  s.cd=1/Math.max(0.05,A.rof)*rr2(0.8,1.3);
  projs.push({x:s.x,y:s.y,tx:tx,ty:ty,target:null,dmg:A.dmg,faction:'GERMAN',kind:'mortar',speed:0,life:rr2(1.4,2.1),arc:1,sx:s.x,sy:s.y});
  explosion(s.x,s.y-6,10);
}

/* ---------------- aircraft & abilities ---------------- */
function launchPlane(asset,target,kind){
  // enter from nearest edge perpendicular-ish
  const fromSea = target.y>500;
  const x= fromSea? target.x-900 : target.x-900;
  const y= clamp(target.y+ (Math.random()<0.5?-260:260), 60, H-60);
  const p={id:nextId++,asset:asset,x:x,y:y,tx:target.x,ty:target.y,kind:kind,state:'inbound',
    heading:Math.atan2(target.y-y,target.x-x),t:0,orbitT:0,dropDone:false,fired:0};
  const A=window.ASSETS[asset];
  p.speed=A.speed||210; p.r=26;
  // heading convention: we store math angle; draw uses heading+PI/2 rotation with forward-up sprites
  planes.push(p); return p;
}
function useAbility(id,pt){
  if(abilityCD[id]>0) return;
  const ab=window.LEVEL_ABILITIES.find(a=>a.id===id);
  abilityCD[id]=ab.cd;
  if(id==='p47') launchPlane('p47',pt,'strafe');
  else if(id==='typhoon') launchPlane('typhoon',pt,'rockets');
  else if(id==='b26') launchPlane('b26',pt,'bombs');
  else if(id==='c47') launchPlane('c47',pt,'paratroops');
  else if(id==='glider'){ launchPlane(Math.random()<0.5?'waco':'horsa',pt,'glider'); }
  else if(id==='spitfire'){ launchPlane('spitfire',pt,'cap'); aaSuppressed=Math.max(aaSuppressed,30); log('Spitfire umbrella overhead — German flak suppressed.'); }
  else if(id==='naval'){
    // shells from the destroyers, staggered
    const ships=units.filter(u=>u.asset==='destroyer');
    for(let i=0;i<12;i++){
      const sh=ships[i%Math.max(1,ships.length)]||{x:1200,y:1400};
      setTimeout(()=>{},0);
      projs.push({x:sh.x,y:sh.y-40,tx:pt.x+rr2(-70,70),ty:pt.y+rr2(-70,70),target:null,dmg:48,faction:'ALLIED',
        kind:'naval',speed:0,life:rr2(1.2,2.2)+i*0.16,arc:1,sx:sh.x,sy:sh.y-40,delay:i*0.35});
    }
    log('⚓ Naval bombardment inbound — clear the target area!');
  }
  boomSound(false);
}
function planeAct(p,dt){
  const A=window.ASSETS[p.asset];
  p.t+=dt;
  if(p.state==='inbound'){
    const d=Math.hypot(p.tx-p.x,p.ty-p.y);
    if(d<70){
      if(p.kind==='glider'){ landGlider(p); return; }
      if(p.kind==='cap'){ p.state='orbit'; p.orbitT=0; }
      else p.state='pass';
    }
  }
  if(p.state==='pass'){
    const d=Math.hypot(p.tx-p.x,p.ty-p.y);
    p.fireCd=(p.fireCd||0)-dt;
    if(d<230 && !p.dropDone && p.fireCd<=0){
      planeFire(p);
      p.fireCd = (p.kind==='strafe')?0.34 : (p.kind==='rockets'?0.55 : 1);
      if(p.kind==='bombs'||p.kind==='paratroops') p.dropDone=true;
    }
    if(d>420 && p.t>1.2) p.state='exit';
  }
  if(p.state==='orbit'){
    p.orbitT+=dt;
    const a=p.orbitT*1.5;
    const nx=p.tx+Math.cos(a)*120, ny=p.ty+Math.sin(a)*80;
    p.heading=Math.atan2(ny-p.y,nx-p.x);
    if(p.orbitT>6) p.state='exit';
  }
  if(p.state==='exit'){
    p.heading=Math.atan2(300-p.y, (p.x<1300?-300:W+300)-p.x);
    if(p.x<-120||p.x>W+120||p.y<-120) p.dead=true;
  }
  p.x+=Math.cos(p.heading)*p.speed*dt; p.y+=Math.sin(p.heading)*p.speed*dt;
  if(Math.random()<0.5) smokeTrail(p.x,p.y);
}
function planeFire(p){
  const kind=p.kind;
  if(kind==='strafe'){
    for(let i=0;i<7;i++){
      const tx=p.tx+rr2(-60,60),ty=p.ty+rr2(-50,50);
      projs.push({x:p.x,y:p.y,tx:tx,ty:ty,target:null,dmg:13,faction:'ALLIED',kind:'mg',speed:760,life:0.7,arc:0,splashR:26,splashDmg:12});
    }
    p.fired++;
  } else if(kind==='rockets'){
    for(let i=0;i<8;i++){
      const tx=p.tx+rr2(-55,55),ty=p.ty+rr2(-45,45);
      projs.push({x:p.x,y:p.y,tx:tx,ty:ty,target:null,dmg:30,faction:'ALLIED',kind:'rocket',speed:520,life:1.1,arc:0,splashR:38,splashDmg:26});
    }
    p.fired++;
  } else if(kind==='bombs'){
    for(let i=0;i<10;i++){
      const tx=p.tx+(i-5)*22+rr2(-14,14), ty=p.ty+rr2(-40,40);
      projs.push({x:p.x,y:p.y,tx:tx,ty:ty,target:null,dmg:52,faction:'ALLIED',kind:'he',speed:0,life:rr2(0.55,0.95),arc:2,splashR:62,splashDmg:52});
    }
    log('💣 B-26 bomb run over the target!');
  } else if(kind==='paratroops'){
    for(let i=0;i<3;i++){
      const u=makeUnit('paratrooper','ALLIED',p.x+rr2(-30,30),p.y+rr2(-20,20),{airborne:true,heading:-Math.PI/2});
      u.landTarget={x:p.tx+rr2(-130,130),y:p.ty+rr2(-90,90)};
      landed++;
    }
    log('🪂 Paratroopers away behind the bluffs!');
  }
}
function landGlider(p){
  p.dead=true;
  const inAsparagus=LEVEL.asparagusFields.some(f=>Math.hypot(p.tx-f.x,(p.ty-f.y)*1.4)<f.r);
  const wrecked=inAsparagus && Math.random()<0.55;
  explosion(p.tx,p.ty,wrecked?26:8);
  if(wrecked){
    log('🛩 Glider wrecked on Rommel\u2019s asparagus! Survivors fight on.','bad');
    const u=makeUnit('infantry','ALLIED',p.tx,p.ty,{goal:{x:p.tx,y:p.ty-80}}); u.hp*=0.5;
  } else {
    const n=p.asset==='horsa'?3:2;
    for(let i=0;i<n;i++){ const u=makeUnit('infantry','ALLIED',p.tx+rr2(-24,24),p.ty+rr2(-18,18),{goal:{x:p.tx+rr2(-60,60),y:p.ty-120}}); landed++; }
    log('🛩 Glider landed intact — '+n+' squads ashore inland!','good');
  }
  // wreck marker as particles/decor splash
  for(let i=0;i<10;i++) parts.push({x:p.tx+rr2(-16,16),y:p.ty+rr2(-8,8),vx:0,vy:0,life:9,max:9,type:'wreck',size:9});
}

/* ---------------- update ---------------- */
function updateUnit(u,dt){
  const A=window.ASSETS[u.asset];
  u.cd-=dt; u.flash-=dt; if(u.suppressed>0)u.suppressed-=dt;
  if(u.dead) return;

  // DD sinking in heavy seas (historical Omaha risk)
  if(u.asset==='sherman_dd'&&u.sinkAtY&&u.y<u.sinkAtY){ /* travelling north, y decreases */ }
  if(u.asset==='sherman_dd'&&u.sinkAtY&&u.y<=u.sinkAtY&&!u.sunkRolled){
    u.sunkRolled=true; u.dead=true; splash(u.x,u.y); explosion(u.x,u.y,14);
    log('A DD Sherman swamped and sank offshore.','bad'); casualties.A++;
    units=units.filter(x=>x!==u); return;
  }

  // Paratrooper descent
  if(u.airborne){
    const lt=u.landTarget||u;
    const d=Math.hypot(lt.x-u.x,lt.y-u.y);
    u.x+=(lt.x-u.x)*Math.min(1,dt*0.9); u.y+=(lt.y-u.y)*Math.min(1,dt*0.9);
    u.wobble+=dt*3;
    if(d<26){
      u.airborne=false;
      const inAsp=LEVEL.asparagusFields.some(f=>Math.hypot(u.x-f.x,(u.y-f.y)*1.4)<f.r);
      if(inAsp&&Math.random()<0.4){ u.hp*=0.45; log('Paratroopers landed in an asparagus field — heavy losses.','bad'); }
      const dr=drawAt(u.x); u.goal={x:dr.x+rr2(-50,50),y:455};
    }
    return;
  }

  // Landing craft behaviour
  if(A.cat==='ship'&&u.asset!=='destroyer'){
    if(u.goal){
      const sp=A.speed*(u.state==='retreat'?1.25:1);
      const d=Math.hypot(u.goal.x-u.x,u.goal.y-u.y);
      if(d<14){
        if(u.state==='landing'&&u.cargo) releaseCargo(u);
        else if(u.state==='retreat'){ u.dead=true; units=units.filter(x=>x!==u); return; }
      } else {
        u.heading=turnToward(u.heading,Math.atan2(u.goal.y-u.y,u.goal.x-u.x),dt*1.5);
        u.x+=Math.cos(u.heading)*sp*dt; u.y+=Math.sin(u.heading)*sp*dt;
        if(Math.random()<0.3) parts.push({x:u.x-Math.cos(u.heading)*24,y:u.y-Math.sin(u.heading)*24+8,vx:rr2(-6,6),vy:rr2(4,14),life:0.8,max:0.8,type:'splash',size:rr2(3,7)});
      }
    }
    return;
  }
  if(u.asset==='destroyer') return;

  const isTank=A.cat==='tank', isInf=!!A.infantry;

  // ---- movement ----
  let goal=u.order||u.goal;
  if(goal&&goal.dead) goal=null;
  // German armour/infantry default: advance on beachhead
  if(!goal&&u.faction==='GERMAN'&&!u.holdPos){
    const allies=units.filter(x=>x.faction==='ALLIED'&&!x.airborne&&window.ASSETS[x.asset].cat!=='ship');
    if(allies.length){ allies.sort((a,b)=>dist(u,a)-dist(u,b)); goal=allies[0]; }
  }
  // Allied default attack-move toward assigned goal handled via u.goal
  // Route through draw gaps: align with the nearest draw before crossing wire/bluff
  if(goal&&u.y>BANDS.bluff.y1&&goal.y<BANDS.bluff.y0&&!u.wpDone){
    const dr=drawAt(u.x);
    if(Math.hypot(dr.x-u.x,800-u.y)<75||u.y<760) u.wpDone=true;
    else goal={x:dr.x,y:800};
  }
  let moving=false;
  if(goal){
    const gx=goal.x,gy=goal.y;
    const d=Math.hypot(gx-u.x,gy-u.y);
    const stopR=isInf?26:44;
    // German tanks stop to shoot at range; allied keep closing unless ordered hold
    const target=acquireTarget(u);
    const wantStop = target && (u.faction==='GERMAN' ? true : (!u.order && (isTank || target.kind==='structure')));
    const distToTarget = target ? Math.hypot(target.x-u.x,target.y-u.y) : 1e9;
    const stopDist = isTank ? (A.range||200)*0.92 : 95; // infantry keep closing to assault range
    if(d>stopR && !(wantStop&&distToTarget<stopDist)){
      moving=true;
      const mods=terrainMods(u,u.x,u.y);
      let sp=A.speed*mods;
      if(u.suppressed>0) sp*=0.55;
      const desired=Math.atan2(gy-u.y,gx-u.x);
      u.heading=turnToward(u.heading,desired,dt*(isTank?1.4:2.6));
      let nx=u.x+Math.cos(u.heading)*sp*dt, ny=u.y+Math.sin(u.heading)*sp*dt;
      nx=clamp(nx,24,W-24); ny=clamp(ny,24,H-24);
      if(bluffBlocked(u,nx,ny)){
        // slide horizontally toward the draw instead
        const dr=drawAt(u.x); nx=u.x+Math.sign(dr.x-u.x)*sp*dt*0.7; ny=u.y;
      }
      if(A.cat==='tank'&&ny>BANDS.sea.y0+6&&!A.swims){ ny=u.y; }
      u.x=nx; u.y=ny;
      if(u.asset==='sherman_dd'&&u.y<BANDS.surf.y0+40) u.ddScreen=false;
      if(u.asset==='sherman_crab') u.flail=true;
    } else { u.flail=false; if(u.order&&d<=stopR) u.order=null; }
  } else u.flail=false;

  // ---- obstacle collision (soft push-out) ----
  if(isTank||isInf){
    for(const o of obstacles){
      if(!o.alive) continue;
      const OA=window.ASSETS[o.asset];
      const blocks = isTank? OA.vehicleBlock : OA.infantryBlock;
      if(!blocks) continue;
      const d=Math.hypot(u.x-o.x,u.y-o.y), min=u.r*0.62+(o.orad||12);
      if(d<min&&d>0.01){
        const push=(min-d);
        u.x+=(u.x-o.x)/d*push*0.8; u.y+=(u.y-o.y)/d*push*0.8;
      }
    }
    // soft separation from friendly units
    for(const o of units){
      if(o===u||o.dead||o.faction!==u.faction) continue;
      const d=Math.hypot(u.x-o.x,u.y-o.y), min=u.r+o.r+2;
      if(d<min&&d>0.01){ u.x+=(u.x-o.x)/d*(min-d)*0.25; u.y+=(u.y-o.y)/d*(min-d)*0.25; }
    }
  }

  // ---- mine clearing (Crab flail / engineers / dozer) ----
  if(u.faction==='ALLIED'&&(A.clearsMines||A.clearsObstacles)){
    u.clearTimer+=dt;
    if(u.clearTimer>0.7){
      u.clearTimer=0;
      if(A.clearsMines){
        for(const m of mines){ if(m.alive&&Math.hypot(m.x-u.x,m.y-u.y)<44){ m.alive=false; m.revealed=true; splash(m.x,m.y); parts.push({x:m.x,y:m.y,vx:0,vy:-8,life:0.5,max:0.5,type:'spark',size:6}); break; } }
      }
      if(A.clearsObstacles){
        let best=null,bd=46;
        for(const o of obstacles){ if(o.alive){const d=Math.hypot(o.x-u.x,o.y-u.y); if(d<bd){bd=d;best=o;}} }
        if(best){ best.clearHp-=34; smokeTrail(best.x,best.y); if(best.clearHp<=0){best.alive=false; explosion(best.x,best.y,14);} }
      }
    }
  }
  if(u.asset==='sherman_crab'&&u.flail){
    for(const m of mines){
      if(!m.alive) continue;
      const fx=u.x+Math.cos(u.heading)*30, fy=u.y+Math.sin(u.heading)*30;
      if(Math.hypot(m.x-fx,m.y-fy)<36){ m.alive=false; explosion(m.x,m.y,16); }
    }
  }

  // ---- mine triggering ----
  if(isTank||isInf){
    for(const m of mines){
      if(!m.alive) continue;
      const MA=window.ASSETS[m.asset];
      if(MA.antiInfantry&&!isInf) continue;
      if(!MA.antiInfantry&&isInf) continue; // Teller = anti-tank only (330 lb pressure plate)
      if(Math.hypot(m.x-u.x,m.y-u.y)<u.r*0.75){
        m.alive=false;
        splashDamage(m.x,m.y,MA.antiInfantry?30:46,MA.dmg,u.faction==='ALLIED'?'GERMAN':'ALLIED',MA.antiInfantry?'he':'shell',false);
        if(u.faction==='ALLIED') log((MA.antiInfantry?'S-mine':'Teller mine')+'! '+(isTank?'Tank track blown off.':'Infantry hit.'),'bad');
        break;
      }
    }
  }

  // ---- combat ----
  const target=acquireTarget(u);
  if(target){
    const desiredTurret=Math.atan2(target.y-u.y,target.x-u.x)-u.heading-Math.PI/2;
    u.turret=turnToward(u.turret,desiredTurret,dt*3.4);
    if(u.cd<=0&&Math.abs(angleDiff(u.turret,desiredTurret))<0.55) fireAt(u,target);
  } else {
    u.turret=turnToward(u.turret,0,dt*1.2);
  }
}
function turnToward(cur,target,maxStep){
  let d=angleDiff(target,cur);
  d=clamp(d,-maxStep,maxStep); return cur+d;
}
function angleDiff(a,b){ let d=a-b; while(d>Math.PI)d-=Math.PI*2; while(d<-Math.PI)d+=Math.PI*2; return d; }

function updateStructure(s,dt){
  if(s.dead) return;
  s.cd-=dt; s.flash-=dt; if(s.suppressed>0)s.suppressed-=dt;
  const A=window.ASSETS[s.asset];
  if(s.suppressed>0&&Math.random()<dt*0.5) smokeTrail(s.x,s.y);
  if(s.cd>0) return;
  if(A.indirect){ fireIndirect(s); return; }
  // acquire allied in range
  const cands=[];
  for(const u of units){
    if(u.faction!=='ALLIED'||u.airborne||u.dead) continue;
    if(window.ASSETS[u.asset].cat==='ship'&&u.asset==='destroyer') continue;
    const d=Math.hypot(u.x-s.x,u.y-s.y);
    if(d<A.range*(spotterBonus())) cands.push({u,d});
  }
  cands.sort((a,b)=>a.d-b.d);
  let best=null;
  if(cands.length){ const idx=[0,0,0,1,2][Math.floor(Math.random()*5)]||0; best=cands[Math.min(idx,cands.length-1)].u; }
  if(best){
    s.flash=0.12;
    s.cd=(1/Math.max(0.05,A.rof))*(s.suppressed>0?6:1)*rr2(0.85,1.25);
    const kind=A.infantry||s.asset==='mg_bunker'||s.asset==='tobruk'?'mg':'shell';
    projs.push({x:s.x+rr2(-8,8),y:s.y+(s.asset==='pak40'?18:24),tx:best.x,ty:best.y,target:best,dmg:A.dmg,faction:'GERMAN',kind:kind,speed:kind==='mg'?600:500,life:2.2,arc:0});
  }
}

function updateProjectiles(dt){
  for(const p of projs){
    if(p.delay&&p.delay>0){ p.delay-=dt; continue; }
    p.life-=dt;
    if(p.arc){
      // parametric arc from (sx,sy) to (tx,ty) over total life span stored at spawn via p.total
      if(!p.total) p.total=p.life;
      p.t01=1-(p.life/p.total);
      p.x=p.sx+(p.tx-p.sx)*p.t01; p.y=p.sy+(p.ty-p.sy)*p.t01;
      p.h=Math.sin(clamp(p.t01,0,1)*Math.PI)*(p.kind==='naval'?130:p.kind==='he'?80:55);
      if(p.t01>=1){
        p.life=0;
        if(p.splashR) splashDamage(p.tx,p.ty,p.splashR,p.splashDmg,p.faction,p.kind,true);
        else splashDamage(p.tx,p.ty,p.kind==='naval'?74:p.kind==='mortar'?52:40,p.dmg,p.faction,p.kind,p.kind==='naval'||p.kind==='he');
        if(p.kind==='mortar') explosion(p.tx,p.ty,30);
      }
    } else {
      if(p.target&&!p.target.dead){ p.tx=p.target.x; p.ty=p.target.y; }
      const dx=p.tx-p.x,dy=p.ty-p.y,d=Math.hypot(dx,dy),step=p.speed*dt;
      if(d<Math.max(10,step)||p.life<=0){
        p.life=0;
        if(p.splashR){ splashDamage(p.tx,p.ty,p.splashR,p.splashDmg,p.faction,p.kind,true); }
        else if(p.target&&!p.target.dead){
          applyDamage(p.target,p.dmg,p.faction,p.kind);
          if(p.kind==='rocket') splashDamage(p.tx,p.ty,34,p.dmg*0.5,p.faction,'rocket',false);
          else if(p.kind!=='mg') explosion(p.tx,p.ty,18);
          else parts.push({x:p.tx,y:p.ty,vx:rr2(-20,20),vy:rr2(-20,4),life:0.25,max:0.25,type:'spark',size:3});
        }
      } else { p.x+=dx/d*step; p.y+=dy/d*step; }
    }
  }
  projs=projs.filter(p=>p.life>0); // delayed shells keep their full life once launched
}

function updateObjectives(dt){
  for(const o of LEVEL.objectives){
    if(o.done) continue;
    if(o.wn){
      const partsOf=structures.filter(s=>s.wn===o.wn);
      const casemates=partsOf.filter(s=>s.asset==='casemate75');
      if(casemates.length&&casemates.every(s=>s.dead)){ o.done=true; log('🎖 Objective complete: '+o.label,'good'); }
    } else if(o.id==='draws'){
      const seized=new Set();
      for(const u of units){ if(u.faction==='ALLIED'&&!u.airborne&&window.ASSETS[u.asset].cat!=='ship'&&u.y<BANDS.bluff.y0-10){ const d=drawAt(u.x); if(Math.abs(d.x-u.x)<170) seized.add(d.id);} }
      o._count=seized.size;
      if(seized.size>=o.need){ o.done=true; log('🎖 Objective complete: '+o.label+' ('+[...seized].join(', ')+')','good'); }
    } else if(o.id==='road'){
      const onRoad=units.some(u=>u.faction==='ALLIED'&&!u.airborne&&u.y>408&&u.y<472&&window.ASSETS[u.asset].cat!=='ship');
      if(onRoad){ roadHoldTime+=dt; if(roadHoldTime>8){ o.done=true; log('🎖 Objective complete: bluff-top road held.','good'); } }
      else roadHoldTime=Math.max(0,roadHoldTime-dt*0.5);
    }
  }
  renderObjectives();
}
function renderObjectives(){
  const ul=$('objectives');
  ul.innerHTML=LEVEL.objectives.map(o=>{
    let extra='';
    if(o.id==='draws'&&!o.done) extra=' ('+(o._count||0)+'/'+o.need+')';
    else if(o.id==='road'&&!o.done&&roadHoldTime>0.5) extra=' ('+Math.min(100,Math.round(roadHoldTime/8*100))+'%)';
    return '<li class="'+(o.done?'done':'')+'">'+o.label+extra+'</li>';
  }).join('');
  $('casualties').innerHTML='Allied units lost: <b>'+casualties.A+'</b><br>German units lost: <b>'+casualties.G+'</b><br>Troops landed (abstracted): <b>'+landed+'</b>';
}

/* ---------------- terrain prerender ---------------- */
function buildTerrain(){
  const c=document.createElement('canvas'); c.width=W;c.height=H;
  const g=c.getContext('2d');
  let seed2=777; const R=()=>{seed2=(seed2*1103515245+12345)&0x7fffffff;return seed2/0x7fffffff;};
  // inland fields patchwork
  g.fillStyle='#79804e'; g.fillRect(0,0,W,BANDS.bluff.y1);
  const fieldCols=['#828a55','#6f7a48','#8a8a5c','#7d8452','#94835e','#717c4a'];
  for(let y=0;y<BANDS.bluff.y0;y+=92) for(let x=0;x<W;x+=150){
    g.fillStyle=fieldCols[Math.floor(R()*fieldCols.length)]; g.globalAlpha=0.55;
    g.fillRect(x+((y/92)%2)*60-30,y,148,90); g.globalAlpha=1;
  }
  // bluff band (with draw gaps)
  g.fillStyle='#9c8a62'; g.fillRect(0,BANDS.bluff.y0,W,BANDS.bluff.y1-BANDS.bluff.y0);
  g.strokeStyle='rgba(80,70,45,.5)'; g.lineWidth=2;
  for(let i=0;i<5;i++){ g.beginPath(); const y=BANDS.bluff.y0+18+i*24;
    for(let x=0;x<=W;x+=40){ const yy=y+Math.sin(x*0.02+i)*5; x===0?g.moveTo(x,yy):g.lineTo(x,yy);} g.stroke(); }
  // grass lip at bluff top
  g.fillStyle='#8a8f58'; g.fillRect(0,BANDS.bluff.y0-8,W,12);
  // sand flat + beach
  const grad=g.createLinearGradient(0,BANDS.sandflat.y0,0,BANDS.beach.y1);
  grad.addColorStop(0,'#c9b184'); grad.addColorStop(0.55,'#bfa87c'); grad.addColorStop(1,'#b39a6e');
  g.fillStyle=grad; g.fillRect(0,BANDS.sandflat.y0,W,BANDS.beach.y1-BANDS.sandflat.y0);
  // shingle
  g.fillStyle='#a3906c'; g.fillRect(0,BANDS.shingle.y0,W,BANDS.shingle.y1-BANDS.shingle.y0);
  for(let i=0;i<2600;i++){ g.fillStyle=R()>0.5?'rgba(70,60,45,.35)':'rgba(230,215,180,.3)'; g.fillRect(R()*W,BANDS.shingle.y0+R()*42,2.4,2); }
  // seawall
  g.fillStyle='#8d8d84'; g.fillRect(0,BANDS.shingle.y0-4,W,8);
  g.fillStyle='rgba(0,0,0,.25)'; g.fillRect(0,BANDS.shingle.y0+4,W,3);
  // sand speckles
  for(let i=0;i<3200;i++){ g.fillStyle=R()>0.6?'rgba(90,75,50,.18)':'rgba(240,225,190,.16)'; g.fillRect(R()*W,BANDS.sandflat.y0+R()*320,2,2); }
  // sea
  const sg=g.createLinearGradient(0,BANDS.surf.y0,0,H);
  sg.addColorStop(0,'#5d8577'); sg.addColorStop(0.25,'#3d6b78'); sg.addColorStop(1,'#2b4f63');
  g.fillStyle=sg; g.fillRect(0,BANDS.surf.y0,W,H-BANDS.surf.y0);
  g.strokeStyle='rgba(255,255,255,.35)'; g.lineWidth=2;
  for(let i=0;i<8;i++){ g.beginPath(); const y=BANDS.surf.y0+14+i*17;
    for(let x=0;x<=W;x+=34){ const yy=y+Math.sin(x*0.03+i*1.7)*3; x===0?g.moveTo(x,yy):g.lineTo(x,yy);} g.stroke(); }
  // surf foam edge
  g.fillStyle='rgba(255,255,255,.5)'; g.fillRect(0,BANDS.surf.y0,W,4);
  // roads: through draws + bluff-top road
  g.strokeStyle='#a89a7c'; g.lineWidth=17; g.lineCap='round';
  for(const d of DRAWS){
    g.beginPath(); g.moveTo(d.x,BANDS.bluff.y1+26); g.lineTo(d.x,BANDS.bluff.y0-16); g.lineTo(d.x,300); g.stroke();
  }
  g.beginPath(); g.moveTo(0,440); g.lineTo(W,440); g.stroke();
  g.strokeStyle='rgba(70,62,45,.55)'; g.lineWidth=2; g.setLineDash([14,12]);
  g.beginPath(); g.moveTo(0,440); g.lineTo(W,440); g.stroke(); g.setLineDash([]);
  // draw gaps cut visually: clear bluff hatching at draws with dirt
  for(const d of DRAWS){
    g.fillStyle='#b39a6e'; g.beginPath();
    g.moveTo(d.x-105,BANDS.bluff.y1); g.lineTo(d.x-70,BANDS.bluff.y0); g.lineTo(d.x+70,BANDS.bluff.y0); g.lineTo(d.x+105,BANDS.bluff.y1); g.closePath(); g.fill();
  }
  // bocage hedgerows
  bocageRects=[];
  for(const d of LEVEL.decor){
    if(d.kind==='bocage'){
      const w=d.w,hh=d.horiz?16:120, ww=d.horiz?w:16;
      bocageRects.push({x:d.x,y:d.y,w:ww,h:hh});
      g.fillStyle='#3f5230'; g.fillRect(d.x,d.y,ww,hh);
      g.fillStyle='#556b3e';
      for(let i=0;i<26;i++) g.beginPath(),g.arc(d.x+R()*ww,d.y+R()*hh,4+R()*5,0,7),g.fill();
    }
  }
  // trees
  for(const d of LEVEL.decor){ if(d.kind==='tree'){
    g.fillStyle='rgba(0,0,0,.18)'; g.beginPath(); g.arc(d.x+4,d.y+5,11,0,7); g.fill();
    g.fillStyle='#4a6038'; g.beginPath(); g.arc(d.x,d.y,11,0,7); g.fill();
    g.fillStyle='#5d7748'; g.beginPath(); g.arc(d.x-3,d.y-3,7,0,7); g.fill();
  }}
  // asparagus fields (faint warning tint + poles)
  for(const f of LEVEL.asparagusFields){
    g.fillStyle='rgba(180,90,70,.10)'; g.beginPath(); g.ellipse(f.x,f.y,f.r,f.r*0.7,0,0,7); g.fill();
    g.strokeStyle='rgba(150,70,55,.4)'; g.setLineDash([6,6]); g.beginPath(); g.ellipse(f.x,f.y,f.r,f.r*0.7,0,0,7); g.stroke(); g.setLineDash([]);
  }
  // houses & church
  for(const d of LEVEL.decor){
    if(d.kind==='house'){
      g.save(); g.translate(d.x,d.y); g.rotate(d.rot||0); const s=d.s||1; g.scale(s,s);
      g.fillStyle='rgba(0,0,0,.2)'; g.fillRect(-14,-9,34,24);
      g.fillStyle='#cfc4a8'; g.fillRect(-16,-11,32,22);
      g.fillStyle='#8a5a4a'; g.beginPath(); g.moveTo(-19,-11); g.lineTo(0,-21); g.lineTo(19,-11); g.closePath(); g.fill();
      g.fillStyle='#6e4a3c'; g.fillRect(-2,-14,5,7);
      g.restore();
    } else if(d.kind==='church'){
      g.fillStyle='#b8b09a'; g.fillRect(d.x-18,d.y-12,36,26);
      g.fillStyle='#7a6a58'; g.fillRect(d.x-6,d.y-26,12,16);
      g.beginPath(); g.moveTo(d.x-9,d.y-26); g.lineTo(d.x,d.y-36); g.lineTo(d.x+9,d.y-26); g.closePath(); g.fill();
    } else if(d.kind==='trench'){
      g.strokeStyle='#4c4230'; g.lineWidth=5; g.beginPath();
      g.moveTo(d.x-22,d.y); g.lineTo(d.x-8,d.y-7); g.lineTo(d.x+6,d.y+5); g.lineTo(d.x+22,d.y-5); g.stroke();
    }
  }
  // labels
  g.font='bold 15px Georgia'; g.textAlign='center';
  for(const d of LEVEL.decor){ if(d.kind==='villageLabel'){
    g.fillStyle='rgba(30,28,18,.75)'; const wdt=g.measureText(d.name).width;
    g.fillRect(d.x-wdt/2-7,d.y-13,wdt+14,20);
    g.fillStyle='#e8ddc0'; g.fillText(d.name,d.x,d.y+2);
  }}
  g.font='bold 13px Courier New';
  const drawNames={'430':'D-1 VIERVILLE','1180':'D-3 LES MOULINS','1680':'E-1 RUQUET','2120':'E-3 COLLEVILLE'};
  for(const dr of DRAWS){
    g.fillStyle='rgba(20,18,10,.8)'; const t=drawNames[String(dr.x)]||dr.id;
    const wdt=g.measureText(t).width;
    g.fillRect(dr.x-wdt/2-6,BANDS.bluff.y0+52,wdt+12,18);
    g.fillStyle='#ffd76a'; g.fillText(t,dr.x,BANDS.bluff.y0+66);
  }
  g.font='italic 13px Georgia'; g.fillStyle='rgba(40,36,22,.8)';
  g.fillText('— bluffs —',1250,BANDS.bluff.y0+16);
  g.fillText('English Channel',1300,H-36);
  // WN labels
  g.font='bold 12px Courier New';
  for(const wn of ['WN-74','WN-70','WN-66','WN-62']){
    const s=structures.find(x=>x.wn===wn); if(!s) continue;
    g.fillStyle='#e08a7a'; g.fillText(wn,s.x,s.y-52);
  }
  return c;
}

/* ---------------- drawing entities ---------------- */
function drawEntitySprite(assetId,x,y,heading,unit,scale){
  const A=window.ASSETS[assetId];
  const dims=assetId==='destroyer'?[36,118]:({tank:[46,30],aircraft:[76,58],bunker:[64,44],obstacle:[38,38],ship:[38,66],infantry:[40,40]}[A.cat]||[40,40]);
  ctx.save(); ctx.translate(x,y);
  if(A.cat!=='bunker'&&A.cat!=='obstacle') ctx.rotate(heading+Math.PI/2);
  if(A.cat==='obstacle'&&unit&&unit.rot) ctx.rotate(unit.rot);
  ctx.scale(scale||1,scale||1);
  // shadow
  if(A.cat==='tank'||A.cat==='ship'){ ctx.fillStyle='rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(3,4,dims[0]*0.55,dims[1]*0.4,0,0,7); ctx.fill(); }
  A.draw(ctx,dims[0],dims[1],{unit:unit||{},t:performance.now()/1000});
  ctx.restore();
}
function hpBar(x,y,w,frac,col){
  ctx.fillStyle='rgba(0,0,0,.55)'; ctx.fillRect(x-w/2-1,y-1,w+2,5);
  ctx.fillStyle=col; ctx.fillRect(x-w/2,y,w*clamp(frac,0,1),3);
}
function render(){
  const cw=cv.width,ch=cv.height;
  ctx.fillStyle='#101208'; ctx.fillRect(0,0,cw,ch);
  ctx.save();
  ctx.translate(cw/2,ch/2); ctx.scale(cam.z,cam.z); ctx.translate(-cam.x,-cam.y);
  // terrain
  if(terrainCv) ctx.drawImage(terrainCv,0,0);
  const tNow=performance.now()/1000;
  // animated surf foam
  ctx.strokeStyle='rgba(255,255,255,.5)'; ctx.lineWidth=2.4;
  for(let i=0;i<3;i++){ ctx.beginPath(); const yy=BANDS.surf.y0+10+i*22+Math.sin(tNow*1.4+i)*3;
    for(let x=0;x<=W;x+=46){ const y2=yy+Math.sin(x*0.02+tNow*2+i*2)*3; x===0?ctx.moveTo(x,y2):ctx.lineTo(x,y2);} ctx.stroke(); }
  // mines
  for(const m of mines){
    if(!m.alive) continue;
    if(showMines||m.revealed) drawEntitySprite(m.asset,m.x,m.y,0,{...m,revealed:true},0.8);
  }
  // obstacles
  for(const o of obstacles){ if(!o.alive) continue; drawEntitySprite(o.asset,o.x,o.y,0,o,1); }
  // structures (rubble when dead)
  for(const s of structures){
    if(s.dead){
      ctx.save(); ctx.translate(s.x,s.y); ctx.fillStyle='#4a463e';
      ctx.beginPath(); ctx.ellipse(0,0,30,20,0,0,7); ctx.fill();
      ctx.fillStyle='#33302a'; for(let i=0;i<6;i++) ctx.fillRect(-22+i*8,-8+((i*7)%13),9,7);
      ctx.restore(); continue;
    }
    drawEntitySprite(s.asset,s.x,s.y,Math.PI/2,s,1);
    if(s.hp<s.maxhp) hpBar(s.x,s.y-34,44,s.hp/s.maxhp,'#d98a6a');
    if(s.suppressed>0){ ctx.fillStyle='#ffd76a'; ctx.font='bold 12px sans-serif'; ctx.textAlign='center'; ctx.fillText('✦ suppressed',s.x,s.y-42); }
  }
  // units sorted by y
  const sorted=[...units].sort((a,b)=>a.y-b.y);
  for(const u of sorted){
    if(u.dead) continue;
    const A=window.ASSETS[u.asset];
    // selection ring
    if(selected.includes(u)||selSingle===u){
      ctx.strokeStyle=u.faction==='ALLIED'?'#7ee787':'#ff9d8a'; ctx.lineWidth=2;
      ctx.beginPath(); ctx.ellipse(u.x,u.y+4,u.r+7,(u.r+7)*0.62,0,0,7); ctx.stroke();
    }
    if(u.order){ ctx.strokeStyle='rgba(126,231,135,.8)'; ctx.lineWidth=2; ctx.beginPath(); ctx.arc(u.order.x,u.order.y,8+Math.sin(tNow*6)*2,0,7); ctx.stroke(); }
    if(u.airborne){
      // shadow on ground + canopy
      ctx.fillStyle='rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(u.x+18,u.y+26,14,7,0,0,7); ctx.fill();
      drawEntitySprite(u.asset,u.x+Math.sin(u.wobble)*3,u.y,0,u,1.15);
      continue;
    }
    drawEntitySprite(u.asset,u.x,u.y,u.heading,u,1);
    if(u.hp<u.maxhp) hpBar(u.x,u.y-u.r-12,36,u.hp/u.maxhp,u.faction==='ALLIED'?'#9fc46a':'#d98a6a');
    if(u.suppressed>0&&A.cat==='tank'){ ctx.fillStyle='#ffd76a'; ctx.font='11px sans-serif'; ctx.textAlign='center'; ctx.fillText('✦',u.x,u.y-u.r-16); }
  }
  // glider wrecks / static particles under planes
  // planes: shadow then sprite
  for(const p of planes){
    if(p.dead) continue;
    ctx.save(); ctx.globalAlpha=0.28; ctx.fillStyle='#000';
    ctx.translate(p.x+26,p.y+34); ctx.rotate(p.heading+Math.PI/2);
    ctx.beginPath(); ctx.ellipse(0,0,34,26,0,0,7); ctx.fill(); ctx.restore();
    drawEntitySprite(p.asset,p.x,p.y,p.heading,p,1.05);
  }
  // projectiles
  for(const p of projs){
    if(p.delay>0) continue;
    if(p.arc){
      const hy=p.h||0;
      ctx.fillStyle=p.kind==='mortar'?'#2c2c28':'#3a3325';
      ctx.beginPath(); ctx.arc(p.x,p.y-hy,p.kind==='naval'?4.5:3.2,0,7); ctx.fill();
      ctx.fillStyle='rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(p.x,p.y,4,2,0,0,7); ctx.fill();
    } else if(p.kind==='mg'){
      ctx.strokeStyle=p.faction==='ALLIED'?'rgba(255,230,150,.95)':'rgba(255,170,120,.95)'; ctx.lineWidth=1.8;
      ctx.beginPath(); ctx.moveTo(p.x,p.y); ctx.lineTo(p.x-(p.tx-p.x)*0.03,p.y-(p.ty-p.y)*0.03); ctx.stroke();
    } else {
      ctx.fillStyle='#2c2618'; ctx.beginPath(); ctx.arc(p.x,p.y,3,0,7); ctx.fill();
      if(p.kind==='rocket'){ ctx.fillStyle='#ffb35c'; ctx.beginPath(); ctx.arc(p.x-(p.tx-p.x)*0.02,p.y-(p.ty-p.y)*0.02,4,0,7); ctx.fill(); }
    }
  }
  // particles
  for(const p of parts){
    const a=clamp(p.life/p.max,0,1);
    if(p.type==='fire'){ ctx.globalAlpha=a; ctx.fillStyle=p.size>7?'#ff8a3c':'#ffd76a'; ctx.beginPath(); ctx.arc(p.x,p.y,p.size*a+1,0,7); ctx.fill(); }
    else if(p.type==='flash'){ ctx.globalAlpha=a*0.85; ctx.fillStyle='#fff3c4'; ctx.beginPath(); ctx.arc(p.x,p.y,p.size*(1.4-a*0.6),0,7); ctx.fill(); }
    else if(p.type==='smoke'){ ctx.globalAlpha=a*0.5; ctx.fillStyle='#5a564c'; ctx.beginPath(); ctx.arc(p.x,p.y,p.size*(1.6-a*0.6),0,7); ctx.fill(); }
    else if(p.type==='splash'){ ctx.globalAlpha=a; ctx.strokeStyle='#dff4ff'; ctx.lineWidth=2; ctx.beginPath(); ctx.ellipse(p.x,p.y,p.size*(1.6-a),p.size*0.5*(1.6-a),0,0,7); ctx.stroke(); }
    else if(p.type==='spark'){ ctx.globalAlpha=a; ctx.fillStyle='#ffe9a0'; ctx.fillRect(p.x-2,p.y-2,4,4); }
    else if(p.type==='wreck'){ ctx.globalAlpha=Math.min(1,a); ctx.fillStyle='#6a675c'; ctx.fillRect(p.x-p.size,p.y-3,p.size*2,5); ctx.fillStyle='#8a8578'; ctx.fillRect(p.x-3,p.y-p.size,6,p.size*1.6); }
    ctx.globalAlpha=1;
  }
  // armed ability marker
  if(armedAbility&&mouseWorld){
    ctx.strokeStyle='#ffd76a'; ctx.lineWidth=2.4; ctx.setLineDash([8,6]);
    ctx.beginPath(); ctx.arc(mouseWorld.x,mouseWorld.y,54,0,7); ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(mouseWorld.x-70,mouseWorld.y); ctx.lineTo(mouseWorld.x+70,mouseWorld.y);
    ctx.moveTo(mouseWorld.x,mouseWorld.y-70); ctx.lineTo(mouseWorld.x,mouseWorld.y+70); ctx.stroke();
  }
  // drag selection box
  if(dragBox){
    const x1=Math.min(dragBox.x1,dragBox.x2),y1=Math.min(dragBox.y1,dragBox.y2);
    ctx.strokeStyle='#7ee787'; ctx.fillStyle='rgba(126,231,135,.12)'; ctx.lineWidth=2;
    ctx.strokeRect(x1,y1,Math.abs(dragBox.x2-dragBox.x1),Math.abs(dragBox.y2-dragBox.y1));
    ctx.fillRect(x1,y1,Math.abs(dragBox.x2-dragBox.x1),Math.abs(dragBox.y2-dragBox.y1));
  }
  ctx.restore();
  drawMinimap();
}
function drawMinimap(){
  const mw=mm.width,mh=mm.height,sx=mw/W,sy=mh/H;
  mmx.fillStyle='#33463a'; mmx.fillRect(0,0,mw,mh);
  mmx.fillStyle='#7d8452'; mmx.fillRect(0,0,mw,BANDS.bluff.y0*sy);
  mmx.fillStyle='#c9b184'; mmx.fillRect(0,BANDS.sandflat.y0*sy,mw,(BANDS.beach.y1-BANDS.sandflat.y0)*sy);
  mmx.fillStyle='#3d6b78'; mmx.fillRect(0,BANDS.surf.y0*sy,mw,mh-BANDS.surf.y0*sy);
  const dot=(x,y,c,r)=>{mmx.fillStyle=c;mmx.beginPath();mmx.arc(x*sx,y*sy,r||2.4,0,7);mmx.fill();};
  for(const s of structures) if(!s.dead) dot(s.x,s.y,'#e08a7a',3);
  for(const u of units){ if(u.dead)continue; dot(u.x,u.y,u.faction==='ALLIED'?'#9fe87e':'#ff8a70',u.asset==='tiger'?4:2.4); }
  for(const p of planes){ if(!p.dead) dot(p.x,p.y,'#ffffff',3); }
  // viewport rect
  const vw=cv.width/cam.z, vh=cv.height/cam.z;
  mmx.strokeStyle='#fff'; mmx.lineWidth=2;
  mmx.strokeRect((cam.x-vw/2)*sx,(cam.y-vh/2)*sy,vw*sx,vh*sy);
}

/* ---------------- input ---------------- */
let mouseWorld=null, dragBox=null, panning=null, downPos=null;
function screenToWorld(e){
  const r=cv.getBoundingClientRect();
  const sx=(e.clientX-r.left)*(cv.width/r.width), sy=(e.clientY-r.top)*(cv.height/r.height);
  return {x:(sx-cv.width/2)/cam.z+cam.x, y:(sy-cv.height/2)/cam.z+cam.y};
}
function resize(){
  const vp=$('viewport'); const dpr=Math.min(2,window.devicePixelRatio||1);
  cv.width=vp.clientWidth*dpr; cv.height=vp.clientHeight*dpr;
  cam.z=Math.max(cam.z, cv.width/W*0.98);
  if(!cam._init){ cam.z=cv.width/W*1.02; cam.x=W/2; cam.y=760; cam._init=true; }
}
window.addEventListener('resize',resize);
cv.addEventListener('contextmenu',e=>e.preventDefault());
cv.addEventListener('mousedown',e=>{
  const w=screenToWorld(e); mouseWorld=w;
  if(e.button===1){ panning={sx:e.clientX,sy:e.clientY,cx:cam.x,cy:cam.y}; return; }
  if(e.button===2){
    if(armedAbility){ useAbility(armedAbility,w); disarm(); return; }
    const mine=selected.filter(u=>u.faction==='ALLIED'&&!u.airborne);
    if(mine.length){
      mine.forEach((u,i)=>{ u.order={x:clamp(w.x+rr2(-24,24),30,W-30),y:clamp(w.y+rr2(-18,18),30,H-30)}; u.goal=null; u.wpDone=false; });
      log('Moving — '+mine.length+' unit(s) advancing.');
    }
    return;
  }
  if(e.button===0){
    if(armedAbility){ useAbility(armedAbility,w); disarm(); return; }
    downPos={x:w.x,y:w.y,sx:e.clientX,sy:e.clientY};
    dragBox={x1:w.x,y1:w.y,x2:w.x,y2:w.y};
  }
});
cv.addEventListener('mousemove',e=>{
  mouseWorld=screenToWorld(e);
  if(panning){
    const r=cv.getBoundingClientRect();
    cam.x=panning.cx-(e.clientX-panning.sx)*(cv.width/r.width)/cam.z;
    cam.y=panning.cy-(e.clientY-panning.sy)*(cv.height/r.height)/cam.z;
    clampCam(); return;
  }
  if(dragBox){ dragBox.x2=mouseWorld.x; dragBox.y2=mouseWorld.y; }
});
window.addEventListener('mouseup',e=>{
  if(panning){ panning=null; return; }
  if(e.button===0&&dragBox){
    const x1=Math.min(dragBox.x1,dragBox.x2),y1=Math.min(dragBox.y1,dragBox.y2);
    const x2=Math.max(dragBox.x1,dragBox.x2),y2=Math.max(dragBox.y1,dragBox.y2);
    const big=Math.abs(dragBox.x2-dragBox.x1)>14&&Math.abs(dragBox.y2-dragBox.y1)>10;
    if(big){
      selected=units.filter(u=>!u.dead&&u.faction==='ALLIED'&&!u.airborne&&window.ASSETS[u.asset].cat!=='ship'&&u.x>=x1&&u.x<=x2&&u.y>=y1&&u.y<=y2);
      selSingle=selected.length===1?selected[0]:null;
    } else {
      // single click select nearest (any faction / structure for info)
      let best=null,bd=44/cam.z*0.55+22;
      for(const u of units){ if(u.dead)continue; const d=Math.hypot(u.x-mouseWorld.x,u.y-mouseWorld.y); if(d<bd){bd=d;best=u;} }
      if(!best) for(const s of structures){ if(s.dead)continue; const d=Math.hypot(s.x-mouseWorld.x,s.y-mouseWorld.y); if(d<bd+16){bd=d;best=s;} }
      if(best&&best.faction==='ALLIED'&&best.kind!=='structure'){ selected=[best]; selSingle=best; }
      else if(best){ selected=[]; selSingle=best; }
      else { selected=[]; selSingle=null; }
    }
    dragBox=null; updateSelCard();
  }
});
cv.addEventListener('wheel',e=>{
  e.preventDefault();
  const before=screenToWorld(e);
  cam.z=clamp(cam.z*(e.deltaY<0?1.13:0.88),cv.width/W*0.42,2.6);
  const after=screenToWorld(e);
  cam.x+=before.x-after.x; cam.y+=before.y-after.y; clampCam();
},{passive:false});
mm.addEventListener('mousedown',e=>{
  const r=mm.getBoundingClientRect();
  cam.x=(e.clientX-r.left)/r.width*W; cam.y=(e.clientY-r.top)/r.height*H; clampCam();
});
function clampCam(){
  const vw=cv.width/cam.z,vh=cv.height/cam.z;
  cam.x=clamp(cam.x,vw/2-260,W-vw/2+260); cam.y=clamp(cam.y,vh/2-260,H-vh/2+260);
}
window.addEventListener('keydown',e=>{
  keys[e.key.toLowerCase()]=true;
  if(e.code==='Space'){ e.preventDefault(); togglePause(); }
  if(e.key>='1'&&e.key<='7'){ const ab=window.LEVEL_ABILITIES[+e.key-1]; if(ab) armAbility(ab.id); }
  if(e.key.toLowerCase()==='m') toggleMines();
  if(e.key.toLowerCase()==='l') toggleAssets();
  if(e.key==='Escape'){ disarm(); selected=[]; selSingle=null; updateSelCard(); }
});
window.addEventListener('keyup',e=>{ keys[e.key.toLowerCase()]=false; });

/* ---------------- abilities UI ---------------- */
function buildAbilityBar(){
  const box=$('abilities'); box.innerHTML='';
  window.LEVEL_ABILITIES.forEach((ab,i)=>{
    const b=document.createElement('button'); b.className='ability'; b.id='ab-'+ab.id;
    b.innerHTML='<span class="ic">'+ab.icon+'</span><b>'+ab.name+'</b><small>'+ab.desc+'</small><kbd>'+(i+1)+'</kbd><span class="cdbar"></span>';
    b.onclick=()=>armAbility(ab.id);
    box.appendChild(b);
  });
}
function armAbility(id){
  if(abilityCD[id]>0) return;
  armedAbility=armedAbility===id?null:id;
  document.querySelectorAll('.ability').forEach(el=>el.classList.toggle('armed',el.id==='ab-'+armedAbility));
  if(armedAbility) setHint('Targeting: '+window.LEVEL_ABILITIES.find(a=>a.id===armedAbility).name+' — click the beach to strike. (Right-click also works)');
}
function disarm(){ armedAbility=null; document.querySelectorAll('.ability').forEach(el=>el.classList.remove('armed')); refreshHint(); }
function refreshHint(){
  const m=clockMin;
  if(m<390) setHint('05:30–06:30 — bombardment phase. Spend sorties on WN-62/66/70, hold for H-Hour.');
  else if(m<480) setHint('The first waves are ashore. Clear mine lanes with the Crab & engineers, force a draw.');
  else if(m<600) setHint('German armour is counter-attacking. Kill Panthers with Fireflies, Typhoons and naval fire.');
  else setHint('Secure WN-62, WN-66, WN-70 and the road by 12:00!');
}
function toggleMines(){ showMines=!showMines; $('btnMines').classList.toggle('on',showMines); log(showMines?'Mines revealed (sandbox view).':'Mines hidden again — clear lanes with Crab/engineers.'); }
function toggleAssets(){ const o=$('assetOverlay'); o.classList.toggle('open'); if(o.classList.contains('open')) buildAssetLibrary(); }

/* ---------------- asset library overlay ---------------- */
let libBuilt=false;
function buildAssetLibrary(){
  if(libBuilt) return; libBuilt=true;
  const grid=$('assetGrid');
  const dummy={turret:0.25,flash:0,ddScreen:true,flail:true,airborne:false,revealed:true,suppressed:0};
  for(const a of window.ASSET_LIST){
    const card=document.createElement('div'); card.className='acard';
    const dims=a.id==='destroyer'?[34,96]:{tank:[46,30],aircraft:[84,62],bunker:[66,46],obstacle:[42,42],ship:[40,68],infantry:[42,42]}[a.cat];
    const stats=[];
    if(a.hp<9000) stats.push('HP '+a.hp);
    if(a.dmg) stats.push('DMG '+a.dmg+(a.rof?(' @ '+a.rof+'/s'):''));
    if(a.range) stats.push('RNG '+a.range);
    if(a.speed) stats.push('SPD '+a.speed);
    if(a.armor) stats.push('ARM '+Math.round(a.armor*100)+'%');
    card.innerHTML='<div class="cat">'+window.ASSET_CAT_LABEL[a.cat]+' · <span class="'+(a.faction==='ALLIED'?'facA':'facG')+'">'+a.faction+'</span></div>'+
      '<h4>'+a.name+'</h4><div class="role">'+a.role+'</div>'+
      '<canvas width="180" height="92"></canvas>'+
      '<div class="st">'+stats.join(' · ')+'</div><div class="nt">'+a.note+'</div>';
    const c=card.querySelector('canvas'), g=c.getContext('2d');
    g.fillStyle='#39412e'; g.fillRect(0,0,180,92);
    g.strokeStyle='rgba(255,255,255,.06)'; for(let x=0;x<180;x+=18){g.beginPath();g.moveTo(x,0);g.lineTo(x,92);g.stroke();}
    g.save(); g.translate(90,46);
    if(a.cat==='tank'||a.cat==='aircraft'||a.cat==='ship'||a.cat==='infantry'){ /* upright display */ }
    a.draw(g,dims[0]*(a.cat==='aircraft'?1.15:1.35),dims[1]*(a.cat==='aircraft'?1.15:1.35),{unit:dummy,t:0.5});
    g.restore();
    grid.appendChild(card);
  }
}

/* ---------------- selected card ---------------- */
function updateSelCard(){
  const el=$('selcard'); const u=selSingle||(selected.length?selected[0]:null);
  if(!u){ el.innerHTML='<span class="nm">No unit selected</span><div class="role">Drag a box around Allied troops, or click one.</div>'; return; }
  const A=window.ASSETS[u.asset];
  const extra = selected.length>1 ? '<div class="stats">'+selected.length+' units selected — right-click to move all.</div>' : '';
  el.innerHTML='<canvas id="selcv" width="84" height="56"></canvas>'+
    '<div class="nm">'+A.name+'</div><div class="role">'+A.role+' · '+(u.faction||'')+'</div>'+
    '<div class="hpbar"><i style="width:'+clamp(u.hp/u.maxhp*100,0,100)+'%"></i></div>'+
    '<div class="stats">HP '+Math.ceil(Math.max(0,u.hp))+'/'+u.maxhp+(A.dmg?' · DMG '+A.dmg:'')+(A.range?' · RNG '+A.range:'')+(A.speed?' · SPD '+A.speed:'')+'</div>'+
    extra+'<div class="note">'+A.note+'</div>';
  const c=$('selcv'); if(c){ const g=c.getContext('2d'); g.fillStyle='#20261a'; g.fillRect(0,0,84,56);
    g.save(); g.translate(42,28); const dims={tank:[46,30],bunker:[60,42],ship:[36,52],infantry:[40,40]}[A.cat]||[44,44];
    if(A.cat==='aircraft'){} A.draw(g,dims[0],dims[1],{unit:{turret:0.2,ddScreen:true,flail:true,revealed:true},t:0.5}); g.restore(); }
}

/* ---------------- controls ---------------- */
function togglePause(){ if(gameOver)return; paused=!paused; $('btnPause').textContent=paused?'▶':'⏸'; $('btnPause').classList.toggle('on',paused); }
function setSpeed(s){ speedMul=s; paused=false; $('btnPause').textContent='⏸'; $('btnPause').classList.remove('on');
  [1,2,4].forEach(v=>$('btnSpeed'+v).classList.toggle('on',v===s)); }
$('btnPause').onclick=togglePause;
$('btnSpeed1').onclick=()=>setSpeed(1); $('btnSpeed2').onclick=()=>setSpeed(2); $('btnSpeed4').onclick=()=>setSpeed(4);
$('btnMines').onclick=toggleMines;
$('btnAssets').onclick=toggleAssets;
$('btnCloseAssets').onclick=toggleAssets;
$('btnHelp').onclick=()=>$('briefing').classList.add('open');
$('btnRestart').onclick=()=>location.reload();
$('btnStart').onclick=()=>{
  $('briefing').classList.remove('open');
  if(!started){ started=true; paused=false; initAudio(); log('Bombardment group firing on WN strongpoints. H-Hour 06:30.'); refreshHint(); }
};
function endGame(won,reason){
  gameOver=true; paused=true;
  const ov=document.createElement('div'); ov.className='overlay open';
  ov.innerHTML='<div class="panel" style="max-width:640px"><h2>'+(won?'🎖 Beachhead Secure':'The beachhead fails')+'</h2>'+
    '<p>'+reason+'</p>'+
    '<p>Allied units lost: <b>'+casualties.A+'</b> · German units lost: <b>'+casualties.G+'</b> · Troops landed (abstracted): <b>'+landed+'</b></p>'+
    '<p>'+(won?'By mid-morning the bluffs are in Allied hands and follow-up waves are pouring ashore — as at Omaha in reality, against the odds.':'Bradley considered evacuating Omaha on the real D-Day. Reform, clear lanes earlier, and force a draw before the armour counter-attacks.')+'</p>'+
    '<div class="center"><button class="bigbtn" onclick="location.reload()">↺ Land again</button></div></div>';
  document.body.appendChild(ov);
}

/* ---------------- init ---------------- */
function init(){
  structures=[];obstacles=[];mines=[];units=[];planes=[];projs=[];parts=[];
  LEVEL.structures.forEach(s=>makeStructure(s.asset,s.x,s.y,s.wn,s.wnName));
  const ORAD={hedgehog:12,belgian_gate:15,tetrahedron:12,mined_post:10,barbed_wire:10,at_ditch:15,asparagus:9};
  LEVEL.obstacles.forEach(o=>obstacles.push({asset:o.asset,x:o.x,y:o.y,rot:o.rot||0,alive:true,orad:ORAD[o.asset]||12,clearHp:o.asset==='barbed_wire'?30:o.asset==='hedgehog'?90:60,maxClear:90}));
  LEVEL.mines.forEach(m=>mines.push({asset:m.asset,x:m.x,y:m.y,alive:true,revealed:false}));
  // offshore destroyers (naval gunfire platforms)
  LEVEL.ships.forEach(s=>{ const u=makeUnit(s.asset,'ALLIED',s.x,s.y,{heading:-Math.PI/2}); u.holdPos=true; });
  // German garrison infantry at each strongpoint
  for(const wn of ['WN-74','WN-70','WN-66','WN-62']){
    const s=structures.find(x=>x.wn===wn); if(!s) continue;
    for(let i=0;i<2;i++){ const u=makeUnit('infantry','GERMAN',s.x-90+i*170,s.y+34,{holdPos:true}); u.goal=null; }
  }
  for(let i=0;i<4;i++){ const u=makeUnit('infantry','GERMAN',300+i*620,612,{holdPos:true}); }
  terrainCv=buildTerrain();
  buildAbilityBar(); renderObjectives(); updateSelCard();
  resize();
  log('Operation Neptune — Omaha Beach. Naval bombardment begins. H-Hour 06:30.');
}
init();

/* Debug/testing snapshot (also handy in the browser console: __ddayState()) */
window.__ddayState=function(){return {clock:fmtT(clockMin),casualties:{...casualties},
  units:units.map(u=>({a:u.asset,f:u.faction,x:Math.round(u.x),y:Math.round(u.y),hp:Math.round(u.hp),cd:+u.cd.toFixed(2),hd:+u.heading.toFixed(2),tur:+u.turret.toFixed(2),goal:u.goal&&u.goal.x!==undefined?{x:Math.round(u.goal.x),y:Math.round(u.goal.y)}:null,order:!!u.order,air:!!u.airborne})),
  structures:structures.map(s=>({a:s.asset,wn:s.wn,x:Math.round(s.x),y:Math.round(s.y),hp:Math.round(s.hp),dead:s.dead})),
  projs:projs.length,planes:planes.length,dbg:{...dbgStats,shotsA:dbgStats.shotsA,shotsG:dbgStats.shotsG}};};

/* ---------------- main loop ---------------- */
let lastT=performance.now(), uiTick=0;
function loop(now){
  requestAnimationFrame(loop);
  let dt=Math.min(0.05,(now-lastT)/1000); lastT=now;
  // camera keys
  const panSpd=900/cam.z*dt;
  if(keys['w']||keys['arrowup']) cam.y-=panSpd;
  if(keys['s']||keys['arrowdown']) cam.y+=panSpd;
  if(keys['a']||keys['arrowleft']) cam.x-=panSpd;
  if(keys['d']||keys['arrowright']) cam.x+=panSpd;
  if(keys['w']||keys['a']||keys['s']||keys['d']) clampCam();

  if(!paused&&started&&!gameOver){
    const gdt=dt*speedMul;
    clockMin+=gdt*1.0; // 1 real second = 1 game minute at 1×
    if(clockMin>=720){ clockMin=720; }
    // waves
    while(waveIdx<window.LEVEL_WAVES.length){
      const wv=window.LEVEL_WAVES[waveIdx];
      const [hh,mm2]=wv.at.split(':').map(Number);
      if(clockMin>=hh*60+mm2){ spawnWave(wv.do); if(wv.msg) log(wv.msg, wv.do.includes('pz')||wv.do==='panther'||wv.do==='tiger'?'bad':''); waveIdx++; }
      else break;
    }
    // ability cooldowns
    for(const id in abilityCD) if(abilityCD[id]>0) abilityCD[id]=Math.max(0,abilityCD[id]-gdt);
    if(aaSuppressed>0) aaSuppressed-=gdt;

    for(const u of [...units]) updateUnit(u,gdt);
    for(const s of structures) updateStructure(s,gdt);
    for(const p of planes) planeAct(p,gdt);
    planes=planes.filter(p=>!p.dead);
    updateProjectiles(gdt);
    updateObjectives(gdt);
    // particles
    for(const p of parts){ p.life-=gdt; p.x+=(p.vx||0)*gdt; p.y+=(p.vy||0)*gdt; if(p.vy)p.vy+=(p.type==='fire'?60:-14)*gdt; }
    parts=parts.filter(p=>p.life>0);
    // obstacles cleared by blast
    for(const o of obstacles){ if(o.alive&&o.clearHp<=0) o.alive=false; }

    // clock UI + phase
    $('clock').textContent=fmtT(clockMin);
    const phases=[[360,'Pre-H-Hour bombardment — 6 June 1944'],[390,'H-HOUR — first waves ashore'],[450,'Assault waves ashore — force the draws'],[540,'German armour counter-attacks'],[720,'Secure the beachhead by 12:00']];
    let ph=phases[0][1]; for(const [t,txt] of phases) if(clockMin>=t) ph=txt;
    $('phase').textContent=ph;
    if(Math.floor(now/900)!==uiTick){ uiTick=Math.floor(now/900); refreshHint(); }

    // win / lose
    const objs=LEVEL.objectives;
    const coreDone=objs.filter(o=>['wn62','wn66','wn70','draws','road'].includes(o.id)).every(o=>o.done);
    if(coreDone&&!gameOver){
      endGame(true,'WN-62, WN-66 and WN-70 are destroyed, two draws are seized and armour holds the bluff-top road. Omaha is a beachhead — the invasion has its western anchor.');
    } else if(clockMin>=720&&!gameOver){
      endGame(false,'Noon arrives and the beachhead is still not secure: the strongpoints still fire down the draws and the follow-up waves have nowhere to go.');
    } else if(casualties.A>=56&&waveIdx>=window.LEVEL_WAVES.length&&!gameOver){
      endGame(false,'The assault waves have been shot to pieces on the sand and there is nothing left afloat to land. The beachhead dies where it was born.');
    }
  }
  // ability buttons refresh
  document.querySelectorAll('.ability').forEach(el=>{
    const id=el.id.replace('ab-',''); const cd=abilityCD[id]||0;
    const ab=window.LEVEL_ABILITIES.find(a=>a.id===id);
    el.disabled=cd>0;
    el.querySelector('.cdbar').style.width=(cd>0?(100-cd/ab.cd*100):100)+'%';
    if(cd>0) el.querySelector('b').textContent=ab.name+' — '+Math.ceil(cd)+'s';
    else el.querySelector('b').textContent=ab.name;
  });
  // selected card hp refresh (cheap, every ~200ms via frame count)
  if(selSingle&&(selSingle.dead)) { selSingle=null; updateSelCard(); }
  render();
}
requestAnimationFrame(loop);
})();
