/** Under the cellar. Find Nora by her knocks, give her the power back, and hold on until the lift comes down. Everything in here is found by ear, and everything in here finds you the same way. */
import * as T from 'three'; import type { Place, Stage } from '../game/stage'; import type { Enemy } from '../game/enemy'; import { touch } from '../settings'; import { clamp, ease, flat, heading, turnTo, yawOf } from '../engine/maths';
const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const NORA = V(19.5, 1, 3), CAGE = V(21.6, 1.1, 3.37), BREAKER = V(1.2, 1.4, 5), BOILER = V(6.4, .9, 3.2), SINK = V(5.6, .6, 13.5), SWITCH = V(25.84, 1.3, 7), LIFT = V(25, 0, 4.4), CHUTE = V(24.6, 1.6, 8.8), STAIRS = V(1.65, 2.6, 13.4), /** Pa's kitchen, over the middle of the basement. */ ABOVE = V(8, 3.2, 9), INSIDE = [24.2, 3.45, 25.85, 5.35];
/** Where the thing with her voice likes to stand. */
const SPOTS = [[23.6, 14.6], [20.4, 12.4], [15.8, 12.6]];
/** Checkpoints, in order. */
const STEPS = ['', 'breaker', 'back', 'lift'];
const HOLD = 68, HIGH = 6.6;

async function story(s: Stage) {
  const you = s.you, sound = s.sound, step = STEPS.indexOf(s.from), hint = async (text: string, seconds = 4) => { await s.until(() => s.time >= s.talk); s.talk = s.time + seconds; s.say(text, seconds); }; let went = Math.max(0, step), power = step >= 2;
  const put = (x: number, z: number, yaw: number) => { you.pos.set(x, 0, z); you.yaw = yaw; you.pitch = 0; };
  const there = (at: { x: number; z: number }, metres: number) => flat(you.pos, at) < metres, atCage = (metres: number) => there(CAGE, metres) || there(V(21.9, 0, 5), metres - .6);
  const lift = s.level.named.get('Lift')!, rest = lift.position.y; const raise = (h: number) => { lift.position.y = rest + h; lift.updateMatrix(); lift.updateMatrixWorld(true); }; raise(HIGH + .6);
  const boiler = s.loop('boiler', BOILER, .8), hum = s.loop('breaker', BREAKER, step === 1 ? 1.15 : .7); s.loop('drip', SINK, .6); void boiler; chains(s);

  /** A crawler, already coming, or asleep until something wakes it. */
  const crawler = (x: number, z: number, yaw = 180, awake = true) => { const c = s.spawn(x, z, yaw, 'crawler'); if (c) { if (awake) c.wake(you.pos); else c.asleep = true; } return c; };
  /** She knocks and calls until the test says stop. The first time, she isn't sure who is there. */
  const calls = (every: number, stop: () => boolean, first: [string, string][] = []) => { let n0 = 0; void (async () => { await s.wait(1.5); while (!stop()) { const [n, t0] = first.shift() ?? CALLS[n0++ % CALLS.length]; await s.speak(n, t0, NORA, { knock: true, volume: 1.35 }); const t = s.time + every; await s.until(() => s.time > t || stop()); } })(); };

  void s.find('spray', 1, V(5.5, .8035, 13.6), undefined, -90);
  // 1. Down the last stairs, and the door shuts above you.
  if (step <= 0) {
    await s.wait(1.2); sound.play('slam', STAIRS, 1.3); await s.wait(1.7); await s.speak('paBack', 'Well now... somebody left my door open. Supper’s still hot. I kept it hot for you.', STAIRS, { volume: 1.5 }); s.goal('Find Nora. Two knocks, then her voice.');
    const first = crawler(15.2, 16.2, 180, false); if (first) first.patience = .75; calls(5, () => went > 0 || atCage(2.6), [['noraWho', 'Hello? Is... is somebody there?'], ['noraPlease', 'Please. Please say it’s you.']]);
    if (first) void (async () => { await s.until(() => you.pos.x > 8.6 || !first.asleep || !first.alive); if (!first.alive) return; first.wake(you.pos); await s.wait(1.4); await hint('Something is crawling. Turn until it is straight ahead.'); let said = false; await s.until(() => !first.alive || (said = first.state === 'windup')); if (said) s.say('It stopped. It is about to jump. Shoot.', 2.5); })();
    await s.until(() => atCage(2.4)); went = 1;
    await s.speak('noraCame', 'You came. Oh God, you... you came. I told them you would.', NORA, { knock: true, volume: 1.1 }); await s.speak('noraQuiet', 'Listen. Listen to me. They’re everywhere. They’re blind too. They hunt by sound.', NORA, { volume: 1.3 }); void s.speak('noraBreaker', 'The lock’s electric, and the power’s out. Find the breaker. It’s by the boiler. Follow the hum.', NORA, { volume: 1.3 }); void s.until(() => power || !atCage(4)).then(() => { if (!power) void s.speak('noraStay', 'Don’t leave me here. Please... come back.', NORA, { volume: 1.5 }); }); s.checkpoint('breaker');
  } else if (step === 1) put(22.6, 5.2, 150);

  // 2. The breaker is at the far end, past the boiler. A shot at the cage only makes noise, and you hear why.
  const cage = s.door('CageDoor');
  void (async () => { for (let seen = cage.tried; !power;) { await s.until(() => power || cage.tried > seen); if (power) return; seen = cage.tried; await s.wait(.8); await s.speak('noraLocked', 'It won’t open! The breaker. By the boiler. Please!', NORA, { volume: 1.2 }); } })();
  if (step <= 1) {
    s.goal('Find the breaker. Follow the hum, by the boiler.'); hum.volume = 1.15; crawler(3.6, 7.6, 0, true); void s.wait(1.5).then(() => hint(touch ? 'Push the stick halfway to walk quietly.' : 'Hold the right button to walk quietly.', 4.5)); void compass(s, BREAKER, 'The hum', () => power);
    void (async () => { await s.until(() => power || you.pos.x < 14); await s.wait(1); if (!power) await s.speak('paSupper', 'You hungry, son? Please say you’re hungry. Your sister wouldn’t eat.', ABOVE, { volume: 1.5 }); })();
    await s.use(BREAKER, 'Throw the breaker', 1.7, 'lever'); power = true; sound.play('lever', BREAKER, 1.3); s.level.noise(you.pos, 30); hum.volume = .5; s.checkpoint('back');
  } else if (step === 2) put(2.1, 5, 0);

  // 3. The lights upstairs go on, and somebody notices. On the way back there are two voices, and only one of them knocks.
  cage.locked = false; let open = step >= 3;
  if (step <= 2) {
    s.goal('Get back to Nora. She knocks. Whoever does not knock is not Nora.'); await s.wait(step === 2 ? .6 : 2.2); if (step < 2) await s.speak('noraPower', 'That’s it! The power’s on! Now come back to me.', NORA, { knock: true, volume: 1.7 }); calls(7, () => open || atCage(2)); void compass(s, CAGE, 'The cage', () => open);
    void father(s, () => open); const copy = s.spawn(SPOTS[2][0], SPOTS[2][1], 90, 'mimic'); if (copy) void mimic(s, copy, hint, () => open);
    void s.wait(22).then(() => { if (!open) crawler(15.8, 8.2, 180); });
    void s.use(CAGE, 'Open the cage', 1.9, 'pull').then(() => cage.unlock()); await s.until(() => cage.broken); open = true; s.level.noise(you.pos, 12); await s.wait(1.6); await s.speak('noraLift', 'It’s open. The lift is slow. And it’s loud. They’ll all come. Keep them off us.', NORA, { volume: 1.2 }); s.checkpoint('lift');
  } else { cage.unlock(); put(24.2, 7, 0); }
  void (async () => { await s.until(() => there(NORA, 1.75)); await hint('There is nobody behind the shelf. Only a pipe, coming out of the wall.', 4.5); })();

  // 4. Call the lift, and live until it is down.
  s.goal('Call the lift. The switch is on the east wall.'); let called = false; void compass(s, SWITCH, 'The switch', () => called); you.reserve = Math.max(you.reserve, 10);
  await s.use(SWITCH, 'Call the lift', 1.6, 'lever'); called = true; sound.play('lever', SWITCH, 1); s.level.noise(you.pos, 30); s.goal('Stay alive until the lift is down.'); const winch = s.loop('winch', V(LIFT.x, 4.2, LIFT.z), .6), from = s.time, left = () => HOLD - (s.time - from); let down = false;
  const wave = async (at: number, what: () => void) => { await s.until(() => s.time - from > at || down); if (!down && you.health > 0) what(); }, chute = () => { sound.play('chute', CHUTE, 1.1); void s.wait(2.2).then(() => { if (!down) crawler(CHUTE.x, 8.2, 270); }); };
  void wave(4, () => crawler(21.8, 13.6)); void wave(15, chute); void wave(24, () => { const pa = s.game.enemies.find((e) => e.kind === 'pa'); if (!pa) bring(s, 14.8, 8.2); else if (pa.alive) pa.wake(you.pos); else { pa.downFor = 0; void s.until(() => pa.alive).then(() => { pa.downFor = 24; }); } }); // up once for this, then he stays down as long as ever void wave(36, () => crawler(14.5, 8.2)); void wave(45, chute); void wave(54, () => crawler(21.8, 13.6));
  // It never comes down on your head: it waits above you until you step out.
  let h = HIGH + .6, told = 0; await s.each((dt) => { const under = you.pos.x > 23.85 && you.pos.z > 3.2 && you.pos.z < 5.6; if (left() > 12) return false; const to = under ? Math.max(h - dt * .6, Math.min(h, 2.4)) : h - dt * .6; if (under && h <= 2.45 && s.time > told) { told = s.time + 6; s.say('The lift is right above me. I have to step out from under it.', 3.5); } h = Math.max(0, to); raise(h); winch.at!.y = 2.4 + h; return h <= 0; });
  down = true; winch.stop(.4); sound.play('slam', V(LIFT.x, .3, LIFT.z), 1.1); s.goal('The lift is down. Get in.'); void compass(s, LIFT, 'The lift', () => s.gone || you.held);
  await s.enter(INSIDE); await ride(s, raise);
}

/** Up the shaft with something. It is behind you whichever way you turn, until it is not. */
async function ride(s: Stage, raise: (h: number) => void) {
  const you = s.you, sound = s.sound; s.goal(''); you.held = true; you.health = 100; for (const e of [...s.game.enemies]) s.game.remove(e); const near = (yaw: number, d: number, y: number) => you.pos.clone().add(heading(yaw).multiplyScalar(d)).setY(you.rise + y);
  sound.play('gate', V(24.1, 1, 4.4), .9); await s.wait(1.2); let last = you.yaw, turned = 0, over = false; const winch = s.loop('winch', V(LIFT.x, 3.4, LIFT.z), .5), from = s.time;
  void s.each((dt) => { const t = s.time - from; you.rise = Math.min(HIGH - .5, ease(clamp(t / 3)) * t * .31); raise(you.rise); winch.at!.y = you.rise + 3; you.pos.lerp(V(24.9, 0, 4.4), 1 - Math.exp(-dt)); turned += Math.abs(turnTo(last, you.yaw)); last = you.yaw; if (turned > 70 && t > 3 && !over) { turned = 0; sound.play('pstep', near(you.yaw + 180, .8, .05), .5); } return over; });
  // The floor takes a second weight, right behind you.
  await s.wait(2.2); for (const d of [1.1, .8]) { sound.play('pstep', near(you.yaw + 180, d, .05), .8); await s.wait(.7); } s.say('Nora?', 1.6);
  const under = NORA.clone().setY(.4); await s.wait(3.2); sound.play('pipe', under, 2.2, { pitch: 0 }); await s.wait(2.3); sound.play('pipe', under, 2.4, { pitch: 0 }); await s.wait(1.6); sound.play('noraNotMe', under, 2.4, { pitch: 0 }); s.say('No! That isn’t me! I’m still down here!', 5);
  // Your lamp goes, and then there is only its mouth beside your ear.
  await s.wait(5.1); const dim = [.2, 1, .1, .7, 0], t0 = s.time; void s.each(() => { const i = Math.floor((s.time - t0) / .09); you.lit = dim[Math.min(i, 4)]; return i >= 4; }); await s.wait(1.5);
  const ear = near(you.yaw + 78, .2, 1.6); sound.play('mimicThanks', ear, 1, { pitch: 0 }); s.say('Thank you... for opening the door.', 3.4); await s.wait(3.7); over = true;
  // The gun is knocked away, the lamp comes back on, and there is the face.
  you.pos.set(25, 0, 4.4).addScaledVector(heading(you.yaw), -.5); await s.wait(.05); // room for it between you and the wall, whichever wall that is
  const yaw = you.yaw, it = s.spawn(you.pos.x, you.pos.z, yaw + 180, 'mimic'), hands = s.game.view.hands, face = near(yaw, .5, 1.6); sound.play('swing', face, .9); sound.play('clank', near(yaw + 60, .7, .1), .9, { delay: .12 }); hands.visible = false; if (it) { it.yaw = yaw + 180; it.facing = { eye: you.eye, metres: .55 }; } you.pitch = 0; you.lit = 1.5; sound.play('jumpscare', face, .8, { pitch: 0 });
  const t1 = s.time; await s.each(() => { const t = s.time - t1; if (it) it.facing!.metres = .55 - .22 * ease(clamp((t - .35) / .5)); you.yaw = yaw + Math.sin(s.time * 61) * .5; you.pitch = Math.cos(s.time * 53) * .4; return t > .9; }); s.game.view.feel.fade = 1; you.lit = 0; winch.stop(.03); void s.each(() => { s.game.view.feel.fade = 1; }); await s.wait(1.8); you.lit = 1; hands.visible = true; s.win({ title: 'You let it out', text: `It rode up in your lift, with your sister’s voice. Nora is still down there.${you.shots ? ` You hit with ${you.hits} of ${you.shots} shots.` : ''}` });
}

/** Someone upstairs comes down to see who touched his lights. */
async function father(s: Stage, stop: () => boolean) {
  await s.wait(5); s.sound.play('upstairs', V(6, 3, 13), 1.3); await s.wait(3.5); await s.speak('paLights', 'I cooked all day. All day! And she won’t even look at me. Look at me!', V(3, 3.2, 12.5), { volume: 1.5 }); await s.speak('paSorry', 'I’m sorry. I’m sorry, son. I didn’t mean to shout.', V(3, 3.2, 12.5), { volume: 1.5 }); await s.wait(1); s.sound.play('stairs', V(1.65, 1.6, 14.6), 1.4); await s.wait(4.6); if (s.game.enemies.some((e) => e.kind === 'pa')) return;
  const pa = bring(s, 2.9, 15.9); if (pa && !stop()) { await s.until(() => s.time >= s.talk); s.say('Boots, and a shovel. Three shots to put him down.', 4); }
}
function bring(s: Stage, x: number, z: number) { const pa = s.spawn(x, z, 0, 'pa'); if (pa) { pa.downFor = 22; pa.wake(s.you.pos); } return pa; }

/** Her voice, too calm, and never a knock. It moves ahead of you when you do not come. */
async function mimic(s: Stage, it: Enemy, hint: (t: string, n?: number) => Promise<void>, stop: () => boolean) {
  await s.wait(9); let since = s.time, said = 0;
  void (async () => { await s.until(() => it.shown || !it.alive); await s.until(() => !it.alive); await s.wait(1.2); await hint('It was not her.', 3); })();
  while (it.alive && !it.shown && !stop()) {
    const d = flat(it.pos, s.you.pos), close = d < 5.5, [n, t] = close ? NEAR[said++ % NEAR.length] : ['mimicOut', 'I got out. I’m over here.'];
    await s.until(() => s.time >= s.talk || it.shown); if (!it.alive || it.shown || stop()) return; s.talk = s.time + s.sound.length(n) + .4; it.speak(n, t, 1.1); const next = s.time + (close ? 6 : 9); await s.until(() => s.time > next || it.shown);
    if (!it.shown && it.alive && s.time > since + 24 && d > 7 && !s.level.phys.clear(it.mouth.clone(), s.you.eye.clone())) { since = s.time; const to = SPOTS.filter(([x, z]) => flat(it.pos, { x, z }) > 1 && !(flat(s.you.pos, { x, z }) < 6)).sort((a, b) => flat(s.you.pos, { x: a[0], z: a[1] }) - flat(s.you.pos, { x: b[0], z: b[1] }))[0]; if (to) it.place(to[0], to[1]); }
  }
}

/** Says which way to go whenever you have been getting nowhere: nobody gets lost down here for long. */
async function compass(s: Stage, at: T.Vector3, name: string, stop: () => boolean) {
  const way = () => s.level.nav.path(s.you.pos, at) ?? [at], far = (w: { x: number; z: number }[]) => w.reduce((n, p, i) => n + flat(p, i ? w[i - 1] : s.you.pos), 0); let best = far(way()), since = s.time;
  while (!stop()) { await s.wait(1); if (stop()) return; const w = way(), d = far(w); if (d < best - 1) { best = d; since = s.time; } if (d < 1.6 || s.time < since + 28) continue; await s.until(() => s.time >= s.talk || stop()); if (stop()) return; since = s.time; best = d; const p = w[0], a = turnTo(s.you.yaw, yawOf({ x: p.x - s.you.pos.x, z: p.z - s.you.pos.z })); s.talk = s.time + 4; s.say(`${name} comes from ${Math.abs(a) < 35 ? 'straight ahead' : Math.abs(a) > 140 ? 'behind me' : a > 0 ? 'my right' : 'my left'}.`, 4); }
}

/** Hanging chains tell on whoever walks through them. */
function chains(s: Stage) {
  const rects = s.level.data.chains ?? [], quiet = new Map<object, number>(); void s.each(() => { for (const w of [s.you, ...s.game.enemies]) { const p = w.pos, r = rects.find((r) => p.x > r[0] - .1 && p.x < r[2] + .1 && p.z > r[1] - .1 && p.z < r[3] + .1); if (!r || s.time < (quiet.get(w) ?? 0) || (w !== s.you && !(w as Enemy).alive)) continue; if (w === s.you ? Math.hypot(s.you.vel.x, s.you.vel.z) < .3 : (w as Enemy).noisy < .15) continue; quiet.set(w, s.time + 3.2); s.sound.play('chains', V(p.x, 1.3, p.z), .85); if (w === s.you) s.level.noise(p, 9); } });
}

/** What Nora calls out until you find her, in turn. */
const CALLS: [string, string][] = [['noraHere', 'Over here. I’m over here. I’m over here!'], ['noraWay', 'This way! Follow my voice!'], ['noraHurry', 'I’m here. I’m right here. Please, hurry!']];
/** What the thing with her voice says once you are close. */
const NEAR: [string, string][] = [['mimicCloser', 'Come closer. It’s me. It’s Nora.'], ['mimicStop', 'Why did you stop?'], ['mimicHear', 'I can hear you. Come here.']];

export const basement: Place = {
  file: 'basement.json', space: .95, props: ['rusted_spade_01'], story,
  sounds: ['splash', 'boiler', 'breaker', 'drip', 'winch', 'lever', 'gate', 'chute', 'stairs', 'upstairs', 'rush', 'drag', 'jumpscare', 'paBack', 'paSupper', 'paSorry', 'paLights', 'paDown', 'paHear', 'paHeart', 'voiceComing', 'voiceFound', 'voiceMissed', 'voiceTooSlow', 'noraHere', 'noraWho', 'noraPlease', 'noraCame', 'noraQuiet', 'noraPower', 'noraWay', 'noraHurry', 'noraBreaker', 'noraStay', 'noraLocked', 'noraLift', 'noraNotMe', 'mimicOut', 'mimicCloser', 'mimicStop', 'mimicHear', 'mimicThanks'],
};
