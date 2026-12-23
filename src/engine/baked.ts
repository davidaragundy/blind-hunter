/** Light that was worked out beforehand: how much arrives at every corner of the place, and mostly from where, so bumps and gloss still answer to it. Two sets: one that never changes, and one from open flames, which flickers. */
import * as T from 'three';
export type Sky = { zenith: number[]; horizon: number[]; /** How high the black hills stand, 0 for none. */ hills?: number; /** Where the last light is, x y z, and its colour. */ glow?: { dir: number[]; color: number[]; tight: number } };
/** Shared by every material: how bright the flames are right now, 1 on average. */
export const flame = { value: 1 }; /** How much of the light that never flickers is on. */ export const steady = { value: 1 };
const none = new T.Data3DTexture(new Uint8Array(4), 1, 1, 1); none.needsUpdate = true; /** Light in the air, for things without their own: four blocks on top of each other. */ const air = { value: none as T.Data3DTexture }, airAt = { value: new T.Vector4() }, airSize = { value: new T.Vector4(1, 1, 1, 1) }, airOn = { value: 0 };
const HEAD = `attribute vec3 light0; attribute vec4 way0; attribute vec3 light1; attribute vec4 way1; varying vec3 vL0; varying vec3 vL1; varying vec3 vW0; varying vec3 vW1; varying vec4 vAir;`;
/** Teaches a material to use it. Things without baked light get none, or what is in the air around them when `air` is set. */
/** Not a mark on the material itself: a copy would carry the mark but not the lesson. */ const taught = new WeakSet<T.Material>();
/** The same for everything in a body, a hand or a thing you carry. */
export function litAll(o: T.Object3D) { o.traverse((k: any) => { if (k.isMesh) for (const m of [k.material].flat()) if (m.isMeshStandardMaterial) lit(m); }); }
export function lit(m: T.MeshStandardMaterial) {
  if (taught.has(m)) return m; taught.add(m); const before = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m)();
  m.onBeforeCompile = (s, r) => {
    before?.call(m, s, r); Object.assign(s.uniforms, { flame, steady, air, airAt, airSize, airOn });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + HEAD).replace('#include <begin_vertex>', '#include <begin_vertex>\nvL0 = light0; vL1 = light1; vW0 = way0.xyz; vW1 = way1.xyz; vAir = vec4(0.);').replace('#include <project_vertex>', `#include <project_vertex>\n{ vec4 q = vec4(transformed, 1.); \n#ifdef USE_INSTANCING\n q = instanceMatrix * q; \n#endif\n vAir = vec4((modelMatrix * q).xyz, way0.w); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float flame, steady, airOn; uniform highp sampler3D air; uniform vec4 airAt, airSize; varying vec3 vL0; varying vec3 vL1; varying vec3 vW0; varying vec3 vW1; varying vec4 vAir;`).replace('void main() {', `
      void baked(vec3 root, vec3 way, float k, vec3 n, vec3 flatN, vec3 view, PhysicalMaterial mat, inout vec3 E, inout vec3 S) {
        vec3 e = root * root * 16. * k; float a = length(way); if (e.r + e.g + e.b < 1e-6) return; vec3 d = (viewMatrix * vec4(way, 0.)).xyz;
        e *= clamp((1. + 2. * dot(d, n)) / max(1. + 2. * dot(d, flatN), .35), .12, 2.4); E += e; if (a < .02) return; vec3 l = d / a; PhysicalMaterial q = mat; q.roughness = clamp(mat.roughness + (1. - a) * .45, .16, 1.); S += e * a * saturate(dot(n, l)) * BRDF_GGX(l, view, n, q); }
      vec3 block(vec3 g, float k) { return texture(air, vec3((g.x + .5) / airSize.x, (clamp(g.y, 0., airSize.y - 1.) + .5 + k * airSize.y) / (airSize.y * 4.), (g.z + .5) / airSize.z)).rgb; }
      void floating(float k, float on, vec3 n, vec3 view, PhysicalMaterial mat, inout vec3 E, inout vec3 S) {
        vec3 g = vec3((vAir.x - airAt.x) / airAt.z, (vAir.y - airAt.w) / airSize.w, (vAir.z - airAt.y) / airAt.z), e = block(g, k) * on; if (e.r + e.g + e.b < 1e-6) return; vec3 w = block(g, k + 1.); float a = min(length(w), 1.); vec3 d = (viewMatrix * vec4(w, 0.)).xyz;
        E += e * max(1. + 2. * dot(d, n), .08); if (a < .05) return; vec3 l = d / a; PhysicalMaterial q = mat; q.roughness = clamp(mat.roughness + (1. - a) * .45, .2, 1.); S += e * 4. * a * saturate(dot(n, l)) * BRDF_GGX(l, view, n, q); }
void main() {`)
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\nif (vAir.w > .5) { if (airOn > .5) { floating(0., steady, normal, geometryViewDir, material, irradiance, reflectedLight.directSpecular); floating(2., flame, normal, geometryViewDir, material, irradiance, reflectedLight.directSpecular); } } else { baked(vL0, vW0, steady, normal, nonPerturbedNormal, geometryViewDir, material, irradiance, reflectedLight.directSpecular); baked(vL1, vW1, flame, normal, nonPerturbedNormal, geometryViewDir, material, irradiance, reflectedLight.directSpecular); }');
  }; m.customProgramCacheKey = () => key + '+lit'; m.needsUpdate = true; return m;
}
/** The file: "BHL1", mesh count, vertices of each, then per vertex 3 half-size roots and 4 small directions for each set; then the grid of light in the air. */
export class Baked {
  private air: T.Data3DTexture | null = null; private own: T.BufferGeometry[] = []; close() { this.air?.dispose(); for (const g of this.own) g.dispose(); if (air.value === this.air) { air.value = none; airOn.value = 0; } flame.value = steady.value = 1; }
  constructor(b: ArrayBuffer, meshes: T.Mesh[]) {
    const d = new DataView(b), n = d.getUint32(4, true); if (n !== meshes.length) { console.warn('light was baked for another version of this place'); return; } let total = 0, o = 8 + n * 4; const counts = meshes.map((_, i) => d.getUint32(8 + i * 4, true)); for (const c of counts) total += c;
    if (counts.some((c, i) => c !== meshes[i].geometry.getAttribute('position').count)) { console.warn('light was baked for another version of this place'); return; }
    const sets = [0, 1].map(() => { const l = new Uint16Array(b, o, total * 4); o += total * 8; const w = new Int8Array(b, o, total * 4); o += total * 4; return { l, w }; }); let at = 0;
    meshes.forEach((m, i) => { const g = new T.BufferGeometry(), old = m.geometry; this.own.push(g); for (const k in old.attributes) g.setAttribute(k, old.attributes[k]); g.setIndex(old.index); g.boundingBox = old.boundingBox; g.boundingSphere = old.boundingSphere; (g as any).boundsTree = (old as any).boundsTree; const c = counts[i]; sets.forEach((s, k) => { g.setAttribute('light' + k, new T.BufferAttribute(s.l.subarray(at * 4, (at + c) * 4), 4, true)); g.setAttribute('way' + k, new T.BufferAttribute(s.w.subarray(at * 4, (at + c) * 4), 4, true)); }); m.geometry = g; at += c; });
    const [nx, ny, nz] = [0, 4, 8].map((k) => d.getUint32(o + k, true)), [x0, z0, step, y0, dy] = [12, 16, 20, 24, 28].map((k) => d.getFloat32(o + k, true)); o += 32; const from = new Uint16Array(b.slice(o, o + nx * ny * nz * 32)), to = new Uint16Array(nx * ny * 4 * nz * 4); // half floats
    for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) for (let k = 0; k < 4; k++) { const a = ((z * ny + y) * nx + x) * 16 + k * 4, t = ((z * ny * 4 + k * ny + y) * nx + x) * 4; for (let c = 0; c < 4; c++) to[t + c] = from[a + c]; }
    const t = new T.Data3DTexture(to, nx, ny * 4, nz); t.type = T.HalfFloatType; t.format = T.RGBAFormat; t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; this.air = t; air.value = t; airAt.value.set(x0, z0, step, y0); airSize.value.set(nx, ny, nz, dy); airOn.value = 1;
  }
}
/** The sky, the same one the light was worked out with. */
export function dome(s: Sky) {
  const g = s.glow, m = new T.Mesh(new T.SphereGeometry(50, 32, 16), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { zen: { value: new T.Vector3(...s.zenith) }, hor: { value: new T.Vector3(...s.horizon) }, dir: { value: new T.Vector3(...(g?.dir ?? [0, -1, 0])).normalize() }, col: { value: new T.Vector3(...(g?.color ?? [0, 0, 0])) }, tight: { value: g?.tight ?? 1 }, hills: { value: s.hills ?? 0 } },
    vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 zen, hor, dir, col; uniform float tight, hills; float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); } float nz(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
      void main() { vec3 v = normalize(d); float y = max(v.y, 0.); vec3 c = mix(hor, zen, sqrt(y)) + col * exp(-tight * (1. - dot(v, dir))); vec2 q = v.xz / (y + .18) * 1.7; float n = 0., a = .5; for (int i = 0; i < 5; i++) { n += a * nz(q); q = q * 2.03 + 7.; a *= .5; } c *= mix(.55, 1.25, smoothstep(.3, .75, n)); float az = atan(v.z, v.x); vec2 ring = normalize(v.xz + 1e-5); float far = hills * (.5 + .8 * nz(ring * 1.3 + 9.)), trees = hills * .5 * (.5 + .6 * nz(ring * 2.2 + 4.)) + .035 * hills * 6. * nz(vec2(az * 90., 2.)) * nz(vec2(az * 23., 7.)); if (hills > 0.) { c = mix(c, hor * .42, smoothstep(.004, -.004, v.y - far)); c = mix(c, hor * .12, smoothstep(.003, -.003, v.y - trees)); } gl_FragColor = vec4(v.y < -.02 && hills <= 0. ? hor * .25 : c, 1.); }` })); m.frustumCulled = false; m.renderOrder = -1; m.position.set(0, 0, 0); return m;
}
