/** One try at a place: what is in it, and what happens each frame. */
import { Assets } from '../engine/assets'; import { View } from '../engine/view'; import { Sound } from '../engine/audio'; import { Input } from '../engine/input'; import { Physics } from '../engine/physics'; import { Level } from './level'; import { Hunter } from './hunter'; import { Enemy } from './enemy'; import { Door } from './door'; import { Fx } from './fx'; import { Stage, type Place } from './stage'; import { PLACES } from '../levels';
export class Game {
  view: View; assets: Assets; sound: Sound; input: Input; hunter!: Hunter; enemies: Enemy[] = []; doors: Door[] = []; fx!: Fx; level!: Level; playing = false; private dead = 0; private body: any = null; private place = ''; stage!: Stage; places: Record<string, Place> = PLACES; onSay: (text: string, seconds: number) => void = () => {}; private going = ''; private ready = new Set<string>(); busy = false; onEnd: (won: boolean) => void = () => {}; time = 0; private over = 0; frames: number[] = [];
  constructor(canvas: HTMLCanvasElement) { this.view = new View(canvas); this.assets = new Assets(this.view.gl); this.sound = new Sound(this.assets); this.input = new Input(canvas); }
  async load(place: string) {
    this.place = place; await Physics.ready(); const A = this.assets; this.fx = await Fx.make(A);
    [this.hunter] = await Promise.all([Hunter.make(A, this.view, this.sound, this.input, this.fx), this.sound.load(['fire', 'pumpBack', 'pumpFwd', 'fleshHit', 'shellIn', 'dryClick', 'pstep', 'boot', 'swing', 'bodyFall', 'lock', 'chains', 'door', 'slam', 'casing', 'pipe', 'woodHit', 'bump', 'palm']), A.sealed('enemy.bin').then((g) => { this.body = g; }, (e) => console.warn('No enemy model here: ' + e.message))]); this.view.world.add(this.fx.root); await this.start();
  }
  /** Is there a body to put in here? Some builds have none. */ get peopled() { return !!this.body; }
  get here() { const p = this.places[this.place]; if (!p) throw new Error('no place called ' + this.place); return p; }
  spawn(p: number[], yaw: number) { if (!this.body) return null; const l = this.level, e = new Enemy(this.body, l, this.sound, p, yaw); e.onFall = (at) => { if (this.level === l) this.fx.pool2(at); }; this.enemies.push(e); return e; }
  leave(place: string) { this.going = place; }
  win() { this.playing = false; this.onEnd(true); }
  private async go() { const h = this.hunter, had = [h.tube, h.reserve, h.health]; this.place = this.going; this.going = ''; this.view.feel.fade = 1; this.view.render(); await this.start(); [h.tube, h.reserve, h.health] = had; }
  /** Downloads the next place while you play this one. */
  private async ahead(name?: string) { const p = name && this.places[name]; if (!p || this.ready.has(name!)) return; this.ready.add(name!); try { await Promise.all([Level.fetch(p.file, this.assets), this.sound.load(p.sounds ?? [])]); } catch (e) { this.ready.delete(name!); console.warn(e); } }
  /** Sets the place up afresh. Everything heavy is already in memory, so trying again is quick. */
  async start() {
    this.busy = true; this.view.feel.fade = 1; this.sound.quiet(); this.fx.clear(); this.level?.close(); this.enemies = []; const here = this.here; if (here.sounds) await this.sound.load(here.sounds); const l = this.level = await Level.load(here.file, this.assets, this.view.world, this.sound); this.fx.level = l; this.doors = l.data.doors.map((d) => new Door(d, l, this.sound)); for (const e of l.data.enemies) this.spawn(e.p, e.yaw);
    l.onNoise = (at, r) => { for (const e of this.enemies) e.hear(at, r); }; this.hunter.spawn(l); this.dead = this.over = 0; this.time = 0; this.going = ''; this.hunter.tick(.016, this); this.hunter.warm(); await this.view.gl.compileAsync(this.view.world, this.view.cam); await this.view.gl.compileAsync(this.view.hands, this.view.cam); for (let i = 0; i < 3; i++) { this.hunter.lit = 1; this.view.render(); } this.fx.clear(); const s = this.stage = new Stage(this); void Promise.resolve(here.story?.(s)).catch((e) => console.error(e)); this.busy = false; void this.ahead(here.next);
  }
  tick(dt: number) {
    const v = this.view; if (this.busy) return; if (!this.playing) { /* a menu is up: the last picture stays, and a phone stays cool */ if (v.stale && this.time > 0) v.render(); return; } this.time += dt; this.input.read(); this.hunter.tick(dt, this); for (const d of this.doors) d.tick(dt, this.enemies.filter((e) => e.alive).map((e) => e.pos)); for (const e of this.enemies) e.tick(dt, this); this.level.phys.tick(dt); this.stage.tick(dt, this.input.use); this.input.use = false;
    const h = this.hunter; this.fx.tick(dt, v.cam, h.eye, h.ahead, h.lamp.intensity / 13, v.gl.domElement.height); this.sound.listen(v.cam, dt); if (h.health <= 0) { this.dead += dt; v.feel.fade = Math.min(1, Math.max(0, this.dead - 1.1) / 1.6); if (this.dead > 3) { this.playing = false; this.onEnd(false); } } else if (this.going) { v.feel.fade = Math.min(1, v.feel.fade + dt / .9); if (v.feel.fade >= 1) { void this.go(); return; } } else v.feel.fade = Math.max(0, v.feel.fade - dt / 1.8);
    if (this.here.arena && this.enemies.length && this.enemies.every((e) => !e.alive) && h.health > 0) { this.over += dt; if (this.over > 5 && this.over - dt <= 5) this.onEnd(true); } v.render(); v.pace(dt);
  }
}
