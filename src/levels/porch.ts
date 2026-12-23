/** The way in: a wet front yard, the porch, and somebody who has been waiting. It teaches the whole game before there is a body to look at: walk to what you hear, turn to what moves, shoot it. */
import * as T from 'three'; import type { Place, Stage } from '../game/stage'; import type { Voice } from '../engine/audio'; import { tier, touch } from '../settings'; import { chase, clamp, DEG, ease, flat, lerp, turnTo, yawOf } from '../engine/maths';
const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z), CX = 4.5, HOUSE = 2.2, EDGE = 5.2, GATE = 16.4, DOOR = V(CX, 1.05, HOUSE), VENT = V(3.2, .3, HOUSE + .12), CHIMES = V(5.75, 2, 3), BUCKET = V(8.06, .3, 5), CELLAR = [4, -3.2, 5, -2.42], HALL = [3.6, -2.3, 5.4, 1.75];
/** The fence it hides behind, how far back it goes for a run, and how close it gets. */
const LANE = .75, BACK = -2.7, SLAM = 1.15;
const shoot = touch ? 'the shoot button' : 'click';

async function story(s: Stage) {
  const you = s.you, sound = s.sound, level = s.level, door = s.door('DoorLeaf'), inside = () => you.pos.z < HOUSE - .4;
  /** Runs every frame of this try, until it returns true. */
  const each = (f: (dt: number) => boolean | void) => { let was = s.time; return s.until(() => { const dt = s.time - was; was = s.time; return !!f(dt); }); };
  /** One line at a time. A line that is no longer true by its turn is dropped. */
  let talk = 0; const say = async (text: string, seconds = 3.5, still = () => true) => { await s.until(() => s.time >= talk || !still()); if (!still()) return; talk = s.time + seconds + .3; s.say(text, seconds); };
  const step = (name: string, at: T.Vector3, v: number, o = {}) => sound.play(name, at.clone(), v, { pitch: .06, ...o });
  /** Swells in, so weather never starts with a click. */
  const swell = (name: string, at: T.Vector3, v: number, delay = 0, pitch = .02) => { const a = sound.play(name, at, 0, { loop: true, pitch, delay }) as Voice & { volume: number }; void each((dt) => (a.volume = Math.min(v, a.volume + dt * v / 3)) >= v); return a; };
  yard(s, each); sound.space(.22);

  // Rain on the tin roof, the gutter dripping into its bucket, the chimes by the door. The two rains start apart, or they would ring against each other.
  swell('rain', V(1.9, 2.7, 4), .62); swell('rain', V(7.3, 2.7, 4), .58, 2.7); swell('drip', BUCKET, .75); const chimes = swell('chime', CHIMES, 1.5, 0, 0), rang = sound.ctx.currentTime;
  const gate = gates(s), nora = () => step('pipe', VENT, 1, { pitch: 0 });
  void s.find('pills', 1, V(7.12, 1.095, 2.6)); void rocking(s, each, say); void shells(s, say); void boots(s, say); void lost(s, say);
  void (async () => { await s.wait(1); await say('They took my eyes in this house. They still have my sister.', 4); await say('Rain on the tin roof. Chimes by the front door. Straight ahead.', 3.8, () => you.pos.z > EDGE); })();

  // The gate swings shut behind you, and that wakes something.
  void (async () => {
    await s.until(() => you.pos.z < GATE - 2.6 || s.time > 14); const from = s.time; step('gate', V(CX, 1.1, GATE), 1); await each(() => { const t = (s.time - from) / 1.9; gate(1 - clamp(t) ** 2.4); return t >= 1; }); step('doorSlam', V(CX, 1.1, GATE), .75); step('chains', V(CX, 1.1, GATE), .5, { delay: .08 }); gate(0);
    await s.wait(1.1); await prowler(s, each, say, inside);
  })();

  // The porch. Two knocks from the cellar are Nora. Three are not.
  void (async () => {
    await s.until(() => you.pos.z < EDGE - .2 || door.broken); if (door.broken) return; await s.wait(.6); nora(); await s.wait(1.5); await say('Two knocks, under the house. That is Nora.', 3.5, () => !door.broken);
  })();
  void (async () => {
    await s.until(() => flat(you.pos, DOOR) < 1.75 || door.broken); let tried = false, knocked = false; const reached = s.time;
    void s.use(DOOR, 'Knock', 1.9).then(async () => { if (door.broken) return; knocked = true; for (const d of [0, .42]) step('woodHit', DOOR, .3, { delay: d }); await s.wait(2.2); if (!door.broken) { nora(); await s.wait(2.6); } if (!door.broken) for (const d of [0, .75, 1.5]) step('woodHit', V(CX, 1.5, HOUSE - .25), .8, { delay: d, pitch: .01 }); await s.wait(2.6); await say('Three, right behind the door. Nora only knocks twice.', 4, () => !door.broken); tried = true; });
    // Whether you knock or not, you are told what to do, and in the end the door opens without you.
    await s.until(() => tried || door.broken || (!knocked && s.time > reached + 6)); step('chains', DOOR, .45); await say(`It is chained. Point at it and shoot: ${shoot}.`, 6, () => !door.broken); const told = s.time;
    await s.until(() => door.broken || s.time > told + 20); if (!door.broken) { door.break(); await say('The chain fell. I never touched it.', 3.5); }
  })();

  await s.until(() => door.broken); let gone = false; // what follows is only sound: it never holds up the way down
  // Whoever knocked walks away down the hall, in no hurry unless you are, and down the stairs.
  void (async () => {
    await s.wait(2.4); const he = V(CX, .1, .9); for (let i = 0; i < 11 && !gone; i++) { step('boot', he, .95); he.z -= .55; if (he.z < -2.5) he.y -= .3; await s.wait(inside() ? .36 : .62); }
    await say('Boots, going down to the cellar. He left the door open for me.', 4.5, () => !inside());
  })();
  // The chimes stop, because someone is holding them. Then the porch boards take a weight.
  void (async () => {
    await s.until(inside); await s.wait(.6); const late = s.time + 5; // the recording has long rests, so wait for a note that is still ringing: a sound cut short is what you notice
    await s.until(() => { const t = (sound.ctx.currentTime - rang) % sound.length('chime'); return s.time > late || [.5, 4.55, 9, 12.7].some((n) => t > n && t < n + .35); }); if (gone) return; chimes.stop(.12); await s.wait(1.6); await say('The chimes stopped.', 2.5, () => !gone); const it = V(CX + .5, .05, EDGE + .4);
    while (!gone && it.z > HOUSE + .5) { step('pwood', it, .9); step('drag', it, .55, { delay: .3 }); it.z -= .55; it.x = lerp(it.x, CX, .3); await s.wait(1.15); } await say('It is at the door. The stairs, straight ahead.', 4, () => !gone);
  })();

  await s.enter(CELLAR); gone = true; s.game.input.enabled = false; let dark = 0; void each((dt) => { dark = Math.min(1, dark + dt / .7); s.game.view.feel.fade = Math.max(s.game.view.feel.fade, dark); }); // black, and the stairs under your own feet
  await s.wait(.6); sound.quiet(1.2); await s.wait(.3); step('stairsRun', V(CX, .2, -3), .9); await s.wait(4.7); step('doorSlam', V(CX, 2.6, 1), 1); await s.wait(1.5);
  sound.space(.55); you.reserve = Math.max(you.reserve, 10); s.game.input.enabled = true; s.leave('room'); // never sent down there with an empty gun
}

type Each = (f: (dt: number) => boolean | void) => Promise<void>; type Say = (text: string, seconds?: number, still?: () => boolean) => Promise<void>;

/** Something low, on the other side of the west fence. It moves when you move and stops when you stop; then it runs at you. A shot towards the sound is enough. */
async function prowler(s: Stage, each: Each, say: Say, inside: () => boolean) {
  const you = s.you, sound = s.sound, at = V(LANE, .15, Math.min(GATE - .6, you.pos.z + 2.2)); let walked = 0, still = 0, paused = false, hurt = false, shots = you.shots, steps = 0;
  const pad = (v: number) => { sound.play(steps++ % 4 === 3 ? 'drag' : 'palm', at.clone(), v, { pitch: .08 }); };
  /** Did you just shoot towards it? */
  const struck = () => { if (you.shots === shots) return false; shots = you.shots; const d = flat(you.pos, at); return d < 9 && Math.abs(turnTo(you.yaw, yawOf({ x: at.x - you.pos.x, z: at.z - you.pos.z }))) < Math.atan2(.55, d) / DEG + 7; };
  const crash = (v: number) => { sound.play('slam', V(SLAM, .8, at.z), v); sound.play('woodHit', V(SLAM, .8, at.z), v); const m = s.level.named.get('PostFenceWest'), t0 = s.time; void each(() => { const t = s.time - t0; if (m) m.position.x = t > .8 ? 0 : .035 * Math.sin(t * 46) * Math.exp(-t * 6); return t > .8; }); };
  const began = s.time; void s.wait(1.4).then(() => say('Something is moving, behind the fence on the left.', 3.5, () => !inside() && !hurt));
  await each((dt) => {
    if (struck()) return (hurt = true); const pace = Math.hypot(you.vel.x, you.vel.z); still = pace < .3 ? still + dt : 0; if (still < .55) { const to = clamp(you.pos.z + .3, EDGE + .7, GATE - .6), d = to - at.z, v = Math.min(Math.abs(d) * 2, Math.max(1.25, pace * 1.1)) * dt; at.z += Math.sign(d) * v; if ((walked += v) > .4) { walked = 0; pad(.95); } }
    else if (!paused && steps > 4) { paused = true; void say('It stops when I stop.', 2.5, () => !inside()); }
    return inside() || (you.pos.z < 8.2 && s.time > began + 4) || s.time > began + 15;
  });
  for (let go = 0; go < 3 && !hurt && you.pos.z > EDGE - .3; go++) { // on the porch already? Then it comes to you from below
    // It backs off, so you hear the distance it needs, and then it comes.
    while (at.x > BACK && !hurt && !inside()) { at.x -= .5; pad(.8); await s.wait(.2); hurt = struck(); } if (hurt || inside()) break;
    if (!go) await say(touch ? 'It wants a run-up. Turn to it, and shoot when it comes.' : 'It wants a run-up. Turn to it, and click when it comes.', 3.6, () => !inside()); const set = s.time; await each(() => (hurt = struck()) || s.time > set + (go ? .7 : 2.6)); if (hurt) break;
    const run = sound.play('rush', at, 1.15, { follow: true, pitch: 0 }), t0 = s.time, z0 = at.z, z1 = clamp(you.pos.z, EDGE + .5, GATE - .5); await each(() => { if (struck()) return (hurt = true); const t = (s.time - t0) / 1.55; at.x = lerp(BACK, SLAM, clamp(t) ** 1.7); at.z = lerp(z0, z1, ease(t)); return t >= 1; });
    if (hurt) { run.stop(.1); break; } crash(1); await each(() => { if (struck()) hurt = true; return hurt || s.time > t0 + 2.1; }); // a shot just after it lands still counts
    if (!hurt && go === 2 && flat(you.pos, at) < 1.5) you.struck(20, V(SLAM, 1, at.z)); at.x = LANE;
  }
  if (inside()) return;
  if (hurt) { sound.play('fleshHit', at.clone(), 1, { delay: .03 }); sound.play('bodyFall', at.clone(), 1, { delay: .3 }); await s.wait(1.5); void say('Hit. It is not dead.', 2.5, () => !inside()); await s.wait(1.2); }
  // Dead or not, it drags itself under the porch, and you hear it pass below the boards.
  at.set(clamp(at.x, -.5, LANE), .1, at.z); let under = false; await each((dt) => { const v = 1.15 * dt; if (at.z > EDGE - .4) at.z -= v; else { if (!under) { under = true; void say('It went under the porch.', 2.5, () => !inside()); } at.y = -.25; at.x = Math.min(3.1, at.x + v); at.z = Math.max(HOUSE + .3, at.z - v * .6); } if ((walked += v) > .46) { walked = 0; sound.play('drag', at.clone(), .8, { pitch: .06 }); } return inside() || at.x >= 3.05; });
}

/** A rocking chair that is still moving when you get there. */
async function rocking(s: Stage, each: Each, say: Say) {
  const c = s.level.root.getObjectByName('Rockingchair_01'); if (!c) return; const at = c.position.clone().setY(.1), rest = c.quaternion.clone(), y = c.position.y, tip = new T.Quaternion(), axis = V(1, 0, 0); let swing = 1, t = 0, side = 1, near = false;
  await each((dt) => { t += dt; near ||= flat(s.you.pos, at) < 1.7; if (s.you.pos.z < EDGE + 1) swing = chase(swing, near ? 0 : .3, near ? 3 : .06, dt); const a = Math.sin(t * 2.7) * swing; c.quaternion.copy(rest).multiply(tip.setFromAxisAngle(axis, a * 9 * DEG)); c.position.y = y + (1 - Math.cos(a * 9 * DEG)) * .4; c.updateMatrix(); c.updateMatrixWorld(true); if (Math.sign(Math.cos(t * 2.7)) !== side) { side = -side; if (swing > .08) s.sound.play('pwood', at, .42 * swing, { pitch: .04 }); } return near && swing < .03; });
  c.quaternion.copy(rest); c.position.y = y; c.updateMatrix(); await say('The seat is still warm.', 3, () => flat(s.you.pos, at) < 2.2);
}
async function shells(s: Stage, say: Say) { await s.use(V(1.35, .4, 2.6), 'Take shells', 1.4, 'grab'); s.you.bag.add('shells', 5); for (const d of [0, .18, .36]) s.sound.play('shellIn', V(1.35, .4, 2.6), .7, { delay: d }); const b = s.level.root.getObjectByName('ammo_box'); if (b) b.visible = false; void say('Five shells.', 2); }
async function boots(s: Stage, say: Say) { await s.use(V(5.55, .2, 2.4), 'Feel', 1.2, 'grab'); s.sound.play('palm', V(5.55, .2, 2.4), .3); await say('Rubber boots. Small. They are Nora’s, and they are wet inside.', 4.5); }
/** Says where the door is whenever you have been getting nowhere. */
async function lost(s: Stage, say: Say) {
  let best = 99, since = 0; for (;;) { await s.wait(1); const d = flat(s.you.pos, DOOR); if (d < best - .8) { best = d; since = s.time; } if (d < 2.6 || s.time < since + 24) continue; since = s.time; const a = turnTo(s.you.yaw, yawOf({ x: DOOR.x - s.you.pos.x, z: DOOR.z - s.you.pos.z })); await say(`The chimes are ${Math.abs(a) < 30 ? 'straight ahead' : Math.abs(a) > 140 ? 'behind me' : a > 0 ? 'to my right' : 'to my left'}. The door is there.`, 4, () => s.you.pos.z > HOUSE); }
}
/** Both leaves of the gate, 1 open and 0 shut. */
function gates(s: Stage) {
  const leaves = [['large_iron_gate_left_door', -1], ['large_iron_gate_right_door', 1]].map(([n, side]) => { const o = s.level.root.getObjectByName(n as string)!; return { o, side: side as number, home: o.position.clone(), q: o.quaternion.clone(), hinge: V(CX + (side as number) * 1.435, 0, GATE) }; });
  const set = (k: number) => { for (const l of leaves) { const q = new T.Quaternion().setFromAxisAngle(V(0, 1, 0), l.side * 82 * k * DEG); l.o.position.copy(l.home).sub(l.hinge).applyQuaternion(q).add(l.hinge); l.o.quaternion.copy(q).multiply(l.q); l.o.updateMatrix(); l.o.updateMatrixWorld(true); } }; set(1); return set;
}

/** Mud, grass and falling rain: made here, so they cost no download. */
function yard(s: Stage, each: Each) {
  const root = s.level.root, ground = s.level.named.get('Ground')!, was = ground.material as T.MeshStandardMaterial, mud = was.clone(); mud.color.setRGB(.8, .66, .5); mud.onBeforeCompile = was.onBeforeCompile; mud.customProgramCacheKey = was.customProgramCacheKey; ground.material = mud;
  // Cold grey paint, not orange wood.
  for (const name of ['Siding', 'UpperWall', 'PostsAndRails', 'DoorLeaf']) { const o = s.level.named.get(name)!, old = o.material as T.MeshStandardMaterial, m = old.clone(); m.color.setRGB(.62, .74, .86); m.onBeforeCompile = (k, g) => { old.onBeforeCompile(k, g); k.fragmentShader = k.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.3, .6, .1))), diffuseColor.rgb, .45);'); }; m.customProgramCacheKey = () => 'cold'; o.material = m; }
  let seed = 11; const r = (a = 0, b = 1) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return a + seed / 4294967296 * (b - a); };
  const n = { low: 3500, medium: 7000, high: 16000 }[tier()], blade = new T.BufferGeometry(), P: number[] = [], N: number[] = [], I: number[] = []; for (let i = 0; i <= 3; i++) { const t = i / 3, w = .0042 * (1 - t ** 1.6) + .0003; for (const k of [-1, 1]) { P.push(k * w, t * (1 - .12 * t), .42 * t * t); N.push(k * .3, .95, 0); } if (i) { const q = i * 2; I.push(q - 2, q - 1, q, q - 1, q + 1, q); } } blade.setAttribute('position', new T.Float32BufferAttribute(P, 3)); blade.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); blade.setIndex(I);
  const grass = new T.InstancedMesh(blade, new T.MeshStandardMaterial({ roughness: .62, side: T.DoubleSide }), n), m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), c = new T.Color(), tufts = [...Array(320)].map(() => [r(-1.2, 10.2), r(EDGE + .1, 18.5), r(.12, .5), r(.6, 1.25)]);
  for (let i = 0; i < n; i++) { const t = tufts[i % tufts.length], a = r(0, 6.283), d = t[2] * Math.sqrt(r()); let x = t[0] + Math.cos(a) * d, z = t[1] + Math.sin(a) * d; const off = Math.abs(x - CX), edge = Math.min(Math.abs(x - 1.4), Math.abs(x - 7.6)); if (off < .72) x = CX + Math.sign(x - CX) * r(.7, .85); z = Math.max(EDGE + .12, z); const h = r(.07, .2) * t[3] * (edge < .4 ? 1.7 : 1); m.compose(V(x, -.075, z), q.setFromEuler(e.set(r(-.25, .25), r(0, 6.283), r(-.25, .25))), V(1, h, h)); grass.setMatrixAt(i, m); const dry = r(); grass.setColorAt(i, c.setRGB(lerp(.1, .4, dry), lerp(.15, .33, dry), lerp(.05, .16, dry))); }
  (grass.material as T.MeshStandardMaterial).onBeforeCompile = (k) => { k.fragmentShader = k.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;'); }; // both sides of a blade catch the light from above
  grass.receiveShadow = true; grass.frustumCulled = false; root.add(grass);
  const drops = { low: 350, medium: 700, high: 1300 }[tier()], g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const seeds = new Float32Array(drops * 4); for (let i = 0; i < seeds.length; i++) seeds[i] = r(); g.setAttribute('seed', new T.InstancedBufferAttribute(seeds, 4)); g.instanceCount = drops;
  // Each drop is a thin streak, seen only by the lamp or the muzzle flash, and never under a roof.
  const rain = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { eye: { value: V(0, 0, 0) }, aim: { value: V(0, 0, 1) }, t: { value: 0 }, k: { value: 0 }, flash: { value: 0 } },
    vertexShader: `attribute vec4 seed; uniform vec3 eye, aim; uniform float t, k, flash; varying float a, u; void main() { vec3 b = vec3(seed.x * 6., 3.6 - mod(seed.y * 3.6 + t * (7.5 + seed.w * 1.8), 3.6), seed.z * 6.); b.xz = eye.xz + mod(b.xz - eye.xz + 3., 6.) - 3.; vec3 d = b - eye; float L = length(d); vec2 side = normalize(vec2(-d.z, d.x) + 1e-5); float len = .1 + seed.w * .12; vec3 w = b + vec3(side.x, 0., side.y) * position.x * .0011 + vec3(.05, 1., .02) * position.y * len;
      float open = step(${(EDGE + .6).toFixed(1)}, b.z); a = open * smoothstep(.35, .8, L) * (k * .5 * smoothstep(.72, .97, dot(d / L, aim)) / (1. + L * L) + flash * .5 / (1. + L * L * .3)); u = position.y; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
    fragmentShader: 'varying float a, u; void main() { gl_FragColor = vec4(vec3(.82, .88, 1.) * a * u * (1. - u) * 4., 1.); }' })); rain.frustumCulled = false; rain.renderOrder = 4; root.add(rain);
  const U = rain.material.uniforms; void each(() => { const y = s.you; U.eye.value.copy(y.eye); U.aim.value.copy(y.ahead); U.t.value = s.time; U.k.value = y.lamp.intensity / 13; U.flash.value = s.game.fx.glow; });
}

export const porch: Place = { file: 'porch.json', sounds: ['rain', 'chime', 'drip', 'gate', 'splash', 'pwood', 'drag', 'rush', 'stairsRun'], next: 'room', story };
