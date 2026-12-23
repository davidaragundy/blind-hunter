/** The Toler house, ground floor. In by the back door with nothing in your hands: find a light, sit through his supper, find out where she went, and get out of his way with a gun. */
import * as T from 'three'; import type { Place, Stage } from '../game/stage'; import type { Enemy } from '../game/enemy'; import type { Voice } from '../engine/audio'; import { STAND } from '../game/things'; import { POCKETS } from '../game/bag'; import { touch } from '../settings'; import { DEG, flat, pick, turnTo, yawOf } from '../engine/maths'; import { scares } from './scares';
const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z), CLOCK = V(5.38, 1.4, 6.98), STOVE = V(12.78, .5, .62), TABLE = V(10.85, .5, 7.6), UPSTAIRS = V(7.68, 3.4, 6), DEN = [0, 0, 5, 4], DIN = [8.32, 5.16, 13.32, 10.16], KIT = [8.32, 0, 13.32, 5], PAR = [0, 4.16, 5, 10.16], HALL = [5.16, 5.32, 8.16, 10.16], MUD = [5.16, 0, 8.16, 3], CLOSET = [4, 5.3, 5, 6.3], DENDOOR = V(1.6, 1.1, 4.08);
/** Checkpoints, in order. */ const STEPS = ['', 'supper', 'coat', 'thrown', 'gun'];
/** What the story and the small frights share. */
export type Night = { /** Nothing else is going on. */ calm: boolean; /** He has heard the recording. */ heard: boolean; ticking: boolean; relight: () => void; last: number };

async function story(s: Stage) {
  const you = s.you, sound = s.sound, light = s.game.light, flames = s.game.flames!, step = STEPS.indexOf(s.from), night: Night = { calm: false, heard: step >= 2, ticking: step < 3, relight: () => {}, last: 0 };
  const play = (n: string, at: T.Vector3 | null, v = 1, o = {}) => sound.play(sound.length(n) ? n : STAND[n] ?? n, at, v, o), within = (r: number[], p: { x: number; z: number } = you.pos) => p.x > r[0] && p.x < r[2] && p.z > r[1] && p.z < r[3], part = (n: string) => s.level.named.get(n), show = (n: string, on: boolean) => { const o = part(n); if (o) o.visible = on; };
  /** Somebody says it, or, until it is recorded, it is only read. */
  const line = async (id: string, text: string, at: T.Vector3 | null, { volume = 1, follow = false, least = 1.2 + text.length * .055 } = {}) => { await s.until(() => s.time >= s.talk); const long = sound.length(id) || least; s.talk = s.time + long + .3; if (sound.length(id)) sound.play(id, at, volume, { pitch: 0, follow }); s.say(text, long + .5); await s.wait(long + .3); };
  const think = (id: string, text: string) => line(id, text, null);
  /** A thought, if after that long it is still true. */
  const nudge = (seconds: number, still: () => boolean, id: string, text: string) => void s.wait(seconds).then(() => { if (still()) void think(id, text); });
  for (const n of ['NameERIC', 'PegERIC']) show(n, step >= 4); s.thing('gunkey').off = true;

  // What always sounds: the clock, the stove. The clock can be stopped, and then the whole house hears that it stopped.
  void clock(s, night, play); if (sound.length('stove')) s.loop('stove', STOVE, .8);
  // Doors give way to whoever walks through them.
  const shut = new Set<string>(); void s.each(() => { for (const e of s.game.enemies) if (e.alive) for (const t of s.game.things.all.values()) if (t.d.blocks && t.d.kind === 'turn' && t.k < .85 && !t.locked && !t.off && !shut.has(t.d.id)) { const c = t.box.getCenter(V(0, 0, 0)); if (flat(c, e.pos) < 1) { shut.add(t.d.id); play('doorOpen', c, .8); void t.swing(1, .9, s.each).then(() => shut.delete(t.d.id)); } } });
  // A flame that was blown out is lit again: both hands, three seconds.
  let had = light.kind; night.relight = () => { had = light.kind; if (light.flaming) { light.blow(); play('blow', you.eye.clone().addScaledVector(you.ahead, -.35), .9); void s.wait(3.2).then(() => { if (light.kind === 'none') { play('lighterFlick', null, .7); light.take(had); } }); } };
  s.thing('lighter').on.push((w) => { if (w === 'take') { play('lighterFlick', null, .7); light.take('lighter'); } }); s.thing('spareCandle').on.push((w) => { if (w === 'take') { play('lighterFlick', null, .6); light.take('candle'); } });
  void finds(s, think); const keys = keyring(s); void scares(s, night, play);

  if (step <= 0) await arrive(s, line, think, nudge, play);
  if (step <= 1) { if (step < 1) await supper(s, line, play, flames); else flames.set(0, true); await coat(s, night, line, think, nudge, play); } else flames.set(0, true);
  if (step <= 2) { if (step === 2) s.goal('The clock. Then something heavy, on stone. By the kitchen.'); await cabinet(s, night, think, nudge); await caught(s, night, line, play); }
  if (step <= 3) await siege(s, night, line, think, play, step === 3);
  // Down. The chair at the table has a name in it now.
  if (step === 4) { you.pos.set(2.4, 0, 2.4); you.yaw = 90; s.thing('casegun').gone(); s.thing('gunbars').set(1); crack(s, 0); crack(s, 1); const b = part('CodyBoard'); if (b) b.visible = false; }
  for (const n of ['NameERIC', 'PegERIC']) show(n, true); s.checkpoint('gun'); night.calm = true; s.goal(keys.taken ? 'His keys. The steel door behind the pantry shelf.' : 'Take his keys out of the cabinet. Then the steel door.');
  if (!keys.taken) void s.when('housekeys', 'take').then(() => s.goal('The steel door, behind the pantry shelf.'));
  void s.enter([8.32, 5.2, 13.3, 10]).then(async () => { await s.until(() => s.level.phys.clear(you.eye, V(12.7, 1, 7.62)) && flat(you.pos, { x: 12.4, z: 7.6 }) < 2.8); await think('ericChair', 'Eric. That’s my name. He burned my name in the chair.'); });
  await s.when('Cellar', 'open'); night.calm = false; await s.enter([6.9, 4.55, 8.2, 5.4]); s.game.input.enabled = false; you.held = true; let dark = 0; void s.each((dt) => { dark = Math.min(1, dark + dt / .8); s.game.view.feel.fade = Math.max(s.game.view.feel.fade, dark); });
  play('stairs', V(7.6, -.8, 5.8), .9); await s.wait(4.6); play('doorSlam', V(7.6, .8, 5.3), 1); await s.wait(1.6); s.game.input.enabled = true; s.leave('basement');
}
type Line = (id: string, text: string, at: T.Vector3 | null, o?: { volume?: number; follow?: boolean; least?: number }) => Promise<void>; type Think = (id: string, text: string) => Promise<void>; type Nudge = (seconds: number, still: () => boolean, id: string, text: string) => void; type Play = (n: string, at: T.Vector3 | null, v?: number, o?: object) => Voice;
const inside = (r: number[], p: { x: number; z: number }) => p.x > r[0] && p.x < r[2] && p.z > r[1] && p.z < r[3];

/** One second a swing. */
async function clock(s: Stage, night: Night, play: Play) {
  const swing = s.thing('pendulum').pivot; let t = 0, side = 1; await s.each((dt) => { if (!night.ticking) { swing.rotation.x *= Math.exp(-8 * dt); return false; } t += dt; swing.rotation.x = Math.sin(t * Math.PI) * 3.2 * DEG; const k = Math.sign(Math.sin(t * Math.PI + 1.2)); if (k !== side) { side = k; if (s.sound.length('clockTick')) play('clockTick', CLOCK, .55, { pitch: .008 }); } return false; });
}
/** Healing where a house would have it, and his keys behind the bars. */
async function finds(s: Stage, think: Think) {
  void s.find('bandaid', 2, V(2.35, .3, 9), undefined, 30); void s.find('bandage', 1, V(9.36, .2, .3)); s.thing('kcup0').on.push(() => {}); void s.when('vest', 'press').then(() => { if (s.you.bag.add('shells', 3)) { s.sound.play('shellIn', null, .7); s.say('Three shells in the pocket.', 2.2); } s.thing('vest').off = true; }); void s.when('Front', 'locked').then(() => think('ericChained', 'Chained, from the inside. He doesn’t want anybody leaving.'));
}
function keyring(s: Stage) { const at = V(2.32, .52, .3); void s.find('housekeys', 1, at, 'Take his keys'); const t = [...s.game.things.all.values()].find((t) => t.d.item?.id === 'housekeys')!; t.back = s.thing('gunbars'); s.game.things.all.set('housekeys', t); return t; }

async function arrive(s: Stage, line: Line, think: Think, nudge: Nudge, play: Play) {
  const you = s.you, view = s.game.view; let black = 1; s.game.input.enabled = false; you.held = true; void s.each((dt) => { if (black < 1) black = Math.max(0, black - dt / 2.4); view.feel.fade = Math.max(view.feel.fade, black); return black <= 0; });
  await s.wait(.8); await line('kaylaSweet', '“It’s fine, Dad. Somebody’s stopping. It’s some old guy. He’s sweet.”', null); await line('arlieFroze', '“You hungry, sweetheart? You look half froze.”', null); await line('ericFour', 'That was four hours ago. Her car is empty, and her phone says she’s in this house.', null);
  play('key', V(6.2, 1, 0), .8); await s.wait(.7); play('doorOpen', V(6.4, 1, 0), .7); await s.wait(1.1); play('doorShut', V(6.4, 1, 0), .5); black = .99; await s.wait(.9); s.game.input.enabled = true; you.held = false;
  s.goal('Find a light. Something is burning, further in.'); void think('ericDark', 'Can’t see a thing. There’s something burning. Tobacco.'); const dark = () => s.game.light.kind === 'none'; nudge(45, dark, 'ericParlour', 'Pipe smoke. It’s coming from across the hall, past the clock.'); nudge(100, dark, 'ericLeft', 'The room on the left of the hall. The door’s open a crack.');
  void rocking(s, play); await s.until(() => !dark()); s.goal('Look for Kayla.'); void s.enter(DIN).then(() => think('ericNames', 'Names. He burned their names in the chairs.'));
  const t = s.time; await s.until(() => (inside(DIN, s.you.pos) && s.time > t + 6) || s.time > t + 45); await s.wait(5);
}
/** Somebody got up a moment ago. */
async function rocking(s: Stage, play: Play) {
  const c = s.level.items.get('rocker'); if (!c) return; const rest = c.quaternion.clone(), y = c.position.y, axis = V(1, 0, 0), q = new T.Quaternion(); let t = 0, a = 1, side = 1; c.traverse((o) => { o.matrixAutoUpdate = true; });
  await s.each((dt) => { const near = inside(PAR, s.you.pos); if (!near && a === 1) { t += dt; } else { t += dt; a = Math.max(0, a - dt / 14); } const k = Math.sin(t * 2.6) * a * 7 * DEG; c.quaternion.copy(rest).multiply(q.setFromAxisAngle(axis, k)); c.position.y = y + (1 - Math.cos(k)) * .4; c.updateMatrixWorld(true); const n = Math.sign(Math.cos(t * 2.6)); if (n !== side) { side = n; if (a > .06) play(s.sound.length('rocker') ? 'rocker' : 'pwood', V(1.75, .1, 7.3), .35 * a); } return a <= 0; }); c.quaternion.copy(rest); c.position.y = y; c.updateMatrixWorld(true);
}

/** He calls them to eat, and you have as long as it takes him to come down. */
async function supper(s: Stage, line: Line, play: Play, flames: { set(on: number, now?: boolean): void }) {
  const you = s.you; let where = '' as '' | 'table' | 'closet', over = false, found = false; const closet = s.thing('Closet'); play('supperBell', V(7.7, 3.2, 6.4), 1); await s.wait(.9);
  void line('paBack', 'Well now... somebody left my door open. Supper’s still hot. I kept it hot for you.', V(7.6, 3.2, 6), { volume: 1.6 }); s.goal('Hide. Under the table, or in the closet in the parlour.');
  // under the table: down on your knees, and only legs to look at
  const edge = TABLE.clone(); void s.each(() => { edge.set(Math.min(11.9, Math.max(9.8, you.pos.x)), .5, Math.min(8, Math.max(7.2, you.pos.z))); return over; });
  const hideOffer = async (): Promise<void> => { await s.use(edge, 'Hide under the table', 1.5); if (over || found) return; const from = you.pos.clone(); play('drag', TABLE, .3); await s.glide({ x: 10.75, z: 7.62, rise: -1.02, yaw: -88, pitch: 4 }, 1.1); if (found) return; where = 'table' as typeof where; you.held = true; await s.wait(2.5); await s.use(TABLE, 'Come out', 2.5); if (found) return; where = ''; const out = [from, V(9.0, 0, 9.0), V(12.4, 0, 9.0), V(12.6, 0, 6)].find((p) => s.level.nav.open(p) && s.game.enemies.every((e) => flat(e.pos, p) > .8)) ?? from; await s.glide({ x: out.x, z: out.z, rise: 0, pitch: 0 }, 1); you.held = false; if (!over) return hideOffer(); };
  void hideOffer(); void s.each(() => { if (over || found) return true; const c = inside(CLOSET, you.pos) && !closet.open; if (c && where === '') where = 'closet'; else if (!c && where === 'closet') where = ''; return false; });
  await s.wait(9); for (let i = 0; i < 12; i++) { const k = i / 11; play('stairs1', V(7.68, 2.6 * (1 - k), 5.4 + 3 * k), .8); play('boot', V(7.68, 2.6 * (1 - k) + .05, 5.4 + 3 * k), .5); await s.wait(.62); }
  const he = s.spawn(...(inside(HALL, you.pos) ? [7.2, 4.2] : [6.7, 8.9]) as [number, number], 0, 'pa'); if (!he) { over = true; return; } he.tool?.removeFromParent(); he.tool = null; he.tread = 'sockStep';
  const others: Enemy[] = [], sees = () => { if (where || you.held) return false; const d = flat(he.pos, you.pos); if (d > 7) return false; const off = Math.abs(turnTo(he.yaw, yawOf({ x: you.pos.x - he.pos.x, z: you.pos.z - he.pos.z }))); return (d < 1.3 || off < 70) && s.level.phys.clear(he.mouth, you.eye); };
  const gone = async () => { for (const e of [...others, he]) s.game.remove(e); };
  void s.each(() => { if (over || found) return true; if (sees()) { found = true; void throwOut(); } return false; }); let done = false;
  const throwOut = async () => { // he takes your face in both hands, and puts you out of the room
    for (const o of others) o.stand(you.pos); s.talk = 0; he.walk(you.pos.x, you.pos.z, 1.7, you.pos); const t = s.time; await s.until(() => { if (flat(he.pos, you.pos) > 1 && he.arrived) he.walk(you.pos.x, you.pos.z, 1.9, you.pos); return flat(he.pos, you.pos) < 1.05 || s.time > t + 9; }); you.held = true; const to = yawOf({ x: he.pos.x - you.pos.x, z: he.pos.z - you.pos.z }); void s.glide({ yaw: to, pitch: 6 }, .35); he.stand(you.pos); void line('voiceFound', 'Look at me!', he.mouth, { follow: true }); await s.wait(1.3); void line('paSorry', 'I’m sorry. I’m sorry, son. I didn’t mean to shout.', he.mouth, { follow: true }); await s.wait(3.2); you.held = false; you.struck(25, he.pos, 'pa'); you.held = true;
    if (you.health <= 0) return; let k = 0; const stop = s.each((dt) => { k = Math.min(1, k + dt * 3); s.game.view.feel.fade = Math.max(s.game.view.feel.fade, k); return s.time > t + 60 || done; }); void stop; play('bodyFall', you.pos.clone(), 1); await s.wait(1.4); await gone(); flames.set(0, true); s.thing('MudHall').set(0); you.pos.set(6.9, 0, 1.6); you.yaw = 180; you.pitch = 0; you.rise = -1.1; await s.wait(.6); done = true; play('doorShut', V(5.7, 1, 3.08), .9); await s.glide({ rise: 0 }, 1.8); you.held = false; over = true; };
  // They come in, and sit down. From down here it is feet.
  await s.walk(he, 9.1, 8.0, .75, TABLE); if (found) { await s.until(() => over); return after(s, line); } he.sit(9.55, 7.6, 0);
  for (const [x, z, kind, tread] of [[7.4, 4.3, 'dustin', 'sockStep'], [7.1, 3.8, 'mimic', 'bareStep']] as const) { const e = s.spawn(x, z, 0, kind); if (e) { e.tread = tread; others.push(e); } } const [boy, girl] = others, to = async (e: Enemy | undefined, late: number, x: number, z: number, sx: number, sz: number, yaw: number) => { if (!e) return; await s.wait(late); await s.walk(e, x, z, .75, TABLE); if (!found && !over) e.sit(sx, sz, yaw); };
  void to(boy, .2, 11.9, 9.0, 11.4, 8.46, 270); void to(girl, 1.6, 11.9, 6.2, 11.4, 6.74, 90);
  const still = () => !found, all = [he, ...others]; await s.wait(5); if (still()) await line('paSupper', 'You hungry, son? Please say you’re hungry. Your sister wouldn’t eat.', he.mouth, { follow: true, volume: 1.2 });
  let eating = still(); if (still()) for (const e of all) if (e.seat) e.act('Sit_Eat', .6); void s.each(() => { if (found) eating = false; return !eating; }); void (async () => { while (eating) { play('spoons', V(10.3 + Math.random() * 1.2, .82, 7.3 + Math.random() * .6), .6); await s.wait(.5 + Math.random() * .7); } })(); await s.until(() => found || s.time > s.talk + 6);
  if (still()) { void line('paLights', 'I cooked all day. All day! And she won’t even look at me. Look at me!', he.mouth, { follow: true, volume: 1.4 }); he.look.only('cry', .8); await s.wait(Math.max(0, sound(s, 'paLights') - .9)); eating = false; if (still()) for (const e of all) if (e.seat) e.act('Sit_Stop', .12, false); await s.wait(4); } if (still()) await line('paSorry', 'I’m sorry. I’m sorry, son. I didn’t mean to shout.', he.mouth, { follow: true });
  if (still()) for (const e of all) if (e.seat) e.act('Sit_A', .6); if (still() && where === 'table' && girl?.seat) await face(s, girl, play); if (found) { await s.until(() => over); return after(s, line); }
  // and they go, one after the other, the way they came
  await s.wait(1.2); if (girl) { girl.stand(); void s.walk(girl, 7.2, 4.1, .8); } await s.wait(1.2); if (boy) void s.walk(boy, 7.4, 4.4, .75); await s.wait(1.6); if (!found) { play('blow', V(10.45, 1.1, 7.6), .9); flames.set(0); } await s.wait(.7); if (!found) await s.walk(he, 6.8, 9.0, .75);
  if (found) { await s.until(() => over); return after(s, line); } over = true; await s.until(() => !inside(HALL, you.pos) || s.level.phys.clear(you.eye, he.chest()) === false); await gone(); for (let i = 0; i < 11; i++) { const k = i / 10; play('boot', V(7.68, 2.7 * k, 8.4 - 3 * k), .45); await s.wait(.6); } return after(s, line);
}
/** Her bread falls. Her hand comes for it, and then the rest of her. */
async function face(s: Stage, girl: Enemy, play: Play) {
  const you = s.you; play('bump', V(11.1, .05, 7.1), .5); await s.wait(.8); girl.act('Sit_Under', .35, false); await s.glide({ x: 10.95, z: 7.58, yaw: -86, pitch: -6 }, 1.3); you.held = true; girl.look.only('wide', .55); await s.wait(4.6); girl.act('Sit_A', .9); girl.look.only(''); await s.wait(1);
}
const sound = (s: Stage, n: string) => s.sound.length(n) || 5;
async function after(s: Stage, line: Line) { s.you.held = false; s.checkpoint('supper'); s.goal('Look for any sign of her.'); await s.wait(1); void line('ericHer', 'She was here. He said she wouldn’t eat. She was here.', null); }

/** Her raincoat, and what her phone has been listening to for four hours. */
async function coat(s: Stage, night: Night, line: Line, think: Think, nudge: Nudge, play: Play) {
  const you = s.you, t = s.thing('raincoat'); night.calm = true; let done = false; nudge(50, () => !done, 'ericCoats', 'Coats, by the back door where I came in. One of them’s yellow.'); nudge(110, () => !done, 'ericCoats2', 'Her raincoat is yellow. By the back door.'); if (s.game.light.kind === 'none' && you.bag.has('lighter')) s.game.light.take('lighter');
  void s.until(() => done || (flat(you.pos, { x: 5.4, z: 1.3 }) < 2.2 && s.level.phys.clear(you.eye, V(5.5, 1.3, 1.3)))).then(() => { if (!done) void think('ericCoat', 'That’s her coat. It’s still wet.'); });
  await s.when('raincoat', 'press'); done = true; night.calm = false; t.off = true; you.bag.add('coatphone', 1); s.goal('Her phone. It’s been recording this whole time.'); const ear = V(0, 0, 0); let on = true; void s.each(() => { ear.set(-Math.sin(you.yaw * DEG) * -.13, 0, Math.cos(you.yaw * DEG) * -.13).add(you.eye); return !on; }); await s.wait(1.6);
  const tape = (n: string, v = .4) => play(n, ear, v, { follow: true, pitch: 0 }), say = (id: string, text: string) => line(id, text, ear, { volume: .8, follow: true });
  await say('arliePeg', '“This is your peg, Connie. See? I kept it for you.”'); await say('kaylaName', '“My name is Kayla. Kayla Hostetler! My dad’s name is Eric Hostetler, and he’s going to find me.”'); await say('arlieEric', '“Eric. That’s a good name. We never had an Eric.”');
  for (let i = 0; i < 5; i++) { tape('clockTick', .8); await s.wait(1); } tape('stoneDrag', .7); await s.wait(3); tape('pipe', .5); await s.wait(1.8); tape('key', .6); await s.wait(1); tape('steelOpen', .4); await s.wait(1.6); tape('stairs', .4); await say('kaylaDown', '“Please, I don’t want to go down there. Please, please, I won’t tell... DAD!”');
  await s.wait(2.2); tape('doorOpen', .4); await s.wait(1.4); for (let i = 0; i < 6; i++) { tape('pwood', .5); await s.wait(.34); tape('sockStep', .6); if (!s.sound.length('sockStep')) tape('boot', .22); await s.wait(.3); } on = false; await think('ericWho', 'That’s me. That’s me coming in. Then who’s that?');
  night.heard = true; s.checkpoint('coat'); s.goal('The clock. Then something heavy, on stone. By the kitchen.');
  // from here, for a while, your steps have an echo that isn't one
  let walked = 0, was = you.pos.clone(), moving = false, n = 0; const until = s.time + 22; void s.each(() => { const d = flat(was, you.pos); was = you.pos.clone(); walked += d; const back = you.pos.clone().sub(V(Math.cos(you.yaw * DEG), 0, Math.sin(you.yaw * DEG)).multiplyScalar(1.7)); if (walked > .72) { walked = 0; moving = true; n++; void s.wait(.3).then(() => play(s.sound.length('sockStep') ? 'sockStep' : 'pwood', back, .45)); } else if (moving && d < .002) { moving = false; if (n > 3) void s.wait(.55).then(() => { play(s.sound.length('sockStep') ? 'sockStep' : 'pwood', back, .6); }); } return s.time > until; });
}
/** The shelf, the steel door, the bars, her note, the clock. In any order: each thing says what the next one is. */
async function cabinet(s: Stage, night: Night, think: Think, nudge: Nudge) {
  night.calm = true; const key = s.thing('gunkey'), pen = s.thing('pendulum'), bars = s.thing('gunbars'), shelf = s.thing('shelf'), has = () => s.you.bag.has('gunkey') || key.taken; let tried = false, seen = false;
  nudge(60, () => shelf.k < .5 && !tried && !seen, 'ericStone', 'The clock was loud. Then something heavy, on stone. The kitchen side.'); nudge(120, () => shelf.k < .5 && !seen, 'ericShelf', 'The pantry. That shelf’s on wheels.');
  void s.near(7.6, 4.4, 1.2).then(async () => { if (shelf.k < .5) { s.game.light.draft.set(0, 0, .9); await think('ericAir', 'There’s air coming from behind there.'); await s.until(() => shelf.k > .5 || flat(s.you.pos, { x: 7.6, z: 4.4 }) > 2); s.game.light.draft.set(0, 0, 0); } });
  void s.when('Cellar', 'locked').then(() => { tried = true; if (!seen) { s.goal('Find his keys.'); nudge(35, () => !seen, 'ericDen', 'The room off the parlour. A man keeps his keys near his guns.'); } });
  void s.until(() => inside(DEN, s.you.pos) && flat(s.you.pos, { x: 2.6, z: .3 }) < 2.3).then(async () => { seen = true; if (has()) return; await think('ericCage', 'His keys. Behind the bars, with a shotgun. And it’s locked.'); s.goal('Find the key to his gun cabinet.'); nudge(50, () => !has(), 'ericWife', 'His wife would know where he keeps it. There’s a little table by the telephone.'); nudge(110, () => !has(), 'ericClock2', 'In the clock. Behind the pendulum.'); });
  void s.when('dremaNote', 'take').then(async () => { if (!has()) { await think('ericClock', '“The key is in the clock, where Connie can’t reach. If the ticking stops I’ll know it was you.”'); s.goal('The key is in the clock.'); } }); void bars;
  for (;;) { await s.when('pendulum', 'press'); if (key.taken) break; night.ticking = false; night.calm = false; pen.off = true; key.off = false; s.sound.play(s.sound.length('clockStop') ? 'clockStop' : 'bump', CLOCK, .7); await s.wait(.2); s.say('Hold still.', 1.5); await s.when('gunkey', 'take'); break; }
}
/** The clock stopped. He was listening to it. */
async function caught(s: Stage, night: Night, line: Line, play: Play) {
  const you = s.you; s.goal(''); await s.wait(1.6); void line('arlieDrema', 'Drema? Is that you?', V(7.68, 3, 6.4), { volume: 1.4 }); await s.wait(2.6); const back = V(Math.cos(you.yaw * DEG), 0, Math.sin(you.yaw * DEG)), spots = [.8, 1, 1.3].flatMap((d) => [0, 40, -40, 80, -80].map((a) => ({ x: you.pos.x - back.clone().applyAxisAngle(V(0, 1, 0), a * DEG).x * d, z: you.pos.z - back.clone().applyAxisAngle(V(0, 1, 0), a * DEG).z * d }))), at = spots.find((p) => s.level.nav.open(p) && s.level.phys.clear(you.eye, V(p.x, 1.5, p.z))) ?? { x: 6.6, z: 8.8 };
  const he = s.spawn(at.x, at.z, 0, 'pa'); if (!he) return; he.tool?.removeFromParent(); he.tool = null; he.tread = 'sockStep'; he.yaw = yawOf({ x: you.pos.x - he.pos.x, z: you.pos.z - he.pos.z }); he.stand(you.pos); play('floorCreak', he.pos.clone(), .8); const t = s.time, facing = () => Math.abs(turnTo(you.yaw, yawOf({ x: he.pos.x - you.pos.x, z: he.pos.z - you.pos.z }))) < 48;
  await s.until(() => facing() || s.time > t + 4 || flat(you.pos, he.pos) > 2.2); if (!facing()) await s.glide({ yaw: yawOf({ x: he.pos.x - you.pos.x, z: he.pos.z - you.pos.z }), pitch: 0 }, .22); you.held = true; if (flat(you.pos, he.pos) > 1.1) { he.walk(you.pos.x, you.pos.z, 2, you.pos); await s.until(() => flat(you.pos, he.pos) < 1.05 || he.arrived); he.stand(you.pos); } s.talk = 0; he.look.only('wide'); await s.glide({ yaw: yawOf({ x: he.pos.x - you.pos.x, z: he.pos.z - you.pos.z }), pitch: 5 }, .15); you.held = true; void line('voiceFound', 'Look at me!', he.mouth, { follow: true, volume: 1.3 }); await s.wait(1.25);
  // across the hall, through the door, over the parlour floor
  you.held = false; you.struck(22, he.pos, 'pa'); s.game.light.blow(); if (you.health <= 0) { he.wake(you.pos); return; } s.thing('HallParlour').set(1); play('doorSlam', V(5.08, 1, 8.2), 1); if (you.pos.x > 5.1) await s.glide({ x: 5.8, z: 8.2, rise: -.35, pitch: 25 }, .3); await s.glide({ x: 3.3, z: 7.4, rise: -1.2, pitch: 12, yaw: 10 }, .42); play('bodyFall', V(3.3, .1, 7.4), 1); play('drag', V(3.3, .1, 7.4), .7); you.vel.set(0, 0, 0); s.checkpoint('thrown'); s.game.remove(he);
}
/** Into the den, bolt the door, and get that gun loaded before he gets his arm through. */
async function siege(s: Stage, night: Night, line: Line, think: Think, play: Play, again: boolean) {
  const you = s.you, door = s.thing('ParlourDen'), bolt = s.thing('DenBolt'); night.calm = night.ticking = false; if (again) { flat(you.pos, you.pos); you.pos.set(3.3, 0, 7.4); you.yaw = 10; you.rise = -1.2; s.thing('HallParlour').set(1); } you.held = true; door.off = bolt.off = true; door.set(1); s.thing('pendulum').off = true;
  const he = s.spawn(6.7, 8.2, 180, 'pa'); if (!he) return; he.tread = 'sockStep'; he.stand(you.pos); void line('paHeart', 'Don’t be scared of me. Please.', he.mouth, { follow: true }); await s.wait(1.2); await s.glide({ rise: 0, pitch: 0, yaw: 215 }, 1.3); you.held = false; if (you.bag.has('candle') || you.bag.has('lighter')) void s.wait(1).then(() => s.game.light.take(you.bag.has('candle') ? 'candle' : 'lighter'));
  s.goal('The den. Get in and bolt the door.'); const reach = V(4.0, 0, 7.6); void reach; await s.wait(.6); he.wake(you.pos); let safe = false; void s.each(() => { if (!safe && he.alive && (he.state === 'idle' || he.state === 'search')) he.wake(you.pos); return safe || !he.alive; });
  const offer = async (): Promise<void> => { await s.use(DENDOOR, 'Slam the door and bolt it', 1.9); if (!inside(DEN, you.pos) || inside(DEN, he.pos) || flat(he.pos, DENDOOR) < .55 || !he.alive) return offer(); safe = true; play('doorSlam', DENDOOR, 1); he.walk(1.6, 4.85, 1.1, DENDOOR); await door.swing(0, .28, s.each); play('bolt', bolt.at, .9); await bolt.swing(1, .3, s.each); }; void offer();
  await s.until(() => (safe && bolt.k > .9) || (!he.alive)); if (!he.alive) { await vanish(s, he); return end(s, think, play); }
  // the door holds for a while
  s.goal('Unlock the cabinet. Get the gun.'); const gun = s.thing('casegun'), T0 = s.time; void line('arlieDoor', 'Open the door, son. A family doesn’t lock doors.', V(1.6, 1.5, 4.5)); let shots = you.shots, hit = false, loaded = false, blows = 0, next = s.time + 5, open = false; const leaf = door.pivot;
  void s.when('casegun', 'press').then(() => { gun.gone(); you.weapon = 'shotgun'; you.tube = 0; s.sound.play('pumpBack', null, .5); s.goal(you.reserve ? 'Load it.' : 'Shells. The drawer under the cabinet.'); });
  await s.each(() => {
    const t = s.time - T0; if (you.health <= 0) return true; if (you.weapon === 'shotgun' && you.reserve > 0 && !loaded && you.state === 'ready') { loaded = true; s.goal(touch ? 'Shoot through the door.' : 'Shoot through the door. Click.'); you.reload(); }
    if (you.shots > shots) { shots = you.shots; const a = Math.abs(turnTo(you.yaw, yawOf({ x: DENDOOR.x - you.pos.x, z: DENDOOR.z - you.pos.z }))); if (open || a < 28) { hit = true; return true; } }
    if (!open && s.time > next) { next = s.time + 3.1 + Math.random() * 1.2; blows++; if (he.arrived) { const w = he.blow(); void s.wait(w).then(() => { if (hit || open) return; play(blows === 3 || blows === 6 ? 'woodSplit' : 'woodHit', DENDOOR, 1.2); if (blows === 3) crack(s, 0); if (blows === 6) crack(s, 1); const t0 = s.time; void s.each(() => { const k = s.time - t0; leaf.rotation.y = Math.sin(k * 55) * .012 * Math.exp(-k * 9); leaf.updateMatrixWorld(true); return k > .5; }); void s.wait(.6).then(() => he.stand(DENDOOR)); }); } }
    if (!open && t > 41 && bolt.k > .9) { void line('paHeart', 'Don’t be scared of me. Please.', V(1.8, 1.2, 4.2)); void bolt.swing(0, 6, s.each); s.say('He’s reaching for the bolt!', 2.5); }
    if (!open && t > 49) { open = true; void door.swing(1, .5, s.each); play('doorOpen', DENDOOR, 1); he.wake(you.pos); void s.each(() => { if (hit || !he.alive) return true; if (he.state === 'idle' || he.state === 'search') he.wake(you.pos); return false; }); } return !he.alive;
  });
  if (you.health <= 0) return; if (!open) { crack(s, 0); crack(s, 1); play('woodSplit', DENDOOR, 1); s.sound.play('fleshHit', V(1.6, 1.2, 4.5), 1); s.game.fx.pool2(V(1.6, .02, 4.7)); s.game.remove(he); } else { await s.until(() => !he.alive || you.health <= 0); if (you.health <= 0) return; await vanish(s, he); } return end(s, think, play);
}
/** A panel of the den door goes. */
function crack(s: Stage, i: number) { const m = s.level.named.get('ParlourDenPanel' + i); if (!m || !m.visible) return; m.visible = false; const k = s.level.targets.indexOf(m); if (k >= 0) s.level.targets.splice(k, 1); const at = new T.Box3().setFromObject(m).getCenter(V(0, 0, 0)); for (let j = 0; j < 3; j++) s.game.fx.hit(at.clone().add(V((j - 1) * .1, 0, 0)), V(0, 0, -1), s.level.named.get('ParlourDenLeaf')!); }
/** Down he goes, and when you look again there is only blood. */
async function vanish(s: Stage, he: Enemy) { he.downFor = 1e9; const t = s.time; await s.until(() => s.time > t + 6 && (!s.level.phys.clear(s.you.eye, he.chest()) || Math.abs(turnTo(s.you.yaw, yawOf({ x: he.chest().x - s.you.pos.x, z: he.chest().z - s.you.pos.z }))) > 60 || s.time > t + 40)); s.game.fx.pool2(he.chest()); s.game.remove(he); }
async function end(s: Stage, think: Think, play: Play) {
  const you = s.you, door = s.thing('ParlourDen'), bolt = s.thing('DenBolt'); s.goal(''); await s.wait(5); await think('ericHole', 'He’s gone. He’s hit, and he’s gone.'); await s.wait(3.5);
  // the skirting board behind you
  const board = s.level.named.get('CodyBoard'), hole = V(4.8, .16, 1.97); if (inside(DEN, you.pos)) { play('wallScratch', V(5.05, .2, 2), 1); await s.wait(1.1); play('woodSplit', hole, 1); if (board) { board.matrixAutoUpdate = true; board.position.x -= .5; board.position.y -= .1; board.updateMatrixWorld(true); } const cody = s.spawn(4.45, 1.97, 180, 'crawler'); if (cody) { cody.wake(you.pos); const t = s.time; await s.until(() => !cody.alive || you.health <= 0 || s.time > t + 60); if (you.health <= 0) return; await s.wait(1.8); await think('ericBoy', 'He’s just a kid. God. He’s just a kid.'); } }
  if (bolt.k > .5) { void s.use(DENDOOR, 'Slide the bolt back', 1.9).then(async () => { play('bolt', bolt.at, .8); await bolt.swing(0, .3, s.each); door.off = false; }); } else door.off = false;
}

export const ground: Place = { file: 'ground.json', sounds: ['drag', 'pwood', 'rush', 'stairs', 'gate', 'bodyFall', 'dryClick', 'paBack', 'paSupper', 'paLights', 'paSorry', 'paHeart', 'paHear', 'voiceFound', 'voiceComing', 'voiceTooSlow', 'voiceMissed', 'doorOpen', 'doorShut', 'doorLocked', 'doorSlam', 'steelOpen', 'steelShut', 'drawerOpen', 'drawerShut', 'cupboardOpen', 'cupboardShut', 'latch', 'bolt', 'glass', 'padlock', 'key', 'clockTick', 'clockStop', 'stoneDrag', 'woodSplit', 'pianoKey', 'supperBell', 'phoneBell', 'lighterFlick', 'lighterShut', 'blow', 'sockStep', 'bareStep', 'floorCreak', 'spoons', 'jarRoll', 'wallScratch', 'stove', 'rocker', 'wind', 'kaylaSweet', 'arlieFroze', 'arliePeg', 'arlieEric', 'arlieDrema', 'arlieDoor', 'kaylaName', 'kaylaDown', 'ericFour', 'ericDark', 'ericParlour', 'ericLeft', 'ericNames', 'ericHer', 'ericCoat', 'ericCoats', 'ericCoats2', 'ericWho', 'ericStone', 'ericShelf', 'ericAir', 'ericDen', 'ericCage', 'ericWife', 'ericClock', 'ericClock2', 'ericHole', 'ericBoy', 'ericChair', 'ericChained'], props: ['rusted_spade_01'], people: ['dustin'], space: .4, carries: true, unarmed: true, pockets: POCKETS, next: 'basement', story };
