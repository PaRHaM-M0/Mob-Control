import * as THREE from 'three';
import { VIDEO_WAVES, GATE_STEP, GATE_HEADSTART, STARTING_CREW, MAX_CREW, sideGateResult, bossGateResult, bossDamageRate } from './rules.js';
import './style.css';

const $ = id => document.getElementById(id);
const canvas = $('scene');
const ui = {
  crew: $('crew-count'), wave: $('wave-number'), dist: $('distance-label'), waveFill: $('wave-fill'), bossHud: $('boss-hud'), bossCount: $('boss-count'), bossFill: $('boss-fill'),
  start: $('start-screen'), startButton: $('start-button'), pauseButton: $('pause-button'), pause: $('pause-screen'), resume: $('resume-button'), restart: $('restart-button'), result: $('result-screen'), again: $('again-button'),
  medal: $('result-medal'), resultKicker: $('result-kicker'), resultTitle: $('result-title'), resultCopy: $('result-copy'), resultCrew: $('result-crew'), resultBosses: $('result-bosses'),
  hint: $('bottom-hint'), runHint: $('run-hint'), countdown: $('countdown'), toast: $('toast')
};

const TAU = Math.PI * 2;
const MAX_VISUAL = 180;
const LANE_X = 3.36;
const WAVES = VIDEO_WAVES;

const state = {
  mode: 'home', time: 0, distance: 0, x: 0.15, targetX: 0.15, crew: 3, wave: 0, bossHp: WAVES[0].hp,
  gateNumber: 0, specialPassed: new Set(), countdown: 3, countdownTimer: 0, shake: 0, messageTimer: 0, audio: null,
  particles: [], bossMoveX: 0, crewWear: 0, lastFrame: 0, soundReady: false
};

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(canvas.clientWidth || 390, canvas.clientHeight || 844, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.16;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#9ccbf2');
scene.fog = new THREE.Fog('#a7c0ce', 52, 160);
const camera = new THREE.PerspectiveCamera(37, 390 / 844, 0.08, 260);
camera.position.set(0, 17.5, 18);
camera.lookAt(0, 0, -10);

const hemi = new THREE.HemisphereLight('#f2f9ff', '#6f6d63', 2.0); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff1d6', 3.2); sun.position.set(-12, 28, 15); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.camera.left=-20; sun.shadow.camera.right=20; sun.shadow.camera.top=28; sun.shadow.camera.bottom=-45; sun.shadow.bias=-0.0005; sun.shadow.normalBias=.03; scene.add(sun);
const fill = new THREE.DirectionalLight('#b8ddff', 1.05); fill.position.set(14, 10, -18); scene.add(fill);

const mat = (color, roughness=.82, extra={}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
const mats = {
  asphalt: mat('#9b8d81'), shoulder: mat('#77796f'), lane: mat('#fff3dc',.7), rail: mat('#64727a',.52, { metalness:.24 }),
  dark: mat('#26313a',.55), stripe: mat('#ffd23f',.65), blueGate: mat('#1398ec',.5,{emissive:'#075baa',emissiveIntensity:.16}), goldGate: mat('#ffb719',.55,{emissive:'#a96500',emissiveIntensity:.12}),
  blue: mat('#11aaff',.36,{emissive:'#046cce',emissiveIntensity:.08}), blueHead: mat('#54d7ff',.3), red: mat('#db2433',.42), redHead: mat('#f3444a',.34),
  yellow: mat('#ffda22',.39,{emissive:'#966300',emissiveIntensity:.08}), yellowLight: mat('#ffe764',.35), redBand: mat('#e94426',.48), white: mat('#ffffff',.35), black: mat('#17232c',.42), eye: mat('#17202b',.22),
  treeA: mat('#345b43',.94), treeB: mat('#486e4d',.94), treeC: mat('#6b855b',.92), trunk: mat('#61503e',.96), mountain: mat('#8793a1',1), mountainLit: mat('#bac5c6',1), cloud: new THREE.MeshStandardMaterial({color:'#fff',roughness:1,transparent:true,opacity:.85})
};
const stripeCanvas=document.createElement('canvas');stripeCanvas.width=256;stripeCanvas.height=64;const stripeCtx=stripeCanvas.getContext('2d');stripeCtx.fillStyle='#ffd539';stripeCtx.fillRect(0,0,256,64);stripeCtx.save();stripeCtx.translate(128,32);stripeCtx.rotate(-Math.PI/4);stripeCtx.fillStyle='#20272d';for(let x=-320;x<320;x+=52)stripeCtx.fillRect(x,-90,24,180);stripeCtx.restore();const stripeTexture=new THREE.CanvasTexture(stripeCanvas);stripeTexture.colorSpace=THREE.SRGBColorSpace;stripeTexture.wrapS=THREE.RepeatWrapping;stripeTexture.wrapT=THREE.RepeatWrapping;stripeTexture.repeat.set(1,1);mats.hazard=new THREE.MeshStandardMaterial({map:stripeTexture,roughness:.72,metalness:.08});

function concreteTexture(){
  const c=document.createElement('canvas'); c.width=512;c.height=1024;const g=c.getContext('2d');g.fillStyle='#a1968a';g.fillRect(0,0,c.width,c.height);
  let seed=42519;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  for(let i=0;i<24000;i++){const v=random()>.51?'#eee3d2':'#544c46';g.globalAlpha=.025+random()*.05;g.fillStyle=v;g.fillRect(random()*512,random()*1024,1+random()*4,1+random()*3);}
  g.globalAlpha=.12;g.strokeStyle='#e3d9c9';g.lineWidth=2;for(let i=0;i<9;i++){const x=random()*512;g.beginPath();g.moveTo(x,0);g.lineTo(x+(random()-.5)*80,1024);g.stroke();}g.globalAlpha=1;
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=THREE.RepeatWrapping;t.wrapT=THREE.RepeatWrapping;t.repeat.set(1,10);t.anisotropy=4;return t;
}

function addEnvironment(){
  const terrain=new THREE.Mesh(new THREE.PlaneGeometry(250,300),new THREE.MeshStandardMaterial({color:'#73776c',roughness:1}));terrain.rotation.x=-Math.PI/2;terrain.position.set(0,-.38,-105);terrain.receiveShadow=true;scene.add(terrain);
  const roadMat=new THREE.MeshStandardMaterial({map:concreteTexture(),roughness:.94});
  const road=new THREE.Mesh(new THREE.PlaneGeometry(10.5,250),roadMat);road.rotation.x=-Math.PI/2;road.position.set(0,-.16,-96);road.receiveShadow=true;road.castShadow=false;scene.add(road);
  for(const x of [-1.92,1.92]){const line=new THREE.Mesh(new THREE.BoxGeometry(.052,.018,250),mats.lane);line.position.set(x,-.143,-96);scene.add(line);}
  // Scuffed road edges, side curbs, and long galvanized guardrails.
  for(const side of [-1,1]){
    const curb=new THREE.Mesh(new THREE.BoxGeometry(.18,.18,250),mat('#6b6c67',.8));curb.position.set(side*5.2,-.04,-96);curb.castShadow=true;scene.add(curb);
    const rail=new THREE.Mesh(new THREE.CylinderGeometry(.075,.075,250,8),mats.rail);rail.rotation.x=Math.PI/2;rail.position.set(side*5.42,.82,-96);rail.castShadow=true;scene.add(rail);
    const postGeo=new THREE.BoxGeometry(.12,.96,.12);const posts=new THREE.InstancedMesh(postGeo,mats.rail,145);const dummy=new THREE.Object3D();
    for(let i=0;i<145;i++){dummy.position.set(side*5.42,.36,13-i*1.74);dummy.updateMatrix();posts.setMatrixAt(i,dummy.matrix);}posts.castShadow=true;scene.add(posts);
  }
  // Distant layered, low-poly mountains.
  for(let i=0;i<15;i++){
    const x=(i-7)*12+rand(-3,3),z=-157-rand(0,10),r=rand(8,17),h=rand(15,32);
    const m=new THREE.Mesh(new THREE.ConeGeometry(r,h,5+Math.floor(rand(0,3))),i%3===0?mats.mountainLit:mats.mountain);m.position.set(x,h*.42,z);m.rotation.y=rand(0,TAU);m.castShadow=true;scene.add(m);
    if(i%2===0){const snow=new THREE.Mesh(new THREE.ConeGeometry(r*.35,h*.27,5),mat('#d8d5c9',1));snow.position.set(x,h*.79,z+.05);snow.rotation.y=m.rotation.y;scene.add(snow);}
  }
  // Instanced pine forest, leaving a clean clearing around the roadway.
  const pineGeo1=new THREE.ConeGeometry(.68,1.8,7),pineGeo2=new THREE.ConeGeometry(.54,1.48,7),pineGeo3=new THREE.ConeGeometry(.39,1.17,7),trunkGeo=new THREE.CylinderGeometry(.1,.17,1,6);
  const treeCount=150;const treeMeshes=[new THREE.InstancedMesh(trunkGeo,mats.trunk,treeCount),new THREE.InstancedMesh(pineGeo1,mats.treeA,treeCount),new THREE.InstancedMesh(pineGeo2,mats.treeB,treeCount),new THREE.InstancedMesh(pineGeo3,mats.treeC,treeCount)];
  treeMeshes.forEach(m=>{m.castShadow=true;m.receiveShadow=true;scene.add(m);});const d=new THREE.Object3D();let seed=13004;const random=()=>{seed=(seed*1103515245+12345)>>>0;return seed/4294967296;};
  for(let i=0;i<treeCount;i++){
    const side=i%2===0?-1:1,x=side*(7.6+random()*27),z=16-random()*192,scale=.65+random()*1.45;
    d.position.set(x,.52*scale,z);d.scale.set(scale,scale,scale);d.rotation.y=random()*TAU;d.updateMatrix();treeMeshes[0].setMatrixAt(i,d.matrix);
    for(let t=1;t<4;t++){const y=(.8+(t-1)*.73)*scale;d.position.set(x,y,z);d.scale.set(scale,scale,scale);d.rotation.y=random()*TAU;d.updateMatrix();treeMeshes[t].setMatrixAt(i,d.matrix);}
  }
  // soft distant clouds in the high sky
  for(let i=0;i<19;i++){const group=new THREE.Group(),x=rand(-68,68),z=-90-rand(0,80),y=rand(23,42);for(let j=0;j<4;j++){const cloud=new THREE.Mesh(new THREE.SphereGeometry(rand(1.4,3.2),9,6),mats.cloud);cloud.position.set(j*1.8,rand(-.5,.5),rand(-.2,.2));cloud.scale.y=.48;group.add(cloud);}group.position.set(x,y,z);scene.add(group);}
}

const textTextureCache=new Map();
function makeTextMap(text,{bg='#1398ec',fg='#fff',stroke='#172735',font=112,transparent=false,cache=true}={}){
  const key=`${text}|${bg}|${fg}|${stroke}|${font}|${transparent}`;if(cache&&textTextureCache.has(key))return textTextureCache.get(key);
  const c=document.createElement('canvas');c.width=512;c.height=192;const g=c.getContext('2d');
  if(!transparent){const grad=g.createLinearGradient(0,0,0,192);grad.addColorStop(0,lighten(bg,.16));grad.addColorStop(1,bg);g.fillStyle=grad;g.beginPath();g.roundRect(7,7,498,178,24);g.fill();g.lineWidth=9;g.strokeStyle='#ffffffa6';g.stroke();g.lineWidth=13;g.strokeStyle='#132431';g.strokeText(text,256,127);g.fillStyle=fg;g.font=`1000 ${font}px system-ui, sans-serif`;g.textAlign='center';g.textBaseline='middle';g.shadowColor='#06111c';g.shadowBlur=5;g.fillText(text,256,102);g.shadowBlur=0;
  }else{g.font=`1000 ${font}px system-ui,sans-serif`;g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';g.lineWidth=24;g.strokeStyle='rgba(18,31,43,.95)';g.strokeText(text,256,105);g.fillStyle=fg;g.shadowColor='#fff';g.shadowBlur=4;g.fillText(text,256,105);}
  const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;if(cache)textTextureCache.set(key,tex);return tex;
}
function lighten(hex,n){const c=new THREE.Color(hex);c.offsetHSL(0,0,n);return '#'+c.getHexString();}
function textSprite(text,options={},w=1.25,h=.47){const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:makeTextMap(text,options),transparent:true,depthWrite:false}));sprite.scale.set(w,h,1);sprite.renderOrder=4;return sprite;}

function gateBoard(label,side,z,large=false,color){
  const group=new THREE.Group();const x=side*LANE_X;const width=large?1.56:1.04,height=large?.76:.5;
  const boardMat=color==='gold'?mats.goldGate:color==='hazard'?mats.dark:mats.blueGate;
  const board=new THREE.Mesh(new THREE.BoxGeometry(width,height,.13),boardMat);board.position.y=large?1.15:.87;board.castShadow=true;group.add(board);
  const labelOptions=color==='gold'?{bg:'#f4a900',fg:'#fffdf4',stroke:'#342817',font:large?95:111}:{bg:color==='hazard'?'#303b42':'#0789de',fg:'#fff',stroke:'#182a37',font:large?98:116};
  const text=textSprite(label,labelOptions,width*.89,height*.76);text.position.set(0,large?1.16:.88,.075);group.add(text);
  const postGeo=new THREE.BoxGeometry(.1,large?1.15:.82,.16);for(const px of [-width/2-.08,width/2+.08]){const p=new THREE.Mesh(postGeo,mats.dark);p.position.set(px,large?.67:.5,0);p.castShadow=true;group.add(p);}
  if(large){for(const yy of [.73,1.57]){const stripe=new THREE.Mesh(new THREE.BoxGeometry(width+.25,.105,.18),mats.hazard);stripe.position.set(0,yy,0);group.add(stripe);}}
  group.position.set(x,0,z);scene.add(group);return group;
}

const gatePairs=[];const GATE_POOL=18;
function createGatePool(){for(let i=0;i<GATE_POOL;i++){const left=gateBoard('+1',-1,-5-i*1.35,false,'blue');const right=gateBoard('+99',1,-5-i*1.35,false,'gold');gatePairs.push({left,right,index:i});}}
const specialGates=[];
function createSpecialGates(){for(let i=0;i<WAVES.length;i++){const wave=WAVES[i];const z=-wave.at+3.6;specialGates.push({wave:i,z,left:gateBoard(wave.final?'×99999':'×99',-1,z,true,'blue'),right:gateBoard(wave.sideGate,1,z,true,'hazard')});}}

function makeCrowdRig(kind,max=MAX_VISUAL){
  const group=new THREE.Group();scene.add(group);const blue=kind==='blue';const bodyMat=blue?mats.blue:mats.red,headMat=blue?mats.blueHead:mats.redHead;
  const bodyGeo=new THREE.SphereGeometry(.23,9,8),headGeo=new THREE.SphereGeometry(.205,9,8),armGeo=new THREE.SphereGeometry(.083,7,6),footGeo=new THREE.SphereGeometry(.085,7,6),eyeGeo=new THREE.SphereGeometry(.031,6,5),shineGeo=new THREE.SphereGeometry(.012,5,4);
  const build=(geo,material)=>{const m=new THREE.InstancedMesh(geo,material,max);m.count=0;m.frustumCulled=false;m.castShadow=false;m.receiveShadow=false;group.add(m);return m;};
  const parts={body:build(bodyGeo,bodyMat),head:build(headGeo,headMat),armL:build(armGeo,bodyMat),armR:build(armGeo,bodyMat),footL:build(footGeo,mats.dark),footR:build(footGeo,mats.dark),eye:build(eyeGeo,mats.eye),shine:build(shineGeo,mats.white)};
  const obj=new THREE.Object3D();
  function set(count,x,z,columns=10,spread=1){const n=Math.min(max,Math.max(0,Math.floor(count)));Object.values(parts).forEach(m=>{m.count=n;});
    for(let i=0;i<n;i++){
      const row=Math.floor(i/columns),col=i%columns;const rowCount=Math.min(columns,n-row*columns);const cx=(col-(rowCount-1)/2)*.39*spread;const px=x+cx;const pz=z-row*.43;const bob=Math.sin(state.time*8+i*1.73)*.025;
      const place=(mesh,xx,yy,zz,sx,sy,sz,rot=0)=>{obj.position.set(xx,yy,zz);obj.scale.set(sx,sy,sz);obj.rotation.set(0,0,rot);obj.updateMatrix();mesh.setMatrixAt(i,obj.matrix);};
      place(parts.body,px,.29+bob,pz,.21,.27,.18,Math.sin(state.time*6+i)*.06);
      place(parts.head,px,.64+bob,pz,.19,.19,.18,0);
      place(parts.armL,px-.20,.37+bob,pz,.073,.16,.075,-.24);
      place(parts.armR,px+.20,.37+bob,pz,.073,.16,.075,.24);
      const stride=Math.sin(state.time*9+i*1.8)*.035;place(parts.footL,px-.09,.105,pz+.035+stride,.067,.075,.12,0);
      place(parts.footR,px+.09,.105,pz+.035-stride,.067,.075,.12,0);
      const faceZ=pz+(blue?-.159:.159);place(parts.eye,px-.067,.675+bob,faceZ,.027,.033,.018,0);place(parts.shine,px-.074,.686+bob,faceZ+(blue?-.019:.019),.009,.01,.008,0);
    }
    for(const m of Object.values(parts))m.instanceMatrix.needsUpdate=true;
  }
  group.userData.set=set;return group;
}
const playerCrowd=makeCrowdRig('blue',MAX_VISUAL);
const enemyCrowds=WAVES.map(()=>makeCrowdRig('red',MAX_VISUAL));

function starGeometry(){const shape=new THREE.Shape();for(let i=0;i<10;i++){const a=i*Math.PI/5-Math.PI/2,r=i%2===0?.27:.12,x=Math.cos(a)*r,y=Math.sin(a)*r;if(i===0)shape.moveTo(x,y);else shape.lineTo(x,y);}shape.closePath();return new THREE.ShapeGeometry(shape);}
function buildBoss(wave,index){
  const root=new THREE.Group();const scale=wave.giant;const yellow=mats.yellow;const sphere=new THREE.SphereGeometry(1,16,12);
  function ball(material,pos,size){const m=new THREE.Mesh(sphere,material);m.position.set(...pos);m.scale.set(...size);m.castShadow=true;m.receiveShadow=true;root.add(m);return m;}
  ball(yellow,[0,1.12,0],[.86,1.02,.61]);ball(mats.yellowLight,[0,2.13,.02],[.58,.56,.5]);
  for(const side of [-1,1]){
    const arm=ball(yellow,[side*1.02,1.28,.02],[.36,.73,.38]);arm.rotation.z=-side*.28;
    const band=ball(mats.redBand,[side*1.22,.98,.035],[.37,.24,.4]);band.rotation.z=-side*.28;
    const leg=ball(yellow,[side*.42,.32,0],[.35,.39,.38]);
    ball(mats.white,[side*.22,2.16,.452],[.095,.13,.045]);ball(mats.eye,[side*.22,2.14,.493],[.041,.07,.025]);
  }
  ball(mats.redBand,[0,2.27,.49],[.18,.18,.1]);
  ball(mats.redBand,[0,1.91,.535],[.16,.075,.055]);
  const crest=new THREE.Mesh(starGeometry(),mats.redBand);crest.position.set(0,2.42,.5);root.add(crest);
  // Oversized fists and crimson wristbands create a toy-monster silhouette without borrowed game models.
  for(const side of [-1,1]){const fist=ball(yellow,[side*1.33,.76,.07],[.36,.3,.36]);fist.rotation.z=side*.2;}
  root.scale.setScalar(scale);scene.add(root);
  const barGroup=new THREE.Group();
  const back=new THREE.Mesh(new THREE.PlaneGeometry(2.28,.26),new THREE.MeshBasicMaterial({color:'#17191d',side:THREE.DoubleSide}));back.position.y=3.25;barGroup.add(back);
  const fill=new THREE.Mesh(new THREE.PlaneGeometry(2.16,.15),new THREE.MeshBasicMaterial({color:'#ff342d',side:THREE.DoubleSide}));fill.position.set(-.055,3.25,.009);barGroup.add(fill);
  const count=textSprite(String(wave.hp),{transparent:true,fg:'#fff',stroke:'#101821',font:111},1.15,.45);count.position.set(0,3.59,.03);barGroup.add(count);root.add(barGroup);
  root.userData={fill,count,defaultHp:wave.hp,at:wave.at,index,lastHp:-1,lastLabelAt:-1};return root;
}
const bossMeshes=WAVES.map(buildBoss);

// Player's glowing rune platform; this is the source pad shown below the moving mob stream.
const pad=new THREE.Group();scene.add(pad);
const ringMat=new THREE.MeshStandardMaterial({color:'#ffdf59',emissive:'#c97f09',emissiveIntensity:1.5,metalness:.45,roughness:.28,side:THREE.DoubleSide});
for(const [r,t] of [[1.12,.055],[.83,.026]]){const ring=new THREE.Mesh(new THREE.TorusGeometry(r,t,8,64),ringMat);ring.rotation.x=Math.PI/2;ring.position.y=.075;pad.add(ring);}
const padDisk=new THREE.Mesh(new THREE.CircleGeometry(1.04,48),new THREE.MeshBasicMaterial({color:'#f7c73d',transparent:true,opacity:.1,side:THREE.DoubleSide,depthWrite:false}));padDisk.rotation.x=-Math.PI/2;padDisk.position.y=.045;pad.add(padDisk);
for(let i=0;i<12;i++){const rune=new THREE.Mesh(new THREE.SphereGeometry(.047,6,5),new THREE.MeshBasicMaterial({color:i%2?'#fff2a4':'#ffca3a',toneMapped:false}));const a=i/12*TAU;rune.position.set(Math.cos(a)*.94,.092,Math.sin(a)*.94);pad.add(rune);}
const padLight=new THREE.PointLight('#ffcf55',1.1,5);padLight.position.y=.5;pad.add(padLight);

addEnvironment();createGatePool();createSpecialGates();

const introBarrier=new THREE.Group();
const barrierFace=new THREE.Mesh(new THREE.BoxGeometry(3.35,1.26,.24),mats.dark);barrierFace.position.y=1.05;barrierFace.castShadow=true;introBarrier.add(barrierFace);
const barrierLabel=textSprite('3',{transparent:true,fg:'#fff',stroke:'#101820',font:150},1.58,1.18);barrierLabel.position.set(0,1.05,.145);introBarrier.add(barrierLabel);
for(const y of [.39,1.7]){const beam=new THREE.Mesh(new THREE.BoxGeometry(3.62,.16,.31),mats.hazard);beam.position.set(0,y,0);beam.castShadow=true;introBarrier.add(beam);}
for(const x of [-1.82,1.82]){const post=new THREE.Mesh(new THREE.CylinderGeometry(.18,.22,1.75,10),mats.rail);post.position.set(x,.86,0);post.castShadow=true;introBarrier.add(post);const collar=new THREE.Mesh(new THREE.CylinderGeometry(.23,.23,.18,10),mats.stripe);collar.position.set(x,.48,.01);introBarrier.add(collar);}
introBarrier.position.set(0,0,4.1);scene.add(introBarrier);introBarrier.userData.label=barrierLabel;

const particleLimit=560;
const particlePositions=new Float32Array(particleLimit*3);
const particleColors=new Float32Array(particleLimit*3);
const particleGeometry=new THREE.BufferGeometry();
particleGeometry.setAttribute('position',new THREE.BufferAttribute(particlePositions,3).setUsage(THREE.DynamicDrawUsage));
particleGeometry.setAttribute('color',new THREE.BufferAttribute(particleColors,3).setUsage(THREE.DynamicDrawUsage));
particleGeometry.setDrawRange(0,0);
const particleCloud=new THREE.Points(particleGeometry,new THREE.PointsMaterial({size:.15,transparent:true,opacity:.9,vertexColors:true,depthWrite:false,blending:THREE.AdditiveBlending,sizeAttenuation:true}));
particleCloud.frustumCulled=false;scene.add(particleCloud);
function burst(x,y,z,color,count=18){const tint=new THREE.Color(color);for(let i=0;i<count;i++){if(state.particles.length>=particleLimit)state.particles.shift();const a=Math.random()*TAU,s=rand(1.1,5.2);state.particles.push({x:x+rand(-.3,.3),y:y+rand(-.15,.4),z:z+rand(-.3,.3),vx:Math.cos(a)*s,vz:Math.sin(a)*s,vy:rand(1,4.7),life:rand(.28,.85),max:.85,color:tint.clone()});}}
function updateParticles(dt){for(let i=state.particles.length-1;i>=0;i--){const p=state.particles[i];p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.vy-=7.5*dt;p.life-=dt;if(p.life<=0)state.particles.splice(i,1);}const positions=particleGeometry.attributes.position,arrayColors=particleGeometry.attributes.color;for(let i=0;i<state.particles.length;i++){const p=state.particles[i],fade=THREE.MathUtils.clamp(p.life/p.max,0,1);positions.setXYZ(i,p.x,p.y,p.z);arrayColors.setXYZ(i,p.color.r*fade,p.color.g*fade,p.color.b*fade);}positions.needsUpdate=true;arrayColors.needsUpdate=true;particleGeometry.setDrawRange(0,state.particles.length);}

let resizeObserver;
function resize(){const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return;renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));renderer.setSize(rect.width,rect.height,false);camera.aspect=rect.width/rect.height;camera.fov=rect.width<500?36:39;camera.updateProjectionMatrix();}
window.addEventListener('resize',resize,{passive:true});if('ResizeObserver' in window){resizeObserver=new ResizeObserver(resize);resizeObserver.observe(canvas);}resize();

function updateLabelSprite(sprite,text,options={}){const old=sprite.material.map;sprite.material.map=makeTextMap(text,{...options,cache:false});sprite.material.needsUpdate=true;old?.dispose();}
function fmt(value){return Math.floor(value).toLocaleString('en-US');}
function showToast(text){ui.toast.textContent=text;ui.toast.classList.add('show');clearTimeout(state.messageTimer);state.messageTimer=setTimeout(()=>ui.toast.classList.remove('show'),950);}
function initSound(){if(state.soundReady)return;state.soundReady=true;try{state.audio=new(window.AudioContext||window.webkitAudioContext)();}catch{}}
function chirp(freq=520,dur=.09,type='sine',gain=.03){if(!state.audio)return;const o=state.audio.createOscillator(),g=state.audio.createGain();o.type=type;o.frequency.setValueAtTime(freq,state.audio.currentTime);g.gain.setValueAtTime(gain,state.audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,state.audio.currentTime+dur);o.connect(g);g.connect(state.audio.destination);o.start();o.stop(state.audio.currentTime+dur);}
function updateHud(){
  ui.crew.textContent=fmt(state.crew);ui.wave.textContent=String(Math.min(state.wave+1,WAVES.length)).padStart(2,'0');
  const progress=Math.min(1,state.distance/85);ui.waveFill.style.width=`${progress*100}%`;
  const current=WAVES[state.wave];const active=current&&state.distance>=current.at-5&&state.bossHp>0;
  ui.bossHud.classList.toggle('hidden',!active);
  if(current){ui.bossCount.textContent=fmt(state.bossHp);ui.bossFill.style.width=`${Math.max(0,state.bossHp/current.hp)*100}%`;}
  ui.dist.textContent=active?'BOSS IN YOUR LANE':(current&&state.distance<current.at-5)?'CHAIN THE GATES':'NEXT MOB INCOMING';
}
function newRun(){
  initSound();state.mode='countdown';state.time=0;state.distance=0;state.x=.12;state.targetX=.12;state.crew=STARTING_CREW;state.crewWear=0;state.wave=0;state.bossHp=WAVES[0].hp;state.gateNumber=0;state.specialPassed.clear();state.countdown=3;state.countdownTimer=.85;state.shake=0;state.particles=[];introBarrier.visible=true;updateLabelSprite(introBarrier.userData.label,'3',{transparent:true,fg:'#fff',stroke:'#101820',font:150});
  ui.start.classList.add('hidden');ui.pause.classList.add('hidden');ui.result.classList.add('hidden');ui.hint.classList.add('visible');ui.runHint.classList.add('visible');ui.countdown.classList.remove('hidden');ui.countdown.textContent='3';ui.waveFill.style.width='0%';state.lastFrame=performance.now();
}
function pause(){if(state.mode==='playing'){state.mode='paused';ui.pause.classList.remove('hidden');ui.runHint.classList.remove('visible');}}
function resume(){if(state.mode==='paused'){initSound();state.mode='playing';ui.pause.classList.add('hidden');ui.runHint.classList.add('visible');state.lastFrame=performance.now();}}
function endRun(win){state.mode='result';introBarrier.visible=false;ui.hint.classList.remove('visible');ui.runHint.classList.remove('visible');ui.countdown.classList.add('hidden');ui.result.classList.remove('hidden');ui.resultKicker.textContent=win?'FINAL BOSS DOWN':'RUN ENDED';ui.resultTitle.textContent=win?'MOB WINS!':'MOB WIPED';ui.resultCopy.textContent=win?'You chained the big gates and crushed the whole horde.':'The horde overwhelmed your crew. Pick the +99 lane and try again.';ui.medal.textContent=win?'✦':'↻';ui.resultCrew.textContent=fmt(state.crew);ui.resultBosses.textContent=`${win?WAVES.length:state.wave}/${WAVES.length}`;if(win){state.shake=8;chirp(760,.4,'triangle',.06);if(navigator.vibrate)navigator.vibrate([25,50,25]);}else{chirp(145,.45,'sawtooth',.04);if(navigator.vibrate)navigator.vibrate(60);}}
function resolveGate(){
  const bestLane=state.x<-.5;let amount;
  state.crew=sideGateResult(state.crew,bestLane?'left':'right');amount=bestLane?'+1':'+99';state.shake=Math.max(state.shake,.8);
  const gateIndex=state.gateNumber+1;if(gateIndex%2===0){showToast(`${amount}  CREW ${fmt(state.crew)}`);chirp(bestLane?660:820,.075,'triangle',.026);}
  burst(state.x,.45,-state.distance-1,bestLane?'#ffd84c':'#48d8ff',bestLane?10:25);
  if(navigator.vibrate&&gateIndex%3===0)navigator.vibrate(9);
}
function resolveBigGate(index){
  if(state.specialPassed.has(index))return;state.specialPassed.add(index);const wave=WAVES[index],left=state.x<0;
  state.crew=bossGateResult(state.crew,left?'left':'right',index);
  if(left){showToast(wave.final?'×99,999  MEGA MOB!':'×99  MASSIVE MOB!');}
  else{showToast(`+${wave.sideGate}  CREW ${fmt(state.crew)}`);}state.shake=4;burst(state.x,.6,-state.distance-2,left?'#8deeff':'#ffd84c',90);chirp(left?980:740,.24,'sawtooth',.055);if(navigator.vibrate)navigator.vibrate([20,35,20]);
}
function bossDamage(dt){
  const spec=WAVES[state.wave];if(!spec||state.distance<spec.at-1.8)return;
  const damageRate=bossDamageRate(state.crew);
  state.bossHp=Math.max(0,state.bossHp-damageRate*dt);
  state.crewWear+=damageRate*.018*dt;const burn=Math.floor(state.crewWear);if(burn>0){state.crew=Math.max(0,state.crew-burn);state.crewWear-=burn;}
  state.bossMoveX+=(clamp(state.x,-1.6,1.6)-state.bossMoveX)*Math.min(1,dt*1.25);
  if(Math.random()<dt*5){state.shake=Math.max(state.shake,.4);burst(state.bossMoveX,1.5,-spec.at+.2,'#bbf7ff',5);}
  if(state.bossHp<=0){
    const defeated=state.wave;burst(state.bossMoveX,1.7,-WAVES[defeated].at,'#ffe45a',130);state.wave++;state.shake=7;chirp(610,.19,'triangle',.06);setTimeout(()=>chirp(910,.2,'triangle',.045),120);showToast('BOSS DOWN! NEXT HORDE');if(navigator.vibrate)navigator.vibrate([25,25,60]);
    if(state.wave>=WAVES.length){endRun(true);return;}
    state.bossHp=WAVES[state.wave].hp;
  }
  if(state.crew<=0){endRun(false);}
}
function tick(dt){
  state.time+=dt;updateParticles(dt);
  if(state.mode==='countdown'){
    state.countdownTimer-=dt;
    if(state.countdownTimer<=0){state.countdown--;state.countdownTimer=.8;if(state.countdown>0){ui.countdown.textContent=String(state.countdown);updateLabelSprite(introBarrier.userData.label,String(state.countdown),{transparent:true,fg:'#fff',stroke:'#101820',font:150});}else{ui.countdown.textContent='GO!';updateLabelSprite(introBarrier.userData.label,'GO',{transparent:true,fg:'#fff',stroke:'#101820',font:112});chirp(720,.12,'triangle',.055);setTimeout(()=>{ui.countdown.classList.add('hidden');introBarrier.visible=false;},420);state.mode='playing';state.countdown=0;}}
    return;
  }
  if(state.mode!=='playing')return;
  const approachingBoss=WAVES[state.wave]&&state.distance>=WAVES[state.wave].at-1.8&&state.bossHp>0;const speed=approachingBoss ? 0.05 : 1.78;state.distance+=speed*dt;state.x+=(state.targetX-state.x)*Math.min(1,dt*6);
  while(state.distance>=GATE_HEADSTART+state.gateNumber*GATE_STEP){resolveGate();state.gateNumber++;}
  for(let i=0;i<WAVES.length;i++){if(state.distance>=WAVES[i].at-3.6)resolveBigGate(i);}
  bossDamage(dt);state.shake=Math.max(0,state.shake-dt*8);updateHud();
}

function updateWorld(){
  const playerZ=-state.distance;const camX=state.x*.12;const liveBoss=WAVES[state.wave]&&state.distance>=WAVES[state.wave].at-6;
  camera.position.x+=(camX-camera.position.x)*.05+(state.shake>0?(Math.random()-.5)*state.shake*.018:0);
  camera.position.y+=( (liveBoss?14.2:17.5)-camera.position.y)*.045;
  camera.position.z=playerZ+18;
  const target=new THREE.Vector3(state.x*.08,0,playerZ-(liveBoss?6.5:10));camera.lookAt(target);
  const wantedFov=liveBoss?33:37;if(Math.abs(camera.fov-wantedFov)>.05){camera.fov+=(wantedFov-camera.fov)*.055;camera.updateProjectionMatrix();}
  pad.position.set(state.x,0,playerZ+2.15);pad.rotation.y=state.time*.22;introBarrier.position.set(0,0,playerZ+4.1);
  // Keep both long bonus lanes visibly flowing past the player as the camera advances.
  gatePairs.forEach((pair,i)=>{const gateIndex=state.gateNumber+i;const z=-(GATE_HEADSTART+gateIndex*GATE_STEP);pair.left.position.z=z;pair.right.position.z=z;});
  specialGates.forEach(item=>{item.left.position.z=-WAVES[item.wave].at+3.6;item.right.position.z=-WAVES[item.wave].at+3.6;});
  const teamCenter=playerZ-.6;playerCrowd.userData.set(state.crew,state.x,teamCenter,10,1);
  WAVES.forEach((wave,i)=>{
    const boss=bossMeshes[i],bossZ=-wave.at;const visible=state.wave===i||state.distance<wave.at-9;
    boss.visible=visible;enemyCrowds[i].visible=visible;
    const laneX=i===1?-.55:i===2?.35:0;
    const focus=state.wave===i?state.bossMoveX*.55:laneX;
    boss.position.set(focus,Math.sin(state.time*2+i)*.06,bossZ);boss.rotation.z=state.wave===i?Math.sin(state.time*3)*.025:0;
    enemyCrowds[i].position.set(0,0,0);
    if(visible)enemyCrowds[i].userData.set(wave.army,focus,bossZ-2.15,11,1.12);
    const hp=state.wave===i?state.bossHp:wave.hp;const ratio=THREE.MathUtils.clamp(hp/wave.hp,0,1);
    boss.userData.fill.scale.x=Math.max(.001,ratio);boss.userData.fill.position.x=-1.08*(1-ratio);boss.userData.fill.visible=visible;
    boss.userData.count.visible=visible;if(Math.floor(hp)!==boss.userData.lastHp&&state.time-(boss.userData.lastLabelAt||-1)>.16){updateLabelSprite(boss.userData.count,fmt(hp),{transparent:true,fg:'#fff',stroke:'#101821',font:112});boss.userData.lastHp=Math.floor(hp);boss.userData.lastLabelAt=state.time;}
  });
  ui.crew.textContent=fmt(state.crew);ui.wave.textContent=String(Math.min(state.wave+1,WAVES.length)).padStart(2,'0');
}

const pointer={down:false,id:null,startX:0};
function handlePointer(e){const rect=canvas.getBoundingClientRect();const nx=clamp((e.clientX-rect.left)/rect.width,0,1);state.targetX=(nx-.5)*7.0;}
canvas.addEventListener('pointerdown',e=>{if(!['playing','countdown'].includes(state.mode))return;pointer.down=true;pointer.id=e.pointerId;pointer.startX=e.clientX;canvas.setPointerCapture?.(e.pointerId);handlePointer(e);});
canvas.addEventListener('pointermove',e=>{if(pointer.down||e.pointerType==='mouse'&&e.buttons)handlePointer(e);});
canvas.addEventListener('pointerup',()=>{pointer.down=false;pointer.id=null;});canvas.addEventListener('pointercancel',()=>{pointer.down=false;pointer.id=null;});
ui.startButton.addEventListener('click',newRun);ui.pauseButton.addEventListener('click',pause);ui.resume.addEventListener('click',resume);ui.restart.addEventListener('click',newRun);ui.again.addEventListener('click',newRun);
window.addEventListener('keydown',e=>{if(e.key==='Escape'||e.key==='p'){state.mode==='playing'?pause():state.mode==='paused'?resume():null;}if(e.key==='ArrowLeft')state.targetX=Math.max(-3.4,state.targetX-.65);if(e.key==='ArrowRight')state.targetX=Math.min(3.4,state.targetX+.65);if(e.code==='Space'&&state.mode==='home')newRun();});

function frame(now){const dt=Math.min(.04,Math.max(0,(now-state.lastFrame)/1000));state.lastFrame=now;tick(dt);updateWorld();renderer.render(scene,camera);requestAnimationFrame(frame);}
state.lastFrame=performance.now();requestAnimationFrame(frame);
