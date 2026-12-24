/** Things his hands work on in more than one place: a big switch to throw, and a flashlight that has to be hit. */
import * as T from 'three'; import type { Stage } from '../game/stage'; import { clamp, lerp } from '../engine/maths';

/** A main switch on the side of a power box: a steel arm with a red crossbar, up until somebody throws it. at: where it is bolted on. out: +1 or -1, the way along x that the box faces. side: the same along z, for the side it sits on. use() offers it to him, and comes back when it goes over. */
export function lever(s: Stage, at: T.Vector3, out: number, side: number, down = false) {
  const steel = new T.MeshStandardMaterial({ color: 0x6d6a65, metalness: .7, roughness: .5 }), red = new T.MeshStandardMaterial({ color: 0x7c1712, roughness: .55 }), g = new T.Group(), arm = new T.Group(), L = .15, REST = 56, OVER = -48;
  const add = (to: T.Object3D, geo: T.BufferGeometry, m: T.Material, x: number, y: number, z: number, rx = 0) => { const k = new T.Mesh(geo, m); k.position.set(x * out, y, z * side); k.rotation.x = rx; k.castShadow = k.receiveShadow = true; to.add(k); return k; };
  add(g, new T.BoxGeometry(.09, .15, .012), steel, 0, 0, .006); add(g, new T.CylinderGeometry(.021, .021, .034, 20), steel, 0, 0, .024, Math.PI / 2); for (const y of [-.06, .06]) add(g, new T.CylinderGeometry(.006, .006, .006, 6), steel, 0, y, .014, Math.PI / 2);
  add(arm, new T.BoxGeometry(L, .024, .009), steel, L / 2, 0, .034); add(arm, new T.CylinderGeometry(.013, .013, .11, 20), red, L, 0, .078, Math.PI / 2); add(arm, new T.CylinderGeometry(.0155, .0155, .008, 20), red, L, 0, .134, Math.PI / 2); g.add(arm); g.position.copy(at); s.level.root.add(g);
  const turn = (deg: number) => { arm.rotation.z = deg / 57.29578 * out; g.updateMatrixWorld(true); }, tip = (o: T.Object3D) => { o.position.set(L * out, .012, .078 * side); arm.localToWorld(o.position); }; turn(down ? OVER : REST);
  return {
    use: (from: T.Vector3, label: string, reach: number, over: () => void = () => {}) => new Promise<void>((done) => { void s.use(from, label, reach).then(() => {
      const o = new T.Object3D(), way = new T.Vector3(-out, -.25, 0); tip(o); o.lookAt(o.position.clone().sub(way)); let went = false; const gone = () => { if (went) return; went = true; turn(OVER); over(); done(); };
      // stiff at first, then it goes all at once
      void s.game.hands.act({ grip: 'lever', at: o, seconds: .75, move: (k) => { const a = k < .5 ? .12 * k / .5 : .12 + .88 * clamp((k - .5) / .3) ** 2; turn(lerp(REST, OVER, a)); tip(o); if (k > .79) gone(); } }).then(gone);
    }); }),
  };
}

/** A flashlight with a bad contact. blow(1) makes it stutter and die, blow(2) wakes it up for good. */
export function stutter(s: Stage) {
  const light = s.game.light; let works = 0;
  const blow = (n: number) => { if (works >= n) return; works = n; s.sound.play('torchHit', s.you.eye, n > 1 ? .8 : .6); const flick = s.time, on = n > 1 ? [.1, .9, .2, 1, .4, 1, .15, 1] : [.5, 0, .35, .1, .2, 0, 0, 0], long = n > 1 ? 1.4 : .5; light.dim = 0; light.take('flashlight'); void s.each(() => { if (works !== n) return true; const q = s.time - flick; light.dim = q > long ? (n > 1 ? 1 : 0) : on[Math.floor(q / .18) % 8]; return q > long; }); };
  return { blow, works: s.until(() => works > 1) };
}

/** The lug wrench: from the bed of his truck, or from the bench in the barn if he came without. It hangs on his belt, never in the bag. */
export function wrench(s: Stage) {
  const o = s.level.named.get('LugWrench'), has = () => s.marked('wrench') || ['road', 'yard', 'barn'].some((p) => s.had(p, 'wrench')); if (has()) s.you.iron = true;
  if (o) { if (has()) o.visible = false; else { const at = new T.Object3D(); new T.Box3().setFromObject(o).getCenter(at.position); at.up.set(-1, 0, 0); at.lookAt(at.position.clone().add(new T.Vector3(0, 1, 0))); void s.use(at.position, 'Take the lug wrench', 2).then(async () => { const H = s.game.hands; if (H.grasp) { void s.wait(.35).then(() => s.sound.play('clank', at.position, .5)); await H.grasp(o, 'wrench'); } else await H.act({ grip: 'grab', at, seconds: .3, reach: .3, carry: o, move: () => {}, held: () => { s.sound.play('clank', at.position, .5); o.visible = false; } }); s.you.iron = true; s.mark('wrench'); s.found(); }); } }
  return { has };
}
