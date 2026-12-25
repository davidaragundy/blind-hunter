/** The picture: a dark world lit only by what you carry, the gun drawn over it, then contact shade, glow and grading. */
import * as T from 'three'; import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'; import { onSettings, settings, tier, weak } from '../settings'; import { clamp } from './maths'; import { Spares } from './spares';
const vs = 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }';
/** The player's own brightness, as a power: under 1 opens up the darkest places and leaves the lamps alone. */ export const lifted = (b = settings.light) => 2 ** ((1 - b) * .9);
const pass = (fs: string, uniforms: Record<string, any>, defines = {}) => new FullScreenQuad(new T.ShaderMaterial({ vertexShader: vs, fragmentShader: 'varying vec2 v;\n' + fs, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])), defines, depthTest: false, depthWrite: false, toneMapped: false }));
const u = (p: FullScreenQuad) => (p.material as T.ShaderMaterial).uniforms;
export const QUALITY = { low: { ratio: 1, max: 0.75e6, msaa: 0, ao: false, shadow: 512, flash: 256, glow: 4 }, medium: { ratio: 2, max: 1.5e6, msaa: 4, ao: false, shadow: 1024, flash: 512, glow: 5 }, high: { ratio: 2, max: 4.2e6, msaa: 4, ao: true, shadow: 2048, flash: 1024, glow: 6 } };
type Q = { ratio: number; max: number; msaa: number; ao: boolean; shadow: number; flash: number; glow: number };
/** What Auto comes down by when a machine cannot keep up, a step at a time: first sharpness nobody misses, then contact shade, then edges. max is how many dots are drawn. */
const step = (q: Q, max: number, msaa = q.msaa, shadow = q.shadow, ao = false): Q => ({ ...q, max, msaa, ao, shadow, flash: Math.min(q.flash, shadow / 2), glow: max < 1e6 ? 4 : 5 });
const STEPS: Record<'low' | 'medium' | 'high', Q[]> = { low: [QUALITY.low, step(QUALITY.low, .5e6), step(QUALITY.low, .33e6)], medium: [QUALITY.medium, step(QUALITY.medium, 1.1e6), step(QUALITY.medium, .8e6, 2), step(QUALITY.medium, .55e6, 0, 512), step(QUALITY.medium, .38e6, 0, 512)], high: [QUALITY.high, { ...QUALITY.high, max: 2.2e6 }, step(QUALITY.high, 1.8e6, 4, 1024), step(QUALITY.high, 1.3e6, 2, 1024), step(QUALITY.high, .85e6, 0, 512), step(QUALITY.high, .5e6, 0, 512), step(QUALITY.high, .33e6, 0, 512)] };
/** Auto never goes above this: drawing every dot of a sharp laptop screen doubles the work for a difference nobody sees in the dark, and sets the fans going. Who picks High himself still gets every dot. */ const top = () => settings.quality === 'auto' && tier() === 'high' ? 1 : 0;
/** Where to begin on a machine that was never here before, by the name of its graphics. A wrong guess is put right within seconds. */
const guess = (gl: T.WebGLRenderer) => { if (navigator.webdriver) return 0; try { const c = gl.getContext(), x = c.getExtension('WEBGL_debug_renderer_info'), n = String(c.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : c.RENDERER)); return /swiftshader|llvmpipe|basic render|software/i.test(n) ? 9 : /intel.*\b(hd|uhd)\b|adreno.*\b[2-5]\d\d\b|mali-(t|g5)|powervr/i.test(n) ? 3 : /iris|radeon.*graphics|geforce.*\b(mx|[6-9]\d\dm)/i.test(n) ? 2 : 0; } catch { return 0; } };
export class View {
  gl: T.WebGLRenderer; world = new T.Scene(); hands = new T.Scene(); cam = new T.PerspectiveCamera(78, 1, .03, 60); /** Looks from the same place through a longer lens, so what you hold is not stretched. */ near = new T.PerspectiveCamera(54, 1, .02, 12); /** Keeps the number of lights the same. */ spares = new Spares(this.world); q: Q = QUALITY[tier()];
  /** What the player feels: pain closes in from the edges, fade is black. */
  feel = { pain: 0, fade: 1, exposure: 1 }; private a: T.WebGLRenderTarget; private b: T.WebGLRenderTarget; private ao: T.WebGLRenderTarget; private ao2: T.WebGLRenderTarget; private glow: T.WebGLRenderTarget[] = []; scale = 1; frame = 0; /** How many steps down from the best. */ at = 0; private took: number[] = []; private before = 0; private good = 0; private wait = 0; private fell: { from: number; ms: number } | null = null; private failed = new Map<number, number>(); private shades: { l: T.Light; size: (q: Q) => number }[] = []; /** The picture was thrown away, by turning the phone for example. */ stale = false;
  private shade = pass(`uniform sampler2D d; uniform mat4 ip; uniform mat4 p; uniform vec2 px;
    vec3 at(vec2 c) { vec4 q = ip * vec4(c * 2. - 1., texture2D(d, c).r * 2. - 1., 1.); return q.xyz / q.w; }
    void main() { vec3 P = at(v); if (P.z < -14.) { gl_FragColor = vec4(1.); return; } vec3 r = at(v + vec2(px.x, 0.)) - P, l = P - at(v - vec2(px.x, 0.)), t = at(v + vec2(0., px.y)) - P, b = P - at(v - vec2(0., px.y)); vec3 N = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
      float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), o = 0., R = .38, s = min(R * p[1][1] * .5 / -P.z, .25);
      for (int i = 0; i < 12; i++) { float f = (float(i) + n) / 12., h = 6.2832 * (float(i) * .618034 + n); vec2 c = v + vec2(cos(h) * p[0][0] / p[1][1], sin(h)) * s * (f * f + .02); vec3 D = at(c) - P; float L = length(D); o += max(0., dot(N, D / L) - .12) * smoothstep(R, R * .2, L); }
      gl_FragColor = vec4(clamp(1. - o / 12. * 2.1, 0., 1.)); }`, { d: null, ip: new T.Matrix4(), p: new T.Matrix4(), px: new T.Vector2() });
  private soft = pass(`uniform sampler2D t, d; uniform vec2 px; uniform float near, far; float z(vec2 c) { float q = texture2D(d, c).r; return near * far / (far - q * (far - near)); }
    void main() { float Z = z(v), s = 0., w = 0.; for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) { vec2 c = v + vec2(i, j) * px; float k = exp(-abs(z(c) - Z) * 30.); s += texture2D(t, c).r * k; w += k; } gl_FragColor = vec4(s / w); }`, { t: null, d: null, px: new T.Vector2(), near: .03, far: 60 });
  private down = pass(`uniform sampler2D t, b; uniform vec2 px; uniform float first, hasB; vec3 s(vec2 o) { vec3 c = texture2D(t, v + o * px).rgb; if (hasB > .5) { vec4 h = texture2D(b, v + o * px); c = c * (1. - h.a) + h.rgb; } return min(c, vec3(40.)); }
    void main() { vec3 c = s(vec2(0.)) * .25 + (s(vec2(-1., -1.)) + s(vec2(1., -1.)) + s(vec2(-1., 1.)) + s(vec2(1., 1.))) * .125 + (s(vec2(-2., 0.)) + s(vec2(2., 0.)) + s(vec2(0., -2.)) + s(vec2(0., 2.))) * .0625; if (first > .5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(.5, 2.2, l); } gl_FragColor = vec4(c, 1.); }`, { t: null, b: null, px: new T.Vector2(), first: 0, hasB: 0 });
  private rise = pass(`uniform sampler2D t; uniform vec2 px; void main() { vec3 c = texture2D(t, v).rgb * .25; for (int i = 0; i < 4; i++) { vec2 o = i == 0 ? vec2(1., 0.) : i == 1 ? vec2(-1., 0.) : i == 2 ? vec2(0., 1.) : vec2(0., -1.); c += texture2D(t, v + o * px).rgb * .125 + texture2D(t, v + (o + o.yx) * px).rgb * .0625; } gl_FragColor = vec4(c, 1.); }`, { t: null, px: new T.Vector2() });
  private last = pass(`uniform sampler2D a, b, o, g; uniform float hasAo, hasB, pain, fade, exposure, aspect, lift;
    vec3 film(vec3 c) { c = mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777) * c; c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081); return clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * c, 0., 1.); }
    void main() { vec3 c = texture2D(a, v).rgb; if (hasAo > .5) c *= mix(vec3(1.), vec3(pow(texture2D(o, v).r, 1.25)), .85); if (hasB > .5) { vec4 h = texture2D(b, v); c = c * (1. - h.a) + h.rgb; } c += texture2D(g, v).rgb * .05;
      vec2 e = (v - .5) * vec2(mix(1., aspect, .35), 1.); float d = dot(e, e); c *= exp(-d * (1.5 + 5. * pain)) * exposure; c *= mix(vec3(1.), vec3(1., .42, .36), pain * (.35 + d)); float y = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(y), c, .8 + pain * .2);
      c = pow(film(c), vec3(lift)) * fade; c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c)); float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); gl_FragColor = vec4(c + (n - .5) / 255., 1.); }`, { a: null, b: null, o: null, g: null, hasAo: 0, hasB: 0, pain: 0, fade: 1, exposure: 1, aspect: 1, lift: 1 });
  constructor(canvas: HTMLCanvasElement) {
    this.gl = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); const g = this.gl; g.autoClear = false; g.toneMapping = T.NoToneMapping; g.outputColorSpace = T.LinearSRGBColorSpace; g.shadowMap.enabled = true; g.shadowMap.type = T.PCFShadowMap; g.setClearColor(0, 0); g.info.autoReset = false;
    this.world.background = new T.Color(0); this.set(settings.quality === 'auto' ? weak.at(tier()) ?? guess(g) : 0); addEventListener('resize', () => this.size()); let had = settings.quality; onSettings(() => { if (settings.quality === had) return; had = settings.quality; this.scale = 1; this.failed.clear(); this.set(0); });
  }
  size() {
    this.stale = true;    const w = innerWidth, h = innerHeight, q = this.q, r = Math.min(devicePixelRatio, q.ratio, Math.sqrt(q.max / (w * h))) * this.scale, W = Math.max(2, Math.round(w * r)), H = Math.max(2, Math.round(h * r)); this.gl.setPixelRatio(1); this.gl.setSize(W, H, false); this.cam.aspect = this.near.aspect = w / h; this.cam.updateProjectionMatrix(); this.near.updateProjectionMatrix();
    for (const t of [this.a, this.b, this.ao, this.ao2, ...this.glow]) { t?.depthTexture?.dispose(); t?.dispose(); } const make = (w: number, h: number, o = {}) => new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, depthBuffer: false, ...o });
    this.a = make(W, H, { depthBuffer: true, samples: q.msaa, ...(q.ao && { depthTexture: new T.DepthTexture(W, H, T.UnsignedIntType) }) }); if (q.ao) { this.b = make(W, H, { depthBuffer: true, samples: q.msaa }); this.ao = make(W >> 1, H >> 1, { type: T.UnsignedByteType }); this.ao2 = this.ao.clone(); }
    this.glow = []; let gw = W >> 1, gh = H >> 1; for (let i = 0; i < q.glow; i++) { this.glow.push(make(Math.max(2, gw), Math.max(2, gh))); gw >>= 1; gh >>= 1; } u(this.last).aspect.value = w / h;
  }
  private draw(p: FullScreenQuad, to: T.WebGLRenderTarget | null) { this.gl.setRenderTarget(to); p.render(this.gl); }
  /** The first picture of a place only makes everything ready, and nobody sees it: a corner of it is enough. */ corner = false;
  render() {
    this.a.scissorTest = this.corner; this.a.scissor.set(0, 0, 8, 8); const g = this.gl, q = this.q, a = this.a, U = u(this.last); g.info.reset(); this.frame++; this.stale = false; this.spares.fit(); if (this.frame % 12 === 0) { this.spares.ready(g, this.world, this.cam); this.spares.ready(g, this.hands, this.near); } g.setRenderTarget(a); g.clear(); g.render(this.world, this.cam);
    if (q.ao) {
      const s = u(this.shade), px = [1 / this.ao.width, 1 / this.ao.height] as const; s.d.value = a.depthTexture; s.ip.value.copy(this.cam.projectionMatrixInverse); s.p.value.copy(this.cam.projectionMatrix); s.px.value.set(1 / a.width, 1 / a.height); this.draw(this.shade, this.ao);
      const k = u(this.soft); k.t.value = this.ao.texture; k.d.value = a.depthTexture; k.px.value.set(...px); this.draw(this.soft, this.ao2); g.setRenderTarget(this.b); g.clear(); g.render(this.hands, this.near); U.o.value = this.ao2.texture; U.b.value = this.b.texture;
    } else { g.setRenderTarget(a); g.clearDepth(); g.render(this.hands, this.near); }
    const d = u(this.down), r = u(this.rise); let src = a; this.glow.forEach((t, i) => { d.t.value = src.texture; d.px.value.set(1 / src.width, 1 / src.height); d.first.value = i ? 0 : 1; d.hasB.value = q.ao && !i ? 1 : 0; d.b.value = q.ao && !i ? this.b.texture : null; this.draw(this.down, t); src = t; });
    const m = this.rise.material as T.ShaderMaterial; m.blending = T.AdditiveBlending; m.transparent = true; for (let i = this.glow.length - 1; i > 0; i--) { r.t.value = this.glow[i].texture; r.px.value.set(1 / this.glow[i].width, 1 / this.glow[i].height); this.draw(this.rise, this.glow[i - 1]); }
    U.a.value = a.texture; U.g.value = this.glow[0].texture; U.hasAo.value = U.hasB.value = q.ao ? 1 : 0; U.pain.value = this.feel.pain; U.fade.value = 1 - clamp(this.feel.fade); U.exposure.value = this.feel.exposure; U.lift.value = lifted(); this.draw(this.last, null);
  }
  /** This light's shadows are drawn as finely as the machine can take. */
  fine(l: T.Light, size: (q: Q) => number) { this.shades.push({ l, size }); if (l instanceof T.PointLight) this.halves(l); }
  /** A flame throws its shadows six ways, and all six for every picture is most of the work in a room. So three are drawn anew for one picture and the other three for the next: every picture costs the same, and nobody sees a shadow that is a sixtieth of a second old. */
  /** Somebody moves right by the flame: his shadow falls on what is next to him, and has to keep up. */ close = false;
  private halves(l: T.PointLight) {
    const s = l.shadow, own = s.camera.layers, cam = this.cam.layers, each = s.getCamera.bind(s), wipe = this.gl.clear.bind(this.gl); let keep = false, all = true, map: unknown = null; const faced = new T.Quaternion();
    this.gl.clear = (c, d, t) => { if (keep) keep = false; else wipe(c, d, t); };
    own.mask = 1 << 30; /* not only the first layer, or three would look with the eye's own */
    s.getCamera = (face?: number) => { const f = face ?? 0; if (!f) { /* a quick turn takes the hand out of its own old shadow */ all = s.needsUpdate || s.map !== map || this.close || faced.angleTo(this.cam.quaternion) > .09; map = s.map; faced.copy(this.cam.quaternion); } keep = !all && (f & 1) !== (this.frame & 1); own.mask = keep ? 1 << 30 : cam.mask | 1 << 30; return each(face as never); };
  }
  /** This many steps down from the best this kind of machine starts with. */
  private set(n: number) {
    const all = STEPS[tier()]; this.at = clamp(n, top(), all.length - 1); this.q = all[this.at]; this.size(); this.took = []; this.wait = 20;
    for (const { l, size } of this.shades) { const s = (l as T.SpotLight).shadow, k = size(this.q); if (s.mapSize.x === k) continue; s.mapSize.set(k, k); s.map?.dispose(); s.map = null; s.needsUpdate = true; }
  }
  /** Keeps it smooth. When most frames come late it goes a step down, and stays there; after a good while it tries one up again. If going down does not help, the picture was not what held it up, and it goes back. */
  pace(now = performance.now()) {
    const dt = (now - this.before) / 1000; this.before = now; if (this.wait-- > 0 || dt > .4) return; this.took.push(dt); if (this.took.length < 40) return; const ms = this.took.sort((a, b) => a - b)[20] * 1000; this.took = []; const auto = settings.quality === 'auto', last = STEPS[tier()].length - 1;
    if (this.fell && ms > 19.5 && ms > this.fell.ms * .93 && (this.at - this.fell.from >= 2 || this.at === last)) { const back = this.fell.from; this.fell = null; this.good = 0; if (auto) { this.set(back); weak.keep(tier(), back); } this.wait = Infinity; return; }
    if (ms > 19.5) { this.good = 0; if (!auto) { if (this.scale > .56) { this.scale = Math.max(.55, this.scale - .15); this.size(); this.wait = 20; } return; } if (this.at >= last) return; this.failed.set(this.at, (this.failed.get(this.at) ?? 0) + 1); this.fell ??= { from: this.at, ms }; this.set(this.at + (ms > 60 ? 3 : ms > 38 ? 2 : 1)); weak.keep(tier(), this.at); return; }
    this.fell = null; if (ms > 17.6 || ++this.good < 24) return; this.good = 0; if (!auto) { if (this.scale < 1) { this.scale = Math.min(1, this.scale + .15); this.size(); this.wait = 20; } } else if (this.at > top() && (this.failed.get(this.at - 1) ?? 0) < 2) { this.set(this.at - 1); weak.keep(tier(), this.at); }
  }
}
