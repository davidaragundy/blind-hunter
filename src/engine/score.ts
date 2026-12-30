/** Subtle, grounded procedural cinematic score using Web Audio.
 *  Filter cutoffs are fixed at creation (never mutated per frame); only smooth gain ramps shape mood transitions. */
export type Mood = 'silent' | 'dread' | 'tension' | 'tender';

export class Score {
  private on = false;
  private bus: GainNode | null = null;
  private dread: GainNode | null = null;
  private tension: GainNode | null = null;
  private tender: GainNode | null = null;
  private oscs: OscillatorNode[] = [];
  private lastMood: Mood = 'silent';
  private lastDuck = 1;
  private lastDanger = 0;

  constructor(private ctx: AudioContext, private dest: AudioNode) {}

  private init() {
    if (this.on || this.ctx.state !== 'running') return;
    this.on = true;
    const c = this.ctx;
    const bus = this.bus = c.createGain();
    bus.gain.value = 0;
    bus.connect(this.dest);

    const layer = (freqs: [number, OscillatorType, number][], cutoff: number) => {
      const g = c.createGain();
      g.gain.value = 0;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = cutoff;
      lp.Q.value = .6;
      lp.connect(g);
      g.connect(bus);
      for (const [hz, type, vol] of freqs) {
        const o = c.createOscillator(), og = c.createGain();
        o.type = type;
        o.frequency.value = hz;
        og.gain.value = vol;
        o.connect(og).connect(lp);
        o.start();
        this.oscs.push(o);
      }
      return g;
    };

    // Deep dark cello/bowed-fifth drone (D2 + A2 + subtle detuned D2)
    this.dread = layer([[73.42, 'sawtooth', .42], [73.85, 'triangle', .36], [110.0, 'sine', .28]], 260);
    // Suspense minor-second & sub-pulse cluster (D2 + Eb2 + F3)
    this.tension = layer([[55.0, 'sine', .45], [77.78, 'sawtooth', .32], [174.61, 'triangle', .22]], 380);
    // Warm, fragile minor-9th pad for Kayla / emotional moments (D3 + A3 + E4 + F4)
    this.tender = layer([[146.83, 'sine', .38], [220.0, 'sine', .30], [329.63, 'triangle', .16], [349.23, 'sine', .14]], 780);
  }

  /** Update target musical mood and intensity. danger: 0..1 proximity/combat threat; duck: 0.3 while speech plays. */
  set(mood: Mood, danger = 0, duck = 1) {
    if (!this.on) {
      if (mood === 'silent') return;
      this.init();
      if (!this.on) return;
    }
    const q = Math.round(danger * 20) / 20;
    if (mood === this.lastMood && q === this.lastDanger && duck === this.lastDuck) return;
    this.lastMood = mood;
    this.lastDanger = q;
    this.lastDuck = duck;

    const t = this.ctx.currentTime;
    const master = mood === 'silent' ? 0 : duck;
    this.bus!.gain.setTargetAtTime(master, t, mood === 'silent' ? .35 : .9);
    this.dread!.gain.setTargetAtTime(mood === 'dread' || mood === 'tension' ? .042 + .022 * q : 0, t, 1.4);
    this.tension!.gain.setTargetAtTime(mood === 'tension' ? .038 + .058 * q : 0, t, .85);
    this.tender!.gain.setTargetAtTime(mood === 'tender' ? .046 : 0, t, 1.6);
  }
}
