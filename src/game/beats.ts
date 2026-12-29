/** What the body does while the mouth talks: his fists between his words, her hands on the iron, the padlock he tears at. The voices are recorded with nothing but the voice, so this belongs to the line, and it stops with it. Seconds are from the start of the recording: after a new take, take them from its lines.json. Owned by the sound designer. */
import type { Vector3 } from 'three'; import type { Sound, Voice } from '../engine/audio';
/** sound, second, how loud, and whether the second counts from the end of the line. */ type Beat = [name: string, at: number, volume: number, end?: true];
const row = (name: string, volume: number, ...at: number[]): Beat[] => at.map((t, i) => [name, t, volume * (1 - .12 * (i % 2))]);
/** at: where, if not where the voice is. body: on himself. */
const BEATS: Record<string, { at?: [number, number, number]; body?: true; hits: Beat[] }> = {
  // her door, from her side and from his
  N11: { at: [5.87, 1.1, 5.3], hits: row('ironFist', .7, 2.2, 2.42, 2.68, 3.95, 4.15, 5.65, 5.86, 6.1) }, N52: { at: [5.87, 1.1, 5.3], hits: row('ironFist', .75, 2.62, 3.5, 3.95, 4.38, 4.62, 5.2, 5.5, 5.95, 6.2, 6.5) }, N55: { at: [5.87, 1.2, 5.3], hits: row('ironFist', .6, 1.0, 3.2, 4.85, 5.1, 9.65) },
  D33: { at: [5.87, 1.3, 5.5], hits: [['takeCloth', .3, .8], ['jacketTurn', 1.2, .7], ['takeCloth', 4.5, .7]] }, D117: { at: [5.76, .95, 5.47], hits: [...row('padlock', 1.3, 1.05, 1.3, 2.8, 3.05, 4.15, 4.4), ['ironFist', 4.75, .8], ['palm', 5.2, .7]] }, D119: { at: [5.87, 1.3, 5.44], hits: row('ironFist', .85, .55, 1.3, 2.15, 3.25) },
  // the steel door at the head of the stairs
  D135: { at: [7.66, 3.75, 5.5], hits: row('ironFist', 1, .6, .84, 1.5, 2.28, 2.5, 2.74) }, D100: { at: [7.66, 3.75, 5.5], hits: row('ironFist', 1, .95, 1.17, 1.42, 3.0, 3.84, 4.06, 4.32) }, D137: { at: [7.66, 3.75, 5.5], hits: [...row('ironFist', .9, 1.86, 2.1, 2.42), ['palm', 4.3, .9], ['ironFist', 9.45, .8], ['palm', .1, .6, true]] }, J23: { at: [7.66, 3.7, 5.3], hits: row('ironFist', .55, 2.75, 3.0, 3.3, 4.5) },
  D85: { body: true, hits: [['jacketTurn', 2.65, .9], ['jacketTurn', 4.0, 1], ['palm', 5.9, .3], ['palm', 6.4, .35], ['jacketTurn', 8.4, .8]] },
  // the shave: he comes up against a hand that doesn't shake
  D108: { body: true, hits: [['leather', 3.45, 1], ['leather', 4.5, 1], ['jacketTurn', 5.75, 1], ['leather', 6.1, 1.2]] },
  // the front door, with him on the other side of it
  R46: { hits: [...row('doorBang', 1.5, 3.75, 4.05), ['doorBang', 7.25, 1.4], ['shoulder', 9.25, 1.6]] }, R17: { hits: [['doorBang', 5.3, 1.4], ['shoulder', 8.75, 1.7]] },
  D29: { body: true, hits: [['takeShells', .85, .7], ['takeShells', 2.5, .8], ['takeShells', 4.4, .7]] },
};
/** Everything these lines need to have ready. */ export const beatsOf = (names: string[]) => [...new Set(names.flatMap((n) => BEATS[n]?.hits.map((h) => h[0]) ?? []))];
/** Say when a line begins. from: where the voice is. Stop it with the voice. */
export function beat(S: Sound, id: string, from: Vector3 | null): Voice[] {
  const b = BEATS[id]; if (!b || !S.length(id)) return []; const at = b.body ? null : b.at ? S.point(...b.at) : from?.clone() ?? null, long = S.length(id);
  return b.hits.map(([n, t, v, end]) => S.play(n, at, v * (.92 + Math.random() * .16), { delay: end ? long + t : t, pitch: .04 }));
}
