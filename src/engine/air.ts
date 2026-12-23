/** The air of a place. It never stops, not even between places or while the screen is dark, so nothing is ever heard against dead silence. Real recordings, each playing from several sides at once from different moments of itself, standing still while the head turns. */
import { Vector3 } from 'three'; import { Spot, type Ears } from './ears'; import type { Made } from './echo';
/** Each place: its recordings and how loud, in decibels on top of the file. */
const BEDS: Record<Made, [string, number][]> = { open: [['airOut', -11]], house: [['airHouse', -11], ['airOut', -25]], concrete: [['airCellar', -10], ['airHouse', -24]], rock: [['airMine', -11], ['airCellar', -12]] };
export const AIRS = ['airOut', 'airHouse', 'airCellar', 'airMine']; const SIDES = [20, 140, 260].map((a) => new Vector3(Math.sin(a * Math.PI / 180), .15, -Math.cos(a * Math.PI / 180)).normalize());
export class Air {
  private beds = new Map<string, { g: GainNode[]; spots: Spot[] }>(); /** What is blowing now. */ now: Made | null = null;
  constructor(private ears: Ears, private get: (name: string) => { b: AudioBuffer; from: number; len: number } | null) {}
  /** Goes over to the air of this kind of place, slowly. */
  set(made: Made, seconds = 2.5) {
    if (made === this.now) return; const first = !this.now; this.now = made; const c = this.ears.ctx, t = c.currentTime, want = new Map(BEDS[made]);
    for (const n of new Set([...want.keys(), ...this.beds.keys()])) { let b = this.beds.get(n); if (!b) { const s = this.get(n); if (!s) { this.now = null; continue; } const g = SIDES.map((_, i) => { const a = c.createBufferSource(), k = c.createGain(); a.buffer = s.b; a.loop = true; a.loopStart = s.from; a.loopEnd = s.from + s.len; k.gain.value = 0; a.connect(k); a.start(0, s.from + s.len * (i * .37 + .11)); return k; }); b = { g, spots: g.map((k, i) => { const p = new Spot(this.ears, k); p.place(SIDES[i], 0, true); return p; }) }; this.beds.set(n, b); }
      const v = want.has(n) ? 10 ** (want.get(n)! / 20) / Math.sqrt(SIDES.length) : 0; for (const k of b.g) { k.gain.cancelScheduledValues(t); k.gain.setTargetAtTime(v, t, first ? .8 : seconds / 3); } }
  }
  aim() { for (const b of this.beds.values()) b.spots.forEach((s, i) => s.place(SIDES[i])); }
}
