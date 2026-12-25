/** Everybody else is out. He goes back down for the old man, who sits by the stove as he told his girl he would. */
import * as T from 'three'; import type { Stage } from '../game/stage'; import { Trail } from '../game/trail'; import { clamp, flat, yawOf } from '../engine/maths'; import { cast, sling, tell } from './house';
const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z), COT = { x: 6.62, z: 3.2 };
/** Where the stairs are, and how high he is on them. */ export const rise = (x: number, z: number) => x > 7.2 ? clamp((8.75 - z) * .869, 0, 2.65) : 0;
/** The same, with his head down where the beam crosses them: for when he is led. */ export const tread = (z: number) => rise(7.78, z) - .46 * Math.exp(-(((z - 7.98) / .5) ** 2)) * clamp((8.95 - z) / .3);

export async function fetch1(s: Stage, wake: () => void) {
  const you = s.you, { play, line, think } = tell(s), folk = await cast(s, ['pa']), door = s.thing('CoalDoor'), at = V(0, 0, 0); door.set(1); door.off = true; { const top = s.thing('TopDoor'); top.set(.3); /* as he left it */ top.off = true; } for (const n of ['Padlock', 'PadlockBow']) { const m = s.level.named.get(n); if (m) m.visible = false; }
  sling(you); if (you.bag.has('flashlight')) s.game.light.take('flashlight'); s.game.flames!.set(.35, true); s.loop('wind', V(7.7, 2.9, 5.7), .4); if (s.sound.length('coalStove')) s.loop('coalStove', V(7.75, .5, 2.95), .5);
  /* what the coals leave of him, and the hall's lamp at the head of the stairs */ const glow = (p: T.Vector3, c: number, k: number, far: number) => { const l = new T.PointLight(c, k, far, 1.6); l.position.copy(p); s.level.root.add(l); return l; }; const coals = glow(V(7.2, .62, 3.1), 0xff7a30, .9, 3.4); glow(V(7.45, 3.9, 5.0), 0xffb978, 3, 5); void s.each(() => { coals.intensity = .9 + .16 * Math.sin(s.time * 3.1) * Math.sin(s.time * 1.7 + 1); return false; });
  const pa = folk.on('pa', COT.x, COT.z, 0); pa.stand(); pa.planted = true; pa.act('Sit_Fire', true, .01); pa.look.only('cry', .35); const say = (id: string, text: string) => line(id, text, pa.mouth, { follow: true, volume: 1.1 });

  // Down, once more.
  you.pos.set(7.78, 0, 6.5); you.rise = tread(6.5); you.yaw = 90; you.pitch = -34; you.held = true; await s.show(); s.game.input.enabled = true; await s.come({ z: 8.95, rise: tread, pitch: -6 }, 3.2, 'stairs', .44); await s.glide({ yaw: 190 }, .7); you.held = false; s.goal('Bring him out', 'He’ll be by the stove.');

  // He isn't hiding, and he isn't waiting for him.
  await s.until(() => flat(you.pos, COT) < 1.7 && s.looks(pa.mouth, 3, 50)); await s.wait(.5); await say('A107', 'Is it morning?'); await s.wait(1.1); await think('D151', '... Yeah. It’s morning, Mr. Toler. You can open the door now.'); s.found();
  for (;;) { await s.use(at.copy(pa.mouth).setY(1.0), 'Give him your hand', 1.9); you.held = true; s.goal(''); const ok = await s.game.hands.lend!(pa, { met: () => { play('takeCloth', at, .5); /* up and forward, out from under the pipe */ const x = pa.pos.x; let t = 0; void s.each((dt) => { t += dt; const k = clamp((t - 1) / 1.6); pa.place(x + .5 * k * k * (3 - 2 * k), pa.pos.z); return t > 2.7; }); } }); if (ok) break; pa.raise.k = 0; pa.act('Sit_Fire', true, .4); you.held = false; }
  /* he stands there, an old man in a cellar: a step back, and look at him */ { const d = you.pos.clone().sub(pa.pos).setY(0).normalize(), far = 1.3; you.held = true; await s.glide({ x: pa.pos.x + d.x * far, z: pa.pos.z + d.z * far, yaw: yawOf({ x: -d.x, z: -d.z }), pitch: Math.atan2(pa.mouth.y + .04 - you.eye.y, far) * 57.3 }, .8); } await s.wait(.4); await say('A108', 'She’ll be cold. ... Where’s her coat?'); const trail = new Trail(you, pa, s.level, rise); void s.each((dt) => trail.tick(dt)); you.held = false; s.goal('Bring him out', 'Slowly.'); pa.look.only('');

  // Up, a step at a time.
  await s.use(V(7.78, .9, 8.6), 'Go up the stairs', 1.6); you.held = true; s.goal(''); await s.glide({ x: 7.78, z: 8.75, yaw: 270, pitch: 12 }, 1.1); s.mark('morning'); s.leave('sundays', 'back', { to: [8.1, 7.7, 7.2, 6.5].map((z) => ({ z, rise: tread(z), pitch: z > 7.5 ? 14 : 5 })), seconds: 4.6, feet: 'stairs', gap: .62 });
}
