/** Smoke, fire and sparks: many flat pictures that always face you, drawn all at once. */
import * as T from 'three'; import { clamp, lerp, rand } from '../engine/maths';
export type Puff = { p: T.Vector3; v: T.Vector3; life: number; from: number; to: number; power: number; tint: T.Color; drag?: number; /** Metres a second it speeds up, upwards. */ rise?: number; spin?: number; tile?: number; /** Drawn out along its path: a spark. */ streak?: number; /** Stays on the mouth of the barrel. */ stuck?: boolean; /** Seconds before it shows. */ wait?: number; /** Drifts about like real smoke. */ curl?: number };
type Live = Puff & { age: number; turn: number; seed: number };
const vs = `attribute vec4 at, look; attribute vec3 tint, along; varying vec2 c; varying vec3 k; varying float o; uniform float grid; void main() { vec4 v = viewMatrix * vec4(at.xyz, 1.); vec2 q = position.xy, s = vec2(cos(look.x), sin(look.x)), d; float L = length(along);
  if (L > 0.) { vec4 e = viewMatrix * vec4(at.xyz + along, 1.); float ez = min(e.z, -.05); vec2 a = e.xy / -ez * -v.z - v.xy; float m = max(length(a), 1e-5); a /= m; d = a * q.x * (m + at.w) + vec2(-a.y, a.x) * q.y * at.w; } else d = vec2(q.x * s.x - q.y * s.y, q.x * s.y + q.y * s.x) * at.w; v.xy += d; gl_Position = projectionMatrix * v; c = (uv * .96 + .02 + vec2(mod(look.y, 2.), floor(look.y / 2.))) * .5; k = tint; o = look.z * smoothstep(.05, .3, -v.z); }`;
export class Puffs {
  mesh: T.Mesh; private live: Live[] = []; private g = new T.InstancedBufferGeometry(); private a: Record<string, T.InstancedBufferAttribute> = {}; private mat: T.ShaderMaterial;
  constructor(map: T.Texture, private fire: boolean, private most: number) {
    const q = new T.PlaneGeometry(1, 1); this.g.index = q.index; this.g.setAttribute('position', q.getAttribute('position')); this.g.setAttribute('uv', q.getAttribute('uv')); for (const [k, n] of [['at', 4], ['look', 4], ['tint', 3], ['along', 3]] as const) { this.a[k] = new T.InstancedBufferAttribute(new Float32Array(most * n), n).setUsage(T.DynamicDrawUsage); this.g.setAttribute(k, this.a[k]); }
    this.mat = new T.ShaderMaterial({ vertexShader: vs, uniforms: { t: { value: map }, lamp: { value: 1 }, flash: { value: 0 } }, transparent: true, depthWrite: false, side: T.DoubleSide,
      fragmentShader: fire ? 'uniform sampler2D t; varying vec2 c; varying vec3 k; varying float o; void main() { gl_FragColor = vec4(texture2D(t, c).rgb * k * o, 1.); }' : 'uniform sampler2D t; uniform float lamp, flash; varying vec2 c; varying vec3 k; varying float o; void main() { vec3 s = texture2D(t, c).rgb; gl_FragColor = vec4(k * (lamp * s.g + flash * (s.b + .35 * s.g)), s.r * o); }' });
    if (fire) Object.assign(this.mat, { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }); // adds light and leaves the picture behind it as solid as it was
    this.mesh = new T.Mesh(this.g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = fire ? 6 : 5; this.g.instanceCount = 0;
  }
  add(p: Puff) { if (this.live.length >= this.most) this.live.shift(); this.live.push({ ...p, age: -(p.wait ?? 0), turn: rand(0, 6.28), seed: rand(0, 99), tile: p.tile ?? (Math.random() * (this.fire ? 3 : 4)) | 0 }); }
  carry(by: T.Vector3) { for (const p of this.live) if (p.stuck && p.age > 0) p.p.add(by); }
  /** lamp and flash: how bright the light on it is. eye: where that light comes from. */
  tick(dt: number, eye: T.Vector3, lamp: number, flash: number) {
    const U = this.mat.uniforms; U.lamp.value = lamp; U.flash.value = flash; let n = 0; const L = this.live; for (let i = L.length - 1; i >= 0; i--) { L[i].age += dt; if (L[i].age >= L[i].life) L.splice(i, 1); }
    for (const p of L) { if (p.age < 0) continue; const a = p.age / p.life, c = p.curl ?? 0, t = p.age * 2.2 + p.seed; p.v.multiplyScalar(Math.exp(-(p.drag ?? 2.4) * dt)); p.v.y += (p.rise ?? 0) * dt; if (c) { p.v.x += Math.sin(t * 1.7 + p.p.y * 14) * c * dt; p.v.z += Math.cos(t * 1.3 + p.p.y * 11) * c * dt; } p.p.addScaledVector(p.v, dt);
      const near = this.fire ? 1 : 1 / (1 + p.p.distanceToSquared(eye)), f = this.fire ? 1 - a ** 2 : clamp(p.age / .05) * (1 - a) ** 1.7; this.a.at.setXYZW(n, p.p.x, p.p.y, p.p.z, lerp(p.from, p.to, 1 - (1 - a) ** 2.4)); this.a.look.setXYZW(n, p.turn + p.age * (p.spin ?? 0), p.tile!, p.power * f, 0); this.a.tint.setXYZ(n, p.tint.r * near, p.tint.g * near, p.tint.b * near); const s = p.streak ?? 0; this.a.along.setXYZ(n, p.v.x * s, p.v.y * s, p.v.z * s); n++; }
    this.g.instanceCount = n; this.mesh.visible = n > 0; if (!n) return; for (const k in this.a) { this.a[k].clearUpdateRanges(); this.a[k].addUpdateRange(0, n * this.a[k].itemSize); this.a[k].needsUpdate = true; }
  }
  clear() { this.live = []; this.g.instanceCount = 0; this.mesh.visible = false; }
}
