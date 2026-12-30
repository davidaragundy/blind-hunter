/** Every shader is written for a certain number of lights. One light more in the middle of play, a lantern coming round the corner, and the graphics card has to be taught every surface in the place again: the game stood still for seconds. So the number never changes: dark spare lights wait in the scene, and one steps back for each real one that comes. They shine on nothing and cost next to nothing. */
import * as T from 'three';
export type Lamps = { /** Without shadows. */ points?: number; spots?: number; /** With shadows. */ shaded?: number };
/** The most lights a place ever has at once, those he carries included. `node tools/scenes.mjs` says when a number here is too small. */
const MOST: Record<string, Lamps> = { road: { points: 2, shaded: 2 }, yard: { points: 3, shaded: 3 }, ground: { points: 4, spots: 1, shaded: 3 }, upstairs: { points: 2, shaded: 2 }, cellar: { points: 3, shaded: 2 }, sundays: { points: 6, shaded: 2 }, morning: { points: 3, shaded: 2 } };
const kind = (l: T.Light): keyof Lamps | null => (l as T.PointLight).isPointLight ? l.castShadow ? null : 'points' : (l as T.SpotLight).isSpotLight ? l.castShadow ? 'shaded' : 'spots' : null;
export class Spares {
  private own: Record<keyof Lamps, T.Light[]> = { points: [], spots: [], shaded: [] }; private mine = new Set<T.Object3D>(); /** What there is room for now. */ room: Required<Lamps> = { points: 0, spots: 0, shaded: 0 }; /** The most there have been here. */ most: Required<Lamps> = { points: 0, spots: 0, shaded: 0 };
  constructor(private world: T.Scene) {}
  place(name: string) { this.room = { points: 0, spots: 0, shaded: 0, ...MOST[name] }; this.most = { points: 0, spots: 0, shaded: 0 }; this.fit(); }
  /** Lamps that are out: nobody works out their shadows until they burn again. */ private out = new WeakSet<T.Object3D>();
  private known = new WeakSet<T.Material>();
  /** Things that joined the place after it was prepared, hidden ones too: their shaders are built in the background now, not in the moment they first show. */
  ready(gl: T.WebGLRenderer, scene: T.Scene, cam: T.Camera) { const fresh: T.Object3D[] = []; scene.traverse((o) => { const m = (o as T.Mesh).material; if (!m) return; let is = false; if (Array.isArray(m)) { for (const k of m) if (!this.known.has(k)) { this.known.add(k); is = true; } } else if (!this.known.has(m)) { this.known.add(m); is = true; } if (is) fresh.push(o); }); for (const o of fresh) gl.compile(o, cam, scene); return fresh.length; }
  /** Before every picture. */
  fit() {
    const n = { points: 0, spots: 0, shaded: 0 };
    const count = (o: T.Object3D) => {
      if (!o.visible || this.mine.has(o)) return;
      if ((o as T.Light).isLight) {
        const k = kind(o as T.Light); if (k) n[k]++;
        const w = (o as T.PointLight).castShadow && (o as T.PointLight).shadow;
        if (w) { const lit = (o as T.Light).intensity > .001; if (!lit && w.autoUpdate) { w.autoUpdate = false; this.out.add(o); } else if (lit && this.out.delete(o)) w.autoUpdate = true; }
        return;
      }
      if ((o as T.Mesh).isMesh || (o as T.Bone).isBone) return;
      const c = o.children;
      for (let i = 0; i < c.length; i++) count(c[i]);
    };
    count(this.world);
    for (const k of ['points', 'spots', 'shaded'] as const) {
      if (n[k] > this.most[k]) this.most[k] = n[k]; if (n[k] > this.room[k]) this.room[k] = n[k];
      const own = this.own[k], need = this.room[k] - n[k];
      while (own.length < need) { const l = k === 'points' ? new T.PointLight(0, 0, .01) : new T.SpotLight(0, 0, .01); if (k === 'shaded') { l.castShadow = true; l.shadow!.autoUpdate = false; l.shadow!.mapSize.set(4, 4); } own.push(l); this.mine.add(l); this.world.add(l); }
      for (let i = 0; i < own.length; i++) own[i].visible = i < need;
    }
  }
}
