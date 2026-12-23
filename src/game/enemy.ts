/** The people of the house. They go where the last noise was. */
import * as T from 'three'; import type { Feet } from './level'; import { clone } from 'three/addons/utils/SkeletonUtils.js'; import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'; import type { Sound } from '../engine/audio'; import type { Level } from './level'; import type { Game } from './game'; import type { Hunter } from './hunter'; import type { P2 } from '../engine/nav'; import { Player, clipsOf } from '../engine/anim'; import { GROUP, R } from '../engine/physics'; import { Ragdoll } from './ragdoll'; import { Gait } from './gait'; import { Face, softSkin } from './face'; import { CloseArm } from './closearm'; import { lift, shield } from './shield'; import { chase, clamp, DEG, ease, flat, heading, pick, turnTo, yawOf } from '../engine/maths';
type State = 'idle' | 'search' | 'hunt' | 'attack' | 'stagger' | 'dead' | 'windup' | 'leap' | 'retreat' | 'rise' | 'led';
/** randy, ricky: the brothers, with a shovel and a pick handle; they walk and they run. crawler (Cody): drags himself on his elbows, crying, stops dead, then jumps. pa: slow boots and a shovel, and he gets up again. mimic (Lindsey): stands still and talks like someone you trust. dustin: sits at supper. kayla: your daughter, who only looks at you. jeremy: two metres, feels his way along the wall. bragg, drema: dead, one pose each. */
export type Kind = 'randy' | 'ricky' | 'crawler' | 'pa' | 'mimic' | 'dustin' | 'kayla' | 'jeremy' | 'bragg' | 'drema';
type Traits = { health: number; idle: string; walk: string; run: string; slow: number; fast: number; reach: number; bite: number; half: number; size: number; /** Never stays put for long: it drifts your way even when it hears nothing. */ hound?: boolean; /** Hears nothing, hits nobody, and no shot of yours can find her. */ friend?: boolean; /** Dead before you came: never moves, blinks or looks. */ still?: boolean; };
const FEET: Record<Kind, Feet> = { randy: 'shoes', ricky: 'shoes', crawler: 'bare', pa: 'socks', mimic: 'bare', dustin: 'bare', kayla: 'shoes', jeremy: 'shoes', bragg: 'shoes', drema: 'bare' };
const KINDS: Record<Kind, Traits> = {
  randy: { health: 190, idle: 'Idle_A', walk: 'Walk_B', run: 'Run_A', slow: .68, fast: 2.1, reach: 1.6, bite: 45, half: .55, size: 1.02 },
  ricky: { health: 190, idle: 'Idle_A', walk: 'Walk_B', run: 'Run_A', slow: .72, fast: 2.2, reach: 1.5, bite: 45, half: .55, size: 1 },
  crawler: { health: 95, idle: 'Laying_Idle_A', walk: 'Belly_Crawling_A', run: 'Belly_Crawling_B', slow: .75, fast: 1.4, reach: 1.05, bite: 34, half: .05, size: 1, hound: true },
  pa: { health: 330, idle: 'Idle_A', walk: 'Walk_C', run: 'Walk_C', slow: .8, fast: 1.05, reach: 1.7, bite: 60, half: .62, size: 1.06, hound: true },
  mimic: { health: 120, idle: 'Idle_A', walk: 'Walk_B', run: 'Run_A', slow: .7, fast: 2.3, reach: 1.45, bite: 60, half: .55, size: 1 },
  dustin: { health: 150, idle: 'Idle_A', walk: 'Walk_C', run: 'Run_A', slow: .7, fast: 1.2, reach: 1.4, bite: 40, half: .55, size: 1 },
  kayla: { health: 100, idle: 'Idle_A', walk: 'Walk_B', run: 'Run_A', slow: 1.1, fast: 2.9, reach: 0, bite: 0, half: .55, size: 1, friend: true },
  jeremy: { health: 440, idle: 'Idle_A', walk: 'Walk_B', run: 'Run_A', slow: .7, fast: 1.5, reach: 1.45, bite: 70, half: .68, size: 1 },
  bragg: { health: 1, idle: 'Sit_Wall', walk: '', run: '', slow: 0, fast: 0, reach: 0, bite: 0, half: .05, size: 1, friend: true, still: true },
  drema: { health: 1, idle: 'Lie', walk: '', run: '', slow: 0, fast: 0, reach: 0, bite: 0, half: .02, size: 1, friend: true, still: true },
};
/** What people.json says of each clip: when the feet land and which, how fast the ground goes by, and when a blow arrives. */
export type Facts = Record<string, { seconds: number; lands?: number[]; feet?: string; speed?: number; hit?: number }>;
type Moves = { steps: Map<string, T.AnimationClip>; lunge: Map<string, T.KeyframeTrack> };
const moves = new WeakMap<GLTF, Moves>();
/** A body's clips, with the ground it covers in each blow kept apart, because the physics does the travelling. */
function movesOf(g: GLTF) { let m = moves.get(g); if (m) return m; const lunge = new Map<string, T.KeyframeTrack>(), all = g.animations.map((c) => { const k = c.clone(), root = k.tracks.find((t) => t.name === 'root.position'); if (root) lunge.set(c.name, root); k.tracks = k.tracks.filter((t) => !t.name.startsWith('root.')); return k; }); m = { steps: clipsOf(all), lunge }; moves.set(g, m); return m; }
type Hit = { point: T.Vector3; normal: T.Vector3; bone: T.Object3D; distance: number };
/** Which triangles hang from which bone, worked out once, so a pellet only has to look at a few hundred. */
const skins = new WeakMap<T.BufferGeometry, Map<number, number[]>>();
function byBone(g: T.BufferGeometry) { let m = skins.get(g); if (m) return m; m = new Map(); skins.set(g, m); const I = g.index!, J = g.getAttribute('skinIndex'), W = g.getAttribute('skinWeight'); for (let t = 0; t < I.count; t += 3) { const v = I.getX(t); let b = 0, w = -1; for (let k = 0; k < 4; k++) if (W.getComponent(v, k) > w) { w = W.getComponent(v, k); b = J.getComponent(v, k); } (m.get(b) ?? m.set(b, []).get(b)!).push(t); } return m; }
export class Enemy {
  root = new T.Group(); look: Face; K: Traits; private lunge: Map<string, T.KeyframeTrack>; health: number; /** Asleep until something wakes it. */ asleep = false; /** Longer before it jumps, for the first one you meet. */ patience = 0; /** The mimic, once it stops pretending. */ shown = false; /** How high the floor it stands on is. */ floor = 0; /** How long he stays down, in seconds. */ downFor = 20; mouth = new T.Vector3(); tool: T.Object3D | null = null; private hop = 0; private trod = 0; private hand = 0; private grip = new T.Quaternion(); private since = 9; private talk = 5; private from: { b: T.Object3D; q: T.Quaternion; p: T.Vector3 }[] = [];  state: State = 'idle'; yaw = 0; heard = new T.Vector3(); private t = 0; private anim: Player; private gait: Gait; bones = new Map<string, T.Bone>(); private skinned: T.SkinnedMesh[] = []; private vel = 0; private way: P2[] = []; private retry = 0; private move = 0; private wind = .55; private len = 1; private swung = false; private struckYou = false; private hurt = 9; private doll: Ragdoll | null = null; private fell = false; private was = new Map<string, T.Vector3>(); private lastDt = .016; private flinch = { x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0 }; private slide = new T.Vector3(); private body: R.Collider; private legs: R.KinematicCharacterController; private kick: R.RigidBody;
  constructor(g: GLTF, private level: Level, private sound: Sound, at: number[], yaw: number, public kind: Kind, public facts: Facts) {
    this.K = KINDS[kind]; this.health = this.K.health; this.root.rotation.order = 'YXZ'; this.root.scale.setScalar(this.K.size);
    const { steps, lunge } = movesOf(g); this.lunge = lunge;
    const m = clone(g.scene); m.traverse((o: any) => { if (o.isBone) this.bones.set(o.name, o); if (o.isSkinnedMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; this.skinned.push(o); } }); for (const p of this.skinned) for (const k of [p.material].flat()) if (k.name === 'Head' || k.name === 'Male_Body') softSkin(k); this.look = new Face(this.skinned); this.root.add(m); this.anim = new Player(m, steps); this.gait = new Gait(this.bones, this.K.size, kind === 'crawler'); this.root.position.set(at[0], 0, at[1]); this.yaw = yaw; level.root.add(this.root);
    const W = level.phys.world; this.solid(); this.legs = W.createCharacterController(.015); 
    this.enter('idle'); this.anim.update(Math.random()); this.face();
  }
  /** The body others bump into, and shins that shove loose things aside instead of being stopped by them. */
  private solid() { const W = this.level.phys.world, p = this.pos; this.body = W.createCollider(R.ColliderDesc.capsule(this.K.half, .26).setTranslation(p.x, this.mid, p.z).setCollisionGroups(GROUP.walker)); this.kick = W.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(p.x, .4, p.z)); W.createCollider(R.ColliderDesc.capsule(this.K.half > .3 ? .2 : .05, .17).setMass(20).setCollisionGroups((8 << 16) | 2), this.kick); }
  private get mid() { return this.K.half + .28; }
  private bone = (n: string) => this.bones.get(n)!; chest = () => this.bone('spine_04').getWorldPosition(new T.Vector3()); get pos() { return this.root.position; } get alive() { return this.health > 0; } get friend() { return !!this.K.friend; }
  /** Plays one of its clips where it stands (Bars_A, Give, Sit_Eat ...) until told otherwise. Returns its seconds. */ act(clip: string, loop = true, fade = .4) { if (this.state !== 'led') { this.state = 'idle'; this.t = 0; this.way = []; } return this.len = this.anim.play(clip, fade, loop); }
  /** Goes there, walking or running, and stops. */ come(at: T.Vector3, run = false) { this.heard.copy(at); this.enter(run ? 'hunt' : 'search'); }
  /** Comes for you from now on. */
  wake(you: T.Vector3) { this.asleep = false; this.heard.copy(you); if (this.alive) this.enter('hunt'); }
  /** Down: not dead for good. */ get down() { return !!this.doll && this.kind === 'pa'; }
  onSpeak: (text: string, seconds: number) => void = () => {};
  /** Out of its own mouth, wherever that goes while it talks. */
  speak(name: string, text: string, volume = 1) { this.sound.play(name, this.mouth, volume, { follow: true, pitch: 0 }); if (text) this.onSpeak(text, this.sound.length(name) + .6); }
  hear(at: T.Vector3, radius: number) { if (this.friend) return; if (this.asleep && this.alive && radius > 30 && flat(at, this.pos) < radius) this.asleep = false; if (!this.alive || this.asleep || (this.kind === 'mimic' && !this.shown) || !['idle', 'search', 'hunt'].includes(this.state)) return; const d = flat(at, this.pos); if (d > radius) return; this.since = 0; this.heard.copy(at); this.enter(d < radius * .6 ? 'hunt' : 'search'); }
  private go() { this.way = this.level.nav.path(this.pos, this.heard) ?? []; this.retry = .35; }
  private enter(s: State) {
    const same = s === this.state && s !== 'idle'; this.state = s; this.t = 0; if (!same) this.swung = this.struckYou = false; let clip = '', loop = true, fade = .35;
    if (s === 'idle') { clip = this.K.idle; this.way = []; } else if (s === 'search') { clip = this.K.walk; this.go(); } else if (s === 'hunt' || s === 'retreat') { clip = this.K.run; this.go(); } else if (s === 'windup') { clip = this.K.walk; } else if (s === 'leap') { clip = 'Leap_A'; fade = .12; } else if (s === 'attack') { this.move ^= 1; clip = this.move ? 'Attack_D' : 'Attack_B'; this.wind = this.facts[clip]?.hit ?? .7; loop = false; fade = .18; } else if (s === 'stagger' && this.kind === 'crawler') { this.len = .5; } else if (s === 'stagger') { clip = pick(['Taking_Damage_D', 'Taking_Damage_E', 'Taking_Damage_A']); loop = false; fade = .06; }
    if (clip && !same && (this.anim.top?.clip.name !== clip || !loop)) this.len = this.anim.play(clip, fade, loop);
  }
  private face() { this.root.rotation.y = (90 - this.yaw) * DEG; }
  private step(v: T.Vector3, dt: number) { const b = this.pos.clone(); this.legs.computeColliderMovement(this.body, { x: v.x * dt, y: 0, z: v.z * dt }, undefined, GROUP.walker, (c) => c !== this.body); const m = this.legs.computedMovement(); this.pos.x += m.x; this.pos.z += m.z; this.body.setTranslation({ x: this.pos.x, y: this.mid, z: this.pos.z }); this.kick.setNextKinematicTranslation({ x: this.pos.x, y: .4, z: this.pos.z }); return flat(b, this.pos) / Math.max(dt, .001); }
  /** He smiles at you until he is crossed. */
  /** Arlie wears his detailed right arm (people/arm.glb) for the moments when it is right in front of you. */
  bareArm(g: GLTF) { return new CloseArm(g, this.skinned, this.bones, this.root); }
  private express(dt: number) { const f = this.look; if (!f.real) return; if (this.doll) { f.only(''); f.shut = this.alive ? 0 : .55; } else { f.shut = this.dazzled * .93; if (this.facing) f.only('wide'); else if (this.kind === 'crawler') f.only('cry', this.state === 'idle' ? .45 : 1); else if (this.state === 'attack') f.only('snarl'); else if (this.state === 'stagger') f.only('wide'); else if (this.kind !== 'pa') f.only(''); else f.only('grin', this.state === 'hunt' ? .85 : .45); } f.tick(dt); }
  tick(dt: number, game: Game) {
    if (this.K.still) { this.pos.y = this.floor + (this.kind === 'bragg' ? .035 : .015); this.face(); return; }
    this.express(dt); this.t += dt; this.hurt += dt; this.since += dt; if (this.doll) { this.doll.pose(); this.land(); this.carry(dt); this.hang(dt); if (this.kind !== 'pa' || this.t < this.downFor) return; this.getUp(); }
    if (this.facing) { this.loom(dt); return; } if (this.seat) { if (this.state === 'led') { this.seated(dt); return; } this.seat = null; }
    const you = game.hunter, d = you.health > 0 ? flat(you.pos, this.pos) : 1e9, run = this.state === 'hunt' || this.state === 'retreat', K = this.K; let v = new T.Vector3(), aim = this.yaw, turn = 220; const toYou = () => yawOf({ x: you.pos.x - this.pos.x, z: you.pos.z - this.pos.z }); this.bone('head').getWorldPosition(this.mouth);
    if (this.kind === 'mimic' && !this.shown && this.state !== 'led') { if (d < 1e8) { aim = toYou(); turn = 50; } if (d < 1.9 && this.sees(you.eye)) { this.shown = true; this.heard.copy(you.pos); this.enter('attack'); } }
    else if (this.state === 'idle' && K.hound && !this.asleep && d < 1e8 && this.t > 2.2) { const r = Math.min(5, d * .45); this.heard.set(you.pos.x + (Math.random() * 2 - 1) * r, 0, you.pos.z + (Math.random() * 2 - 1) * r); this.enter('search'); }
    if (this.kind === 'pa' && d < 13 && (run || this.state === 'search') && (this.talk -= dt) < 0) { this.talk = 13 + Math.random() * 8; const [n, t] = pick([['A15', 'You’re holding your breath. Don’t be scared of me. Please.'], ['A16', 'Shh. That’s your heart. Why’s it so scared of me?'], ['A17', 'Where’d you go? The soup’s getting cold. Where’d everybody go?']]); this.speak(n, t); }
    if (this.kind === 'crawler' && (this.state === 'search' || this.state === 'hunt') && d < 4.2 && (d < 2.4 || this.since < 1.6) && this.sees(you.eye)) { this.enter('windup'); this.wind = .5 + Math.random() * .4 + this.patience; }
    if (this.state === 'windup') { aim = toYou(); if (this.t > this.wind) { this.enter('leap'); this.sound.play('rush', this.mouth, 1, { follow: true }); } }
    else if (this.state === 'leap') { aim = toYou(); turn = 420; this.vel = Math.min(5.6, Math.max(2.2, this.vel) + dt * 7); v = heading(this.yaw).multiplyScalar(d > .7 ? this.vel : 0); if (d < K.reach) { you.struck(K.bite, this.pos, this.kind); this.sound.play('palm', this.bone('hand_r').getWorldPosition(new T.Vector3()), 1); this.flee(you.pos); } else if (this.t > 2.1) { this.heard.copy(you.pos); this.enter('hunt'); } }
    if (this.state === 'led') { const L = this.lead; if (L.going) { if ((this.retry -= dt) <= 0) this.go(); while (this.way.length > 1 && flat(this.pos, this.way[0]) < .25) this.way.shift(); const to = this.way[0]; if (!to || (this.way.length === 1 && flat(this.pos, to) < .14) || this.t > 40) { L.going = false; this.vel = 0; this.anim.play(this.K.idle, .4, true); } else { aim = yawOf({ x: to.x - this.pos.x, z: to.z - this.pos.z }); const off = Math.abs(turnTo(this.yaw, aim)); this.vel = chase(this.vel, L.speed * clamp(1.3 - off / 90, .1, 1), 4, dt); v = heading(this.yaw).multiplyScalar(this.vel); } } else if (L.look) { aim = yawOf({ x: L.look.x - this.pos.x, z: L.look.z - this.pos.z }); turn = 140; } }
    if (this.state === 'rise') { if (this.t > 1.9) { this.heard.copy(you.pos); this.enter('hunt'); } }
    if (this.state === 'search' || run) {
      if (this.state !== 'retreat' && !K.friend && this.kind !== 'crawler' && d < K.reach && this.sees(you.eye)) { this.enter('attack'); if (this.kind === 'pa' && this.talk < 11) { this.talk = 13; this.speak('A6', 'LOOK AT ME!'); } } else if (this.state === 'retreat' && this.t > 3.2) { this.heard.copy(you.pos); this.enter('hunt'); } else if (flat(this.pos, this.heard) < .7 || this.t > 14) this.enter('idle'); else { if ((this.retry -= dt) <= 0) this.go(); while (this.way.length > 1 && flat(this.pos, this.way[0]) < .25) this.way.shift(); const to = this.way[0]; if (to && flat(this.pos, to) > .08) { aim = yawOf({ x: to.x - this.pos.x, z: to.z - this.pos.z }); const off = Math.abs(turnTo(this.yaw, aim)); this.vel = chase(this.vel, (this.state === 'retreat' ? 2.6 : run ? K.fast : K.slow) * (1 - .85 * this.dazzled) * clamp(1.3 - off / 90, .12, 1), 4, dt); v = heading(this.yaw).multiplyScalar(this.vel); } else this.vel = chase(this.vel, 0, 7, dt); }
    } else if (this.state !== 'leap' && this.state !== 'led') this.vel = chase(this.vel, 0, 9, dt);
    if (this.state === 'attack') {
      aim = toYou(); turn = this.struckYou ? 60 : 340; const l = this.anim.top, k = this.lunge.get(l?.clip.name ?? ''); if (k && l && d > .75) v = heading(this.yaw).multiplyScalar(clamp((this.along(k, l.time + dt) - this.along(k, l.time)) / Math.max(dt, .001), 0, 3));
      if (!this.swung && this.t > this.wind - .16) { this.swung = true; this.sound.play('swing', this.bone('hand_r').getWorldPosition(new T.Vector3()), .7); } if (!this.struckYou && this.t > this.wind) { this.struckYou = true; if (d < K.reach * 1.25) { you.struck(K.bite, this.pos, this.kind); if (you.health <= 0 && this.kind === 'pa') this.speak('A7', 'I’m sorry. I’m sorry. I didn’t mean to shout.'); } } if (this.t > this.len - .3) { this.heard.copy(you.pos); this.enter(you.health > 0 ? 'hunt' : 'idle'); }
    } else if (this.state === 'stagger' && this.t > this.len - .1) { this.heard.copy(you.pos); this.enter('hunt'); }
    this.yaw = this.gait.turn(this.yaw, aim, turn, this.state === 'attack' || this.state === 'leap' ? 2600 : this.kind === 'pa' ? 520 : 900, dt); this.face(); v.add(this.slide); this.slide.multiplyScalar(Math.exp(-7 * dt)); const real = this.step(v, dt), top = this.anim.top, name = top?.clip.name ?? '', fact = this.facts[name];
    if (top && fact?.feet) top.rate = clamp(real / fact.speed! / K.size, .15, this.kind === 'pa' ? 2.1 : 1.7); // the clip runs at the body's real speed, so planted feet stay planted
    if (this.kind === 'crawler') this.crawl(real, dt); this.pos.y = this.floor + this.hop;
    for (const [n, b] of this.bones) { if (!this.was.has(n)) this.was.set(n, new T.Vector3()); if (/^(pelvis|spine_02|spine_05|head|(upperarm|lowerarm|hand|thigh|calf|foot)_[lr])$/.test(n)) b.getWorldPosition(this.was.get(n)!); } this.lastDt = dt;
    this.reachLeft = d; this.anim.update(dt); if (top && fact?.feet) fact.lands!.forEach((k, i) => { if (!this.anim.passed(k)) return; const at = this.bone('foot_' + fact.feet![i]).getWorldPosition(new T.Vector3()).setY(this.floor + .03), hard = name === 'Run_A' || this.kind === 'pa' ? 1 : .75; this.level.footfall(at, hard, this.kind === 'kayla' && fact.feet![i] === 'l' ? 'socks' : FEET[this.kind]); if (this.kind === 'pa' && fact.feet![i] === 'l') this.sound.play('shovel', this.bone('hand_r').getWorldPosition(new T.Vector3()).setY(.03), .8); });

    // Upright enough to look at you while it runs, and the body gives where it is shot.
    if (this.kind === 'mimic') { this.gaze = chase(this.gaze, !this.shown && d < 3.4 ? 1 : 0, 2.2, dt); /* its face comes up as you get close */ this.stare(you.eye.clone().sub(this.mouth)); }
    if (K.friend) { this.gaze = chase(this.gaze, d < 6 ? .8 : 0, 2.5, dt); this.stare(this.easy(you.eye.clone().sub(this.mouth))); }
    if (this.from.length) this.blend(); this.dazzle(you, d, dt);
    this.gait.tick(dt, this.root, this.yaw, real, this.state === 'search' || run || this.state === 'windup' ? this.heard : null, this.floor, this.state !== 'leap' && this.state !== 'rise');
    const f = this.flinch; for (const k of ['x', 'y', 'z'] as const) { const s = ('v' + k) as 'vx'; f[s] += (-f[k] * 210 - f[s] * 17) * dt; f[k] += f[s] * dt; } if (Math.abs(f.x) + Math.abs(f.y) + Math.abs(f.z) > .002) for (const [n, w] of [['spine_02', .35], ['spine_04', .4], ['neck_01', .5]] as const) { const b = this.bone(n); b.updateWorldMatrix(true, false); const pq = b.parent!.getWorldQuaternion(new T.Quaternion()), q = new T.Quaternion().setFromEuler(new T.Euler(f.x * w, f.y * w, f.z * w)); b.quaternion.premultiply(pq.clone().invert().multiply(q).multiply(pq)); }
    if (this.raise.k > .001) lift(this.bone, this.raise.at, this.raise.k);
    this.carry(dt); this.hang(dt);
  }
  /** How far the arm is up, 0 to 1. */ private dazzled = 0; private glare = 9; spared = 0;
  /** Your light finds its eyes after the dark: about a second behind the hand, then it is used to it for a while. */
  private dazzle(you: Hunter, d: number, dt: number) {
    this.glare += dt; this.spared -= dt; const calm = this.state === 'idle' || this.state === 'search' || this.state === 'hunt', to = you.eye.clone().sub(this.mouth), far = to.length(); to.normalize();
    if (calm && this.spared < 0 && d < 6 && you.lit > .5 && you.lamp.intensity > 0 && !(this.kind === 'mimic' && !this.shown) && -to.dot(you.ahead) > .955 && far > .9 && new T.Vector3(0, 0, 1).applyQuaternion(this.bone('head').getWorldQuaternion(new T.Quaternion())).dot(to) > (this.kind === 'crawler' ? -.15 : .35) && this.sees(you.eye)) { this.glare = 0; this.spared = 14 + Math.random() * 8; }
    const g = this.glare, w = !calm ? 0 : g < .2 ? ease(g / .2) : g < 1.05 ? 1 : 1 - ease((g - 1.05) / .5); this.dazzled = calm ? w : chase(this.dazzled, 0, 14, dt); if (this.dazzled > .004) shield(this.bone, you.eye, this.dazzled, this.K.size, this.kind !== 'crawler');
  }
  /** No further round than a neck goes. */ private easy(to: T.Vector3) { const y = clamp(turnTo(this.yaw, yawOf(to)), -65, 65), v = heading(this.yaw + y).multiplyScalar(Math.hypot(to.x, to.z)); v.y = to.y; return v; }
  private sees(eye: T.Vector3) { return this.level.phys.clear(this.pos.clone().setY(Math.max(.5, this.mouth.y)), eye.clone()); }
  /** On its hands: a slap of a palm for every length it drags itself, and the whole body off the floor when it jumps. */
  private crawl(real: number, dt: number) { const top = this.anim.top!, jump = this.state === 'leap'; if (/Crawl/.test(top.clip.name)) top.rate = this.state === 'windup' ? .05 : clamp(real / this.facts[top.clip.name].speed!, .1, jump ? 6 : 3.6); this.trod += real * dt; const len = jump ? .7 : real > 1.1 ? .46 : .38; if (this.trod > len) { this.trod = 0; this.hand ^= 1; this.sound.play('palm', this.bone(this.hand ? 'hand_l' : 'hand_r').getWorldPosition(new T.Vector3()).setY(.03), real > 1.1 ? .95 : .7); } const near = jump ? clamp(1 - (this.reachLeft - .8) / 1.6) : 0; this.hop = chase(this.hop, near * .55, jump ? 12 : 9, dt); this.root.rotation.x = chase(this.root.rotation.x, -near * .75, jump ? 12 : 9, dt); }
  private reachLeft = 9;
  /** Off to somewhere it can get to that is away from you. */
  private flee(you: T.Vector3) { let far = -1; for (let i = 0; i < 16; i++) { const a = i * .785, r = i < 8 ? 3.5 : 6, q = { x: this.pos.x + Math.cos(a) * r, z: this.pos.z + Math.sin(a) * r }; if (!this.level.nav.open(q)) continue; const d = flat(q, you); if (d > far) { far = d; this.heard.set(q.x, 0, q.z); } } this.enter('retreat'); }
  /** What he drags behind him, and lifts when he swings. */
  private carry(dt: number, first = false) {
    const o = this.tool; if (!o) return; const h = this.bone('hand_r').getWorldPosition(new T.Vector3()), e = this.bone('lowerarm_r').getWorldPosition(new T.Vector3()), f = heading(this.yaw), dir = new T.Vector3(); if (this.doll) dir.set(f.z, -clamp((h.y - .04) / 1.1), -f.x); else if (this.state === 'attack') dir.copy(h).sub(e).normalize().addScaledVector(f, .35); else { const L = this.long, y = Math.min(h.y - this.floor - .02, L * .98), s = Math.sqrt(L * L - y * y); dir.set(-f.x * s - f.z * .12, -y, -f.z * s + f.x * .12); }
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, -1, 0), dir.normalize()); if (first) this.grip.copy(q); else this.grip.slerp(q, 1 - Math.exp(-11 * dt)); o.quaternion.copy(this.grip); o.position.copy(h); if (this.doll) o.position.y = Math.max(.04, h.y);
  }
  /** Moves while nobody can see it. */ place(x: number, z: number) { this.pos.x = x; this.pos.z = z; this.body.setTranslation({ x, y: this.mid, z }); this.kick.setTranslation({ x, y: .4, z }, true); }
  /** Set to hold its face in front of your eyes, that many metres away, whatever its body has to do for it. */ facing: { eye: T.Vector3; metres: number } | null = null; private gaze = 0;
  /** Turns its face that way, neck first, however its head hangs. */
  private stare(to: T.Vector3) { for (const [n, w] of [['neck_01', .5], ['head', 1]] as const) { const b = this.bone(n); b.updateWorldMatrix(true, false); const pq = b.parent!.getWorldQuaternion(new T.Quaternion()), look = new T.Vector3(0, 0, 1).applyQuaternion(b.getWorldQuaternion(new T.Quaternion())), q = new T.Quaternion().slerp(new T.Quaternion().setFromUnitVectors(look, to.clone().normalize()), this.gaze * w); b.quaternion.premultiply(pq.clone().invert().multiply(q).multiply(pq)); } }
  private loom(dt: number) { const f = this.facing!; this.shown = true; this.gaze = 1; this.anim.update(dt); this.face(); this.root.updateMatrixWorld(true); this.stare(heading(this.yaw)); this.root.updateMatrixWorld(true); const head = this.bone('head').getWorldPosition(new T.Vector3()); this.pos.add(f.eye.clone().addScaledVector(heading(this.yaw), -f.metres).add(new T.Vector3(0, -.06, 0)).sub(head)); this.root.updateMatrixWorld(true); }
  /** Where the story sends him, and what he looks at once he is there. While it does he neither hears nor hunts. */
  private lead: { going: boolean; speed: number; look: P2 | null } = { going: false, speed: .8, look: null };
  /** Under the story's orders until wake() or a shot. */
  walk(x: number, z: number, speed = this.K.slow, look: P2 | null = null) { if (!this.alive) return; this.facing = null; this.seat = null; this.lead = { going: true, speed, look }; this.heard.set(x, 0, z); this.enter('led'); this.go(); const l = this.anim.play(this.K.walk, .3, true); this.len = l; }
  /** Stands where he is. */ stand(look: P2 | null = null) { if (!this.alive) return; this.facing = null; this.seat = null; this.lead = { going: false, speed: 0, look }; if (this.state !== 'led') this.enter('led'); this.anim.play(this.K.idle, .4, true); }
  /** One blow at whatever he stands in front of. */ blow() { this.anim.play('Attack_B', .15, false); return this.facts.Attack_B?.hit ?? .7; }
  /** On a chair, hips over this point, facing that way. clip: Sit_A, Sit_Eat, Sit_Stop, Sit_Under. */
  seat: { x: number; z: number; yaw: number; from: P2; t: number } | null = null;
  sit(x: number, z: number, yaw: number) { if (!this.alive) return; this.stand(); this.seat = { x, z, yaw, from: { x: this.pos.x, z: this.pos.z }, t: 0 }; this.act('Sit_A', true, .9); }
  private seated(dt: number) { const s = this.seat!, k = ease(s.t += dt / .9); this.place(s.from.x + (s.x - s.from.x) * k, s.from.z + (s.z - s.from.z) * k); this.yaw += turnTo(this.yaw, s.yaw) * Math.min(1, dt * 6); this.face(); this.bone('head').getWorldPosition(this.mouth); this.anim.update(dt); this.root.updateMatrixWorld(true); }
  get arrived() { return this.state === 'led' && !this.lead.going; }
  private long = 1.12;
  /** Into his right hand; long: metres from there to the end that drags. */
  give(o: T.Object3D, long = 1.12) { this.long = long; this.tool = o; this.level.root.add(o); this.root.updateMatrixWorld(true); this.carry(0, true); }
  /** Lindsey's lantern: hangs from her right hand by its ring, swings as she walks, and lights her from below. lit: 0 is out. */
  lantern(lamp: T.Object3D, tall: number) {
    const o = new T.Group(), light = new T.PointLight(0xffa04a, 0, 7, 2); lamp.position.y = -tall; o.add(lamp); light.position.y = -tall + .1; o.add(light); this.level.root.add(o); const warm: T.MeshStandardMaterial[] = []; lamp.traverse((m: any) => { if (m.isMesh) { m.castShadow = false; m.receiveShadow = true; m.material = m.material.clone(); if (m.material.transparent) m.renderOrder = 2; m.material.emissive = new T.Color(0xff8a35); m.material.emissiveMap = m.material.map; warm.push(m.material); } });
    const flame = new T.Mesh(new T.LatheGeometry([[0, -.012], [.0055, -.007], [.0075, 0], [.0055, .010], [.002, .022], [0, .030]].map(([x, y]) => new T.Vector2(x, y)), 12), new T.MeshBasicMaterial({ color: new T.Color(9, 4.6, 1.5) })); flame.position.y = -tall + .083; o.add(flame);
    this.lamp = { o, light, flame, warm, lit: 1, power: 1, x: 0, z: 0, vx: 0, vz: 0, was: this.bone('hand_r').getWorldPosition(new T.Vector3()), t: 0, v: new T.Vector3() }; return this.lamp;
  }
  /** Her lantern hand held up at this point, 0 to 1. */ raise = { at: new T.Vector3(), k: 0 };
  lamp: { o: T.Group; light: T.PointLight; flame: T.Mesh; warm: T.MeshStandardMaterial[]; /** 0 is out, 1 is burning. */ lit: number; /** How bright, next to Lindsey's. */ power: number; x: number; z: number; vx: number; vz: number; was: T.Vector3; v: T.Vector3; t: number } | null = null;
  private hang(dt: number) {
    const l = this.lamp; if (!l || dt <= 0) return; const p = this.bone('middle_01_r').getWorldPosition(new T.Vector3()); if (this.doll) { l.lit = chase(l.lit, 0, 1.5, dt); p.y = Math.max(p.y, .47 + this.floor); }
    const v = p.clone().sub(l.was).divideScalar(dt), ax = clamp((v.x - l.v.x) / dt, -14, 14), az = clamp((v.z - l.v.z) / dt, -14, 14); l.v.lerp(v, .4); l.was.copy(p); l.t += dt; // a pendulum pulled about by the hand
    l.vx += (-ax * .45 - 26 * l.x - 2.1 * l.vx) * dt; l.vz += (-az * .45 - 26 * l.z - 2.1 * l.vz) * dt; l.x = clamp(l.x + l.vx * dt, -.5, .5); l.z = clamp(l.z + l.vz * dt, -.5, .5); l.o.position.copy(p); l.o.rotation.set(-l.z, (90 - this.yaw) * DEG, l.x, 'YXZ'); l.light.intensity = l.lit * 2.6 * l.power * (1 + .09 * Math.sin(l.t * 11.3) * Math.sin(l.t * 3.1) + .05 * Math.sin(l.t * 27)); const k = l.light.intensity / 2.6 / l.power; l.flame.visible = l.lit > .02; l.flame.scale.set(1, Math.max(.05, k * (1 + .08 * Math.sin(l.t * 19))), 1); for (const m of l.warm) m.emissiveIntensity = .22 * k;
  }
  /** Up off the floor from wherever he fell. */
  private getUp() {
    const d = this.doll!, hips = this.bone('pelvis').getWorldPosition(new T.Vector3()), hq = this.bone('pelvis').getWorldQuaternion(new T.Quaternion()), spot = this.level.nav.path(hips, hips)?.[0] ?? hips; d.gone(this.level.phys.world); this.doll = null; this.fell = false; this.gait.reset(); this.health = this.K.health * .85; this.pos.set(spot.x, this.floor, spot.z); this.face(); this.root.updateMatrixWorld(true); const pel = this.bone('pelvis'), up = pel.parent!; pel.position.copy(up.worldToLocal(hips.clone())); pel.quaternion.copy(up.getWorldQuaternion(new T.Quaternion()).invert().multiply(hq));
    this.from = [...this.bones.values()].map((b) => ({ b, q: b.quaternion.clone(), p: b.position.clone() })); this.solid(); this.state = 'rise'; this.t = 0; this.len = this.anim.play('Burst_A', 0, false, -.55); this.anim.seek(this.len - .01); this.talk = 13; this.sound.play('drag', hips, 1); this.speak('paDown', 'And she won’t even look at me. Look at me!');
  }
  private blend() { const w = 1 - ease(this.t / 1.1); if (w <= 0) { this.from = []; return; } for (const { b, q, p } of this.from) { b.quaternion.slerp(q, w); if (b.name === 'pelvis') b.position.lerp(p, w); } }
  private along(k: T.KeyframeTrack, t: number) { const i = (k as any).i ??= (k as any).createInterpolant(); return i.evaluate(t)[2] as number; }
  /** Heard when the body meets the floor, not when it dies. */
  private land() { const d = this.doll!; if (!this.fell && d.age > .15 && d.hips.y < .3 && d.speed < 1.6) { this.fell = true; const p = new T.Vector3().copy(d.hips as any); this.sound.play('bodyFall', p, 1); setTimeout(() => this.onFall(p), 900); } } onFall: (at: T.Vector3) => void = () => {};
  private static a = new T.Vector3(); private static b = new T.Vector3(); private static c = new T.Vector3();
  /** Where a line meets the skin or the clothes, as they are posed this instant. */
  shot(from: T.Vector3, dir: T.Vector3, max: number): Hit | null {
    if (this.friend) return null;
    const hips = this.bone('pelvis').getWorldPosition(new T.Vector3()), k = hips.clone().sub(from).dot(dir); if (k < -1.2 || from.clone().addScaledVector(dir, k).distanceTo(hips) > 1.3) return null; const ray = new T.Ray(from, dir), p = new T.Vector3(), { a, b, c } = Enemy; let best: Hit | null = null; this.root.updateMatrixWorld(true);
    for (const m of this.skinned) { const g = m.geometry, I = g.index!, inv = m.matrixWorld.clone().invert(), local = ray.clone().applyMatrix4(inv); m.skeleton.update(); for (const [i, tris] of byBone(g)) { const bone = m.skeleton.bones[i]; if (ray.distanceToPoint(bone.getWorldPosition(p)) > .42) continue; for (const t of tris) { m.applyBoneTransform(I.getX(t), a.fromBufferAttribute(g.getAttribute('position') as any, I.getX(t))); m.applyBoneTransform(I.getX(t + 1), b.fromBufferAttribute(g.getAttribute('position') as any, I.getX(t + 1))); m.applyBoneTransform(I.getX(t + 2), c.fromBufferAttribute(g.getAttribute('position') as any, I.getX(t + 2))); if (!local.intersectTriangle(a, b, c, true, p)) continue; const w = p.clone().applyMatrix4(m.matrixWorld), d = w.distanceTo(from); if (d < max && (!best || d < best.distance)) best = { point: w, distance: d, bone, normal: b.clone().sub(a).cross(c.clone().sub(a)).normalize().transformDirection(m.matrixWorld) }; } } }
    return best;
  }
  struck(damage: number, dir: T.Vector3, at: T.Vector3, bone: T.Object3D) {
    if (this.doll) { this.doll.push(bone, at, dir.clone().multiplyScalar(4)); if (this.hurt > .05) { this.hurt = 0; this.sound.play('fleshHit', at); } return; } // the rest of the pellets still push
    this.asleep = false; if (this.kind === 'mimic' && !this.shown) this.shown = true; this.health -= damage; if (this.hurt > .05) { this.hurt = 0; this.sound.play('fleshHit', at); } // one shot, one wet hit, however many pellets land
    if (this.health > 0) { const f = this.flinch, r = at.clone().sub(this.chest()); f.vx += dir.z * 1.5; f.vz -= dir.x * 1.5; f.vy += (r.z * dir.x - r.x * dir.z) * 9; this.slide.addScaledVector(dir.clone().setY(0), .16); if (this.state !== 'stagger' && this.state !== 'rise') this.enter('stagger'); return; }
    this.state = 'dead'; this.t = 0; const W = this.level.phys.world; W.removeCollider(this.body, false); W.removeRigidBody(this.kick); this.root.updateMatrixWorld(true); this.doll = new Ragdoll(this.level.phys, this.bones, this.was, this.lastDt); this.doll.push(bone, at, dir.clone().multiplyScalar(9)); this.root.traverse((o) => { o.matrixAutoUpdate = true; });
  }
  /** Out of the world for good. */
  gone() { const W = this.level.phys.world; if (this.doll) this.doll.gone(W); else { W.removeCollider(this.body, false); W.removeRigidBody(this.kick); } W.removeCharacterController(this.legs); this.doll = null; this.health = 0; this.root.removeFromParent(); this.tool?.removeFromParent(); this.lamp?.o.removeFromParent(); this.root.traverse((o: any) => { if (o.isSkinnedMesh) o.skeleton.dispose(); }); }
  get noisy() { return ease(this.vel); }
}
