/** What a living face does by itself: it blinks, and it moves from one expression to the next. Also how light sinks into skin. */
import * as T from 'three'; import { chase } from '../engine/maths';
export type Mood = 'grin' | 'snarl' | 'wide' | 'cry';
const MOODS: Mood[] = ['grin', 'snarl', 'wide', 'cry'];
export class Face {
  /** How much of each expression he should wear, 0 to 1. */ want: Record<Mood, number> = { grin: 0, snarl: 0, wide: 0, cry: 0 }; private now: Record<Mood, number> = { grin: 0, snarl: 0, wide: 0, cry: 0 }; private next = 1 + Math.random() * 3; private lid = 9; private parts: T.SkinnedMesh[]; /** Eyes shut, whatever else happens. */ shut = 0; private closed = 0;
  /** Lips pushed forward, 0 to 1. */ round = 0; /** Where his eyes look, from straight ahead, in degrees: to his left, and up. */ eyes = { x: 0, y: 0 }; /** Eyes half shut with crying or weariness. */ heavy = 0; /** What the mouth asks of the rest of the face while he talks. */ speech = { wide: 0, loud: 0 }; /** The mouth is open: 0 to 1. */ gape = 0; /** One blink now. */ wink() { this.lid = 0; this.next = 1 + Math.random() * 3; } private lidded = 0; private hung = 0;
  private head?: T.Object3D;
  constructor(parts: T.SkinnedMesh[]) { shapes(parts); this.head = parts[0]?.skeleton.getBoneByName('head'); this.parts = parts.filter((p) => p.morphTargetDictionary && p.morphTargetInfluences?.length); for (const p of parts) for (const m of [p.material].flat() as T.MeshStandardMaterial[]) { if (m.name === 'Lens') { p.castShadow = p.receiveShadow = false; m.depthWrite = false; m.envMapIntensity = 1.4; m.roughness = Math.min(m.roughness, .08); } if (m.name === 'Eyes') softEyes(m); if (m.name === 'Teeth' && !m.userData.tuned) { m.userData.tuned = true; m.color.multiplyScalar(.82); m.roughness = Math.max(m.roughness, .32); } if (m.name === 'Beard') p.castShadow = false; } }
  get real() { return this.parts.length > 0; }
  only(mood: Mood | '', much = 1) { for (const k of MOODS) this.want[k] = k === mood ? much : 0; }
  tick(dt: number) {
    if (!this.parts.length) return; this.lid += dt; if ((this.next -= dt) < 0) { this.lid = 0; this.next = Math.random() < .2 ? .28 : 1.6 + Math.random() * 4.5; }
    this.closed = chase(this.closed, this.shut, 14, dt);
    const t = this.lid, blink = Math.max(this.closed, t < .07 ? t / .07 : t < .1 ? 1 : Math.max(0, 1 - (t - .1) / .16)); for (const k of MOODS) this.now[k] = chase(this.now[k], this.want[k], k === 'grin' ? 2.2 : 7, dt);
    const h = this.head?.matrixWorld.elements, hang = h ? Math.max(0, Math.min(1, .15 - h[1] * 1.2)) : 0; // hair falls the way she hangs: the head bone's x runs up out of the crown
    this.lidded = blink; this.hung = hang; this.dress();
  }
  /** Puts all of it on. */
  dress() { const blink = this.lidded, hang = this.hung, S = this.speech, more: Partial<Record<Mood, number>> = { grin: S.wide * .22, wide: S.loud * .3 }; for (const p of this.parts) { const d = p.morphTargetDictionary!, v = p.morphTargetInfluences!; for (const k of MOODS) if (k in d) v[d[k]] = Math.min(1, this.now[k] + (more[k] ?? 0)) * (k === 'wide' ? 1 - blink : k === 'cry' ? 1 - blink * .35 : k === 'grin' ? 1 - blink * .2 : 1); if ('blink' in d) v[d.blink] = Math.max(blink, this.heavy * .55, /* the lids go down with the eyes */ Math.min(.45, -this.eyes.y / 60)); if ('round' in d) v[d.round] = this.round; if ('left' in d) { v[d.left] = this.eyes.x / TURN; v[d.up] = this.eyes.y / TURN; } if ('grief' in d) v[d.grief] = Math.max(this.now.cry, this.heavy * .8) * (1 - this.now.snarl * .6); if ('gape' in d) v[d.gape] = this.gape; if ('hang' in d) v[d.hang] = hang; } }
}
/** The eyes turn by this much, in degrees, where their shape is at 1. */ const TURN = 15;
/** Two things the models do not bring: lips that push forward, and eyes that turn in their holes. Made once for each head, from where its own teeth and eyeballs are. */
function shapes(parts: T.SkinnedMesh[]) {
  const of = (n: string) => parts.find((p) => [p.material].flat()[0]?.name === n || p.name === n), eyes = of('Eyes'), teeth = of('Teeth'), sk = parts[0]?.skeleton, i = sk?.bones.findIndex((b) => b.name === 'head') ?? -1; if (i < 0) return;
  /* seen from the head's own bone: x up, y to one side, z out of the face */ const inHead = (p: T.SkinnedMesh) => p.skeleton.boneInverses[p.skeleton.bones.findIndex((b) => b.name === 'head')].clone().multiply(p.bindMatrix), v = new T.Vector3();
  const add = (p: T.SkinnedMesh, name: string, move: (q: T.Vector3, k: number) => T.Vector3) => {
    const g = p.geometry, had: Record<string, T.BufferAttribute> = g.userData.made ??= {}, pos = g.getAttribute('position');
    if (!had[name]) { const m = inHead(p), back = new T.Matrix3().setFromMatrix4(m.clone().invert()), a = new Float32Array(pos.count * 3); for (let k = 0; k < pos.count; k++) { v.fromBufferAttribute(pos, k).applyMatrix4(m); move(v.clone(), k).applyMatrix3(back).toArray(a, k * 3); } had[name] = new T.BufferAttribute(a, 3); (g.morphAttributes.position ??= []).push(had[name]); g.morphTargetsRelative = true; if (g.morphAttributes.normal) g.morphAttributes.normal.push(new T.BufferAttribute(new Float32Array(pos.count * 3), 3)); }
    /* every copy of a head keeps count for itself */ const d = p.morphTargetDictionary ??= {}, w = p.morphTargetInfluences ??= []; const at = g.morphAttributes.position!.indexOf(had[name] as never); d[name] = at; while (w.length <= at) w.push(0);
  };
  const all = (p: T.SkinnedMesh, f: (q: T.Vector3) => void) => { const m = inHead(p), pos = p.geometry.getAttribute('position'); for (let k = 0; k < pos.count; k++) f(v.fromBufferAttribute(pos, k).applyMatrix4(m)); };
  if (eyes) { const boxes = [new T.Box3(), new T.Box3()]; all(eyes, (q) => { boxes[+(q.y > 0)].expandByPoint(q); }); /* the ball reaches as far back as it is high */ const mid = boxes.map((b) => { const c = b.getCenter(new T.Vector3()), r = Math.max(b.max.x - b.min.x, b.max.y - b.min.y) / 2; c.z = b.max.z - r; return c; }); for (const [n, axis] of [['left', new T.Vector3(1, 0, 0)], ['up', new T.Vector3(0, -1, 0)]] as const) { const r = new T.Quaternion().setFromAxisAngle(axis, TURN * Math.PI / 180 * EYES[n]); add(eyes, n, (q) => { const c = mid[+(q.y > 0)], a = q.clone().sub(c); return a.clone().applyQuaternion(r).sub(a); }); } }
  if (eyes) { const b = new T.Box3(); all(eyes, (q) => { b.expandByPoint(q); }); const at = (b.min.x + b.max.x) / 2, out = b.max.z, half = b.max.y - .012; /* grief: the inner ends of the brows go up and together, the outer ones sink, and the lids below push up */ for (const p of parts) if (['Head', 'Brows', 'Hair', 'Lashes'].includes([p.material].flat()[0]?.name) && p.morphTargetDictionary) add(p, 'grief', (q) => { const h = q.x - at, w = Math.exp(-(((h - .024) / .012) ** 2)) * Math.max(0, Math.min(1, (q.z - out + .045) / .03)), y = Math.abs(q.y), inner = Math.exp(-(((y - .012) / .013) ** 2)), outer = Math.exp(-(((y - half - .012) / .014) ** 2)), low = Math.exp(-(((h + .010) / .0045) ** 2)) * Math.exp(-(((y - half) / .016) ** 4)) * Math.max(0, Math.min(1, (q.z - out + .025) / .015)); return new T.Vector3(.0068 * w * inner - .0042 * w * outer + .0026 * low, -Math.sign(q.y) * .0022 * w * inner, .0012 * w * inner); }); }
  if (teeth) { const b = new T.Box3(); all(teeth, (q) => { b.expandByPoint(q); }); const up = (b.min.x + b.max.x) / 2, out = b.max.z; /* an open mouth shows the upper row; the lower one stays behind its lip */ const j = teeth.skeleton.bones.findIndex((o) => o.name === 'jaw'), si = teeth.geometry.getAttribute('skinIndex'), sw = teeth.geometry.getAttribute('skinWeight'); add(teeth, 'gape', (q, k) => { let low = 0; for (let c = 0; c < 4; c++) if (si.getComponent(k, c) === j) low += sw.getComponent(k, c); return new T.Vector3(-.0062 * low - .0012 * (1 - low), -q.y * (.10 + .10 * low), -.0045 * low - .0015); }); for (const p of parts) if (['Head', 'Beard'].includes([p.material].flat()[0]?.name) && p.morphTargetDictionary) add(p, 'round', (q) => { const w = Math.exp(-(((q.x - up) / .019) ** 2)) * Math.exp(-((q.y / .034) ** 4)) * Math.max(0, Math.min(1, (q.z - out + .026) / .02)); return new T.Vector3(0, -.42 * q.y * w, .0075 * w * (1 - Math.min(1, Math.abs(q.y) / .034) * .6)); }); }
}
/** Which way round the axes above turn an eye. */ const EYES = { left: 1, up: -1 };
/** A flame or a torch a hand away does not burn anybody white, and a shadow side does not glow like a coal. */
const TAME = '#include <lights_fragment_end>\n{ /* a flame or a torch a hand away does not burn a face white, and its shadow side does not glow like a coal */ vec3 d = reflectedLight.directDiffuse; float m = max(d.r, max(d.g, d.b)), top = .30; if (m > top) reflectedLight.directDiffuse = d * (top + .52 * (1. - exp(-(m - top) / 1.5))) / m; reflectedLight.directDiffuse.r = min(reflectedLight.directDiffuse.r, reflectedLight.directDiffuse.g * 2.9 + .02); reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(.18)); }';
/** Light goes into skin and comes out redder a little further on, so the edge of a shadow on a face is warm, not grey. */
export function softSkin(m: T.Material) {
  if (m.userData.soft) return; m.userData.soft = true;
  const lit = T.ShaderChunk.lights_physical_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', 'vec3 irradiance = dotNL * directLight.color; vec3 through = clamp((dot(geometryNormal, directLight.direction) + vec3(.12, .048, .028)) / vec3(1.12, 1.048, 1.028), 0., 1.) * directLight.color;').replace('reflectedLight.directDiffuse += irradiance * diffuseBRDF', 'reflectedLight.directDiffuse += through * diffuseBRDF');
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', lit).replace('#include <lights_fragment_end>', TAME); }; m.customProgramCacheKey = () => 'skin';
}
/** Eyes under a close flashlight keep natural sclera and dark irises with a crisp catchlight instead of blowing out pure white. */
function softEyes(m: T.MeshStandardMaterial) {
  if (m.userData.softEye) return; m.userData.softEye = true;
  m.color.multiplyScalar(.76); m.roughness = Math.max(m.roughness, .18); m.envMapIntensity = Math.min(m.envMapIntensity ?? 1, .7);
  const tameEye = '#include <lights_fragment_end>\n{ vec3 d = reflectedLight.directDiffuse; float mx = max(d.r, max(d.g, d.b)), top = .22; if (mx > top) reflectedLight.directDiffuse = d * (top + .36 * (1. - exp(-(mx - top) / 1.2))) / mx; reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(.22)); }';
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', tameEye); }; m.customProgramCacheKey = () => 'eyes'; m.needsUpdate = true;
}
/** What people wear. A light that only grazes the cloth lights no thread, so the edge of a sleeve has no jagged bright seam where the shadow picture ends. */
export function softCloth(m: T.Material) {
  if (m.userData.soft || !(m as T.MeshStandardMaterial).isMeshStandardMaterial || m.transparent) return; m.userData.soft = true; const was = m.onBeforeCompile, key = m.customProgramCacheKey();
  const lit = T.ShaderChunk.lights_physical_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', 'vec3 irradiance = dotNL * smoothstep(0., .16, dotNL) * directLight.color;');
  m.onBeforeCompile = (s, r) => { was.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', lit).replace('#include <lights_fragment_end>', TAME.replace(/reflectedLight\.directDiffuse\.r = [^;]+;/, '').replace('vec3(.18)', 'vec3(.09)')); }; m.customProgramCacheKey = () => key + 'cloth';
}
/** Hair, brows, lashes and beard: soft wrap diffuse, subtle warm backlit rim tied to real light, capped specular, and alpha-to-coverage for cutout strands. */
export function softHair(m: T.Material) {
  if (m.userData.soft || !(m as T.MeshStandardMaterial).isMeshStandardMaterial) return; m.userData.soft = true; const std = m as T.MeshStandardMaterial, was = m.onBeforeCompile, key = m.customProgramCacheKey();
  if (std.alphaTest > 0) std.alphaToCoverage = true;
  const lit = T.ShaderChunk.lights_physical_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', 'vec3 irradiance = clamp((dot(geometryNormal, directLight.direction) + .22) / 1.22, 0., 1.) * directLight.color;');
  const end = '#include <lights_fragment_end>\n{ vec3 base = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse; reflectedLight.directDiffuse += base * pow(1. - saturate(dot(normal, geometryViewDir)), 3.) * .65; reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(.24)); }';
  m.onBeforeCompile = (s, r) => { was.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', lit).replace('#include <lights_fragment_end>', end); }; m.customProgramCacheKey = () => key + 'hair';
}
