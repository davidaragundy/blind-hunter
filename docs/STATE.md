# Where the work stands

Handoff notes, 22 December 2026. The README explains the files, controls and how to add a place.

## Working and checked
- The room: chained door, one dead man, shotgun, menus, touch layout, settings, stories, moving between places.
- Sound (`src/engine/ears.ts`, `audio.ts`): four measured heads as fixed filters, a delay for each ear, near-ear boost, ten echoes from the real walls, sound bending round doorways, shut doors muffling. Nothing swaps while it plays, so it has no grain. Measured the same in Chrome and iPhone Safari (simulator). Nobody has judged it by ear yet: the Sound check page exists for that. AudioWorklet was avoided because phones open the game over plain http on the local network, where it is not available.
- Every effect is a free recording (CC0) cut by `tools/cuts.py` (`python3 tools/sounds.py [names]` rebuilds). Sources with links: `tools/freesound.json`. No grunts, stings or music.
- `Level.hear` works out how a sound reaches you: straight, through a wall or floor from its true side (dull), and round by the doorways. A place can say `rooms` (names for its rectangles, for echoes), `wells` (`[x, z, 1 up or -1 down]`, where the stairs are) and `ground` (floor sounds: boards, lino, rug, stone, stairs, grass, leaves, gravel). `Level.footfall` picks the step for the floor and the foot. Checks: `where`, `sources` (every sound comes from the thing that makes it), `steps`, `muffle`, `ears`.

- Crosshair, title, pause, death and settings screens, looked at on a computer and an 852x393 phone. `tools/title.js` makes the title picture. In Chrome and Edge the game plays in full screen (a setting) so Escape can pause without the browser's notice returning.
- Porch, then the cellar room, then the basement, start to finish. Dying goes back to the last checkpoint, and closing the page keeps it (localStorage `blind-hunter-at`).
- The three enemies (`src/game/enemy.ts`): Cody (`crawler`), Arlie (`pa`) and Lindsey (`mimic`), plus the dead man in the cellar; Dustin is built for the supper scene. All are built by `tools/enemy` from CC0 data, so they may be public.
- The basement story (`src/levels/basement.ts`): find Nora, throw the breaker, come back past the mimic and Pa, hold out 68 s for the lift, ride up. The lift waits above you instead of coming down on your head.
- Sound finds its way round corners on its own coarse grid with a cache (`waft` in `level.ts`). Before, it took a sixth of a computer's time in the basement.
- The .38 (`src/game/revolver.ts`, held by `father.ts`): `await hands.arm('revolver', { rounds: 3, look: true })` draws it, opens the drum and shuts it; `hands.arm('none' | 'shotgun')` changes. Load it early with `game.assets.model('revolver.glb')`. Never reloaded. Arlie takes it: play `Take_Gun`, then `hands.taken(e.root, e.bones.get('hand_r'), F.at, 1.25, F.hold, F.pull)` with `F = e.facts.Take_Gun`, him 0.84 m ahead and facing you; the gun stays in his hand. Check: `revolver`.
- More he does with his hands (`src/game/father.ts`, all in the `Hands` interface): `hands.pick(at, () => input.down, { pins: 3, turned })` picks a lock (`at` is the keyhole, -z into the door, he brings his eyes to it): hold to lift a pin, let go within half a second once it gives, or it drops back; walking away returns false; `hands.picking` tells the interface where he is. `hands.listen(id, (phone) => promise)` holds a phone to his ear until the promise is done; play its sound at `phone`. `hands.ready('stone')` holds a stone up, the trigger throws it, glass in its way breaks (`things` of kind glass). `hunter.fumble()` loads the empty shotgun shell by shell with shaking hands, about 11 s, and a shot can cut in after the first shell. Check: `tricks`.
- His hands (`src/game/father.ts`, `limbs.ts`): bare, ring and watch. Without a gun the right hand acts, with one the left does while the gun drops. He steps up, stoops and leans by himself. Grips: knob, lever, pull, edge, lid, key, grab, pinch, push.
- Gun and hands (`src/game/arms.ts`): the bought takes move the fingers, springs add sway, kick and weight. The gun cants to show the port, the bolt drags the empty out and it is thrown, then lands in the world as a real thing. Timings: slide back .44 s, home .595 s; sounds and shell hang on those.

## Still to do
- David has not judged the basement, the 3D sound or the new effects. Nobody has run it on a real iPhone; the cloud machine draws in software, so it cannot measure frame rate.
- Voices: Nora is cut from one Gemini take of her whole story, so she stays one person, and she now says the instructions you used to think to yourself (the breaker, the locked cage, the lift). The mimic is the same designed voice in its own take, flat and calm, never with knocks, with its own words. Pa is cut from one Gemini take of his supper scene; a take of his whole script comes next. Files keep their names in `public/assets/sounds`, and `sounds.json` holds their lengths.
- Later: blood and hit puff looked at closely, desktop Safari, Firefox, a gamepad.

## Files that are not here
`raw/` is not in this repository and must not be. It is only needed to rebuild surfaces, props, gun or sounds, not to build levels or play. Poly Haven files can be fetched again with `tools/fetch_polyhaven.py`. The people are built from free downloads, see the README.

## Checks
`pnpm dev`, then `node tools/test/play.mjs <out folder> tools/test/checks/<name>.js`, with `--phone` for `phone` and `menu`. They print what happened, `FAILED` when one throws. `door`, `muffle`, `ears`, `room`, `sight`, `kayla`, `people`, and with `--place=basement` also `basement` and `lift`, judge themselves; `basement` plays the whole thing by itself. For the rest, read the output and pictures. On Linux it draws in software, so only the last picture of each stretch is drawn.
