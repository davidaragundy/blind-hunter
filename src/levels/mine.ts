/** The old mine under the house. Somebody bandaged your hand, his whole family hangs on a board as brass tags, and the biggest of them feels his way along the wall. */
import * as T from 'three'; import type { Place, Stage } from '../game/stage'; import type { Enemy } from '../game/enemy'; import { worn } from '../game/skin'; import { lay } from '../game/items'; import { scares } from './scares'; import { tell } from './house'; import { stutter } from './handy'; import { begs, lights, walkTo, winch } from './mill'; import { clamp, ease, flat, heading, turnTo, yawOf } from '../engine/maths';
const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z), inside = (r: number[], p: { x: number; z: number }) => p.x > r[0] && p.x < r[2] && p.z > r[1] && p.z < r[3];
const FOOT = [2, 18, 7, 23], TALLY = [2, 12, 6, 16], RYE = [24, 9.5, 31, 14.5], MILL = [20, -6, 34, 5], SIDE = [[9.2, 8, 10.6, 19.1], [10.6, 8, 18.2, 9.4], [18.2, 8, 19.6, 10.9]], TORCH = V(5.35, .03, 21.75), BOARD = V(2.2, 1.4, 14), PIPE = V(30.6, 1.45, 9.9);
/** Checkpoints, in order. */ const STEPS = ['', 'key', 'store', 'mill', 'flour'];
/** What is on the back of each tag. */
const BACKS: Record<string, string> = { Tag0: 'DREMA. 1963. That’s the woman in the bed.', Tag1: 'DUSTIN. Worn smooth.', Tag2: 'CODY. Somebody scratched it out, and cut it again.', Tag3: 'RANDY.', Tag4: 'RICKY.', Tag5: 'JEREMY. It hangs lower than the rest.', Tag6: 'LINDSEY. 2015.', Tag7: 'CONNIE. 1991. It’s gone black.', Tag8: 'CONNIE. 2003. There’s dust on it.', Tag9: 'CONNIE. 2015. No. Not this one.', Tag11: 'ERIC. The ink’s still wet. He already made mine.' };

async function story(s: Stage) {
  s.you.lamp.distance = 6.5; const you = s.you, sound = s.sound, step = STEPS.indexOf(s.from), { play, line, think } = tell(s), put = (x: number, z: number, yaw: number) => { you.pos.set(x, 0, z); you.yaw = yaw; you.pitch = 0; }; let deep = step >= 2, told = false; const bandaged = s.way === 'shot' ? 0 : 1; s.thing('MillCage').off = true;
  s.loop('drip', V(3, 1.6, 22), .7); s.loop('drip', V(15.2, 1.8, 15), .5); s.loop('wind', V(4.5, 9, 20.1), .35);
  /** Things in the first aid box wait for its door. */ for (const [id, x] of [['bandage', 3.78], ['spray', 4.02]] as const) { void s.find(id, 1, V(x, 1.042, 12.2)); const t = s.thing(`${id} ${x.toFixed(2)} 12.20`), box = s.thing('AidBox'); if (box.k < .5) { t.off = true; void s.when('AidBox', 'open').then(() => { t.off = false; }); } }
  void s.find('shells', 6, V(7.4, s.game.level.phys.ray(V(7.4, 1.6, 10.15), V(0, -1, 0), 1.6) < 1.55 ? 1.6 - s.game.level.phys.ray(V(7.4, 1.6, 10.15), V(0, -1, 0), 1.6) : .02, 10.15), 'Take the shells', 30); void s.find('ledger', 1, V(5.18, 1.7 - s.game.level.phys.ray(V(5.18, 1.7, 14.55), V(0, -1, 0), 1.7), 14.55), 'Take the ledger', 80);
  let giant: Enemy | null = null; void scares(s, { get calm() { return step + (told ? 1 : 0) > 0 && !deep && s.time > s.talk + 4 && (!giant || giant.state === 'led' && flat(giant.pos, you.pos) > 8); }, heard: true, relight: () => {} }, play, 'mine');

  // 1. On your back, and it is dark. Your light has rolled away.
  if (step <= 0) {
    const hurt = s.way !== 'shot'; put(4.55, 22.1, 330); you.held = true; you.rise = -1.38; you.pitch = 24; worn.Wrap.value = hurt ? 1 : 0; const light = s.game.light; light.take('none'); void s.wait(.15).then(() => light.take('none')); const g = lay('flashlight'); g.position.copy(TORCH); g.rotation.y = .7; s.level.root.add(g);
    const t = s.game.things.add({ id: 'torch', kind: 'press', parts: [], at: TORCH.toArray(), label: 'Take the flashlight', grip: { kind: 'grab', p: [TORCH.x, .06, TORCH.z], dir: [0, -1, 0], up: [0, 0, 1] } }); t.off = true;
    /* he picks it up, hits it once, and the second blow does it */ const torch = stutter(s);
    t.by = async (hands, held) => { held(); light.under(V(TORCH.x + .1, .5, TORCH.z - .1), .55); if (hands.wake) await hands.wake(g, torch.blow); g.visible = false; torch.blow(2); };
    let up = 0; const t0 = s.time; void s.each(() => { s.game.view.feel.fade = Math.max(0, 1 - Math.max(0, s.time - t0 - 1.6) / 2.6); return s.time - t0 > 4.3; }); await s.wait(.4); /* only now has his hand put everything away */ light.under(V(TORCH.x + .25, .16, TORCH.z - .1), 1.4); await s.wait(2.6); play('pebble', V(5.6, .1, 20.2), .5); await s.wait(1.4);
    await think('D41', 'Three in the morning. Kayla. Get up. Get up.'); await s.glide({ rise: -.5, pitch: -20 }, 1.6); await s.glide({ rise: 0, pitch: -8, yaw: 350 }, 1.5); up = 1; void up; you.held = false; t.off = false; s.goal('Pick up your flashlight', 'On the ground, right there'); await s.when('torch', 'press'); t.off = true; await torch.works; light.under(TORCH, 0); g.removeFromParent(); await s.wait(1.6);
    if (hurt) await think('D42', 'Somebody bandaged my hand.'); else await think('D78', 'There’s blood here. It isn’t mine. Oh God. That’s hers. I did that.');
    s.goal('Find where he took Kayla', 'Look in the small room by the shaft'); void (async () => { await s.wait(16); if (!inside(TALLY, you.pos)) { play('pebble', V(4, .1, 17.4), .9); } })();
  } else if (step === 1) { put(4, 15.2, 90); worn.Wrap.value = bandaged; } else { put(...(step === 2 ? [24.9, 12.3, 0] : [27.7, .9, 290]) as [number, number, number]); worn.Wrap.value = bandaged; }

  // 2. The board. Every tag is somebody. Four of them are her.
  if (step <= 0) {
    await s.until(() => flat(you.pos, BOARD) < 2.4 && Math.abs(turnTo(you.yaw, yawOf({ x: BOARD.x - you.pos.x, z: BOARD.z - you.pos.z }))) < 50 && s.level.phys.clear(you.eye, BOARD.clone().setX(2.4))); told = true; await think('D43', 'Four of them. Four Connies.'); s.goal('Find the key to Kayla’s cage', 'Turn the CONNIE tags over');
    let got = false; for (const [id, text] of [...Object.entries(BACKS), ['Tag10', 'CONNIE']]) turned(s, id, text.replace(/^(\w+)\.( \d+)?.*/, '$1$2')); for (const [id, text] of Object.entries(BACKS)) s.thing(id).on.push((w) => { if (w !== 'press' || got) return; play('takeMetal', s.thing(id).pivot.position, .7); s.talk = Math.max(s.talk, s.time + 3); s.say(text, 3.2); });
    /* he has read an old one of hers: then he knows what to look for */ let knew = false; for (const id of ['Tag7', 'Tag8', 'Tag9']) s.thing(id).on.push((w) => { if (w !== 'press' || got || knew) return; knew = true; s.goal('Find the key to Kayla’s cage', 'The new one. It would still be shiny'); void s.wait(2.8).then(() => { if (!got) void think('D44', 'He made hers today. It’d still be shiny.'); }); });
    await s.when('Tag10', 'press'); got = true; s.thing('Tag10').gone(); you.bag.add('cagekey', 1); play('key', BOARD, .8); await think('D79', 'No date on this one. There’s still brass dust on it. This is Kayla’s. He made this for Kayla.'); s.checkpoint('key');
  } else s.thing('Tag10').gone();
  for (const id of ['Tag10', ...Object.keys(BACKS)]) s.thing(id).off = true;

  // 3. Jeremy. Three taps, a long way off. Then nearer.
  if (step <= 1) {
    s.goal('Follow the rails', 'Into the tunnel'); await s.wait(1.5); play('stoneTaps', V(20, 1.2, 12), 1.6); await s.until(() => you.pos.x > 7.4 || s.time > 40); await s.wait(1); play('stoneTaps', V(15.6, 1.2, 14), 1.6);
    await s.game.meet('jeremy'); giant = s.spawn(22, 12.4, 180, 'jeremy'); if (giant) { giant.place(22, 12.4); void patrol(s, giant, play); }
    void (async () => { await s.until(() => !!giant && giant.alive && flat(giant.pos, you.pos) < 9 && s.level.phys.clear(you.eye, giant.chest())); if (giant?.state === 'led') { const g = giant; void think('D80', 'He can’t see. Oh God, he’s blind. He’s feeling his way along the wall. Don’t move. Don’t you move.'); s.goal('Let him pass', 'Stand still in the side tunnel, on the left'); const past = () => deep || !g.alive || you.pos.x > g.pos.x + 2.5 && flat(you.pos, g.pos) > 3; let calm = true; await s.until(() => { const c = g.state === 'led'; if (c !== calm && !past()) { calm = c; if (c) s.goal('Let him pass', 'Stand still in the side tunnel, on the left'); else s.goal('Get away from him', 'He heard you. Run, or shoot'); } return past(); }); if (!deep) s.goal('Follow the rails', 'Past him, to the end'); } })();
    await s.until(() => inside(RYE, you.pos));
  }

  // 4. The store. Black grain, white dust, and a pipe that goes to where she is.
  deep = true; if (step <= 2) { if (step <= 1) s.checkpoint('store'); if (giant?.alive && giant.state !== 'led') { /* he comes in after you */ } else if (giant) { const g = giant; giant = null; s.game.remove(g); }
  s.goal('Listen at the pipe', 'On the wall, past the sacks'); void (async () => { await Promise.race([s.seen(V(29.75, 1.45, 9.85), 4.2, 26), s.seen(V(26.4, 1.45, 9.85), 3.4, 26)]); if (!you.held) await think('D45', 'Flour dust. One spark and this whole place goes up.'); })();
  let gone = false; const voice = async (id: string, text: string, v: number) => { if (gone) return; await s.until(() => s.time >= s.talk || gone); if (gone) return; const long = sound.length(id); s.talk = s.time + long + .3; sound.play(id, PIPE, v, { pitch: 0 }); s.say(text, long + .6); await s.wait(long + .45); };
  void (async () => { await s.wait(1.2); await voice('A24', 'She had a suitcase, my Connie. Under the bed. I only wanted her to stay till morning.', 1.5); await voice('A25', 'So I put her down there, and I shut the door. Just the one night. It was cold, so I lit the boiler. I lit it for her. I lit it so she’d be warm.', 1.5); await voice('A26', 'She looked like she was sleeping. I called her for breakfast. I called her and I called her!', 1.5); await voice('N21', 'I’m sorry about Connie. I am. But I’m not her. Please let me go home.', 1.5); await voice('A27', 'You are home.', 1.5); if (!gone) s.goal('Go in to Kayla', 'Through the opening by the pipe'); })();
  await s.until(() => inside(MILL, you.pos) && you.pos.z < 3.9 || inside([27.4, 4, 29.2, 5.4], you.pos)); gone = true;
  }

  // 5. The table is laid.
  s.goal(''); you.held = true; if (step <= 2) { await s.until(() => s.time >= s.talk - 4); s.talk = Math.max(s.time, Math.min(s.talk, s.time + .2)); } const pa = s.spawn(29.2, -3.3, 180, 'pa'); await s.game.meet('kayla'); const kid = s.spawn(32.2, -4.4, 180, 'kayla'); if (!pa) { s.win(); return; } const spade = pa.tool; pa.place(29.2, -3.3); pa.K = { ...pa.K, friend: true }; if (kid) { kid.place(32.25, -4.5); kid.act('Bars_A'); kid.yaw = 180; }
  you.lamp.distance = 13; void s.each(() => { s.game.light.dim = 1.7; return false; }); void s.find('shells', 5, V(30.4, .02, 3.3), 'Take the shells', 200);
  if (step <= 2) {
    pa.tool = null; if (spade) { spade.position.set(29.95, 1.13, -2.72); spade.rotation.set(-.12, .4, -.16); } pa.sit(29.05, -3.3, 180);
    await s.glide({ x: 27.7, z: .9, yaw: yawOf({ x: 1.5, z: -4.2 }), pitch: -7 }, 4.2); await line('A28', 'Thank you for this food. Thank you for bringing them all home. Sit down, Eric.', V(29.05, 1.2, -3.3), { volume: 1.5 }); await line('D46', 'Mr. Toler. That’s my daughter. You know what that is. You know.', you.eye); void line('A29', 'She was mine first! I found her! I FOUND HER!', V(29.05, 1.3, -3.3), { volume: 1.7 }); await s.wait(1.6);
    pa.unseat(); await walkTo(s, pa, [[29.0, -2.55], [30.0, -2.15]], .8, () => 0, 'Walk_C', 'Idle_A'); if (spade) { play('shovel', spade.position.clone().setY(.1), 1); pa.give(spade); } pa.stand(you.pos); await s.until(() => s.time >= s.talk - .4); s.checkpoint('mill');
  } else { pa.place(30.3, -1.9); await s.wait(.6); }
  you.held = false; const say = { play, line, think }; if (step <= 3) { await lights(s, pa, kid, say); if (you.health <= 0) return; await begs(s, pa, say); }
  else { pa.tool?.removeFromParent(); pa.tool = null; } await winch(s, pa, kid, say, step > 3);

  await s.wait(1.5); you.lamp.distance = 6.5; s.leave('dawn', s.way === 'shot' ? 'shot' : 'named');
}

/** He takes the tag between his fingers and turns it over: what it says is on the back. */
function turned(s: Stage, id: string, text: string) {
  const t = s.thing(id), c = Object.assign(document.createElement('canvas'), { width: 256, height: 128 }), g = c.getContext('2d')!; g.font = '700 46px Georgia, serif'; g.textAlign = 'center'; g.fillStyle = 'rgba(28,17,6,.88)'; text.split(' ').forEach((w, i, all) => g.fillText(w, 128, all.length > 1 ? 54 + i * 52 : 80, 240)); const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace;
  if (/10|11/.test(id)) t.pivot.traverse((k: any) => { /* cut today: it still shines */ if (k.isMesh && k.material.metalness > .9) { k.material = k.material.clone(); k.material.metalness = .55; k.material.roughness = .42; } });
  const box = new T.Box3().setFromObject(t.pivot), wide = (box.max.z - box.min.z) * .8, p = t.pivot.position; const back = new T.Mesh(new T.PlaneGeometry(wide, wide / 2), new T.MeshStandardMaterial({ map, transparent: true, roughness: .8, polygonOffset: true, polygonOffsetFactor: -2 })); back.rotation.y = -Math.PI / 2; back.position.set(box.min.x - p.x - .0006, -.045, 0); t.pivot.add(back);
  t.by = async (hands, held) => {
    const at = new T.Object3D(), home = p.clone(), from = t.at.setY(home.y - .098), q = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(new T.Vector3(), new T.Vector3(-.62, .78, 0), new T.Vector3(-.78, -.62, 0))), y = new T.Vector3(0, 1, 0); at.position.copy(from); at.quaternion.copy(q); /* off its hook, up into the light, over, and back */ const near = new T.Vector3(), to = new T.Vector3(), face = new T.Quaternion(), flat = new T.Quaternion(); const move = (k: number) => { const a = ease(clamp(k / .26)) * (1 - ease(clamp((k - .8) / .2))), b = ease(clamp((k - .1) / .22)) * (1 - ease(clamp((k - .72) / .2))); to.copy(s.you.eye).sub(home); near.copy(to).multiplyScalar(Math.max(0, 1 - .34 / to.length()) * a); near.y += .03 * a; t.pivot.position.copy(home).add(near); face.setFromUnitVectors(new T.Vector3(1, 0, 0), to.normalize()); t.pivot.quaternion.copy(flat).slerp(face, a).multiply(new T.Quaternion().setFromAxisAngle(y, Math.PI * b)); const swing = flat.clone().slerp(face, a * .8); at.position.copy(from).sub(home).applyQuaternion(swing).add(t.pivot.position); at.quaternion.copy(swing).multiply(q); };
    s.you.holds = true; await hands.act({ grip: 'pinch', at, seconds: 2.7, look: home, move, held }); s.you.holds = false; t.pivot.position.copy(home); t.pivot.quaternion.identity(); if (!t.taken && !t.off) swing(s, id);
  };
}
/** The tag he touched swings on its hook. */
function swing(s: Stage, id: string) { const p = s.thing(id).pivot, t0 = s.time; void s.each(() => { const t = s.time - t0; p.rotation.x = .5 * Math.sin(t * 9) * Math.exp(-t * 1.3) * ease(clamp(t * 6)); return t > 4; }); }

/** Two metres tall and blind. He goes up and down the road with a hand on the wall. Noise turns him, touching him wakes him, and a man who keeps still in the side road only gets his hand in the face. */
async function patrol(s: Stage, e: Enemy, play: (n: string, at: T.Vector3 | null, v?: number, o?: object) => unknown) {
  const you = s.you, WAY: [number, number][] = [[15.2, 12.2], [15.2, 20.2], [9.9, 20.0], [15.2, 20.2], [15.2, 12.2], [22.4, 12.0]]; let ear: T.Vector3 | null = null, i = 0, met = false, scrape = 0, /** Both in the same narrow road, chest to chest: one of them has to give. */ pressed = 0, back = false, deaf = 0; const was = s.level.onNoise; s.level.onNoise = (at, r) => { was(at, r); if (e.alive && e.state === 'led' && s.time > deaf && flat(at, e.pos) < Math.min(r, 13)) ear = at.clone(); };
  /** Where his hand is on the rock: the nearer wall beside him. */ const wall = () => { const c = e.pos.clone().setY(1.3), side = [90, -90].map((a) => { const v = heading(e.yaw + a); return { v, d: s.level.phys.ray(c, v, 3) }; }).sort((a, b) => a.d - b.d)[0]; return c.addScaledVector(side.v, Math.max(.3, side.d - .05)); };
  void s.each(() => { if (!e.alive || !s.game.enemies.includes(e)) return true; if (e.state !== 'led') return false; const d = flat(e.pos, you.pos); if (d < .95 && !met) { e.wake(you.pos); return false; } if (d < 1.05 && met) { pressed ||= s.time; if (s.time - pressed > 1.6) { pressed = 0; back = true; ear = null; deaf = s.time + 9; } } else pressed = 0; if (s.time > scrape && !e.arrived) { scrape = s.time + 1.9; play('wallScratch', wall(), .8, { pitch: .2 }); } return false; });
  const go = async (x: number, z: number, speed: number) => { e.walk(x, z, speed); ear = null; await s.until(() => e.arrived || !e.alive || e.state !== 'led' || !!ear || back || hiding()); };
  const hiding = () => !met && e.state === 'led' && you.pos.x > 9.1 && you.pos.x < 10.7 && you.pos.z > 16.4 && you.pos.z < 19 && flat(e.pos, you.pos) < 3.4 && s.level.phys.clear(you.eye, e.chest());
  while (e.alive && s.game.enemies.includes(e)) {
    if (e.state !== 'led') { await s.wait(1); if (e.state === 'idle') e.stand(); continue; }
    if (hiding()) { // his hand comes in out of the dark, and stops in front of your face
      met = true; const to = you.pos.clone(), d = flat(e.pos, to), k = Math.max(0, d - .98) / d; e.walk(e.pos.x + (to.x - e.pos.x) * k, e.pos.z + (to.z - e.pos.z) * k, .55, you.pos); let loud = false; const t0 = s.time; void s.each(() => { loud ||= Math.hypot(you.vel.x, you.vel.z) > .4 && flat(e.pos, you.pos) < 1.9; return loud || s.time - t0 > 9; });
      await s.until(() => e.arrived || loud || e.state !== 'led'); if (!loud && e.state === 'led') { play('wallScratch', wall(), .9); e.raise.at.copy(you.eye).addScaledVector(you.ahead, .46).add(V(0, -.05, 0)); const t1 = s.time; void s.each(() => { e.raise.k = ease(clamp((s.time - t1) / 1.4)) * (1 - ease(clamp((s.time - t1 - 3.4) / .9))); return s.time - t1 > 4.4 || e.state !== 'led'; }); await s.until(() => loud || s.time - t1 > 4.4 || e.state !== 'led'); } if (loud && e.state === 'led') { e.raise.k = 0; e.wake(you.pos); } continue; }
    if (ear) { const at: T.Vector3 = ear, p = s.level.nav.path(e.pos, at)?.at(-1) ?? at; ear = null; await go(p.x, p.z, 1.15); if (e.state === 'led') await s.until(((t) => () => s.time > t || !!ear)(s.time + 2.5)); continue; }
    if (back) { back = false; i += WAY.length - 1; }
    const [x, z] = WAY[i % WAY.length]; await go(x, z, .72); if (e.arrived) { i++; if (i % 3 === 2) { play('stoneTaps', wall(), 1.1); await s.wait(2.6); } }
  }
}

export const mine: Place = {
  file: 'mine.json', next: 'dawn', made: 'rock', carries: true, story, people: ['jeremy', 'kayla', 'pa'], props: ['rusted_spade_01'], pockets: [['lighter', 1], ['flashlight', 1]],
  sounds: ['drip', 'wind', 'pebble', 'stoneTaps', 'wallScratch', 'takeMetal', 'key', 'torchHit', 'glass', 'bats', 'rat', 'boot', 'gate', 'gravel', 'steelOpen', 'steelShut', 'cupboardOpen', 'cupboardShut', 'floorCreak', 'shovel', 'drag', 'rush', 'winch', 'gateShut', 'spoons', 'jarFall', 'blast', 'fireRoar', 'bulbPop', 'sackBurst', 'cageRattle', 'lock', 'takeCloth', ...'A30 A31 A32 A33 A34 A39 D47 D48 N22 N23 D41 D42 D43 D44 D45 D46 A24 A25 A26 A27 A28 A29 N21'.split(' ')],
};
