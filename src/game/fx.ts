/** Fire, smoke, holes, blood and empty shells. */
import * as T from 'three'; import type { Assets } from '../engine/assets'; import type { Level } from './level'; import { GROUP, R } from '../engine/physics'; import { Puffs } from './puffs'; import { lit } from '../engine/baked'; import { clamp, pick, rand } from '../engine/maths';
/** A shell is modelled along z, a cylinder stands along y. */ const LYING = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(0, 0, 1));
const rnd = () => new T.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize();
export class Fx {
  private marks: T.Mesh[] = []; private quad = new T.PlaneGeometry(1, 1); /** air is out in the world; breath and fire belong to the gun and are drawn with it. */ private air: Puffs; private breath: Puffs; private fire: Puffs; near = new T.Group(); private hole: T.MeshStandardMaterial; private wound: T.MeshStandardMaterial; private blood: T.MeshStandardMaterial[]; private hulls: any[] = []; level!: Level; root = new T.Group();
  /** How bright the air is right now: smoke is only seen by the light it catches. */ glow = 0; private dust: T.Points;
  static async make(a: Assets) { const [f, s, h, b1, b2] = await Promise.all(['flame', 'smoke', 'hole', 'blood1', 'blood2'].map((n) => a.tex(`fx/${n}.webp`, n === 'flame'))); const x = new Fx(f, s, h, [b1, b2]); return x; }
  private constructor(f: T.Texture, s: T.Texture, h: T.Texture, b: T.Texture[]) {
    this.air = new Puffs(s, false, 90); this.breath = new Puffs(s, false, 60); this.fire = new Puffs(f, true, 40); this.root.add(this.air.mesh); this.near.add(this.breath.mesh, this.fire.mesh);
    const mark = (t: T.Texture, o: T.MeshStandardMaterialParameters) => new T.MeshStandardMaterial({ alphaMap: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, ...o });
    this.hole = mark(h, { roughness: .95 }); this.hole.customProgramCacheKey = () => 'fx-hole'; this.hole.onBeforeCompile = (k) => { k.fragmentShader = k.fragmentShader.replace('#include <alphamap_fragment>', 'vec3 hm = texture2D(alphaMap, vAlphaMapUv).rgb; diffuseColor.a *= smoothstep(.15, .5, hm.r); diffuseColor.rgb = mix(vec3(.004), vec3(.17, .15, .13) * (.5 + hm.g), smoothstep(.1, .45, hm.g));'); };
    this.wound = mark(h, { color: new T.Color(.03, .001, .001), roughness: .2 }); this.wound.customProgramCacheKey = () => 'fx-wound'; this.wound.onBeforeCompile = (k) => { k.fragmentShader = k.fragmentShader.replace('#include <alphamap_fragment>', 'diffuseColor.a *= smoothstep(.2, .6, texture2D(alphaMap, vAlphaMapUv).r);'); };
    this.blood = b.map((t, i) => { const m = mark(t, { color: new T.Color(.17, .007, .005), roughness: .3 }); m.customProgramCacheKey = () => 'fx-blood-' + i; m.onBeforeCompile = (k) => { k.fragmentShader = k.fragmentShader.replace('#include <alphamap_fragment>', 'float th = texture2D(alphaMap, vAlphaMapUv).r; diffuseColor.a *= smoothstep(.18, .62, th) * .95; diffuseColor.rgb *= mix(1.25, .42, smoothstep(.45, .95, th)); /* thin at the rim, dark where it stands thick */'); }; return m; });
    for (const m of [this.hole, this.wound, ...this.blood]) lit(m); // the light of the room falls on them too, or they are pitch black wherever no lamp of his own reaches
    const n = 260, p = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) p[i] = rand(-1, 1); const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); // dust that drifts through the lamplight, wrapped around the player
    this.dust = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { eye: { value: new T.Vector3() }, aim: { value: new T.Vector3() }, t: { value: 0 }, k: { value: 1 }, px: { value: 1 } }, vertexShader: 'uniform vec3 eye, aim; uniform float t, k, px; varying float a; void main() { vec3 s = position * 1.7, w = s + vec3(sin(t * .13 + s.y * 9.) * .1, -t * .012, cos(t * .11 + s.x * 7.) * .1); w = eye + mod(w - eye + 1.7, 3.4) - 1.7; vec3 d = w - eye; float L = length(d); a = k * smoothstep(.74, .97, dot(d / L, aim)) * smoothstep(.25, .6, L) / (1. + L * L * 1.4); vec4 v = viewMatrix * vec4(w, 1.); gl_Position = projectionMatrix * v; gl_PointSize = clamp(px * .0016 / -v.z, 1., 5.); }', fragmentShader: 'varying float a; void main() { vec2 c = gl_PointCoord - .5; gl_FragColor = vec4(vec3(1., .9, .75) * a * smoothstep(.5, .1, length(c)), 1.); }' })); this.dust.frustumCulled = false; this.root.add(this.dust);
  }
  /** The shot itself. at is the mouth of the barrel, drawn with the gun. */
  muzzle(at: T.Vector3, dir: T.Vector3, size = 1) {
    const hot = new T.Color(1, .93, .82), grey = new T.Color(.92, .78, .64), go = (k: number) => dir.clone().multiplyScalar(k);
    this.fire.add({ p: at.clone().addScaledVector(dir, .03), v: go(1), life: .05, from: .2 * size, to: .3 * size, power: 13, tint: hot, drag: 0, stuck: true }); this.fire.add({ p: at.clone().addScaledVector(dir, .16 * size), v: go(5), life: .075, from: .42 * size, to: .8 * size, power: 6, tint: hot, drag: 6, stuck: true }); this.fire.add({ p: at.clone().addScaledVector(dir, .4 * size), v: go(6), life: .1, from: .5 * size, to: 1.05 * size, power: 2.4, tint: new T.Color(1, .8, .6), drag: 6, stuck: true });
    for (let i = 0; i < 16 * size; i++) this.fire.add({ p: at.clone().addScaledVector(dir, rand(0, .2)), v: go(rand(5, 13)).addScaledVector(rnd(), rand(.4, 2.6)), life: rand(.07, .3), from: .005, to: .002, power: rand(5, 16), tint: hot, drag: 5, rise: -5, tile: 3, streak: .012 });
    for (let i = 0; i < 9 * size; i++) this.breath.add({ p: at.clone().addScaledVector(dir, rand(.02, .3)), v: go(rand(.5, 3.4)).addScaledVector(rnd(), .32), life: rand(.7, 2.2), from: rand(.08, .16), to: rand(.55, 1.05) * size, power: rand(.5, .85), tint: grey, drag: 3.4, rise: .12, spin: rand(-.5, .5), curl: .3 });
  }
  /** The barrel moved this far: its fire goes with it. */
  carry(by: T.Vector3) { this.fire.carry(by); }
  /** Thin smoke that keeps curling out of hot metal. */
  wisp(at: T.Vector3, v: T.Vector3, power: number, size = 1) { this.breath.add({ p: at.clone().addScaledVector(rnd(), .003), v: v.clone().addScaledVector(rnd(), .025), life: rand(.8, 1.7), from: .012 * size, to: rand(.1, .19) * size, power, tint: new T.Color(.84, .74, .63), drag: 1.4, rise: .22, spin: rand(-.8, .8), curl: .55 }); }
  /** A flat picture laid over whatever shape is there, so it wraps round bricks and boards. */
  private mark(mat: T.Material, at: T.Vector3, n: T.Vector3, size: number, on: T.Object3D, wrap: boolean) {
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), n).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), rand(0, 6.28))); let g: T.BufferGeometry = this.quad;
    if (wrap) { g = new T.PlaneGeometry(size, size, 3, 3); const p = g.getAttribute('position'), v = new T.Vector3(), back = n.clone().negate(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyQuaternion(q).add(at); const h = this.level.shoot(v.addScaledVector(n, .16), back, .34); if (h) v.copy(h.point); else v.addScaledVector(n, -.16); v.addScaledVector(n, .003); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); }
    const m = new T.Mesh(g, mat); m.receiveShadow = true; m.renderOrder = 2; if (wrap) this.root.add(m); else { m.position.copy(at).addScaledVector(n, .0025); m.quaternion.copy(q); m.scale.setScalar(size); m.updateMatrix(); this.root.add(m); on.attach(m); }
    this.marks.push(m); if (this.marks.length > 110) { const o = this.marks.shift()!; o.removeFromParent(); if (o.geometry !== this.quad) o.geometry.dispose(); }
  }
  hit(at: T.Vector3, n: T.Vector3, mesh: T.Mesh) { this.mark(this.hole, at, n, rand(.022, .036), mesh, false); this.air.add({ p: at.clone().addScaledVector(n, .04), v: n.clone().multiplyScalar(rand(.5, 1.6)).addScaledVector(rnd(), .22), life: rand(.7, 1.8), from: .06, to: rand(.3, .62), power: .6, tint: new T.Color(.6, .52, .42), rise: -.08, spin: rand(-.4, .4) }); }
  /** White dust off a burst sack or a kicked floor: big slow clouds that hang where they are. */
  flour(at: T.Vector3, n: number, wide = .5, push = new T.Vector3()) { for (let i = 0; i < n; i++) this.air.add({ p: at.clone().addScaledVector(rnd(), rand(0, wide)), v: rnd().multiplyScalar(rand(.1, .9)).add(push), life: rand(3.5, 8), from: rand(.5, .9), to: rand(1.6, 2.8), power: rand(.35, .75), tint: new T.Color(9.5, 9, 8.1), drag: 1.5, rise: -.02, spin: rand(-.15, .15), curl: .12 }); }
  private wet = 0; fresh() { this.wet = 0; }
  flesh(at: T.Vector3, n: T.Vector3, dir: T.Vector3, bone: T.Object3D) {
    const red = new T.Color(.12, .006, .004); this.mark(this.blood[0], at, n, rand(.05, .1), bone, false); this.mark(this.wound, at, n, rand(.016, .026), bone, false);
    this.air.add({ p: at.clone(), v: dir.clone().multiplyScalar(-.45).addScaledVector(rnd(), .35), life: .34, from: .045, to: .23, power: .9, tint: red }); this.air.add({ p: at.clone().addScaledVector(dir, .12), v: dir.clone().multiplyScalar(1.7).addScaledVector(rnd(), .5), life: .45, from: .06, to: .36, power: .8, tint: red }); if (this.wet++ > 3) return;
    const out = dir.clone().addScaledVector(rnd(), .28); if (this.wet % 2) out.y -= .55; const h = this.level.shoot(at, out.normalize(), 3.2); if (h && !h.mesh.userData.loose) this.mark(pick(this.blood), h.point, h.normal, rand(.35, .8), h.mesh, true);
  }
  pool2(at: T.Vector3) { const h = this.level.shoot(at.clone().setY(at.y + .3), new T.Vector3(0, -1, 0), 1.5); if (h) this.mark(this.blood[1], h.point, h.normal, rand(.9, 1.2), h.mesh, true); }
  /** The empty shell, once it has left the gun: from here on it falls, rolls and rings like anything else. */
  eject(from: T.Object3D, at: T.Vector3, q: T.Quaternion, v: T.Vector3, spin: T.Vector3) {
    const g = from.clone(), ms: T.Mesh[] = []; g.traverse((o: any) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; ms.push(o); } }); g.position.copy(at); g.quaternion.copy(q); this.level.root.add(g); const l = this.level.phys.add(ms.slice(0, 1), g, 'shell', .012, 'metal', GROUP.chain, [R.ColliderDesc.cylinder(.0318, .0109).setRotation(LYING)]); l.body.wakeUp(); l.live = true; l.body.setLinvel(v, true); l.body.setAngvel(spin, true); this.hulls.push(l); if (this.hulls.length > 14) this.level.phys.drop(this.hulls.shift());
  }
  tick(dt: number, eye: T.Vector3, aim: T.Vector3, lamp: number, px: number) {
    const d = (this.dust.material as T.ShaderMaterial).uniforms; d.eye.value.copy(eye); d.aim.value.copy(aim); d.t.value += dt; d.k.value = .16 * lamp + this.glow * .6; d.px.value = px; this.dust.visible = d.k.value >= .005;
    this.air.tick(dt, eye, .13 * lamp, this.glow * 1.5); this.breath.tick(dt, eye, .7, this.glow * 1.5); this.fire.tick(dt, eye, 1, 1);
  }
  clear() { for (const m of this.marks) { m.removeFromParent(); if (m.geometry !== this.quad) m.geometry.dispose(); } for (const p of [this.air, this.breath, this.fire]) p.clear(); this.marks = []; this.hulls = []; }
}
