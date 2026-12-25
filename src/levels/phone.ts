/** A telephone at his right ear, set a little off it so the other ear is not left empty: it rings out, somebody picks up, and behind them you hear where they are, until the line goes. Voices on it are played with { phone: true }; their files stay clean. */
import { Vector3 } from 'three'; import type { Stage } from '../game/stage'; import type { Voice } from '../engine/audio'; import { heading } from '../engine/maths';
/** Sounds a place with a call in it must load. */ export const PHONE = ['ringOut', 'callLost', 'pickUp', 'phoneMove', 'phoneFall', 'carInside'];
export class Phone {
  /** Where it is: it goes with his head. */ ear = new Vector3(); private beds = new Map<string, Voice & { volume: number }>(); private over = false; private ring: Voice | null = null;
  constructor(private s: Stage, /** The call is being skipped. */ private stop = () => false) { const f = () => { this.ear.copy(s.you.eye).addScaledVector(heading(s.you.yaw + 62), .5); return this.over; }; f(); void s.each(f); }
  private put(name: string, volume: number, o = {}) { return this.s.sound.play(name, this.ear, volume, { follow: true, pitch: 0, phone: true, ...o }) as Voice & { volume: number }; }
  private wait(t: number) { const end = this.s.time + t; return this.s.until(() => this.s.time >= end || this.stop()); }
  /** Rings out and is answered part way through the last ring's silence, or never. Two seconds on, four off, as it is over there. */
  async dial(rings = 2, answered = true) { this.s.game.calling = true; this.put('phoneMove', .5, { phone: false }); await this.wait(.7); this.behind('airOut', .16); for (let i = 1; i <= rings && !this.stop(); i++) { this.ring = this.put('ringOut', .9, { phone: 'tone' }); await this.wait(i < rings || !answered ? 6 : 3.1); } if (answered && !this.stop()) { this.put('pickUp', 1.2); await this.wait(.45); } }
  /** What is heard behind whoever speaks. 0 fades it away. */
  behind(name: string, volume: number, seconds = .6) { let b = this.beds.get(name); if (!b) { if (!volume) return; b = this.put(name, 0, { loop: true }); this.beds.set(name, b); } const v = b, from = v.volume, t0 = this.s.time; void this.s.each(() => { if (v.done || this.beds.get(name) !== v) return true; const k = Math.min(1, (this.s.time - t0) / seconds); v.volume = from + (volume - from) * k; if (k >= 1 && !volume) { v.stop(); this.beds.delete(name); } return k >= 1; }); }
  /** It is knocked out of her hand. */ fall() { this.put('phoneFall', 1); }
  /** The line dies in the middle of it: nothing, then the three tones. */ async lost() { this.shut(); await this.wait(.9); if (!this.stop()) { this.put('callLost', .9, { phone: 'tone' }); await this.wait(1.5); } this.over = true; this.s.game.calling = false; }
  /** He ends it, or it is skipped. */ hangUp() { this.shut(); this.ring?.stop(.03); this.over = true; this.s.game.calling = false; }
  private shut() { for (const b of this.beds.values()) b.stop(.02); this.beds.clear(); }
}
