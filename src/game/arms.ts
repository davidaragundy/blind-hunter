/** The shotgun in your hands: how it is held, how it kicks, and what comes out of it. The authored takes move the fingers; springs on top give it weight. */
import * as T from 'three'; import type { View } from '../engine/view'; import type { Fx } from './fx'; import { Player, clipsOf } from '../engine/anim'; import { clamp, DEG, ease, lerp, rand } from '../engine/maths';
/** Pulls towards a target, overshoots a little and settles. w: how fast, z: how little it swings. */
export class Spring { x = 0; v = 0; constructor(private w: number, private z: number) {} push(v: number) { this.v += v; } reset() { this.x = this.v = 0; }
  tick(to: number, dt: number) { const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n; for (let i = 0; i < n; i++) { this.v += (this.w * this.w * (to - this.x) - 2 * this.z * this.w * this.v) * h; this.x += this.v * h; } return this.x; } }
const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
/** Where the gun sits before you, metres and degrees: resting low and to the right, and up under the eye. Both leave clear air between the front sight and the mark in the middle. lens is the lens it is drawn through. */
export const HOLD = { hip: { p: [.119, -.349, -.283], r: [-.6, 3.5, 0], lens: 56 }, aim: { p: [-.0605, -.319, -.203], r: [2.4, -1.9, 0], lens: 46 }, /** The point it turns about. */ grip: V(.075, .13, -.36), mouth: V(.036, .197, -1.1), port: V(.058, .19, -.445) };
export type Pose = { down: number; wall: number; turn: { y: number; p: number }; dip: number; side: number; pace: number; hit: number; breath: number; /** How far the gun is canted to rack it. */ cant: number; flash: number; lit: number };
export class Arms {
  rig = new T.Group(); gun = new T.Group(); anim: Player; private body: T.Object3D; private shell: T.Group; private flying: { o: T.Object3D; v: T.Vector3; spin: T.Vector3; age: number }[] = []; private held = false; private steam = 0; private leak = 0; private puffed = 0; private was = new T.Vector3(); private at: Record<string, T.Vector3> = {};
  private lookY = new Spring(13, .62); private lookP = new Spring(13, .62); private back = new Spring(24, .52); private up = new Spring(15, .58); private roll = new Spring(17, .4); private yaw = new Spring(16, .5); private drop = new Spring(20, .45); private lamp: T.SpotLight; private blast: T.PointLight; private fill: T.PointLight;
  constructor(g: any, private view: View, private fx: Fx, lamp: T.SpotLight, blast: T.PointLight, fill: T.PointLight, grain: T.Texture) {
    this.lamp = lamp; this.blast = blast; this.fill = fill; g.scene.rotation.y = Math.PI; this.gun.add(g.scene); this.anim = new Player(g.scene, clipsOf(g.animations)); this.rig.add(this.gun, lamp, lamp.target, blast, fill); view.hands.add(this.rig, fx.near); this.body = g.scene.getObjectByName('Body');
    let round: any; g.scene.traverse((o: any) => { if (!o.isMesh) return; o.frustumCulled = false; o.castShadow = o.receiveShadow = true; const m = o.material as T.MeshStandardMaterial; if (m.name === '12ge') round = o; else if (m.name.startsWith('Mat')) cloth(m, grain); else steel(m); });
    this.anim.play('Idle'); this.anim.update(0); this.gun.updateMatrixWorld(true); this.shell = spent(round); const inv = this.body.matrixWorld.clone().invert(); for (const k of ['mouth', 'port'] as const) this.at[k] = this.gun.localToWorld(HOLD[k].clone()).applyMatrix4(inv); // fixed to the gun itself, which moves inside its own takes
    this.shell.visible = false; this.body.add(this.shell); this.shell.quaternion.setFromRotationMatrix(inv); this.shell.userData.home = this.shell.quaternion.clone();
  }
  reset() { for (const s of [this.lookY, this.lookP, this.back, this.up, this.roll, this.yaw, this.drop]) s.reset(); for (const f of this.flying) f.o.removeFromParent(); this.flying = []; this.shell.visible = this.held = false; this.steam = this.leak = 0; }
  spot(k: 'mouth' | 'port', off?: T.Vector3) { this.body.updateWorldMatrix(true, false); const v = this.at[k].clone(); if (off) v.add(off.clone().applyQuaternion(this.shell.userData.home)); return this.body.localToWorld(v); }
  fire(dir: T.Vector3, down: number) { const k = lerp(1, .72, down); this.back.push(2.5 * k); this.up.push(85 * k); this.roll.push(rand(60, 130) * (Math.random() < .5 ? -1 : 1) * k); this.yaw.push(rand(-40, 25) * k); this.drop.push(-.25 * k); this.fx.muzzle(this.spot('mouth'), dir); this.steam = 2.6; }
  /** The slide hitting its stop, either way. */
  knock(k: number) { this.back.push(.5 * k); this.up.push(-28 * k); this.roll.push(-55 * k); this.drop.push(-.12 * k); }
  /** A shell going home into the tube. */
  nudge() { this.drop.push(.2); this.back.push(-.22); this.up.push(20); this.roll.push(24); }
  /** The slide pulls the empty out of the chamber, then the ejector throws it. t runs 0 to 1 over that pull. */
  pull(t: number) { this.shell.visible = !this.held && t > 0; this.shell.position.copy(this.at.port).add(V(.004 * t, 0, lerp(-.09, .012, ease(t))).applyQuaternion(this.shell.userData.home)); }
  throw(vel: T.Vector3) {
    if (this.held) return; this.held = true; this.shell.updateWorldMatrix(true, false); const o = this.shell.clone(); o.visible = true; this.shell.matrixWorld.decompose(o.position, o.quaternion, o.scale); o.scale.setScalar(1); this.view.hands.add(o); this.shell.visible = false; const q = this.rig.quaternion;
    this.flying.push({ o, v: V(rand(1.25, 1.6), rand(1.35, 1.7), rand(.15, .4)).applyQuaternion(q).add(vel), spin: V(rand(-6, 6), rand(-20, -13), rand(-9, 3)).applyQuaternion(q), age: 0 }); this.leak = 1.1; for (let i = 0; i < 4; i++) this.fx.wisp(this.spot('port'), V(rand(.1, .5), rand(.2, .5), 0).applyQuaternion(q).add(vel), .3, 1.3);
  }
  closed() { this.held = false; }
  tick(dt: number, s: Pose, vel: T.Vector3) {
    /* tall: a phone held upright, where the gun comes in from the side */ const cam = this.view.cam, n = this.view.near, d = s.down, still = 1 - .78 * d, H = HOLD.hip, A = HOLD.aim, tall = clamp((1.2 - cam.aspect) / .7), m = (i: number) => lerp(H.p[i], A.p[i], d), r = (i: number) => lerp(H.r[i], A.r[i], d);
    const ly = this.lookY.tick(clamp(-s.turn.y * .02, -4.5, 4.5), dt), lp = this.lookP.tick(clamp(-s.turn.p * .02, -3.5, 3.5), dt), b = this.back.tick(0, dt), u = this.up.tick(0, dt), ro = this.roll.tick(0, dt), ya = this.yaw.tick(0, dt), dr = this.drop.tick(0, dt), W = s.wall;
    const slow = Math.sin(s.breath * 1.35), odd = Math.sin(s.breath * .83 + 1.3), tremor = Math.sin(s.breath * 7.3) * .4 + Math.sin(s.breath * 11.9 + 2) * .25;
    this.gun.rotation.set((r(0) + lp * still + u + slow * .28 * still + tremor * .05 + s.dip * .22 * still - 15 * W) * DEG, (r(1) - ly * still + ya + odd * .22 * still + s.side * .35 * still + 7 * s.cant) * DEG, (r(2) - ly * 1.1 * still + ro - s.side * .9 * still + 38 * s.cant - 3 * W) * DEG, 'YXZ');
    const g = HOLD.grip.clone(), p = V(m(0) - .06 * tall * (1 - d) + ly * .0028 * still + s.side * .0058 * still - .035 * s.cant + .02 * W, m(1) + lp * .0022 * still + (s.dip * .0042 + slow * .0016) * still + dr + .035 * s.cant - .04 * W, m(2) + b + .15 * W - .02 * s.hit + s.pace * .006 * still + .015 * s.cant); this.gun.position.copy(p).add(g).sub(g.clone().applyQuaternion(this.gun.quaternion));
    n.position.copy(cam.position); n.quaternion.copy(cam.quaternion); const lens = lerp(H.lens, A.lens, d) * (1 + .28 * tall); if (Math.abs(n.fov - lens) > .01) { n.fov = lens; n.updateProjectionMatrix(); } n.updateMatrixWorld(); this.rig.position.copy(cam.position); this.rig.quaternion.copy(cam.quaternion); this.anim.update(dt); this.rig.updateMatrixWorld(true);
    this.lamp.intensity = s.lit * 18; this.fill.intensity = s.lit * .7; this.blast.intensity = 5 * s.flash; const now = this.spot('mouth'); this.fx.carry(now.clone().sub(this.was)); this.was = now;
    // The empty flies in front of your eyes with the gun, then joins the world at the same place in the picture.
    for (let i = this.flying.length - 1; i >= 0; i--) { const f = this.flying[i]; f.age += dt; f.v.y -= 9.81 * dt; f.o.position.addScaledVector(f.v, dt); const w = f.spin.length(); f.o.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(f.spin.clone().divideScalar(w), w * dt)); if (f.age < .42) continue; const k = Math.tan(n.fov * DEG / 2) / Math.tan(cam.fov * DEG / 2), v = cam.worldToLocal(f.o.position.clone()); v.z *= k; this.fx.eject(f.o, cam.localToWorld(v), f.o.quaternion, f.v, f.spin); f.o.removeFromParent(); this.flying.splice(i, 1); }
    this.puffed -= dt; this.steam = Math.max(0, this.steam - dt); this.leak = Math.max(0, this.leak - dt); if (this.puffed <= 0 && (this.steam || this.leak)) { this.puffed = .055; if (this.steam && this.steam < 2.5) this.fx.wisp(this.spot('mouth'), V(0, .09, -.06).applyQuaternion(this.rig.quaternion).addScaledVector(vel, .6), .26 * this.steam / 2.6); if (this.leak) this.fx.wisp(this.spot('port'), V(.05, .12, 0).applyQuaternion(this.rig.quaternion).addScaledVector(vel, .6), .16 * this.leak); }
  }
}
/** An empty: the same shell, its mouth blown open. */
function spent(o: any) {
  const p = o.geometry.getAttribute('position'), g = o.geometry.clone(), v = V(0, 0, 0), f = new Float32Array(p.count * 3), b = new T.Box3(); o.updateMatrixWorld(true); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); o.applyBoneTransform(i, v); v.applyMatrix4(o.matrixWorld); b.expandByPoint(v); f.set([v.x, v.y, v.z], i * 3); }
  const c = b.getCenter(V(0, 0, 0)); for (let i = 0; i < f.length; i += 3) { f[i] -= c.x; f[i + 1] -= c.y; f[i + 2] -= c.z; } g.setAttribute('position', new T.BufferAttribute(f, 3)); g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight'); g.deleteAttribute('normal'); g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere();
  const r = (b.max.x - b.min.x) / 2, end = (b.max.z - b.min.z) / 2, hole = new T.Mesh(new T.CircleGeometry(r * .8, 16).rotateY(Math.PI).translate(0, 0, -end - .0004), new T.MeshStandardMaterial({ color: 0x050404, roughness: 1 })), lip = new T.Mesh(new T.TorusGeometry(r * .88, r * .1, 6, 18).translate(0, 0, -end), new T.MeshStandardMaterial({ color: 0x4a1210, roughness: .7 })), s = new T.Group(); s.add(new T.Mesh(g, o.material), hole, lip); return s;
}
/** Leather up close: a fine grain the pictures are too small to hold. */
function cloth(m: T.MeshStandardMaterial, grain: T.Texture) {
  m.envMapIntensity = .5; m.onBeforeCompile = (k) => { k.uniforms.grain = { value: grain }; k.fragmentShader = k.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D grain;')
    .replace('#include <normal_fragment_maps>', `vec3 mapN = texture2D(normalMap, vNormalMapUv).xyz * 2. - 1.; float hide = smoothstep(.76, .66, roughnessFactor); vec3 gr = texture2D(grain, vNormalMapUv * 17.).xyz; mapN.xy += (gr.xy - .5) * 1.5 * hide; normal = normalize(tbn * mapN); diffuseColor.rgb *= mix(1., .72 + .4 * gr.z, hide);`); };
}
/** Blued steel is dark but still a mirror; as painted it was too black to catch any light. */
function steel(m: T.MeshStandardMaterial) { m.envMapIntensity = 1.5; m.onBeforeCompile = (k) => { k.fragmentShader = k.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 2.6 + .035, metalnessFactor);'); }; }
