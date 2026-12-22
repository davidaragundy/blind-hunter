# Where the work stands

Handoff notes, 22 December 2026. The README explains the files, controls and how to add a place.

## Working and checked
- The room: chained door, one dead man, shotgun, menus, touch layout, settings, stories, moving between places.
- Sound (`src/engine/ears.ts`, `audio.ts`): four measured heads as fixed filters, a delay for each ear, near-ear boost, ten echoes from the real walls, sound bending round doorways, shut doors muffling. Nothing swaps while it plays, so it has no grain. Measured the same in Chrome and iPhone Safari (simulator). Nobody has judged it by ear yet: the Sound check page exists for that. AudioWorklet was avoided because phones open the game over plain http on the local network, where it is not available.
- Real recordings for shells, lock, swings, wet steps and chimes. `tools/sounds.mjs` keeps those five. Do not use the `pain` sounds: they are grunts.

- Crosshair, title, pause, death and settings screens, looked at on a computer and an 852x393 phone. `tools/title.js` makes the title picture. In Chrome and Edge the game plays in full screen (a setting) so Escape can pause without the browser's notice returning.
- Porch, then the cellar room, then the basement, start to finish. Dying goes back to the last checkpoint, and closing the page keeps it (localStorage `blind-hunter-at`).
- The three enemies (`src/game/enemy.ts`): crawler, Pa with his shovel, and the mimic, all looked at in every pose. Without an enemy model every place still works, only empty.
- The basement story (`src/levels/basement.ts`): find Nora, throw the breaker, come back past the mimic and Pa, hold out 68 s for the lift, ride up. The lift waits above you instead of coming down on your head.
- Sound finds its way round corners on its own coarse grid with a cache (`waft` in `level.ts`). Before, it took a sixth of a computer's time in the basement.
- Gun and hands (`src/game/arms.ts`): the bought takes move the fingers, springs add sway, kick and weight. The gun cants to show the port, the bolt drags the empty out and it is thrown, then lands in the world as a real thing. Timings: slide back .44 s, home .595 s; sounds and shell hang on those.

## Still to do
- David has not judged the basement, the 3D sound or the new effects. Nobody has run it on a real iPhone; the cloud machine draws in software, so it cannot measure frame rate.
- Voices: Nora's new lines (Lauren) and Pa's. Files keep their names in `public/assets/sounds`, and `sounds.json` holds their lengths.
- New enemies with a free licence, so the public site has them.
- Later: blood and hit puff looked at closely, desktop Safari, Firefox, a gamepad.

## Private files
`public/assets/enemy.bin` (the zombie, Fab licence) and `raw/` are not in this repository and must not be. Without `enemy.bin` the game runs with nobody in it. `raw/` is only needed to rebuild surfaces, props, gun, enemy or sounds, not to build levels or play. Poly Haven files can be fetched again with `tools/fetch_polyhaven.py`.

## Checks
`pnpm dev`, then `node tools/test/play.mjs <out folder> tools/test/checks/<name>.js`, with `--phone` for `phone` and `menu`. They print what happened, `FAILED` when one throws. `door`, `muffle`, `ears`, `room`, `sight`, and with `--place=basement` also `basement` and `lift`, judge themselves; `basement` plays the whole thing by itself. For the rest, read the output and pictures. On Linux it draws in software, so only the last picture of each stretch is drawn.
