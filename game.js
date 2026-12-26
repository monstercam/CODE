// Trzydniowy swell: zawody surfingowe na jeden palec.
// Symulacja liczy ruch na rozwiniętej ścianie fali: x wzdłuż grani, y od grani (0) do podstawy (H).
// Funkcja surf() zwija tę ścianę w prawdziwą falę 3D, którą rysuje three.js.
{
'use strict';
const $=id=>document.getElementById(id), ov=$('o'), g=ov.getContext('2d');
const TAU=Math.PI*2, clamp=(v,a,b)=>v<a?a:v>b?b:v, mix=(a,b,t)=>a+(b-a)*t, rnd=(a,b)=>a+Math.random()*(b-a);
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t)};
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const fmt=n=>Math.floor(n).toString().replace(/\B(?=(\d{3})+$)/g,'\u00a0'), dec=(n,d=1)=>n.toFixed(d).replace('.',',');

/* ---------- dane ---------- */
// len: długość fali w jednostkach, K: ile punktów surowych potrzeba na wysoką notę
const DAYS=[
 {name:'Dzień 1',h:'3 metry', H:600, v:235,len:12500,K:6200, sky:['#3fa4de','#fdebc8'],sun:'#fff3c4',sy:.34,w:['#8ff0d6','#17a5ab','#0a5474'],hill:'#5e9aa6',light:1},
 {name:'Dzień 2',h:'8 metrów',H:740, v:285,len:15500,K:9500, sky:['#5a3585','#ff9d5c'],sun:'#ffe27a',sy:.13,w:['#ffcf8c','#2a8f9c','#1b3968'],hill:'#7b4a78',light:.85},
 {name:'Dzień 3',h:'15 metrów',H:890,v:325,len:18500,K:14500, sky:['#33434e','#a8b8b9'],sun:'#d6dfdc',sy:.3,w:['#c4e6d8','#3d8080','#143642'],hill:'#566a70',light:.7,rain:1},
 {name:'Swell stulecia',h:'25 metrów',H:1000,v:365,len:20000,K:21000,sky:['#070d29','#3a69a8'],sun:'#f3f1dc',sy:.26,w:['#8ff3ff','#1d679f','#08204a'],hill:'#152b55',light:.55,stars:1}];
const BONUS=18; // suma z trzech fal, która otwiera falę bonusową
const BOARDS=[
 {n:'Klasyk',cost:0,  c:['#d8342a','#ffffff'],p:'Czerwona, pewna, bez niespodzianek.'},
 {n:'Ryba',  cost:60, c:['#ffcb2e','#0b2c3d'],p:'Skręca o 20% szybciej.',turn:1.2},
 {n:'Magnes',cost:150,c:['#1fb5a8','#ffe9b0'],p:'Przyciąga muszle z daleka.',magnet:170},
 {n:'Gun',   cost:300,c:['#23407a','#ff8a3c'],p:'Szybsza: łatwiej o podwójne salto.',speed:45},
 {n:'Relikt',cost:600,c:['#8a5a34','#f3dcae'],p:'Każdą falę zaczynasz z kołem ratunkowym.',shield:1}];
// Misje: licznik z jednych zawodów, cel, opis, nagroda. Kolejność jest zapisana u graczy, nie przestawiać.
const MIS=[['flips',1,'Zrób salto',10],['shells',15,'Zbierz 15 muszli',10],['tube',3,'Spędź 3 s w tubie',15],['clean',1,'Dojedź falę do końca',20],
 ['near',2,'Miń 2 przeszkody o włos',15],['flips',5,'Zrób 5 salt',20],['combo',5,'Rozkręć combo ×5',20],['perfect',3,'3 idealne lądowania',20],['wave',6,'Nota 6,0 za falę',25],
 ['tubeBest',4,'4 s w jednej tubie',30],['gulls',2,'Przybij piątkę 2 mewom',25],['clean',3,'Dojedź 3 fale do końca',40],['doubles',1,'Podwójne salto',40],['shells',60,'Zbierz 60 muszli',40],
 ['combo',8,'Combo ×8',50],['wave',8,'Nota 8,0 za falę',50],['tube',20,'20 s w tubie',60],['bonus',1,'Dojedź falę bonusową',80],['doubles',4,'4 podwójne salta',80],['wave',9.5,'Nota 9,5 za falę',120]];
const KEY='trzydniowy-swell-1';
let save={purse:0,own:[0],board:0,done:[],mute:false,heats:0,heat:0,big:0,bigT:0,kind:'heat',cam:'boat'};
try{Object.assign(save,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch(e){}
const store=()=>{try{localStorage.setItem(KEY,JSON.stringify(save))}catch(e){}};

/* ---------- dźwięk (w całości syntetyczny) ---------- */
let ac,master,sea,seaF,noiseBuf,beat=0,nextBeat=0;
function audio(){
  if(!ac){
    const A=window.AudioContext||window.webkitAudioContext; if(!A)return;
    ac=new A(); master=ac.createGain(); master.gain.value=save.mute?0:.7; master.connect(ac.destination);
    noiseBuf=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate); const d=noiseBuf.getChannelData(0); for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
    const s=ac.createBufferSource(); s.buffer=noiseBuf; s.loop=true; seaF=ac.createBiquadFilter(); seaF.type='lowpass'; seaF.frequency.value=500;
    sea=ac.createGain(); sea.gain.value=.12; s.connect(seaF).connect(sea).connect(master); s.start();
  }
  if(ac.state!=='running')ac.resume().catch(()=>{});
}
function tone(f,t,len,vol,type='triangle',to){ if(!ac||ac.state!=='running')return; const o=ac.createOscillator(),a=ac.createGain(); o.type=type;
  o.frequency.setValueAtTime(f,t); if(to)o.frequency.exponentialRampToValueAtTime(to,t+len);
  a.gain.setValueAtTime(vol,t); a.gain.exponentialRampToValueAtTime(.0008,t+len); o.connect(a).connect(master); o.start(t); o.stop(t+len+.02)}
function hiss(t,len,vol,freq,type='bandpass'){ if(!ac||ac.state!=='running')return; const s=ac.createBufferSource(),f=ac.createBiquadFilter(),a=ac.createGain();
  s.buffer=noiseBuf; f.type=type; f.frequency.value=freq; a.gain.setValueAtTime(vol,t); a.gain.exponentialRampToValueAtTime(.0008,t+len);
  s.connect(f).connect(a).connect(master); s.start(t,Math.random()); s.stop(t+len+.02)}
const sfx={
  shell:()=>tone(880*Math.pow(1.0595,Math.min(R.mult,10)*1.5),ac?.currentTime,.14,.13,'sine',1500),
  jump:()=>{hiss(ac?.currentTime,.35,.3,1400);tone(260,ac?.currentTime,.3,.1,'triangle',620)},
  land:()=>hiss(ac?.currentTime,.3,.4,700),
  trick:n=>[0,4,7,12].forEach((s,i)=>tone(392*Math.pow(2,(s+n*2)/12),(ac?.currentTime||0)+i*.06,.25,.13,'square')),
  near:()=>hiss(ac?.currentTime,.2,.3,2600), snap:()=>hiss(ac?.currentTime,.18,.25,1900),
  crash:()=>{hiss(ac?.currentTime,1.6,.8,420,'lowpass');tone(170,ac?.currentTime,.7,.3,'sine',40)},
  day:()=>[0,7,12,16].forEach((s,i)=>tone(262*Math.pow(2,s/12),(ac?.currentTime||0)+i*.12,.5,.15))};
// Surf-rockowa pętla: bas, gitara, perkusja
const ROOT=[45,45,41,43], RIFF=[0,7,12,7,15,12,10,7, 0,7,12,10,7,10,12,15], hz=m=>440*Math.pow(2,(m-69)/12);
function music(){
  if(!ac||ac.state!=='running'||mode!=='play'){nextBeat=0;return}
  if(!nextBeat)nextBeat=ac.currentTime+.08;
  while(nextBeat<ac.currentTime+.14){
    const s=beat%16,bar=(beat>>4)%4,t=nextBeat,r=ROOT[bar],hot=R.mult>=3;
    if(s%4===0)tone(130,t,.16,.32,'sine',42);
    if(s%8===4)hiss(t,.13,.14,1800);
    if(s%2===0){hiss(t,.04,.05,8000,'highpass');tone(hz(r-(s%8===6?5:0)),t,.2,.15,'triangle')}
    if((beat>>6)%2||hot){ if(s%2===0||hot)tone(hz(r+12+RIFF[s]),t,.16,hot?.045:.035,'sawtooth')}
    else if(s%4===2)[12,15+(bar>1?1:0),19].forEach(n=>tone(hz(r+n),t,.1,.03,'square'));
    beat++; nextBeat+=60/(138+Math.min(dayI,3)*6)/4;
  }
}

/* ---------- stan ---------- */
// kind: heat (zawody) | big (wielka fala)
let kind='heat',dir=0,spits=[];
const boat=()=>save.cam!=='back'; // widok z łodzi w kanale albo zza pleców
// mode: menu | play | over | pause;  R.ph: paddle | ride | out
let W=0,Ht=0,mode='menu',hold=false,time=0,R,HT,dayI=0,shake=0,slow=1,hintT=0,objs=[],parts=[],floats=[],trail=[],nextX=0,overAt=0;
const touch=matchMedia('(pointer:coarse)').matches;
const newHeat=()=>({i:0,scores:[],got:[],flips:0,doubles:0,perfect:0,near:0,gulls:0,tube:0,shells:0,clean:0,bonus:0,combo:1,tubeBest:0,wave:0});

function reset(demo){
  const b=BOARDS[demo?0:save.board],D=DAYS[dayI];
  R={demo,b,ph:demo?'ride':'paddle',x:0,y:demo?200:D.H+640,a:.5,v:330,air:false,vx:0,vy:0,airT:0,curl:-420,H:D.H,Vc:D.v,raw:0,mult:1,comboT:0,shield:b.shield||0,safe:0,snap:0,heldFor:0,idle:0,stale:0,
     rise:demo?1:.45,peel:demo?1:0,stand:demo?1:0,pow:0,stroke:0,tubeT:0,inTube:false,dead:false,crouch:0,tricks:[],
     shells:0,flips:0,doubles:0,perfect:0,near:0,gulls:0,tube:0,tubeBest:0,combo:1};
  for(const o of objs)drop(o); objs=[];parts=[];floats=[];trail=[];spits=[];nextX=1300;slow=1;hold=false;hintT=0;
}

/* ---------- obiekty ---------- */
const WHY={foam:'Zmieliła cię piana',rock:'Skała była pierwsza',log:'Kłoda. Klasyka',buoy:'Pocałunek z boją',fin:'Rekin mówi: moja fala',land:'Lądowanie na głowie'}, FALL='Zrzuciło cię z deski';
const wild=['log','buoy'];
function spawn(){
  const end=R.demo?1e9:DAYS[dayI].len-2600;
  while(nextX<R.x+R.H*4.5&&nextX<end){
    const d=dayI,q=Math.random(),H=R.H,x=nextX,add=(k,dx,y,o)=>objs.push({k,x:x+dx,y,t:Math.random()*9,...o});
    const pObs=R.demo?0:R.x<3000?.12:[.26,.34,.42,.46][d]; let len=420;
    if(q<pObs){
      const kinds=['rock',...wild]; if(d>1)kinds.push('fin');
      const k=kinds[Math.random()*kinds.length|0], y=k==='rock'?H*rnd(.86,.97):k==='fin'?H*.55:H*rnd(.12,.75);
      add(k,0,y,{r:k==='rock'?44:k==='log'?34:30,y0:y,amp:k==='fin'?H*.18:0});
      const sy=y>H*.5?H*.22:H*.76; for(let i=0;i<4;i++)add('shell',-75+i*50,sy);
      len=rnd(700,950);
    }else if(q<pObs+.28){
      const n=8,up=Math.random()<.5?1:-1; for(let i=0;i<n;i++)add('shell',i*66,H*(.48+up*.27*Math.sin(i/(n-1)*TAU))); len=n*66+260;
    }else if(q<pObs+.44){ for(let i=0;i<7;i++)add('shell',i*58,20-Math.sin(i/6*Math.PI)*210); len=620 }
    else if(q<pObs+.54){add('gull',120,-rnd(110,210),{r:46});len=480}
    else if(q<pObs+.57&&!R.shield&&R.x>4000){add('ring',60,H*rnd(.3,.7),{r:44});len=420}
    nextX+=len;
  }
  objs=objs.filter(o=>{const ok=!o.gone&&o.x>R.curl-60&&o.x>R.x-R.H*1.6;if(!ok)drop(o);return ok});
}
const float=(txt,col='#fff',size=26)=>{if(!R.demo){for(const f of floats)f.up+=34;floats.push({txt,col,size,t:0,up:0})}};
function points(base,label,inc=0,big){
  if(R.dead)return;
  R.mult=Math.min(R.mult+inc,8);R.combo=Math.max(R.combo,R.mult);R.comboT=5;
  const end=!R.demo&&R.x>DAYS[dayI].len-2600?1.5:1, p=Math.round(base*R.mult*end/10)*10; R.raw+=p;
  if(label){float(`${label} +${fmt(p)}`,big?'#ffdf5e':'#fff',big?28:21);R.tricks.push([label,p])}
}
let msgTimer;
function say(big,small,ms=2100){ if(R.demo)return; const m=$('msg');m.className=R.ph==='paddle'||kind==='big'?'':'low';m.replaceChildren();const s=document.createElement('span');s.textContent=big;m.append(s);
  if(small){const e=document.createElement('small');e.textContent=small;m.append(e)} clearTimeout(msgTimer);msgTimer=setTimeout(()=>m.replaceChildren(),ms)}
function crash(why){
  if(R.safe>0||R.dead)return;
  if(!R.demo)sfx.crash(); shake=calm?0:16; splash(R.x,R.y,46,430);
  if(R.shield){R.shield=0;R.safe=2.4;R.mult=1;R.air=false;R.a=.3;R.y=clamp(R.y,60,R.H*.6);R.v=R.Vc+200;R.curl=Math.min(R.curl,R.x-R.H*.5);say('Uratowany!','Koło ratunkowe zużyte');return}
  R.dead=true;R.why=why;R.vy=-380;R.vx=200;R.deadT=0;slow=.4;
}

/* ---------- wielka fala: utrzymaj równowagę ---------- */
// b: wychylenie od -1 (lewo) do 1 (prawo), zachowuje się jak odwrócone wahadło. Garby na wodzie wybijają je co kilka sekund.
const METERS=n=>5+3*(n-1), LVT=n=>Math.min(18,10+n);
function bigReset(){
  Object.assign(R,{ph:'ride',peel:1,rise:1,stand:0,lvl:1,lt:0,T:0,rest:3,warn:false,bal:0,bv:0,kick:4.5,kdir:1,gapK:2.75,size:METERS(1),y:R.H*.3,x0:0});
  R.H=700;R.curl=R.x-R.H*.99;dir=0;
}
function bigStep(dt){
  const n=R.lvl,k=Math.min(n-1,14),D=DAYS[dayI];R.T+=dt;R.lt+=dt;R.rest=Math.max(0,R.rest-dt);R.safe=Math.max(0,R.safe-dt);
  if(R.lt>LVT(n)){
    R.lvl++;R.lt=0;R.rest=2.2;R.kick=Math.max(R.kick,3);dayI=Math.min(3,Math.floor(R.lvl/3));R.shells+=n*4;sfx.day();shake=calm?0:7;
    say(`Poziom ${R.lvl}`,`Fala rośnie do ${METERS(R.lvl)} m, +${n*4} muszli`,2200);
  }
  R.size=mix(R.size,METERS(R.lvl),dt*.9);R.H=mix(R.H,Math.min(1100,700+(R.lvl-1)*50),dt*.9);
  // Garb: najpierw ostrzeżenie, potem szarpnięcie
  R.kick-=dt;
  if(R.kick<.75&&!R.warn){R.warn=true;R.kdir=Math.random()<.5?-1:1;if(ac)tone(R.kdir>0?620:440,ac.currentTime,.12,.12,'square')}
  if(R.kick<=0){R.bv+=R.kdir*(.75+k*.075);R.warn=false;R.kick=Math.max(1.5,3.6-k*.17)*rnd(.8,1.2);splash(R.x,R.y,20,300);if(!calm)shake=5;sfx.snap()}
  const calmK=R.rest>0?.4:1,gust=(Math.sin(R.T*1.9)+Math.sin(R.T*3.1+1))*(.22+k*.045);
  R.bv+=((2+k*.2)*R.bal*calmK+gust*calmK+dir*(4.6+k*.17)-R.bv*.9)*dt;R.bal+=R.bv*dt;
  if(dir&&Math.random()<dt*40)splash(R.x-20,R.y,1,220);
  // Trasa jest automatyczna: długie skręty po ścianie, piana podchodzi, gdy tracisz równowagę
  const ph=R.T*.75-1.57,vy=R.H*.17*.75*Math.cos(ph);R.v=D.v+130+n*8;R.y=R.H*(.47+.17*Math.sin(ph));R.a=Math.atan2(vy,R.v)*1.5;R.x+=R.v*dt;
  R.gapK=mix(R.gapK,2.75-1.35*Math.min(1,Math.abs(R.bal)),dt*2.5);R.curl=R.x-R.H*.36*R.gapK;R.crouch=.35+Math.min(.6,Math.abs(R.bal)*.8);
  if(Math.random()<dt*50)splash(R.x-34,R.y,1,190);trailAdd();
  if(Math.abs(R.bal)>=1){const sh=R.shield;if(R.safe<=0)crash('fall');if(sh||R.safe>0){R.bal=0;R.bv=0;R.rest=2}}
}

/* ---------- wiosłowanie i wstawanie ---------- */
// Fala nadciąga sama; stukanie rozpędza deskę. W strefie wstawania kolejne stuknięcie stawia surfera na nogi.
const ZONE=[.62,.1], IDEAL=[.42,.22];
function tap(){
  if(R.ph!=='paddle')return;
  const s=R.y/R.H;
  if(s<ZONE[0]&&R.pow>=.4){
    const ok=s<IDEAL[0]&&s>IDEAL[1];
    R.ph='ride';R.a=.95;R.v=R.Vc+(ok?270:170);R.curl=R.x-R.H*(ok?.62:.45);hold=true;R.t0=time;
    points(ok?300:100,ok?'Idealny start':s>=IDEAL[0]?'Start za wcześnie':'Start na styk',ok?1:0,ok);sfx.jump();splash(R.x,R.y,14,240);nextX=R.x+1500;R.x0=R.x;$('msg').replaceChildren();return;
  }
  R.pow=Math.min(1,R.pow+.17);R.stroke+=1;splash(R.x,R.y,3,130);hiss(ac?.currentTime,.14,.16,900);
}
function paddle(dt){
  const H=R.H; R.pow=Math.max(0,R.pow-.3*dt);
  R.rise=mix(R.rise,1,dt*.55); R.x+=(30+R.pow*60)*dt; R.curl=R.x-H*1.1;
  const near=R.y<H*1.05; R.y-=(near?H*.46*(1.25-R.pow*.45):210)*dt;
  if(R.y<H*.05){ // fala przeszła pod deską: spróbuj na następnej
    say('Fala uciekła',R.pow<.4?'Wiosłuj szybciej, zanim cię uniesie':'Wstań, gdy znacznik jest na żółtym polu',2400);R.y=H+640;R.rise=.45;R.pow=0;R.miss=(R.miss||0)+1;
  }
}

/* ---------- symulacja jazdy ---------- */
const LAND=.85, SPIN=10.5;
function bot(){
  if(R.ph==='paddle')return false;
  if(R.air){const left=(-R.vy+Math.sqrt(R.vy*R.vy+2*820*Math.max(0,26-R.y)))/820,k=Math.max(0,Math.floor((R.a-LAND+.6)/TAU)+1),goal=LAND+k*TAU;
    return R.a>-1.4&&(goal-R.a)/SPIN<left+.03&&goal-R.a>.35}
  let lo=.74,hi=.05; const o=objs.find(o=>o.k in WHY&&o.x>R.x-20&&o.x<R.x+430);
  if(o){if(o.y>R.H*.5)lo=clamp((o.y-190)/R.H,.25,.7);else hi=clamp((o.y+150)/R.H,.2,.66)}
  if(hi>lo)lo=hi+.05;
  const y=R.y/R.H; if(y<hi&&(hi>.1||R.a>-.6))R.bh=true;else if(y>lo)R.bh=false; return R.bh;
}
function step(dt){
  time+=dt; const D=DAYS[dayI]; particles(dt);
  if(R.ph==='paddle'){paddle(dt);return}
  R.stand=Math.min(1,R.stand+dt*3.2);R.rise=Math.min(1,R.rise+dt*.8);R.peel=Math.min(1,R.peel+dt*.9);
  if(R.dead){R.deadT+=dt;R.vy+=700*dt;R.x+=R.vx*dt;R.y=Math.min(R.y+R.vy*dt,R.H*1.05);R.a+=9*dt;R.curl+=(R.Vc+120)*dt;return}
  if(kind==='big'&&!R.demo)return bigStep(dt);
  if(R.ph==='out'){ // zjazd z fali po ostatnim metrze
    R.outT+=dt;R.v=mix(R.v,150,dt*1.2);R.x+=R.v*dt;R.y=mix(R.y,R.H*1.12,dt*1.6);R.a=mix(R.a,.12,dt*3);R.air=false;R.curl+=R.Vc*.35*dt;R.crouch=mix(R.crouch,0,dt*4);trailAdd();return}
  const gap=()=>R.x-R.curl, L=R.H*.36, h=R.demo?bot():hold;
  R.crouch+=((h?1:0)-R.crouch)*Math.min(1,dt*10); R.safe=Math.max(0,R.safe-dt);
  const grace=!R.demo&&save.heats<2&&R.x-R.x0<3500?.8:1;
  R.Vc=(D.v+(R.demo?0:Math.min(50,(R.x-R.x0)*.003)))*grace;
  // Piana goni tym szybciej, im bardziej jej uciekniesz
  const far=Math.max(0,gap()-L*.8); R.curl+=R.Vc*(1+far/85)*dt;
  R.idle=h?0:R.idle+dt;
  const v0=(R.Vc+32+(R.b.speed||0))*(R.idle>2?.5:1);
  if(R.air){
    R.airT+=dt;R.vy+=820*dt;R.x+=R.vx*dt;R.y+=R.vy*dt;
    const k=Math.round((R.a-LAND)/TAU),d=LAND+k*TAU-R.a;
    if(h&&R.airHold)R.a+=SPIN*dt;
    else{if(!h)R.airHold=true;if(Math.abs(d)<2.3||R.a<LAND)R.a+=clamp(d,-5.2*dt,5.2*dt);else R.a+=2.4*dt}
    if(R.y>=26&&R.vy>0)land();
  }else{
    let down=h;if(R.snap>0){R.snap-=dt;down=true}
    const turn=(4.3+dayI*.25)*(R.b.turn||1),goal=down?1.12:-1.12,was=R.a;
    R.a+=clamp(goal-R.a,-turn*dt,turn*dt);
    // Ostry zwrot pod samą granią, bez wyskoku
    if(was<0&&R.a>=0&&h&&R.y<R.H*.2&&R.v>330&&R.snap<=0){const f=[1,.7,.45,.25][Math.min(R.staleS||0,3)];R.staleS=(R.staleS||0)+1;points(180*f,'Zwrot pod granią',f>.6?1:0);splash(R.x,R.y,22,420);if(!R.demo)sfx.snap()}
    if(h)R.heldFor+=dt;else{if(R.heldFor>.3&&R.y>R.H*.58&&R.y<R.H-6){R.v+=48;splash(R.x-20,R.y,9,230)}R.heldFor=0}
    const s=Math.sin(R.a),flat=R.y>=R.H-2;
    R.v+=(s>0?640:200)*s*dt*(flat?0:1);R.v+=((flat?v0*.62:v0)-R.v)*(flat?1.6:.55)*dt;R.v=clamp(R.v,130,900);
    R.x+=R.v*(.56+.44*Math.cos(R.a))*dt;R.y+=R.v*s*dt;
    if(R.y>=R.H){R.y=R.H;if(R.a>0)R.a=Math.max(0,R.a-turn*2*dt)}
    if(R.y<=0){
      const vy=R.v*s;
      if(vy<-245){R.air=true;R.airT=0;R.airHold=!h;R.vy=vy*1.45;R.vx=Math.max(R.v*.78,R.Vc*1.06);splash(R.x,0,18,300);if(!R.demo)sfx.jump()}
      else{R.y=0;if(R.snap<=0){R.snap=.32;if(R.idle<2)points(20,'');splash(R.x,0,14,300);if(!R.demo)sfx.snap()}}
    }
    if(Math.random()<dt*50)splash(R.x-34,R.y,1,120+R.v*.2);
    if(Math.abs(goal-R.a)>.5&&Math.random()<dt*70)splash(R.x-30,R.y,1,300);
  }
  trailAdd();
  // Tuba
  const t=!R.air&&gap()<L*.92&&R.y>R.H*.1&&R.y<R.H*.86;
  if(t){R.tubeT+=dt;R.tubeOut=0;R.tube+=dt;R.tubeBest=Math.max(R.tubeBest,R.tubeT);R.comboT=Math.max(R.comboT,4);
    if(R.tubeT>.35&&!R.inTube){R.inTube=true;R.stale=R.staleS=0;float('W tubie!','#9ff5e6',26)}
  }else if(R.tubeT){R.tubeOut=(R.tubeOut||0)+dt;if(R.tubeOut>.3){if(R.tubeT>.8){spit();points(R.tubeT*170,`Tuba ${dec(R.tubeT)} s`,1,1);if(!R.demo)sfx.trick(0)}R.tubeT=0;R.inTube=false}}
  if(gap()<16){if(R.demo||R.safe>0||R.air)R.curl=R.x-(R.demo?200:17);else return crash('foam')}
  // Zderzenia i zbieranie
  for(const o of objs){
    o.t+=dt;if(o.amp)o.y=o.y0+Math.sin(o.t*1.25)*o.amp;
    const dx=o.x-R.x,dy=o.y-(R.y-24),d=Math.hypot(dx,dy);
    if(o.k==='shell'){const m=R.b.magnet||0;if(m&&d<m){o.x-=dx*dt*9;o.y-=dy*dt*9}
      if(d<62){o.gone=1;R.shells++;R.comboT=Math.max(R.comboT,2);if(!R.demo)sfx.shell();splash(o.x,o.y,2,120)}}
    else if(o.k==='gull'){if(d<82&&!o.hit){o.hit=1;R.gulls++;R.stale=0;points(250,'Piątka z mewą',1,1);if(!R.demo)sfx.trick(3)}if(o.hit)o.y-=260*dt}
    else if(o.k==='ring'){if(d<72){o.gone=1;R.shield=1;float('Koło ratunkowe!','#ffdf5e');if(!R.demo)sfx.trick(5)}}
    else if(!R.demo){
      if(d<o.r+20){if(R.safe>0)continue;o.gone=1;return crash(o.k)}
      o.min=Math.min(o.min||999,d);if(dx<-50&&!o.passed){o.passed=1;if(o.min<o.r+72){R.near++;points(100,'O włos',1);sfx.near()}}
    }
  }
  if(R.comboT>0&&!R.air)R.comboT-=dt;if(R.comboT<=0)R.mult=1;
  if(!R.demo){
    if(!R.last&&R.x>D.len-2600){R.last=true;say('Końcówka!','Triki liczą się półtora raza',2200);sfx.day()}
    missions();if(save.heats<2&&dayI===0)hints(dt);
    if(R.x>D.len&&!R.air){if(R.tubeT>.8)points(R.tubeT*170,`Tuba ${dec(R.tubeT)} s`,0,1);R.tubeT=0;R.inTube=false;points(400/R.mult*(1+dayI*.2),'Fala do końca',0,1);R.clean=1;R.ph='out';R.outT=0;hold=false;sfx.trick(7)}
  }
  spawn();
}
function land(){
  R.air=false;const k=Math.round((R.a-LAND)/TAU),d=Math.abs(R.a-LAND-k*TAU);
  splash(R.x,R.y,22,330);if(!R.demo)sfx.land();
  if(d>1.3&&!R.demo){R.a-=k*TAU;return crash('land')}
  R.a=clamp(R.a-k*TAU,-.3,1.12);R.y=Math.max(R.y,2);R.v=Math.max(R.v*.9,R.vx)+(d<.42?70:0);
  if(k>0){
    // Powtarzany trik robi na sędziach coraz mniejsze wrażenie; tuba, zwrot lub mewa to resetuje
    const ok=d<.42,f=[1,.6,.3,.12][Math.min(R.stale,3)];R.stale++;R.staleS=0;R.flips+=k;if(k>1)R.doubles++;if(ok)R.perfect++;
    points([0,300,900,2000,4000][Math.min(k,4)]*(ok?1.5:1)*f,(ok?'Idealne ':'')+['','salto','podwójne salto','potrójne salto','szaleństwo'][Math.min(k,4)]+(f<.5?' (znowu?)':''),f<.5?0:1,1);
    if(ok)R.v+=70;if(!R.demo){sfx.trick(k*2);shake=calm?0:4}
  }else if(R.airT>.7)points(60,'Lot');
}
function trailAdd(){trail.push({x:R.x-24,y:R.y+3,on:!R.air});if(trail.length>170)trail.shift()}
const MAXES={combo:1,tubeBest:1,wave:1};
const stat=k=>MAXES[k]?Math.max(HT[k],R[k]||0):HT[k]+(R.merged?0:R[k]||0);
function missions(){
  let n=0;for(let i=0;i<MIS.length&&n<3;i++){if(save.done.includes(i))continue;n++;
    if(stat(MIS[i][0])>=MIS[i][1]){save.done.push(i);HT.got.push(i);save.purse+=MIS[i][3];store();say('Misja zaliczona',`${MIS[i][2]} (+${MIS[i][3]} muszli)`);sfx.trick(7);return true}}
}
function hints(dt){
  hintT+=dt;const s=R.hint||0;
  if(s===0&&hintT>.5){say(touch?'Trzymaj palec':'Trzymaj spację','Zjeżdżasz i nabierasz prędkości',2400);R.hint=1}
  else if(s===1&&(hintT>2.6||R.y>R.H*.8)){say('Puść','Wjeżdżasz na grań i wyskakujesz',2400);R.hint=2}
  else if(s===2&&hintT>5&&R.air){say('Trzymaj w locie','Kręcisz salto. Puść, żeby wylądować',2400);R.hint=3}
  else if(s===3&&hintT>11){say('Zwolnij pod granią','Piana cię dogoni i zrobi się tuba',2600);R.hint=4}
}

/* ---------- fala 3D ---------- */
// Osie: X wzdłuż grani (kierunek jazdy), Y w górę, Z w stronę brzegu. Ściana fali patrzy na brzeg.
const V3=THREE.Vector3, C3=THREE.Color;
let ren;
try{ren=new THREE.WebGLRenderer({canvas:$('c'),antialias:true,powerPreference:'high-performance'})}
catch(e){$('msg').innerHTML='<span>Potrzebne WebGL</span><small>Włącz akcelerację grafiki w przeglądarce</small>';throw e}
const scene=new THREE.Scene(), cam=new THREE.PerspectiveCamera(64,1,8,14000);
const hemi=new THREE.HemisphereLight('#ffffff','#2a6a80',.75), sunL=new THREE.DirectionalLight('#fff3da',.75); scene.add(hemi,sunL,sunL.target);
const shapeH=u=>u<0?mix(1,.6,smooth(0,-1.6,u)):u<9?mix(1,.5,smooth(2.6,9,u)):mix(.5,.04,smooth(9,22,u));
const DEP=.74;
// Im bliżej łamania, tym mocniej ściana jest wydrążona pod granią
const hollow=u=>.17*smooth(4.5,1,u)*smooth(-1.6,-.2,u);
// Punkt na powierzchni; y<0 to lot nad granią, y>H to płaska woda przed falą
function surf(x,y,out){
  const H=R.H,u=(x-R.curl)/(H*.36),h=H*R.rise*shapeH(u),D=H*DEP,s=y/H;
  if(y<=0)return out.set(x,h-y,-y*.12);
  if(s>=1)return out.set(x,0,D+(y-H));
  const p=s*Math.PI/2;return out.set(x,h*(1-Math.sin(p)),D*(1-Math.cos(p))-H*hollow(u)*R.peel*Math.sin(s*Math.PI));
}
const _a=new V3,_b=new V3,_c=new V3,_t=new V3,_n=new V3;
function normal(x,y,out){const q=Math.max(y,1);surf(x,q+4,_a);surf(x,Math.max(0,q-4),_b);_a.sub(_b);surf(x+8,q,_b);surf(x-8,q,_c);_b.sub(_c);return out.crossVectors(_a,_b).normalize()}

const NOISE=`
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return ns(p)*.55+ns(p*2.1+7.)*.3+ns(p*4.3+3.)*.15;}`;
const U={t:{value:0},H:{value:600},off:{value:0},cl:{value:new C3},cm:{value:new C3},cd:{value:new C3},fog:{value:new C3},sun:{value:new C3},sd:{value:new V3(0,1,0)},peel:{value:1},alpha:{value:.8},
  top:{value:new C3},hor:{value:new C3},stars:{value:0},light:{value:1},eye:{value:new V3}};
const VS=`attribute vec2 aS;varying vec3 vP;varying vec3 vN;varying vec2 vS;void main(){vP=position;vN=normal;vS=aS;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const water=new THREE.ShaderMaterial({uniforms:U,vertexShader:VS,side:THREE.DoubleSide,fragmentShader:NOISE+`
uniform float t,H,peel,light;uniform vec3 cl,cm,cd,fog,sun,sd,eye;varying vec3 vP;varying vec3 vN;varying vec2 vS;
void main(){
  float s=vS.x,u=vS.y,h=clamp(vP.y/H,0.,1.),x=mod(vP.x,40000.);
  vec3 v=normalize(eye-vP);float dist=length(eye-vP);
  // woda płynie z płaskiej części w górę ściany
  float fl=s*2.2+t*.95;
  float b=ns(vec2(x*.011,fl*.8)),f2=ns(vec2(x*.045+b*2.,fl*1.5));
  vec3 n=normalize(vN+vec3((b-.5)*.45+(f2-.5)*.25,0.,(f2-.5)*.2));
  vec3 c=mix(cd,cm,smoothstep(.0,.55,h+(b-.5)*.22));c=mix(c,cl,smoothstep(.5,1.02,h+(f2-.5)*.16));
  c*=.86+.22*dot(n,sd);
  float fr=pow(1.-max(dot(n,v),0.),3.);c=mix(c,fog,fr*.34);
  // smugi ciągnące się w górę ściany
  float near=1.-smoothstep(H*2.,H*5.,dist);
  float ln=smoothstep(.74,.8,f2)*smoothstep(1.5,.7,s)*near;c=mix(c,cl,ln*.38);
  // koronka piany na płaskiej wodzie i przy pianie
  float lace=fb(vec2(x*.012,s*4.4+t*2.));float w=1.-smoothstep(.0,.035,abs(lace-.5));
  float where=smoothstep(.72,1.05,s)*.5+smoothstep(3.2,.4,u)*.35;c=mix(c,vec3(.96,1.,.99),w*where*near);
  float sp=pow(max(dot(reflect(-sd,n),v),0.),60.);c+=sun*sp*.55*light;
  // grań
  float cr=smoothstep(.05,.0,s+(fb(vec2(x*.03,t*2.))-.5)*.09)*smoothstep(-.3,-.02,s);c=mix(c,vec3(.97,1.,.99),cr*smoothstep(16.,4.,u)*.95);
  // biała woda za linią łamania
  float nf=fb(vec2(x*.013-t*.5,s*3.5-t*1.6));
  float ww=smoothstep(.12,-.16,u+(nf-.5)*.7)*smoothstep(1.75,1.2,s+(nf-.5)*.5)*smoothstep(-.9,-.3,s)*peel;
  vec3 wc=mix(mix(cm,vec3(.8,.92,.94),.75),vec3(1.),smoothstep(.3,.62,nf))*(.86+.14*n.y);c=mix(c,wc*mix(1.,light,.35),ww);
  c=mix(c,fog,smoothstep(H*3.5,H*13.,dist)*.92);
  gl_FragColor=vec4(c,1.);}`});
const NX=170,NB=7,NF=20,NL=11,NV=NB+NF+NL;
const grid=(nx,nv,mat)=>{const G=new THREE.BufferGeometry(),n=nx*nv,ix=[];for(let i=0;i<nx-1;i++)for(let j=0;j<nv-1;j++){const a=i*nv+j;ix.push(a,a+1,a+nv,a+1,a+nv+1,a+nv)}
  for(const[k,s]of[['position',3],['normal',3],['aS',2]])G.setAttribute(k,new THREE.BufferAttribute(new Float32Array(n*s),s).setUsage(THREE.DynamicDrawUsage));G.setIndex(ix);const m=new THREE.Mesh(G,mat);m.frustumCulled=false;scene.add(m);return m};
const wave=grid(NX,NV,water);
const far=new THREE.Mesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),new THREE.ShaderMaterial({uniforms:U,vertexShader:`varying vec3 vP;void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader:NOISE+`uniform float t,H;uniform vec3 cm,cd,fog,eye,cl;varying vec3 vP;void main(){float d=length(eye-vP);vec2 p=vec2(mod(vP.x,40000.)*.006,vP.z*.02+t*.6);float n=fb(p);vec3 c=mix(cd,cm,.12+n*.3);c=mix(c,cl,smoothstep(.66,.72,n)*.3*(1.-smoothstep(H*2.,H*5.,d)));c=mix(c,fog,smoothstep(H*3.,H*13.,d)*.92);gl_FragColor=vec4(c,1.);}`}));
far.scale.set(26000,1,26000);far.frustumCulled=false;scene.add(far);
// Lecąca warga fali
const curtain=new THREE.ShaderMaterial({uniforms:U,vertexShader:VS,side:THREE.DoubleSide,transparent:true,depthWrite:false,fragmentShader:NOISE+`
uniform float t,alpha,light;uniform vec3 cl,cm,sd;varying vec3 vP;varying vec3 vN;varying vec2 vS;
void main(){float q=vS.x,e=vS.y,x=mod(vP.x,40000.);float l=ns(vec2(x*.05,q*2.5-t*2.2)),k=fb(vec2(x*.03,q*6.-t*4.));
 vec3 c=mix(cl,cm,.25+.45*q)*(.9+.2*abs(dot(normalize(vN),sd)));c=mix(c,vec3(1.),smoothstep(.6,.75,l)*.35);
 float st=ns(vec2(x*.022,q*1.2-t*1.6));c=mix(c,vec3(.86,1.,.97),smoothstep(.45,.8,st)*.3);float ed=smoothstep(.62,.95,q+(k-.5)*.6);c=mix(c,vec3(.98,1.,1.)*mix(1.,light,.3),max(ed,smoothstep(.12,.0,q)*.8));
 float fray=1.-smoothstep(.86,1.,q+(k-.5)*.35)*.75;gl_FragColor=vec4(c,max(ed*.95,alpha)*e*fray);}`});
const LX=72,LQ=16,lipM=grid(LX,LQ,curtain);lipM.renderOrder=3;

function meshes(t){
  const H=R.H,L=H*.36,D=H*DEP,P=wave.geometry.attributes.position,S=wave.geometry.attributes.aS,pa=P.array,sa=S.array;let k=0,q=0;
  const bo=boat(),x0=bo?R.x-H*4.6:cam.position.x-H*.9;
  for(let i=0;i<NX;i++){
    const f=i/(NX-1),x=x0+H*(bo?f*9+Math.pow(f,4)*8:f*3.9+Math.pow(f,3)*11),u=(x-R.curl)/L,h=H*R.rise*shapeH(u),fo=smooth(.1,-.5,u)*R.peel,ho=H*hollow(u)*R.peel;
    for(let j=0;j<NV;j++){
      let s,y,z;
      if(j<NB){const w=(1-j/NB);s=-w*1.6;z=-w*w*H*1.9;y=h*Math.exp(-w*w*5)}
      else if(j<NB+NF){s=(j-NB)/(NF-1);const p=s*Math.PI/2;y=h*(1-Math.sin(p));z=D*(1-Math.cos(p))-ho*Math.sin(s*Math.PI)}
      else{const w=(j-NB-NF+1)/NL;s=1+w*w*2.2;z=D+(s-1)*H;y=0}
      y+=(Math.sin(x*.013+t*1.7+s*5)+Math.sin(x*.031-t*2.3+s*9))*H*.004*(s>.02||s<0?1:.6);
      if(fo>0&&s>-.6&&s<1.35){const b=Math.sin((s+.6)/1.95*Math.PI),n=Math.sin(x*.035+t*5+s*8)*Math.sin(x*.019-t*3+s*15);z+=fo*b*H*(.2+n*.06);y+=fo*b*H*(.1+n*.05)*smooth(0,.45,s)}
      pa[k++]=x;pa[k++]=y-(s>1?2*(s-1):0);pa[k++]=z;sa[q++]=s;sa[q++]=u;
    }}
  P.needsUpdate=S.needsUpdate=true;norms(wave.geometry,NX,NV);
  // Warga: im bliżej piany, tym dalej doleciała
  const lp=lipM.geometry.attributes.position.array,ls=lipM.geometry.attributes.aS.array;k=q=0;
  for(let i=0;i<LX;i++){
    const u=boat()?mix(-.9,3.3,i/(LX-1)):mix(-.55,1.55,i/(LX-1)),x=R.curl+u*L,h=H*R.rise*shapeH(u),pr=(boat()?Math.pow(clamp((3.3-u)/3.3,0,1),1.55):Math.pow(clamp((1.55-u)/1.5,0,1),1.25))*R.peel;
    for(let j=0;j<LQ;j++){const e=j/(LQ-1),a=e*pr,wob=(Math.sin(x*.05+t*9)+Math.sin(x*.023-t*6))*H*.006*e;
      lp[k++]=x-a*L*.25;lp[k++]=h*(1+.13*a-1.13*a*a)+wob+2;lp[k++]=D*1.02*a*(1.15-.15*a)+wob;ls[q++]=e;ls[q++]=(boat()?smooth(-.9,-.3,u)*smooth(0,.05,pr):smooth(-.55,-.2,u)*smooth(0,.12,pr))}}
  lipM.geometry.attributes.position.needsUpdate=lipM.geometry.attributes.aS.needsUpdate=true;norms(lipM.geometry,LX,LQ);
}
function norms(G,nx,nv){const p=G.attributes.position.array,n=G.attributes.normal.array;
  for(let i=0;i<nx;i++)for(let j=0;j<nv;j++){const a=(Math.min(i+1,nx-1)*nv+j)*3,b=(Math.max(i-1,0)*nv+j)*3,c=(i*nv+Math.min(j+1,nv-1))*3,d=(i*nv+Math.max(j-1,0))*3,
    ax=p[a]-p[b],ay=p[a+1]-p[b+1],az=p[a+2]-p[b+2],bx=p[c]-p[d],by=p[c+1]-p[d+1],bz=p[c+2]-p[d+2];
    let x=by*az-bz*ay,y=bz*ax-bx*az,z=bx*ay-by*ax;const l=Math.hypot(x,y,z)||1,o=(i*nv+j)*3;n[o]=x/l;n[o+1]=y/l;n[o+2]=z/l}
  G.attributes.normal.needsUpdate=true}

/* ---------- niebo i brzeg ---------- */
const sky=new THREE.Mesh(new THREE.SphereGeometry(12000,24,16),new THREE.ShaderMaterial({uniforms:U,side:THREE.BackSide,depthWrite:false,vertexShader:`varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:NOISE+`uniform vec3 top,hor,sun,sd;uniform float t,stars;varying vec3 vD;void main(){vec3 d=normalize(vD);float y=max(d.y,0.);vec3 c=mix(hor,top,pow(smoothstep(0.,.75,y),.75));
  float a=acos(clamp(dot(d,sd),-1.,1.));c=mix(c,sun,smoothstep(.36,.0,a)*.35+smoothstep(.19,.185,a)*.22);c=mix(c,sun,smoothstep(.105,.1,a));
  vec2 p=vec2(atan(d.x,-d.z)*4.,y*13.);float n=fb(p+vec2(t*.012,0.));float cl=smoothstep(.56,.62,n)*smoothstep(.03,.12,y)*smoothstep(.75,.3,y);c=mix(c,mix(hor,vec3(1.),.45*(1.-stars)),cl*.7*(1.-stars*.6));
  vec2 g=floor(d.xy*170.);c+=stars*step(.996,hash(g))*smoothstep(.05,.3,y)*(1.-cl);gl_FragColor=vec4(c,1.);}`}));
sky.renderOrder=-1;scene.add(sky);
const land3=new THREE.Group(),hillM=new THREE.MeshBasicMaterial(),hillM2=new THREE.MeshBasicMaterial();
for(const[x,z,r,h,m]of[[7600,-2600,1900,620,hillM2],[7300,-900,1500,430,hillM2],[6700,500,1500,520,hillM],[6500,2300,1800,760,hillM],[5600,3900,1700,620,hillM]]){const o=new THREE.Mesh(new THREE.SphereGeometry(1,20,10),m);o.position.set(x,-40,z);o.scale.set(r,h,r);land3.add(o)}
{const L=(r1,r2,h,y,c)=>{const o=new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,h,14),new THREE.MeshBasicMaterial({color:c}));o.position.set(5700,y,-250);land3.add(o)};
 for(let i=0;i<5;i++)L(74-i*6,80-i*6,120,260+i*120,i%2?'#d8342a':'#f4fbf8');L(60,60,26,810,'#d8342a');L(34,34,70,850,'#ffdf5e');L(4,56,60,912,'#d8342a')}
scene.add(land3);

/* ---------- modele ---------- */
const mat=(c,o)=>new THREE.MeshLambertMaterial({color:c,...o}), sph=new THREE.SphereGeometry(1,14,10), cyl=new THREE.CylinderGeometry(1,1,1,10);
const white=mat('#ffffff',{emissive:'#6f8f96'});
const M=(geo,m,p=[0,0,0],s=[1,1,1],r=[0,0,0])=>{const o=new THREE.Mesh(geo,m);o.position.set(...p);o.scale.set(...s);o.rotation.set(...r);return o};
const G=(...c)=>{const o=new THREE.Group();o.add(...c);return o};
const foamRing=r=>G(...Array.from({length:9},(_,i)=>M(sph,white,[Math.cos(i/9*TAU)*r,0,Math.sin(i/9*TAU)*r*.8],[r*.32,r*.2,r*.32])));
const fan=new THREE.Shape();fan.moveTo(0,-20);fan.lineTo(-9,-16);fan.quadraticCurveTo(-31,0,-20,13);fan.quadraticCurveTo(0,31,20,13);fan.quadraticCurveTo(31,0,9,-16);fan.lineTo(0,-20);
const fin=new THREE.Shape();fin.moveTo(-36,-14);fin.quadraticCurveTo(-22,40,24,58);fin.quadraticCurveTo(10,28,30,-14);fin.lineTo(-36,-14);
const ext=(s,d)=>new THREE.ExtrudeGeometry(s,{depth:d,bevelEnabled:true,bevelSize:2,bevelThickness:2,bevelSegments:1}).translate(0,0,-d/2);
const coral=mat('#ff7f57',{emissive:'#7a2c14'}),cream=mat('#fff1dc',{emissive:'#6b6050'}),red=mat('#e0382c',{emissive:'#4a0d08'}),yel=mat('#ffcb2e',{emissive:'#6b4a00'});
const PROTO={
 shell:G(M(ext(fan,6),coral),...[-13,-5,5,13].map(a=>M(cyl,cream,[a*.55,2,0],[1.6,30,7],[0,0,-a*.028]))),
 rock:G(M(new THREE.IcosahedronGeometry(1,1),mat('#33444d',{flatShading:true}),[0,8,0],[52,50,42]),M(new THREE.IcosahedronGeometry(1,0),mat('#4d626b',{flatShading:true}),[-28,4,14],[30,30,26]),foamRing(56)),
 log:G(M(cyl,mat('#7a4c2b'),[0,6,0],[17,110,17],[0,0,Math.PI/2]),M(cyl,mat('#e0b585'),[55.5,6,0],[14,2,14],[0,0,Math.PI/2]),M(cyl,mat('#e0b585'),[-55.5,6,0],[14,2,14],[0,0,Math.PI/2]),foamRing(44)),
 buoy:G(M(new THREE.CylinderGeometry(9,27,56,14),red,[0,26,0]),M(new THREE.CylinderGeometry(16,20.5,15,14),white,[0,31,0]),M(sph,yel,[0,60,0],[10,10,10]),foamRing(32)),
 fin:G(M(ext(fin,7),mat('#4a5d69')),foamRing(34)),
 ring:G(...Array.from({length:8},(_,i)=>M(new THREE.TorusGeometry(28,9,8,6,TAU/8),i%2?white:red,[0,26,0],[1,1,1],[0,0,i*TAU/8]))),
 gull:G(M(sph,white,[0,0,0],[22,10,10]),M(sph,white,[20,7,0],[9,8,8]),M(new THREE.ConeGeometry(4,14,6),yel,[32,6,0],[1,1,1],[0,0,-Math.PI/2]),M(new THREE.BoxGeometry(18,3,48).translate(0,0,24),white),M(new THREE.BoxGeometry(18,3,48).translate(0,0,-24),white))};
const drop=o=>{if(o.m){scene.remove(o.m);o.m=null}};
const _m=new THREE.Matrix4,_q=new THREE.Quaternion,_f=new V3,_u=new V3,_r=new V3,UP=new V3(0,1,0);
function placeObjs(){for(const o of objs){
  if(!o.m){o.m=PROTO[o.k].clone();scene.add(o.m)}
  surf(o.x,o.y,o.m.position);normal(o.x,Math.max(o.y,1),_n);
  if(o.k==='shell'){o.m.position.addScaledVector(_n,24);o.m.rotation.set(0,(boat()?.45:-.9)+Math.sin(o.t*3)*.5,0);o.m.scale.setScalar(1.15)}
  else if(o.k==='gull'){const w=Math.sin(o.t*(o.hit?24:9))*.6;o.m.children[3].rotation.x=-w;o.m.children[4].rotation.x=w;o.m.position.z+=20;o.m.scale.setScalar(1.35)}
  else{_u.copy(_n).multiplyScalar(.55).add(_t.set(0,.6,0)).normalize();o.m.quaternion.setFromUnitVectors(UP,_u);o.m.position.addScaledVector(_n,6);if(o.k==='buoy')o.m.rotateZ(Math.sin(o.t*3)*.15);if(o.k==='ring')o.m.position.addScaledVector(_n,10)}
}}

// Surfer z prostych brył; stawy liczone co klatkę
const man=new THREE.Group();scene.add(man);
const skin=mat('#e6b08c'),blue=mat('#6f88b5'),blueD=mat('#566d98'),cord=mat('#94683c'),shoe=mat('#4a2f1d'),hairM=mat('#b17c44'),wool=mat('#5a463c'),woolL=mat('#745c50');
const limbs=[],limb=(m,r)=>{const c=new THREE.Mesh(cyl,m),j=new THREE.Mesh(sph,m);man.add(c,j);j.scale.setScalar(r);const l=(ax,ay,az,bx,by,bz)=>{_a.set(ax,ay,az);_b.set(bx,by,bz);j.position.copy(_b);c.position.addVectors(_a,_b).multiplyScalar(.5);_c.subVectors(_b,_a);const n=_c.length()||1;c.scale.set(r,n,r);c.quaternion.setFromUnitVectors(UP,_c.divideScalar(n))};limbs.push(l);return l};
const legs=[0,1].map(()=>[limb(cord,7.5),limb(cord,6.5)]),arms=[0,1].map(i=>[limb(i?blue:blueD,6),limb(i?blue:blueD,5.2)]),torso=limb(blue,12.5),hair=Array.from({length:5},()=>limb(hairM,3));
const feet=[0,1].map(()=>{const o=M(sph,shoe,[0,0,0],[6,4,11]);man.add(o);return o}),hands=[0,1].map(()=>{const o=M(sph,skin,[0,0,0],[5,5,5]);man.add(o);return o});
const headG=G(M(sph,skin,[0,0,0],[10,11,10]),M(new THREE.SphereGeometry(1,16,10,0,TAU,0,1.75),wool,[0,2,1],[11.6,12.6,11.6]),M(new THREE.TorusGeometry(10.9,2.3,8,18),woolL,[0,1.5,1],[1,1,1],[Math.PI/2,0,0]),M(sph,mat('#6b4527'),[0,-7,-6.5],[5.5,5,4.5]),M(sph,mat('#0b2c3d'),[3.6,-1.2,-9.4],[1.4,1.4,1.4]),M(sph,mat('#0b2c3d'),[-3.6,-1.2,-9.4],[1.4,1.4,1.4]));man.add(headG);
const deck=new THREE.Shape();deck.moveTo(70,0);deck.quadraticCurveTo(38,18,-6,17);deck.quadraticCurveTo(-44,15,-56,6);deck.lineTo(-56,-6);deck.quadraticCurveTo(-44,-15,-6,-17);deck.quadraticCurveTo(38,-18,70,0);
const deckG=new THREE.ExtrudeGeometry(deck,{depth:3,bevelEnabled:true,bevelSize:1.5,bevelThickness:1.5,bevelSegments:2,curveSegments:16}).rotateX(-Math.PI/2);
{const p=deckG.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i);p.setY(i,p.getY(i)+(x>20?Math.pow((x-20)/50,2)*13:0)+(x<-35?Math.pow((x+35)/21,2)*3:0))}deckG.computeVertexNormals()}
const bMat=mat('#d8342a'),bStr=mat('#ffffff');man.add(M(deckG,bMat),M(new THREE.BoxGeometry(92,1.4,3),bStr,[-8,5,0]),...[-9,0,9].map(z=>M(ext(fin,1),shoe,[-44,-6,z],[.28,-.28,1])));
const buoyRing=PROTO.ring.clone();buoyRing.scale.set(.62,.62,.62);man.add(buoyRing);
let mu=new V3(0,1,0),mf=new V3(1,0,0);
function pose(dt){
  const c=R.air?.95:R.crouch*.85+.1,st=smooth(0,1,R.stand),sw=Math.sin(time*7)*2,J=(a,b)=>a.map((v,i)=>mix(v,b[i],st)),w=R.stroke*Math.PI+time*(R.ph==='paddle'?3:0);
  const bl=kind==='big'&&!R.demo?clamp(R.bal,-1.1,1.1)*st:0,bt=boat(),tilt=p=>{p[bt?0:2]+=bl*p[1]*.62;p[1]-=Math.abs(bl)*p[1]*.12;return p};
  const hip=J([-14,13,0],[-5-c*4,42-c*15,6+c*5]),sh=J([16,19,0],[5+c*7,72-c*22,-c*12]),hd=J([31,29,0],[9+c*10,92-c*25,-3-c*14]);if(bl){tilt(hip);tilt(sh);tilt(hd)}
  for(const i of[0,1]){const e=i?1:-1,ft=J([-54,10,e*6],[e*23-1,8,0]),kn=J([-34,11,e*6],[e*17+(i?3:-2),27-c*3,-9-c*4]);
    legs[i][0](...hip,...kn);legs[i][1](...kn,...ft);feet[i].position.set(ft[0],ft[1]-1,ft[2]-2);
    const ph=w+i*Math.PI,ha=J([18+Math.cos(ph)*22,12+Math.sin(ph)*16,e*21],R.air?(i?[26,12,-14]:[-34,sh[1]+22,10]):(i?[39+c*3,sh[1]-3-sw,-15]:[-32,sh[1]+4+sw,10]));if(bl){ha[bt?0:2]+=bl*26;ha[1]+=(i?1:-1)*bl*26+Math.sin(time*13+i*2)*7*Math.abs(bl)}const el=J([16,20,e*19],[(ha[0]+sh[0])/2+(i?2:-3),(ha[1]+sh[1])/2-7,(ha[2]+sh[2])/2+3]);
    const so=[sh[0]+e*8*st,sh[1]-2,sh[2]+e*8*(1-st)];arms[i][0](...so,...el);arms[i][1](...el,...ha);hands[i].position.set(...ha)}
  torso(...hip,...sh);headG.position.set(...hd);headG.rotation.set(0,mix(-Math.PI/2,-.85,st),0);
  hair.forEach((h,i)=>{const z=(i-2)*4,wv=Math.sin(time*10+i*1.4)*3.5;h(hd[0]-7,hd[1]-3,hd[2]+z+3,hd[0]-19,hd[1]-15+wv+Math.abs(i-2)*2,hd[2]+z*1.35+6)});
  buoyRing.visible=!!R.shield;buoyRing.position.set(hip[0],hip[1]+4,hip[2]);buoyRing.rotation.x=Math.PI/2;buoyRing.children.forEach(k=>k.position.y=0);
  // Ustawienie na powierzchni
  surf(R.x,R.y,man.position);const a=R.a;
  if(R.ph==='paddle'){normal(R.x,R.y,_n);_f.set(.35,0,1)}
  else if(R.air||R.dead){_f.set(Math.cos(a),-Math.sin(a),0);_n.set(Math.sin(a),Math.cos(a),.35)}
  else{normal(R.x,R.y,_n);surf(R.x,Math.max(R.y,2)+6,_t);surf(R.x,Math.max(R.y,2)-2,_r);_t.sub(_r).normalize();_f.set(Math.cos(a),0,0).addScaledVector(_t,Math.sin(a));if(kind==='big'&&!R.demo)_n.multiplyScalar(.45).add(_t.set(0,.65,0))}
  const k=Math.min(1,dt*(R.air||R.dead?22:13));mu.lerp(_n.normalize(),k).normalize();mf.lerp(_f.normalize(),k);
  _f.copy(mf).addScaledVector(mu,-mf.dot(mu)).normalize();_r.crossVectors(_f,mu);_m.makeBasis(_f,mu,_r);man.quaternion.setFromRotationMatrix(_m);
  man.position.addScaledVector(mu,3);man.scale.setScalar(R.size&&kind==='big'?1.45*Math.pow(5/R.size,.42):1.12*Math.pow(R.H/600,.45));if(bl)bt?man.rotateZ(-bl*.32):man.rotateX(bl*.3);if(bt&&R.ph!=='paddle')man.scale.z*=-1;
  man.visible=!(R.safe>0&&R.safe<9&&Math.sin(time*30)>.3)&&!(R.dead&&R.deadT>.9);
}

// Rozbryzgi i kłęby piany
const inst=(n,m)=>{const o=new THREE.InstancedMesh(new THREE.SphereGeometry(1,12,9),m,n);o.frustumCulled=false;scene.add(o);return o},spray=inst(260,white);
function splash(x,y,n,sp){surf(x,y,_t);normal(x,y,_n);for(let i=0;i<n&&parts.length<255;i++){const v=rnd(.25,1)*sp;parts.push({x:_t.x+rnd(-14,14),y:_t.y+rnd(0,8),z:_t.z+rnd(-8,8),vx:rnd(-.5,.7)*sp,vy:v*(.45+_n.y*.4),vz:v*_n.z*rnd(.1,.8),r:rnd(3,9),t:0,l:rnd(.35,.9)})}}
function particles(dt){for(const p of parts){p.t+=dt;p.vy-=620*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt}parts=parts.filter(p=>p.t<p.l);for(const m of spits){m.t+=dt;if(m.t>0){m.x+=m.vx*dt;m.y+=m.vy*dt;m.z+=m.vz*dt;m.vx*=1-dt*.5}else m.x+=R.v*dt}spits=spits.filter(m=>m.t<m.l);for(const f of floats){f.t+=dt;f.up+=40*dt}floats=floats.filter(f=>f.t<1.6)}
function puffDraw(){
  let i=0;for(const p of parts){const s=p.r*(1-p.t/p.l)*(1+p.t)*R.H/600;_m.makeScale(s,s,s).setPosition(p.x,p.y,p.z);spray.setMatrixAt(i++,_m)}spray.count=i;spray.instanceMatrix.needsUpdate=true;
  // Obłoki: wybuch piany za wargą, strzępy z grani i para wydmuchiwana z tuby
  const H=R.H,L=H*.36,D=H*DEP,A=mistG.attributes,P=A.position.array,Q=A.aM.array;let n=0;_f.subVectors(man.position,cam.position);const fl=_f.length()||1;
  const put=(x,y,z,rad,al,seed)=>{if(n>=MN)return;_a.set(x,y,z).sub(cam.position);const d=_a.length(),t=clamp(_a.dot(_f)/fl,0,fl*1.02);al*=smooth(H*.06,H*.3,_a.addScaledVector(_f,-t/fl).length())*(boat()?smooth(H*.25,H*.7,d):smooth(H*.7,H*1.5,d)*.8);
    P[n*3]=x;P[n*3+1]=y;P[n*3+2]=z;Q[n*3]=rad;Q[n*3+1]=al*R.peel;Q[n*3+2]=seed;n++};
  for(let j=0;j<120;j++){const h1=(j*.61803)%1,h2=(j*.7548)%1,h3=(j*.5698)%1,ph=(h3+time*(.32+h1*.25))%1,back=h1*h1*7+.15,x=R.curl-L*(back-.25)+Math.sin(j*3)*L*.12,gr=smooth(0,1.6,back);
    put(x,H*(.03+ph*(.16+gr*(.55+.5*h2))),D*(1.02+.22*h2-ph*gr*.5),H*(.07+.12*ph+.11*gr)*(.8+.5*h2),Math.sin(Math.min(1,ph*1.15+.08)*Math.PI)*.95,j*1.7)}
  for(let j=0;j<46;j++){const h1=(j*.61803)%1,h2=(j*.7548)%1,ph=(h2+time*.7)%1,u=-.2+h1*7,x=R.curl+u*L-ph*L*.5;
    put(x,H*R.rise*shapeH(u)*(1.0+ph*.13),-H*.1*ph,H*(.022+.05*ph),(1-ph)*ph*2.2*smooth(7,3,u),j*2.3)}
  for(const m of spits)put(m.x,m.y,m.z,m.r*(1+Math.max(0,m.t)*2.4),Math.sin(clamp(m.t/m.l,0,1)*Math.PI)*.6,m.s);
  mistG.setDrawRange(0,n);A.position.needsUpdate=A.aM.needsUpdate=true}
// Tuba kończy się podmuchem: powietrze wyrzuca parę w stronę kanału
function spit(){const H=R.H;for(let i=0;i<34;i++)spits.push({x:R.curl+rnd(-.1,.2)*H,y:H*rnd(.12,.5),z:H*rnd(.08,.4),vx:R.v+H*rnd(.5,1.7),vy:H*rnd(-.05,.22),vz:H*rnd(0,.35),r:H*rnd(.05,.12),t:-rnd(0,.25),l:rnd(.7,1.4),s:rnd(0,90)});if(ac&&!R.demo)hiss(ac.currentTime,1.1,.4,1100)}
const MN=210,mistG=new THREE.BufferGeometry();mistG.setAttribute('position',new THREE.BufferAttribute(new Float32Array(MN*3),3));mistG.setAttribute('aM',new THREE.BufferAttribute(new Float32Array(MN*3),3));
U.px={value:800};
const mist=new THREE.Points(mistG,new THREE.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,vertexShader:`attribute vec3 aM;uniform float px;varying vec3 vM;void main(){vM=aM;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(aM.x*2.*px/-m.z,460.);}`,
  fragmentShader:NOISE+`uniform float t,light;uniform vec3 fog,cm;varying vec3 vM;void main(){vec2 p=gl_PointCoord*2.-1.;float n=fb(p*1.7+vM.z+vec2(0.,t*.35)),d=length(p)+(n-.5)*1.1,a=smoothstep(.95,.25,d)*vM.y;if(a<.01)discard;
  float sh=clamp(.62-p.y*.4+(n-.5)*1.3,0.,1.);vec3 c=mix(mix(cm,vec3(.74,.84,.88),.8),vec3(1.),sh);c=mix(c,fog,.12)*mix(1.,light,.4);gl_FragColor=vec4(c,a);}`}));mist.frustumCulled=false;mist.renderOrder=4;scene.add(mist);
// Ślad deski
const TN=56,tG=new THREE.BufferGeometry();tG.setAttribute('position',new THREE.BufferAttribute(new Float32Array(TN*6),3));tG.setAttribute('color',new THREE.BufferAttribute(new Float32Array(TN*8),4));
{const ix=[];for(let i=0;i<TN-1;i++){const a=i*2;ix.push(a,a+1,a+2,a+1,a+3,a+2)}tG.setIndex(ix)}
const tM=new THREE.Mesh(tG,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,side:THREE.DoubleSide,depthWrite:false}));tM.frustumCulled=false;tM.renderOrder=1;scene.add(tM);
function trailDraw(){const p=tG.attributes.position.array,c=tG.attributes.color.array,n=trail.length;for(let i=0;i<TN;i++){const a=trail[Math.max(0,n-1-i*3)]||{x:R.x,y:R.y,on:0},b=trail[Math.max(0,n-4-i*3)]||a,f=i/TN,w=(5+f*26)*R.H/600;let dx=a.x-b.x,dy=a.y-b.y;const l=Math.hypot(dx,dy)||1;dx/=l;dy/=l;
    for(const e of[0,1]){const q=e?1:-1,X=a.x-dy*w*q,Y=Math.max(1,a.y+dx*w*q);surf(X,Y,_t);normal(X,Y,_n);_t.addScaledVector(_n,5);const o=(i*2+e)*3;p[o]=_t.x;p[o+1]=_t.y;p[o+2]=_t.z;const k=(i*2+e)*4;c[k]=c[k+1]=c[k+2]=1;c[k+3]=a.on&&i*3<n-4?(1-f)*.75:0}}
  tG.attributes.position.needsUpdate=tG.attributes.color.needsUpdate=true}

/* ---------- kamera i klatka ---------- */
let dpr=1;
function resize(){dpr=Math.min(devicePixelRatio||1,2);W=innerWidth;Ht=innerHeight;ren.setPixelRatio(dpr);ren.setSize(W,Ht,false);ov.width=W*dpr;ov.height=Ht*dpr;cam.aspect=W/Ht}
addEventListener('resize',resize);resize();
const cp=new V3,ct=new V3,wp=new V3,wt=new V3;let snapCam=true,vo=0,palT=-1;
const pal={},want=k=>DAYS[dayI].w[k];
function palette(dt){const D=DAYS[dayI],k=palT<0?1:Math.min(1,dt*1.5);palT=0;const L=(u,c)=>u.value.lerp(_col.set(c),k);
  L(U.cl,want(0));L(U.cm,want(1));L(U.cd,want(2));L(U.top,D.sky[0]);L(U.hor,D.sky[1]);L(U.fog,D.sky[1]);L(U.sun,D.sun);U.stars.value=mix(U.stars.value,D.stars||0,k);U.light.value=mix(U.light.value,D.light,k);U.rain=mix(U.rain||0,D.rain||0,k);
  if(boat())_t.set(.12,D.sy+.14,-.9).normalize();else _t.set(.86,D.sy,-.42).normalize();U.sd.value.lerp(_t,k).normalize();hemi.color.set('#ffffff').lerp(U.top.value,.25);hemi.intensity=.35+.45*U.light.value;sunL.color.copy(U.sun.value);sunL.intensity=.75*U.light.value;
  hillM.color.lerp(_col.set(D.hill),k);hillM2.color.copy(hillM.color).lerp(U.hor.value,.45);bMat.color.set(R.b.c[0]);bStr.color.set(R.b.c[1])}
const _col=new C3;
function camera(dt){
  const H=R.H,D=H*DEP,wide=smooth(.6,1.7,W/Ht);surf(R.x,R.y,_t);
  if(R.ph==='paddle'){ // z boku, żeby było widać nadciągającą falę
    wp.set(R.x-H*.75,_t.y+H*.42,_t.z+H*.95);wt.set(R.x+H*.12,_t.y*.7+H*.16,_t.z-H*.35)}
  else{
    const tube=R.inTube?1:0,up=Math.max(0,-R.y),dz=_t.z-D*.3,hi=smooth(.55,0,R.y/H); // hi: jak wysoko na ścianie
    wp.set(R.x-H*mix(1.2,1.08,wide)+tube*H*.12,H*(.6+tube*-.1)+up*.35+(_t.y-H*.5)*.22,D+H*mix(.3,.34,wide)-tube*H*.1+dz*.3);
    wt.set(R.x+H*(mix(.2,.56,wide)-hi*mix(.52,.3,wide)),H*.34+(_t.y-H*.45)*.42+up*.3,D*.5+dz*.6);
    if(mode==='menu'&&!boat()){wt.x-=H*mix(.3,.62,wide);wt.y+=H*.12}
    if(R.ph==='out'||R.dead){wp.y+=H*.1;wt.x=R.x;wt.y=_t.y*.7+H*.1}}
  let fov=mix(66,56,wide);
  if(boat()){ // z łodzi: nisko, przed surferem, obiektyw patrzy w oko tuby
    const big=kind==='big'&&!R.demo,q=big?clamp((R.size-5)/27,0,1):0,out=R.ph==='out',pad=R.ph==='paddle';
    R.view=mix(R.view??.42,out?1.0:R.inTube?.86:R.air?.3:pad?.35:big?.55+.1*Math.sin(R.T*.35):.42,Math.min(1,dt*(R.inTube?2.6:1.5)));
    const up=Math.max(0,-R.y),an=R.view,di=H*mix(2.15,1.85,wide)*(R.inTube?.74:out?.62:big?mix(.7,.86,q):1),el=H*mix(.2,.12,q)+up*.25;
    wt.set(R.x+H*(pad?.05:mix(.2,.34,wide)*(1-an*.5)),mix(H*.46,_t.y+H*.1,R.air?.5:out?.6:.4)+up*.12-(big?H*.14*wide:0),mix(D*.3,_t.z,pad?.8:.35));
    wp.set(wt.x+Math.sin(an)*di,Math.max(H*.14,el+_t.y*.12),wt.z+Math.cos(an)*di);fov=mix(54,40,wide)}
  else if(kind==='big'&&!R.demo){const q=clamp((R.size-5)/27,0,1),z=mix(.62,.92,q);wp.sub(_t).multiplyScalar(z).add(_t);wp.y-=R.H*.1*q;wt.y+=R.H*.05*q;wt.sub(_t).multiplyScalar(z).add(_t)}
  const k=snapCam?1:1-Math.exp(-dt*(R.ph==='paddle'?3:6));
  if(!snapCam){const vx=R.x-(R.px??R.x);cp.x+=vx;ct.x+=vx} R.px=R.x;
  cp.lerp(wp,k);ct.lerp(wt,k);snapCam=false;shake*=Math.pow(.02,dt);
  cam.position.copy(cp);if(shake>.3)cam.position.add(_a.set(rnd(-1,1),rnd(-1,1),rnd(-1,1)).multiplyScalar(shake*H/900));
  cam.fov=fov;U.px.value=Ht*dpr/2/Math.tan(fov*Math.PI/360);vo=mix(vo,mode==='menu'?.2:mode==='over'?.12:0,Math.min(1,dt*3));cam.setViewOffset(W,Ht,0,Ht*vo,W,Ht);cam.up.set(0,1,0);cam.lookAt(ct);cam.updateMatrixWorld();
}
function draw(dt){
  palette(dt);camera(dt);U.t.value=time%600;U.H.value=R.H;U.peel.value=R.peel;U.eye.value.copy(cam.position);U.alpha.value=mix(U.alpha.value,boat()?(R.inTube?.4:.88):R.inTube||R.x-R.curl<R.H*.6?.3:.8,Math.min(1,dt*6));
  far.position.set(cam.position.x,-6,cam.position.z);sky.position.copy(cam.position);land3.position.set(cam.position.x,0,boat()?-600:0);land3.rotation.y=boat()?1.15:0;sunL.target.position.copy(man.position);sunL.position.copy(man.position).addScaledVector(U.sd.value,900).add(_a.set(-500,500,900));
  meshes(time);placeObjs();pose(dt);trailDraw();puffDraw();ren.render(scene,cam);overlay();
}
const proj=v=>{v.project(cam);return[(v.x*.5+.5)*W,(-v.y*.5+.5)*Ht,v.z]};
function overlay(){
  g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,W,Ht);
  if(U.rain>.03&&!calm){g.strokeStyle='#eaf5f5';g.globalAlpha=U.rain*.35;g.lineWidth=1.5;g.beginPath();for(let i=0;i<70;i++){const x=((i*97-time*380)%(W+60)+W+60)%(W+60),y=(i*53+time*1200)%Ht;g.moveTo(x,y);g.lineTo(x-9,y+24)}g.stroke();g.globalAlpha=1}
  g.textAlign='center';g.lineJoin='round';
  if(mode==='play'&&!R.dead&&R.ph==='ride')for(const o of objs)if(o.k in WHY&&o.x>R.x+(boat()?120:250)&&o.x<R.x+R.H*2.6){surf(o.x,o.y,_t);_t.y+=95;let[x,y,zz]=proj(_t);if(zz>1||x>W-26){y=clamp(zz>1?Ht*.5:y,170,Ht-120);x=W-26}const s=1+.1*Math.sin(time*14);g.fillStyle='#ffcb2e';g.beginPath();g.moveTo(x,y+18);g.lineTo(x-14*s,y-2);g.lineTo(x-14*s,y-26);g.lineTo(x+14*s,y-26);g.lineTo(x+14*s,y-2);g.fill();g.fillStyle='#0b2c3d';g.font='900 21px Rubik,sans-serif';g.fillText('!',x,y-5)}
  if(floats.length){const[px,py]=proj(_t.copy(man.position).add(_a.set(0,R.H*.17,0)));for(const t of floats){const s=Math.min(1,t.t*7)*Math.min(1,W/520+.12);g.globalAlpha=clamp((1.6-t.t)*3,0,1);g.font=`400 ${t.size*s}px "Rammetto One","Arial Black",sans-serif`;let w=g.measureText(t.txt).width/2+10;if(w*2>W){g.font=`400 ${t.size*s*W/w/2}px "Rammetto One","Arial Black",sans-serif`;w=W/2}const x=clamp(px,w,Math.max(w,W-w)),y=clamp(py,215,Ht*.7)-t.up;g.lineWidth=6;g.strokeStyle='#0b2c3d';g.strokeText(t.txt,x,y);g.fillStyle=t.col;g.fillText(t.txt,x,y)}g.globalAlpha=1}
  if(mode==='play'&&R.ph==='paddle')meter();
  if(mode==='play'&&kind==='big'&&!R.dead)balance();
}
// Równowaga: kropka ma zostać w żółtym polu; strzałki po bokach pokazują, gdzie nacisnąć
function balance(){
  const w=Math.min(420,W-40),x=(W-w)/2,y=Ht-(Ht<480?74:128),m=x+w/2,b=clamp(R.bal,-1,1),need=Math.abs(b)>.22?-Math.sign(b):0;
  const box=(a,b,c)=>{g.fillStyle=c;g.beginPath();g.roundRect(a,y,b-a,22,11);g.fill()};
  g.fillStyle='#0b2c3dcc';g.beginPath();g.roundRect(x-14,y-46,w+28,82,16);g.fill();
  box(x,x+w,'#e8432f');box(x+w*.14,x+w*.86,'#8fd9d0');box(x+w*.38,x+w*.62,'#ffcb2e');
  g.fillStyle='#fff';g.beginPath();g.arc(m+b*w/2,y+11,16,0,TAU);g.fill();g.fillStyle=Math.abs(b)>.7?'#e8432f':'#0b2c3d';g.beginPath();g.arc(m+b*w/2,y+11,9,0,TAU);g.fill();
  g.font='400 19px "Rammetto One","Arial Black",sans-serif';g.fillStyle=R.warn?'#ffcb2e':'#fff';
  g.fillText(R.warn?(R.kdir>0?'Garb! Rzuci w prawo':'Garb! Rzuci w lewo'):need<0?'Naciśnij lewą stronę':need>0?'Naciśnij prawą stronę':'Trzymaj równowagę',W/2,y-15);
  for(const s of[-1,1]){const cx=W/2+s*(W/2-34),cy=Ht*.6,on=dir===s,h=need===s;g.globalAlpha=on?1:h?.75+.25*Math.sin(time*14):.35;g.fillStyle=on||h?'#ffcb2e':'#0b2c3d';g.beginPath();g.arc(cx,cy,on?25:28,0,TAU);g.fill();g.strokeStyle=on||h?'#0b2c3d':'#fff';g.lineWidth=5;g.lineCap='round';g.beginPath();g.moveTo(cx-s*5,cy-10);g.lineTo(cx+s*6,cy);g.lineTo(cx-s*5,cy+10);g.stroke()}
  g.globalAlpha=1;
}
// Miernik: ile masz rozpędu i kiedy wstać
function meter(){
  const w=Math.min(420,W-40),x=(W-w)/2,y=Ht-150,H=R.H,p=v=>x+w*clamp((1.35-v)/1.35,0,1),s=R.y/H,ready=R.pow>=.4,zone=s<ZONE[0];
  const box=(a,b,c,h=22,yy=y)=>{g.fillStyle=c;g.beginPath();g.roundRect(a,yy,Math.max(b-a,2),h,Math.min(11,(b-a)/2));g.fill()};
  g.fillStyle='#0b2c3dcc';g.beginPath();g.roundRect(x-14,y-50,w+28,118,16);g.fill();
  g.fillStyle='#fff';g.font=`400 ${zone?23:19}px "Rammetto One","Arial Black",sans-serif`;g.fillText(zone&&ready?(s<IDEAL[0]?'Wstawaj!':'Jeszcze chwila'):ready?'Dobre tempo':touch?'Stukaj, żeby wiosłować':'Stukaj spację, żeby wiosłować',W/2,y-17);
  box(x,x+w,'#ffffff33');box(p(ZONE[0]),p(ZONE[1]),'#8fd9d0');box(p(IDEAL[0]),p(IDEAL[1]),'#ffcb2e');g.fillStyle='#fff';g.beginPath();g.arc(p(s),y+11,15,0,TAU);g.fill();g.fillStyle='#e8432f';g.beginPath();g.arc(p(s),y+11,9,0,TAU);g.fill();
  box(x,x+w,'#ffffff33',10,y+44);box(x,x+w*Math.max(.02,R.pow),ready?'#8ff0d6':'#e8432f',10,y+44);g.fillStyle='#fff';g.fillRect(x+w*.4-1,y+41,3,16);
}

/* ---------- ekrany ---------- */
const boardSvg=b=>`<svg viewBox="0 0 24 64" aria-hidden="true"><path d="M12 1C21 13 23 38 17 61Q12 64 7 61C1 38 3 13 12 1Z" fill="${b.c[0]}"/><path d="M12 5V60" stroke="${b.c[1]}" stroke-width="3"/></svg>`;
let look=save.board;
function menu(){dayI=0;mode='menu';kind='heat';HT=newHeat();reset(true);snapCam=true;$('menu').hidden=false;$('over').hidden=$('hud').hidden=$('pause').hidden=true;$('msg').replaceChildren();look=save.board;paintMenu()}
function paintMenu(){
  $('purse').textContent=`Muszle: ${save.purse}`;$('best').textContent='';$('r1').textContent=save.heat?`Rekord: ${dec(save.heat)}`:'';$('r2').textContent=save.big?`Rekord: ${METERS(save.big)} m`:'';
  $('boards').innerHTML=BOARDS.map((b,i)=>`<button data-i="${i}" id="b${i}" class="${save.own.includes(i)?'':'lock'}" aria-pressed="${i===save.board}">${boardSvg(b)}<span>${save.own.includes(i)?b.n:b.cost}</span></button>`).join('');
  const b=BOARDS[look];$('perk').textContent=save.own.includes(look)?b.p:`${b.n}: ${b.p} Brakuje ${b.cost-save.purse} muszli.`;$('mis1').innerHTML=misHtml(false);
}
function misHtml(run){
  const ids=MIS.map((m,i)=>i).filter(i=>!save.done.includes(i)).slice(0,3),all=(run?HT.got.slice(-2):[]).concat(ids).slice(0,run?3:4),n=v=>v%1?dec(v):fmt(v);
  return all.length?all.map(i=>{const m=MIS[i],ok=save.done.includes(i);return`<li class="${ok?'ok':''}"><span>${m[2]}</span><b>${ok?'zaliczone':run&&m[1]>1?`${n(Math.min(stat(m[0]),m[1]))} / ${n(m[1])}`:`${m[3]} muszli`}</b></li>`}).join(''):'<li>Wszystkie misje zaliczone. Jesteś legendą.</li>';
}
$('boards').onclick=e=>{const b=e.target.closest('button');if(!b)return;const i=+b.dataset.i;look=i;
  if(!save.own.includes(i)&&save.purse>=BOARDS[i].cost){save.purse-=BOARDS[i].cost;save.own.push(i)}
  if(save.own.includes(i))save.board=i;store();paintMenu();$('b'+i).focus({preventScroll:true})};
function start(k){if(k==='heat'||k==='big')save.kind=k;kind=save.kind;HT=newHeat();go()}
function go(){audio();dayI=HT.i;reset(false);if(kind==='big')bigReset();snapCam=true;$('hud').classList.toggle('big',kind==='big');mode='play';beat=0;$('menu').hidden=$('over').hidden=$('pause').hidden=true;$('hud').hidden=false;$('msg').replaceChildren();document.activeElement?.blur();
  if(kind==='big')say('Ustój na fali',touch?'Lewa i prawa strona ekranu to balans':'Balans: strzałki w lewo i w prawo',3000);else say(DAYS[dayI].name,`Fala: ${DAYS[dayI].h}. Złap ją!`,2200)}
const judge=raw=>10*(1-Math.exp(-raw/DAYS[dayI].K));
function finishBig(){
  mode='over';overAt=performance.now();dir=0;const n=R.lvl,rec=n>save.big||(n===save.big&&R.T>save.bigT),old=save.big;
  if(rec){save.big=n;save.bigT=R.T}save.purse+=R.shells;R.merged=true;HT.done=true;store();
  $('hud').hidden=true;$('over').hidden=false;$('msg').replaceChildren();$('judges').replaceChildren();
  $('why').textContent=FALL;$('final').textContent=`${METERS(n)} m`;$('rec').textContent=rec?(old?'Nowy rekord!':'Pierwszy wynik na tablicy'):`Rekord: ${METERS(save.big)} m, ${dec(save.bigT)} s`;
  const li=a=>a.map(t=>`<li><span>${t[0]}</span><b>${t[1]}</b></li>`).join('');$('trh').textContent='Przejazd';
  $('tricks').innerHTML=li([['Poziom',n],['Czas na desce',dec(R.T)+' s'],['Zebrane muszle','+'+R.shells]]);
  $('sumh').textContent='Dalej';$('sumv').textContent=`Muszle: ${save.purse}`;$('mis2').innerHTML=li([['Następna fala',METERS(n+1)+' m'],['Zabrakło',dec(LVT(n)-R.lt)+' s']]);$('again').textContent='Jeszcze raz';
}
function finish(){
  if(kind==='big')return finishBig();
  mode='over';overAt=performance.now();$('trh').textContent='Najlepsze triki';
  // Pięciu sędziów, skrajne noty odpadają
  const base=judge(R.raw),js=Array.from({length:5},()=>Math.round(clamp(base+rnd(-.35,.35),0,10)*10)/10),so=[...js].sort((a,b)=>a-b),sc=Math.round((so[1]+so[2]+so[3])/3*100)/100;
  let lo=js.indexOf(so[0]),hi=js.lastIndexOf(so[4]);if(lo===hi)hi=(lo+1)%5;
  for(const k of['flips','doubles','perfect','near','gulls','tube','shells','clean'])HT[k]+=R[k]||0;for(const k of['combo','tubeBest'])HT[k]=Math.max(HT[k],R[k]);
  if(dayI===3&&R.clean)HT.bonus=1;HT.wave=Math.max(HT.wave,sc);R.merged=true;HT.scores.push(sc);HT.i++;save.purse+=R.shells;while(missions());
  const sum=HT.scores.reduce((a,b)=>a+b,0),n=HT.scores.length,done=n===4||(n===3&&sum<BONUS);HT.done=done;
  const rec=done&&sum>save.heat;if(done){save.heats++;if(rec)save.heat=sum}store();
  $('hud').hidden=true;$('over').hidden=false;$('msg').replaceChildren();
  $('why').textContent=R.dead?WHY[R.why]:R.clean?(sc>=9?'Fala życia!':sc>=7?'Świetny przejazd':'Dojechane do końca'):'Koniec przejazdu';
  $('judges').innerHTML=js.map((j,i)=>`<b class="${i===lo||i===hi?'cut':''}">${dec(j)}</b>`).join('');$('final').textContent=dec(sc,2);
  $('rec').textContent=done?(rec?'Nowy rekord zawodów: ':'Wynik zawodów: ')+dec(sum,2):n===3?`Suma ${dec(sum,2)}. Wchodzi fala bonusowa!`:`${DAYS[dayI].name} za tobą`;
  const best=R.tricks.sort((a,b)=>b[1]-a[1]).slice(0,3);$('tricks').innerHTML=best.length?best.map(t=>`<li><span>${t[0]}</span><b>${fmt(t[1])}</b></li>`).join(''):'<li>Tym razem bez trików</li>';
  $('sumh').textContent=done?'Misje':`Suma po ${n} z 3 fal`;$('sumv').textContent=done?`Muszle: ${save.purse}`:dec(sum,2);$('mis2').innerHTML=misHtml(true);
  $('again').textContent=done?'Jeszcze raz':n===3?'Fala bonusowa':'Następna fala';
}
function pause(on){if(on&&mode==='play'){mode='pause';hold=false;fingers.clear();dir=0;$('pause').hidden=false;$('resume').focus()}else if(!on&&mode==='pause'){mode='play';$('pause').hidden=true;hold=false}}
function mute(){save.mute=!save.mute;store();audio();if(master)master.gain.value=save.mute?0:.7;paintMute()}
function paintMute(){for(const i of['mute','mute2']){$(i).classList.toggle('off',save.mute);$(i).setAttribute('aria-pressed',save.mute)}}
$('play').onclick=()=>start('heat');$('play2').onclick=()=>start('big');$('again').onclick=()=>{if(performance.now()-overAt>450)HT.done?start():go()};$('home').onclick=menu;$('pbtn').onclick=()=>pause(true);$('resume').onclick=()=>pause(false);
const camBtn=()=>{save.cam=boat()?'back':'boat';store();snapCam=true;palT=-1;R.view=undefined;if(mode==='play')say(boat()?'Kamera z łodzi':'Kamera zza pleców','',900)};$('cbtn').onclick=$('cam2').onclick=camBtn;
$('quit').onclick=menu;$('mute').onclick=$('mute2').onclick=mute;
const press=()=>{if(mode!=='play')return;if(R.ph==='paddle')tap();else hold=true};
// W wielkiej fali liczy się strona ekranu; przy kilku palcach wygrywa ostatni
const fingers=new Map(),lean=()=>{dir=[...fingers.values()].pop()||0},side=(id,d)=>{fingers.delete(id);if(d)fingers.set(id,d);lean()};
$('c').addEventListener('pointerdown',e=>{e.preventDefault();if(kind==='big'){if(mode==='play')side(e.pointerId,e.clientX<innerWidth/2?-1:1)}else press()});
for(const t of['pointerup','pointercancel','blur'])addEventListener(t,e=>{hold=false;if(t==='blur')fingers.clear();else fingers.delete(e.pointerId);lean()});
addEventListener('touchend',()=>{if(mode==='play')audio()});
addEventListener('contextmenu',e=>e.preventDefault());
const HOLD=['Space','ArrowDown','KeyS'],LEAN={ArrowLeft:-1,KeyA:-1,ArrowRight:1,KeyD:1};
addEventListener('keydown',e=>{
  if(LEAN[e.code]&&kind==='big'&&mode==='play'){e.preventDefault();if(!e.repeat)side(e.code,LEAN[e.code]);return}
  if(HOLD.includes(e.code)&&mode==='play'){e.preventDefault();if(!e.repeat&&kind!=='big')press();return}
  if(e.repeat)return;
  if(e.code==='KeyM')mute();else if(e.code==='KeyC')camBtn();else if(e.code==='KeyP'||e.code==='Escape')pause(mode==='play');
  else if((e.code==='Space'||e.code==='Enter')&&e.target===document.body){e.preventDefault();if(mode==='menu')start();else if(mode==='over')$('again').click()}
});
addEventListener('keyup',e=>{if(LEAN[e.code])side(e.code,0);if(HOLD.includes(e.code)){hold=false;if(mode==='play')e.preventDefault()}});
document.addEventListener('visibilitychange',()=>{if(document.hidden){pause(true);ac?.suspend()}else if(ac)ac.resume().catch(()=>{})});

/* ---------- pętla ---------- */
let last=0,acc=0,hudT=0;
function frame(now){
  requestAnimationFrame(frame);const dt=Math.min(.05,(now-last)/1000||0);last=now;if(mode==='pause')return;
  if(!R.dead)slow=mix(slow,R.inTube&&!R.demo?.84:1,dt*5);
  if(mode!=='over'){acc+=dt*slow;while(acc>=1/120){step(1/120);acc-=1/120}}else{time+=dt;particles(dt)}
  if(mode==='play'&&(R.dead&&R.deadT>.75||R.ph==='out'&&R.outT>1.9))finish();
  draw(dt);music();
  if(ac&&sea){const t=ac.currentTime;seaF.frequency.setTargetAtTime(R.inTube?260:R.air?1500:450+R.v*.9,t,.1);sea.gain.setTargetAtTime(mode==='play'?.16:.08,t,.2)}
  if(mode==='play'&&(hudT+=dt)>.05){hudT=0;const D=DAYS[dayI];if(kind==='big'){$('score').textContent=Math.round(R.size)+' m';$('sub').textContent=`Poziom ${R.lvl}, muszle: ${R.shells}`;$('combo').style.opacity=0;$('day').hidden=false;$('day').firstChild.textContent=`Do poziomu ${R.lvl+1}: ${Math.ceil(Math.max(0,LVT(R.lvl)-R.lt))} s`;$('day').querySelector('i').style.width=clamp(R.lt/LVT(R.lvl)*100,0,100)+'%';return}
    $('score').textContent=R.ph==='paddle'?'Fala '+(dayI+1):fmt(R.raw);$('sub').textContent=R.ph==='paddle'?`Suma: ${dec(HT.scores.reduce((a,b)=>a+b,0),2)}`:`Nota ok. ${dec(judge(R.raw))}, muszle: ${R.shells}`;
    const cb=$('combo');cb.style.opacity=R.mult>1?1:0;cb.firstChild.textContent='×'+R.mult;cb.lastChild.style.transform=`scaleX(${clamp(R.comboT/5,0,1)})`;
    $('day').hidden=R.ph==='paddle';$('day').firstChild.textContent=`${D.name}, ${D.h}`;$('day').querySelector('i').style.width=clamp(R.x/D.len*100,0,100)+'%'}
}
paintMute();menu();requestAnimationFrame(frame);
window.swell={get run(){return R},get objs(){return objs},get heat(){return HT},get mode(){return mode},get screen(){return proj(new V3().copy(man.position))},step,bot,start,go,tap,judge,finish,set day(i){HT.i=i;go()},set hold(v){hold=v},set dir(v){dir=v},get kind(){return kind}}; // do testów w konsoli
}
