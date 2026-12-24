/** What his own body and hands sound like, beyond a step: which sound a thing makes when he picks it up, and how he moves on hands and knees. Owned by the sound designer. */
import type * as T from 'three'; import type { Sound } from '../engine/audio'; import type { Level } from './level';
const TAKEN: Record<string, string> = { shells: 'takeShells', lastshell: 'takeShells' };
for (const [sound, ids] of [['takeKey', 'housekeys gunkey padkey cagekey truckkeys'], ['takePaper', 'poster dellanote ruthletter bible deputybook ledger card'], ['takeCloth', 'backpack bandage bandaid wallet'], ['takePills', 'pills'], ['takeMetal', 'revolver flashlight lighter lockpick spray glasses'], ['takeGlass', 'fuse']] as const) for (const id of ids.split(' ')) TAKEN[id] = sound;
/** The sound of this in his fingers as it leaves where it lay. */ export const taken = (id: string) => TAKEN[id] ?? 'palm';
/** Always there, wherever he is. */ export const FOLEY = ['crawl', 'packOff', 'packOpen', 'packShut', 'packOn', 'gunbeltOn', 'holsterOut', 'holsterIn', 'slingOn', 'slingOff', 'takeKey', 'takePills'];
/** One hand and the knee across from it. The floor is heard under them, softly: no boot comes down. */
export function crawl(sound: Sound, level: Level, at: T.Vector3, v: number) {
  const on = level.underfoot(at); sound.play('crawl', at, .5 + .6 * v, { pitch: .06 }); if (/^(gravel|grass|leaves|splash)$/.test(on)) sound.play(on, at, .4 + .3 * v, { pitch: .08 }); else if (/^(boards|stairs)$/.test(on) && level.loose(at)) sound.play('floorCreak', at, .3, { pitch: .06, delay: .05 }); return on;
}
