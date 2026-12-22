/** Everything that comes over the network. Kept once, handed out as often as needed. */
import * as T from 'three'; import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'; import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'; import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'; import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh'; import { tier } from '../settings';
T.Mesh.prototype.raycast = acceleratedRaycast;
export const BASE = import.meta.env.BASE_URL + 'assets/';
/** Some browsers crash on packed pictures. When that happens once, this visit uses plain ones at half the size. */
export const careful = { get on() { try { return sessionStorage.getItem('careful') === '1'; } catch { return false; } }, retry() { try { if (this.on) return false; sessionStorage.setItem('careful', '1'); } catch { return false; } location.reload(); return true; } };
export type PropInfo = { file: string; min: number[]; max: number[] };
/** Metres one repeat of each scan covers is already in the meshes' UVs; this is how each one is toned. */
const TONE: Record<string, number[]> = { rusty_metal_02: [.3, .27, .26], rough_plaster_brick_02: [.8, .84, .86], weathered_brown_planks: [.62, .64, .66], old_planks_02: [.75, .78, .8], dark_wooden_planks: [.8, .82, .85] };
export class Assets {
  private ktx: KTX2Loader; private gltf: GLTFLoader; private files = new Map<string, Promise<any>>(); private mats = new Map<string, T.MeshStandardMaterial>();
  props: Record<string, PropInfo> = {}; total = 0; done = 0; onProgress = () => {}; private near = tier() === 'low' || careful.on ? 1 : 0;
  constructor(private gl: T.WebGLRenderer) {
    this.ktx = new KTX2Loader().setTranscoderPath(import.meta.env.BASE_URL + 'basis/').detectSupport(gl); if (tier() !== 'high') this.ktx.setWorkerLimit(2); if (careful.on) for (const k in (this.ktx as any).workerConfig) (this.ktx as any).workerConfig[k] = false;
    this.gltf = new GLTFLoader().setKTX2Loader(this.ktx).setMeshoptDecoder(MeshoptDecoder);
  }
  private once<X>(key: string, make: () => Promise<X>): Promise<X> { let p = this.files.get(key); if (!p) { this.total++; p = make().finally(() => { this.done++; this.onProgress(); }); this.files.set(key, p); } return p; }
  json = (f: string) => this.once(f, () => fetch(BASE + f).then((r) => { if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); }));
  bytes = (f: string) => this.once('b:' + f, () => fetch(BASE + f).then((r) => { if (!r.ok) throw new Error(f + ' ' + r.status); return r.arrayBuffer(); }));
  private sharp(t: T.Texture) { t.anisotropy = Math.min(tier() === 'high' ? 8 : 4, this.gl.capabilities.getMaxAnisotropy()); if (this.near && t.mipmaps && t.mipmaps.length > 3) { t.mipmaps = t.mipmaps.slice(1); (t as any).image = { width: (t as any).image.width >> 1, height: (t as any).image.height >> 1 }; } return t; }
  model = (f: string): Promise<GLTF> => this.once(f, async () => this.tidy(await this.gltf.loadAsync(BASE + f)));
  /** The licence of some models forbids handing them out loose, so those files are not plain ones. */
  sealed = (f: string): Promise<GLTF> => this.once(f, async () => { const b = new Uint8Array((await this.raw(f)).slice(0)); let k = 0x5f3759df; for (let i = 0; i < b.length; i++) { k = (Math.imul(k, 1664525) + 1013904223) | 0; b[i] ^= k >>> 24; } return this.tidy(await this.gltf.parseAsync(b.buffer, '')); });
  private raw = (f: string) => fetch(BASE + f).then((r) => { if (!r.ok || r.headers.get('content-type')?.includes('html')) throw new Error(f + ' is missing'); return r.arrayBuffer(); });
  private tidy(g: GLTF) { g.scene.traverse((o: any) => { if (o.isSkinnedMesh) wide(o.geometry); if (o.isMesh) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) if (o.material[k] && !o.material[k].userData.ok) { o.material[k].userData.ok = true; this.sharp(o.material[k]); } }); return g; }
  tex = (f: string, color = true): Promise<T.Texture> => this.once(f, async () => { const t = await new T.TextureLoader().loadAsync(BASE + f); t.colorSpace = color ? T.SRGBColorSpace : T.NoColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; return t; });
  scan = (f: string) => this.once(f, async () => { const t = this.sharp(await this.ktx.loadAsync(BASE + 'surfaces/' + f + '.ktx2')); t.wrapS = t.wrapT = T.RepeatWrapping; return t; });
  /** A wall, floor or wood scan, dirtied unevenly so the repeat never shows. wet: puddles where the floor dips. */
  async surface(name: string, wet = false) {
    const key = name + (wet ? '+wet' : ''), had = this.mats.get(key); if (had) return had;
    const m = new T.MeshStandardMaterial({ name: key, color: new T.Color(...((TONE[name] ?? [1, 1, 1]) as [number, number, number])), roughness: 1, metalness: name === 'rusty_metal_02' ? .8 : 0 }); this.mats.set(key, m); m.normalScale.set(1, -1);
    const [c, n, a, g] = await Promise.all([this.scan(name + '_c'), this.scan(name + '_n'), this.scan(name + '_a'), this.tex('surfaces/grime.jpg', false)]); c.colorSpace = T.SRGBColorSpace; m.map = c; m.normalMap = n; m.roughnessMap = m.aoMap = a; m.needsUpdate = true;
    m.onBeforeCompile = (s) => {
      s.uniforms.grime = { value: g }; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D grime; float wetness = 0.;')
        .replace('#include <map_fragment>', `#include <map_fragment>\nfloat gr = texture2D(grime, vMapUv * .293).r; diffuseColor.rgb *= mix(.42, 1.12, smoothstep(.32, .62, gr));${wet ? 'wetness = smoothstep(.50, .43, texture2D(grime, vMapUv * .81 + .37).r); diffuseColor.rgb *= mix(1., .5, wetness);' : ''}`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .06, wetness);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, wetness * .96));');
    }; m.customProgramCacheKey = () => wet ? 'wet' : 'dry'; return m;
  }
  /** One named piece out of a scanned prop, ready to place. */
  async prop(name: string): Promise<T.Mesh[]> {
    const i = this.props[name]; if (!i) throw new Error('no prop ' + name); const g = await this.model(`props/${i.file}.glb`), out: T.Mesh[] = [], want = T.PropertyBinding.sanitizeNodeName(name);
    const root = g.scene.getObjectByName(want); root?.traverse((o: any) => { if (o.isMesh) out.push(o); }); if (!out.length) throw new Error('empty prop ' + name);
    g.scene.updateMatrixWorld(true);
    return out.map((o) => { if (!o.userData.baked) { o.geometry = plain(o.geometry, o.matrixWorld); o.userData.baked = true; (o.material as T.MeshStandardMaterial).side = T.FrontSide; } const m = new T.Mesh(o.geometry, o.material); return m; });
  }
}
/** Unpacks a body's small packed numbers in place: iPhone Safari can misread them. */
function wide(g: T.BufferGeometry) { for (const k of ['position', 'normal', 'uv', 'skinWeight']) { const a = g.getAttribute(k); if (!a || (a.array instanceof Float32Array && !(a as any).isInterleavedBufferAttribute)) continue; const f = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c); g.setAttribute(k, new T.BufferAttribute(f, a.itemSize)); } const j = g.getAttribute('skinIndex'); if (j) { const u = new Uint16Array(j.count * 4); for (let i = 0; i < j.count; i++) for (let c = 0; c < 4; c++) u[i * 4 + c] = j.getComponent(i, c); g.setAttribute('skinIndex', new T.BufferAttribute(u, 4)); } }
/** Small packed numbers save download, but physics and hit tests want plain ones, already in place. */
export function plain(g: T.BufferGeometry, m?: T.Matrix4) {
  const o = new T.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) { const a = g.getAttribute(k); if (!a) continue; const f = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c); o.setAttribute(k, new T.BufferAttribute(f, a.itemSize)); }
  o.setIndex(g.index!.clone()); if (m) o.applyMatrix4(m); o.computeBoundingBox(); o.computeBoundingSphere(); (o as any).boundsTree = new MeshBVH(o); return o;
}
