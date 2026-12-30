/** His hands at work: whatever he touches, a hand goes there, takes hold, moves with it and lets go. They live in the world, so a door frame can hide them and the light falls on them. */
import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import type { View } from '../engine/view';
import type { Hunter } from './hunter';
import type { Act, Flame, Held, Hands, Hold } from './hands';
import { BEND, type Spot } from './limbs';
import { GRIP, type Revolver } from './revolver';
import { gash, palmed, worn } from './skin';
import type { Coat } from './coat';
import type { jar } from './irons';
import { READY, Stroke } from './stroke';
import { chase, clamp, DEG, ease, lerp } from '../engine/maths';
import { type Loose } from '../engine/physics';
import type { Enemy } from './enemy';
import { Hand } from './father/hand';
import { V, fist, SEAT, type Where } from './father/math';
import * as lights from './father/lights';
import * as combat from './father/combat';
import * as tools from './father/tools';
import * as interact from './father/interact';
export { Hand };

export class Father implements Hands {
  root: T.Object3D;
  left: Hand;
  right: Hand;
  at = V();
  pulse: { f: (dt: number) => boolean; done: () => void } [] = [];
  n = 0;
  doing = false;
  carried: T.Object3D | null = null;
  using: T.Object3D[] = [];
  undo: (() => void) | null = null;
  /** He has had hold of her since he last reached for her. */ hooked = false;
  /** A jar of water in his right hand, and how he holds it: round its waist, thumb and fingers on either side, always upright. */ cup: ReturnType<typeof jar> | null = null;
  waist = V();
  /** @internal */ level2!: (x: number, y: number, z: number) => Where;
  litter: T.Object3D[] = [];
  /** Something heard from where a hand is. */ /** Nothing his hands do is heard. */ quiet = false;
  /** The revolver in his right hand. */ gun: Revolver | null = null;
  pulling = -1;
  wantPull = false;
  up = 0;
  two = 0;
  /** @internal */ point!: Where;
  seat = V();
  look = 0;
  shiver = 0;
  time = 0;
  /** @internal */ under!: Where;
  /** @internal */ hip!: Where;
  /** The lug wrench, once it is in his hand. */ iron: T.Object3D | null = null;
  /** How far up the bar he holds it: by its neck when it comes off the belt. */ neck = 0;
  /** @internal */ loop!: Where;
  /** How his arm goes with his steps while there is a bar in his hand: s back and forth, w walking, run running, k less while he hits with it. */ stride = { s: 0, w: 0, run: 0, k: 1 };
  rod = new Stroke(READY);
  held1: Where | null = null;
  /** What he is hitting with right now. */ blow: { s: Stroke; at: number; from: number; told: boolean; harm: number; far: number; push: T.Vector3; hit: Parameters<NonNullable<Hands['strike']>>[0]; hold: number; next: (() => void) | null; heavy: boolean; shove?: boolean } | null = null;
  turn1 = 0;
  fists: { l: Stroke; r: Stroke } | null = null;
  /** Seconds his fists stay up. */ brave = 0;
  guards = new Map<Hand, Where>();
  last2 = -9;
  /** The backpack while he has it in front of him. k: 0 behind his left side, 1 before him. */ pack: { g: T.Object3D; k: number; n: number; two: boolean } | null = null;
  before = 0;
  fell = false;
  /** A stone, up by his ear. */ stone: { o: T.Object3D; id: string; done: (thrown: boolean) => void; away: boolean } | null = null;
  flying: { l: Loose; from: T.Vector3; age: number } [] = [];
  /** His free hand comes round a candle flame when he walks fast enough to blow it out. */ guard = 0;
  walked = 0;
  gust = 0;
  picking: { pin: number; of: number; lift: number; gives: boolean } | null = null;
  /** One pull at a bolt that has rusted in. Between two pulls his hands stay where they are, for a while. */ rust: { at: T.Object3D; n: number; idle: number; R: Where; L: Where } | null = null;
  /** The lighter, burning on its own foot where he stood it, so that he has both hands. */ stood: { l: NonNullable<Father['lit']>; at: T.Vector3 } | null = null;
  stoodIn: Spot | null = null;
  /** Something in the room that a job of his moves, after his hands. */ loose1: ((dt: number) => void) | null = null;
  slip1: { p: T.Vector3; q: T.Quaternion; k: number } | null = null;
  /** The bolt cutters, while he has them. s: where they are, seen from his eyes; k: 0 open, 1 shut. */ cut: { o: T.Object3D; k: number; p: T.Vector3; q: T.Quaternion; to: () => Spot; f: number; T: number; l: Where; r: Where; two: boolean } | null = null;
  /** @internal */ across!: () => Spot;
  /** Where the last thing he took hold of was, and with which hand. */ from1: { at: T.Object3D; h: Hand } | null = null;
  /** A paper he holds up. over: which side is up, in half turns; to: the place it came from. */ leaf: { o: T.Group; sheet: T.Object3D; size: [number, number]; p: T.Vector3; q: T.Quaternion; k: number; T: number; to: () => Spot; over: number; sides: number; both: boolean; h: Hand; home: Spot } | null = null;
  /** @internal */ held2!: () => Spot;
  coat: Coat | null = null;
  beam = 0;
  /** Close to something, he draws the flashlight back and down to his side. */ short = 0;
  inHand = false;
  torch: { o: T.Object3D; hand: Hand; glass: T.MeshStandardMaterial[]; up: Where | null } | null = null;
  /** The pocket lamp on his shirt: -1 while there is none. */ chest = -1;
  cap: { o: T.Object3D; glass: T.MeshStandardMaterial[]; hung: boolean } | null = null;
  /** The lighter is on its own: nobody holds it upright. */ loose = false;
  /** Tools that go where the hands go. */ follow: (() => void) | null = null;
  /** The light he holds: what it is, in which hand, and its flame. */ lit: { kind: Flame['kind']; hand: Hand; o: T.Object3D; flame: T.Mesh; wick: T.Vector3; on: number; want: number; at: T.Vector3 } | null = null;
  burn = 0;
  /** The kerosene lamp hangs by its wire from his fist and swings as a weight does. */ hang = { x: 0, z: 0, vx: 0, vz: 0, was: V(), v: V(), yaw: 0, fresh: true, tall: .34, warm: [] as T.MeshStandardMaterial[] };
  tin: T.Object3D | null = null;
  /** @internal */ carried1!: (h: Hand) => Where;
  /** @internal */ side1!: (h: Hand) => Where;
  /** The very lighter that lies in the house: what he takes is what he then holds. Its lid turns on its own hinge. */
  zip: T.Object3D | null = null;
  /** While he is taking out a light or putting it away. */ lighting: Promise<void> | null = null;
  spare: Father['lit'] = null;
  pump = 0;
  /** How long he has been walking along, 0 to 1: he lets his arms hang. */ easy = 0;
  /** The lamp on his chest is right behind his own arms and over his knees: up there they would throw a black patch over whatever he does with them. Only other lights get a shadow from him. The same goes for a flame in his other hand. */ dark = true;
  skins: T.Mesh[] | null = null;

  constructor(g: any, public view: View, public hunter: Hunter, /** What he is treating himself with, until something stops him. */ public treating: () => string, public load: (file: string) => Promise<GLTF>, /** A round leaves the barrel. */ public bang: () => void) {
    const s = this.root = clone(g.scene); const drop: T.Object3D[] = []; s.traverse((o: any) => { if (o.isMesh && !/_(L|R)$/.test(o.name)) drop.push(o); }); for (const o of drop) o.removeFromParent(); s.position.set(0, 0, 0); s.rotation.set(0, 0, 0); s.traverse((o: any) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = o.receiveShadow = true; } }); s.updateMatrixWorld(true);
    this.left = new Hand(s, -1, view); this.right = new Hand(s, 1, view); view.world.add(s);
    { const L = this.left.limb; L.bend(BEND.open); s.updateMatrixWorld(true); const w = L.spot(), back = w.q.clone().invert(), c = L.mark('palm'); s.traverse((o: any) => { if (o.isSkinnedMesh && (o.material as T.Material).name === 'Skin') { o.skeleton.update(); palmed(o, o.name.endsWith('_L') ? (p) => p.sub(w.p).applyQuaternion(back).sub(c) : () => null); } }); }
      this.level2 = interact.makeLevel2.call(this); this.point = combat.makePoint.call(this); this.under = combat.makeUnder.call(this); this.hip = combat.makeHip.call(this); this.loop = combat.makeLoop.call(this); this.across = tools.makeAcross.call(this); this.held2 = tools.makeHeld2.call(this); this.carried1 = lights.makeCarried1.call(this); this.side1 = lights.makeSide1.call(this);
  }

  get busy() { return this.doing; }

  /** The free hand, the one that acts. */ get free() { return this.cut ? this.left : this.torch && !this.inHand ? this.right : this.lit ? (this.lit.hand === this.left ? this.right : this.left) : this.hunter.armed ? this.left : this.right; }

  get gash() { return gash.value; }

  set gash(k: number) { gash.value = k; }

  reset() { for (const o of this.litter) o.removeFromParent(); this.litter = []; this.unpack(); this.cup?.o.removeFromParent(); this.cup = null; this.douse(); this.lighting = null; this.loose = this.inHand = false; this.beam = 0; this.torch?.o.removeFromParent(); this.torch = null; this.cap?.o.removeFromParent(); this.cap = null; this.chest = -1; this.hunter.holds = false; gash.value = 0; this.coat?.mesh.removeFromParent(); this.coat = null; this.gun?.root.removeFromParent(); this.gun = null; this.iron?.removeFromParent(); this.iron = null; this.blow = this.fists = this.slip1 = null; this.loose1 = null; this.leaf?.o.removeFromParent(); this.leaf = null; this.cut?.o.removeFromParent(); this.cut = null; this.brave = 0; this.hunter.drawn = false; this.hunter.inFist = false; this.pulling = -1; this.wantPull = false; this.shiver = this.look = this.guard = this.walked = this.gust = 0; this.picking = this.follow = null; this.stone?.done(false); this.stone = null; this.flying = []; this.undo?.(); this.undo = null; worn.Wrap.value = worn.Strip.value = 0; this.clear(); this.n++; this.doing = false; this.pulse = []; this.left.stop(); this.right.stop(); this.drop(); this.hunter.put = 0; this.hunter.tending = this.hunter.close = false; this.hunter.guide = null; }

  drop() { this.carried?.removeFromParent(); this.carried = null; }

  /** Runs every frame until it says true. */ each(f: (dt: number) => boolean) { return new Promise<void>((done) => { this.pulse.push({ f, done }); }); }

  /** Is there water in his hand? */ get jarred() { return !!this.cup; }

  hear(n: string, h: Hand, v = .7) { if (!this.quiet) this.hunter.play(n, h.now.p, v); }

  clear() { for (const o of this.using) o.removeFromParent(); this.using = []; }

  /** Seconds that pass, told as they go from 0 to 1. False once something stopped him. */
  async over(seconds: number, f: (k: number) => void = () => {}) { let t = 0, on = true; const n = this.n; await this.each((dt) => { t += dt; if (n !== this.n || !this.treating()) { on = false; return true; } f(clamp(t / seconds)); return t >= seconds; }); return on; }

  /** The gun as it sits in the hand: pointing along the fingers, its top towards the thumb. */ static SEAT = SEAT;

  get held() { return this.gun ? this.gun.world(GRIP) : null; }

  async wait(s: number, n: number, f: (k: number) => void = () => {}) { let t = 0; await this.each((dt) => { t += dt; f(clamp(t / s)); return t >= s || n !== this.n; }); return n === this.n; }

  /** Something in his right fist, or on its way there. */ get full() { return !!this.gun || !!this.iron; }

  /** He looked down at himself: his eyes come back up to where they were, unless you are already looking somewhere else. */
  lookUp(to: number) { const H = this.hunter; let last = H.pitch, k = 0; void this.each((dt) => { if (H.guide || H.held || Math.abs(H.pitch - last) > .02) return true; k = Math.min(1, k + dt * 2.6); last = H.pitch = chase(H.pitch, to, 7.5 * k, dt); return Math.abs(last - to) < .3; }); }

  /** Waits for something, unless he is told to do something else. */ async each2(f: () => boolean, n: number) { await this.each(() => f() || n !== this.n); return n === this.n; }

  get holding() { return !!this.stone; }

  get carrying() { return !!this.cut; }

  /** Everything of his arms that is in the place: they, and the flame he holds. */ get parts(): T.Object3D[] { return this.lit?.flame ? [this.root, this.lit.flame] : [this.root]; }

  /** Down to it, as far as his knees and back allow. */
  async stoop(at: T.Vector3, n: number, near = 1) { const H = this.hunter; let late = 0; H.guide = at.clone(); await this.each((dt) => (late += dt) > .9 || H.eye.distanceTo(at) < near || n !== this.n); return n === this.n; }

  /** A bar lying along d with this point of it in his fist, thumb the same way, knuckles towards k. */ round(h: Hand, at: () => T.Vector3, d: () => T.Vector3, k: () => T.Vector3, free = 30): Where { const was = h.bent; h.limb.bend(BEND.bar); const m = h.limb.mark('wrap'); h.limb.bend(was); return () => { const q = fist(d(), k(), h.side); return { p: at().sub(m.clone().applyQuaternion(q)), q, give: { at: m, frame: q, turn: [free * 1.5, free, free] } }; }; }

  get light(): Flame | null { /* the lighter lights the room until the candle has caught */ const l = this.spare && this.lit && this.spare.on > this.lit.on ? this.spare : this.lit; return l && l.on > .02 ? { kind: l.kind, at: l.at, strength: l.on * (.94 + .06 * Math.sin(this.burn * 11) * Math.sin(this.burn * 6.3 + 1)) } : null; }

  /** His empty hands: loose and a little up while he stands, swinging against his legs, pumping when he runs, on the floor when he crawls. */
  loosen(dt: number) {
    const H = this.hunter, G = H.gait, want = H.weapon === 'shotgun' || H.health <= 0 || (H.held && H.rise < -.2) || H.bodiless ? 0 : 1, v = clamp(G.v / 1.5), run = clamp((G.v - 1.8) / .9), low = clamp(H.sunk), crawl = clamp(H.sunk - 1); this.easy = chase(this.easy, v * (1 - run) * (1 - low), 1.6, dt); this.pump = chase(this.pump, G.v > .12 && !H.hop ? 1 : 0, 6, dt);
    for (const h of [this.left, this.right]) {
      h.bare = clamp(h.bare + (want ? dt / .5 : -dt / .25)); const s = Math.cos(G.phase * Math.PI + (h.side > 0 ? .35 : Math.PI + .35)) * this.pump, still = Math.sin(this.time * 1.45 + h.side) * .003, w = v * (1 - run); if (h.side > 0) { const q = this.stride; q.s = s; q.w = w; q.run = chase(q.run, run, 5, dt); q.k = chase(q.k, this.rod.busy || this.blow ? 0 : 1, this.rod.busy ? 14 : 5, dt); }
      /* walking, his arms only drift a little, low and loose; the longer he walks the more he lets them hang */ const to = V(.248 - .012 * s * w, -.284 + still + .03 * low - .05 * this.easy + .016 * s * w, -.285 - .07 * s * w - .03 * low), turn = V(-12 + 9 * s * w, 30 + 26 * this.easy, 6);
      if (run) { /* running, each arm swings from its shoulder with a bent elbow, so his hands come forward and up from below, one after the other, and go back out of sight */ const a = (-3 + 25 * s) * DEG, b = a + (84 + 13 * s) * DEG; to.lerp(V(.225 - .05 * clamp(s), -.135 - .285 * Math.cos(a) - .30 * Math.cos(b), .035 - .285 * Math.sin(a) - .30 * Math.sin(b)), run); turn.lerp(V(b / DEG - 82, 74, 16 + 10 * clamp(s)), run); } to.y += .10 * clamp(H.hop / .25);
      { /* he looks down at himself: his arms hang, they don't reach out over the floor */ const down = ease(clamp((-H.pitch - 26) / 30)) * (1 - run) * (1 - low); if (down) { to.lerp(V(.235, -.50 + still, -.13 - .05 * s * w), down); turn.lerp(V(-34, 62, 6), down); } }
      if (crawl) { /* flat on the floor, one after the other */ const c = ((G.phase + (h.side > 0 ? 0 : 1)) / 2 % 1 + 1) % 1, on = c < .6, z = on ? lerp(-.40, -.20, c / .6) : lerp(-.20, -.40, ease((c - .6) / .4)), y = on ? 0 : .05 * Math.sin(Math.PI * (c - .6) / .4); to.lerp(V(.17, -H.tall + .035 + y * this.pump, lerp(-.33, z, this.pump)), crawl); turn.lerp(V(4, 0, 8), crawl); }
      const k = 1 - Math.exp(-14 * dt); h.free.lerp(to, k); h.turns.lerp(turn, k); if (h.idle && h.bare > .002) { const shape = crawl > .5 ? 'flat' : run > .5 ? 'jog' : 'rest'; if (h.how !== shape) { h.how = shape; h.shape(shape, .3); } } else h.how = '';
    }
  }

  shade() { const H = this.hunter, on = H.lamp.intensity < .01 && !this.lit; if (on === this.dark && this.skins) return; this.dark = on; if (!this.skins) { this.skins = []; this.root.traverse((o: any) => { if (o.isSkinnedMesh) this.skins!.push(o); }); } for (const m of this.skins) m.castShadow = on; H.shades = on; }

  tick(dt: number) { this.shade(); this.hold3(); this.loosen(dt); this.fight(dt); this.bear(dt); for (const p of [...this.pulse]) if (p.f(dt)) { this.pulse.splice(this.pulse.indexOf(p), 1); p.done(); } const sway = this.hunter.swing; this.root.updateMatrixWorld(true); { this.left.around = this.right.around ??= () => this.hunter.level; const L = this.hunter.level, shoot = L.shoot.bind(L); for (const h of [this.left, this.right]) h.yield(dt, h === this.right && this.full || this.lit?.kind === 'lamp' && h === this.lit.hand ? .3 : .2, shoot); } this.left.tick(dt, sway); this.right.tick(dt, sway); this.flames(dt); this.brim(); this.carryLamp(dt); this.chestLamp(); this.time += dt; this.shoot(dt); this.shelter(dt); this.follow?.(); this.loose1?.(dt); if (this.flying.length) this.fly(dt); }

  act(a: Act) { return interact.act.call(this, a); }
  drag(her: Parameters<NonNullable<Hands['drag']>>[0], until: () => boolean, toward?: () => { x: number; z: number } | null) : Promise<boolean> { return interact.drag.call(this, her, until, toward); }
  drag1(her: Parameters<NonNullable<Hands['drag']>>[0], until: () => boolean, toward?: () => { x: number; z: number } | null) : Promise<boolean> { return interact.drag1.call(this, her, until, toward); }
  dragLow(her: Parameters<NonNullable<Hands['drag']>>[0], until: () => boolean, toward?: () => { x: number; z: number } | null) : Promise<boolean> { return interact.dragLow.call(this, her, until, toward); }
  layDown(at: T.Vector3, until: () => boolean, down?: (gun: T.Object3D) => void) : Promise<boolean> { return combat.layDown.call(this, at, until, down); }
  lift1(h: Hand) : Where { return combat.lift1.call(this, h); }
  shift(at: T.Object3D, far: number, moved: (by: number) => void, half = .24, ledge?: T.Object3D, tops?: [Hold, Hold], stop?: () => boolean) : Promise<boolean> { return interact.shift.call(this, at, far, moved, half, ledge, tops, stop); }
  heave(him: { bone(n: string): T.Object3D }, gone: (way: T.Vector3) => void) : Promise<boolean> { return combat.heave.call(this, him, gone); }
  round2(foot: () => T.Vector3, ahead: () => T.Vector3) : Where { return interact.round2.call(this, foot, ahead); }
  fill(foot: T.Vector3, tap: T.Vector3, held: () => void, water: (on: boolean) => void) : Promise<boolean> { return interact.fill.call(this, foot, tap, held, water); }
  pass(at: T.Vector3, taken: (jar: T.Object3D) => void, /** It is where they can take hold of it. */ there1?: () => void) : Promise<boolean> { return interact.pass.call(this, at, taken, there1); }
  brim() { return interact.brim.call(this); }
  muffle(lips: () => { p: T.Vector3; f: T.Vector3; up: T.Vector3 }) : Held { return interact.muffle.call(this, lips); }
  unwrap(o: { torn?: (i: number) => void; lit: () => void; fell?: (at: T.Vector3) => void }) : Promise<boolean> { return interact.unwrap.call(this, o); }
  treat(id: string) { return tools.treat.call(this, id); }
  away(n: number, lit?: Flame['kind']) { return tools.away.call(this, n, lit); }
  gauze() { return tools.gauze.call(this); }
  ribbon(m: T.Mesh, a: number, roll: T.Object3D) { return tools.ribbon.call(this, m, a, roll); }
  plaster() { return tools.plaster.call(this); }
  pills() { return tools.pills.call(this); }
  mist() { return tools.mist.call(this); }
  holster(n: number, out: boolean) { return combat.holster.call(this, n, out); }
  stow(n: number) { return combat.stow.call(this, n); }
  draw(n: number) { return combat.draw.call(this, n); }
  grip() { return combat.grip.call(this); }
  fist(h: Hand, s: Stroke, bend: string) : Where { return combat.fist.call(this, h, s, bend); }
  grip1() { return combat.grip1.call(this); }
  belted(n: number, out: boolean) { return combat.belted.call(this, n, out); }
  ready1(s: number) { return combat.ready1.call(this, s); }
  heft1(n: number, ready = true) { return combat.heft1.call(this, n, ready); }
  strike(hit: NonNullable<NonNullable<Father['blow']>['hit']>, shove = false) { return combat.strike.call(this, hit, shove); }
  fight(dt: number) { return combat.fight.call(this, dt); }
  arm(what: 'none' | 'revolver' | 'shotgun' | 'wrench', o: { rounds?: number; look?: boolean } = {}) { return combat.arm.call(this, what, o); }
  gird(n: number) { return combat.gird.call(this, n); }
  shoulder(on = false) { return combat.shoulder.call(this, on); }
  hold3() { return tools.hold3.call(this); }
  unpack() { return tools.unpack.call(this); }
  onPack(h: Hand, mark: 'pinch' | 'pads', at: () => T.Vector3, y: T.Vector3, z: T.Vector3) : Where { return tools.onPack.call(this, h, mark, at, y, z); }
  openBag() { return tools.openBag.call(this); }
  onSide(h: Hand) { return tools.onSide.call(this, h); }
  onZip(h: Hand, s: () => number) { return tools.onZip.call(this, h, s); }
  onLid(h: Hand) { return tools.onLid.call(this, h); }
  shutBag() { return tools.shutBag.call(this); }
  useKey(id: string, at: T.Object3D, turned: () => void = () => {}) { return tools.useKey.call(this, id, at, turned); }
  count(n: number) { return combat.count.call(this, n); }
  trigger() { return combat.trigger.call(this); }
  check() { return combat.check.call(this); }
  taken(him: T.Object3D, bone: T.Object3D, at: [number, number, number], reach: number, hold: number, pull: number) { return combat.taken.call(this, him, bone, at, reach, hold, pull); }
  shoot(dt: number) { return combat.shoot.call(this, dt); }
  fire() { return combat.fire.call(this); }
  ready(id: string) { return combat.ready.call(this, id); }
  hurl() { return combat.hurl.call(this); }
  swing(s: NonNullable<Father['stone']>) { return combat.swing.call(this, s); }
  fly(dt: number) { return combat.fly.call(this, dt); }
  knock(at: T.Object3D, times = 3, hit: (i: number) => void = () => {}) { return interact.knock.call(this, at, times, hit); }
  hark(at: T.Object3D, until: () => boolean) : Promise<void> { return interact.hark.call(this, at, until); }
  kick(at: T.Vector3) : Promise<void> { return combat.kick.call(this, at); }
  lend(who: Enemy, o: { until?: () => boolean; met?: () => void } = {}) { return interact.lend.call(this, who, o); }
  rest() : Promise<void> { return interact.rest.call(this); }
  steer(left: T.Object3D, right: T.Object3D) : Promise<void> { return interact.steer.call(this, left, right); }
  shelter(dt: number) { return lights.shelter.call(this, dt); }
  listen(id: string, on: (phone: T.Object3D) => Promise<unknown>, long = .75, loud = false) { return interact.listen.call(this, id, on, long, loud); }
  pick(at: T.Object3D, down: () => boolean, o: { pins?: number; turned?: (k: number) => void } = {}) { return tools.pick.call(this, at, down, o); }
  standing(l: NonNullable<Father['lit']>, at: T.Vector3, over = 0) : Where { return lights.standing.call(this, l, at, over); }
  lay(at: T.Vector3, held: () => void) { return lights.lay.call(this, at, held); }
  lift(at: T.Vector3, held: () => void, what: 'candle' | 'lamp' = 'candle') { return lights.lift.call(this, at, held, what); }
  heft(gun: T.Object3D, right: number, left: number, held: () => void) { return combat.heft.call(this, gun, right, left, held); }
  tool(at: T.Object3D, near: number, ready = false): Promise<{ n: number; p: T.Vector3; q: T.Quaternion; over: () => Promise<void> } | null> { return tools.tool.call(this, at, near, ready); }
  pins(at: T.Object3D, blows: number, on: (i: number) => void) : Promise<boolean> { return tools.pins.call(this, at, blows, on); }
  pry(at: T.Object3D, pulls: number, on: (i: number) => void) { return tools.pry.call(this, at, pulls, on); }
  foot(l: NonNullable<Father['lit']>, at: T.Vector3, over = 0) : Where { return lights.foot.call(this, l, at, over); }
  standLighter(at: T.Vector3, n: number) { return lights.standLighter.call(this, at, n); }
  takeLighter(n: number) { return lights.takeLighter.call(this, n); }
  bolt(at: T.Object3D, move: (k: number) => void, hard = .5, stand?: T.Vector3) : Promise<boolean> { return tools.bolt.call(this, at, move, hard, stand); }
  fetch1(w: T.Object3D) { return tools.fetch1.call(this, w); }
  smash(at: T.Object3D, hit: () => void) { return tools.smash.call(this, at, hit); }
  pane(at: T.Object3D, until: () => boolean) { return tools.pane.call(this, at, until); }
  send(to: () => Spot, s: number) { return tools.send.call(this, to, s); }
  bear(dt: number) { return tools.bear.call(this, dt); }
  handle(h: Hand, y: number) : Where { return tools.handle.call(this, h, y); }
  grasp(thing: T.Object3D | null, what: 'wrench' | 'cutters') { return tools.grasp.call(this, thing, what); }
  snip(at: T.Object3D, done: () => void) { return tools.snip.call(this, at, done); }
  corner(h: Hand) : Where { return tools.corner.call(this, h); }
  sheet1(dt = 0) { return tools.sheet1.call(this, dt); }
  openPaper(id: string) { return tools.openPaper.call(this, id); }
  turnPaper() { return tools.turnPaper.call(this); }
  shutPaper() { return tools.shutPaper.call(this); }
  wrest(at: T.Object3D, held: () => void) { return tools.wrest.call(this, at, held); }
  lamp(hand: Hand, id = 'flashlight') { return lights.lamp.call(this, hand, id); }
  torchUp() : Where { return lights.torchUp.call(this); }
  carryLamp(dt: number) { return lights.carryLamp.call(this, dt); }
  breast() : Spot { return lights.breast.call(this); }
  chestLamp() { return lights.chestLamp.call(this); }
  clip(first: boolean, now: () => void) { return lights.clip.call(this, first, now); }
  uncap(c: { o: T.Object3D }) { return lights.uncap.call(this, c); }
  wake(lying: T.Object3D | null, on: (blow: number) => void) { return lights.wake.call(this, lying, on); }
  wrestle(o: { push: () => number; pull?: () => number; until: () => boolean; kept: () => boolean; begun?: (gun: T.Object3D) => void }) { return combat.wrestle.call(this, o); }
  spill(floor: number, landed: (at: T.Vector3) => void) { return lights.spill.call(this, floor, landed); }
  shell(shell: T.Object3D, held: () => void) { return combat.shell.call(this, shell, held); }
  feel(at: T.Object3D, hot: () => void) { return interact.feel.call(this, at, hot); }
  cover(sill: T.Object3D) { return tools.cover.call(this, sill); }
  brace(top: T.Object3D, until: () => boolean, cut: () => boolean = () => false) { return tools.brace.call(this, top, until, cut); }
  douse() { return lights.douse.call(this); }
  lantern() { return lights.lantern.call(this); }
  hangs(h: Hand, x: number, y: number, z: number, low = 0) : Where { return lights.hangs.call(this, h, x, y, z, low); }
  dangle(l: NonNullable<Father['lit']>, dt: number) { return lights.dangle.call(this, l, dt); }
  stands(h: Hand, at: T.Vector3, over = 0) : Where { return lights.stands.call(this, h, at, over); }
  fetchLamp() { return lights.fetchLamp.call(this); }
  fetchFlames() { return lights.fetchFlames.call(this); }
  take(kind: Flame['kind'], hand: Hand) { return lights.take.call(this, kind, hand); }
  flick(l: NonNullable<Father['lit']>, n: number) { return lights.flick.call(this, l, n); }
  other(n: number) { return lights.other.call(this, n); }
  show(kind: Flame['kind'] | null) { return lights.show.call(this, kind); }
  shown(kind: Flame['kind'] | null) { return lights.shown.call(this, kind); }
  flames(dt: number) { return lights.flames.call(this, dt); }
}
