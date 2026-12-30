/** The Toler house, upstairs. A young woman's voice behind a bolt, and it isn't hers. She tells him what he needs to know, and she can't come out. */
import * as T from 'three'; import { also } from '../game/items'; import { folded } from '../game/gunbelt'; import type { Place, Stage } from '../game/stage'; import { POCKETS } from '../game/bag'; import { DEG, clamp, flat, turnTo, yawOf } from '../engine/maths'; import { cast, tell } from './house';
const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z), LAND = [5.16, 2.6, 8.16, 10.16], BED = [8.32, 4.56, 13.32, 10.16], CON = [0, 5.16, 5, 10.16], TOP = V(7.68, .9, 5.15), BOLT = V(5.09, 1.38, 7.12), SHOP = V(1.4, -1.5, 6.9), SILL = { x: .75, z: 8.2 };
/** Checkpoints, in order. */ const STEPS = ['', 'met'];
const inside = (r: number[], p: { x: number; z: number }) => p.x > r[0] && p.x < r[2] && p.z > r[1] && p.z < r[3];

async function story(s: Stage) {
  const you = s.you, t = tell(s), { play } = t, met = STEPS.indexOf(s.from) > 0; s.game.flames!.set(1, true); t.doors(); s.loop('wind', V(11, 2, -1.6), .32); s.loop('wind', V(-1.6, 2, 7), .32); s.loop('chime', V(8, -.9, 12.2), .45); if (s.sound.length('tractor')) s.loop('tractor', V(-4.7, -1.6, -3.4), 1.3);
  for (const n of ['UnderSew', 'UnderBed', 'TapWater', 'Apple', 'EyeWhite', 'EyeIris']) { const o = s.level.named.get(n); if (o) o.visible = false; } for (const id of ['WardL', 'WardR', 'case', 'caseLid', 'letter', 'Nailed']) { const x = s.game.things.all.get(id); if (x) { x.off = true; if (id === 'letter') x.pivot.visible = false; } }
  if (s.sound.length('clock')) s.loop('clock', V(5.38, -1.25, 6.98), 1);
  /* he is stropping his razor, right under the floor of her room. When it stops he isn't in there any more */ let strop = true; { let n = 3; void s.each(() => { if (strop && s.time > n) { n = s.time + 5.5 + Math.random() * 4; play('strop', SHOP, 2); } return false; }); }
  finds(s); void drawer(s, t); const folk = await cast(s, ['mimic'], []), her = folk.on('mimic', SILL.x, SILL.z, 180);
  if (met) { you.pos.set(5.9, 0, 7.4); you.yaw = 0; s.thing('ConDoor').set(1); her.place(1.3, 8.6); s.goal('Get that key', 'It’s round his neck. He won’t sleep till he’s shaved somebody.'); hum(s, her); } else { s.cover(); you.pos.z = 7.15; you.rise = -1.48; you.pitch = 3; you.held = true; void s.show().then(() => s.come({ z: 4.8, rise: 0, pitch: 0 }, 2.6, 'stairs', .42)).then(() => { you.held = false; }); s.goal('Get that key', 'That was a girl’s voice.'); await lindsey(s, t, her); }
  // Down again, and somebody has stopped what he was doing.
  void s.until(() => inside(LAND, you.pos) && you.pos.z < 6.6 && s.time > s.talk + .6).then(async () => { strop = false; await s.wait(1.6); play('floorCreak', V(4.2, -2.4, 8), .9); await s.wait(1.4); play('floorCreak', V(5.6, -2.4, 8.2), .9); });
  await s.use(TOP, 'Go down the stairs', 1.5); you.held = true; s.goal(''); await s.glide({ x: 7.68, z: 5.0, yaw: 90, pitch: -14 }, .7); s.leave('ground', 'upstairs', { to: [{ z: 7.1, rise: -1.44 }], seconds: 2.7, feet: 'stairs', gap: .44, loud: .7 });
}
/** Healing where a house would have it. */
function finds(s: Stage) { const put = (id: string, n: number, at: T.Vector3, back: string) => { void s.find(id, n, at); const t = [...s.game.things.all.values()].at(-1)!; t.back = s.thing(back); }; put('bandaid', 3, V(5.24, 1.29, 1.34), 'cabinet'); put('pills', 1, V(5.24, 1.29, 1.55), 'cabinet'); }
/** She hums when she's nervous. */
function hum(s: Stage, e: Awaited<ReturnType<typeof cast>> extends { get(k: never): infer E } ? E : never) { let n = s.time + 6; void s.each(() => { if (s.time > n && s.time > s.talk) { n = s.time + 16 + Math.random() * 12; if (s.sound.length('J27')) s.sound.play('J27', e.mouth, .8, { follow: true }); } return false; }); }

/** Connie's room, bolted from the outside. */
async function lindsey(s: Stage, t: ReturnType<typeof tell>, e: Parameters<typeof hum>[1]) {
  const { play, line, think } = t, you = s.you, door = s.thing('ConDoor'), bar = s.level.named.get('ConBolt'), say = (id: string, text: string, volume = 1.1) => line(id, text, e.mouth, { follow: true, volume }); door.off = true;
  /* she has heard him on the stairs */ void s.wait(2.6).then(async () => { if (!door.off) return; await line('J1', 'Dad? ... Dad?', V(4.2, 1.45, 7.4), { volume: 1.3 }); if (door.off) await think('D23', 'Kayla? Oh, thank God. Baby, it’s me. It’s Dad, I got you, I got you...'); });
  await s.use(BOLT, 'Slide the bolt', 1.5, 'pinch'); play('bolt', BOLT, 1.1); if (bar) { bar.matrixAutoUpdate = true; const z = bar.position.z, t0 = s.time; void s.each(() => { const k = clamp((s.time - t0) / .5); bar.position.z = z + .09 * k; bar.updateMatrixWorld(true); return k >= 1; }); } s.goal(''); door.off = false; door.locked = false;
  await s.when('ConDoor', 'open'); s.found(); /* a young woman at the window, with her back to him */ await s.until(() => inside(CON, you.pos) || (door.k > .6 && s.looks(e.chest(), 7, 26))); await s.wait(1.5);
  /* and she turns round */ let face = true, step = 0; void s.each((dt) => { if (face) e.yaw += clamp(turnTo(e.yaw, yawOf({ x: you.pos.x - e.pos.x, z: you.pos.z - e.pos.z })), -1, 1) * Math.min(1, dt * 1.7) * Math.min(60, Math.abs(turnTo(e.yaw, yawOf({ x: you.pos.x - e.pos.x, z: you.pos.z - e.pos.z })))); return step > 8; }); play('bareStep', V(SILL.x, .05, SILL.z), .8); await s.wait(.5); play('bareStep', V(SILL.x + .1, .05, SILL.z), .7); await s.wait(.7); e.look.only('grin', .7); await say('J4', 'You’re not Dad.'); await s.wait(.5);
  await think('D90', 'You’re not... Where is she? Where is she? Please, she’s my... Where’s my daughter?'); await s.wait(.9);
  if (s.had('road', 'poster')) { await think('D26', 'I know you. I know your face, you’re... you’re on that pole. Down by the road. ... Lindsey? You’re Lindsey.'); e.look.only('wide', .15); await s.wait(1.1); await say('J19', 'Don’t say that. He’ll hear you. ... I’m Connie.'); await s.wait(1.2); }
  e.look.only('cry', .8); await say('J11', 'I saw you. At supper. I didn’t tell.'); await s.wait(.8); s.goal('Get that key', 'It’s round his neck.'); await say('J17', 'He’s got the key round his neck. He won’t sleep till he’s shaved somebody.'); await s.wait(.7); e.look.only('grin', .9); await say('J18', 'If you sit still, he’s nice.'); await s.wait(1);
  await think('D91', 'Hey. Hey, come on. Come with me. It’s open, see? Look. It’s open.');
  // She comes with him as far as the doorstrip.
  /* she would come close, but never as close as the door */ face = false; e.look.only('wide', .6); await s.walk(e, 3.5, 7.5, .7); await s.walk(e, 4.55, 7.4, .55); face = true; await s.wait(1.4); play('bareStep', V(4.7, .05, 7.45), .6); await s.wait(.8); e.look.only('cry', .6); await say('J14', 'I can’t. I’m not allowed past the door.'); await s.wait(1.6); e.look.only('wide', .5); await say('J20', 'When you take her... who’s he going to have?');
  s.mark('met'); s.checkpoint('met'); s.goal('Get that key', 'It’s round his neck. He won’t sleep till he’s shaved somebody.'); await s.wait(2.2); face = false; void s.walk(e, 1.3, 8.6, .6).then(() => { e.stand(); e.look.only('wide', 0); hum(s, e); step = 9; });
}
/** The old man's bedroom. One side of the bed is always made. In her drawer lies her revolver. */
async function drawer(s: Stage, t: ReturnType<typeof tell>) {
  const you = s.you, d = s.thing('her_door01'), here = s.game.things; { const [b, g] = await Promise.all([s.game.assets.model('gunbelt.glb'), s.game.assets.model('revolver.glb')]); also('revolver', () => folded(b, g, 3)); }
  if (here !== s.game.things || you.bag.has('revolver') || s.used.includes('revolver')) return; void s.find('revolver', 1, V(9.84, d.at.y - .045, 4.90), 'Take the revolver', 90); const gun = [...s.game.things.all.values()].at(-1)!; gun.in = d; d.pivot.attach(gun.pivot);
  await s.until(() => gun.taken); if (you.bag.has('revolver')) you.bag.take('revolver'); if (!s.used.includes('revolver')) s.used.push('revolver'); await s.until(() => !s.game.hands.busy); void s.game.hands.arm?.('revolver', { rounds: 3, look: true }); await s.wait(3.5); await t.think('D52', 'Three. Okay. Three.'); void BED; void flat; void DEG;
}
export const upstairs: Place = { file: 'upstairs.json', sounds: ['chime', 'stairs', 'doorOpen', 'doorShut', 'doorLocked', 'doorCreak', 'drawerOpen', 'drawerShut', 'cupboardOpen', 'cupboardShut', 'lighterFlick', 'lighterShut', 'latch', 'lock', 'bolt', 'clock', 'blow', 'sockStep', 'bareStep', 'floorCreak', 'wind', 'strop', 'tractor', 'takePaper', 'takeCloth', ...'J1 D52'.split(' '), ...'D23 D26 D90 D91 J11 J14 J17 J18 J19 J20 J27 J4'.split(' ')], people: ['mimic'], props: [], carries: true, unarmed: true, pockets: [...POCKETS, ['lighter', 1], ['candle', 1]], next: 'ground', story };
