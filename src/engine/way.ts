/** From one place to the next without a black screen. A few views are taken along the way he is walking, and a worker walks him through them (way.worker.ts) while this side is busy closing one place and building the other. The new place comes through once it is there. */
import * as T from 'three'; import type { View } from './view'; import { settings, tier } from '../settings'; import type { Frame, Held, Order, Walk } from './way.worker';
/** One view: where it was taken from and what was in it. */ export type Shot = { frame: Frame; held: Held | null };
export type Plan = { seconds: number; gap: number; first: number; flame: boolean; count: number };
/** How much more than the screen a view holds on each side, for his head to move in. */ export const WIDER = 1.16;
export class Way {
  private c: HTMLCanvasElement | null = null; private w: Worker | null = null; private broken = false; private say: Record<string, (() => void)[]> = {}; private still: HTMLCanvasElement | null = null; private began = 0; private plan: Plan | null = null;
  /** It is over the picture now. */ on = false; /** How long the last place took to get ready, in seconds. */ took = 0;
  constructor(private view: View) {}
  private heard(m: string) { return new Promise<void>((f) => { (this.say[m] ??= []).push(f); }); }
  private tell(o: Order, give: Transferable[] = []) { this.w?.postMessage(o, give); }
  private layer() { const c = document.createElement('canvas'); c.className = 'way'; c.style.opacity = '0'; this.view.gl.domElement.after(c); return c; }
  /** Sets the worker up. Call it early: the first time takes a moment. */
  ready() {
    if (this.w || this.broken) return; if (typeof Worker === 'undefined' || !('transferControlToOffscreen' in HTMLCanvasElement.prototype)) { this.broken = true; return; }
    try { this.c = this.layer(); const o = this.c.transferControlToOffscreen(); this.w = new Worker(new URL('./way.worker.ts', import.meta.url), { type: 'module' }); this.w.onerror = () => this.fail(); this.w.onmessage = (e: MessageEvent<string>) => { if (e.data === 'no') return this.fail(); const all = this.say[e.data] ?? []; this.say[e.data] = []; for (const f of all) f(); }; this.tell({ canvas: o, w: 0, h: 0 }, [o]); } catch { this.fail(); }
  }
  /** This browser can't: from now on the last picture itself moves on. */
  private fail() { this.broken = true; this.w?.terminate(); this.w = null; this.c?.remove(); this.c = null; const all = Object.values(this.say).flat(); this.say = {}; if (this.on) { this.hold(); } for (const f of all) f(); }
  /** Starts walking. take(i): sets him on that point of the way and takes the view. Comes back when the picture is up and all views are taken; the place may be closed then. */
  async start(plan: Plan, take: (i: number, held: boolean) => Promise<Shot | null>) {
    this.ready(); this.on = true; this.plan = plan; this.began = performance.now(); const v = this.view, el = v.gl.domElement; if (!this.broken) {
      const k = Math.min(1, Math.sqrt((tier() === 'high' ? 1.45e6 : .8e6) / (el.width * el.height))); this.tell({ size: [Math.round(el.width * k), Math.round(el.height * k)] });
      for (let i = 0; i < plan.count && this.w; i++) { const s = await take(i, !i).catch(() => null); if (!s) { if (!i) this.fail(); break; } if (!i) this.tell({ walk: { ...plan, sway: settings.steady ? .25 : 1, tan: Math.tan(v.cam.fov * Math.PI / 360), exposure: v.feel.exposure, pain: v.feel.pain, lift: v.lift } as Walk, held: s.held }, s.held ? [s.held.color.buffer as ArrayBuffer] : []); this.tell({ frame: s.frame, i }, [s.frame.color.buffer as ArrayBuffer, s.frame.far.buffer as ArrayBuffer]); if (!i) { const up = this.heard('drawn'); await up; if (this.c) { this.c.style.transition = 'none'; this.c.style.opacity = '1'; } this.began = performance.now(); } }
    }
    if (this.broken && !this.still) this.hold();
  }
  /** The last picture by itself, coming slowly nearer. The browser moves it without this page's help. */
  private hold() { const el = this.view.gl.domElement, c = this.still = this.layer(), P = this.plan!; c.width = el.width; c.height = el.height; this.view.render(); c.getContext('2d')!.drawImage(el, 0, 0); c.style.opacity = '1'; const n = Math.round(P.seconds / P.gap), bob = settings.steady ? 0 : .35, keys: Keyframe[] = [{ transform: 'scale(1.02)' }]; for (let i = 1; i <= n; i++) keys.push({ transform: `scale(${1.02 + .2 * (i - .5) / n}) translate(${i % 2 ? bob : -bob}%, ${bob}%)`, easing: 'ease-in-out' }, { transform: `scale(${1.02 + .2 * i / n})`, easing: 'ease-in-out' }); c.animate(keys, { duration: P.seconds * 1000, fill: 'forwards' }); this.began = performance.now(); }
  /** The next place is there. Comes back when he gets to the end of the way, and that is when it should begin. */
  async arrive() { this.took = (performance.now() - this.began) / 1000; if (this.w) { const now = this.heard('now'); this.tell({ ready: true }); await now; } else { const left = this.plan!.seconds * 1000 - 700 - (performance.now() - this.began); if (left > 0) await new Promise((f) => setTimeout(f, left)); } }
  /** The new place comes through. Call it once its first picture is drawn. */
  clear(seconds = .7) { if (!this.on) return; this.on = false; const c = this.still ?? this.c, still = this.still; this.still = null; if (!c) return; c.style.transition = `opacity ${seconds}s cubic-bezier(.45, .05, .55, .95)`; c.style.opacity = '0'; setTimeout(() => { if (still) still.remove(); else if (!this.on) this.tell({ end: true }); }, seconds * 1000 + 60); }
}
/** Reads a picture back without making the page wait for it. */
export async function read(gl: T.WebGLRenderer, t: T.WebGLRenderTarget) {
  const g = gl.getContext() as WebGL2RenderingContext, was = gl.getRenderTarget(); gl.setRenderTarget(t); const half = g.getParameter(g.IMPLEMENTATION_COLOR_READ_TYPE) === g.HALF_FLOAT && g.getParameter(g.IMPLEMENTATION_COLOR_READ_FORMAT) === g.RGBA, n = t.width * t.height * 4, to = half ? new Uint16Array(n) : new Float32Array(n), b = g.createBuffer(); g.bindBuffer(g.PIXEL_PACK_BUFFER, b); g.bufferData(g.PIXEL_PACK_BUFFER, to.byteLength, g.STREAM_READ); g.readPixels(0, 0, t.width, t.height, g.RGBA, half ? g.HALF_FLOAT : g.FLOAT, 0); g.bindBuffer(g.PIXEL_PACK_BUFFER, null); gl.setRenderTarget(was);
  const s = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0)!; g.flush(); await new Promise<void>((ok, no) => { const end = performance.now() + 4000, look = () => { const r = g.clientWaitSync(s, 0, 0); if (r === g.WAIT_FAILED || performance.now() > end) return no(new Error('picture not read')); if (r === g.TIMEOUT_EXPIRED) setTimeout(look, 2); else ok(); }; look(); }).finally(() => g.deleteSync(s));
  g.bindBuffer(g.PIXEL_PACK_BUFFER, b); g.getBufferSubData(g.PIXEL_PACK_BUFFER, 0, to); g.bindBuffer(g.PIXEL_PACK_BUFFER, null); g.deleteBuffer(b); return to;
}
