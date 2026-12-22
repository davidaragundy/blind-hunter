/** One try at a place: what is in it, and what happens each frame. */
import { Group, Mesh } from 'three';
import { Assets } from '../engine/assets'; import { View } from '../engine/view'; import { Sound } from '../engine/audio'; import { Input } from '../engine/input'; import { Physics } from '../engine/physics'; import { Level } from './level'; import { Hunter } from './hunter'; import { Enemy, type Facts } from './enemy'; import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'; import { Door } from './door'; import { Fx } from './fx'; import { Stage, type Place } from './stage'; import { PLACES } from '../levels'; import type { Kind } from './enemy'; import { flat } from '../engine/maths';
/** Where you were last safe: kept in this browser too, so closing the page loses nothing. */
export type Saved = { place: string; /** The checkpoint in its story, or nothing for the start. */ from: string; tube: number; reserve: number; /** Shells already picked up. */ taken: string[] };
export type Ending = { title: string; text: string };
const KEY = 'blind-hunter-at';
export class Game {
  view: View; assets: Assets; sound: Sound; input: Input; hunter!: Hunter; enemies: Enemy[] = []; doors: Door[] = []; fx!: Fx; level!: Level; playing = false; private dead = 0; private bodies = new Map<string, GLTF>(); private facts: Record<string, Facts> = {}; private place = ''; stage!: Stage; places: Record<string, Place> = PLACES; onSay: (text: string, seconds: number) => void = () => {}; private going = ''; private ready = new Set<string>(); busy = false; saved: Saved | null = null; private first = ''; private tools = new Map<string, any[]>(); private jeer = 0; /** What there is to do now, in words. */ goal = ''; onGoal: (text: string) => void = () => {}; onEnd: (won: boolean, how?: Ending) => void = () => {}; time = 0; private over = 0; frames: number[] = [];
  constructor(canvas: HTMLCanvasElement) { this.view = new View(canvas); this.assets = new Assets(this.view.gl); this.sound = new Sound(this.assets); this.input = new Input(canvas); }
  async load(place: string) {
    this.first = place; await Physics.ready(); const A = this.assets; this.fx = await Fx.make(A);
    [this.hunter] = await Promise.all([Hunter.make(A, this.view, this.sound, this.input, this.fx), this.sound.load(['fire', 'pumpBack', 'pumpFwd', 'fleshHit', 'shellIn', 'dryClick', 'pstep', 'boot', 'swing', 'bodyFall', 'lock', 'chains', 'door', 'slam', 'casing', 'clank', 'pipe', 'woodHit', 'bump', 'palm']), A.json('people/people.json').then((f) => { this.facts = f; }), ...['dead', 'crawler', 'pa', 'mimic'].map((n) => A.model(`people/${n}.glb`).then((g) => { this.bodies.set(n, g); }))]); this.view.world.add(this.fx.root); this.place = this.saved?.place ?? place; await this.start(!!this.saved);
  }
  /** Is there a body to put in here? Some builds have none. */ get peopled() { return this.bodies.size > 0; }
  get home() { return this.first; }
  get here() { const p = this.places[this.place]; if (!p) throw new Error('no place called ' + this.place); return p; }
  spawn(p: number[], yaw: number, kind: Kind = 'dead') {
    const l = this.level, spot = l.nav.path({ x: p[0], z: p[1] }, { x: p[0], z: p[1] })?.[0], e = new Enemy(this.bodies.get(kind)!, l, this.sound, spot ? [spot.x, spot.z] : p, yaw, kind, this.facts[kind]); e.onSpeak = (t, s) => this.onSay(t, s); const spade = kind === 'pa' && this.tools.get('rusted_spade_01'); if (spade) { const g = new Group(); for (const m of spade) { const k = new Mesh(m.geometry, m.material); k.castShadow = k.receiveShadow = true; k.position.y = -1.12 - m.geometry.boundingBox.min.y; /* held near the end, so the blade reaches the floor */ g.add(k); } e.give(g); }
    e.onFall = (at) => { if (this.level === l) this.fx.pool2(at); }; this.enemies.push(e); return e; }
  /** Takes one out of the world. */ remove(e: Enemy) { const i = this.enemies.indexOf(e); if (i >= 0) { this.enemies.splice(i, 1); e.gone(); } }
  /** You fired and hit nobody. He enjoys that. */
  missed() { const pa = this.enemies.find((e) => e.kind === 'pa' && e.alive && e.state === 'hunt' && flat(e.pos, this.hunter.pos) < 12); if (!pa || this.time < this.jeer) return; this.jeer = this.time + 16; void this.stage.wait(1.1).then(() => { if (!pa.alive) return; if (this.hunter.tube + this.hunter.reserve) pa.speak('voiceMissed', 'You missed.'); else pa.speak('voiceNoBullets', 'You’re out of bullets.'); }); }
  leave(place: string) { this.going = place; }
  win(how?: Ending) { this.playing = false; this.save(null); this.onEnd(true, how); }
  /** What was kept from an earlier visit, if it still makes sense. */
  recall() { try { const s = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (s && this.places[s.place] && typeof s.from === 'string' && Array.isArray(s.taken)) this.saved = s; } catch { /* a private window */ } return this.saved; }
  save(s: Saved | null) { this.saved = s; try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); } catch { /* same */ } }
  /** From the very beginning. */ async fresh() { this.save(null); this.place = this.first; await this.start(); }
  private async go() { const h = this.hunter, had = [h.tube, h.reserve, h.health]; this.place = this.going; this.going = ''; this.view.feel.fade = 1; this.view.render(); await this.start(); [h.tube, h.reserve, h.health] = had; if (this.saved) this.save({ ...this.saved, tube: h.tube, reserve: h.reserve }); }
  /** Downloads the next place while you play this one. */
  private async ahead(name?: string) { const p = name && this.places[name]; if (!p || this.ready.has(name!)) return; this.ready.add(name!); try { await Promise.all([Level.fetch(p.file, this.assets), this.sound.load(p.sounds ?? [])]); await this.ready2(p); } catch (e) { this.ready.delete(name!); console.warn(e); } }
  /** Sets the place up afresh. Everything heavy is already in memory, so trying again is quick. */
  private async ready2(p: Place) { for (const n of p.props ?? []) if (!this.tools.has(n)) this.tools.set(n, await this.assets.prop(n)); }
  /** again: from the last checkpoint instead of from the start of the place. */
  async start(again = false) {
    this.busy = true; this.view.feel.fade = 1; this.sound.quiet(); this.fx.clear(); this.level?.close(); this.enemies = []; if (!again || !this.saved) this.saved = { place: this.place, from: '', tube: 5, reserve: 10, taken: [] }; const kept = this.saved; this.place = kept.place; this.goal = ''; this.onGoal(''); this.jeer = 0; const here = this.here; if (here.sounds) await this.sound.load(here.sounds); const l = this.level = await Level.load(here.file, this.assets, this.view.world, this.sound); this.fx.level = l; this.sound.space(here.space ?? .55); await this.ready2(here); this.doors = l.data.doors.map((d) => new Door(d, l, this.sound)); for (const e of l.data.enemies) this.spawn(e.p, e.yaw);
    l.onNoise = (at, r) => { for (const e of this.enemies) e.hear(at, r); }; this.hunter.spawn(l); if (kept.from) { this.hunter.tube = kept.tube; this.hunter.reserve = kept.reserve; } this.dead = this.over = 0; this.time = 0; this.going = ''; this.input.let(); /* or the click that started this try would fire the gun */ this.hunter.tick(.016, this); this.hunter.warm(); await this.view.gl.compileAsync(this.view.world, this.view.cam); await this.view.gl.compileAsync(this.view.hands, this.view.cam); for (let i = 0; i < 3; i++) { this.hunter.lit = 1; this.view.render(); } this.fx.clear(); const s = this.stage = new Stage(this, kept); this.save(kept); void Promise.resolve(here.story?.(s)).catch((e) => console.error(e)); this.busy = false; void this.ahead(here.next);
  }
  tick(dt: number) {
    const v = this.view, l = this.level; if (this.busy) return; if (!this.playing) { /* a menu is up: the last picture stays, and a phone stays cool */ if (v.stale && this.time > 0) v.render(); return; } this.time += dt; this.input.read(); this.hunter.tick(dt, this); for (const d of this.doors) d.tick(dt, this.enemies.filter((e) => e.alive).map((e) => e.pos)); l.look(this.hunter.pos); for (const e of this.enemies) { e.tick(dt, this); e.root.visible = l.seen(e.pos); if (e.tool) e.tool.visible = e.root.visible; } this.level.phys.tick(dt); this.stage.tick(dt, this.input.use); this.input.use = false;
    const h = this.hunter; this.fx.tick(dt, h.eye, h.ahead, h.lamp.intensity / 13, v.gl.domElement.height); this.sound.listen(v.cam, dt); if (h.health <= 0) { this.dead += dt; v.feel.fade = Math.min(1, Math.max(0, this.dead - 1.1) / 1.6); if (this.dead > 3) { this.playing = false; this.onEnd(false); } } else if (this.going) { v.feel.fade = Math.min(1, v.feel.fade + dt / .9); if (v.feel.fade >= 1) { void this.go(); return; } } else v.feel.fade = Math.max(0, v.feel.fade - dt / 1.8);
    if (this.here.arena && this.enemies.length && this.enemies.every((e) => !e.alive) && h.health > 0) { this.over += dt; if (this.over > 5 && this.over - dt <= 5) this.onEnd(true); } v.render(); v.pace(dt);
  }
}
