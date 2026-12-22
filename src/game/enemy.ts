/** The dead man. He is as blind as you: he goes where the last noise was. */
import * as T from 'three'; import { clone } from 'three/addons/utils/SkeletonUtils.js'; import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'; import type { Sound } from '../engine/audio'; import type { Level } from './level'; import type { Game } from './game'; import type { P2 } from '../engine/nav'; import { Player, clipsOf } from '../engine/anim'; import { GROUP, R } from '../engine/physics'; import { Ragdoll } from './ragdoll'; import { chase, clamp, DEG, ease, flat, heading, pick, turnTo, yawOf } from '../engine/maths';
type State = 'idle' | 'search' | 'hunt' | 'attack' | 'stagger' | 'dead' | 'windup' | 'leap' | 'retreat' | 'rise';
/** dead: walks and runs. crawler: drags itself on its hands, stops dead, then jumps. pa: slow boots and a shovel, and he gets up again. mimic: stands still and talks like someone you trust. */
export type Kind = 'dead' | 'crawler' | 'pa' | 'mimic';
type Traits = { health: number; idle: string; walk: string; run: string; slow: number; fast: number; reach: number; bite: number; half: number; size: number; /** Never stays put for long: it drifts your way even when it hears nothing. */ hound?: boolean; };
const KINDS: Record<Kind, Traits> = {
  dead: { health: 190, idle: 'Idle_A', walk: 'Walk_B', run: 'Run_A', slow: .68, fast: 2.1, reach: 1.35, bite: 45, half: .55, size: 1 },
  crawler: { health: 95, idle: 'Laying_Idle_A', walk: 'Belly_Crawling_A', run: 'Belly_Crawling_B', slow: .75, fast: 1.4, reach: 1.05, bite: 34, half: .05, size: 1, hound: true },
  pa: { health: 330, idle: 'Idle_A', walk: 'Walk_C', run: 'Walk_C', slow: .8, fast: 1.05, reach: 1.7, bite: 60, half: .62, size: 1.06, hound: true },
  mimic: { health: 120, idle: 'Idle_A', walk: 'Walk_B', run: 'Run_A', slow: .7, fast: 2.3, reach: 1.45, bite: 60, half: .55, size: 1 },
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
  root = new T.Group(); K: Traits; private lunge: Map<string, T.KeyframeTrack>; health: number; /** Asleep until something wakes it. */ asleep = false; /** Longer before it jumps, for the first one you meet. */ patience = 0; /** The mimic, once it stops pretending. */ shown = false; /** How high the floor it stands on is. */ floor = 0; /** How long he stays down, in seconds. */ downFor = 20; mouth = new T.Vector3(); tool: T.Object3D | null = null; private hop = 0; private trod = 0; private hand = 0; private grip = new T.Quaternion(); private since = 9; private talk = 5; private from: { b: T.Object3D; q: T.Quaternion; p: T.Vector3 }[] = [];  state: State = 'idle'; yaw = 0; heard = new T.Vector3(); private t = 0; private anim: Player; private bones = new Map<string, T.Bone>(); private skinned: T.SkinnedMesh[] = []; private vel = 0; private way: P2[] = []; private retry = 0; private move = 0; private wind = .55; private len = 1; private swung = false; private struckYou = false; private hurt = 9; private doll: Ragdoll | null = null; private fell = false; private was = new Map<string, T.Vector3>(); private lastDt = .016; private flinch = { x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0 }; private slide = new T.Vector3(); private body: R.Collider; private legs: R.KinematicCharacterController; private kick: R.RigidBody;
  constructor(g: GLTF, private level: Level, private sound: Sound, at: number[], yaw: number, public kind: Kind, private facts: Facts) {
    this.K = KINDS[kind]; this.health = this.K.health; this.root.rotation.order = 'YXZ'; this.root.scale.setScalar(this.K.size);
    const { steps, lunge } = movesOf(g); this.lunge = lunge;
    const m = clone(g.scene); m.traverse((o: any) => { if (o.isBone) this.bones.set(o.name, o); if (o.isSkinnedMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; this.skinned.push(o); } }); this.root.add(m); this.anim = new Player(m, steps); this.root.position.set(at[0], 0, at[1]); this.yaw = yaw; level.root.add(this.root);
    const W = level.phys.world; this.solid(); this.legs = W.createCharacterController(.015); 
    this.enter('idle'); this.anim.update(Math.random()); this.face();
  }
  /** The body others bump into, and shins that shove loose things aside instead of being stopped by them. */
  private solid() { const W = this.level.phys.world, p = this.pos; this.body = W.createCollider(R.ColliderDesc.capsule(this.K.half, .26).setTranslation(p.x, this.mid, p.z).setCollisionGroups(GROUP.walker)); this.kick = W.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(p.x, .4, p.z)); W.createCollider(R.ColliderDesc.capsule(this.K.half > .3 ? .2 : .05, .17).setMass(20).setCollisionGroups((8 << 16) | 2), this.kick); }
  private get mid() { return this.K.half + .28; }
  private bone = (n: string) => this.bones.get(n)!; chest = () => this.bone('spine_04').getWorldPosition(new T.Vector3()); get pos() { return this.root.position; } get alive() { return this.health > 0; }
  /** Comes for you from now on. */
  wake(you: T.Vector3) { this.asleep = false; this.heard.copy(you); if (this.alive) this.enter('hunt'); }
  /** Down: not dead for good. */ get down() { return !!this.doll && this.kind === 'pa'; }
  onSpeak: (text: string, seconds: number) => void = () => {};
  /** Out of its own mouth, wherever that goes while it talks. */
  speak(name: string, text: string, volume = 1) { this.sound.play(name, this.mouth, volume, { follow: true, pitch: 0 }); if (text) this.onSpeak(text, this.sound.length(name) + .6); }
  hear(at: T.Vector3, radius: number) { if (this.asleep && this.alive && radius > 30 && flat(at, this.pos) < radius) this.asleep = false; if (!this.alive || this.asleep || (this.kind === 'mimic' && !this.shown) || !['idle', 'search', 'hunt'].includes(this.state)) return; const d = flat(at, this.pos); if (d > radius) return; this.since = 0; this.heard.copy(at); this.enter(d < radius * .6 ? 'hunt' : 'search'); }
  private go() { this.way = this.level.nav.path(this.pos, this.heard) ?? []; this.retry = .35; }
  private enter(s: State) {
    const same = s === this.state && s !== 'idle'; this.state = s; this.t = 0; if (!same) this.swung = this.struckYou = false; let clip = '', loop = true, fade = .35;
    if (s === 'idle') { clip = this.K.idle; this.way = []; } else if (s === 'search') { clip = this.K.walk; this.go(); } else if (s === 'hunt' || s === 'retreat') { clip = this.K.run; this.go(); } else if (s === 'windup') { clip = this.K.walk; } else if (s === 'leap') { clip = 'Leap_A'; fade = .12; } else if (s === 'attack') { this.move ^= 1; clip = this.move ? 'Attack_D' : 'Attack_B'; this.wind = this.facts[clip]?.hit ?? .7; loop = false; fade = .18; } else if (s === 'stagger' && this.kind === 'crawler') { this.len = .5; } else if (s === 'stagger') { clip = pick(['Taking_Damage_D', 'Taking_Damage_E', 'Taking_Damage_A']); loop = false; fade = .06; }
    if (clip && !same && (this.anim.top?.clip.name !== clip || !loop)) this.len = this.anim.play(clip, fade, loop);
  }
  private face() { this.root.rotation.y = (90 - this.yaw) * DEG; }
  private step(v: T.Vector3, dt: number) { const b = this.pos.clone(); this.legs.computeColliderMovement(this.body, { x: v.x * dt, y: 0, z: v.z * dt }, undefined, GROUP.walker, (c) => c !== this.body); const m = this.legs.computedMovement(); this.pos.x += m.x; this.pos.z += m.z; this.body.setTranslation({ x: this.pos.x, y: this.mid, z: this.pos.z }); this.kick.setNextKinematicTranslation({ x: this.pos.x, y: .4, z: this.pos.z }); return flat(b, this.pos) / Math.max(dt, .001); }
  tick(dt: number, game: Game) {
    this.t += dt; this.hurt += dt; this.since += dt; if (this.doll) { this.doll.pose(); this.land(); this.carry(dt); if (this.kind !== 'pa' || this.t < this.downFor) return; this.getUp(); }
    if (this.facing) { this.loom(dt); return; }
    const you = game.hunter, d = you.health > 0 ? flat(you.pos, this.pos) : 1e9, run = this.state === 'hunt' || this.state === 'retreat', K = this.K; let v = new T.Vector3(), aim = this.yaw, turn = 220; const toYou = () => yawOf({ x: you.pos.x - this.pos.x, z: you.pos.z - this.pos.z }); this.bone('head').getWorldPosition(this.mouth);
    if (this.kind === 'mimic' && !this.shown) { if (d < 1e8) { aim = toYou(); turn = 50; } if (d < 1.9 && this.sees(you.eye)) { this.shown = true; this.heard.copy(you.pos); this.enter('attack'); } }
    else if (this.state === 'idle' && K.hound && !this.asleep && d < 1e8 && this.t > 2.2) { const r = Math.min(5, d * .45); this.heard.set(you.pos.x + (Math.random() * 2 - 1) * r, 0, you.pos.z + (Math.random() * 2 - 1) * r); this.enter('search'); }
    if (this.kind === 'pa' && d < 13 && (run || this.state === 'search') && (this.talk -= dt) < 0) { this.talk = 13 + Math.random() * 8; const [n, t] = pick([['paHear', 'I hear you standing there.'], ['paHeart', "Shh. Listen. That's your heart."], ['voiceComing', "I'm coming."]]); this.speak(n, t); }
    if (this.kind === 'crawler' && (this.state === 'search' || this.state === 'hunt') && d < 4.2 && (d < 2.4 || this.since < 1.6) && this.sees(you.eye)) { this.enter('windup'); this.wind = .5 + Math.random() * .4 + this.patience; }
    if (this.state === 'windup') { aim = toYou(); if (this.t > this.wind) { this.enter('leap'); this.sound.play('rush', this.mouth, 1, { follow: true }); } }
    else if (this.state === 'leap') { aim = toYou(); turn = 420; this.vel = Math.min(5.6, Math.max(2.2, this.vel) + dt * 7); v = heading(this.yaw).multiplyScalar(d > .7 ? this.vel : 0); if (d < K.reach) { you.struck(K.bite, this.pos, this.kind); this.sound.play('palm', this.mouth, 1); this.flee(you.pos); } else if (this.t > 2.1) { this.heard.copy(you.pos); this.enter('hunt'); } }
    if (this.state === 'rise') { if (this.t > 1.9) { this.heard.copy(you.pos); this.enter('hunt'); } }
    if (this.state === 'search' || run) {
      if (this.state !== 'retreat' && this.kind !== 'crawler' && d < K.reach && this.sees(you.eye)) { this.enter('attack'); if (this.kind === 'pa' && this.talk < 11) { this.talk = 13; this.speak('voiceFound', 'Found you.'); } } else if (this.state === 'retreat' && this.t > 3.2) { this.heard.copy(you.pos); this.enter('hunt'); } else if (flat(this.pos, this.heard) < .7 || this.t > 14) this.enter('idle'); else { if ((this.retry -= dt) <= 0) this.go(); while (this.way.length > 1 && flat(this.pos, this.way[0]) < .25) this.way.shift(); const to = this.way[0]; if (to && flat(this.pos, to) > .08) { aim = yawOf({ x: to.x - this.pos.x, z: to.z - this.pos.z }); const off = Math.abs(turnTo(this.yaw, aim)); this.vel = chase(this.vel, (this.state === 'retreat' ? 2.6 : run ? K.fast : K.slow) * clamp(1.3 - off / 90, .12, 1), 4, dt); v = heading(this.yaw).multiplyScalar(this.vel); } else this.vel = chase(this.vel, 0, 7, dt); }
    } else if (this.state !== 'leap') this.vel = chase(this.vel, 0, 9, dt);
    if (this.state === 'attack') {
      aim = toYou(); turn = this.struckYou ? 60 : 340; const l = this.anim.top, k = this.lunge.get(l?.clip.name ?? ''); if (k && l && d > .75) v = heading(this.yaw).multiplyScalar(clamp((this.along(k, l.time + dt) - this.along(k, l.time)) / Math.max(dt, .001), 0, 3));
      if (!this.swung && this.t > this.wind - .16) { this.swung = true; this.sound.play('swing', this.bone('hand_r').getWorldPosition(new T.Vector3()), .7); } if (!this.struckYou && this.t > this.wind) { this.struckYou = true; if (d < K.reach * 1.25) { you.struck(K.bite, this.pos, this.kind); if (you.health <= 0 && this.kind === 'pa') this.speak('voiceTooSlow', 'Too slow.'); } } if (this.t > this.len - .3) { this.heard.copy(you.pos); this.enter(you.health > 0 ? 'hunt' : 'idle'); }
    } else if (this.state === 'stagger' && this.t > this.len - .1) { this.heard.copy(you.pos); this.enter('hunt'); }
    const off = turnTo(this.yaw, aim); this.yaw += clamp(off * Math.min(1, dt * 9), -turn * dt, turn * dt); this.face(); v.add(this.slide); this.slide.multiplyScalar(Math.exp(-7 * dt)); const real = this.step(v, dt), top = this.anim.top, name = top?.clip.name ?? '', fact = this.facts[name];
    if (top && fact?.feet) top.rate = clamp(real / fact.speed! / K.size, .15, this.kind === 'pa' ? 2.1 : 1.7); // the clip runs at the body's real speed, so planted feet stay planted
    if (this.kind === 'crawler') this.crawl(real, dt); this.pos.y = this.floor + this.hop;
    for (const [n, b] of this.bones) { if (!this.was.has(n)) this.was.set(n, new T.Vector3()); if (/^(pelvis|spine_02|spine_05|head|(upperarm|lowerarm|hand|thigh|calf|foot)_[lr])$/.test(n)) b.getWorldPosition(this.was.get(n)!); } this.lastDt = dt;
    this.reachLeft = d; this.anim.update(dt); if (top && fact?.feet) fact.lands!.forEach((k, i) => { if (!this.anim.passed(k)) return; const at = this.bone('foot_' + fact.feet![i]).getWorldPosition(new T.Vector3()).setY(this.floor + .03), hard = name === 'Run_A' || this.kind === 'pa' ? 1 : .75; this.sound.play('boot', at, hard); if (this.level.puddle(at)) this.sound.play('splash', at, hard * .8); if (this.kind === 'pa' && fact.feet![i] === 'l') this.sound.play('drag', this.bone('hand_r').getWorldPosition(new T.Vector3()).setY(.03), .8); });
    // Upright enough to look at you while it runs, and the body gives where it is shot.
    if (this.kind === 'mimic') { this.gaze = chase(this.gaze, !this.shown && d < 3.4 ? 1 : 0, 2.2, dt); /* its face comes up as you get close */ this.stare(you.eye.clone().sub(this.mouth)); }
    if (this.from.length) this.blend();
    const f = this.flinch; for (const k of ['x', 'y', 'z'] as const) { const s = ('v' + k) as 'vx'; f[s] += (-f[k] * 210 - f[s] * 17) * dt; f[k] += f[s] * dt; } if (Math.abs(f.x) + Math.abs(f.y) + Math.abs(f.z) > .002) for (const [n, w] of [['spine_02', .35], ['spine_04', .4], ['neck_01', .5]] as const) { const b = this.bone(n); b.updateWorldMatrix(true, false); const pq = b.parent!.getWorldQuaternion(new T.Quaternion()), q = new T.Quaternion().setFromEuler(new T.Euler(f.x * w, f.y * w, f.z * w)); b.quaternion.premultiply(pq.clone().invert().multiply(q).multiply(pq)); }
    this.carry(dt);
  }
  private sees(eye: T.Vector3) { return this.level.phys.clear(this.pos.clone().setY(Math.max(.5, this.mouth.y)), eye.clone()); }
  /** On its hands: a slap of a palm for every length it drags itself, and the whole body off the floor when it jumps. */
  private crawl(real: number, dt: number) { const top = this.anim.top!, jump = this.state === 'leap'; if (/Crawl/.test(top.clip.name)) top.rate = this.state === 'windup' ? .05 : clamp(real / this.facts[top.clip.name].speed!, .1, jump ? 6 : 3.6); this.trod += real * dt; const len = jump ? .7 : real > 1.1 ? .46 : .38; if (this.trod > len) { this.trod = 0; this.hand ^= 1; this.sound.play('palm', this.bone(this.hand ? 'hand_l' : 'hand_r').getWorldPosition(new T.Vector3()).setY(.03), real > 1.1 ? .95 : .7); } const near = jump ? clamp(1 - (this.reachLeft - .8) / 1.6) : 0; this.hop = chase(this.hop, near * .55, jump ? 12 : 9, dt); this.root.rotation.x = chase(this.root.rotation.x, -near * .75, jump ? 12 : 9, dt); }
  private reachLeft = 9;
  /** Off to somewhere it can get to that is away from you. */
  private flee(you: T.Vector3) { let far = -1; for (let i = 0; i < 16; i++) { const a = i * .785, r = i < 8 ? 3.5 : 6, q = { x: this.pos.x + Math.cos(a) * r, z: this.pos.z + Math.sin(a) * r }; if (!this.level.nav.open(q)) continue; const d = flat(q, you); if (d > far) { far = d; this.heard.set(q.x, 0, q.z); } } this.enter('retreat'); }
  /** What he drags behind him, and lifts when he swings. */
  private carry(dt: number, first = false) {
    const o = this.tool; if (!o) return; const h = this.bone('hand_r').getWorldPosition(new T.Vector3()), e = this.bone('lowerarm_r').getWorldPosition(new T.Vector3()), f = heading(this.yaw), dir = new T.Vector3(); if (this.doll) dir.set(f.z, -clamp((h.y - .04) / 1.1), -f.x); else if (this.state === 'attack') dir.copy(h).sub(e).normalize().addScaledVector(f, .35); else { const L = 1.12, y = Math.min(h.y - this.floor - .02, L * .98), s = Math.sqrt(L * L - y * y); dir.set(-f.x * s - f.z * .12, -y, -f.z * s + f.x * .12); }
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, -1, 0), dir.normalize()); if (first) this.grip.copy(q); else this.grip.slerp(q, 1 - Math.exp(-11 * dt)); o.quaternion.copy(this.grip); o.position.copy(h); if (this.doll) o.position.y = Math.max(.04, h.y);
  }
  /** Moves while nobody can see it. */ place(x: number, z: number) { this.pos.x = x; this.pos.z = z; this.body.setTranslation({ x, y: this.mid, z }); this.kick.setTranslation({ x, y: .4, z }, true); }
  /** Set to hold its face in front of your eyes, that many metres away, whatever its body has to do for it. */ facing: { eye: T.Vector3; metres: number } | null = null; private gaze = 0;
  /** Turns its face that way, neck first, however its head hangs. */
  private stare(to: T.Vector3) { for (const [n, w] of [['neck_01', .5], ['head', 1]] as const) { const b = this.bone(n); b.updateWorldMatrix(true, false); const pq = b.parent!.getWorldQuaternion(new T.Quaternion()), look = new T.Vector3(0, 0, 1).applyQuaternion(b.getWorldQuaternion(new T.Quaternion())), q = new T.Quaternion().slerp(new T.Quaternion().setFromUnitVectors(look, to.clone().normalize()), this.gaze * w); b.quaternion.premultiply(pq.clone().invert().multiply(q).multiply(pq)); } }
  private loom(dt: number) { const f = this.facing!; this.shown = true; this.gaze = 1; this.anim.update(dt); this.face(); this.root.updateMatrixWorld(true); this.stare(heading(this.yaw)); this.root.updateMatrixWorld(true); const head = this.bone('head').getWorldPosition(new T.Vector3()); this.pos.add(f.eye.clone().addScaledVector(heading(this.yaw), -f.metres).add(new T.Vector3(0, -.06, 0)).sub(head)); this.root.updateMatrixWorld(true); }
  give(o: T.Object3D) { this.tool = o; this.level.root.add(o); this.root.updateMatrixWorld(true); this.carry(0, true); }
  /** Up off the floor from wherever he fell. */
  private getUp() {
    const d = this.doll!, hips = this.bone('pelvis').getWorldPosition(new T.Vector3()), hq = this.bone('pelvis').getWorldQuaternion(new T.Quaternion()), spot = this.level.nav.path(hips, hips)?.[0] ?? hips; d.gone(this.level.phys.world); this.doll = null; this.fell = false; this.health = this.K.health * .85; this.pos.set(spot.x, this.floor, spot.z); this.face(); this.root.updateMatrixWorld(true); const pel = this.bone('pelvis'), up = pel.parent!; pel.position.copy(up.worldToLocal(hips.clone())); pel.quaternion.copy(up.getWorldQuaternion(new T.Quaternion()).invert().multiply(hq));
    this.from = [...this.bones.values()].map((b) => ({ b, q: b.quaternion.clone(), p: b.position.clone() })); this.solid(); this.state = 'rise'; this.t = 0; this.len = this.anim.play('Burst_A', 0, false, -.55); this.anim.seek(this.len - .01); this.talk = 13; this.sound.play('drag', hips, 1); this.speak('paDown', "You can't put me down.");
  }
  private blend() { const w = 1 - ease(this.t / 1.1); if (w <= 0) { this.from = []; return; } for (const { b, q, p } of this.from) { b.quaternion.slerp(q, w); if (b.name === 'pelvis') b.position.lerp(p, w); } }
  private along(k: T.KeyframeTrack, t: number) { const i = (k as any).i ??= (k as any).createInterpolant(); return i.evaluate(t)[2] as number; }
  /** Heard when the body meets the floor, not when it dies. */
  private land() { const d = this.doll!; if (!this.fell && d.age > .15 && d.hips.y < .3 && d.speed < 1.6) { this.fell = true; const p = new T.Vector3().copy(d.hips as any); this.sound.play('bodyFall', p, 1); setTimeout(() => this.onFall(p), 900); } } onFall: (at: T.Vector3) => void = () => {};
  private static a = new T.Vector3(); private static b = new T.Vector3(); private static c = new T.Vector3();
  /** Where a line meets the skin or the clothes, as they are posed this instant. */
  shot(from: T.Vector3, dir: T.Vector3, max: number): Hit | null {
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
  gone() { const W = this.level.phys.world; if (this.doll) this.doll.gone(W); else { W.removeCollider(this.body, false); W.removeRigidBody(this.kick); } W.removeCharacterController(this.legs); this.doll = null; this.health = 0; this.root.removeFromParent(); this.tool?.removeFromParent(); this.root.traverse((o: any) => { if (o.isSkinnedMesh) o.skeleton.dispose(); }); }
  get noisy() { return ease(this.vel); }
}
