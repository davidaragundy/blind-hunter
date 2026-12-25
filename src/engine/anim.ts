/** Plays clips over one another: each new one fades in on top, so nothing ever snaps. */
import * as T from 'three'; import { ease } from './maths';
type Layer = { clip: T.AnimationClip; act: T.AnimationAction; time: number; was: number; age: number; fade: number; loop: boolean; rate: number };
export class Player {
  private mix: T.AnimationMixer; layers: Layer[] = []; private spare = new Map<string, T.AnimationAction[]>();
  constructor(public root: T.Object3D, private clips: Map<string, T.AnimationClip>) { this.mix = new T.AnimationMixer(root); root.traverse((o: any) => { if (o.isBone) this.pose.push({ o, q: o.quaternion.clone(), p: o.position.clone() }); }); }
  /** What the clips last said, before anything was turned on top of it. The mixer does not write a bone whose value did not change, so without this every extra turn would add to the one before. */
  private pose: { o: T.Object3D; q: T.Quaternion; p: T.Vector3 }[] = [];
  get top() { return this.layers.at(-1); } has = (n: string) => this.clips.has(n); length = (n: string) => this.clips.get(n)?.duration ?? 1;
  play(name: string, fade = .3, loop = true, rate = 1) {
    const clip = this.clips.get(name); if (!clip) return 1; const old = this.spare.get(name) ?? []; this.spare.set(name, old); let act = old.pop(); if (!act) { act = this.mix.clipAction(clip.clone()); act.setLoop(T.LoopRepeat, Infinity); }
    act.reset().play(); act.timeScale = 0; /* a clip that was started and replaced within one frame was never meant to be seen: faded in, it would show through (somebody lying down stood up for a moment) */ if (this.layers.length > 1 && !this.layers.at(-1)!.age) { const l = this.layers.pop()!; l.act.stop(); this.spare.get(l.clip.name)!.push(l.act); }
    this.layers.push({ clip, act, time: 0, was: 0, age: 0, fade: this.layers.length ? fade : 0, loop, rate }); if (this.layers.length > 5) this.drop(1); return clip.duration;
  }
  private drop(n: number) { for (const l of this.layers.splice(0, n)) { l.act.stop(); this.spare.get(l.clip.name)!.push(l.act); } }
  update(dt: number) {
    for (const l of this.layers) { l.age += dt; l.was = l.time; l.time += dt * l.rate; if (l.time < 0) l.time = 0; if (l.time > l.clip.duration) l.time = l.loop ? l.time % l.clip.duration : l.clip.duration - 1e-4; }
    for (let i = this.layers.length - 1; i > 0; i--) if (this.layers[i].age >= this.layers[i].fade) { this.drop(i); break; }
    let left = 1; for (let i = this.layers.length - 1; i >= 0; i--) { const l = this.layers[i], w = i ? ease(l.age / (l.fade || 1e-6)) : 1; l.act.time = l.time; l.act.setEffectiveWeight(left * w); left *= 1 - w; } for (const b of this.pose) { b.o.quaternion.copy(b.q); b.o.position.copy(b.p); } this.mix.update(0); for (const b of this.pose) { b.q.copy(b.o.quaternion); b.p.copy(b.o.position); }
  }
  seek(t: number) { if (this.top) this.top.time = this.top.was = t; }
  /** Did the newest clip go past this moment since the last frame? */
  passed(t: number) { const l = this.top; return !!l && (l.time >= l.was ? l.was < t && l.time >= t : l.was < t || l.time >= t); }
}
export const clipsOf = (a: T.AnimationClip[]) => new Map(a.map((c) => [c.name, c]));
