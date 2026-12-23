/** The ground floor again, grey and quiet. The front door is on the other side of the table, and he is sitting at it. */
import * as T from 'three'; import type { Place, Stage } from '../game/stage'; import type { Enemy } from '../game/enemy'; import { flame, litAll } from '../engine/baked'; import { worn } from '../game/skin'; import { tell } from './house'; import { clamp, ease, flat, yawOf } from '../engine/maths';
const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z), inside = (r: number[], p: { x: number; z: number }) => p.x > r[0] && p.x < r[2] && p.z > r[1] && p.z < r[3];
const DINING = [8.4, 5.3, 13.3, 10.1], WINDOW = V(13.2, 1.6, 7.6), SUN = V(12.7, 2.15, 7.75), /** What comes through the cloth. */ LEAK = .2;

async function story(s: Stage) {
  const you = s.you, { play, line, think, doors } = tell(s), light = s.game.light, again = s.from === 'chair'; const flames = s.game.flames!; flames.sun = true; flames.set(LEAK, true); doors(); void s.each(() => { light.under(SUN, 6.5 * flame.value, true); return false; }); worn.Wrap.value = 1; if (you.weapon !== 'none') void s.game.hands.arm?.('none'); you.weapon = 'none'; you.tube = you.reserve = 0;
  s.loop('dawnBirds', V(15, 2.5, 4), .5); for (const id of ['MudKitchen', 'pendulum']) s.thing(id).off = true; const front = s.thing('Front'), chain = s.level.named.get('Chain'), fall = quilt(s);
  await s.game.meet('kayla'); const kid = s.spawn(10.1, 3.9, 200, 'kayla'), pa = s.spawn(9.55, 7.6, 0, 'pa'); if (!kid || !pa) { s.win(); return; } burn(pa); pa.tool?.position.set(0, -9, 0); const spade = pa.tool; pa.tool = null; pa.quiet = true; pa.K = { ...pa.K, friend: true, hound: false, bite: 28 }; pa.health = 1e5; pa.downFor = 1e9; pa.place(9.55, 7.6); pa.sit(9.55, 7.6, 0); pa.look.shut = 1; if (spade) { spade.position.set(9.78, .86, 8.05); spade.rotation.set(Math.PI / 2 - .1, 0, .2); }
  let follow = false, near: { x: number; z: number } | null = null; void (async () => { for (;;) { await s.wait(.4); if (!follow) continue; const to = near ?? you.pos, d = flat(kid.pos, to), keep = near ? .25 : 1.35; if (d > keep + .4) { const a = yawOf({ x: kid.pos.x - to.x, z: kid.pos.z - to.z }) / 57.29578; kid.walk(near ? to.x : to.x + Math.cos(a) * keep, near ? to.z : to.z + Math.sin(a) * keep, d > 3 ? 1.9 : 1.25, you.pos); } } })();

  // 1. On your back on the kitchen floor. She got you this far.
  if (!again) {
    you.pos.set(9.35, 0, 3.6); you.yaw = 14; you.pitch = 31; you.rise = -1.36; you.held = true; you.health = 60; kid.place(10.2, 3.8); kid.yaw = 190; kid.act('Sit_Floor'); let black = 1; void s.each(() => { s.game.view.feel.fade = black; return black <= 0; }); void s.wait(1.5).then(() => s.each((dt) => (black -= dt / 2.6) <= 0)); await s.wait(1.6);
    await line('N24', 'Dad? Dad, say something. Say something.', kid.mouth, { follow: true, volume: 1.2 }); await think('D49', 'You hung up on my solo.'); await line('N25', 'That was my solo. Oh my God. That was my solo.', kid.mouth, { follow: true, volume: 1.2 }); kid.stand(you.pos); await s.glide({ rise: -.6, pitch: 0 }, 1.5); await s.glide({ rise: 0, yaw: 60 }, 1.5); you.held = false; follow = true; s.goal('It’s morning. The front door is past the dining room.');
  } else { you.pos.set(10.6, 0, 4.4); you.yaw = 90; kid.place(10.2, 3.7); follow = true; await s.wait(.5); }

  // 2. Everybody's here.
  await s.until(() => inside(DINING, you.pos) && (you.pos.z > 5.75 || flat(you.pos, pa.pos) < 2.2)); s.checkpoint('chair'); s.goal(''); near = { x: 10.9, z: 5.75 }; await s.wait(.9); you.held = true; void s.glide({ yaw: yawOf({ x: pa.pos.x - you.pos.x, z: pa.pos.z - you.pos.z }), pitch: -9 }, .7); play('spoons', V(9.95, .8, 7.6), .9); await s.wait(.5); pa.look.shut = 0; pa.look.only('grin'); await line('A35', 'Sit down. Everybody’s here.', pa.mouth, { follow: true, volume: 1.3 });
  kid.stand(you.pos); await s.glide({ yaw: yawOf({ x: kid.pos.x - you.pos.x, z: kid.pos.z - you.pos.z }), pitch: -8 }, .6); kid.act('Give', false); void line('N26', 'You dropped this.', kid.mouth, { follow: true }); await hand(s, kid); play('takeMetal', kid.chest(), 1); you.weapon = 'shotgun'; you.tube = 1; you.reserve = 0; await s.wait(.9); kid.stand(you.pos);
  // 3. He gets up.
  if (spade) { pa.give(spade); } play('shovel', V(9.7, .1, 8), 1); pa.stand(kid.pos); pa.place(9.5, 8.15); void s.glide({ yaw: yawOf({ x: 9.5 - you.pos.x, z: 8.15 - you.pos.z }), pitch: -3 }, .6); void line('A36', 'Connie?', pa.mouth, { follow: true, volume: 1.2 }).then(() => line('N27', 'My name is Kayla.', kid.mouth, { follow: true, volume: 1.2 })); await s.wait(1.4); you.held = false; near = { x: 12.6, z: 5.7 };
  pa.K = { ...pa.K, friend: false }; let sun = false, over = false; const shots = you.shots, t0 = s.time; const q = s.game.things.add({ id: 'quilt', kind: 'press', parts: [], seconds: .9, label: 'Pull the quilt down', grip: { kind: 'grab', p: [13.06, 1.5, 6.95], dir: [1, 0, 0], up: [0, 1, 0] } }); void s.when('quilt', 'press').then(() => { sun = true; });
  void s.wait(4.5).then(() => { if (!sun) void line('N28', 'Dad! The window!', kid.mouth, { follow: true, volume: 1.5 }).then(() => { if (!sun) s.goal('Pull the quilt off the window.'); }); });
  void s.each(() => { pa.health = over ? pa.health : 1e5; return over || !pa.alive; });
  void (async () => { while (!sun && !over) { const you2 = flat(pa.pos, you.pos); if (pa.state === 'led' || pa.state === 'idle') { if (you2 < 1.5) pa.wake(you.pos); else pa.walk(you.pos.x, you.pos.z, .46, you.pos); } else if (pa.state === 'hunt' && you2 > 2) pa.walk(you.pos.x, you.pos.z, .46, you.pos); await s.wait(.5); } })();
  // you shot him first, or stood there too long: she does it
  await s.until(() => sun || you.shots > shots && s.time > t0 + 1 || s.time > t0 + 42); if (!sun) { await s.wait(1.2); near = { x: 12.75, z: 6.75 }; const t = s.time; await s.until(() => sun || flat(kid.pos, { x: 12.75, z: 6.75 }) < .5 || s.time > t + 5); if (!sun) { sun = true; q.off = true; kid.act('Give', false); await s.wait(.4); } }
  // 4. The sun.
  q.off = true; s.goal(''); if (you.health <= 0) return; play('quiltTear', WINDOW, 1.6); fall(); flames.set(1); pa.stand(WINDOW); pa.sun = WINDOW.clone(); pa.sun.y = 1.75; play('clank', pa.pos.clone(), .4); await s.wait(1); await line('A37', 'I only shut the door the one night.', pa.mouth, { follow: true, volume: 1.3 });
  const left = you.tube, fired = you.shots; pa.health = 60; over = true; if (left) s.goal('One shell.'); const t1 = s.time; await s.until(() => !pa.alive || you.shots > fired || !left || s.time > t1 + 14); s.goal('');
  if (pa.alive) { /* he was dying anyway */ await s.wait(left ? 0 : .8); pa.K = { ...pa.K, friend: true }; const t = s.time; await s.each(() => { pa.kneel = ease(clamp((s.time - t) / 1.4)); return pa.kneel >= 1; }); play('bodyFall', pa.pos.clone().setY(.1), .6); await s.wait(2.2); pa.K = { ...pa.K, friend: false }; pa.drop(V(-.1, 0, 0)); }
  await s.wait(3.5); near = null; pa.look.shut = 1;

  // 5. Out.
  s.goal('Take her home.'); front.off = true; const c = s.game.things.add({ id: 'unchain', kind: 'press', parts: [], seconds: .8, label: 'Take the chain off', grip: { kind: 'pinch', p: [6.6, 1.43, 10.09], dir: [0, 0, 1], up: [0, 1, 0] } }); await s.when('unchain', 'press'); c.off = true; if (chain) chain.visible = false; play('chains', V(6.4, 1.3, 10.1), 1); await s.wait(.9); play('bolt', V(6.3, .3, 10.1), 1); front.off = false; front.locked = false; await s.when('Front', 'open'); play('dawnBirds', V(6.6, 2, 13), .5); await s.wait(.5); s.leave('morning', s.way);
}

/** The fire was here before you: cloth and skin gone dark. */
function burn(e: Enemy) { e.root.traverse((o: any) => { if (!o.isMesh) return; const one = (m: T.MeshStandardMaterial) => { const c = m.clone(); if (/eye|glass|lens/i.test(m.name)) return m; c.color.multiply(new T.Color(.34, .27, .24)); c.roughness = Math.min(1, c.roughness * 1.2); return c; }; o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material); }); litAll(e.root); }

/** She holds it up by the barrel, butt down, and he takes it out of her hand with both of his. */
async function hand(s: Stage, kid: Enemy) {
  const H = s.game.hands, you = s.you; if (!H.heft) { await s.wait(.6); return; } const g = new T.Group(), gun = you.arms.loose(), box = new T.Box3().setFromObject(gun), c = box.getCenter(V(0, 0, 0)); gun.position.set(-c.x, -c.y + .1, -c.z); g.add(gun); litAll(g); s.level.root.add(g); let got = false;
  const at = V(0, 0, 0); void s.each(() => { if (got) return true; kid.bones.get('hand_r')?.getWorldPosition(at); g.position.copy(at); g.rotation.set(.1, -(you.yaw + 90) / 57.29578, .14); g.updateMatrixWorld(true); return false; }); await s.wait(.75);
  await Promise.race([H.heft(g, .3, .62, () => { got = true; g.removeFromParent(); kid.stand(you.pos); }), s.wait(5)]); if (!got) { got = true; g.removeFromParent(); }
}

/** Nailed over the dining window. It tears off its nails from one corner to the other and goes down in a heap. */
function quilt(s: Stage) {
  const W = 1.86, H = 1.62, n = 36, g = new T.PlaneGeometry(W, H, n, n), a = g.getAttribute('position') as T.BufferAttribute, X = 13.13, top = 2.42, from = Float32Array.from({ length: a.count * 3 }, (_, i) => a.getComponent(i / 3 | 0, i % 3)), m = new T.Mesh(g, new T.MeshStandardMaterial({ color: 0x4a3b30, roughness: .95, side: T.DoubleSide })); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.name = 'quiltWindow'; litAll(m); s.level.root.add(m);
  void s.game.assets.surface('rough_linen@.62,.42,.34').then((k: T.Material) => { const c = k.clone() as T.MeshStandardMaterial; c.side = T.DoubleSide; m.material = c; litAll(m); });
  const shape = (t: number) => { for (let i = 0; i < a.count; i++) { const u = from[i * 3] / W + .5, v = .5 - from[i * 3 + 1] / H, go = Math.max(0, t - (1 - u) * .28), drop = 4.9 * go * go, y0 = top - v * H + .012 * Math.sin(u * 17) * v, y = Math.max(.03 + .1 * Math.abs(Math.sin(u * 13 + v * 9)) * (1 - v * .5), y0 - drop), land = clamp((y0 - drop < .03 ? .03 - (y0 - drop) : 0) / 1.2); a.setXYZ(i, X - .02 * Math.sin(u * 23 + v * 3) - .05 * v * Math.sin(u * 9) - go * .22 - land * (.35 + .2 * Math.sin(u * 7)), y, 7.6 + (u - .5) * W * (1 - .22 * land)); } a.needsUpdate = true; g.computeVertexNormals(); }; shape(0);
  return () => { const t0 = s.time; void s.each(() => { shape(s.time - t0); return s.time - t0 > 1.4; }); };
}


export const dawn: Place = { file: 'dawn.json', space: .35, carries: true, unarmed: true, people: ['kayla'], props: ['rusted_spade_01'], next: 'morning', story, sounds: ['dawnBirds', 'spoons', 'shovel', 'quiltTear', 'bolt', 'chains', 'takeMetal', 'doorOpen', 'doorShut', 'doorCreak', 'boot', 'sockStep', 'floorCreak', ...'N24 D49 N25 A35 N26 A36 N27 N28 A37'.split(' ')] };
