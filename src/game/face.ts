/** What a living face does by itself: it blinks, and it moves from one expression to the next. Also how light sinks into skin. */
import * as T from 'three'; import { chase } from '../engine/maths';
export type Mood = 'grin' | 'snarl' | 'wide' | 'cry';
const MOODS: Mood[] = ['grin', 'snarl', 'wide', 'cry'];
export class Face {
  /** How much of each expression he should wear, 0 to 1. */ want: Record<Mood, number> = { grin: 0, snarl: 0, wide: 0, cry: 0 }; private now: Record<Mood, number> = { grin: 0, snarl: 0, wide: 0, cry: 0 }; private next = 1 + Math.random() * 3; private lid = 9; private parts: T.SkinnedMesh[]; /** Eyes shut, whatever else happens. */ shut = 0;
  private head?: T.Object3D;
  constructor(parts: T.SkinnedMesh[]) { this.head = parts[0]?.skeleton.getBoneByName('head'); this.parts = parts.filter((p) => p.morphTargetDictionary && p.morphTargetInfluences); for (const p of parts) for (const m of [p.material].flat() as T.MeshStandardMaterial[]) { if (m.name === 'Lens') { p.castShadow = p.receiveShadow = false; m.depthWrite = false; } if (m.name === 'Beard') p.castShadow = false; } }
  get real() { return this.parts.length > 0; }
  only(mood: Mood | '', much = 1) { for (const k of MOODS) this.want[k] = k === mood ? much : 0; }
  tick(dt: number) {
    if (!this.parts.length) return; this.lid += dt; if ((this.next -= dt) < 0) { this.lid = 0; this.next = Math.random() < .2 ? .28 : 1.6 + Math.random() * 4.5; }
    const t = this.lid, blink = Math.max(this.shut, t < .07 ? t / .07 : t < .1 ? 1 : Math.max(0, 1 - (t - .1) / .16)); for (const k of MOODS) this.now[k] = chase(this.now[k], this.want[k], k === 'grin' ? 2.2 : 7, dt);
    const h = this.head?.matrixWorld.elements, hang = h ? Math.max(0, Math.min(1, .15 - h[1] * 1.2)) : 0; // hair falls the way she hangs: the head bone's x runs up out of the crown
    for (const p of this.parts) { const d = p.morphTargetDictionary!, v = p.morphTargetInfluences!; for (const k of MOODS) if (k in d) v[d[k]] = this.now[k] * (k === 'wide' ? 1 - blink : 1); if ('blink' in d) v[d.blink] = blink; if ('hang' in d) v[d.hang] = hang; }
  }
}
/** A flame or a torch a hand away does not burn anybody white, and a shadow side does not glow like a coal. */
const TAME = '#include <lights_fragment_end>\n{ /* a flame or a torch a hand away does not burn a face white, and its shadow side does not glow like a coal */ vec3 d = reflectedLight.directDiffuse; float m = max(d.r, max(d.g, d.b)), top = .24; if (m > top) reflectedLight.directDiffuse = d * (top + .38 * (1. - exp(-(m - top) / 1.5))) / m; reflectedLight.directDiffuse.r = min(reflectedLight.directDiffuse.r, reflectedLight.directDiffuse.g * 2.9 + .02); reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(.45)); }';
/** Light goes into skin and comes out redder a little further on, so the edge of a shadow on a face is warm, not grey. */
export function softSkin(m: T.Material) {
  if (m.userData.soft) return; m.userData.soft = true;
  const lit = T.ShaderChunk.lights_physical_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', 'vec3 irradiance = dotNL * directLight.color; vec3 through = clamp((dot(geometryNormal, directLight.direction) + vec3(.09, .042, .03)) / vec3(1.09, 1.042, 1.03), 0., 1.) * directLight.color;').replace('reflectedLight.directDiffuse += irradiance * diffuseBRDF', 'reflectedLight.directDiffuse += through * diffuseBRDF');
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', lit).replace('#include <lights_fragment_end>', TAME); }; m.customProgramCacheKey = () => 'skin';
}
/** What people wear. A light that only grazes the cloth lights no thread, so the edge of a sleeve has no jagged bright seam where the shadow picture ends. */
export function softCloth(m: T.Material) {
  if (m.userData.soft || !(m as T.MeshStandardMaterial).isMeshStandardMaterial || m.transparent) return; m.userData.soft = true; const was = m.onBeforeCompile, key = m.customProgramCacheKey();
  const lit = T.ShaderChunk.lights_physical_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', 'vec3 irradiance = dotNL * smoothstep(.03, .46, dotNL) * directLight.color;');
  m.onBeforeCompile = (s, r) => { was.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', lit).replace('#include <lights_fragment_end>', TAME.replace(/reflectedLight\.directDiffuse\.r = [^;]+;/, '').replace('vec3(.45)', 'vec3(.09)')); }; m.customProgramCacheKey = () => key + 'cloth';
}
