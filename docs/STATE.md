# Where the work stands

Handoff notes, 22 December 2026. The README explains the files, controls and how to add a place.

## Working and checked
- The room: chained door, one dead man, shotgun, menus, touch layout, settings, stories, moving between places.
- Sound (`src/engine/ears.ts`, `audio.ts`): four measured heads as fixed filters, a delay for each ear, near-ear boost, ten echoes from the real walls, sound bending round doorways, shut doors muffling. Nothing swaps while it plays, so it has no grain. Measured the same in Chrome and iPhone Safari (simulator). Nobody has judged it by ear yet: the Sound check page exists for that. AudioWorklet was avoided because phones open the game over plain http on the local network, where it is not available.
- Real recordings for shells, lock, swings, wet steps and chimes. `tools/sounds.mjs` keeps those five. Do not use the `pain` sounds: they are grunts.

## Started, never run
**Enemies, `src/game/enemy.ts`.** It has `kind`: dead, crawler, pa, mimic. The room's dead man still passes the fight, death and door checks. The other three compile but have never been spawned or looked at. To check first: how the crawler moves and jumps, the shovel's direction in Pa's hand (which end is the blade is a guess), and Pa getting up (his fall blends into the end of `Burst_A` played backwards).
- `Game.spawn` and `Stage.spawn` do not take a kind yet. They should pass it, set `e.onSpeak = game.onSay`, and give Pa the prop `rusted_spade_01` with `e.give(group)`, loaded beforehand.
- A crawler that waits: `e.asleep = true`, then `e.wake(you.pos)`.

**Basement, `tools/levels/basement.mjs`** writes `basement.glb` and `basement.json`. Not in `src/levels/index.ts`, and never opened in the game. `level.ts` does not read these fields yet:
- `sees`: for each walk rectangle, which others are visible from it. Meant for hiding everything else. Meshes start with `r<number>_`, props go by where they stand.
- `ghost: true` on a prop: no collision. `id` on a prop: so the story can find it (`shells1` to `shells5`, ammo boxes).
- `castShadow` goes by name (Timbers, Door, Chain, Post), and the piece names already follow it.

## Still to build
- Stage: checkpoints (dying in the lift fight must not mean starting over), looping sounds, a function run every frame, shells picked up by walking near, an end screen with its own words, and a height added to the camera for the lift ride.
- The basement story, with places in metres (x, z):
  1. Start 3.4, 16.3. Door slams at the top of the stairs (1.6, 13.4). "You came back. We took your eyes, and you came back."
  2. Nora (19.5, 3, behind the shelf in the cage) knocks twice, then "I'm over here", every 7.5 s. A crawler sleeps in the hall at 15.2, 16.2 and wakes when you pass x 8.6.
  3. At the cage door (22.1, 3.4): she explains the breaker and says to be quiet. Checkpoint. A crawler at 3.6, 7.6.
  4. Breaker at 1.2, 5, follow the hum past the boiler (6.4, 3.2). Checkpoint. Steps upstairs, "Who touched my lights?", then Pa comes from 2.9, 15.9.
  5. The mimic calls in Nora's voice with no knocks from 15.8, 12.6, or 20.4, 12.4, or 23.6, 14.6. Another crawler at 15.8, 8.2 after 22 s.
  6. Use the cage door (leaf `CageDoor`, locked). Lift switch at 25.8, 7. Checkpoint. Hold out 68 s: crawlers at 4 s (21.8, 13.6), 17 s (chute 24.6, 8.3), 36 s (14.5, 8.2), 47 s (chute), 54 s (21.8, 13.6), and Pa at 24 s.
  7. The `Lift` mesh comes down over the last 12 s. Get in (24, 3.2 to 26, 5.6) and ride up a shaft 6.5 m tall. Two bangs, then the real Nora from below: "Don't get in! That isn't me! I'm still down here!" Then at your ear: "Thank you for opening the door." It is in front of you, and black.
  8. Hanging chains rattle when anything walks through them: 22.6, 11.5 to 24.6, 12.1, and 17.6, 7.7 to 18.2, 8.9. Stairs foot 2.9, 15.9.
- Voices are on their own branch and need merging.
- The porch is done and is the first place; it goes on to `room`. When the basement is in, change `next` and `s.leave` at the end of `src/levels/porch.ts`. It has no spoken lines. Its check is `porch.js` with `--place=porch`.
- Later: blood and hit puff looked at closely, a real iPhone, desktop Safari, Firefox, a gamepad, and hosting.

## Private files
`public/assets/enemy.bin` (the zombie, Fab licence) and `raw/` are not in this repository and must not be. Without `enemy.bin` the game runs with nobody in it. `raw/` is only needed to rebuild surfaces, props, gun, enemy or sounds, not to build levels or play. Poly Haven files can be fetched again with `tools/fetch_polyhaven.py`.

## Checks
`pnpm dev`, then `node tools/test/play.mjs <out folder> tools/test/checks/<name>.js`, with `--phone` for `phone` and `menu`. They print what happened, `FAILED` when one throws. `door`, `muffle` and `ears` judge themselves; read the output and pictures of the rest. On Linux the script uses software drawing, which has not been tried.
