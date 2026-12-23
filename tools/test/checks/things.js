// Every door, drawer, window and pane in a place: stand in front of it, look at it, use it. --place=demo
await begin(); const g=game,h=g.hunter,V=h.pos.constructor; await step(.4); g.enemies.length=0; let bad=0; const seen=[];
for (const [id,t] of g.things.all) {
  if (t.d.kind==='glass') continue; const a=t.at, d=t.d.grip.dir, spot=[[.95,0],[.8,.5],[.8,-.5],[1.2,.3],[1.2,-.3]].map(([r,s])=>new V(a.x-d[0]*r-d[2]*s,0,a.z-d[2]*r+d[0]*s)).find((p)=>g.level.room(p)>=0&&g.level.nav.path(h.pos,p)); if(!spot){log(id,'NOWHERE TO STAND');bad++;continue;}
  const look=()=>{h.pos.copy(spot);const p=t.at,e=h.eye;h.yaw=Math.atan2(p.z-spot.z,p.x-spot.x)*57.29578;h.pitch=Math.atan2(p.y-e.y,Math.hypot(p.x-spot.x,p.z-spot.z))*57.29578;};
  look(); await step(.15); look(); await step(.05); const b=g.things.best; if(b?.thing!==t){log(id,'offer:',b?.thing.d.id??'none','k',t.k,t.offer(),spot.toArray().map(x=>+x.toFixed(2)).join());bad++;if(!t.offer())continue;}
  void t.use(g.hands); await step(3); seen.push(id+':'+t.k.toFixed(1)+(t.taken?'taken':'')); if(['door','drawer2','cup0','window'].includes(id)) await shot('open_'+id); if(!t.taken&&t.k!==1){log(id,'DID NOT OPEN',t.k);bad++;}
}
for (const [id,t] of g.things.all) if(t.d.kind==='glass'){const c=t.box.getCenter(new V());h.pos.set(c.x,0,c.z+1.6);h.yaw=-90;h.pitch=0;t.smash(c,new V(0,0,-1));await step(.12);await shot('break_'+id);await step(1.5);await shot('broken_'+id);if(!t.broken)bad++;}
log(seen.join(' ')); log(bad?bad+' PROBLEMS':'all things work');
