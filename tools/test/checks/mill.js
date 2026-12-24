// --place=mine. Fights him in the mill by itself, from the checkpoint 'mill' (or window.FROM='flour'), and rides out. IDLE never shoots, NEAR only turns to him that close, WALK never runs, SHOTS takes pictures.
await begin(); window.blind = true; const g = game, from = window.FROM ?? 'mill'; g.saved = { place: 'mine', from, way: 'named', tube: window.DRY ? 1 : 5, reserve: window.DRY ? 0 : 10, taken: [], weapon: from==='flour'?'none':'shotgun', light: 'flashlight', bag: [['lighter', 1], ['flashlight', 1], ['cagekey',1]] }; await g.start(true); g.playing = true; g.input.enabled = true; const h = g.hunter, I = g.input, DEG = 57.29578; const t0=performance.now();
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), off = (x, z) => { let a = Math.atan2(z - h.pos.z, x - h.pos.x) * DEG - h.yaw; return ((a + 540) % 360 + 360) % 360 - 180; };
const pic = async (n) => { if (!window.SHOTS) return; window.blind = false; for (let i = 0; i < 2; i++) await step(1 / 30); await shot(n); window.blind = true; };
let end=null; g.onEnd=(w,how)=>{end={w,t:how?.title};}; const say=g.onSay; g.onSay=(t,s)=>{log(g.stage.time.toFixed(1),t);ls=t;kt=g.stage.time;say(t,s);}; let kt=0,last='',hp=100,ls='';
const pa=()=>g.enemies.find(e=>e.kind==='pa');
const tick=async()=>{ if(g.goal!==last){last=g.goal;log(g.stage.time.toFixed(1),'»',last);} if(h.health<hp-1)log('HURT',h.health|0,h.by); hp=h.health; await step(1/60); if(performance.now()-t0>(window.LIMIT??200)*1000) throw new Error('slow at '+g.stage.time.toFixed(0)); };
const seen={}; const once=async(n,c)=>{ if(!seen[n]&&c){seen[n]=1;await pic(n);} };
let more=''; let shootAt=window.EARLY?0:14, lastShot=0, kn=0;
for(let i=0;i<60*220&&!end;i++){ const p=pa(); if(!p) break; const T=g.stage.time; I.pad.y=0; I.run=false;
 if(h.weapon==='shotgun'&&!h.held){ const a=off(p.pos.x,p.pos.z); const near=flat(p.pos,h.pos)<(window.NEAR??99); if(!window.IDLE&&(near||p.kneel>.5)) h.yaw+=Math.max(-3,Math.min(3,a*.25)); h.pitch+=(-1-h.pitch)*.1; const see=g.level.phys.clear(h.eye,p.chest());
  await once('bulb1',T>4); await once('bulb3',T>12); if(p.blinded>.6) await once('eyes',g.stage.goal!==0&&/Shine your light/.test(g.goal)); if(p.kneel>.95){ kn=kn||T; await once('knees',T>kn+1.5);  await once('knees2',flat(p.pos,h.pos)<1.7);} 
  const shoot=!window.IDLE&&T>shootAt&&!p.friend&&see&&Math.abs(a)<4&&flat(p.pos,h.pos)<5&&T>lastShot+3.5; if(shoot&&h.state==='ready'){ if(h.tube){I.fire=true;lastShot=T;log('SHOT at',flat(p.pos,h.pos).toFixed(1),p.state,'blind',p.blinded.toFixed(1));} } if(h.tube<2&&h.state==='ready')I.reload=true; if(g.more!==more){more=g.more;log('  second line:',more);} }
 else if(h.jam||h.held&&h.weapon==='shotgun'){ if(g.stage.goal===''||true) I.fire=h.jam?true:false; await once('grab',p.raise.k>.95&&p.kneel<.05); await once('grab2',/told her/.test('')||false); if(h.jam) kn=T; if(!h.jam&&kn&&h.shots) await once('flour',T>kn+.35); }
 else if(h.weapon!=='shotgun'&&g.goal==='Run to the cage'){ await once('up',!h.held); const a=off(31.35,-4.6); h.yaw+=Math.max(-3.5,Math.min(3.5,a)); I.pad.y=1; I.run=!window.WALK; await once('run',flat(h.pos,{x:31.35,z:-4.6})<2.6); }
 else { await once('lying',h.rise<-1.2&&g.view.feel.fade<.2); await once('ride',h.rise>1.2); await once('ride2',h.rise>4.5); if(/Drop the lighter/.test(g.goal)){ await once('hold',true); I.use=true; seen.d=seen.d||T;} if(/Hold on/.test(ls))await once('kay',T>kt+1.3); await once('drop',seen.d&&T>seen.d+2.2); await once('blast',seen.d&&T>seen.d+5.2);await once('blast2',seen.d&&T>seen.d+5.5);await once('blast3',seen.d&&T>seen.d+2.9); }
 await tick(); }
for (let i = 0; i < 60 * 12 && !end; i++) { if (g.place === 'dawn' && !g.busy && g.stage?.time > 6) { end = { w: true, t: 'dawn' }; break; } await step(1 / 60); }
log('END',JSON.stringify(end),'t',g.stage.time.toFixed(0),'health',h.health|0,'shells',h.tube+'+'+h.reserve,'shots',h.shots);

if (!end?.w !== !!window.IDLE) throw new Error('the fight did not end as it should');
