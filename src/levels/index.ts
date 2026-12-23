/** Every place in the game, by name. The story runs yard, ground, basement. porch and room are the old story's, kept only until the cellar is built from them. Add ?place=name to the address to start in one. */
import type { Place } from '../game/stage'; import { porch } from './porch'; import { room } from './room'; import { basement } from './basement'; import { demo } from './demo'; import { ground } from './ground'; import { yard } from './yard';
export const PLACES: Record<string, Place> = { porch, room, basement, demo, ground, yard }; export const FIRST = 'yard';
