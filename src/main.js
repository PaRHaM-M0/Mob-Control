import './style.css';
import { applyGate, combatInterval, stageEnemies, stageReward, stageSpeed, startCrew, stageGateChoices, shotStrength } from './rules.js';

const canvas = document.querySelector('#game');
const ctx = canvas.getContext('2d', { alpha: false });
const shell = document.querySelector('#game-shell');
const ui = {
  home: document.querySelector('#home-screen'), pause: document.querySelector('#pause-screen'), result: document.querySelector('#result-screen'),
  play: document.querySelector('#play-button'), pauseButton: document.querySelector('#pause-button'), resume: document.querySelector('#resume-button'), restart: document.querySelector('#restart-button'), next: document.querySelector('#next-button'),
  hud: document.querySelector('#game-hud'), hint: document.querySelector('#bottom-hint'), stage: document.querySelector('#stage-label'), objective: document.querySelector('#objective-label'), progress: document.querySelector('#progress-count'), fill: document.querySelector('#progress-fill'), crowd: document.querySelector('#crowd-count'), coins: document.querySelector('#coin-count'), toast: document.querySelector('#toast'), resultTitle: document.querySelector('#result-title'), resultCopy: document.querySelector('#result-copy'), resultTag: document.querySelector('#result-tag'), resultIcon: document.querySelector('#result-icon'), resultCrowd: document.querySelector('#result-crowd'), resultReward: document.querySelector('#result-reward')
};
const MAX_STAGE = 10;
const saved = readSave();
const state = {
  mode: 'home', stage: 1, coins: saved.coins, best: saved.best, crew: 0, x: .5, firing: false, spawnTimer: 0,
  progress: 0, gates: [], gateHit: new Set(), enemiesLeft: 0, enemiesTotal: 0, time: 0, particles: [], floating: [], shake: 0,
  last: 0, elapsed: 0, intro: 0, resultWin: false, waveSeed: 0
};
let width = 0, height = 0, dpr = 1, toastTimer = 0, audio = null;
const palette = { lime:'#c5ff65', mint:'#77e8b4', cyan:'#67dddc', ink:'#10212a', navy:'#0a1720', coral:'#ff756f', gold:'#ffe27a' };
const clamp = (n,a,b)=>Math.max(a,Math.min(b,n));
const rand = (a,b)=>a+Math.random()*(b-a);

function readSave(){ try { return { coins: Number(localStorage.getItem('mobrush.coins'))||0, best: Number(localStorage.getItem('mobrush.best'))||1 }; } catch { return {coins:0,best:1}; } }
function save(){ try { localStorage.setItem('mobrush.coins', String(state.coins)); localStorage.setItem('mobrush.best', String(state.best)); } catch {} }
function resize(){
  const rect=shell.getBoundingClientRect(); width=rect.width; height=rect.height; dpr=Math.min(window.devicePixelRatio||1,2);
  canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);canvas.style.width=`${width}px`;canvas.style.height=`${height}px`;
  ctx.setTransform(dpr,0,0,dpr,0,0);
}
window.addEventListener('resize',resize,{passive:true}); resize();
function initAudio(){ if(!audio){ try{audio=new (window.AudioContext||window.webkitAudioContext)();}catch{} } if(audio?.state==='suspended') audio.resume(); }
function beep(freq=440,duration=.07,type='sine',gain=.035){
  if(!audio) return; const osc=audio.createOscillator(), vol=audio.createGain(); osc.type=type; osc.frequency.setValueAtTime(freq,audio.currentTime); vol.gain.setValueAtTime(gain,audio.currentTime); vol.gain.exponentialRampToValueAtTime(.001,audio.currentTime+duration); osc.connect(vol);vol.connect(audio.destination);osc.start();osc.stop(audio.currentTime+duration);
}
function showToast(text){ui.toast.textContent=text;ui.toast.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>ui.toast.classList.remove('show'),1050);}
function setMode(mode){state.mode=mode;ui.home.classList.toggle('hidden',mode!=='home');ui.pause.classList.toggle('hidden',mode!=='paused');ui.result.classList.toggle('hidden',mode!=='result');ui.pauseButton.style.visibility=['playing','paused'].includes(mode)?'visible':'hidden';ui.hud.style.opacity=mode==='home'?'0':'1';ui.hint.style.opacity=mode==='playing'?'1':'0';}
function makeGates(stage){
  return stageGateChoices(stage).map(([left,right],i)=>({z:i===0?.43:.7,left,right,triggered:false}));
}
function startStage(stage=state.stage){
  initAudio(); state.stage=clamp(stage,1,MAX_STAGE);state.crew=startCrew(state.stage);state.x=.5;state.firing=false;state.spawnTimer=0;state.progress=0;state.gates=makeGates(state.stage);state.gateHit.clear();state.enemiesTotal=stageEnemies(state.stage);state.enemiesLeft=state.enemiesTotal;state.time=0;state.particles=[];state.floating=[];state.shake=0;state.intro=.65;
  ui.stage.innerHTML=`${String(state.stage).padStart(2,'0')} <i>/ ${String(MAX_STAGE).padStart(2,'0')}</i>`;setMode('playing');updateHud();beep(520,.12,'triangle',.05);
}
function pause(){if(state.mode==='playing'){state.firing=false;setMode('paused');}}
function resume(){initAudio();setMode('playing');state.last=performance.now();}
function restart(){startStage(state.stage);}
function updateHud(){
  ui.crowd.textContent=String(state.crew);ui.coins.textContent=String(state.coins).padStart(3,'0');
  const pct=clamp(state.progress/.96*100,0,100);ui.fill.style.width=`${pct}%`;
  if(state.progress<.4){ui.objective.textContent='BUILD YOUR CROWD';ui.progress.textContent=`${state.crew} IN YOUR CREW`;}
  else if(state.progress<.95){ui.objective.textContent='CHOOSE YOUR GATES';ui.progress.textContent=`${Math.max(0,state.enemiesLeft)} RIVALS LEFT`;}
  else{ui.objective.textContent='BREAK THE LINE';ui.progress.textContent=`${Math.max(0,state.enemiesLeft)} RIVALS LEFT`;}
}
function startRun(){state.stage=1;startStage(1);}
function finish(win){
  state.firing=false;state.resultWin=win;const reward=stageReward(state.stage,win,state.crew);state.coins+=reward;
  if(win)state.best=Math.max(state.best,state.stage+1);save();
  ui.resultTitle.textContent=win?(state.stage===MAX_STAGE?'CAMPAIGN CLEARED!':'CROWD CONTROL.'):'CREW WIPED OUT';
  ui.resultCopy.textContent=win?(state.stage===MAX_STAGE?'Ten stages. One unstoppable crowd. You did it.':'That gate combo was beautiful. Ready for a tougher line?'):'The rival line held this time. Try a better gate route.';
  ui.resultTag.innerHTML=`<span></span> ${win?'STAGE CLEAR':'RUN OVER'}`;ui.resultIcon.textContent=win?'✦':'↻';ui.resultCrowd.textContent=state.crew;ui.resultReward.textContent=`+${reward}`;
  ui.next.innerHTML=state.stage===MAX_STAGE?'RUN AGAIN <span>↻</span>':'NEXT STAGE <span>→</span>';setMode('result');beep(win?680:190,.3,win?'triangle':'sawtooth',.055);if(navigator.vibrate)navigator.vibrate(win?[20,40,20]:[70]);
}
function spawnParticle(x,y,color,count=8,speed=100){for(let i=0;i<count;i++){const a=rand(0,Math.PI*2),s=rand(speed*.35,speed);state.particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:rand(.35,.8),max:.8,r:rand(1.5,4),color});}}
function floatText(text,x,y,color=palette.lime){state.floating.push({text,x,y,life:.85,color});}
function changeCrew(delta,x,y,label){const old=state.crew;state.crew=clamp(Math.floor(state.crew+delta),0,9999);const actual=state.crew-old;spawnParticle(x,y,actual>=0?palette.lime:palette.coral,actual>0?12:7,120);floatText(label||`${actual>=0?'+':''}${actual}`,x,y-16,actual>=0?palette.lime:palette.coral);if(actual>0)beep(580+Math.min(300,actual*4),.12,'triangle',.035);else beep(165,.1,'square',.025);updateHud();}
function crossGate(gate,index){
  const chosen=state.x<.5?gate.left:gate.right;const before=state.crew;let after=clamp(applyGate(before,chosen),0,9999);state.crew=after;state.gateHit.add(index);const px=width*(state.x<.5?.28:.72),py=gateY(gate.z);spawnParticle(px,py,chosen.value>0?palette.lime:palette.coral,24,165);floatText(chosen.label,px,py-15,chosen.value>0?palette.lime:palette.coral);state.shake=5;beep(chosen.value>0?760:210,.17,chosen.value>0?'triangle':'square',.05);if(navigator.vibrate)navigator.vibrate(chosen.value>0?18:35);showToast(`${chosen.value>0?'GREAT PICK':'OUCH'}  ${before} → ${after}`);updateHud();
  if(after===0){finish(false);}
}
function update(dt){if(state.mode!=='playing')return;state.elapsed+=dt;state.time+=dt;if(state.intro>0)state.intro-=dt;
  if(state.firing){state.spawnTimer-=dt;if(state.spawnTimer<=0){state.spawnTimer=.22;const max=260;if(state.crew<max){state.crew++;if(state.crew%4===0)beep(480+state.crew%9*25,.045,'triangle',.016);}else if(state.crew===max)showToast('MAX CREW');}}
  state.progress+=dt*stageSpeed(state.stage);
  state.gates.forEach((gate,i)=>{if(!state.gateHit.has(i)&&state.progress>=gate.z)crossGate(gate,i);});
  if(state.progress>=.96){state.progress=.96;const tick=combatInterval(state.stage);const kills=Math.min(state.enemiesLeft,shotStrength(state.crew));state.enemiesLeft-=kills;state.crew=Math.max(0,state.crew-kills);state.progress=.96+(state.time%2)*.008;state.shake=Math.max(state.shake,2);if(kills){spawnParticle(width*.5+rand(-60,60),height*.27,palette.coral,4,90);if(state.time%tick<dt)beep(115,.06,'square',.03);}if(state.enemiesLeft<=0){finish(true);}else if(state.crew<=0){finish(false);}}
  for(let i=state.particles.length-1;i>=0;i--){const p=state.particles[i];p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=90*dt;p.life-=dt;if(p.life<=0)state.particles.splice(i,1);}
  for(let i=state.floating.length-1;i>=0;i--){const f=state.floating[i];f.y-=25*dt;f.life-=dt;if(f.life<=0)state.floating.splice(i,1);}
  state.shake=Math.max(0,state.shake-dt*16);updateHud();
}
function rr(x,y,w,h,r){ctx.beginPath();ctx.roundRect(x,y,w,h,r);}
function gradient(y1,y2,c1,c2){const g=ctx.createLinearGradient(0,y1,0,y2);g.addColorStop(0,c1);g.addColorStop(1,c2);return g;}
function gateY(z){return height*(.26+z*.47);}
function drawBackground(){
  const sky=ctx.createLinearGradient(0,0,0,height);sky.addColorStop(0,'#0a1823');sky.addColorStop(.4,'#183944');sky.addColorStop(.7,'#385c57');sky.addColorStop(1,'#182b2e');ctx.fillStyle=sky;ctx.fillRect(0,0,width,height);
  const hx=width*.5,hy=height*.28;let glow=ctx.createRadialGradient(hx,hy,5,hx,hy,width*.6);glow.addColorStop(0,'#b7dd9424');glow.addColorStop(1,'#76be9b00');ctx.fillStyle=glow;ctx.fillRect(0,0,width,height*.65);
  // atmospheric ridges
  ctx.fillStyle='#0d292d';ctx.beginPath();ctx.moveTo(0,height*.36);for(let x=0;x<=width+20;x+=20)ctx.lineTo(x,height*(.31+Math.sin(x*.022+1)*.035+Math.sin(x*.061)*.012));ctx.lineTo(width,height*.48);ctx.lineTo(0,height*.48);ctx.closePath();ctx.fill();
  ctx.fillStyle='#173b3a';ctx.beginPath();ctx.moveTo(0,height*.4);for(let x=0;x<=width+16;x+=16)ctx.lineTo(x,height*(.37+Math.sin(x*.03+2)*.045+Math.sin(x*.077)*.01));ctx.lineTo(width,height*.52);ctx.lineTo(0,height*.52);ctx.closePath();ctx.fill();
  const horizon=height*.28,bottom=height*.96;ctx.fillStyle=gradient(horizon,bottom,'#496457','#162b31');ctx.beginPath();ctx.moveTo(width*.44,horizon);ctx.lineTo(width*.56,horizon);ctx.lineTo(width*1.28,bottom);ctx.lineTo(-width*.28,bottom);ctx.closePath();ctx.fill();
  // track rim and lane markings
  ctx.strokeStyle='#d0f2c226';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(width*.44,horizon);ctx.lineTo(-width*.28,bottom);ctx.moveTo(width*.56,horizon);ctx.lineTo(width*1.28,bottom);ctx.stroke();
  for(let i=1;i<6;i++){let t=i/6,y=horizon+(bottom-horizon)*t;let half=(.06+.72*t)*width;ctx.fillStyle=`rgba(220,255,196,${.022+t*.018})`;ctx.fillRect(width*.5-half,y,width*2*half,.8+t*1.4);}
  // side hazard rails
  ctx.lineWidth=3;ctx.strokeStyle='#9fdf814b';ctx.beginPath();ctx.moveTo(width*.44,horizon);ctx.lineTo(-width*.28,bottom);ctx.moveTo(width*.56,horizon);ctx.lineTo(width*1.28,bottom);ctx.stroke();
  for(let i=0;i<9;i++){const t=((i/9+state.elapsed*.12)%1);const y=horizon+(bottom-horizon)*t;const half=(.06+.72*t)*width;ctx.fillStyle='#d2fa9775';ctx.fillRect(width*.5-half,y,3+t*2,2+t*2);ctx.fillRect(width*.5+half-2,y,3+t*2,2+t*2);}
}
function drawGate(gate,index){
  const y=gateY(gate.z),depth=.34+gate.z*.88,half=width*(.11+gate.z*.27),x=width*.5;
  // gate posts
  const postW=clamp(4*depth,5,13),postH=clamp(26*depth,28,49);
  for(const side of [-1,1]){const px=x+side*half;ctx.save();ctx.shadowBlur=14;ctx.shadowColor=side===-1?palette.lime:palette.cyan;ctx.fillStyle=side===-1?'#a9f15b':'#52d3d0';rr(px-postW/2,y-postH,postW,postH,postW/2);ctx.fill();ctx.fillStyle='#efffd0';ctx.beginPath();ctx.arc(px,y-postH,postW*.55,0,Math.PI*2);ctx.fill();ctx.restore();}
  const cardW=clamp(76*depth,78,118),cardH=clamp(35*depth,39,51),cy=y-postH-10;
  [gate.left,gate.right].forEach((choice,i)=>{const side=i===0?-1:1,cx=x+side*half*.57,good=choice.value>=0;ctx.save();ctx.shadowColor=good?'#a2ff4b55':'#ff706655';ctx.shadowBlur=12;ctx.fillStyle=good?'#193926':'#422728';rr(cx-cardW/2,cy-cardH/2,cardW,cardH,12);ctx.fill();ctx.shadowBlur=0;ctx.lineWidth=1.5;ctx.strokeStyle=good?'#bbff6678':'#ff88755c';ctx.stroke();ctx.fillStyle=good?'#c9ff75':'#ff9a87';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`900 ${clamp(22*depth,20,27)}px 'Roboto Condensed',sans-serif`;ctx.fillText(choice.label,cx,cy+1);ctx.restore();});
  if(!state.gateHit.has(index)){ctx.fillStyle='#e8f4da9c';ctx.font='800 8px "Roboto"';ctx.textAlign='center';ctx.fillText('PICK A SIDE',x,y+11);}
}
function drawEnemy(){
 const y=height*.29;const num=Math.min(state.enemiesTotal,16),spacing=Math.min(24,width/(num+1)),start=width/2-(num-1)*spacing/2;
 for(let i=0;i<num;i++){const x=start+i*spacing;const alive=i<Math.ceil(state.enemiesLeft/state.enemiesTotal*num);drawPerson(x,y+Math.sin(i*2.6)*3,clamp(10+width*.008,11,16),alive?'#ed766d':'#60444a',false,true);}
 const bx=width*.5,by=y+24,bw=Math.min(width*.7,300),bh=13;ctx.fillStyle='#ffffff24';rr(bx-bw/2,by,bw,bh,6);ctx.fill();ctx.fillStyle='#ff8073';rr(bx-bw/2,by,bw*clamp(state.enemiesLeft/state.enemiesTotal,0,1),bh,6);ctx.fill();
 ctx.fillStyle='#ffd0bd';ctx.textAlign='center';ctx.font='800 9px "Roboto"';ctx.fillText(`RIVAL LINE  ${Math.max(0,state.enemiesLeft)}`,bx,by-5);
}
function drawPerson(x,y,size,color,hero=false,enemy=false){
 ctx.save();ctx.translate(x,y);ctx.globalAlpha=.2;ctx.fillStyle='#061419';ctx.beginPath();ctx.ellipse(0,size*.72,size*.62,size*.24,0,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;
 ctx.strokeStyle=enemy?'#562f3a':'#297856';ctx.lineWidth=Math.max(2,size*.18);ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-size*.16,size*.37);ctx.lineTo(-size*.24,size*.72);ctx.moveTo(size*.16,size*.37);ctx.lineTo(size*.24,size*.72);ctx.stroke();
 ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(0,size*.18,size*.4,size*.46,0,0,Math.PI*2);ctx.fill();ctx.fillStyle=hero?'#efffb4':enemy?'#ffd3a0':'#a3f0bf';ctx.beginPath();ctx.arc(0,-size*.42,size*.27,0,Math.PI*2);ctx.fill();
 ctx.fillStyle=enemy?'#712f39':'#174c45';ctx.beginPath();ctx.arc(0,-size*.48,size*.3,Math.PI,Math.PI*2);ctx.fill();ctx.restore();
}
function drawCrew(){
 const count=state.crew;if(count<=0)return;const displayed=Math.min(count,42),baseX=width*state.x,baseY=height*.82;
 // cheering crowd rows spread down the lane, shrinking into perspective
 for(let i=displayed-1;i>=0;i--){const row=Math.floor(i/7),col=i%7;const offset=(col-3)*Math.max(12,width*.041);const depth=row/6;const x=baseX+offset*(.42+depth*.62)+Math.sin(state.elapsed*2+i)*1.2;const y=baseY-row*Math.max(12,height*.021);const size=clamp(width*.052*(.48+depth*.58),8,19);drawPerson(x,y,size,i%4===0?'#85e0a7':i%3===0?'#baff76':'#91f1b5',false,false);}
 // leader light
 const g=ctx.createRadialGradient(baseX,baseY,2,baseX,baseY,44);g.addColorStop(0,'#baff5c42');g.addColorStop(1,'#baff5c00');ctx.fillStyle=g;ctx.beginPath();ctx.arc(baseX,baseY,44,0,Math.PI*2);ctx.fill();
}
function drawCannon(){
 const x=width*state.x,y=height*.91,scale=clamp(width/390,.82,1.15);ctx.save();ctx.translate(x,y);ctx.shadowColor='#0008';ctx.shadowBlur=15;ctx.shadowOffsetY=7;ctx.fillStyle='#162831';rr(-30*scale,-18*scale,60*scale,37*scale,14*scale);ctx.fill();ctx.shadowBlur=0;ctx.shadowOffsetY=0;ctx.fillStyle='#233d45';rr(-24*scale,-23*scale,48*scale,26*scale,11*scale);ctx.fill();ctx.fillStyle='#baff65';rr(-18*scale,-29*scale,36*scale,14*scale,7*scale);ctx.fill();ctx.fillStyle='#e4ff9c';ctx.beginPath();ctx.arc(0,-21*scale,4*scale,0,Math.PI*2);ctx.fill();ctx.fillStyle='#8ba7a5';ctx.fillRect(-11*scale,8*scale,22*scale,3*scale);ctx.restore();
}
function drawParticles(){for(const p of state.particles){ctx.globalAlpha=clamp(p.life/p.max,0,1);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;ctx.textAlign='center';ctx.textBaseline='middle';for(const f of state.floating){ctx.globalAlpha=clamp(f.life/.25,0,1);ctx.fillStyle=f.color;ctx.font='900 20px "Roboto Condensed",sans-serif';ctx.shadowColor='#06121a';ctx.shadowBlur=6;ctx.fillText(f.text,f.x,f.y);ctx.shadowBlur=0;}ctx.globalAlpha=1;}
function draw(){
 ctx.save();if(state.shake>0&&state.mode==='playing')ctx.translate(rand(-state.shake,state.shake),rand(-state.shake,state.shake));drawBackground();drawEnemy();state.gates.forEach(drawGate);drawCrew();drawCannon();drawParticles();
 if(state.mode==='playing'&&state.intro>0){ctx.globalAlpha=state.intro/.65;ctx.fillStyle='#efffd1';ctx.textAlign='center';ctx.font='900 17px "Roboto Condensed",sans-serif';ctx.shadowColor='#07151c';ctx.shadowBlur=9;ctx.fillText('HOLD TO SEND YOUR CREW',width/2,height*.77);ctx.shadowBlur=0;ctx.globalAlpha=1;}
 if(state.mode==='home'){ctx.fillStyle='#c9ff766b';for(let i=0;i<15;i++){let x=(Math.sin(i*90.2+state.elapsed*.25)*.5+.5)*width,y=height*(.34+((i*37)%60)/100),r=1+(i%3);ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();}}
 ctx.restore();
}
function frame(now){const dt=Math.min(.035,Math.max(0,(now-state.last)/1000));state.last=now;update(dt);draw();requestAnimationFrame(frame);}requestAnimationFrame(frame);

function pointerX(e){const rect=canvas.getBoundingClientRect();return clamp((e.clientX-rect.left)/rect.width,.08,.92);}
canvas.addEventListener('pointerdown',e=>{if(state.mode!=='playing')return;initAudio();canvas.setPointerCapture?.(e.pointerId);state.x=pointerX(e);state.firing=true;state.spawnTimer=0;});
canvas.addEventListener('pointermove',e=>{if(state.mode==='playing'&&(state.firing||e.pointerType==='mouse'&&e.buttons)){state.x=pointerX(e);}});
function stopFire(){state.firing=false;}canvas.addEventListener('pointerup',stopFire);canvas.addEventListener('pointercancel',stopFire);canvas.addEventListener('lostpointercapture',stopFire);
ui.play.addEventListener('click',startRun);ui.pauseButton.addEventListener('click',pause);ui.resume.addEventListener('click',resume);ui.restart.addEventListener('click',restart);ui.next.addEventListener('click',()=>{if(state.stage>=MAX_STAGE)startRun();else startStage(state.stage+1);});
window.addEventListener('keydown',e=>{if(e.key==='Escape'||e.key==='p'){e.preventDefault();state.mode==='playing'?pause():state.mode==='paused'?resume():null;}if(state.mode==='playing'&&(e.key==='ArrowLeft'||e.key==='ArrowRight'))state.x=clamp(state.x+(e.key==='ArrowLeft'?-.06:.06),.08,.92);if(e.code==='Space'&&state.mode==='playing'){e.preventDefault();state.firing=true;}});window.addEventListener('keyup',e=>{if(e.code==='Space')stopFire();});
ui.coins.textContent=String(state.coins).padStart(3,'0');setMode('home');
