/** Under the house. Find Kayla by her knocks, give her the power back, and hold on until the lift comes down. Everything in here is found by ear, and everything in here finds you the same way. */
import * as T from 'three'; import type { Place, Stage } from '../game/stage'; import type { Enemy } from '../game/enemy'; import { scares } from './scares'; import { tell } from './house'; import { lever, stutter } from './handy'; import { lay } from '../game/items'; import { clamp, ease, flat, heading, turnTo, yawOf } from '../engine/maths';
const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const HER = V(21.45, 1.35, 2.46), CAGE = V(21.6, 1.1, 3.37), BREAKER = V(1.2, 1.4, 5), BOILER = V(6.4, .9, 3.2), SINK = V(5.6, .6, 13.5), SWITCH = V(25.84, 1.3, 7), LIFT = V(25, 0, 4.4), CHUTE = V(24.6, 1.6, 8.8), STAIRS = V(1.65, 2.6, 13.4), /** Pa's kitchen, over the middle of the basement. */ ABOVE = V(8, 3.2, 9), INSIDE = [24.2, 3.45, 25.85, 5.35];
/** Where the thing with her voice likes to stand. */
const SPOTS = [[23.6, 14.6], [20.4, 12.4], [15.8, 12.6]];
/** Checkpoints, in order. */
const STEPS = ['', 'breaker', 'back', 'lift'];
const HOLD = 50, DEEP = 7;

async function story(s: Stage) {
  const you = s.you, sound = s.sound, step = STEPS.indexOf(s.from); let went = Math.max(0, step), called0 = false, power = step >= 2;
  const put = (x: number, z: number, yaw: number) => { you.pos.set(x, 0, z); you.yaw = yaw; you.pitch = 0; };
  const there = (at: { x: number; z: number }, metres: number) => flat(you.pos, at) < metres, atCage = (metres: number) => there(CAGE, metres) || there(V(21.9, 0, 5), metres - .6);
  const lift = s.level.named.get('Lift')!, rest = lift.position.y; const raise = (h: number) => { lift.position.y = rest + h; lift.updateMatrix(); lift.updateMatrixWorld(true); }; if (step >= 3) raise(-DEEP - 1.6);
  /** The gate in front of the lift is down until the story lifts it. */
  const gate = s.level.named.get('LiftGate')!, shutter = s.level.phys.box(23.88, 0, 3.2, 24.02, 3, 5.6), up = () => { s.level.phys.world.removeCollider(shutter, false); const y = gate.position.y, t = s.time; void s.each(() => { gate.position.y = y + 2.2 * ease(clamp((s.time - t) / 1.6)); gate.updateMatrix(); gate.updateMatrixWorld(true); return s.time > t + 1.7; }); };
  const boiler = s.loop('boiler', BOILER, .8), hum = s.loop('breaker', BREAKER, step === 1 ? 1.15 : .7); s.loop('drip', SINK, .6); void boiler; chains(s);
  void scares(s, { get calm() { return went > 0 && !called0 && !s.game.enemies.some((e) => e.alive && !['idle', 'led'].includes(e.state) && !e.K.friend && flat(e.pos, you.pos) < 11) && s.time > s.talk + 3; }, heard: true, relight: () => {} }, (n, at, v, o) => sound.play(n, at, v, o), 'basement');

  /** One of his "sons", already coming, or facing the wall until something wakes him. dustin: Dustin, or young Jeremy. */
  const son = (x: number, z: number, yaw = 180, awake = true, who: 'dustin' | 'randy' | 'ricky' = 'dustin') => { const c = s.spawn(x, z, yaw, who); if (c) { if (awake) c.wake(you.pos); else c.asleep = true; } return c; };
  /** Kayla, at the bars of her cage until he takes her. */ let kayla: Enemy | null = null; if (step < 3) { await s.game.meet('kayla'); kayla = s.spawn(21.27, HER.z, 0, 'kayla'); if (kayla) { kayla.yaw = 0; kayla.spared = 1e9; kayla.act('Bars_A'); } }
  /** She knocks and calls until the test says stop. The first time, she isn't sure who is there. */
  const calls = (every: number, stop: () => boolean, first: [string, string][] = []) => { let n0 = 0; void (async () => { await s.wait(1.5); while (!stop()) { const [n, t0] = first.shift() ?? (step >= 1 || went > 0 ? BACK : CALLS)[n0++ % 3]; if (kayla) { kayla.act('Knock', false); const k = kayla; void s.wait(2.2).then(() => { if (kayla === k) k.act('Bars_A'); }); } await s.speak(n, t0, HER, { knock: true, volume: 1.35 }); const t = s.time + every; await s.until(() => s.time > t || stop()); } })(); };

  void s.find('spray', 1, V(5.5, .8035, 13.6), undefined, -90);
  // Deputy Bragg came to ask about a licence plate. What was on his belt is yours now.
  const bragg = s.spawn(5.66, 14.5, 180, 'bragg'); bragg?.place(5.66, 14.5); const main = lever(s, V(1.3, 1.36, 4.768), 1, -1, step >= 2), call = lever(s, V(25.72, 1.31, 7.232), -1, 1);
  // 1. Down the last stairs, and the door shuts above you.
  if (step <= 0) {
    if (you.bag.has('chestlamp')) void dies(s); else if (you.bag.has('lighter')) void s.wait(.4).then(() => s.game.light.take('lighter')); const torch = belt(s);
    await s.wait(1.2); sound.play('steelShut', STAIRS, 1.3); await s.wait(1.7); s.goal('Take the dead man’s flashlight', 'On his belt'); await s.speak('A17', 'Where’d you go? The soup’s getting cold. Where’d everybody go?', STAIRS, { volume: 1.5 }); await torch; you.bag.take('candle', you.bag.count('candle')); if (you.bag.add('shells', 4)) { sound.play('takeShells', V(5.66, .75, 14.4), .8); s.say('Four shells on his belt.', 2.4); } void s.seen(V(5.66, .75, 14.4), 2.6, 30, () => went < 1).then(() => { if (went < 1) void s.speak('D32', 'Bragg. They sent you already.', you.eye); }); await s.wait(.8); s.goal('Find Kayla', 'Follow the knocking. Two knocks');
    const first = son(15.2, 16.4, 90, false); calls(5, () => went > 0 || atCage(2.6), [['N9', 'Hello? Is... is somebody there? Please be somebody.'], ['N10', 'Please. I’m not Connie. My name’s not Connie. I wanna go home.'], ['N11', 'Dad? DAD! Over here! I’m over HERE! DADDY!']]);
    if (first) void (async () => { await s.until(() => you.pos.x > 11.4 || !first.asleep || !first.alive); if (!first.alive || !first.asleep) return; first.wake(you.pos); })();
    await s.until(() => atCage(2.4)); went = 1; s.goal('');
    /* he will not point it at her */ you.put = 1; s.game.light.dim = 1.6; let near = true; void s.each(() => { if (near && !s.game.hands.busy) you.put = 1; return !near; }); void s.until(() => !atCage(3.4) || power).then(() => { near = false; you.put = 0; s.game.light.dim = 1; });
    kayla?.act('Bars_Reach'); const hold = kayla ? hands(s, kayla) : null; await s.speak('N12', 'You came. Oh my God, you came! I told him you would. I TOLD him!', HER, { volume: 1.1 }); await s.speak('D33', 'I’m here! I’m here, Bug! Did he hurt you? Look at me. Look at me, baby. You’re okay. You’re okay!', you.eye); hold?.(); kayla?.act('Bars_A'); await s.speak('N13', 'I didn’t eat it. Don’t eat anything, Dad. It’s in the bread. It makes them like that.', HER, { volume: 1.2 }); await s.speak('N14', 'The lock’s electric. He kills the power when he goes up. There’s a fuse box, by the boiler. Follow the hum.', HER, { volume: 1.2 }); void s.speak('D34', 'I’m coming right back. Two minutes. I swear to you.', you.eye).then(() => { if (!power) void s.speak('N15', 'Don’t leave me here. Please... Dad... okay. Okay. Go. Go!', HER, { volume: 1.3 }); }); s.checkpoint('breaker');
  } else if (step === 1) put(22.6, 5.2, 150);

  // 2. The breaker is at the far end, past the boiler. A shot at the cage only makes noise, and you hear why.
  const cage = s.door('CageDoor');
  void (async () => { for (let seen = cage.tried; !power;) { await s.until(() => power || cage.tried > seen); if (power) return; seen = cage.tried; await s.wait(.8); await s.speak('noraLocked', 'It won’t open! The breaker. By the boiler. Please!', HER, { volume: 1.2 }); } })();
  /* he can try it at any time: with the power off it only rattles, and she tells him why */ if (step <= 2) void (async () => { for (;;) { await s.use(CAGE, 'Open the cage', 1.9, 'pull'); if (power) { cage.locked = false; cage.unlock(); return; } sound.play('gate', CAGE, .35); cage.tried++; await s.wait(3); } })();
  if (step <= 1) {
    s.goal('Turn the power on', 'The main switch, by the boiler. Follow the hum'); hum.volume = 1.15; son(3.6, 7.6, 0, true);
    void (async () => { await s.until(() => power || you.pos.x < 14); await s.wait(1); if (!power) sound.play('upstairs', ABOVE, 1.3); })();
    await main.use(BREAKER, 'Throw the main switch', 1.7); power = true; sound.play('lever', BREAKER, 1.3); s.level.noise(you.pos, 30); hum.volume = .5; s.checkpoint('back');
  } else if (step === 2) put(2.1, 5, 0);

  // 3. The lights upstairs go on, and somebody notices. On the way back there are two voices, and only one of them knocks.
  cage.locked = false; let open = step >= 3;
  if (step <= 2) {
    s.goal('Go back to Kayla', 'Follow the two knocks, not just the voice'); void s.until(() => open || atCage(2.6)).then(() => { if (!open) s.goal('Open the cage', 'Pull the door'); }); await s.wait(step === 2 ? .6 : 2.2); if (step < 2) await s.speak('noraPower', 'That’s it! The power’s on! Now come back to me.', HER, { knock: true, volume: 1.7 }); calls(7, () => open || atCage(2));
    void father(s, () => open); const copy = s.spawn(SPOTS[2][0], SPOTS[2][1], 90, 'mimic'); if (copy) void mimic(s, copy, () => open);
    await s.until(() => cage.broken); open = true; await taken(s, kayla, raise); kayla = null; s.checkpoint('lift');
  } else { cage.unlock(); put(24.2, 7, 0); }

  // 4. Call the lift, and live until it is down.
  s.goal('Bring the lift back up', 'The switch on the wall by the shaft'); /* his box of shells, open on the floor under it */ let left6 = true, called = false, down = false; void s.find('shells', 6, V(25.62, .01, 6.62), 'Take the shells', 25).then(() => { left6 = false; if (called && !down) s.goal(WAIT, 'Two men are coming'); }); const WAIT = 'Stay alive until the lift comes';
  await call.use(SWITCH, 'Call the lift', 1.6); called = called0 = true; sound.play('lever', SWITCH, 1); s.level.noise(you.pos, 30); s.goal(WAIT, left6 ? 'Take the shells from the box under the switch' : 'Two men are coming'); const winch = s.loop('winch', V(LIFT.x, 3, LIFT.z), .6), from = s.time, left = () => HOLD - (s.time - from);
  const wave = async (at: number, what: () => void) => { await s.until(() => s.time - from > at || down); if (!down && you.health > 0) what(); };
  // Randy makes the noise, and Ricky comes from behind. Then something heavy comes down the coal chute.
  void wave(3, () => { const one = son(21.8, 13.6, 270, true, 'randy'); if (one) void s.until(() => !one.alive || down || s.looks(one.chest(), 16, 34)).then(() => { if (one.alive && !down) void s.speak('D39', 'Come on, then. Come on!', you.eye); }); }); void wave(13, () => son(14.5, 8.2, 0, true, 'ricky')); void wave(27, () => { sound.play('chute', CHUTE, 1.1); void s.wait(2.2).then(() => { if (!down) son(CHUTE.x, 8.2, 270); }); });
  let h = -DEEP - 1.6; await s.each((dt) => { if (left() > 14) return false; h = Math.min(0, h + dt * .62); raise(h); return h >= 0; });
  down = true; winch.stop(.4); sound.play('slam', V(LIFT.x, .3, LIFT.z), 1.1); sound.play('grate', V(23.95, 1, 4.4), 1); up(); s.goal('Get in the lift', 'It’s here');
  await s.enter(INSIDE); await ride(s, raise);
}

/** The flashlight in the ring on Bragg's belt. It is as dead as he is, until he hits it. */
async function belt(s: Stage) {
  const g = new T.Group(), f = lay('flashlight'), at = V(5.47, .20, 14.285); f.rotation.z = 90 / 57.29578; g.add(f); g.position.copy(at); g.rotation.set(-.12, 0, .3); s.level.root.add(g); g.updateMatrixWorld(true); const t = s.game.things.add({ id: 'flashlight', kind: 'press', parts: [], label: 'Take the flashlight', grip: { kind: 'grab', p: at.toArray(), dir: [0, -.5, 1], up: [0, 1, .5] } }), torch = stutter(s);
  t.by = async (hands, held) => { held(); if (hands.wake) await hands.wake(f, torch.blow); g.visible = false; torch.blow(2); };
  await s.when('flashlight', 'press'); t.off = true; await torch.works; g.removeFromParent(); s.you.bag.add('flashlight', 1);
}

/** Her hand comes out between the bars, and his goes to it by itself. Returns what lets go. */
function hands(s: Stage, kayla: Enemy) {
  const you = s.you, at = new T.Object3D(), b = (n: string) => kayla.bones.get(n)!.getWorldPosition(V(0, 0, 0)), follow = () => { const p = b('middle_01_r').lerp(b('middle_02_r'), .5); at.position.copy(p); at.up.set(0, .85, .5); at.lookAt(p.x + 1, p.y + .12, p.z + .25); at.updateMatrixWorld(true); }; let on = true, near = 0;
  void (async () => {
    await s.wait(1.1); /* he has to be there, and free */ await s.until(() => { near = flat(you.pos, b('hand_r')); return !on || near < 3.9 && !s.game.hands.busy; }); if (!on) return; you.held = true;
    if (you.pos.x < 22.2 && you.pos.z > 3.9) await s.glide({ x: 22.5, z: Math.max(4.3, you.pos.z - .6), yaw: 250 }, .8); if (near > .95) { const p = b('hand_r'), to = V(p.x + .86, 0, p.z + .2); await s.glide({ x: to.x, z: to.z, yaw: yawOf({ x: p.x - to.x, z: p.z - to.z }), pitch: -12 }, .5 + flat(you.pos, to) * .45); }
    if (on) { follow(); await s.game.hands.act({ grip: 'grab', at, seconds: 1, look: b('head').lerp(b('hand_r'), .62), until: () => !on, move: follow }); } you.held = false;
  })();
  return () => { on = false; };
}

/** Down the shaft with something. It is behind you whichever way you turn. Then the light goes, and you can shoot at it, or say who she is. */
async function ride(s: Stage, raise: (h: number) => void) {
  const you = s.you, sound = s.sound; s.goal(''); you.held = true; for (const e of [...s.game.enemies]) s.game.remove(e); const near = (yaw: number, d: number, y: number) => you.pos.clone().add(heading(yaw).multiplyScalar(d)).setY(you.rise + y), { think } = tell(s);
  sound.play('gate', V(24.1, 1, 4.4), .9); await s.wait(1.2); let last = you.yaw, turned = 0, over = false, fall = -1; const winch = s.loop('winch', V(LIFT.x, 3.4, LIFT.z), .5), from = s.time;
  void s.each((dt) => { const t = s.time - from; if (fall < 0) you.rise = -Math.min(DEEP - 1.5, ease(clamp(t / 3)) * t * .2); else { fall += dt * 9; you.rise -= fall * dt; } raise(you.rise); if (winch.at) winch.at.y = 3 ; you.pos.lerp(V(24.9, 0, 4.4), 1 - Math.exp(-dt)); turned += Math.abs(turnTo(last, you.yaw)); last = you.yaw; if (turned > 70 && t > 3 && !over) { turned = 0; sound.play('pstep', near(you.yaw + 180, .8, .05), .5); } return over; });
  // The floor takes a second weight, right behind you.
  await s.wait(3); for (const d of [1.1, .8]) { sound.play('bareStep', near(you.yaw + 180, d, .05), .9); await s.wait(.8); } void think('D77', 'Kayla? ... Kayla, is that you?'); await s.wait(3.4);
  const below = V(25, -9.5, 4.4); /* she is under you, and it is right behind you */ for (let i = 0; i < 2; i++) { sound.play('pipe', below.clone().setY(you.rise - 3), 1.6, { pitch: 0 }); await s.wait(2); }
  const dim = [.2, 1, .1, .7, 0], t0 = s.time; void s.each(() => { const i = Math.floor((s.time - t0) / .09); s.game.light.dim = dim[Math.min(i, 4)]; return i >= 4; }); await s.wait(1.8);
  const side = you.yaw + 78, ear = near(side, .24, 1.6); sound.play('J7', ear, 1, { pitch: 0 }); s.say('Dad.', 2.4); await s.wait(1.6);
  // She stands where the voice came from. A shot shows her. Her name stops her.
  await s.game.meet('mimic'); const it = s.spawn(you.pos.x, you.pos.z, side + 180, 'mimic'), stand = heading(side).multiplyScalar(.62); if (it) { it.floor = you.rise; it.place(you.pos.x + stand.x, you.pos.z + stand.z); it.stand(you.pos); it.K = { ...it.K, friend: true }; it.spared = 1e9; void s.each(() => { it.floor = you.rise; it.pos.y = you.rise; return over; }); }
  const shots = you.shots; let named = false; void s.use(you.pos, 'Say her name', 3).then(() => { named = true; }); s.goal('Say her name, or shoot', 'It’s Lindsey, from the poster'); const wait = s.time + 14; await s.until(() => named || you.shots > shots || s.time > wait); s.goal(''); const shot = !named && you.shots > shots;
  if (named) { await think('D40', 'Lindsey. You’re Lindsey Breeden. Somebody left the porch light on for you.'); await s.wait(1.6); } else if (shot) { sound.play('fleshHit', near(side, .6, 1.2), 1); await s.wait(1.1); sound.play('bareStep', near(side, .9, .05), 1); if (it) s.game.remove(it); await s.wait(.7); }
  // Then the cable slips.
  winch.stop(.03); sound.play('cableSnap', V(LIFT.x, 3.4, LIFT.z), 1.3); const around = you.eye.clone(); void s.each(() => { around.set(you.pos.x + .6, you.rise + 1.2, you.pos.z); return over; }); sound.play('cageRattle', around, 1.1, { follow: true }); sound.play('clank', near(you.yaw, .4, 2.4), 1.3); sound.play('slam', V(LIFT.x, 2, LIFT.z), 1.2); await s.wait(.55); fall = 0; sound.play('rush', near(0, 0, 2), 1.2); await s.wait(.62); s.game.view.feel.fade = 1; void s.each(() => { s.game.view.feel.fade = 1; }); sound.play('slam', near(0, 0, .1), 1.6); sound.play('bodyFall', near(0, 0, .1), 1.2); over = true; await s.wait(2.6); s.game.light.dim = 1; you.rise = 0; you.health = Math.max(45, you.health - 20); s.leave('mine', shot ? 'shot' : 'named');
}

/** Someone upstairs comes down to see who touched his lights. */
async function father(s: Stage, stop: () => boolean) {
  await s.wait(5); s.sound.play('upstairs', V(6, 3, 13), 1.3); await s.wait(3.5); await s.speak('A22', 'Who touched my lights? WHO TOUCHED MY LIGHTS?', V(3, 3.2, 12.5), { volume: 1.5 }); await s.wait(1); s.sound.play('stairsRun', V(1.65, 1.6, 14.6), 1.4); await s.wait(4.6); if (stop() || s.game.enemies.some((e) => e.kind === 'pa')) return;
  const pa = bring(s, 2.9, 15.9); void pa;
}
function bring(s: Stage, x: number, z: number) { const pa = s.spawn(x, z, 0, 'pa'); if (pa) { pa.downFor = 22; pa.wake(s.you.pos); } return pa; }

/** Her voice, too calm, and never a knock. It moves ahead of you when you do not come. */
async function mimic(s: Stage, it: Enemy, stop: () => boolean) {
  await s.wait(9); let since = s.time, said = 0;
  void (async () => { await s.wait(5); if (!stop() && it.alive) { await s.speak('N17', 'That’s not me! Dad, THAT’S NOT ME!', HER, { volume: 1.6 }); await s.speak('N18', 'It’s Bug, Dad. It’s Bug. Come to me.', HER, { knock: true, volume: 1.6 }); await s.speak('D37', 'Bug. Only she knows Bug.', s.you.eye); } })();
  while (it.alive && !it.shown && !stop()) {
    const d = flat(it.pos, s.you.pos), close = d < 5.5, [n, t] = close ? NEAR[said++ % NEAR.length] : ['J6', 'This way. Follow my voice.'];
    await s.until(() => s.time >= s.talk || it.shown); if (!it.alive || it.shown || stop()) return; s.talk = s.time + s.sound.length(n) + .4; it.speak(n, t, 1.1); const next = s.time + (close ? 6 : 9); await s.until(() => s.time > next || it.shown);
    if (!it.shown && it.alive && s.time > since + 24 && d > 7 && !s.level.phys.clear(it.mouth.clone(), s.you.eye.clone())) { since = s.time; const to = SPOTS.filter(([x, z]) => flat(it.pos, { x, z }) > 1 && !(flat(s.you.pos, { x, z }) < 6)).sort((a, b) => flat(s.you.pos, { x: a[0], z: a[1] }) - flat(s.you.pos, { x: b[0], z: b[1] }))[0]; if (to) it.place(to[0], to[1]); }
  }
}

/** Hanging chains tell on whoever walks through them. */
function chains(s: Stage) {
  const rects = s.level.data.chains ?? [], quiet = new Map<object, number>(); void s.each(() => { for (const w of [s.you, ...s.game.enemies]) { const p = w.pos, r = rects.find((r) => p.x > r[0] - .1 && p.x < r[2] + .1 && p.z > r[1] - .1 && p.z < r[3] + .1); if (!r || s.time < (quiet.get(w) ?? 0) || (w !== s.you && !(w as Enemy).alive)) continue; if (w === s.you ? Math.hypot(s.you.vel.x, s.you.vel.z) < .3 : (w as Enemy).noisy < .15) continue; quiet.set(w, s.time + 3.2); s.sound.play('chains', V(p.x, 1.3, p.z), .85); if (w === s.you) s.level.noise(p, 9); } });
}

/** What Kayla calls out until you find her, and on your way back to her. */
const CALLS: [string, string][] = [['noraHere', 'Over here. I’m over here. I’m over here!'], ['N11', 'Dad? DAD! Over here! I’m over HERE! DADDY!'], ['noraHurry', 'I’m here. I’m right here. Please, hurry!']];
const BACK: [string, string][] = [['N16', 'This way! Just my voice, Dad! Follow my voice!'], ['noraHere', 'Over here. I’m over here. I’m over here!'], ['noraHurry', 'I’m here. I’m right here. Please, hurry!']];
/** What the thing with her voice says once you are close. */
const NEAR: [string, string][] = [['J7', 'Dad.'], ['mimicStop', 'Why did you stop?'], ['mimicHear', 'I can hear you. Come here.']];

/** The cage is open for two seconds. Then he is behind you, and when you can see again she is gone. */
async function taken(s: Stage, kayla: Enemy | null, raise: (h: number) => void) {
  const you = s.you, sound = s.sound; await s.wait(.7); you.held = true; kayla?.act('Give', false); void s.speak('N19', 'You did it! It’s open, it’s... BEHIND YOU! DAD!', HER, { volume: 1.2 }); await s.wait(Math.max(1.5, sound.length('N19') - .35));
  const back = you.eye.clone().addScaledVector(you.ahead, -.5); sound.play('swing', back, 1); await s.wait(.16); sound.play('woodHit', you.eye, 1); sound.play('bodyFall', you.pos.clone().setY(.1), 1); you.health = Math.max(20, you.health - 20); let out = true; void s.each(() => { if (out) s.game.view.feel.fade = 1; return !out; });
  for (const e of [...s.game.enemies]) s.game.remove(e); you.rise = -1.42; you.pos.set(22.6, 0, 4.0); you.yaw = 25; you.pitch = 14; const winch = s.loop('winch', V(LIFT.x, 2.6, LIFT.z), .7), cry = V(23.4, 1.4, 4.4), t0 = s.time; void s.each((dt) => { cry.x = Math.min(25, cry.x + dt * .8); if (s.time - t0 > 3.5) { cry.y -= dt * .6; raise(Math.max(-DEEP - 1.6, cry.y - 1.4)); } winch.at!.y = 3; return cry.y < -DEEP - .3; });
  await s.wait(1.3); s.talk = s.time; sound.play('N20', cry, 1.5, { pitch: 0, follow: true }); s.say('DAD! DAD, DON’T LET HIM! DAD!', sound.length('N20') + .4); await s.wait(sound.length('N20') + .3); sound.play('A23', cry, 1.4, { pitch: 0, follow: true }); s.say('No, no, no. She hasn’t had her supper.', sound.length('A23') + .4); await s.wait(sound.length('A23') - .6); out = false; s.talk = s.time;
  await s.wait(1.2); void s.speak('D38', 'KAYLA! Let her go! LET HER GO!', you.eye); await s.glide({ rise: 0, pitch: 0, yaw: 5 }, 2.4); you.held = false; winch.stop(1.5);
}

export const basement: Place = {
  file: 'basement.json', made: 'concrete', props: ['rusted_spade_01'], story,
  people: ['dustin', 'kayla', 'bragg', 'randy', 'ricky', 'mimic', 'pa'], carries: true, pockets: [['lighter', 1]],
  next: 'mine', sounds: ['shellIn', 'torchHit', 'cableSnap', 'cageRattle', 'takeMetal', 'bareStep', 'fleshHit', 'grate', 'D40', 'rat', 'wallScratch', 'floorCreak', 'D32', 'splash', 'boiler', 'breaker', 'drip', 'winch', 'lever', 'gate', 'chute', 'stairsRun', 'upstairs', 'rush', 'drag', 'shovel', 'steelShut', 'noraHere', 'noraHurry', 'noraPower', 'noraLocked', 'mimicStop', 'mimicHear', ...'N9 N10 N11 N12 N13 N14 N15 N16 N17 N18 N19 N20 D33 D34 D37 D38 D39 A17 A22 A23 J6 J7'.split(' ')],
};
/** The old lamp on his shirt has had its last battery: it falters as the door shuts above him, and is gone. */
async function dies(s: Stage) {
  const L = s.game.light, you = s.you; await s.until(() => L.kind === 'chestlamp' || s.time > 2.5); if (L.kind !== 'chestlamp') { you.bag.take('chestlamp'); if (you.bag.has('lighter')) L.take('lighter'); return; }
  await s.until(() => s.time > 2.6); const t = s.time; await s.each(() => { const k = (s.time - t) / 2.6; L.dim = k > 1 ? 0 : Math.max(.04, (1 - k * .75) * (Math.sin(s.time * 23) + Math.sin(s.time * 37) > .5 - k ? 1 : .12)); return k > 1; });
  await s.wait(.5); you.bag.take('chestlamp'); L.take('none'); L.dim = 1; if (you.bag.has('lighter')) L.take('lighter');
}
