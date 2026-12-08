/* ============================================================================
   D-DAY 3D DEMO — Omaha Beach, 6 June 1944
   A cinematic, fully-animated 3D reconstruction built on the same research,
   asset library concepts and level data as the 2D tactical game.
   Three.js is vendored locally (js/vendor/three.module.min.js) — no CDN.
   ========================================================================== */
import * as THREE from './vendor/three.module.min.js';

const errBox = document.getElementById('err');
window.addEventListener('error', e => { errBox.style.display='block'; errBox.textContent='Error: '+e.message; });

const container = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ antialias:true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1, 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xcdbfa3);
scene.fog = new THREE.Fog(0xd6c9ab, 1100, 3400);

const camera = new THREE.PerspectiveCamera(55, innerWidth/innerHeight, 1, 6000);

/* lights — dawn, sun low in the east */
scene.add(new THREE.HemisphereLight(0xffe9c4, 0x5a5a44, 1.05));
const sun = new THREE.DirectionalLight(0xffd9a0, 2.3);
sun.position.set(1300, 620, 350);
sun.castShadow = true;
sun.shadow.mapSize.set(2048,2048);
sun.shadow.camera.left=-1500; sun.shadow.camera.right=1500;
sun.shadow.camera.top=1200; sun.shadow.camera.bottom=-1200;
sun.shadow.camera.far=4000; sun.shadow.bias=-0.0006;
scene.add(sun); scene.add(sun.target);

/* ---------------- helpers ---------------- */
const V3=(x,y,z)=>new THREE.Vector3(x,y,z);
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const lerp=(a,b,t)=>a+(b-a)*t;
const smooth=t=>t*t*(3-2*t);
function angDiff(a,b){ let d=a-b; while(d>Math.PI)d-=Math.PI*2; while(d<-Math.PI)d+=Math.PI*2; return d; }
function hash2(x,z){ const s=Math.sin(x*127.1+z*311.7)*43758.5453; return s-Math.floor(s); }

/* level data (loaded by classic script before this module) */
const LEVEL = window.LEVEL_BUILD ? window.LEVEL_BUILD() : null;
const X = x2 => x2-1300, Z = y2 => y2-750;
const DRAWS_X = LEVEL ? LEVEL.DRAWS.map(d=>X(d.x)) : [-870,-120,380,820];

/* terrain height field: z+ = seaward (south), z- = inland (north) */
const PROFILE=[ [750,-10],[430,-4],[340,-1.5],[215,1.1],[70,3.0],[28,4.4],[-8,4.6],[-115,6.5],[-175,21],[-245,34],[-330,32],[-750,30] ];
function profileH(z){
  for(let i=0;i<PROFILE.length-1;i++){
    const [z1,h1]=PROFILE[i],[z2,h2]=PROFILE[i+1];
    if((z<=z1&&z>=z2)||(z>=z1&&z<=z2)){
      const t=(z-z1)/(z2-z1); return lerp(h1,h2,smooth(clamp(t,0,1)));
    }
  }
  return z>0?-8:30;
}
function getH(x,z){
  let h=profileH(z);
  // seawall ridge
  h += 1.6*Math.exp(-Math.pow((z-24)/9,2));
  // rolling noise (gentler on the beach)
  const amp = z<-115 ? 2.6 : (z<40?0.35:0.8);
  h += Math.sin(x*0.011)*Math.cos(z*0.013)*amp + Math.sin(x*0.041+z*0.027)*amp*0.45;
  // bluff roughness
  if(z<-105&&z>-250) h += Math.sin(x*0.09)*Math.sin(z*0.11)*2.2;
  // carve draw channels through the bluff
  if(z<-100&&z>-260){
    const f=Math.sin(clamp((z+245)/145,0,1)*Math.PI);
    for(const dx of DRAWS_X){
      const g=Math.exp(-Math.pow((x-dx)/88,2));
      h = lerp(h, 6.5, g*f*0.94);
    }
  }
  return h;
}

/* ---------------- textures ---------------- */
function canvasTex(draw,size=128){
  const c=document.createElement('canvas'); c.width=c.height=size;
  draw(c.getContext('2d'),size);
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; return t;
}
const starTex = canvasTex((g,s)=>{ g.clearRect(0,0,s,s); g.fillStyle='#f2f0e4'; g.beginPath();
  for(let i=0;i<10;i++){ const a=-Math.PI/2+i*Math.PI/5, r=i%2?s*0.22:s*0.46; const x=s/2+Math.cos(a)*r,y=s/2+Math.sin(a)*r; i?g.lineTo(x,y):g.moveTo(x,y);} g.closePath(); g.fill(); });
const crossTex = canvasTex((g,s)=>{ g.clearRect(0,0,s,s); g.fillStyle='#e8e8e8'; g.fillRect(s*0.08,s*0.4,s*0.84,s*0.2); g.fillRect(s*0.4,s*0.08,s*0.2,s*0.84);
  g.fillStyle='#1c1c1c'; g.fillRect(s*0.2,s*0.44,s*0.6,s*0.12); g.fillRect(s*0.44,s*0.2,s*0.12,s*0.6); });
const smokeTex = canvasTex((g,s)=>{ const gr=g.createRadialGradient(s/2,s/2,2,s/2,s/2,s/2);
  gr.addColorStop(0,'rgba(255,255,255,.85)'); gr.addColorStop(0.55,'rgba(255,255,255,.42)'); gr.addColorStop(1,'rgba(255,255,255,0)');
  g.fillStyle=gr; g.fillRect(0,0,s,s); },128);
const fireTex = canvasTex((g,s)=>{ const gr=g.createRadialGradient(s/2,s/2,2,s/2,s/2,s/2);
  gr.addColorStop(0,'rgba(255,255,230,1)'); gr.addColorStop(0.3,'rgba(255,190,80,.9)'); gr.addColorStop(0.65,'rgba(230,100,30,.45)'); gr.addColorStop(1,'rgba(200,60,10,0)');
  g.fillStyle=gr; g.fillRect(0,0,s,s); },128);

/* ---------------- materials & geometry cache ---------------- */
const std=(c,r=0.9,m=0.05)=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m});
const M={
  concrete:std(0x8f8f88,.95), concreteD:std(0x75756e,.95), earth:std(0x6e5f45,1),
  steel:std(0x55554e,.6,.5), darkSteel:std(0x33332e,.55,.5),
  olive:std(0x5b613f,.75,.15), oliveD:std(0x4a5036,.8,.15), panzer:std(0x565a4a,.8,.15),
  panzerD:std(0x45493c,.85,.15), wood:std(0x6d5a3c,.95), woodD:std(0x55462e,.95),
  black:std(0x1e1e1a,.8,.2), white:std(0xe8e4d4,.8), red:std(0xb03a2a,.7),
  hullGrey:std(0x6a7076,.55,.35), hullDark:std(0x4c5258,.6,.35),
  canvasDD:std(0x7a7d63,.95), skin:std(0xc9a586,.8),
};
const BOXG=new THREE.BoxGeometry(1,1,1);
const CYLG=new THREE.CylinderGeometry(1,1,1,12);
const SPHG=new THREE.SphereGeometry(1,12,9);
function B(parent,w,h,d,mat,x,y,z,rx=0,ry=0,rz=0){
  const m=new THREE.Mesh(BOXG,mat); m.scale.set(w,h,d); m.position.set(x,y,z); m.rotation.set(rx,ry,rz);
  m.castShadow=true; m.receiveShadow=true; parent.add(m); return m;
}
function C(parent,r,len,mat,x,y,z,rx=0,ry=0,rz=0,seg){
  const geo=seg?new THREE.CylinderGeometry(r,r,len,seg):CYLG;
  const m=new THREE.Mesh(geo,mat);
  if(!seg) m.scale.set(r,len,r);
  m.position.set(x,y,z); m.rotation.set(rx,ry,rz); m.castShadow=true; m.receiveShadow=true; parent.add(m); return m;
}
function beam(parent,a,b,r,mat){
  const d=new THREE.Vector3().subVectors(b,a), len=d.length();
  const m=new THREE.Mesh(CYLG,mat); m.scale.set(r,len,r);
  m.position.copy(a).addScaledVector(d,0.5);
  m.quaternion.setFromUnitVectors(V3(0,1,0), d.normalize());
  m.castShadow=true; parent.add(m); return m;
}
function shadowify(g,cast=true){ g.traverse(o=>{ if(o.isMesh){ o.castShadow=cast; o.receiveShadow=true; } }); }

/* ---------------- terrain ---------------- */
const staticGroup=new THREE.Group(); scene.add(staticGroup);
let terrainMesh;
function buildTerrain(){
  const geo=new THREE.PlaneGeometry(2600,1500,170,100);
  geo.rotateX(-Math.PI/2);
  const pos=geo.attributes.position;
  const colors=new Float32Array(pos.count*3);
  const cSand=new THREE.Color(0xc2a87c), cWet=new THREE.Color(0x9a8663), cShingle=new THREE.Color(0x9a8d78),
        cBluff=new THREE.Color(0x8a7c52), cGrass=new THREE.Color(0x77804e), cRoad=new THREE.Color(0xa79a80),
        tmp=new THREE.Color();
  const fields=[0x828a55,0x6f7a48,0x8a8a5c,0x7d8452,0x94835e,0x717c4a].map(c=>new THREE.Color(c));
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i), z=pos.getZ(i);
    const h=getH(x,z); pos.setY(i,h);
    const n=hash2(Math.floor(x/37),Math.floor(z/37))*0.14-0.07;
    if(z>215) tmp.copy(cWet);
    else if(z>38) tmp.copy(cSand);
    else if(z>12) tmp.copy(cShingle);
    else if(z>-115) tmp.copy(cSand).lerp(cGrass,0.35);
    else if(z>-245) tmp.copy(cBluff);
    else{
      const cell=fields[Math.floor(hash2(Math.floor((x+1300)/190),Math.floor((z+750)/150))*fields.length)%fields.length];
      tmp.copy(cell);
    }
    // bluff scrub variation
    if(z<-105&&z>-245&&hash2(Math.floor(x/23),Math.floor(z/23))>0.6) tmp.lerp(new THREE.Color(0x5d663f),0.5);
    // roads
    if(Math.abs(z+310)<9) tmp.copy(cRoad);
    for(const dx of DRAWS_X){ if(Math.abs(x-dx)<9&&z<-90&&z>-330) tmp.copy(cRoad); }
    tmp.offsetHSL(0,0,n*0.5);
    colors[i*3]=tmp.r; colors[i*3+1]=tmp.g; colors[i*3+2]=tmp.b;
  }
  geo.setAttribute('color',new THREE.BufferAttribute(colors,3));
  geo.computeVertexNormals();
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.96,metalness:0});
  terrainMesh=new THREE.Mesh(geo,mat);
  terrainMesh.receiveShadow=true;
  staticGroup.add(terrainMesh);
}
/* sea */
let seaMesh, seaBase;
function buildSea(){
  const geo=new THREE.PlaneGeometry(3000,850,72,26);
  geo.rotateX(-Math.PI/2);
  seaBase=geo.attributes.position.array.slice();
  const mat=new THREE.MeshStandardMaterial({color:0x2f6478,roughness:0.32,metalness:0.15,transparent:true,opacity:0.86});
  seaMesh=new THREE.Mesh(geo,mat);
  seaMesh.position.set(0,0.35,690);
  scene.add(seaMesh);
}
const foamStrips=[];
function buildFoam(){
  const mat=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0.4,depthWrite:false});
  [255,305,365].forEach((z,i)=>{
    const m=new THREE.Mesh(new THREE.PlaneGeometry(2600,7),mat.clone());
    m.rotation.x=-Math.PI/2; m.position.set(0,0.75,z); m.userData.z0=z; m.userData.i=i;
    scene.add(m); foamStrips.push(m);
  });
}

/* ---------------- static builders (bunkers, obstacles, houses...) ---------------- */
function embrasure(parent,w,y,z){
  B(parent,w,3,1.2,M.black,0,y,z);
}
function buildCasemate(){
  const g=new THREE.Group();
  B(g,36,11,23,M.concrete,0,5.5,0);
  B(g,36,3,10,M.concreteD,0,2.2,13,0.5,0,0);            // sloped front
  embrasure(g,11,6.5,12);
  C(g,0.95,15,M.darkSteel,0,6.5,17,Math.PI/2);          // barrel seaward (+z)
  C(g,1.6,3,M.darkSteel,0,6.5,23.5,Math.PI/2);          // muzzle
  // camo patches + vent dome + reused tank-turret ring
  B(g,12,0.7,8,M.earth,-8,11.3,-3,0,0.4,0); B(g,9,0.7,7,M.earth,10,11.3,4,0,-0.3,0);
  const vent=new THREE.Mesh(SPHG,M.concreteD); vent.scale.set(4,2.4,4); vent.position.set(-10,11,2); g.add(vent);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(4.4,0.8,8,20),M.steel);
  ring.rotation.x=Math.PI/2; ring.position.set(11,11.2,-4); ring.castShadow=true; g.add(ring);
  // earth mound behind
  const mound=new THREE.Mesh(SPHG,M.earth); mound.scale.set(24,6,15); mound.position.set(0,1,-13); mound.receiveShadow=true; g.add(mound);
  return g;
}
function buildMgBunker(){
  const g=new THREE.Group();
  B(g,19,8,15,M.concrete,0,4,0);
  embrasure(g,9,4.6,7.8);
  C(g,0.35,9,M.black,0,4.6,11,Math.PI/2);
  B(g,8,0.6,6,M.earth,4,8.3,-2,0,0.5,0);
  const mound=new THREE.Mesh(SPHG,M.earth); mound.scale.set(15,4.5,11); mound.position.set(0,0.8,-9); g.add(mound);
  return g;
}
function buildTobruk(){
  const g=new THREE.Group();
  C(g,5.2,4.2,M.concrete,0,2.1,0);
  C(g,3.7,4.6,M.black,0,2.3,0);
  C(g,0.3,7,M.black,0,4.4,2.6,Math.PI/2.4);
  C(g,1.5,1.6,M.steel,0,4.6,-1);
  return g;
}
function buildPak(){
  const g=new THREE.Group();
  C(g,8,1.6,M.earth,0,0.8,0);
  B(g,11,6.5,0.7,M.panzerD,0,4.2,2.2,-0.18,0,0);         // gun shield
  C(g,0.55,13,M.darkSteel,0,5,8,Math.PI/2);              // barrel +z
  C(g,2.4,0.8,M.black,-4.6,2.4,0,0,0,Math.PI/2); C(g,2.4,0.8,M.black,4.6,2.4,0,0,0,Math.PI/2);
  B(g,3,2,4,M.panzerD,0,2.6,-3.4);
  return g;
}
function buildMortar(){
  const g=new THREE.Group();
  C(g,5.5,2.4,M.earth,0,1.2,0);
  C(g,3.9,2.8,M.black,0,1.4,0);
  C(g,0.85,7,M.darkSteel,0,4.2,1.4,0.7,0,0);
  B(g,4.5,0.5,4.5,M.steel,0,0.4,2.6);
  return g;
}
function buildNebel(){
  const g=new THREE.Group();
  B(g,13,2.2,10,M.panzerD,0,1.4,0);
  for(let r=0;r<2;r++) for(let c=0;c<3;c++){
    C(g,1.15,8,M.darkSteel,-3.6+c*3.6,4.2,-1+r*3.2,0.85,0,0);
  }
  B(g,10,1,6,M.earth,0,0.6,6.5);
  return g;
}
function buildObs(){
  const g=new THREE.Group();
  B(g,21,12,17,M.concrete,0,6,0);
  C(g,5.4,4,M.concreteD,0,13.6,0);
  embrasure(g,7,5,8.8);
  B(g,9,0.6,6,M.earth,-4,12.3,3,0,0.3,0);
  return g;
}
const BUNKER_BUILDERS={casemate75:buildCasemate,mg_bunker:buildMgBunker,tobruk:buildTobruk,pak40:buildPak,mortar:buildMortar,nebelwerfer:buildNebel,obs_bunker:buildObs};
const BUNKER_HP={casemate75:300,mg_bunker:170,tobruk:60,pak40:75,mortar:50,nebelwerfer:65,obs_bunker:210};
const BUNKER_RANGE={casemate75:255,mg_bunker:215,tobruk:210,pak40:250,mortar:300,nebelwerfer:330,obs_bunker:120};
const structures=[]; // {group,pos,hp,maxhp,asset,alive,fireT,wn,x,z}

function buildHedgehog(){
  const g=new THREE.Group(); const s=9;
  beam(g,V3(0,-s*0.3,0),V3(0,s*0.75,s*0.35),0.85,M.steel);
  beam(g,V3(0,-s*0.3,0),V3(s*0.7,-s*0.45,-s*0.4),0.85,M.steel);
  beam(g,V3(0,-s*0.3,0),V3(-s*0.7,-s*0.1,s*0.45),0.85,M.steel);
  beam(g,V3(0,-s*0.3,0),V3(-s*0.25,s*0.55,-s*0.6),0.8,M.steel);
  shadowify(g,false); return g;
}
function buildGate(){
  const g=new THREE.Group();
  const w=17,h=11;
  // frame grid facing seaward
  B(g,w,1.1,1.1,M.steel,0,h,0); B(g,w,1.1,1.1,M.steel,0,1.2,0);
  B(g,1.1,h,1.1,M.steel,-w/2,h/2,0); B(g,1.1,h,1.1,M.steel,w/2,h/2,0); B(g,1.1,h,1.1,M.steel,0,h/2,0);
  B(g,w,0.9,0.9,M.steel,0,h*0.55,0);
  // back legs + rollers
  beam(g,V3(-w/2,h,0),V3(-w/2-4,0,-7),0.7,M.steel);
  beam(g,V3(w/2,h,0),V3(w/2+4,0,-7),0.7,M.steel);
  C(g,1.6,3,M.concreteD,-6,1.4,2,0,0,Math.PI/2); C(g,1.6,3,M.concreteD,6,1.4,2,0,0,Math.PI/2);
  shadowify(g,false); return g;
}
function buildTetra(){
  const g=new THREE.Group(); const a=V3(0,10,0),b=V3(-8,0,6),c=V3(8,0,6),d=V3(0,0,-8);
  beam(g,a,b,1,M.steel); beam(g,a,c,1,M.steel); beam(g,a,d,1,M.steel);
  beam(g,b,c,0.9,M.steel); beam(g,c,d,0.9,M.steel); beam(g,d,b,0.9,M.steel);
  shadowify(g,false); return g;
}
function buildMinedPost(){
  const g=new THREE.Group();
  beam(g,V3(0,0,-4),V3(0,11,5),1.15,M.wood);
  beam(g,V3(0,0,-4),V3(0,7,1),0.8,M.woodD);
  C(g,2.1,1.6,M.darkSteel,0,11.6,5.4,Math.PI/2.3); // Teller mine on top
  shadowify(g,false); return g;
}
function buildWire(){
  const g=new THREE.Group();
  for(let i=0;i<5;i++){
    const t=new THREE.Mesh(new THREE.TorusGeometry(2.6,0.32,6,14),M.darkSteel);
    t.position.set(-8+i*4,2.4,(i%2?1.6:-1.2)); t.rotation.set(Math.PI/2+(i%2?0.5:-0.4),i*0.8,0);
    g.add(t);
  }
  C(g,0.35,7,M.woodD,-9,3.2,0,0,0,0.25); C(g,0.35,7,M.woodD,9,3.2,0,0,0,-0.25);
  shadowify(g,false); return g;
}
function buildAsparagus(){
  const g=new THREE.Group();
  beam(g,V3(0,0,0),V3(2.5,13,-2),0.8,M.wood);
  const s=new THREE.Mesh(SPHG,M.darkSteel); s.scale.set(1.5,1.5,1.5); s.position.set(2.5,13.4,-2); g.add(s);
  shadowify(g,false); return g;
}
function buildTeller(){
  const g=new THREE.Group();
  C(g,2.4,1.1,M.darkSteel,0,0.7,0);
  B(g,4.2,0.5,0.9,M.black,0,1.35,0); B(g,0.9,0.5,4.2,M.black,0,1.35,0);
  shadowify(g,false); return g;
}
function buildDitch(){
  const g=new THREE.Group();
  B(g,30,1.2,9,M.earth,0,0.4,0);
  B(g,30,1.4,5.5,std(0x2e2a20,1),0,0.5,0);
  shadowify(g,false); return g;
}
const OBST_BUILDERS={hedgehog:buildHedgehog,belgian_gate:buildGate,tetrahedron:buildTetra,mined_post:buildMinedPost,barbed_wire:buildWire,asparagus:buildAsparagus,teller_mine:buildTeller,at_ditch:buildDitch};

function buildHouse(){
  const g=new THREE.Group();
  B(g,17,9,13,std(0xcfc4a8,.95),0,4.5,0);
  B(g,19,1,8.5,std(0x8a5a4a,.95),0,11.6,-3.4,0.62,0,0);
  B(g,19,1,8.5,std(0x7d5142,.95),0,11.6,3.4,-0.62,0,0);
  B(g,2.2,4,2.2,std(0x9a8d78,.95),5,13,-1);
  B(g,3,5.5,0.8,M.woodD,0,2.8,6.8);
  shadowify(g); return g;
}
function buildChurch(){
  const g=new THREE.Group();
  B(g,20,12,30,std(0xb8b09a,.95),0,6,0);
  B(g,22,1,17,std(0x7a6a58,.95),0,14,-8,0.62,0,0); B(g,22,1,17,std(0x6e5f4e,.95),0,14,8,-0.62,0,0);
  B(g,9,20,9,std(0xb8b09a,.95),0,10,-18);
  const spire=new THREE.Mesh(new THREE.ConeGeometry(6.4,11,4),std(0x5d5648,.95));
  spire.position.set(0,25.5,-18); spire.rotation.y=Math.PI/4; spire.castShadow=true; g.add(spire);
  shadowify(g); return g;
}
function buildTree(){
  const g=new THREE.Group();
  C(g,0.7,7,M.woodD,0,3.5,0);
  const c1=new THREE.Mesh(SPHG,std(0x4a6038,.95)); c1.scale.set(5.5,6,5.5); c1.position.y=10; c1.castShadow=true; g.add(c1);
  const c2=new THREE.Mesh(SPHG,std(0x5d7748,.95)); c2.scale.set(3.8,4.2,3.8); c2.position.set(2.5,13,1); c2.castShadow=true; g.add(c2);
  return g;
}

const mineMarkers=new THREE.Group(); scene.add(mineMarkers);
function placeStatics(){
  if(!LEVEL) return;
  // bunkers / strongpoints
  for(const s of LEVEL.structures){
    const b=BUNKER_BUILDERS[s.asset]; if(!b) continue;
    const g=b(); const x=X(s.x), z=Z(s.y);
    g.position.set(x,getH(x,z)-0.5,z);
    g.rotation.y=(hash2(s.x,s.y)-0.5)*0.22;
    staticGroup.add(g);
    structures.push({group:g,asset:s.asset,wn:s.wn,x,z,hp:BUNKER_HP[s.asset]||100,maxhp:BUNKER_HP[s.asset]||100,
      alive:true,fireT:2+hash2(s.x,s.y)*3,range:BUNKER_RANGE[s.asset]||220});
  }
  // obstacles (sampled for performance)
  let idx=0;
  for(const o of LEVEL.obstacles){
    idx++;
    const step = o.asset==='barbed_wire'?3 : (o.asset==='asparagus'?2:2);
    if(idx%step!==0 && o.asset!=='at_ditch') continue;
    const b=OBST_BUILDERS[o.asset]; if(!b) continue;
    const g=b(); const x=X(o.x), z=Z(o.y);
    const gy=o.asset==='belgian_gate'||o.asset==='mined_post'||o.asset==='hedgehog'||o.asset==='tetrahedron'
      ? Math.max(getH(x,z),-2.2) : getH(x,z);
    g.position.set(x,gy,z); g.rotation.y=o.rot||0;
    staticGroup.add(g);
  }
  // teller mines with demo markers (sampled)
  let mi=0;
  for(const m of LEVEL.mines){
    if(m.asset!=='teller_mine') continue;
    if(++mi%4!==0) continue;
    const g=buildTeller(); const x=X(m.x), z=Z(m.y);
    g.position.set(x,getH(x,z),z); staticGroup.add(g);
    const flag=new THREE.Group();
    C(flag,0.16,7,M.woodD,0,3.5,0);
    const cone=new THREE.Mesh(new THREE.ConeGeometry(1.7,3.2,4),M.red);
    cone.position.set(0,7.6,0); cone.rotation.x=Math.PI; flag.add(cone);
    flag.position.set(x+3,getH(x+3,z+2),z+2);
    mineMarkers.add(flag);
  }
  mineMarkers.visible=false;
  // villages, church, trees, bocage
  for(const d of LEVEL.decor){
    if(d.kind==='house'){
      const g=buildHouse(); const x=X(d.x),z=Z(d.y);
      g.position.set(x,getH(x,z),z); g.rotation.y=d.rot||0; g.scale.setScalar(d.s||1);
      staticGroup.add(g);
    } else if(d.kind==='church'){
      const g=buildChurch(); const x=X(d.x),z=Z(d.y);
      g.position.set(x,getH(x,z),z); staticGroup.add(g);
    } else if(d.kind==='tree'&&hash2(d.x,d.y)>0.35){
      const g=buildTree(); const x=X(d.x),z=Z(d.y);
      g.position.set(x,getH(x,z),z); g.scale.setScalar(0.9+hash2(d.y,d.x)*0.7);
      staticGroup.add(g);
    } else if(d.kind==='bocage'){
      const x=X(d.x),z=Z(d.y);
      const len=d.w||140;
      const g=new THREE.Group();
      const alongX=d.horiz;
      B(g,alongX?len:3.2,3.4,alongX?3.2:len,std(0x3f5230,.95),0,1.7,0);
      for(let i=0;i<5;i++){
        const s=new THREE.Mesh(SPHG,std(0x556b3e,.95));
        const t=(i-2)/2;
        s.scale.set(4.5,3.4,4.5);
        s.position.set(alongX?t*len*0.4:0,3.8,alongX?0:t*len*0.4);
        s.castShadow=true; g.add(s);
      }
      g.position.set(x,getH(x,z),z); staticGroup.add(g);
    }
  }
}

/* ---------------- labels ---------------- */
const labelDefs=[];
function addLabel(text,x,z,hOff=26,cls=''){
  const el=document.createElement('div'); el.className='lab '+cls; el.textContent=text;
  document.getElementById('labels').appendChild(el);
  labelDefs.push({el,pos:V3(x,getH(x,z)+hOff,z)});
}
function placeLabels(){
  if(!LEVEL) return;
  const wnPos={};
  for(const s of structures){ if(s.asset==='casemate75'&&!wnPos[s.wn]) wnPos[s.wn]=s; }
  for(const wn in wnPos){ const s=wnPos[wn]; addLabel(wn+' · '+({ 'WN-62':'Colleville','WN-66':'St-Laurent','WN-70':'Les Moulins','WN-74':'Vierville' }[wn]||''), s.x, s.z, 34, 'red'); }
  LEVEL.DRAWS.forEach(d=>addLabel(d.id+' '+d.name, X(d.x), Z(560), 20));
  addLabel('Pointe du Hoc', -1240, -60, 30, 'blue');
  addLabel('Utah Beach →', -1240, 120, 24, 'blue');
  addLabel('English Channel', 300, 560, 16, 'blue');
  addLabel('Colleville-sur-Mer', X(2120), Z(300), 30);
  addLabel('Vierville', X(430), Z(290), 30);
}
let labelsOn=true;
const projV=new THREE.Vector3();
function updateLabels(){
  for(const L of labelDefs){
    if(!labelsOn){ L.el.style.display='none'; continue; }
    projV.copy(L.pos).project(camera);
    if(projV.z>1||projV.x<-1.1||projV.x>1.1||projV.y<-1.1||projV.y>1.1){ L.el.style.display='none'; continue; }
    L.el.style.display='block';
    L.el.style.left=((projV.x*0.5+0.5)*innerWidth)+'px';
    L.el.style.top=((-projV.y*0.5+0.5)*innerHeight)+'px';
  }
}

/* ---------------- vehicle builders ---------------- */
function decalTex(kind){ return kind==='US'?starTex:crossTex; }
function topDecal(parent,kind,size,x,y,z){
  const m=new THREE.Mesh(new THREE.PlaneGeometry(size,size),new THREE.MeshBasicMaterial({map:decalTex(kind),transparent:true}));
  m.rotation.x=-Math.PI/2; m.position.set(x,y,z); parent.add(m); return m;
}
const TANKSPEC={
  sherman:{len:15,w:7.4,hull:M.olive,turret:M.olive,barrel:10,scale:1},
  sherman_dd:{len:15,w:7.4,hull:M.olive,turret:M.olive,barrel:10,scale:1,dd:true},
  sherman_crab:{len:15,w:7.4,hull:M.oliveD,turret:M.oliveD,barrel:10,scale:1,crab:true},
  sherman_firefly:{len:15,w:7.4,hull:M.olive,turret:M.olive,barrel:16,scale:1},
  churchill_avre:{len:17,w:8.2,hull:M.oliveD,turret:M.oliveD,barrel:4,scale:1.12,avre:true},
  sherman_dozer:{len:15,w:7.4,hull:M.olive,turret:M.olive,barrel:10,scale:1,dozer:true},
  pz4:{len:15,w:7.6,hull:M.panzer,turret:M.panzer,barrel:12,scale:1,mark:'DE'},
  panther:{len:17,w:8.4,hull:M.panzer,turret:M.panzer,barrel:17,scale:1.12,mark:'DE',muzzle:true},
  tiger:{len:19,w:9.4,hull:M.panzerD,turret:M.panzerD,barrel:19,scale:1.3,mark:'DE',muzzle:true},
};
function makeTank(kind){
  const sp=TANKSPEC[kind]||TANKSPEC.sherman;
  const g=new THREE.Group();
  const L=sp.len, Wd=sp.w;
  // tracks + wheels
  for(const s of [-1,1]){
    B(g,2.1,2.6,L+1.5,M.black,s*(Wd/2-0.9),1.5,0);
    for(let i=0;i<4;i++){
      const w=C(g,1.05,0.5,M.darkSteel,s*(Wd/2+0.12),1.25,-L/2+2.4+i*(L-4.8)/3,0,0,Math.PI/2);
      w.castShadow=false;
    }
  }
  // hull + glacis
  B(g,Wd-1.4,2.3,L,M.hull||sp.hull,0,3.1,0);
  B(g,Wd-1.4,2.4,3.2,sp.hull,0,3.1,L/2-0.6,0.55,0,0);
  B(g,Wd-1.6,0.8,3.4,sp.hull,0,4.15,-L/2+2.4);
  if(kind==='panther') B(g,Wd-1.2,3,1.2,sp.hull,0,2.6,L/2+0.8,-0.35,0,0);
  // turret group (forward +z)
  const turret=new THREE.Group(); turret.position.set(0,4.6,-L*0.06); g.add(turret);
  const tw=Wd*0.62;
  const tb=B(turret,tw,2,L*0.42,sp.turret,0,1,0);
  tb.geometry=BOXG;
  B(turret,tw*0.8,1.1,L*0.2,sp.turret,0,0.6,L*0.24);
  const barrelLen=sp.barrel*1.35;
  const barrel=C(turret,0.3,barrelLen,sp.hull,0,1.15,L*0.21+barrelLen/2,Math.PI/2);
  barrel.castShadow=false;
  if(sp.muzzle) C(turret,0.55,2.4,sp.hull,0,1.15,L*0.21+barrelLen-1,Math.PI/2);
  if(sp.avre){
    C(turret,1.05,3.4,M.darkSteel,0,1.3,L*0.3,Math.PI/2.6);
    // fascine bundle on hull front
    for(let i=0;i<5;i++) C(g,0.85,L*0.42,M.wood,-2.6+i*1.3,4.6,L/2+1.4,0,0,Math.PI/2);
  }
  C(turret,0.95,1.1,sp.turret,tw*0.22,2.2,-L*0.05); // cupola
  const mark=sp.mark||'US';
  topDecal(turret,mark,4.4,-tw*0.16,2.06,L*0.02);
  // DD canvas screen
  let screen=null;
  if(sp.dd){
    screen=new THREE.Group();
    const sw=Wd+2.4, sl=L+3, sh=4.6, sy=5.4;
    B(screen,sw,sh,0.5,M.canvasDD,0,sy,sl/2); B(screen,sw,sh,0.5,M.canvasDD,0,sy,-sl/2);
    B(screen,0.5,sh,sl,M.canvasDD,-sw/2,sy,0); B(screen,0.5,sh,sl,M.canvasDD,sw/2,sy,0);
    for(let i=-2;i<=2;i++) B(screen,0.35,sh,0.35,M.woodD,i*sw/4.4,sy,sl/2+0.35);
    g.add(screen);
  }
  // Crab flail drum
  let drum=null;
  if(sp.crab){
    drum=new THREE.Group(); drum.position.set(0,2.1,L/2+3.4);
    const dc=C(drum,1.25,Wd+1.6,M.steel,0,0,0,0,0,Math.PI/2);
    for(let i=0;i<10;i++){
      const a=i/10*Math.PI*2;
      const ch=B(drum,0.3,0.3,3.2,M.black,-Wd/2+1+i*(Wd-2)/9,Math.sin(a)*2.1,Math.cos(a)*2.1,0,0,0);
      ch.rotation.x=-a;
    }
    B(g,0.7,1,5,M.darkSteel,-Wd/2-0.4,3.4,L/2+1.6); B(g,0.7,1,5,M.darkSteel,Wd/2+0.4,3.4,L/2+1.6);
    g.add(drum);
  }
  if(sp.dozer) B(g,Wd+2.4,3.4,1,M.steel,0,2.2,L/2+2.2,0.25,0,0);
  if(kind==='pz4'){ for(const s of [-1,1]) B(g,0.5,2.6,L*0.7,M.panzerD,s*(Wd/2+0.25),2.8,0); }
  g.scale.setScalar(sp.scale||1);
  shadowify(g);
  return {group:g,turret,drum,screen,barrelLen:barrelLen*sp.scale,scale:sp.scale};
}
function makeInfantryFigure(faction){
  const g=new THREE.Group();
  const uniform=faction==='ALLIED'?std(0x6a6a52,.95):std(0x53584a,.95);
  C(g,0.85,3.4,uniform,0,1.9,0);
  const head=new THREE.Mesh(SPHG,M.skin); head.scale.set(0.62,0.62,0.62); head.position.y=4.1; g.add(head);
  const helm=new THREE.Mesh(SPHG,faction==='ALLIED'?std(0x54543f,.9):std(0x3f4238,.9));
  helm.scale.set(0.95,0.62,0.95); helm.position.y=4.45; g.add(helm);
  B(g,0.28,0.28,4.4,M.woodD,0.7,2.9,1.6,0.25,0,0);
  B(g,0.9,1.1,0.5,uniform,-0.55,2.2,-0.5);
  return g;
}
function makeSquad(faction){
  const g=new THREE.Group();
  const offs=[[-3,-2],[2.6,-3],[0,1],[-2.8,3],[3,2.6]];
  offs.forEach((o,i)=>{
    const f=makeInfantryFigure(faction);
    f.position.set(o[0],0,o[1]); f.rotation.y=(i*1.3)%6.28;
    g.add(f);
  });
  shadowify(g,false);
  return g;
}
function makeParatrooper(){
  const g=new THREE.Group();
  const canopy=new THREE.Mesh(new THREE.SphereGeometry(4.6,14,8,0,Math.PI*2,0,Math.PI*0.55),std(0xd8d2b8,.95));
  canopy.scale.set(1,0.62,1); canopy.position.y=7.5; canopy.castShadow=false; g.add(canopy);
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2+0.4;
    beam(g,V3(Math.cos(a)*3.6,7.6,Math.sin(a)*3.6),V3(0,3.4,0),0.07,M.black).castShadow=false;
  }
  const fig=makeInfantryFigure('ALLIED'); fig.position.y=-1.2; g.add(fig);
  return {group:g,canopy};
}
function planeFuselage(g,len,r,mat){
  const geo=new THREE.CylinderGeometry(r*0.96,r*0.42,len,12);
  const m=new THREE.Mesh(geo,mat);
  m.rotation.x=Math.PI/2; m.castShadow=true; g.add(m);
  const nose=new THREE.Mesh(SPHG,mat); nose.scale.set(r,r,r); nose.position.z=len/2; g.add(nose);
  return m;
}
function invasionStripes(parent,x,y,z,w){
  const cols=[0xf2f2f2,0x151515,0xf2f2f2,0x151515,0xf2f2f2];
  cols.forEach((c,i)=>{
    const m=B(parent,w/5,0.22,5.2,std(c,.7),x-w/2+w/10+i*w/5,y,z);
    m.castShadow=false;
  });
}
function makePlane(kind){
  const g=new THREE.Group(); g.rotation.order='YXZ';
  const props=[];
  const conf={
    p47:{len:26,r:2.1,span:34,body:std(0x6b6f66,.6,.3),engines:[-0.09],bombs:true},
    typhoon:{len:26,r:2.0,span:33,body:std(0x5d6455,.6,.3),engines:[-0.09],rockets:true},
    spitfire:{len:24,r:1.8,span:32,body:std(0x707a68,.6,.3),engines:[-0.07],ellipse:true},
    b26:{len:32,r:2.6,span:44,body:std(0x666a5e,.6,.3),engines:[-0.24,0.24]},
    c47:{len:36,r:3.0,span:52,body:std(0x6a6d60,.65,.25),engines:[-0.26,0.26]},
    waco:{len:30,r:2.2,span:42,body:std(0x8a8668,.8,.1),engines:[],glider:true},
    horsa:{len:36,r:2.8,span:50,body:std(0x7d7a5e,.8,.1),engines:[],glider:true},
  }[kind]||{};
  planeFuselage(g,conf.len,conf.r,conf.body);
  // wings
  const wingY=conf.glider||kind==='c47'?conf.r*0.85:0.2;
  if(conf.ellipse){
    const w=new THREE.Mesh(SPHG,conf.body); w.scale.set(conf.span/2,0.55,4.6); w.position.set(0,0.2,1); w.castShadow=true; g.add(w);
  } else {
    B(g,conf.span,0.65,6.2,conf.body,0,wingY,1.2);
  }
  invasionStripes(g,-conf.span*0.36,wingY+0.5,1.2,conf.span*0.17);
  invasionStripes(g, conf.span*0.36,wingY+0.5,1.2,conf.span*0.17);
  // tail
  B(g,conf.span*0.34,0.55,4,conf.body,0,0.8,-conf.len/2+2.2);
  B(g,0.55,5.4,4.4,conf.body,0,2.6,-conf.len/2+2.2);
  invasionStripes(g,0,1.15,-conf.len/2+2.2,7);
  // canopy
  const can=new THREE.Mesh(SPHG,std(0x9fd4e8,.25,.4));
  can.scale.set(conf.r*0.72,conf.r*0.62,conf.r*1.9); can.position.set(0,conf.r*0.75,conf.len*0.16); g.add(can);
  topDecal(g,'US',conf.r*2.6,0,conf.r*0.98,-conf.len*0.08);
  // engines + props
  (conf.engines||[]).forEach(ex=>{
    const exx=ex*conf.span;
    C(g,conf.r*0.85,conf.len*0.34,conf.body,exx,wingY-0.4,conf.len*0.16,Math.PI/2);
    const prop=new THREE.Group(); prop.position.set(exx,wingY-0.4,conf.len*0.16+conf.len*0.17+0.4);
    B(prop,0.5,conf.r*3.4,0.18,M.black,0,0,0); B(prop,conf.r*3.4,0.5,0.18,M.black,0,0,0);
    const disc=new THREE.Mesh(new THREE.CircleGeometry(conf.r*1.75,20),new THREE.MeshBasicMaterial({color:0xdddddd,transparent:true,opacity:0.16,side:THREE.DoubleSide,depthWrite:false}));
    prop.add(disc);
    g.add(prop); props.push(prop);
  });
  if(kind==='p47'||kind==='typhoon'){
    const pr=new THREE.Group(); pr.position.set(0,0,conf.len/2+1.2);
    B(pr,0.55,conf.r*3.6,0.2,M.black,0,0,0); B(pr,conf.r*3.6,0.55,0.2,M.black,0,0,0);
    const disc=new THREE.Mesh(new THREE.CircleGeometry(conf.r*1.85,20),new THREE.MeshBasicMaterial({color:0xdddddd,transparent:true,opacity:0.15,side:THREE.DoubleSide,depthWrite:false}));
    pr.add(disc); g.add(pr); props.push(pr);
  }
  if(conf.bombs) for(const s of [-1,1]){ const b=new THREE.Mesh(SPHG,M.darkSteel); b.scale.set(1,2.6,1); b.position.set(s*7,-1.6,2); g.add(b); }
  if(conf.rockets) for(const s of [-1,1]) for(let i=0;i<4;i++) B(g,0.7,0.7,4,M.darkSteel,s*10,-1.4,-1+i*2.2);
  shadowify(g); // planes cast moving shadows — nice
  return {group:g,props};
}
function makeDestroyer(){
  const g=new THREE.Group();
  // hull: box + tapered bow (cone squashed)
  B(g,15,7,150,M.hullGrey,0,3.5,0);
  const bow=new THREE.Mesh(new THREE.CylinderGeometry(0.1,7.5,34,4),M.hullGrey);
  bow.rotation.set(Math.PI/2,0,Math.PI/4); bow.scale.set(1,1,0.48); bow.position.set(0,3.5,92); bow.castShadow=true; g.add(bow);
  B(g,15,6,26,M.hullGrey,0,3,-88);
  // superstructure + bridge + funnel + mast
  B(g,11,7,26,M.hullGrey,0,10,-6);
  B(g,9,5,10,M.hullDark,0,15,-2);
  C(g,3.4,11,M.hullDark,0,12,20);
  C(g,0.5,26,M.darkSteel,0,24,-4);
  B(g,8,0.5,0.5,M.darkSteel,0,32,-4);
  // turrets (stored for aiming)
  const turrets=[];
  [[0,8.5,58],[0,8.5,40],[0,8.5,-52]].forEach(p=>{
    const t=new THREE.Group(); t.position.set(p[0],p[1],p[2]);
    B(t,9,3.4,13,M.hullGrey,0,1.7,0);
    C(t,0.5,15,M.darkSteel,-2.4,2.4,11,Math.PI/2); C(t,0.5,15,M.darkSteel,2.4,2.4,11,Math.PI/2);
    g.add(t); turrets.push(t);
  });
  topDecal(g,'US',9,0,8.2,-30);
  shadowify(g);
  return {group:g,turrets};
}
function makeLCVP(){
  const g=new THREE.Group();
  B(g,11,3.6,26,M.hullGrey,0,1.8,0);
  B(g,10,3,2,M.hullDark,0,2.6,13.5,0.5,0,0); // bow ramp
  B(g,8,2.4,7,M.hullDark,0,3.6,-8);
  for(let i=0;i<8;i++){ const s=new THREE.Mesh(SPHG,M.olive); s.scale.set(1.1,1.5,1.1); s.position.set(-3+(i%2)*6,4.4,-3+Math.floor(i/2)*3.4); g.add(s); }
  shadowify(g); return g;
}
function makeLCT(){
  const g=new THREE.Group();
  B(g,24,5,52,M.hullGrey,0,2.5,0);
  B(g,24,4,3,M.hullDark,0,3.4,27,0.45,0,0);
  B(g,15,5,12,M.hullDark,0,5,-18);
  // tank silhouettes on deck (hidden once landed)
  const deck=new THREE.Group();
  [-6,6].forEach(x=>{ const t=makeTank('sherman'); t.group.scale.setScalar(0.82); t.group.position.set(x,5,2); t.group.rotation.y=Math.PI; deck.add(t.group); });
  g.add(deck);
  shadowify(g);
  return {group:g,deck};
}

/* ---------------- dynamic world ---------------- */
let dynGroup=new THREE.Group(); scene.add(dynGroup);
let agents=[], projectiles=[], particles=[], emitters=[], pending=[], bombs=[];
let destroyers=[];

function spawnP(o){
  const tex=o.type==='fire'?fireTex:smokeTex;
  const mat=new THREE.SpriteMaterial({map:tex,transparent:true,depthWrite:false,opacity:o.opacity??0.85,
    color:o.color??0xffffff, blending:o.type==='fire'?THREE.AdditiveBlending:THREE.NormalBlending});
  const spr=new THREE.Sprite(mat);
  spr.position.set(o.x,o.y,o.z);
  const s=o.size||6; spr.scale.set(s,s,1);
  dynGroup.add(spr);
  particles.push({spr,vx:o.vx||0,vy:o.vy||0,vz:o.vz||0,life:o.life||1,max:o.life||1,
    size:s,grow:o.grow||0,grav:o.grav||0,op:o.opacity??0.85});
}
function explosion(x,y,z,s=1){
  spawnP({x,y,z,type:'fire',size:20*s,life:0.28,grow:26*s,opacity:0.95});
  for(let i=0;i<9;i++){
    const a=Math.random()*6.28, sp=(4+Math.random()*10)*s;
    spawnP({x,y:y+2,z,type:'fire',size:(5+Math.random()*7)*s,life:0.45+Math.random()*0.4,
      vx:Math.cos(a)*sp,vy:(6+Math.random()*13)*s,vz:Math.sin(a)*sp,grav:16,grow:-2});
  }
  for(let i=0;i<8;i++){
    const a=Math.random()*6.28, sp=(2+Math.random()*5)*s;
    spawnP({x:x+Math.cos(a)*4*s,y:y+3*s,z:z+Math.sin(a)*4*s,type:'smoke',size:(8+Math.random()*8)*s,
      life:1.6+Math.random()*1.6,vx:Math.cos(a)*sp,vy:(7+Math.random()*8)*s,vz:Math.sin(a)*sp,grav:5,grow:14*s,color:0x6a645a,opacity:0.75});
  }
  for(let i=0;i<7;i++){
    const a=Math.random()*6.28, sp=(8+Math.random()*16)*s;
    spawnP({x,y:y+1,z,type:'smoke',size:2.6*s,life:0.8+Math.random()*0.6,
      vx:Math.cos(a)*sp,vy:(16+Math.random()*20)*s,vz:Math.sin(a)*sp,grav:-70,grow:2,color:0x8a7350,opacity:0.9});
  }
}
function splashP(x,y,z,big=false){
  spawnP({x:x+(Math.random()-0.5)*6,y,z:z+(Math.random()-0.5)*6,type:'smoke',size:big?7:4,
    life:0.7+Math.random()*0.6,vx:(Math.random()-0.5)*6,vy:5+Math.random()*6,vz:(Math.random()-0.5)*6,
    grav:-18,grow:5,color:0xeaf6ff,opacity:0.85});
}
function addEmitter(x,y,z,rate=3,scale=1,life=999){
  emitters.push({x,y,z,rate,scale,acc:0,life});
}
function tracerMesh(color,big=false){
  const m=new THREE.Mesh(new THREE.BoxGeometry(big?0.7:0.32,big?0.7:0.32,big?11:7),
    new THREE.MeshBasicMaterial({color,transparent:true,opacity:0.95}));
  dynGroup.add(m); return m;
}
function fireProjectile(o){
  // o: from,to,dur,arcH,color,big,onHit,ease
  const mesh=o.mesh||tracerMesh(o.color||0xffd76a,o.big);
  mesh.position.copy(o.from);
  dynGroup.add(mesh);
  projectiles.push({mesh,from:o.from.clone(),to:o.to.clone(),t:0,dur:o.dur||1,arcH:o.arcH||0,onHit:o.onHit,ease:o.ease||null,trail:o.trail||0});
}
function blast(x,z,radius,dmg,srcFaction){
  explosion(x,Math.max(getH(x,z),0.5)+4,z,clamp(radius/26,0.7,2.4));
  for(const s of structures){
    if(!s.alive) continue;
    if(Math.hypot(s.x-x,s.z-z)<radius+s.group.children.length){
      s.hp-=dmg*(s.asset==='casemate75'?0.45:0.75);
      if(s.hp<=0) destroyStructure(s);
    }
  }
  for(const a of agents){
    if(a.dead||!a.hp||a.kind==='air'||a.kind==='ship') continue;
    const p=a.obj.position;
    if(Math.hypot(p.x-x,p.z-z)<radius+8){
      if(a.faction!==srcFaction || srcFaction==='ALLIED') damageAgent(a,dmg);
    }
  }
}
function damageAgent(a,dmg){
  if(a.dead||a.hp===undefined) return;
  a.hp-=dmg;
  if(a.hp<=0&&!a.dead){
    a.dead=true; a.speedNow=0;
    const p=a.obj.position;
    explosion(p.x,p.y+4,p.z,a.kind==='tank'?1.9:0.9);
    if(a.kind==='tank'){ addEmitter(p.x,p.y+8,p.z,2.4,1.5); a.obj.rotation.z=(Math.random()-0.5)*0.06; }
    else if(a.kind==='infantry'){ a.obj.rotation.x=-Math.PI/2*0.9; a.obj.position.y-=1; }
  }
}
function destroyStructure(s){
  if(!s.alive) return;
  s.alive=false;
  const y=getH(s.x,s.z);
  explosion(s.x,y+8,s.z,2.6);
  addEmitter(s.x,y+12,s.z,3,2.2);
  s.group.traverse(o=>{ if(o.isMesh&&o.material===M.concrete) o.material=M.concreteD; });
}

/* paths */
function makePath(pts,mode){
  // pts: [[x,z]...] land/amphib/water  OR  [[x,y,z]...] air (mode 'air')
  const raw=[];
  for(let i=0;i<pts.length-1;i++){
    const a=pts[i], b=pts[i+1];
    const dist2d=Math.hypot(b[0]-a[0],(b[2]??b[1])-(a[2]??a[1]));
    const steps=Math.max(1,Math.round(dist2d/45));
    for(let s=0;s<steps;s++){
      const t=s/steps;
      const x=lerp(a[0],b[0],t), z=lerp(a[2]??a[1],b[2]??b[1],t);
      let y;
      if(mode==='air') y=lerp(a[1],b[1],t);
      else if(mode==='water') y=0.2;
      else if(mode==='amphib') y=z>205?-1.3:getH(x,z);
      else y=getH(x,z);
      raw.push(V3(x,y,z));
    }
  }
  const last=pts[pts.length-1];
  let ly;
  if(mode==='air') ly=last[1]; else if(mode==='water') ly=0.2; else if(mode==='amphib') ly=last[2]>205?-1.3:getH(last[0],last[2]); else ly=getH(last[0],last[2]);
  raw.push(V3(last[0],ly,last[2]??last[1]));
  const cum=[0];
  for(let i=1;i<raw.length;i++) cum.push(cum[i-1]+raw[i].distanceTo(raw[i-1]));
  return {pts:raw,cum,total:cum[cum.length-1]};
}
function pathPoint(path,d,out){
  d=clamp(d,0,path.total);
  let lo=0,hi=path.cum.length-1;
  while(lo<hi-1){ const mid=(lo+hi)>>1; if(path.cum[mid]<=d) lo=mid; else hi=mid; }
  const segLen=path.cum[lo+1]-path.cum[lo]||1;
  const t=(d-path.cum[lo])/segLen;
  out.lerpVectors(path.pts[lo],path.pts[lo+1],t);
  return {dir:new THREE.Vector3().subVectors(path.pts[lo+1],path.pts[lo]).normalize(),seg:lo};
}
function makeAgent(o){
  const a={obj:o.obj,path:o.path,speed:o.speed||20,delay:o.delay||0,mode:o.mode||'land',
    kind:o.kind||'land',faction:o.faction||'ALLIED',dist:o.startDist||0,yaw:o.yaw!==undefined?o.yaw:Math.atan2(o.path.pts[1].x-o.path.pts[0].x,o.path.pts[1].z-o.path.pts[0].z),
    hp:o.hp,dead:false,speedNow:0,combat:o.combat||null,fireT:1+Math.random()*2,
    turret:o.turret||null,turretYaw:0,props:o.props||[],drum:o.drum||null,screen:o.screen||null,
    fate:o.fate||null,fateDone:false,wake:o.wake||false,bob:Math.random()*10,loop:!!o.loop,
    passTarget:o.passTarget||null,passKind:o.passKind||null,fired:false,onDone:o.onDone||null,
    groundY:o.groundY!==false,visible:true,wakeT:0,baseY:o.path.pts[0].y};
  a.obj.rotation.order='YXZ';
  dynGroup.add(a.obj);
  agents.push(a);
  return a;
}
const tmpV=new THREE.Vector3(), tmpV2=new THREE.Vector3();
function agentZoneFactor(a,pos){
  if(a.mode==='amphib') return pos.z>210?0.55:(pos.z>40?0.85:1);
  return 1;
}
function nearestTargetFor(a){
  if(!a.combat) return null;
  const p=a.obj.position; let best=null,bd=a.combat.range;
  const wantStruct=a.combat.targets==='structures'||a.combat.targets==='any';
  const wantAgents=a.combat.targets==='agents'||a.combat.targets==='any';
  if(wantStruct){
    for(const s of structures){
      if(!s.alive) continue;
      const d=Math.hypot(s.x-p.x,s.z-p.z);
      if(d<bd){bd=d;best={pos:V3(s.x,getH(s.x,s.z)+7,s.z),struct:s,dist:d};}
    }
  }
  if(wantAgents){
    for(const o of agents){
      if(o===a||o.dead||o.faction===a.faction||o.kind==='air'||o.kind==='ship') continue;
      if(o.delay&&demoTime<o.delay) continue;
      const d=Math.hypot(o.obj.position.x-p.x,o.obj.position.z-p.z);
      if(d<bd){bd=d;best={pos:o.obj.position.clone().add(V3(0,4,0)),agent:o,dist:d};}
    }
  }
  return best;
}
function muzzleOf(a,targetPos){
  const p=a.obj.position;
  const dir=new THREE.Vector3().subVectors(targetPos,p); dir.y=0; dir.normalize();
  return V3(p.x+dir.x*13,p.y+6.5,p.z+dir.z*13);
}
function agentFire(a,tgt){
  const from=muzzleOf(a,tgt.pos);
  const isMG=a.combat.kind==='mg';
  const color=a.faction==='ALLIED'?0xffd76a:0xff9a5c;
  spawnP({x:from.x,y:from.y,z:from.z,type:'fire',size:5,life:0.16,grow:6,opacity:0.9});
  const dur=Math.max(0.25,tgt.dist/(isMG?900:650));
  const hitPos=tgt.pos.clone(); hitPos.x+=(Math.random()-0.5)*4; hitPos.z+=(Math.random()-0.5)*4;
  fireProjectile({from,to:hitPos,dur,color,onHit:()=>{
    if(tgt.struct){
      if(tgt.struct.alive){ tgt.struct.hp-=(a.combat.dmgStruct||14); if(tgt.struct.hp<=0) destroyStructure(tgt.struct); else explosion(hitPos.x,hitPos.y,hitPos.z,0.55); }
    } else if(tgt.agent&&!tgt.agent.dead){
      damageAgent(tgt.agent,a.combat.dmg||10);
      if(!tgt.agent.dead) explosion(hitPos.x,hitPos.y,hitPos.z,0.5);
    }
  }});
  if(isMG){ // burst of 3
    for(let i=1;i<3;i++){
      const tp=hitPos.clone(); tp.x+=(Math.random()-0.5)*9; tp.z+=(Math.random()-0.5)*9;
      fireProjectile({from,to:tp,dur:dur+0.07*i,color,onHit:()=>{ if(tgt.agent&&!tgt.agent.dead) damageAgent(tgt.agent,(a.combat.dmg||5)); }});
    }
  }
}

/* ---------------- aircraft passes & strikes ---------------- */
function doPassEffects(kind,target,planePos){
  const yAt=Math.max(getH(target.x,target.z),0.5);
  if(kind==='strafe'){
    for(let i=0;i<12;i++){
      const tp=V3(target.x+(Math.random()-0.5)*110,yAt+4,target.z+(Math.random()-0.5)*110);
      fireProjectile({from:planePos.clone(),to:tp,dur:0.55+Math.random()*0.2,color:0xffe9a0,
        onHit:()=>blast(tp.x,tp.z,34,9,'ALLIED')});
    }
  } else if(kind==='rockets'){
    for(let i=0;i<8;i++){
      const tp=V3(target.x+(Math.random()-0.5)*100,yAt+3,target.z+(Math.random()-0.5)*100);
      fireProjectile({from:planePos.clone(),to:tp,dur:0.9,arcH:16,color:0xffb35c,big:true,
        onHit:()=>blast(tp.x,tp.z,44,20,'ALLIED')});
    }
  } else if(kind==='bombs'){
    for(let i=0;i<9;i++){
      const tp=V3(target.x+(i-4)*26+(Math.random()-0.5)*18,yAt+2,target.z+(Math.random()-0.5)*70);
      fireProjectile({from:planePos.clone(),to:tp,dur:1.25,ease:'fall',color:0x2c2618,big:true,mesh:makeBombMesh(),
        onHit:()=>blast(tp.x,tp.z,58,34,'ALLIED')});
    }
  } else if(kind==='paratroops'){
    for(let i=0;i<10;i++){
      const p=makeParatrooper();
      const sx=planePos.x+(Math.random()-0.5)*70, sz=planePos.z+(Math.random()-0.5)*70;
      p.group.position.set(sx,planePos.y-6,sz);
      dynGroup.add(p.group);
      chuteAgents.push({obj:p.group,canopy:p.canopy,x:sx,z:sz,vy:11+Math.random()*3,drift:6+Math.random()*4,phase:Math.random()*9,landed:false});
    }
  }
}
function makeBombMesh(){
  const m=new THREE.Mesh(new THREE.CylinderGeometry(0.9,0.9,5,8),M.darkSteel);
  m.rotation.x=Math.PI/2; dynGroup.add(m); return m;
}
let chuteAgents=[];
function spawnPlanePass(kind,target){
  const planeKind={strafe:'p47',rockets:'typhoon',bombs:'b26',paratroops:'c47'}[kind]||'p47';
  const pl=makePlane(planeKind);
  const alt=kind==='bombs'?210:(kind==='paratroops'?190:135);
  const dirx=target.x<0?-1:1;
  const path=makePath([
    [target.x-950*dirx,alt,target.z+520],
    [target.x,alt-25,target.z],
    [target.x+950*dirx,alt+40,target.z-520]
  ],'air');
  const a=makeAgent({obj:pl.group,path,speed:kind==='bombs'?215:255,kind:'air',faction:'ALLIED',
    props:pl.props,passTarget:target.clone(),passKind:kind,groundY:false});
  a.obj.position.copy(path.pts[0]);
  return a;
}
function navalStrike(target){
  if(!destroyers.length) return;
  for(let i=0;i<10;i++){
    const d=destroyers[i%destroyers.length];
    const from=V3(d.group.position.x,d.group.position.y+12,d.group.position.z-40);
    const to=V3(target.x+(Math.random()-0.5)*130,Math.max(getH(target.x,target.z),0)+4,target.z+(Math.random()-0.5)*130);
    pending.push({at:demoTime+i*0.45,fn:()=>{
      // swing a turret toward the target
      const t=d.turrets[i%d.turrets.length];
      if(t) t.rotation.y=Math.atan2(to.x-d.group.position.x,to.z-d.group.position.z)-Math.PI;
      fireProjectile({from,to,dur:2.1,arcH:150,color:0xffc46a,big:true,trail:0.06,
        onHit:()=>blast(to.x,to.z,66,30,'ALLIED')});
      spawnP({x:from.x,y:from.y,z:from.z,type:'fire',size:10,life:0.25,grow:14,opacity:0.9});
    }});
  }
}

/* ---------------- timeline ---------------- */
const DUR=150;
let demoTime=0, playing=true, demoSpeed=1;
const WN_POS={};
function wnVec(wn){ const s=structures.find(x=>x.wn===wn&&x.asset==='casemate75')||structures.find(x=>x.wn===wn);
  return s?V3(s.x,getH(s.x,s.z)+6,s.z):V3(0,10,0); }
function path2d(pts2d,mode){ return makePath(pts2d.map(p=>[X(p[0]),p[1]!==undefined&&p.length===3?p[1]:undefined,Z(p[1])]),mode); }
function groundPath(points2d,mode='land'){
  // points2d: [[x2d,y2d],...] → 3D path (densified by makePath in xz)
  return makePath(points2d.map(p=>[X(p[0]),Z(p[1])]),mode);
}
function airPath(points){ // points: [[x,y,z]...] already 3D world
  return makePath(points,'air');
}
function buildTimeline(){
  dynGroup.clear();
  agents=[]; projectiles=[]; particles=[]; emitters=[]; pending=[]; chuteAgents=[];
  structures.forEach(s=>{ s.alive=true; s.hp=s.maxhp; s.fireT=2+Math.random()*3; s.group.visible=true; });
  mineMarkers.children.forEach(f=>f.visible=true);
  for(const wn of ['WN-62','WN-66','WN-70','WN-74']) WN_POS[wn]=wnVec(wn);

  const P=(x2,y2)=>[X(x2),Z(y2)];

  /* --- destroyers (static, handled outside agents) --- */
  // (created once in initStatics3D)

  /* --- DD Shermans swim in --- */
  const ddX=[420,560,700,980,1140,1300,1520,1680,1860,2080];
  ddX.forEach((x2,i)=>{
    const tk=makeTank('sherman_dd');
    const dr=LEVEL.DRAWS.reduce((b,d)=>Math.abs(d.x-x2)<Math.abs(b.x-x2)?d:b);
    const path=groundPath([[x2,1290],[x2,1010],[dr.x,800],[dr.x,470]],'amphib');
    const a=makeAgent({obj:tk.group,path,speed:17,mode:'amphib',kind:'tank',faction:'ALLIED',hp:115,
      turret:tk.turret,screen:tk.screen,wake:true,
      combat:{range:245,interval:3.2,dmg:11,dmgStruct:17,targets:'structures'},
      fate:(i===2||i===5||i===8)?{type:'sink',at:0.16}:null});
    a.obj.position.copy(path.pts[0]);
  });
  /* --- LCTs deliver follow-up tanks --- */
  [[700,'sherman'],[1250,'sherman'],[1900,'sherman_firefly']].forEach(([x2],i)=>{
    const lct=makeLCT();
    const path=groundPath([[x2,1330],[x2,1050]],'water');
    const a=makeAgent({obj:lct.group,path,speed:15,mode:'water',kind:'ship',faction:'ALLIED',delay:26+i*9,wake:true,
      onDone:()=>{ lct.deck.visible=false; }});
    a.obj.rotation.y=Math.PI; // bow (-z after flip?) ramp faces beach (-z world): rotate so local +z ramp points north
    a.obj.rotation.y=Math.PI;
    a.obj.position.copy(path.pts[0]);
    // released tanks appear at the beach when LCT arrives (delay tuned to travel time)
    const tk=makeTank(i===2?'sherman_firefly':'sherman');
    const dr=LEVEL.DRAWS.reduce((b,d)=>Math.abs(d.x-x2)<Math.abs(b.x-x2)?d:b);
    const tp=groundPath([[x2,1030],[dr.x,800],[dr.x,470]],'land');
    const ta=makeAgent({obj:tk.group,path:tp,speed:19,kind:'tank',faction:'ALLIED',hp:130,delay:26+i*9+16,
      turret:tk.turret,combat:{range:i===2?290:245,interval:i===2?4.2:3.4,dmg:i===2?26:12,dmgStruct:i===2?30:17,targets:'any'}});
    ta.obj.position.copy(tp.pts[0]);
  });
  /* --- LCVPs + infantry waves --- */
  const lcvpX=[380,620,860,1100,1420,1660,1900,2140];
  lcvpX.forEach((x2,i)=>{
    const lc=makeLCVP();
    const path=groundPath([[x2,1270],[x2,1015]],'water');
    const a=makeAgent({obj:lc.group,path,speed:20,mode:'water',kind:'ship',faction:'ALLIED',delay:i*2.2,wake:true});
    a.obj.rotation.y=Math.PI;
    a.obj.position.copy(path.pts[0]);
    // two squads per craft, disembarking on arrival (~12s travel)
    for(let sIdx=0;sIdx<2;sIdx++){
      const sq=makeSquad('ALLIED');
      const dr=LEVEL.DRAWS.reduce((b,d)=>Math.abs(d.x-x2)<Math.abs(b.x-x2)?d:b);
      const path2=groundPath([[x2+(sIdx?26:-26),1000],[dr.x,800],[dr.x,640],[dr.x+(sIdx?60:-60),470]],'land');
      const ia=makeAgent({obj:sq,path:path2,speed:15,kind:'infantry',faction:'ALLIED',hp:80,delay:i*2.2+12.5,
        combat:{range:150,interval:2.6,dmg:3,dmgStruct:5,targets:'any',kind:'mg'}});
      ia.obj.position.copy(path2.pts[0]);
    }
  });
  /* --- wave 2 specialists: Crab, AVRE, dozer, engineers --- */
  function specialist(kind,x2,drawX,delay,hp,combat,speed=16){
    const tk=makeTank(kind);
    const path=groundPath([[x2,1040],[drawX,800],[drawX,500]],'land');
    const a=makeAgent({obj:tk.group,path,speed,kind:'tank',faction:'ALLIED',hp,delay,turret:tk.turret,drum:tk.drum,
      combat});
    a.obj.position.copy(path.pts[0]);
    return a;
  }
  specialist('sherman_crab',900,1180,30,135,{range:240,interval:3.4,dmg:11,dmgStruct:16,targets:'any'});
  specialist('churchill_avre',1300,1180,34,190,{range:210,interval:5.5,dmg:16,dmgStruct:52,targets:'structures'},11);
  specialist('sherman_dozer',2050,2120,32,130,{range:240,interval:3.4,dmg:10,dmgStruct:15,targets:'any'});
  // engineers (infantry with tools)
  [[1050,1180],[1750,1680]].forEach(([x2,dr],i)=>{
    const sq=makeSquad('ALLIED');
    const path=groundPath([[x2,1010],[dr,800],[dr,560]],'land');
    const a=makeAgent({obj:sq,path,speed:14,kind:'infantry',faction:'ALLIED',hp:72,delay:31+i*3,
      combat:{range:145,interval:2.8,dmg:3,dmgStruct:6,targets:'any',kind:'mg'}});
    a.obj.position.copy(path.pts[0]);
  });
  /* --- Rangers climb the western bluff --- */
  for(let i=0;i<3;i++){
    const sq=makeSquad('ALLIED');
    const path=groundPath([[210+i*55,880],[250+i*55,640],[330,470]],'land');
    const a=makeAgent({obj:sq,path,speed:17,kind:'infantry',faction:'ALLIED',hp:92,delay:20+i*2,
      combat:{range:160,interval:2.2,dmg:4,dmgStruct:7,targets:'any',kind:'mg'}});
    a.obj.position.copy(path.pts[0]);
  }
  /* --- German garrisons (static infantry at each WN) --- */
  for(const wn of ['WN-74','WN-70','WN-66','WN-62']){
    const base=structures.find(s=>s.wn===wn&&s.asset==='casemate75');
    if(!base) continue;
    for(let i=0;i<2;i++){
      const sq=makeSquad('GERMAN');
      const gx=base.x+(i?90:-90), gz=base.z+34;
      sq.position.set(gx,getH(gx,gz),gz); sq.rotation.y=0;
      const path={pts:[sq.position.clone(),sq.position.clone()],cum:[0,1],total:1};
      const a=makeAgent({obj:sq,path,speed:0,kind:'infantry',faction:'GERMAN',hp:80,
        combat:{range:230,interval:2.4,dmg:4,dmgStruct:3,targets:'agents',kind:'mg'}});
      a.obj.position.copy(sq.position);
    }
  }
  /* --- German counter-attack --- */
  function germanTank(kind,x2,y2,tx2,ty2,delay,hp,combat){
    const tk=makeTank(kind);
    const path=groundPath([[x2,y2],[tx2,ty2]],'land');
    const a=makeAgent({obj:tk.group,path,speed:combat.speed||15,kind:'tank',faction:'GERMAN',hp,delay,turret:tk.turret,combat});
    a.obj.position.copy(path.pts[0]);
    return a;
  }
  germanTank('pz4',2450,430,2050,700,78,150,{range:260,interval:3.6,dmg:17,dmgStruct:10,targets:'any',speed:16});
  germanTank('pz4',2380,470,1980,720,82,150,{range:260,interval:3.6,dmg:17,dmgStruct:10,targets:'any',speed:16});
  germanTank('panther',2500,410,1900,760,98,240,{range:300,interval:4.2,dmg:28,dmgStruct:14,targets:'any',speed:17});
  germanTank('panther',2420,460,1850,780,104,240,{range:300,interval:4.2,dmg:28,dmgStruct:14,targets:'any',speed:17});
  germanTank('tiger',2520,440,2050,820,118,360,{range:320,interval:5,dmg:38,dmgStruct:18,targets:'any',speed:11});
  /* --- scheduled aircraft passes --- */
  pending.push({at:24,fn:()=>spawnPlanePass('strafe',WN_POS['WN-62'])});
  pending.push({at:38,fn:()=>spawnPlanePass('paratroops',V3(-260,getH(-260,-390),-390))});
  pending.push({at:48,fn:()=>spawnPlanePass('rockets',V3(700,getH(700,-280),-280))});
  pending.push({at:58,fn:()=>spawnPlanePass('bombs',WN_POS['WN-70'])});
  pending.push({at:72,fn:()=>spawnPlanePass('strafe',WN_POS['WN-66'])});
  pending.push({at:92,fn:()=>spawnPlanePass('rockets',WN_POS['WN-62'])});
  pending.push({at:112,fn:()=>spawnPlanePass('bombs',WN_POS['WN-62'])});
  /* --- glider assault (tow plane + glider + hidden infantry) --- */
  {
    const tow=makePlane('c47');
    const towPath=airPath([[-1400,230,420],[-500,215,-100],[-340,190,-430],[600,230,-620]]);
    const ta=makeAgent({obj:tow.group,path:towPath,speed:120,kind:'air',faction:'ALLIED',delay:60,props:tow.props,groundY:false});
    ta.obj.position.copy(towPath.pts[0]);
    const gl=makePlane('waco');
    const glPath=airPath([[-1470,212,432],[-600,195,-80],[-430,150,-330],[-360,70,-415],[-335,getH(-335,-445)+3,-445]]);
    const ga=makeAgent({obj:gl.group,path:glPath,speed:118,kind:'air',faction:'ALLIED',delay:60,groundY:false,
      onDone:()=>{
        // troops pile out
        for(let i=0;i<3;i++){
          const sq=makeSquad('ALLIED');
          const p=groundPath([[965-i*40,305],[900,300],[820,300]],'land'); // 2D coords near landing field (-335,26,-445)3D = (965,305)2D
          const ia=makeAgent({obj:sq,path:p,speed:15,kind:'infantry',faction:'ALLIED',hp:80,delay:demoTime+0.5,
            combat:{range:155,interval:2.5,dmg:3,dmgStruct:6,targets:'any',kind:'mg'}});
          ia.obj.position.copy(p.pts[0]);
        }
        explosion(-335,getH(-335,-445)+3,-445,0.5);
      }});
    ga.obj.position.copy(glPath.pts[0]);
    ga.landRoll=true;
  }
  /* --- Spitfire CAP orbiting overhead --- */
  {
    const sp=makePlane('spitfire');
    const pts=[];
    for(let i=0;i<=20;i++){ const a=i/20*Math.PI*2; pts.push([Math.cos(a)*620,215+Math.sin(a*2)*18,-80+Math.sin(a)*430]); }
    const path=airPath(pts);
    const a=makeAgent({obj:sp.group,path,speed:230,kind:'air',faction:'ALLIED',delay:8,props:sp.props,loop:true,groundY:false});
    a.obj.position.copy(path.pts[0]);
  }
  /* --- initial smoke on a couple of beach obstacles / wrecks for atmosphere --- */
  addEmitter(-500,getH(-500,180)+6,180,0.7,1.2);
}

/* ---------------- camera control ---------------- */
const cam={target:V3(0,10,40),r:1050,theta:0.15,phi:0.98};
let camTween=null, cinematic=false;
function applyCam(){
  const sp=Math.sin(cam.phi), cp=Math.cos(cam.phi);
  camera.position.set(
    cam.target.x+cam.r*sp*Math.sin(cam.theta),
    cam.target.y+cam.r*cp,
    cam.target.z+cam.r*sp*Math.cos(cam.theta));
  camera.lookAt(cam.target);
}
function tweenCam(to,dur=1.4){
  camTween={from:{target:cam.target.clone(),r:cam.r,theta:cam.theta,phi:cam.phi},
    to:{target:to.target.clone(),r:to.r,theta:to.theta,phi:to.phi},t:0,dur};
  cinematic=false; syncCamButtons(null);
}
const CAM_PRESETS={
  overview:{target:V3(0,10,40),r:1050,theta:0.15,phi:0.98},
  beach:{target:V3(150,6,170),r:430,theta:0.55,phi:1.22},
  wn62:{target:V3(820,36,-150),r:400,theta:0.45,phi:1.08},
  draw:{target:V3(-120,12,-170),r:520,theta:-0.35,phi:1.05},
  aerial:{target:V3(0,0,-20),r:1750,theta:0.0,phi:0.38},
};
const CINE_KEYS=[
  {t:0,  pos:V3(-150,260,1080), look:V3(100,20,-120)},
  {t:16, pos:V3(-950,170,720),  look:V3(800,30,-150)},
  {t:32, pos:V3(350,55,430),    look:V3(-100,8,80)},
  {t:52, pos:V3(980,130,260),   look:V3(820,35,-170)},
  {t:72, pos:V3(-260,230,-60),  look:V3(-120,25,-280)},
  {t:94, pos:V3(1250,270,-520), look:V3(350,30,-300)},
  {t:116,pos:V3(620,95,-60),    look:V3(830,30,-210)},
  {t:136,pos:V3(-200,520,560),  look:V3(100,0,-120)},
  {t:150,pos:V3(-150,260,1080), look:V3(100,20,-120)},
];
function cinematicCam(t){
  let i=0;
  while(i<CINE_KEYS.length-2&&t>CINE_KEYS[i+1].t) i++;
  const a=CINE_KEYS[i], b=CINE_KEYS[i+1];
  const f=smooth(clamp((t-a.t)/Math.max(0.001,b.t-a.t),0,1));
  camera.position.lerpVectors(a.pos,b.pos,f);
  const look=new THREE.Vector3().lerpVectors(a.look,b.look,f);
  camera.lookAt(look);
  cam.target.copy(look);
}

/* pointer controls */
const pointers=new Map();
let dragMoved=0, downAt=0, lastPinch=0;
const el=renderer.domElement;
el.addEventListener('pointerdown',e=>{
  el.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,btn:e.button});
  dragMoved=0; downAt=performance.now();
  if(pointers.size===2){
    const [p1,p2]=[...pointers.values()];
    lastPinch=Math.hypot(p1.x-p2.x,p1.y-p2.y);
  }
});
el.addEventListener('pointermove',e=>{
  const p=pointers.get(e.pointerId); if(!p) return;
  const dx=e.clientX-p.x, dy=e.clientY-p.y;
  p.x=e.clientX; p.y=e.clientY;
  dragMoved+=Math.abs(dx)+Math.abs(dy);
  if(cinematic) return;
  camTween=null;
  if(pointers.size===2){
    const [p1,p2]=[...pointers.values()];
    const d=Math.hypot(p1.x-p2.x,p1.y-p2.y);
    if(lastPinch>0) cam.r=clamp(cam.r*lastPinch/Math.max(1,d),130,2600);
    lastPinch=d; return;
  }
  if(p.btn===2||p.btn===1||e.shiftKey){
    // pan along ground
    const s=cam.r*0.0016;
    const fwd=new THREE.Vector3(); camera.getWorldDirection(fwd); fwd.y=0; fwd.normalize();
    const right=new THREE.Vector3().crossVectors(fwd,V3(0,1,0));
    cam.target.addScaledVector(right,-dx*s*2).addScaledVector(fwd,dy*s*2);
    cam.target.x=clamp(cam.target.x,-1400,1400); cam.target.z=clamp(cam.target.z,-900,1000);
  } else {
    cam.theta-=dx*0.005;
    cam.phi=clamp(cam.phi-dy*0.005,0.14,1.48);
  }
});
el.addEventListener('pointerup',e=>{
  const wasClick=dragMoved<7&&performance.now()-downAt<450;
  pointers.delete(e.pointerId);
  if(wasClick&&e.button===0) handleGroundClick(e);
});
el.addEventListener('pointercancel',e=>pointers.delete(e.pointerId));
el.addEventListener('wheel',e=>{
  e.preventDefault();
  if(cinematic) return;
  camTween=null;
  cam.r=clamp(cam.r*Math.exp(e.deltaY*0.0011),130,2600);
},{passive:false});
el.addEventListener('contextmenu',e=>e.preventDefault());

const raycaster=new THREE.Raycaster();
let strikeTarget=V3(820,36,-150), strikeWN='WN-62', armedKind=null;
const marker=new THREE.Mesh(new THREE.TorusGeometry(34,1.6,8,40),
  new THREE.MeshBasicMaterial({color:0xff5544,transparent:true,opacity:0.9}));
marker.rotation.x=Math.PI/2; marker.visible=false; scene.add(marker);
function handleGroundClick(e){
  const ndc=new THREE.Vector2((e.clientX/innerWidth)*2-1,-(e.clientY/innerHeight)*2+1);
  raycaster.setFromCamera(ndc,camera);
  const hits=raycaster.intersectObject(terrainMesh);
  if(!hits.length) return;
  const p=hits[0].point;
  strikeTarget.copy(p);
  marker.position.set(p.x,Math.max(getH(p.x,p.z),0.5)+2.5,p.z);
  marker.visible=true;
  if(armedKind){
    const k=armedKind; armedKind=null; syncStrikeButtons();
    if(k==='naval') navalStrike(p); else spawnPlanePass(k,p);
  }
}
function syncStrikeButtons(){
  document.querySelectorAll('#strikes button[data-kind]').forEach(b=>b.classList.toggle('on',b.dataset.kind===armedKind));
}

/* ---------------- HUD wiring ---------------- */
const clockEl=document.getElementById('clock'), phaseEl=document.getElementById('phase'), captionEl=document.getElementById('captionText');
function fmtClock(mins){ mins=Math.floor(mins); return String(Math.floor(mins/60)).padStart(2,'0')+':'+String(mins%60).padStart(2,'0'); }
const PHASES=[
  [0,'05:30 — Dawn bombardment','Battleships and destroyers open fire on the Atlantic Wall strongpoints…'],
  [10,'05:36 — DD Shermans launched','Duplex-Drive Shermans swim ashore through heavy seas — some will swamp, as they did at Omaha.'],
  [25,'06:30 H-Hour — landings begin','Infantry wade ashore from LCVPs under fire from WN-62, WN-66 and WN-70…'],
  [45,'06:45 — Engineers clear the lanes','Crab flail tanks, dozer tanks and the AVRE work through mines and obstacles.'],
  [65,'07:00 — Airborne behind the bluffs','Paratroopers and gliders land inland to seize the exits from Utah Beach.'],
  [85,'07:30 — German counter-attack','Panzer IVs advance from the east… P-47s and Typhoons hunt them.'],
  [110,'08:30 — Panthers and a Tiger','Heavy German armour on the Colleville road — Fireflies, rockets and naval fire must stop them.'],
  [132,'09:45 — The beachhead holds','The draws are open and follow-up waves are pouring ashore. Omaha is secure.'],
];
function syncCamButtons(name){
  document.querySelectorAll('#cameras button').forEach(b=>{
    b.classList.toggle('on', b.dataset.cam===name || (name==='cinematic'&&b.id==='btnCine'));
  });
}
document.querySelectorAll('#cameras button').forEach(b=>{
  b.onclick=()=>{
    const k=b.dataset.cam;
    if(k==='cinematic'){ cinematic=true; camTween=null; syncCamButtons('cinematic'); return; }
    cinematic=false;
    if(CAM_PRESETS[k]) tweenCam(CAM_PRESETS[k]);
    syncCamButtons(k);
  };
});
document.querySelectorAll('.wnsel').forEach(b=>{
  b.onclick=()=>{
    document.querySelectorAll('.wnsel').forEach(x=>x.classList.toggle('on',x===b));
    strikeWN=b.dataset.tgt;
    strikeTarget.copy(WN_POS[strikeWN]||V3(820,36,-150));
    marker.position.set(strikeTarget.x,strikeTarget.y+2,strikeTarget.z);
    marker.visible=true;
  };
});
function armStrike(kind){
  armedKind=armedKind===kind?null:kind;
  syncStrikeButtons();
  if(armedKind&&!marker.visible){ marker.position.set(strikeTarget.x,strikeTarget.y+2,strikeTarget.z); marker.visible=true; }
}
function bindStrike(id,kind){
  const btn=document.getElementById(id);
  btn.dataset.kind=kind;
  btn.onclick=()=>{
    if(kind==='naval'){ navalStrike(strikeTarget); return; }
    armStrike(kind);
  };
}
bindStrike('stkP47','strafe'); bindStrike('stkTyphoon','rockets'); bindStrike('stkB26','bombs'); bindStrike('stkPara','paratroops');
document.getElementById('stkNaval').onclick=()=>navalStrike(strikeTarget);
const btnPlay=document.getElementById('btnPlay');
function setPlaying(p){ playing=p; btnPlay.textContent=p?'⏸':'▶'; }
btnPlay.onclick=()=>setPlaying(!playing);
document.querySelectorAll('.spd').forEach(b=>b.onclick=()=>{
  demoSpeed=+b.dataset.s;
  document.querySelectorAll('.spd').forEach(x=>x.classList.toggle('on',x===b));
});
document.getElementById('btnReplay').onclick=()=>{ resetDemo(); setPlaying(true); };
document.getElementById('btnLabels').onclick=e=>{ labelsOn=!labelsOn; e.currentTarget.classList.toggle('on',labelsOn); };
document.getElementById('btnMines').onclick=e=>{ mineMarkers.visible=!mineMarkers.visible; e.currentTarget.classList.toggle('on',mineMarkers.visible); };
window.addEventListener('keydown',e=>{
  if(e.code==='Space'){ e.preventDefault(); setPlaying(!playing); }
  if(e.key.toLowerCase()==='l') document.getElementById('btnLabels').click();
  if(e.key.toLowerCase()==='m') document.getElementById('btnMines').click();
});
window.addEventListener('resize',()=>{
  camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth,innerHeight);
});

/* ---------------- simulation update ---------------- */
function resetDemo(){
  demoTime=0;
  buildTimeline();
}
function updateAgent(a,dt){
  if(a.dead&&a.kind!=='air') { /* wrecks stay */ }
  if(demoTime<a.delay){ a.obj.visible=false; return; }
  a.obj.visible=true;
  const p=a.obj.position;
  // movement
  let moving=false;
  if(!a.dead&&a.speed>0){
    moving=true;
    const sp=a.speed*agentZoneFactor(a,p)*(a.dead?0:1);
    a.dist+=sp*dt;
    if(a.loop) a.dist%=a.path.total;
    if(a.dist>=a.path.total&&!a.loop){
      a.dist=a.path.total;
      if(!a.doneFired){ a.doneFired=true; if(a.onDone) a.onDone(); }
      if(a.kind==='air'&&!a.landRoll) a.obj.visible=false; // flown off the battlefield
      moving=false;
    }
  }
  const sample=pathPoint(a.path,a.dist,tmpV);
  const dir=sample.dir;
  // fate: DD sinking
  if(a.fate&&!a.fateDone&&a.fate.type==='sink'&&a.dist>a.path.total*a.fate.at){
    a.fateDone=true; a.dead=true; a.speedNow=0;
    a.sinking=0;
    for(let i=0;i<14;i++) splashP(p.x,p.y+2,p.z,true);
    explosion(p.x,p.y+3,p.z,0.7);
  }
  if(a.sinking!==undefined&&a.sinking<1){
    a.sinking=Math.min(1,a.sinking+dt/3.2);
    p.y-=dt*1.1; a.obj.rotation.z=a.sinking*0.5; a.obj.rotation.x=-a.sinking*0.22;
    if(Math.random()<0.4) splashP(p.x+(Math.random()-0.5)*14,p.y+3,p.z+(Math.random()-0.5)*14);
    if(a.sinking>=1) a.obj.visible=false;
  } else {
    p.copy(tmpV);
    if(a.kind==='infantry'&&moving) p.y+=Math.abs(Math.sin(demoTime*9+a.bob))*0.5;
    if(a.kind==='air'&&a.groundY===false){ /* y from path */ }
  }
  // yaw
  const targetYaw=Math.atan2(dir.x,dir.z);
  if(a.kind==='air'){
    a.yaw+=angDiff(targetYaw,a.yaw)*Math.min(1,dt*3);
    a.obj.rotation.y=a.yaw;
    const horiz=Math.hypot(dir.x,dir.z)||1;
    a.obj.rotation.x=Math.atan2(-dir.y,horiz);
    a.obj.rotation.z=clamp(angDiff(targetYaw,a.yaw)*0.7,-0.5,0.5);
  } else if(moving||a.kind==='ship'){
    a.yaw+=angDiff(targetYaw,a.yaw)*Math.min(1,dt*2.2);
    a.obj.rotation.y=a.yaw;
  }
  // props & drum
  for(const pr of a.props) pr.rotation.z+=dt*42;
  if(a.drum&&moving) a.drum.rotation.x+=dt*7;
  // DD screen drops at the beach
  if(a.screen&&a.screen.visible&&p.z<195){
    a.screen.visible=false;
    for(let i=0;i<8;i++) splashP(p.x,p.y+6,p.z);
  }
  // wake
  if(a.wake&&moving&&p.z>190){
    a.wakeT-=dt;
    if(a.wakeT<=0){ a.wakeT=0.1; splashP(p.x-dir.x*10,p.y+1.2,p.z-dir.z*10); }
  }
  // Crab clears mines it passes
  if(a.drum&&moving){
    for(const flag of mineMarkers.children){
      if(flag.visible&&Math.hypot(flag.position.x-p.x,flag.position.z-p.z)<26){
        flag.visible=false;
        explosion(flag.position.x,getH(flag.position.x,flag.position.z)+2,flag.position.z,0.8);
      }
    }
  }
  // aircraft pass firing
  if(a.kind==='air'&&a.passKind&&!a.fired&&a.passTarget){
    const d=Math.hypot(p.x-a.passTarget.x,p.z-a.passTarget.z);
    if(d<150){ a.fired=true; doPassEffects(a.passKind,a.passTarget,p.clone()); }
  }
  // turret aiming + combat
  if(a.turret&&!a.dead){
    const tgt=nearestTargetFor(a);
    let desired=a.turretYaw;
    if(tgt) desired=angDiff(Math.atan2(tgt.pos.x-p.x,tgt.pos.z-p.z),a.yaw);
    a.turretYaw+=clamp(angDiff(desired,a.turretYaw),-dt*1.6,dt*1.6);
    a.turret.rotation.y=a.turretYaw;
  }
  if(a.combat&&!a.dead){
    a.fireT-=dt;
    if(a.fireT<=0){
      const tgt=nearestTargetFor(a);
      if(tgt){
        a.fireT=a.combat.interval*(0.8+Math.random()*0.5);
        agentFire(a,tgt);
      } else a.fireT=0.4;
    }
  }
}
function updateStructureFire(s,dt){
  if(!s.alive) return;
  s.fireT-=dt;
  if(s.fireT>0) return;
  const y=getH(s.x,s.z);
  const from=V3(s.x,y+7,s.z+10);
  if(s.asset==='mortar'||s.asset==='nebelwerfer'){
    // lobbed shells/rockets onto the nearest allied cluster
    let best=null,bd=430;
    for(const a of agents){
      if(a.faction!=='ALLIED'||a.dead||a.kind==='air'||a.kind==='ship') continue;
      if(demoTime<a.delay) continue;
      const d=Math.hypot(a.obj.position.x-s.x,a.obj.position.z-s.z);
      if(d<bd){bd=d;best=a;}
    }
    if(!best){ s.fireT=1.5; return; }
    const bp=best.obj.position;
    const to=V3(bp.x+(Math.random()-0.5)*50,Math.max(getH(bp.x,bp.z),0.4)+3,bp.z+(Math.random()-0.5)*50);
    if(s.asset==='mortar'){
      s.fireT=3.6+Math.random()*1.6;
      fireProjectile({from,to,dur:1.7,arcH:70,color:0x9a8a70,big:true,onHit:()=>blast(to.x,to.z,40,7,'GERMAN')});
    } else {
      s.fireT=7+Math.random()*2;
      for(let i=0;i<6;i++){
        const tp=to.clone(); tp.x+=(Math.random()-0.5)*90; tp.z+=(Math.random()-0.5)*90;
        pending.push({at:demoTime+i*0.22,fn:()=>{
          fireProjectile({from,to:tp,dur:1.5,arcH:95,color:0xff9a5c,big:true,trail:0.05,onHit:()=>blast(tp.x,tp.z,38,9,'GERMAN')});
        }});
      }
    }
    return;
  }
  if(s.asset==='obs_bunker'){ s.fireT=2; return; }
  // direct fire weapons
  let best=null,bd=s.range;
  const cands=[];
  for(const a of agents){
    if(a.faction!=='ALLIED'||a.dead||a.kind==='air'||a.kind==='ship') continue;
    if(demoTime<a.delay) continue;
    const d=Math.hypot(a.obj.position.x-s.x,a.obj.position.z-s.z);
    if(d<bd) cands.push({a,d});
  }
  cands.sort((x,y)=>x.d-y.d);
  if(cands.length){
    const idx=[0,0,0,1,2][Math.floor(Math.random()*5)]||0;
    best=cands[Math.min(idx,cands.length-1)].a;
  }
  if(!best){ s.fireT=0.8; return; }
  const bp=best.obj.position;
  const to=V3(bp.x+(Math.random()-0.5)*7,bp.y+4,bp.z+(Math.random()-0.5)*7);
  const isMG=s.asset==='mg_bunker'||s.asset==='tobruk';
  s.fireT=isMG?1.5:(s.asset==='casemate75'?4.2:(s.asset==='pak40'?2.8:2));
  spawnP({x:from.x,y:from.y,z:from.z,type:'fire',size:5,life:0.14,grow:5,opacity:0.9});
  const shots=isMG?3:1;
  for(let i=0;i<shots;i++){
    const tp=to.clone(); tp.x+=(Math.random()-0.5)*(isMG?13:5); tp.z+=(Math.random()-0.5)*(isMG?13:5);
    fireProjectile({from,to:tp,dur:0.5+i*0.09,color:isMG?0xfff2b0:0xff9a5c,big:!isMG,
      onHit:()=>{ if(!best.dead){ damageAgent(best,isMG?2.2:(s.asset==='casemate75'?15:12)); if(!best.dead&&Math.random()<0.5) explosion(tp.x,tp.y,tp.z,0.45);} }});
  }
}
function updateProjectiles(dt){
  for(const pr of projectiles){
    pr.t+=dt/pr.dur;
    if(pr.trail&&Math.random()<0.55){
      spawnP({x:pr.mesh.position.x,y:pr.mesh.position.y,z:pr.mesh.position.z,type:'smoke',size:3.4,life:1.1,vy:2,grow:5,color:0xcfc8b8,opacity:0.5});
    }
    if(pr.t>=1){
      pr.mesh.position.copy(pr.to);
      if(pr.onHit) pr.onHit();
      pr.done=true;
      continue;
    }
    const t=pr.t;
    pr.mesh.position.lerpVectors(pr.from,pr.to,t);
    if(pr.ease==='fall') pr.mesh.position.y=lerp(pr.from.y,pr.to.y,t*t);
    else if(pr.arcH) pr.mesh.position.y+=Math.sin(t*Math.PI)*pr.arcH;
    tmpV2.copy(pr.to).sub(pr.from); // orient roughly along travel
    pr.mesh.lookAt(pr.mesh.position.x+tmpV2.x,pr.mesh.position.y+tmpV2.y-(pr.ease==='fall'?18:0),pr.mesh.position.z+tmpV2.z);
  }
  for(const p of projectiles) if(p.done) dynGroup.remove(p.mesh);
  projectiles=projectiles.filter(p=>!p.done);
}
function updateParticles(dt){
  for(const p of particles){
    p.life-=dt;
    if(p.life<=0){ dynGroup.remove(p.spr); p.spr.material.dispose(); continue; }
    p.vy+=p.grav*dt;
    p.spr.position.x+=p.vx*dt; p.spr.position.y+=p.vy*dt; p.spr.position.z+=p.vz*dt;
    const f=p.life/p.max;
    const s=p.size+p.grow*(1-f);
    p.spr.scale.set(Math.max(0.1,s),Math.max(0.1,s),1);
    p.spr.material.opacity=p.op*clamp(f*1.6,0,1);
  }
  particles=particles.filter(p=>p.life>0);
}
function updateEmitters(dt){
  for(const e of emitters){
    e.acc+=dt*e.rate;
    while(e.acc>1){
      e.acc-=1;
      spawnP({x:e.x+(Math.random()-0.5)*7*e.scale,y:e.y,z:e.z+(Math.random()-0.5)*7*e.scale,
        type:'smoke',size:(6+Math.random()*5)*e.scale,life:2.6+Math.random()*2,
        vx:(Math.random()-0.5)*3,vy:(9+Math.random()*6)*e.scale,vz:(Math.random()-0.5)*3,grav:4,grow:13*e.scale,color:0x55504a,opacity:0.72});
    }
  }
}
function updateChutes(dt){
  for(const c of chuteAgents){
    if(c.landed) continue;
    c.phase+=dt*2.2;
    c.obj.position.y-=c.vy*dt;
    c.obj.position.x+=c.drift*dt+Math.sin(c.phase)*dt*4;
    c.obj.position.z+=Math.cos(c.phase*0.8)*dt*3;
    c.obj.rotation.z=Math.sin(c.phase)*0.16;
    const gy=getH(c.obj.position.x,c.obj.position.z);
    if(c.obj.position.y<=gy+2){
      c.landed=true;
      c.obj.position.y=gy+1.2;
      if(c.canopy){ c.canopy.scale.y=0.18; c.canopy.position.y=2.2; }
      c.obj.rotation.z=0.3;
    }
  }
}

/* ---------------- static destroyers ---------------- */
function initStatics3D(){
  [[-820,660],[60,710],[900,650]].forEach(([x,z])=>{
    const d=makeDestroyer();
    d.group.position.set(x,0,z);
    d.group.rotation.y=Math.PI; // bow toward beach (north, -z)
    scene.add(d.group);
    destroyers.push(d);
  });
}

/* ---------------- init ---------------- */
buildTerrain();
buildSea();
buildFoam();
placeStatics();
initStatics3D();
placeLabels();
buildTimeline();
applyCam();

/* destroyer auto-bombardment timer */
let destroyerTimer=3;
const tmpLook=new THREE.Vector3();

/* ---------------- main loop ---------------- */
let lastT=performance.now(), hudT=0;
function animate(now){
  requestAnimationFrame(animate);
  let dt=Math.min(0.05,(now-lastT)/1000); lastT=now;
  const sdt=playing?dt*demoSpeed:0;
  if(playing){
    demoTime+=sdt;
    if(demoTime>=DUR){ resetDemo(); }
    // scheduled events
    for(const p of pending){ if(demoTime>=p.at&&!p.done){ p.done=true; p.fn(); } }
    pending=pending.filter(p=>!p.done);
    // agents & structures
    for(const a of agents) updateAgent(a,sdt);
    for(const s of structures) updateStructureFire(s,sdt);
    // destroyer bombardment cycle
    destroyerTimer-=sdt;
    if(destroyerTimer<=0){
      destroyerTimer=5+Math.random()*3;
      const alive=structures.filter(s=>s.alive&&(s.asset==='casemate75'||s.asset==='mg_bunker'||s.asset==='pak40'));
      if(alive.length){
        const s=alive[Math.floor(Math.random()*alive.length)];
        navalStrike(V3(s.x,getH(s.x,s.z)+6,s.z));
      }
    }
    updateProjectiles(sdt);
    updateParticles(sdt);
    updateEmitters(sdt);
    updateChutes(sdt);
    // sea waves
    if(seaMesh){
      const pos=seaMesh.geometry.attributes.position;
      const t=now/1000;
      for(let i=0;i<pos.count;i++){
        const bx=seaBase[i*3], bz=seaBase[i*3+2];
        pos.setY(i,Math.sin(bx*0.045+t*1.25)*0.4+Math.cos(bz*0.06+t*0.9)*0.32);
      }
      pos.needsUpdate=true;
      seaMesh.geometry.computeVertexNormals();
    }
    for(const f of foamStrips){
      f.position.z=f.userData.z0+Math.sin(now/900+f.userData.i*1.7)*7;
      f.material.opacity=0.3+0.18*Math.sin(now/700+f.userData.i*2.1);
    }
  }
  // camera
  if(cinematic){
    cinematicCam(demoTime);
  } else if(camTween){
    camTween.t+=dt;
    const f=smooth(clamp(camTween.t/camTween.dur,0,1));
    cam.target.lerpVectors(camTween.from.target,camTween.to.target,f);
    cam.r=lerp(camTween.from.r,camTween.to.r,f);
    cam.theta=lerp(camTween.from.theta,camTween.to.theta,f);
    cam.phi=lerp(camTween.from.phi,camTween.to.phi,f);
    if(camTween.t>=camTween.dur) camTween=null;
    applyCam();
  } else {
    applyCam();
  }
  // marker pulse
  if(marker.visible){ const s=1+Math.sin(now/180)*0.12; marker.scale.set(s,s,1); }
  updateLabels();
  // HUD (throttled)
  hudT+=dt;
  if(hudT>0.2){
    hudT=0;
    clockEl.textContent=fmtClock(330+demoTime);
    let ph=PHASES[0];
    for(const p of PHASES) if(demoTime>=p[0]) ph=p;
    phaseEl.textContent=ph[1];
    captionEl.textContent=ph[2];
  }
  renderer.render(scene,camera);
}
requestAnimationFrame(animate);
