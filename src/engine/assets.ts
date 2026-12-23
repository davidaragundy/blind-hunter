/** Everything that comes over the network. Kept once, handed out as often as needed. */
import * as T from 'three'; import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'; import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'; import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'; import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh'; import { tier } from '../settings'; import { lit } from './baked';
T.Mesh.prototype.raycast = acceleratedRaycast;
export const BASE = import.meta.env.BASE_URL + 'assets/';
/** Some browsers crash on packed pictures. When that happens once, this visit uses plain ones at half the size. */
export const careful = { get on() { try { return sessionStorage.getItem('careful') === '1'; } catch { return false; } }, retry() { try { if (this.on) return false; sessionStorage.setItem('careful', '1'); } catch { return false; } location.reload(); return true; } };
export type PropInfo = { file: string; min: number[]; max: number[] };
/** Metres one repeat of each scan covers is already in the meshes' UVs; this is how each one is toned. */
const TONE: Record<string, number[]> = { rusty_metal_02: [.3, .27, .26], rough_plaster_brick_02: [.8, .84, .86], weathered_brown_planks: [.62, .64, .66], old_planks_02: [.75, .78, .8], dark_wooden_planks: [.8, .82, .85] };
/** Words that belong to the world: text|WHAT IT SAYS|burn. burn: singed into wood. ink: by hand on paper. paint: brushed. print: on card. A slash starts a new line. The proportions of the card come after another bar. */
function written(full: string) {
  const [, says, how = 'print', ratio = '2'] = full.split('|'), r = +ratio, W = r >= 1 ? 512 : 512 * r | 0, H = r >= 1 ? 512 / r | 0 : 512, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')!, lines = says.split('/'), paper = how === 'ink' || how === 'print'; let seed = says.length * 7.13; const rnd = () => (seed = (seed * 16807 + 11) % 2147483647) / 2147483647;
  if (paper) { x.fillStyle = how === 'ink' ? '#c9b994' : '#cfc7b2'; x.fillRect(0, 0, W, H); for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(90,60,20,${rnd() * .05})`; x.beginPath(); x.arc(rnd() * W, rnd() * H, rnd() * 26, 0, 7); x.fill(); } }
  const font = how === 'scrawl' ? '400 PXpx "Homemade Apple", cursive' : how === 'ink' ? 'italic 400 PXpx "Snell Roundhand", "Segoe Script", "Bradley Hand", cursive' : how === 'print' ? '600 PXpx Georgia, serif' : '700 PXpx "Courier New", monospace'; let px = H / (lines.length + (paper ? .8 : .1)) * (paper ? .72 : .95); const fit = () => { x.font = font.replace('PX', String(px)); return Math.max(...lines.map((l) => x.measureText(l).width)); }; while (fit() > W * (paper ? .88 : .96)) px *= .94;
  x.textBaseline = 'middle'; x.textAlign = 'center'; lines.forEach((l, i) => { const y = H / 2 + (i - (lines.length - 1) / 2) * px * 1.25; if (how === 'burn') { for (const [w, a] of [[px * .2, .12], [px * .12, .3], [px * .05, .9]]) { x.lineWidth = w; x.lineJoin = 'round'; x.strokeStyle = `rgba(${a > .5 ? '12,6,3' : '40,18,6'},${a})`; x.strokeText(l, W / 2, y); } x.fillStyle = 'rgba(8,4,2,.95)'; x.fillText(l, W / 2, y); } else { let at = W / 2 - x.measureText(l).width / 2; x.textAlign = 'left'; for (const ch of l) { const w = x.measureText(ch).width; x.save(); x.translate(at, y + (rnd() - .5) * px * (how === 'print' ? 0 : .08)); x.rotate((rnd() - .5) * (how === 'print' ? 0 : .07)); x.fillStyle = how === 'paint' ? `rgba(222,216,200,${.75 + rnd() * .2})` : how === 'scrawl' ? `rgba(24,19,16,${.6 + rnd() * .35})` : how === 'red' ? `rgba(110,18,14,${.7 + rnd() * .3})` : how === 'ink' ? `rgba(28,26,52,${.7 + rnd() * .3})` : 'rgba(30,26,24,.92)'; x.fillText(ch, 0, 0); x.restore(); at += w; } x.textAlign = 'center'; } });
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; t.flipY = false; return new T.MeshStandardMaterial({ name: full, map: t, roughness: how === 'burn' ? .9 : .75, transparent: !paper, depthWrite: paper, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
}
export class Assets {
  private ktx: KTX2Loader; private gltf: GLTFLoader; private files = new Map<string, Promise<any>>(); private mats = new Map<string, T.MeshStandardMaterial>();
  props: Record<string, PropInfo> = {}; total = 0; done = 0; onProgress = () => {}; private near = tier() === 'low' || careful.on ? 1 : 0;
  constructor(private gl: T.WebGLRenderer) {
    this.ktx = new KTX2Loader().setTranscoderPath(import.meta.env.BASE_URL + 'basis/').detectSupport(gl); if (tier() !== 'high') this.ktx.setWorkerLimit(2); if (careful.on) for (const k in (this.ktx as any).workerConfig) (this.ktx as any).workerConfig[k] = false;
    this.gltf = new GLTFLoader().setKTX2Loader(this.ktx).setMeshoptDecoder(MeshoptDecoder);
  }
  /** What the place now open is made of. Everything else that came with a place is let go by sweep(), or a phone would carry the whole house by the end. */ private mark = new Set<string>();
  /** A new place begins: from here on, count what it uses. */ begin() { this.mark.clear(); }
  /** Lets go of every wall, prop and light this place did not ask for. Nothing may still be using it: a picture's own data is gone once it has been drawn. */
  sweep() {
    for (const [k, m] of this.mats) if (!this.mark.has('m:' + k)) { this.mats.delete(k); m.dispose(); }
    for (const [k, p] of this.files) {
      if (this.mark.has(k) || k === 'surfaces/grime.jpg' || !/^((props|people)\/.+\.glb|surfaces\/.+|scan:.+|[a-z]+\.glb|b:[a-z]+\.light)$/.test(k) || /^(gun|revolver)\.glb$/.test(k)) continue; this.files.delete(k); this.total--; this.done--;
      void p.then((g: any) => { if (g?.isTexture) return g.dispose(); g?.scene?.traverse((o: any) => { if (!o.isMesh) return; o.geometry.dispose(); o.userData.plain?.dispose(); for (const v of Object.values(o.material)) if ((v as any)?.isTexture) (v as T.Texture).dispose(); o.material.dispose(); }); }, () => {});
    }
  }
  private once<X>(key: string, make: () => Promise<X>): Promise<X> { this.mark.add(key); let p = this.files.get(key); if (!p) { this.total++; p = make().finally(() => { this.done++; this.onProgress(); }); this.files.set(key, p); } return p; }
  json = (f: string) => this.once(f, () => fetch(BASE + f).then((r) => { if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); }));
  bytes = (f: string) => this.once('b:' + f, () => fetch(BASE + f).then((r) => { if (!r.ok) throw new Error(f + ' ' + r.status); return r.arrayBuffer(); }).then((b) => new DataView(b).getUint16(0) === 0x1f8b ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b));
  private sharp(t: T.Texture) { t.anisotropy = Math.min(tier() === 'high' ? 8 : 4, this.gl.capabilities.getMaxAnisotropy()); if (t.mipmaps?.length) t.onUpdate = () => { for (const m of t.mipmaps!) (m as any).data = null; }; /* once the graphics card has it, the page need not keep it as well */ if (this.near && t.mipmaps && t.mipmaps.length > 3) { t.mipmaps = t.mipmaps.slice(1); (t as any).image = { width: (t as any).image.width >> 1, height: (t as any).image.height >> 1 }; } return t; }
  model = (f: string): Promise<GLTF> => this.once(f, async () => this.tidy(await this.gltf.loadAsync(BASE + f)));
  private tidy(g: GLTF) { g.scene.traverse((o: any) => { if (o.isSkinnedMesh) wide(o.geometry); if (o.isMesh) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) if (o.material[k] && !o.material[k].userData.ok) { o.material[k].userData.ok = true; this.sharp(o.material[k]); } }); return g; }
  tex = (f: string, color = true): Promise<T.Texture> => this.once(f, async () => { const t = await new T.TextureLoader().loadAsync(BASE + f); t.colorSpace = color ? T.SRGBColorSpace : T.NoColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; return t; });
  scan = (f: string) => this.once('scan:' + f, async () => { const t = this.sharp(await this.ktx.loadAsync(BASE + 'surfaces/' + f + '.ktx2')); t.wrapS = t.wrapT = T.RepeatWrapping; return t; });
  /** A wall, floor or wood scan, dirtied unevenly so the repeat never shows. wet: puddles where the floor dips. */
  async surface(full: string, wet = false) {
    const [name, tint] = full.split('@');
    const key = full + (wet ? '+wet' : ''), had = this.mats.get(key); this.mark.add('m:' + key); if (had) { for (const c of 'cna') this.mark.add(`scan:${name}_${c}`); return had; }
    if (name === 'glass') { const g = new T.MeshStandardMaterial({ name: key, color: 0x20261f, roughness: .06, metalness: 0, transparent: true, opacity: .3, side: T.DoubleSide, depthWrite: false }); this.mats.set(key, g); return lit(g); }
    if (name === 'glow') { const [r, g, b] = (tint ?? '1,1,1').split(',').map(Number), w = new T.MeshBasicMaterial({ name: key, color: new T.Color(r, g, b) }); this.mats.set(key, w as any); return w as any as T.MeshStandardMaterial; }
    if (name.startsWith('image|')) { /* a picture out of public/assets, on a card */ const t = await new T.TextureLoader().loadAsync(BASE + name.slice(6)); t.colorSpace = T.SRGBColorSpace; t.flipY = false; t.anisotropy = 4; const w = new T.MeshStandardMaterial({ name: key, map: t, roughness: .45 }); this.mats.set(key, w); return lit(w); }
    if (name.startsWith('text|')) { if (/\|scrawl\|/.test(full)) await document.fonts.load('40px "Homemade Apple"', 'Abc').catch(() => {}); const w = written(full); this.mats.set(key, w); return lit(w); }
    if (name === 'plain' || name === 'wax') { const [r, g, b, rough = .8, metal = 0] = (tint ?? '.8,.8,.8').split(',').map(Number), w = new T.MeshStandardMaterial({ name: key, color: new T.Color(r, g, b), roughness: rough, metalness: metal }); if (name === 'wax') w.emissive.setRGB(r * .16, g * .07, b * .02); this.mats.set(key, w); return lit(w); }
    const m = new T.MeshStandardMaterial({ name: key, color: new T.Color(...((tint?.split(',').map(Number) ?? TONE[name] ?? [1, 1, 1]) as [number, number, number])), roughness: 1, metalness: name === 'rusty_metal_02' ? .8 : 0 }); this.mats.set(key, m); m.normalScale.set(1, -1);
    const [c, n, a, g] = await Promise.all([this.scan(name + '_c'), this.scan(name + '_n'), this.scan(name + '_a'), this.tex('surfaces/grime.jpg', false)]); c.colorSpace = T.SRGBColorSpace; m.map = c; m.normalMap = n; m.roughnessMap = m.aoMap = a; m.needsUpdate = true;
    m.onBeforeCompile = (s) => {
      s.uniforms.grime = { value: g }; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D grime; float wetness = 0.;')
        .replace('#include <map_fragment>', `#include <map_fragment>\nfloat gr = texture2D(grime, vMapUv * .293).r; diffuseColor.rgb *= mix(.42, 1.12, smoothstep(.32, .62, gr));${wet ? 'wetness = smoothstep(.50, .43, texture2D(grime, vMapUv * .81 + .37).r); diffuseColor.rgb *= mix(1., .5, wetness);' : ''}`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .06, wetness);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, wetness * .96));');
    }; m.customProgramCacheKey = () => wet ? 'wet' : 'dry'; return lit(m);
  }
  /** One named piece out of a scanned prop, ready to place. */
  async prop(name: string): Promise<T.Mesh[]> {
    const i = this.props[name]; if (!i) throw new Error('no prop ' + name); const g = await this.model(`props/${i.file}.glb`), out: T.Mesh[] = [];
    const main = g.scene.getObjectByName(T.PropertyBinding.sanitizeNodeName(name)); main?.traverse((o: any) => { if (o.isMesh) out.push(o); }); g.scene.traverse((k: any) => { if (k !== main && k.userData.name === name) k.traverse((o: any) => { if (o.isMesh && !out.includes(o)) { o.userData.extra = true; out.push(o); } }); }); /* some props are several pieces of one name; only the first is in the baked light */ if (!out.length) throw new Error('empty prop ' + name);
    g.scene.updateMatrixWorld(true);
    return out.map((o) => { if (!o.userData.baked) { o.geometry = plain(o.geometry, o.matrixWorld); o.userData.baked = true; (o.material as T.MeshStandardMaterial).side = (o.material as T.MeshStandardMaterial).alphaTest ? T.DoubleSide : T.FrontSide; const k = o.material as T.MeshStandardMaterial; if (k.transparent && !(k as any).transmission && /glass/i.test(k.name)) { k.opacity = .16; k.depthWrite = false; k.metalness = 0; k.roughness = .12; } lit(k); } const m = new T.Mesh(o.geometry, o.material); m.userData.extra = o.userData.extra; return m; });
  }
}
/** Unpacks a body's small packed numbers in place: iPhone Safari can misread them. */
function wide(g: T.BufferGeometry) { for (const k of ['position', 'normal', 'uv', 'skinWeight']) { const a = g.getAttribute(k); if (!a || (a.array instanceof Float32Array && !(a as any).isInterleavedBufferAttribute)) continue; const f = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c); g.setAttribute(k, new T.BufferAttribute(f, a.itemSize)); } const j = g.getAttribute('skinIndex'); if (j) { const u = new Uint16Array(j.count * 4); for (let i = 0; i < j.count; i++) for (let c = 0; c < 4; c++) u[i * 4 + c] = j.getComponent(i, c); g.setAttribute('skinIndex', new T.BufferAttribute(u, 4)); } }
/** Small packed numbers save download, but physics and hit tests want plain ones, already in place. */
export function plain(g: T.BufferGeometry, m?: T.Matrix4) {
  const o = new T.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) { const a = g.getAttribute(k); if (!a) continue; const f = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c); o.setAttribute(k, new T.BufferAttribute(f, a.itemSize)); }
  o.setIndex(g.index!.clone()); if (m) o.applyMatrix4(m); o.computeBoundingBox(); o.computeBoundingSphere(); (o as any).boundsTree = new MeshBVH(o); return o;
}
