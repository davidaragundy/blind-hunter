/** Every place in the game, by name. Add ?place=name to the address to start in one. */
import type { Place } from '../game/stage'; import { porch } from './porch'; import { room } from './room'; import { basement } from './basement'; import { demo } from './demo'; import { ground } from './ground';
export const PLACES: Record<string, Place> = { porch, room, basement, demo, ground }; export const FIRST = 'porch';
