import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';

/* ===== CONFIG ===== */
const GS={FLOOR:0,CEILING:1,LEFT_WALL:2,RIGHT_WALL:3};
const C={tW:10,tH:10,segLen:20,laneW:2.8,pSpeed:.45,maxSpeed:1.2,speedInc:.0003,jumpF:.32,grav:.018,slideT:600,gCooldown:800,gEnergyCost:20,gERegen:.08,spawnD:120,despawnD:30,camDist:8,camH:3.5,camLerp:.06,pH:1.8,pW:.6};
const PTYPES={SHIELD:{name:'SHIELD',icon:'🛡',color:0x00aaff,dur:8000},MAGNET:{name:'MAGNET',icon:'🧲',color:0xff6600,dur:7000},SLOWMO:{name:'SLOW-MO',icon:'⏳',color:0xaa00ff,dur:5000}};

/* ===== AUDIO ===== */
let actx=null;
function getAC(){if(!actx)actx=new(window.AudioContext||window.webkitAudioContext)();return actx;}
function sfx(f1,f2,dur,type='sine',vol=.12){try{const c=getAC(),o=c.createOscillator(),g=c.createGain();o.type=type;o.frequency.setValueAtTime(f1,c.currentTime);o.frequency.exponentialRampToValueAtTime(Math.max(f2,10),c.currentTime+dur);g.gain.setValueAtTime(vol,c.currentTime);g.gain.exponentialRampToValueAtTime(.001,c.currentTime+dur);o.connect(g).connect(c.destination);o.start();o.stop(c.currentTime+dur);}catch(e){}}
function playJump(){sfx(300,800,.15,'sine',.15)}
function playGravityShift(){sfx(150,600,.3,'sawtooth',.12);sfx(600,150,.3,'sine',.1);sfx(80,200,.4,'sine',.06)}
function playCoin(){sfx(880,1200,.12,'sine',.1)}
function playHit(){try{const c=getAC(),b=c.createBuffer(1,4096,c.sampleRate),d=b.getChannelData(0);for(let i=0;i<4096;i++)d[i]=Math.random()*2-1;const n=c.createBufferSource();n.buffer=b;const g=c.createGain();g.gain.setValueAtTime(.2,c.currentTime);g.gain.exponentialRampToValueAtTime(.001,c.currentTime+.3);const f=c.createBiquadFilter();f.type='lowpass';f.frequency.value=400;n.connect(f).connect(g).connect(c.destination);n.start();n.stop(c.currentTime+.3);}catch(e){}}
function playPowerup(){sfx(400,1200,.3,'sine',.12)}
function playSlide(){sfx(200,80,.2,'sawtooth',.08)}

// Ambient music system
let musicPlaying=false,musicNodes=[];
function startMusic(){if(musicPlaying)return;musicPlaying=true;playMusicLoop();}
function stopMusic(){musicPlaying=false;musicNodes.forEach(n=>{try{n.stop();}catch(e){}});musicNodes=[];}
function playMusicLoop(){
  if(!musicPlaying)return;
  try{
    const c=getAC(),now=c.currentTime;
    const notes=[110,130.81,146.83,164.81,110,98,130.81,146.83];
    notes.forEach((freq,i)=>{
      const o=c.createOscillator(),g=c.createGain(),f=c.createBiquadFilter();
      o.type='triangle';o.frequency.value=freq;f.type='lowpass';f.frequency.value=800;
      g.gain.setValueAtTime(0,now+i*.5);g.gain.linearRampToValueAtTime(.04,now+i*.5+.1);
      g.gain.linearRampToValueAtTime(.02,now+i*.5+.4);g.gain.linearRampToValueAtTime(0,now+i*.5+.5);
      o.connect(f).connect(g).connect(c.destination);o.start(now+i*.5);o.stop(now+i*.5+.5);musicNodes.push(o);
    });
    setTimeout(()=>{if(musicPlaying)playMusicLoop();},notes.length*500);
  }catch(e){}
}

/* ===== INPUT ===== */
class InputHandler{
  constructor(){this.keys={};this.sw={sx:0,sy:0,a:false};this.actions=[];this.lastTap=0;
    this._kd=this._kd.bind(this);this._ku=this._ku.bind(this);this._ts=this._ts.bind(this);this._te=this._te.bind(this);}
  attach(){window.addEventListener('keydown',this._kd);window.addEventListener('keyup',this._ku);
    window.addEventListener('touchstart',this._ts,{passive:false});window.addEventListener('touchend',this._te,{passive:false});}
  detach(){window.removeEventListener('keydown',this._kd);window.removeEventListener('keyup',this._ku);
    window.removeEventListener('touchstart',this._ts);window.removeEventListener('touchend',this._te);}
  _kd(e){if(this.keys[e.code])return;this.keys[e.code]=true;
    switch(e.code){case'ArrowLeft':case'KeyA':this.actions.push('L');break;case'ArrowRight':case'KeyD':this.actions.push('R');break;
    case'Space':e.preventDefault();this.actions.push('J');break;case'ControlLeft':case'ControlRight':case'ArrowDown':case'KeyS':e.preventDefault();this.actions.push('S');break;
    case'KeyG':this.actions.push('G');break;case'KeyP':case'Escape':this.actions.push('P');break;}}
  _ku(e){this.keys[e.code]=false;}
  _ts(e){const t=e.touches[0];this.sw.sx=t.clientX;this.sw.sy=t.clientY;this.sw.a=true;
    const n=Date.now();if(n-this.lastTap<300){this.actions.push('G');this.lastTap=0;}else this.lastTap=n;}
  _te(e){if(!this.sw.a)return;this.sw.a=false;const ct=e.changedTouches[0];
    const dx=ct.clientX-this.sw.sx,dy=ct.clientY-this.sw.sy;
    if(Math.abs(dx)>Math.abs(dy)&&Math.abs(dx)>30)this.actions.push(dx>0?'R':'L');
    else if(Math.abs(dy)>30)this.actions.push(dy<0?'J':'S');}
  poll(){const a=[...this.actions];this.actions.length=0;return a;}
}

/* ===== TEXTURES ===== */
function mkWallTex(){
  const cv=document.createElement('canvas');cv.width=512;cv.height=512;const cx=cv.getContext('2d');
  cx.fillStyle='#0d0d1a';cx.fillRect(0,0,512,512);
  // Stone block pattern
  cx.strokeStyle='rgba(0,240,255,0.04)';cx.lineWidth=1;
  for(let i=0;i<512;i+=64){cx.beginPath();cx.moveTo(i,0);cx.lineTo(i,512);cx.stroke();cx.beginPath();cx.moveTo(0,i);cx.lineTo(512,i);cx.stroke();}
  // Ancient runes
  for(let i=0;i<8;i++){const x=Math.random()*440+36,y=Math.random()*440+36;
    const r=4+Math.random()*8;
    cx.fillStyle=`rgba(0,${150+Math.random()*105|0},255,${(.08+Math.random()*.12).toFixed(2)})`;
    cx.beginPath();cx.arc(x,y,r,0,Math.PI*2);cx.fill();
    cx.strokeStyle=`rgba(0,200,255,${(.03+Math.random()*.06).toFixed(2)})`;cx.lineWidth=1;
    for(let j=0;j<3;j++){cx.beginPath();cx.moveTo(x,y);cx.lineTo(x+(Math.random()-.5)*60,y+(Math.random()-.5)*60);cx.stroke();}
    // Rune circle
    cx.strokeStyle=`rgba(123,47,247,${(.04+Math.random()*.06).toFixed(2)})`;
    cx.beginPath();cx.arc(x,y,r+6+Math.random()*10,0,Math.PI*2);cx.stroke();
  }
  // Vine streaks
  cx.strokeStyle='rgba(0,180,80,0.06)';cx.lineWidth=2;
  for(let i=0;i<4;i++){cx.beginPath();let x=Math.random()*512,y=0;cx.moveTo(x,y);
    for(let j=0;j<10;j++){x+=Math.random()*30-15;y+=40+Math.random()*20;cx.lineTo(x,y);}cx.stroke();}
  const t=new THREE.CanvasTexture(cv);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(2,2);return t;
}
function mkFloorTex(){
  const cv=document.createElement('canvas');cv.width=512;cv.height=512;const cx=cv.getContext('2d');
  cx.fillStyle='#0a0a18';cx.fillRect(0,0,512,512);
  cx.strokeStyle='rgba(0,240,255,0.05)';cx.lineWidth=1;
  for(let i=0;i<512;i+=64){cx.beginPath();cx.moveTo(i,0);cx.lineTo(i,512);cx.stroke();cx.beginPath();cx.moveTo(0,i);cx.lineTo(512,i);cx.stroke();}
  const g=cx.createLinearGradient(0,0,512,0);g.addColorStop(0,'transparent');g.addColorStop(.45,'rgba(0,240,255,.04)');
  g.addColorStop(.5,'rgba(0,240,255,.08)');g.addColorStop(.55,'rgba(0,240,255,.04)');g.addColorStop(1,'transparent');
  cx.fillStyle=g;cx.fillRect(0,0,512,512);
  // Energy lines along center
  cx.strokeStyle='rgba(0,240,255,.06)';cx.lineWidth=2;cx.setLineDash([20,20]);
  cx.beginPath();cx.moveTo(256,0);cx.lineTo(256,512);cx.stroke();cx.setLineDash([]);
  const t=new THREE.CanvasTexture(cv);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(2,4);return t;
}
const wallTex=mkWallTex(),floorTex=mkFloorTex();
const wallMat=new THREE.MeshStandardMaterial({map:wallTex,roughness:.7,metalness:.3,emissive:new THREE.Color(0x001828),emissiveIntensity:.3});
const floorMat=new THREE.MeshStandardMaterial({map:floorTex,roughness:.5,metalness:.4,emissive:new THREE.Color(0x001020),emissiveIntensity:.4});
const ceilMat=new THREE.MeshStandardMaterial({map:wallTex,roughness:.8,metalness:.2,emissive:new THREE.Color(0x0a0018),emissiveIntensity:.2});

/* ===== SURFACE HELPERS ===== */
const hw=C.tW/2,hh=C.tH/2;
function surfPos(lx,s){switch(s){case GS.FLOOR:return new THREE.Vector3(lx,-hh,0);case GS.CEILING:return new THREE.Vector3(lx,hh,0);case GS.LEFT_WALL:return new THREE.Vector3(-hw,lx,0);case GS.RIGHT_WALL:return new THREE.Vector3(hw,lx,0);default:return new THREE.Vector3(lx,-hh,0);}}
function surfNorm(s){switch(s){case GS.FLOOR:return new THREE.Vector3(0,1,0);case GS.CEILING:return new THREE.Vector3(0,-1,0);case GS.LEFT_WALL:return new THREE.Vector3(1,0,0);case GS.RIGHT_WALL:return new THREE.Vector3(-1,0,0);default:return new THREE.Vector3(0,1,0);}}

/* ===== WORLD GEN ===== */
function mkSegment(z){
  const g=new THREE.Group();g.position.z=z;g.userData.zPos=z;
  const SL=C.segLen,W=C.tW,H=C.tH;
  const f=new THREE.Mesh(new THREE.PlaneGeometry(W,SL),floorMat);f.rotation.x=-Math.PI/2;f.position.y=-H/2;f.receiveShadow=true;g.add(f);
  const c=new THREE.Mesh(new THREE.PlaneGeometry(W,SL),ceilMat);c.rotation.x=Math.PI/2;c.position.y=H/2;c.receiveShadow=true;g.add(c);
  const lw=new THREE.Mesh(new THREE.PlaneGeometry(SL,H),wallMat);lw.rotation.y=Math.PI/2;lw.position.x=-W/2;lw.receiveShadow=true;g.add(lw);
  const rw=new THREE.Mesh(new THREE.PlaneGeometry(SL,H),wallMat);rw.rotation.y=-Math.PI/2;rw.position.x=W/2;rw.receiveShadow=true;g.add(rw);
  // Glow edges
  const gm=new THREE.MeshBasicMaterial({color:0x00f0ff,transparent:true,opacity:.15});
  const sg=new THREE.PlaneGeometry(.1,SL);
  [[-W/2,-H/2,-Math.PI/2],[W/2,-H/2,-Math.PI/2],[-W/2,H/2,Math.PI/2],[W/2,H/2,Math.PI/2]].forEach(([x,y,rx])=>{
    const s=new THREE.Mesh(sg,gm);s.position.set(x,y+(y>0?-.01:.01),0);s.rotation.x=rx;g.add(s);});
  // Column decorations
  if(Math.random()<.3){
    const colMat=new THREE.MeshStandardMaterial({color:0x1a1a2e,emissive:0x00f0ff,emissiveIntensity:.15,roughness:.6,metalness:.4});
    const side=Math.random()<.5?-1:1;
    const col=new THREE.Mesh(new THREE.CylinderGeometry(.3,.35,H*.8,6),colMat);
    col.position.set(side*(W/2-.5),0,(Math.random()-.5)*SL*.6);g.add(col);
    // Crystal on top
    const crMat=new THREE.MeshStandardMaterial({color:0x00f0ff,emissive:0x00f0ff,emissiveIntensity:.8,transparent:true,opacity:.6});
    const cr=new THREE.Mesh(new THREE.OctahedronGeometry(.2,0),crMat);
    cr.position.set(side*(W/2-.5),H*.4+.2,(Math.random()-.5)*SL*.6);g.add(cr);
  }
  // Ambient lights
  if(Math.random()<.5){const lc=Math.random()<.5?0x00f0ff:0x7b2ff7;const pl=new THREE.PointLight(lc,1.2,15);
    pl.position.set((Math.random()-.5)*5,(Math.random()-.5)*5,(Math.random()-.5)*SL*.5);g.add(pl);}
  // Firefly particles (static meshes acting as ambient lights)
  const ffMat=new THREE.MeshBasicMaterial({color:0x44ff88,transparent:true,opacity:.4});
  for(let i=0;i<3;i++){const ff=new THREE.Mesh(new THREE.SphereGeometry(.05,4,4),ffMat.clone());
    ff.position.set((Math.random()-.5)*W*.8,(Math.random()-.5)*H*.8,(Math.random()-.5)*SL*.8);
    ff.userData.firefly=true;ff.userData.phase=Math.random()*Math.PI*2;g.add(ff);}
  return g;
}

const obsMat=new THREE.MeshStandardMaterial({color:0x1a1a3e,emissive:0xff006e,emissiveIntensity:.5,roughness:.4,metalness:.6,transparent:true,opacity:.9});
const obsMat2=new THREE.MeshStandardMaterial({color:0x1a1a3e,emissive:0x7b2ff7,emissiveIntensity:.5,roughness:.4,metalness:.6,transparent:true,opacity:.9});
const obsMat3=new THREE.MeshStandardMaterial({color:0x2a1a1a,emissive:0xff4400,emissiveIntensity:.4,roughness:.3,metalness:.7,transparent:true,opacity:.9});

function mkObstacle(type,lane,surface,z){
  const g=new THREE.Group();g.userData={type:'obstacle',lane,surface,zPos:z,obsType:type};
  const lx=(lane-1)*C.laneW;let m;
  if(type==='barrier')m=new THREE.Mesh(new THREE.BoxGeometry(C.laneW*.9,2.2,.5),obsMat);
  else if(type==='low')m=new THREE.Mesh(new THREE.BoxGeometry(C.laneW*.9,1,.5),obsMat2);
  else if(type==='column')m=new THREE.Mesh(new THREE.CylinderGeometry(.5,.5,3.5,8),obsMat);
  else if(type==='spinner'){m=new THREE.Mesh(new THREE.BoxGeometry(C.laneW*2,.3,3),obsMat3);g.userData.spinning=true;}
  if(!m)return g;m.castShadow=true;
  const p=surfPos(lx,surface);g.position.copy(p);g.position.z=z;
  const n=surfNorm(surface);g.position.addScaledVector(n,type==='barrier'?1.1:type==='low'?.5:1.75);
  if(surface===GS.CEILING)g.rotation.z=Math.PI;else if(surface===GS.LEFT_WALL)g.rotation.z=-Math.PI/2;else if(surface===GS.RIGHT_WALL)g.rotation.z=Math.PI/2;
  g.add(m);
  const am=new THREE.MeshBasicMaterial({color:type==='spinner'?0xff4400:0xff006e,transparent:true,opacity:.06});
  g.add(new THREE.Mesh(new THREE.SphereGeometry(1.8,8,8),am));
  // Warning glow
  const wm=new THREE.PointLight(0xff006e,.5,5);wm.position.set(0,0,1);g.add(wm);
  return g;
}

function mkCoin(lane,surface,z){
  const g=new THREE.Group();
  const cm=new THREE.MeshStandardMaterial({color:0xffd700,emissive:0xffa000,emissiveIntensity:.6,roughness:.2,metalness:.9});
  g.add(new THREE.Mesh(new THREE.TorusGeometry(.35,.1,8,16),cm));
  // Inner sparkle
  const sp=new THREE.Mesh(new THREE.SphereGeometry(.15,6,6),new THREE.MeshBasicMaterial({color:0xffee88,transparent:true,opacity:.4}));
  g.add(sp);
  g.userData={type:'coin',lane,surface,zPos:z,collected:false};
  const lx=(lane-1)*C.laneW,p=surfPos(lx,surface);g.position.copy(p);g.position.z=z;
  g.position.addScaledVector(surfNorm(surface),1.2);return g;
}

function mkPowerup(pt,lane,surface,z){
  const g=new THREE.Group();const info=PTYPES[pt];
  const m=new THREE.MeshStandardMaterial({color:info.color,emissive:info.color,emissiveIntensity:.7,roughness:.1,metalness:.8,transparent:true,opacity:.85});
  g.add(new THREE.Mesh(new THREE.OctahedronGeometry(.5,0),m));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(.9,8,8),new THREE.MeshBasicMaterial({color:info.color,transparent:true,opacity:.15})));
  // Orbiting ring
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.7,.03,8,32),new THREE.MeshBasicMaterial({color:info.color,transparent:true,opacity:.3}));
  ring.userData.orbit=true;g.add(ring);
  g.userData={type:'powerup',powerupType:pt,lane,surface,zPos:z,collected:false};
  const lx=(lane-1)*C.laneW,p=surfPos(lx,surface);g.position.copy(p);g.position.z=z;
  g.position.addScaledVector(surfNorm(surface),1.2);return g;
}

function mkEnemy(z,surface){
  const g=new THREE.Group();
  const bm=new THREE.MeshStandardMaterial({color:0x220022,emissive:0xff006e,emissiveIntensity:.6,roughness:.3,metalness:.7});
  const b=new THREE.Mesh(new THREE.SphereGeometry(.6,8,8),bm);b.scale.set(1,.8,1.3);g.add(b);
  // Spikes
  const sm=new THREE.MeshStandardMaterial({color:0x440022,emissive:0xff006e,emissiveIntensity:.8});
  for(let i=0;i<6;i++){const s=new THREE.Mesh(new THREE.ConeGeometry(.1,.3,4),sm);
    const a=i/6*Math.PI*2;s.position.set(Math.cos(a)*.5,Math.sin(a)*.4,0);s.rotation.z=a;g.add(s);}
  const em=new THREE.MeshBasicMaterial({color:0xff0044});
  const el=new THREE.Mesh(new THREE.SphereGeometry(.12,6,6),em);el.position.set(-.2,.15,-.5);g.add(el);
  const er=el.clone();er.position.x=.2;g.add(er);
  const tm=new THREE.MeshBasicMaterial({color:0xff006e,transparent:true,opacity:.3});
  for(let i=0;i<3;i++){const t=new THREE.Mesh(new THREE.SphereGeometry(.15+i*.08,4,4),tm);t.position.z=.6+i*.4;g.add(t);}
  // Enemy glow
  g.add(new THREE.PointLight(0xff006e,.8,6));
  const lane=Math.floor(Math.random()*3),lx=(lane-1)*C.laneW,p=surfPos(lx,surface);
  g.position.copy(p);g.position.z=z;g.position.addScaledVector(surfNorm(surface),.8);
  g.userData={type:'enemy',surface,lane,zPos:z,speed:.15+Math.random()*.1};return g;
}

/* ===== PARTICLES ===== */
class Particles{
  constructor(sc){this.sc=sc;this.ps=[];}
  emit(pos,col,cnt=20,spd=.15,life=1){
    const m=new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:.8});
    const geo=new THREE.SphereGeometry(.06,4,4);
    for(let i=0;i<cnt;i++){const mesh=new THREE.Mesh(geo,m.clone());mesh.position.copy(pos);this.sc.add(mesh);
      this.ps.push({mesh,v:new THREE.Vector3((Math.random()-.5)*spd*2,(Math.random()-.5)*spd*2,(Math.random()-.5)*spd*2),life,ml:life});}}
  trail(pos,col){this.emit(pos,col,2,.03,.4);}
  update(dt){for(let i=this.ps.length-1;i>=0;i--){const p=this.ps[i];p.life-=dt;
    if(p.life<=0){this.sc.remove(p.mesh);p.mesh.geometry.dispose();p.mesh.material.dispose();this.ps.splice(i,1);continue;}
    p.mesh.position.add(p.v);p.mesh.material.opacity=(p.life/p.ml)*.8;p.mesh.scale.setScalar((p.life/p.ml)*1.5);}}
  clear(){for(const p of this.ps){this.sc.remove(p.mesh);p.mesh.geometry.dispose();p.mesh.material.dispose();}this.ps.length=0;}
}

/* ===== PLAYER ===== */
class Player{
  constructor(sc){
    this.sc=sc;this.g=new THREE.Group();this.lane=1;this.tLane=1;this.surface=GS.FLOOR;this.vy=0;
    this.jumping=false;this.sliding=false;this.sTimer=0;this.grounded=true;
    this.energy=100;this.gCD=0;this.shield=false;this.magnet=false;this.slowmo=false;this.dead=false;this.rc=0;
    this._build();this._updPos();sc.add(this.g);
  }
  _build(){
    const bm=new THREE.MeshStandardMaterial({color:0x1a2a4a,emissive:0x00f0ff,emissiveIntensity:.15,roughness:.4,metalness:.6});
    const am=new THREE.MeshStandardMaterial({color:0x00f0ff,emissive:0x00f0ff,emissiveIntensity:.8,roughness:.2,metalness:.8});
    const vm=new THREE.MeshStandardMaterial({color:0x00ccff,emissive:0x00eeff,emissiveIntensity:1,roughness:.1,metalness:1,transparent:true,opacity:.9});
    this.bg=new THREE.Group();
    const torso=new THREE.Mesh(new THREE.BoxGeometry(.7,.9,.4),bm);torso.position.y=.85;torso.castShadow=true;this.bg.add(torso);
    // Chest armor plate
    const chest=new THREE.Mesh(new THREE.BoxGeometry(.6,.15,.42),am);chest.position.set(0,.95,0);this.bg.add(chest);
    const head=new THREE.Mesh(new THREE.BoxGeometry(.45,.45,.4),bm);head.position.y=1.55;this.bg.add(head);
    const visor=new THREE.Mesh(new THREE.BoxGeometry(.42,.2,.1),vm);visor.position.set(0,1.55,-.2);this.bg.add(visor);
    const l1=new THREE.Mesh(new THREE.BoxGeometry(.05,.7,.42),am);l1.position.set(.15,.85,0);this.bg.add(l1);
    const l2=l1.clone();l2.position.x=-.15;this.bg.add(l2);
    this.ll=new THREE.Mesh(new THREE.BoxGeometry(.22,.6,.25),bm);this.ll.position.set(-.18,.3,0);this.bg.add(this.ll);
    this.rl=new THREE.Mesh(new THREE.BoxGeometry(.22,.6,.25),bm);this.rl.position.set(.18,.3,0);this.bg.add(this.rl);
    this.la=new THREE.Mesh(new THREE.BoxGeometry(.18,.55,.2),bm);this.la.position.set(-.52,.9,0);this.bg.add(this.la);
    this.ra=new THREE.Mesh(new THREE.BoxGeometry(.18,.55,.2),bm);this.ra.position.set(.52,.9,0);this.bg.add(this.ra);
    const bootM=new THREE.MeshStandardMaterial({color:0x00f0ff,emissive:0x00f0ff,emissiveIntensity:.6,roughness:.2,metalness:.9});
    const bL=new THREE.Mesh(new THREE.BoxGeometry(.26,.12,.3),bootM);bL.position.set(-.18,.02,0);this.bg.add(bL);
    const bR=bL.clone();bR.position.x=.18;this.bg.add(bR);
    // Backpack
    const bp=new THREE.Mesh(new THREE.BoxGeometry(.4,.5,.15),new THREE.MeshStandardMaterial({color:0x1a2a4a,emissive:0x7b2ff7,emissiveIntensity:.2,roughness:.4,metalness:.6}));
    bp.position.set(0,.9,.25);this.bg.add(bp);
    const bpg=new THREE.Mesh(new THREE.SphereGeometry(.08,6,6),new THREE.MeshBasicMaterial({color:0x7b2ff7}));
    bpg.position.set(0,.9,.33);this.bg.add(bpg);
    this.shieldM=new THREE.Mesh(new THREE.SphereGeometry(1.3,16,16),new THREE.MeshBasicMaterial({color:0x00aaff,transparent:true,opacity:0,wireframe:true}));
    this.shieldM.position.y=.9;this.bg.add(this.shieldM);
    // Boot glow light
    this.bootLight=new THREE.PointLight(0x00f0ff,.5,3);this.bootLight.position.y=0;this.bg.add(this.bootLight);
    this.g.add(this.bg);
  }
  _updPos(){
    const tlx=(this.tLane-1)*C.laneW;
    switch(this.surface){
      case GS.FLOOR:this.g.position.x=THREE.MathUtils.lerp(this.g.position.x,tlx,.15);this.g.position.y=-hh;break;
      case GS.CEILING:this.g.position.x=THREE.MathUtils.lerp(this.g.position.x,tlx,.15);this.g.position.y=hh;break;
      case GS.LEFT_WALL:this.g.position.x=-hw;this.g.position.y=THREE.MathUtils.lerp(this.g.position.y,tlx,.15);break;
      case GS.RIGHT_WALL:this.g.position.x=hw;this.g.position.y=THREE.MathUtils.lerp(this.g.position.y,tlx,.15);break;}}
  tgtRot(){switch(this.surface){case GS.FLOOR:return 0;case GS.CEILING:return Math.PI;case GS.LEFT_WALL:return-Math.PI/2;case GS.RIGHT_WALL:return Math.PI/2;}return 0;}
  update(dt,spd){
    this._updPos();
    if(this.jumping){
      this.vy-=C.grav*(this.slowmo?.5:1);const n=surfNorm(this.surface);this.g.position.addScaledVector(n,this.vy);
      let landed=false;
      switch(this.surface){
        case GS.FLOOR:if(this.g.position.y<=-hh){this.g.position.y=-hh;landed=true;}break;
        case GS.CEILING:if(this.g.position.y>=hh){this.g.position.y=hh;landed=true;}break;
        case GS.LEFT_WALL:if(this.g.position.x<=-hw){this.g.position.x=-hw;landed=true;}break;
        case GS.RIGHT_WALL:if(this.g.position.x>=hw){this.g.position.x=hw;landed=true;}break;}
      if(landed){this.jumping=false;this.vy=0;this.grounded=true;}}
    if(this.sliding){this.sTimer-=dt*1000;if(this.sTimer<=0){this.sliding=false;this.bg.scale.y=1;this.bg.position.y=0;}}
    const tr=this.tgtRot();this.g.rotation.z=THREE.MathUtils.lerp(this.g.rotation.z,tr,.08);
    if(this.energy<100)this.energy=Math.min(100,this.energy+C.gERegen);
    if(this.gCD>0)this.gCD-=dt*1000;
    this.rc+=dt*spd*8;const ls=Math.sin(this.rc)*.35,as=Math.sin(this.rc)*.3;
    if(!this.sliding&&this.grounded){this.ll.rotation.x=ls;this.rl.rotation.x=-ls;this.la.rotation.x=-as;this.ra.rotation.x=as;}
    else if(this.jumping){this.ll.rotation.x=.3;this.rl.rotation.x=.3;this.la.rotation.x=-.5;this.ra.rotation.x=-.5;}
    this.shieldM.material.opacity=this.shield?.2+Math.sin(Date.now()*.005)*.1:0;
    this.shieldM.rotation.y+=dt*2;this.shieldM.rotation.x+=dt*1.5;
    this.bootLight.intensity=.3+Math.sin(Date.now()*.008)*.2;
  }
  jump(){if(!this.grounded||this.sliding)return false;this.jumping=true;this.grounded=false;this.vy=C.jumpF;return true;}
  slide(){if(!this.grounded||this.jumping)return false;this.sliding=true;this.sTimer=C.slideT;this.bg.scale.y=.45;this.bg.position.y=-.5;return true;}
  moveL(){if(this.tLane>0){this.tLane--;this.lane=this.tLane;}}
  moveR(){if(this.tLane<2){this.tLane++;this.lane=this.tLane;}}
  switchG(){
    if(this.gCD>0||this.energy<C.gEnergyCost)return false;
    this.energy-=C.gEnergyCost;this.gCD=C.gCooldown;
    const ss=[GS.FLOOR,GS.CEILING,GS.LEFT_WALL,GS.RIGHT_WALL];
    this.surface=ss[(ss.indexOf(this.surface)+1)%4];
    this.jumping=false;this.grounded=true;this.vy=0;return true;}
  surfName(){switch(this.surface){case GS.FLOOR:return'FLOOR';case GS.CEILING:return'CEILING';case GS.LEFT_WALL:return'LEFT WALL';case GS.RIGHT_WALL:return'RIGHT WALL';}return'FLOOR';}
  reset(){this.lane=1;this.tLane=1;this.surface=GS.FLOOR;this.vy=0;this.jumping=false;this.sliding=false;this.grounded=true;
    this.energy=100;this.gCD=0;this.shield=false;this.magnet=false;this.slowmo=false;this.dead=false;this.rc=0;
    this.bg.scale.y=1;this.bg.position.y=0;this.g.rotation.set(0,0,0);this.g.position.set(0,-hh,0);}
  dispose(){this.sc.remove(this.g);}
}

/* ===== DOM ===== */
const canvas=document.getElementById('gameCanvas');
const startScreen=document.getElementById('startScreen');
const goScreen=document.getElementById('gameOverScreen');
const pauseScreen=document.getElementById('pauseScreen');
const hudEl=document.getElementById('hud');
const scoreEl=document.getElementById('score');
const coinsEl=document.getElementById('coins');
const distEl=document.getElementById('distance');
const eBar=document.getElementById('energyBar');
const gDot=document.getElementById('gravityDot');
const gLabel=document.getElementById('gravityLabel');
const fDist=document.getElementById('finalDistance');
const fCoins=document.getElementById('finalCoins');
const fScore=document.getElementById('finalScore');
const bScore=document.getElementById('bestScore');
const notif=document.getElementById('notification');
const puDisp=document.getElementById('powerupDisplay');
const mobG=document.getElementById('mobileGravity');
const mobCtrl=document.getElementById('mobileControls');
const comboDisp=document.getElementById('comboDisplay');
const comboCount=document.getElementById('comboCount');
const speedFill=document.getElementById('speedFill');
const resumeBtn=document.getElementById('resumeBtn');
const quitBtn=document.getElementById('quitBtn');

/* ===== RENDERER ===== */
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
renderer.setSize(window.innerWidth,window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.2;

const scene=new THREE.Scene();
scene.fog=new THREE.FogExp2(0x050510,.022);scene.background=new THREE.Color(0x050510);

const camera=new THREE.PerspectiveCamera(65,window.innerWidth/window.innerHeight,.1,200);
camera.position.set(0,-1,8);

const composer=new EffectComposer(renderer);
composer.addPass(new RenderPass(scene,camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(window.innerWidth,window.innerHeight),.7,.4,.85));

scene.add(new THREE.AmbientLight(0x1a1a3a,.8));
const dLight=new THREE.DirectionalLight(0x4488cc,.6);dLight.position.set(0,5,10);dLight.castShadow=true;dLight.shadow.mapSize.set(1024,1024);scene.add(dLight);
const pLight=new THREE.PointLight(0x00f0ff,2,15);scene.add(pLight);
const pLight2=new THREE.PointLight(0x7b2ff7,1,10);scene.add(pLight2);
// Hemisphere light for better ambient
scene.add(new THREE.HemisphereLight(0x0044aa,0x002211,.3));

window.addEventListener('resize',()=>{
  camera.aspect=window.innerWidth/window.innerHeight;camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth,window.innerHeight);composer.setSize(window.innerWidth,window.innerHeight);});

/* ===== STATE ===== */
let state='MENU',score=0,coins=0,dist=0,speed=C.pSpeed;
let best=parseInt(localStorage.getItem('ag_best')||'0');
let segs=[],ents=[],lastSZ=0,gSwitches=0,aPU={};
let combo=0,comboTimer=0;
let player,input=new InputHandler(),particles;
const clock=new THREE.Clock();

const isMob=/Android|iPhone|iPad|iPod|webOS/i.test(navigator.userAgent);
if(isMob)mobCtrl.classList.remove('hidden');

particles=new Particles(scene);

function mkPlayer(){if(player)player.dispose();player=new Player(scene);player.g.position.z=0;}
function spawnSeg(z){const s=mkSegment(z);scene.add(s);segs.push(s);}

function genWorld(pz){
  while(lastSZ>pz-C.spawnD){lastSZ-=C.segLen;spawnSeg(lastSZ);spawnEnts(lastSZ);}
  for(let i=segs.length-1;i>=0;i--)if(segs[i].userData.zPos>pz+C.despawnD){scene.remove(segs[i]);segs[i].traverse(c=>{if(c.geometry)c.geometry.dispose();});segs.splice(i,1);}
  for(let i=ents.length-1;i>=0;i--)if((ents[i].userData.zPos||ents[i].position.z)>pz+C.despawnD){scene.remove(ents[i]);ents.splice(i,1);}
}

function spawnEnts(z){
  const df=Math.min(dist/500,1);
  const cSurf=Math.random()<.3+df*.3?Math.floor(Math.random()*4):GS.FLOOR;
  const cLane=Math.floor(Math.random()*3);
  for(let i=0;i<3+Math.floor(Math.random()*3);i++){const c=mkCoin(cLane,cSurf,z-i*2.5);scene.add(c);ents.push(c);}
  if(Math.random()<.35+df*.25){
    const types=['barrier','low','column'];if(df>.5)types.push('spinner');
    const tp=types[Math.floor(Math.random()*types.length)];
    const ln=Math.floor(Math.random()*3);
    const sf=Math.random()<.2+df*.3?Math.floor(Math.random()*4):GS.FLOOR;
    const o=mkObstacle(tp,ln,sf,z-8);scene.add(o);ents.push(o);
    if(df>.4&&Math.random()<.3){let ln2=(ln+1+Math.floor(Math.random()*2))%3;const o2=mkObstacle(tp,ln2,sf,z-8);scene.add(o2);ents.push(o2);}
  }
  if(Math.random()<.1){const ts=Object.keys(PTYPES);const pt=ts[Math.floor(Math.random()*ts.length)];
    const pu=mkPowerup(pt,Math.floor(Math.random()*3),Math.random()<.3?Math.floor(Math.random()*4):GS.FLOOR,z-12);scene.add(pu);ents.push(pu);}
  if(df>.3&&Math.random()<.06+df*.08){const en=mkEnemy(z-15,Math.floor(Math.random()*4));scene.add(en);ents.push(en);}
}

function showNotif(txt){notif.textContent=txt;notif.classList.remove('hidden');notif.style.animation='none';void notif.offsetHeight;
  notif.style.animation='notifA 1.2s ease forwards';setTimeout(()=>notif.classList.add('hidden'),1200);}

function activatePU(type){
  const info=PTYPES[type];showNotif(info.name+' ACTIVATED');
  if(aPU[type])clearTimeout(aPU[type]);
  if(type==='SHIELD')player.shield=true;else if(type==='MAGNET')player.magnet=true;else if(type==='SLOWMO')player.slowmo=true;
  aPU[type]=setTimeout(()=>{
    if(type==='SHIELD')player.shield=false;else if(type==='MAGNET')player.magnet=false;else if(type==='SLOWMO')player.slowmo=false;
    delete aPU[type];updPUDisp();},info.dur);
  updPUDisp();
}
function updPUDisp(){puDisp.innerHTML='';for(const t in aPU){const d=document.createElement('div');d.className='powerup-icon';d.textContent=PTYPES[t].icon;puDisp.appendChild(d);}}

let camShake=0;
function updCam(){
  const pp=player.g.position,n=surfNorm(player.surface);
  const tp=pp.clone().addScaledVector(n,C.camH);tp.z+=C.camDist;
  camera.position.lerp(tp,C.camLerp);
  const la=pp.clone();la.z-=10;camera.lookAt(la);
  camera.up.lerp(n.clone(),.05);
  if(camShake>0){camera.position.x+=(Math.random()-.5)*camShake*.1;camera.position.y+=(Math.random()-.5)*camShake*.1;camShake*=.92;if(camShake<.01)camShake=0;}
}

function updHUD(){
  scoreEl.textContent=Math.floor(score);coinsEl.textContent=coins;distEl.textContent=Math.floor(dist);
  eBar.style.width=player.energy+'%';
  const sn=player.surfName();gLabel.textContent=sn;
  // Gravity compass dot position
  let dx=0,dy=0;
  if(sn==='FLOOR')dy=10;else if(sn==='CEILING')dy=-10;else if(sn==='LEFT WALL')dx=-10;else if(sn==='RIGHT WALL')dx=10;
  gDot.style.transform=`translate(${dx}px,${dy}px)`;
  // Speed indicator
  const sp=Math.min((speed-C.pSpeed)/(C.maxSpeed-C.pSpeed)*100,100);
  speedFill.style.width=sp+'%';
  // Combo
  if(comboTimer>0){comboDisp.classList.add('active');comboCount.textContent=combo;}
  else{comboDisp.classList.remove('active');}
}

function die(){
  player.dead=true;state='DEAD';playHit();camShake=3;stopMusic();
  particles.emit(player.g.position,0xff006e,40,.3,1.2);
  score+=gSwitches*5;
  if(score>best){best=Math.floor(score);localStorage.setItem('ag_best',best.toString());}
  setTimeout(()=>{fDist.textContent=Math.floor(dist);fCoins.textContent=coins;fScore.textContent=Math.floor(score);
    bScore.textContent=best;hudEl.classList.add('hidden');goScreen.classList.add('active');},800);
}

function checkCol(){
  if(player.dead)return;const pz=player.g.position.z;
  for(let i=ents.length-1;i>=0;i--){
    const e=ents[i],ez=e.userData.zPos||e.position.z,dz=Math.abs(ez-pz);
    if(dz>5)continue;
    if(e.userData.type==='coin'&&!e.userData.collected){
      const d=player.g.position.distanceTo(e.position),mr=player.magnet?5:1.5;
      if(d<mr){if(player.magnet&&d>1.5){e.position.lerp(player.g.position,.15);}
        else{e.userData.collected=true;scene.remove(e);ents.splice(i,1);coins++;score+=10*(1+combo*.1);
          combo++;comboTimer=2;playCoin();particles.emit(e.position,0xffd700,12,.1,.6);}}
    }else if(e.userData.type==='powerup'&&!e.userData.collected){
      if(player.g.position.distanceTo(e.position)<2){e.userData.collected=true;scene.remove(e);ents.splice(i,1);activatePU(e.userData.powerupType);playPowerup();
        particles.emit(e.position,PTYPES[e.userData.powerupType].color,25,.2,.8);}
    }else if(e.userData.type==='obstacle'){
      if(e.userData.surface!==player.surface)continue;
      if(dz<1.2&&e.userData.lane===player.lane){
        if(e.userData.obsType==='low'&&player.jumping)continue;
        if(e.userData.obsType==='barrier'&&player.sliding)continue;
        if(player.shield){player.shield=false;scene.remove(e);ents.splice(i,1);showNotif('SHIELD BROKEN');particles.emit(e.position,0x00aaff,30,.2,.8);continue;}
        die();return;}
    }else if(e.userData.type==='enemy'){
      if(player.g.position.distanceTo(e.position)<1.5){
        if(player.shield){player.shield=false;scene.remove(e);ents.splice(i,1);showNotif('SHIELD BROKEN');continue;}
        die();return;}
    }
  }
}

function resetGame(){
  for(const s of segs){scene.remove(s);s.traverse(c=>{if(c.geometry)c.geometry.dispose();});}
  for(const e of ents)scene.remove(e);
  segs.length=0;ents.length=0;particles.clear();
  for(const t in aPU)clearTimeout(aPU[t]);aPU={};updPUDisp();
  score=0;coins=0;dist=0;speed=C.pSpeed;lastSZ=C.segLen;gSwitches=0;combo=0;comboTimer=0;
  mkPlayer();genWorld(0);
}

function startGame(){startScreen.classList.remove('active');goScreen.classList.remove('active');pauseScreen.classList.remove('active');hudEl.classList.remove('hidden');
  resetGame();input.attach();state='PLAYING';startMusic();}

function pauseGame(){if(state!=='PLAYING')return;state='PAUSED';pauseScreen.classList.add('active');clock.stop();}
function resumeGame(){if(state!=='PAUSED')return;state='PLAYING';pauseScreen.classList.remove('active');clock.start();}
function quitToMenu(){state='MENU';pauseScreen.classList.remove('active');hudEl.classList.add('hidden');startScreen.classList.add('active');stopMusic();
  for(const s of segs){scene.remove(s);s.traverse(c=>{if(c.geometry)c.geometry.dispose();});}
  for(const e of ents)scene.remove(e);segs.length=0;ents.length=0;
  for(let z=20;z>-100;z-=C.segLen)spawnSeg(z);}

document.getElementById('startBtn').addEventListener('click',startGame);
document.getElementById('restartBtn').addEventListener('click',startGame);
resumeBtn.addEventListener('click',resumeGame);
quitBtn.addEventListener('click',quitToMenu);
mobG.addEventListener('click',()=>{if(state==='PLAYING')input.actions.push('G');});
window.addEventListener('keydown',e=>{
  if((state==='MENU'||state==='DEAD')&&e.code==='Space'){e.preventDefault();startGame();}});

for(let z=20;z>-100;z-=C.segLen)spawnSeg(z);

/* ===== GAME LOOP ===== */
function loop(){
  requestAnimationFrame(loop);
  const dt=Math.min(clock.getDelta(),.05);
  const t=Date.now()*.001;

  if(state==='PLAYING'){
    const acts=input.poll();
    for(const a of acts){
      if(a==='L')player.moveL();else if(a==='R')player.moveR();
      else if(a==='J'){if(player.jump())playJump();}
      else if(a==='S'){if(player.slide())playSlide();}
      else if(a==='G'){if(player.switchG()){playGravityShift();gSwitches++;camShake=1.5;combo++;comboTimer=3;
        particles.emit(player.g.position,0x00f0ff,30,.25,.8);showNotif(player.surfName());}}
      else if(a==='P')pauseGame();
    }
    const sm=player.slowmo?.5:1;speed=Math.min(C.maxSpeed,speed+C.speedInc*dt*60);const es=speed*sm;
    player.g.position.z-=es;dist+=es*.5;score+=es*.1;
    if(comboTimer>0){comboTimer-=dt;if(comboTimer<=0)combo=0;}
    player.update(dt,es);genWorld(player.g.position.z);checkCol();
    // Enemy AI
    for(const e of ents){if(e.userData.type==='enemy'){
      e.position.z+=(player.g.position.z-e.position.z)*.012;
      // Track player lane
      const pLane=(player.lane-1)*C.laneW;
      if(e.userData.surface===player.surface){
        if(e.userData.surface<=1)e.position.x+=(pLane-e.position.x)*.005;
        else e.position.y+=(pLane-e.position.y)*.005;}
      e.rotation.y+=dt*3;e.rotation.z=Math.sin(t*3)*.2;}}
    // Animate
    for(const e of ents){
      if(e.userData.type==='coin'&&!e.userData.collected){e.rotation.x=t*3;e.rotation.y=t*2;}
      else if(e.userData.type==='powerup'&&!e.userData.collected){e.rotation.y=t*2;
        e.traverse(c=>{if(c.userData.orbit){c.rotation.x=t*3;c.rotation.z=t*2;}});}
      else if(e.userData.type==='obstacle'&&e.userData.spinning){e.rotation.z+=dt*2;}}
    // Animate fireflies in segments
    for(const seg of segs){seg.traverse(c=>{if(c.userData.firefly){
      c.position.y+=Math.sin(t*2+c.userData.phase)*.003;
      c.material.opacity=.2+Math.sin(t*3+c.userData.phase)*.2;}});}
    particles.update(dt);
    if(Math.random()<.3){const tp=player.g.position.clone();tp.z+=.5;particles.trail(tp,0x00f0ff);}
    pLight.position.copy(player.g.position);pLight.position.z+=2;
    pLight2.position.copy(player.g.position);pLight2.position.z-=3;pLight2.position.y+=2;
    dLight.position.z=player.g.position.z+10;
    updCam();updHUD();
  }else if(state==='MENU'){
    camera.position.x=Math.sin(t*.5)*2;camera.position.y=Math.cos(t*.3)*1;camera.lookAt(0,0,-10);
    // Animate fireflies on menu too
    for(const seg of segs){seg.traverse(c=>{if(c.userData.firefly){
      c.position.y+=Math.sin(t*2+c.userData.phase)*.003;
      c.material.opacity=.2+Math.sin(t*3+c.userData.phase)*.2;}});}
  }else if(state==='PAUSED'){
    // Gentle idle animation
  }
  composer.render();
}
clock.start();loop();
console.log('%c ANTIGRAVITY RUNNER ','background:#0a0a20;color:#00f0ff;font-size:20px;font-family:monospace;padding:10px;');
