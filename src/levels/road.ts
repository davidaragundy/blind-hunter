/** Old Route 16, by her car. */
import * as T from 'three'; import type { Place, Stage } from '../game/stage'; import type { Voice } from '../engine/audio'; import { DEG, chase, clamp, flat, turnTo, yawOf } from '../engine/maths'; import { call } from './call'; import { Phone, PHONE } from './phone'; import { tell } from './house'; import { flush } from './crow';
const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
/** How the ground lies: read once off the real thing, a hand's width at a time, because the road is not flat and his feet have to be on it. */
function lie(s: Stage) { const N = 8, seen = new Map<string, number>(), down = V(0, -1, 0), at = (i: number, j: number) => { const k = i + ',' + j; let y = seen.get(k); if (y === undefined) { y = -9; for (const n of ['Road', 'VergeE', 'VergeW', 'FloorE', 'FloorW', 'Drive']) { const m = s.level.named.get(n)!, r = new T.Raycaster(V(i / N, 6, j / N), down, 0, 9); y = Math.max(y, r.intersectObject(m, false)[0]?.point.y ?? -9); } if (y < -8) y = 0; seen.set(k, y); } return y; };
  return (x: number, z: number) => { const a = x * N, b = z * N, i = Math.floor(a), j = Math.floor(b), f = a - i, g = b - j; return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g; }; }
/** Materials outlive a place, and one is only taught this once. */ const done = new WeakSet<T.Material>();
/** What paint, glass, chrome and wet tar mirror: the road itself, looked at once from beside her door. */
function mirror(s: Stage) {
  const v = s.game.view, gl = v.gl, L = s.level, shiny = /^(paint|carglass|lens|chrome|shard)/, seen = new Set<T.MeshStandardMaterial>(), hid: T.Object3D[] = []; for (const m of L.still) { const k = m.material as T.MeshStandardMaterial; if (shiny.test(k.name) || /^(Road|Ford|Car|His|Driver|Seat|Leaf)/.test(m.name)) { if (shiny.test(k.name) || /^(Road|Ford)$/.test(m.name) || /^Leaf|Wheel$/.test(m.name)) seen.add(k); if (!/^(Road|Ford|Leaf)/.test(m.name)) { m.visible = false; hid.push(m); } } }
  const size = 128, t = new T.WebGLCubeRenderTarget(size, { type: T.HalfFloatType }), c = new T.CubeCamera(.1, 80, t); c.position.set(.3, 1.0, .6); v.world.add(c); c.update(gl, v.world); c.removeFromParent(); const p = new T.PMREMGenerator(gl), e = p.fromCubemap(t.texture); p.dispose(); t.dispose(); for (const o of hid) o.visible = true;
  for (const m of seen) { m.envMap = e.texture; m.envMapIntensity = 1; if (done.has(m)) continue; done.add(m); const before = m.onBeforeCompile, key = m.customProgramCacheKey(); /* only what it mirrors: the light that falls on it is worked out already */ m.onBeforeCompile = (k, r) => { before.call(m, k, r); k.fragmentShader = k.fragmentShader.replace('#include <lights_fragment_maps>', 'vec3 fallen = irradiance;\n#include <lights_fragment_maps>\nirradiance = fallen;'); }; m.customProgramCacheKey = () => key + '+mirror'; m.needsUpdate = true; }
}
/** Standing on one spot, how he has to turn his head to have this in the middle: metres are the real height of his eyes there. */
const facing = (from: { x: number; z: number }, eye: number, p: T.Vector3) => ({ yaw: yawOf({ x: p.x - from.x, z: p.z - from.z }), pitch: Math.atan2(p.y - eye, Math.hypot(p.x - from.x, p.z - from.z)) / DEG });
async function story(s: Stage) {
  const you = s.you, view = s.game.view, sound = s.sound, ground = lie(s), spot = (n: string) => { const [x, y, z = 0] = (s.level.data as unknown as { spots: Record<string, number[]> }).spots[n]; return V(x, z, y); }, { play, line, think } = tell(s); mirror(s);
  /* his feet are on the road unless the story lifts them */ let feet = true; you.rise = ground(you.pos.x, you.pos.z); void s.each((dt) => { if (feet) you.rise = chase(you.rise, ground(you.pos.x, you.pos.z), 14, dt); });
  const glass = spot('glass'), board = spot('board'), chain = spot('chain'), tire = spot('tire'), seat = spot('seat'), coat = spot('coat'), box = V(4.75, 1.1, -7.05);
  // Her window is all over the road, and he hears it under his boots.
  for (let i = 0; i < 46; i++) { const a = Math.random() * 6.28, r = Math.sqrt(-2 * Math.log(1 - Math.random() * .98)) * .36, x = glass.x - .15 + Math.cos(a) * r, z = glass.z + Math.sin(a) * r; s.level.shards.push({ b: { x, y: ground(x, z), z } } as unknown as (typeof s.level.shards)[0]); }
  hazards(s, play); for (const [p, v] of [[V(-9, 6, 4), .45], [V(12, 7, -7), .55]] as const) if (sound.length('wind')) s.loop('wind', p, v);
  let black = 1; void s.each((dt) => { if (black < 1) black = Math.max(0, black - dt / 3.5); view.feel.fade = Math.max(view.feel.fade, black); return black <= 0; });
  const again = s.from === 'called'; s.game.input.enabled = false; you.held = true;
  if (!again) {
    you.yaw = facing(you.pos, 1.5, V(2, .9, .4)).yaw; await s.wait(.8); await call(s, line);
    // Four hours of road, and then the engine stops.
    const inside = sound.play('carInside', null, 0, { loop: true, pitch: 0 }) as Voice & { volume: number }; sound.air?.set('house', .1); let v = 0; void s.each((dt) => { v = Math.min(.5, v + dt / 3); inside.volume = v; return v >= .5; }); await s.wait(5.2); play('carStops', null, .9, { pitch: 0 }); await s.wait(1.6); play('engineOff', null, 0.9, { pitch: 0 }); await s.each((dt) => { v -= dt * .2; inside.volume = Math.max(0, v); return v <= 0; }); inside.stop(); await s.wait(3.4); sound.air?.set('open', 1.2); const door = V(you.pos.x - .8, .9, you.pos.z - .3); play('carDoorOpen', door, .9); await s.wait(2.3); play('stone', you.pos.clone(), .5); await s.wait(.5); play('carDoor', door, .9); await s.wait(.8); play('stone', you.pos.clone(), .6); await s.wait(.55); play('stone', you.pos.clone(), .7); await s.wait(.5);
    black = .99; await s.wait(1.6);
  } else { you.pos.set(3.6, 0, -3.6); you.yaw = 60; black = .99; }
  s.game.input.enabled = true; you.held = false;

  /** Leans in to look at something, and says what he sees. */ const lean = async (p: T.Vector3, from: { x: number; z: number }, down: number, long: number, say: () => Promise<unknown> | void) => {
    s.game.input.enabled = false; feet = false; const was = { x: you.pos.x, z: you.pos.z }, g = ground(from.x, from.z), eye = 1.62 + g - down; play('jacketTurn', you.eye, .5); await s.glide({ ...from, rise: g - down, ...facing(from, eye, p) }, 1.1); await Promise.all([say(), s.wait(long)]); await s.glide({ ...was, rise: ground(was.x, was.z), pitch: Math.min(0, you.pitch * .3) }, .8); feet = true; you.held = false; s.game.input.enabled = true; };
  const quiet = () => s.until(() => s.time >= s.talk && !s.game.hands.busy && s.game.input.enabled); let step = again ? 3 : 0; const once = (test: () => boolean, f: () => void) => void s.until(() => test() && s.time >= s.talk).then(f);
  once(() => you.pos.z > 11.6, () => s.say('Flooded. Nobody’s coming from that side.', 3)); once(() => you.pos.z < -11, () => s.say('Not without her.', 2.4)); once(() => step < 3 && flat(you.pos, chain) < 2, () => s.say('Her car first.', 2.2));
  void s.use(box, 'Read', 1.4).then(() => s.say('TOLER. The flag is up. He’s expecting mail.', 3));

  if (!again) {
    s.goal('That’s Kayla’s car.'); void s.until(() => you.pos.z > -3.4).then(async () => { play('takeCloth', coat, .25); await think('D4', 'Four hours. I told you to take this road. I told you to.'); });
    void s.use(coat, 'Look', 1.35).then(() => lean(coat, { x: coat.x - .62, z: coat.z + .28 }, .42, 2.6, () => { play('takeCloth', coat, .5); s.say('Her raincoat. He pulled her out over the glass.', 3.2); }));
    void s.wait(24).then(() => { if (!step) s.goal('Look inside her car.'); });
    // What she was bringing him.
    await s.use(V(seat.x - .75, seat.y, seat.z), 'Look inside', 1.75); await lean(V(seat.x + .02, seat.y - .02, seat.z - .02), { x: 1.52, z: seat.z + .12 }, .5, 4.4, async () => { play('glassStep', V(1.4, 0, seat.z), .5); await s.wait(1); s.say('A present. She wrote DAD on it.', 3); }); step = 1;
    await quiet(); s.goal('One of her front tires is flat.'); void s.wait(30).then(() => { if (step === 1) s.goal('The flat tire is on the driver’s side, by the open door.'); });
    // One tire, and it did not wear through.
    await s.use(tire, 'Look', 1.7); await lean(tire, { x: tire.x - .72, z: tire.z - .42 }, .95, 3, () => { s.say('Punctured. All the way round.', 3); }); step = 2; await quiet(); s.goal('Follow the black mark back. What did she hit?');
    void s.wait(35).then(() => { if (step === 2) s.goal('In the ditch behind her car, on this side of the water.'); });
    // Painted the colour of the road, by hand.
    void s.until(() => flat(you.pos, board) < 3).then(() => flush(s, play, V(board.x + .5, ground(board.x + .5, board.z + 1.3) + .3, board.z + 1.3), V(.5, 0, 1)));
    await s.use(V(board.x, ground(board.x, board.z), board.z), 'Look', 1.9); await lean(V(board.x, ground(board.x, board.z) + .1, board.z), { x: board.x - .75, z: board.z - .25 }, .95, 3.2, async () => { s.say('Nails. Painted the colour of the road.', 2.6); await s.wait(2.4); await think('D5', 'Somebody made this.'); }); step = 3; await quiet(); await s.wait(.7);
    // Three percent. It shows him where she is, and then it is gone.
    const them = new Phone(s); let over = () => {}, dark = () => {}; const end = new Promise<void>((f) => { over = f; }); let up = false; const say = (id: string, text: string) => line(id, text, id[0] === 'D' ? null : them.ear, { follow: id[0] !== 'D', phone: id[0] !== 'D' }); s.say('Her phone is still on. It’s up that hill.', 3.6); if (s.game.hands.listen) void s.game.hands.listen('mapphone', (o) => { up = true; dark = () => o.traverse((m) => { if (m.name === 'screen') { const k = ((m as T.Mesh).material as T.MeshStandardMaterial).clone(); k.emissiveIntensity = 0; k.map = null; k.color.set(0x050506); (m as T.Mesh).material = k; } }); return end; }, 3); else up = true;
    await s.until(() => up); /* and he turns to look up there */ const t1 = s.time; void s.each((dt) => { const d = turnTo(you.yaw, yawOf({ x: 14 - you.pos.x, z: -7 - you.pos.z })); you.yaw += d * Math.min(1, dt * 2.2); you.pitch += (4 - you.pitch) * Math.min(1, dt * 2.2); return s.time - t1 > 2.2; }); await s.wait(.4); await them.dial(1); await say('O1', 'Sir, the ford’s under water. A deputy can be there in two hours. Do not go up there. Sir?'); await say('D6', 'She’s up there. I can see her. She’s right there!'); await them.lost(); dark(); over(); await s.wait(2.4); s.say('Dead.', 1.8); s.checkpoint('called');
  }
  // With the phone goes the last light on her car, and then, up there, somebody rings for supper.
  await s.wait(again ? .5 : 1.2); weak = true; await s.wait(again ? .5 : 2.6); if (sound.length('supperBell')) { play('supperBell', V(46, 14, -26), 1.6); } await s.wait(1.8); s.goal('She’s up that hill. Take the drive past the mailbox.');
  const way = (x: number) => -4.5 - .075 * Math.max(0, x - 6.5) ** 1.6;
  await s.use(V(chain.x, .8, chain.z + .8), 'Step over', 1.8); s.game.input.enabled = false; feet = false; const z = clamp(you.pos.z, chain.z - 1.1, chain.z + 1.2), side = Math.abs(z - chain.z) < .5 ? chain.z + .75 : z, yaw = yawOf({ x: 1, z: -.12 }); await s.glide({ x: chain.x - .42, z: side, yaw, pitch: -28, rise: ground(chain.x - .42, side) }, .9); play('chains', V(chain.x, .6, side), .6); play('jacket', you.eye, .6); await s.glide({ x: chain.x + .02, rise: ground(chain.x, side) + .12, pitch: -34 }, .75); await s.glide({ x: chain.x + .6, rise: ground(chain.x + .6, side), pitch: -6 }, .75); play('gravel', you.pos.clone(), .8); play('chains', V(chain.x, .6, side), .35); feet = true; you.held = false; s.game.input.enabled = true; s.goal('Up the hill.');
  // The way up goes dark before he is at the top, and the next thing he hears is the gate.
  await s.until(() => you.pos.x > 10.4); s.game.input.enabled = false; you.held = true; const t0 = s.time, from = { x: you.pos.x, z: you.pos.z }; let trod = 0; await s.each((dt) => { const k = (s.time - t0) / 3.2; you.pos.x += dt * .85; you.pos.z = from.z + (way(you.pos.x) - from.z) * Math.min(1, (you.pos.x - from.x) / 1.5); you.yaw += turnTo(you.yaw, yawOf({ x: 1, z: -.45 })) * dt * 1.5; view.feel.fade = Math.max(view.feel.fade, clamp(k)); if (s.time - trod > .56) { trod = s.time; play('gravel', you.pos.clone(), .7); } return k >= 1; }); s.goal(''); s.leave('yard');
}
/** Her battery has been running down for four hours. */ let weak = false;
/** All four corners of her car, slower and duller by the minute, until the battery is flat. */
function hazards(s: Stage, play: (n: string, at: T.Vector3 | null, v?: number, o?: object) => unknown) {
  weak = false; const f = s.game.flames!, lamps: T.MeshStandardMaterial[] = [], hers = V(2.3, .9, .9); f.sun = true; f.set(0, true); s.level.root.traverse((o) => { if (/^Turn(Front|Back)/.test(o.name) && (o as T.Mesh).isMesh) { const m = (o as T.Mesh).material as T.MeshStandardMaterial; m.emissive.set(1, .3, .02); lamps.push(m); } }); let t = 0, on = false, k = 1, glow = 0;
  void s.each((dt) => { t += dt; if (weak) k = Math.max(0, k - dt / 2.8); const long = .35 + .5 * (1 - k); if (t > long) { t = 0; on = !on && k > .06; if (k > .06) play(on ? 'relayOn' : 'relayOff', hers, 1); } glow = chase(glow, on ? k : 0, on ? 22 : 14, dt); f.set(glow, true); for (const m of lamps) m.emissiveIntensity = glow * 5; return k <= 0 && glow < .004; }).then(() => { f.set(0, true); });
}
export const road: Place = { file: 'road.json', made: 'open', unarmed: true, carries: true, people: [], next: 'yard', sounds: [...PHONE, 'wind', 'relayOn', 'relayOff', 'carStops', 'engineOff', 'carDoorOpen', 'carDoor', 'stone', 'gravel', 'chains', 'glassStep', 'takeCloth', 'crowFly', 'crowCaw', 'supperBell', 'jacket', 'jacketTurn', ...'N1 N2 D1 N3 D2 N4 A1 N5 A2 N6 D3 D4 D5 O1 D6'.split(' ')], story };
