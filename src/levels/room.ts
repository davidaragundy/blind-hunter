/** The cellar room: one chained door, one dead man behind it. */
import type { Place } from '../game/stage';
export const room: Place = { file: 'room.json', arena: true, async story(s) { if (s.game.peopled) return; await s.enter([11, 1.83, 12.6, 3.23]); s.win(); } }; // with nobody in it, the end of the hall is the end
