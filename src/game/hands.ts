/** The one agreement between things and hands. A thing says where a hand belongs and moves itself; the hand goes there, holds on while it moves, and lets go. */
import type { Object3D, Vector3 } from 'three';
/** knob: palm round it, turns. lever: fingers over it, presses down. pull: fingers hooked behind a handle. edge: flat fingers on the edge of a door, window or board. lid: fingertips under a rim. key: thumb and finger, something small that turns. grab: a whole hand round a thing you take. pinch: finger and thumb on a small thing you take. push: open palm. strike: a flat stone wheel under the thumb, for a lighter. */
export type Grip = 'knob' | 'lever' | 'pull' | 'edge' | 'lid' | 'key' | 'grab' | 'pinch' | 'push' | 'strike';
export type Act = {
  grip: Grip;
  /** Moves with the thing. Its origin is where the middle of the palm or fingertips go, -z is the way the hand reaches, +y is up for the back of the hand. */ at: Object3D;
  /** Seconds from holding on to letting go. Getting there and back is extra, and up to the hands. */ seconds: number;
  /** Holds on after that for as long as this is false: a pendulum kept still, a bolt held shut. */ until?: () => boolean;
  /** Called every frame while the hand holds on, 0 to 1. The thing moves itself, so the hand only has to stay on `at`. */ move: (k: number) => void;
  /** Once, when it takes hold: sounds, and taken things leave the world here. */ held?: () => void;
  /** Where his eyes stay meanwhile, instead of on his hand. */ look?: Vector3; /** Fine work: his eyes come right up to it. */ close?: boolean;
  /** Taken things: what to show in the hand on the way back, or nothing. */ carry?: Object3D;
};
/** A light he carries. at: where the flame is, in the world. strength: 0 to 1, as it catches, flutters and dies. */ export type Flame = { kind: 'lighter' | 'candle'; at: Vector3; strength: number };
export interface Hands { /** Swings the backpack round and unzips it. Comes back when it is open in front of him. */ openBag?(): Promise<void>; /** Shuts it and puts it back on. */ shutBag?(): Promise<void>; /** Something held up, ready to throw. */ readonly holding?: boolean; /** Takes this up, or puts away what he holds. Sets hunter.weapon and rounds. look: he opens the drum and counts what is in it. */ arm?(what: 'none' | 'revolver' | 'shotgun', o?: { rounds?: number; look?: boolean }): Promise<void>; /** His right hand at the shotgun's strap: he settles it after slinging it (on), or pulls the gun round. */ shoulder?(on?: boolean): Promise<void>; /** A pull of the revolver's heavy trigger. */ trigger?(): void;
  /** Somebody closes a hand round his and pulls the revolver out of it. him: who, bone: the hand that takes it, at: where in his space the two hands meet. reach, hold, pull: seconds from now until his hand arrives, has closed, and pulls away. The gun stays on that bone. */ taken?(him: Object3D, bone: Object3D, at: [number, number, number], reach: number, hold: number, pull: number): Promise<void>; /** Where the revolver is held, in the world. */ readonly held?: Vector3 | null; /** Picks a lock with two bits of steel. at: the keyhole, -z into the door. down: whether the player is holding on (input.down). Hold to lift a pin, let go when it gives; hold too long and it drops back. turned: 0 to 1 as the lock goes round. False if he walked away. */ pick?(at: Object3D, down: () => boolean, o?: { pins?: number; turned?: (k: number) => void }): Promise<boolean>;
  /** The pin he is on, how far it is lifted, and whether it has just given: let go now. */ readonly picking?: { pin: number; of: number; lift: number; gives: boolean } | null;
  /** Knocks with his knuckles. at: where they land, -z into the door. hit: every knock, to add what answers. */ knock?(at: Object3D, times?: number, hit?: (i: number) => void): Promise<void>;
  /** Holds a phone to his ear until what `on` returns is over. on: gets the phone, which is where its sound comes from. */ listen?(id: string, on: (phone: Object3D) => Promise<unknown>, /** How long he looks at its screen first. */ look?: number): Promise<void>;
  /** Gets a stone ready to throw, or puts it away again. The trigger throws it. Comes back when it is thrown (true) or away. */ ready?(id: string): Promise<boolean>; /** Throws what he has ready. False if there is nothing. */ hurl?(): boolean;
  /** Stands the candle he carries down here, still burning. held: the moment it stands. Does nothing without a candle. */ lay?(at: Vector3, held: () => void): Promise<void>;
  /** Takes a burning candle that stands here back into his hand. held: the moment he has it. */ lift?(at: Vector3, held: () => void): Promise<void>;
  /** Takes a long gun with both hands and brings it down in front of him. gun: what to carry, muzzle up +y and trigger towards +z. right, left: heights up the gun where the hands close. held: the moment they have. */ heft?(gun: Object3D, right: number, left: number, held: () => void): Promise<void>;
  /** Two fingers on something to see if it is hot. It is. at: where they touch, -z into it, +y up. hot: the moment they do. */ feel?(at: Object3D, hot: () => void): Promise<void>;
  /** The flashlight: takes it from where it lies (or out of his pocket), and hits it with his palm until it works. on: each blow, 1 and then 2, which is when it lights. */ wake?(lying: Object3D | null, on: (blow: number) => void): Promise<void>;
  /** The pocket lamp on his shirt: how bright, or -1 while there is none there. */ chest?: number; /** He clips it on (first), or reaches up and turns the switch. now: the moment it clicks. */ clip?(first: boolean, now: () => void): Promise<void>;
  /** How bright the flashlight burns, 0 when it is off. The game keeps this up to date; it rides on the shotgun, or in his left hand. */ beam?: number;
  /** Both hands on the shotgun, held across him, with somebody else on the barrel. gun: a loose copy to fight over, +y the muzzle. push: every frame, -1 he is pulled off his feet to 1 he forces it back; pull: a jerk, 0 to 1. until: true ends it, kept: whether it is still his; if not, `gun` is left to you, to move with whoever has it and to remove. Their hands belong at `gun` + y .62 and .75. */ wrestle?(o: { push: () => number; pull?: () => number; until: () => boolean; kept: () => boolean; begun?: (gun: Object3D) => void }): Promise<void>;
  /** Holds the burning lighter out and lets go. floor: where it lands, in metres. landed: where it lies, still burning. */ spill?(floor: number, landed: (at: Vector3) => void): Promise<void>;
  /** Takes one shell out of somebody's palm and puts it in the gun. shell: what lies there. held: the moment he has it. Comes back when it is loaded. */ shell?(shell: Object3D, held: () => void): Promise<void>;
  /** Pulls a flat steel off its blade, bends it until it breaks, and puts the halves away. at: its middle, x along it, +y up. held: the moment it comes off. */ wrest?(at: Object3D, held: () => void): Promise<void>;
  /** Lays his coat over a sill. sill: the middle of its top, -z the way in. The coat stays there. */ cover?(sill: Object3D): Promise<void>;
  /** Leans his weight on both palms, on a flat top: -z the way in. They stay until `until` is true. cut: when that is, his left hand slips on glass. */ brace?(top: Object3D, until: () => boolean, cut?: () => boolean): Promise<void>;
  /** The gash in his left palm, 0 to 1. */ gash?: number;
  /** What burns in his hand, if anything. */ readonly light?: Flame | null; /** Takes out a light and lights it, or puts it away. The candle is lit with the lighter. Comes back when it burns, or is gone. */ show?(kind: Flame['kind'] | null): Promise<void>; /** Treats a wound with an item from the bag, for as long as ITEMS says. Resolves when he is done. */ treat?(id: string): Promise<void>; /** Comes back when the hand has let go. */ act(a: Act): Promise<void>; readonly busy: boolean; tick(dt: number): void; /** A new try: forget everything. */ reset(): void }
/** No hands drawn, right timing: what the game uses until real ones take over, and in tests. */
export class PlainHands implements Hands {
  private now: { a: Act; t: number; on: boolean; done: () => void } | null = null; constructor(private reach = .38, private back = .25) {}
  get busy() { return !!this.now; }
  act(a: Act) { return new Promise<void>((done) => { this.now = { a, t: 0, on: false, done }; }); }
  tick(dt: number) { const n = this.now; if (!n) return; n.t += dt; if (n.t < this.reach) return; if (!n.on) { n.on = true; n.a.held?.(); } const k = Math.min(1, (n.t - this.reach) / Math.max(n.a.seconds, .01)); if (n.t - dt < this.reach + n.a.seconds) n.a.move(k); if (n.t >= this.reach + n.a.seconds + this.back) { this.now = null; n.done(); } }
  reset() { this.now = null; }
}
