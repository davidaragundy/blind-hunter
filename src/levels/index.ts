/** Every place in the game, by name. Add ?place=name to the address to start in one. */
import type { Place } from '../game/stage'; import { porch } from './porch'; import { room } from './room';
export const PLACES: Record<string, Place> = { porch, room }; export const FIRST = 'porch';
