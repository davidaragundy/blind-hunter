# Where the work stands

Handoff notes, 30 December 2026. The README explains the files, controls, and how to add a place. When in doubt, the source code is the source of truth.

## Active places and cast
- **Story order**: `road` (`src/levels/road.ts`, `drive.ts`, `call.ts`) → `yard` (`src/levels/yard.ts`, `barn.ts`) → `ground` (`src/levels/ground.ts`, `supper.ts`, `shave.ts`, `siege.ts`, `out.ts`) → `upstairs` (`src/levels/upstairs.ts`) → `cellar` (`src/levels/cellar.ts`, `air.ts`, `deputy.ts`) → `sundays` (`src/levels/sundays.ts`).
- **Legacy / check places** still registered in `src/levels/index.ts`: `porch`, `room`, `demo`, `morning` (used for door/body/arms/audio checks and legacy regression tests; not part of the main story loop).
- **Cast**: Eric Hostetler (46, father), Kayla (daughter), Arlie (82, ex-barber with dementia, `pa`), Randy (Arlie's son), Lindsey (held 11 years as "Connie", `mimic`), Cody (`crawler`), Deputy Bragg, and Drema.
- **No black between places**: `s.leave(place, way, { to, seconds, feet, gap, loud })` hands perspective/depth frames to `src/engine/way.worker.ts` on `.way` while loading the next place under `s.cover()`. `s.show()` dissolves over `.7 s`.

## Key subsystems
- **Hands & weapons (`src/game/father.ts` + `src/game/father/`)**:
  - `src/game/father.ts`: thin `Father` orchestrator (298 lines) implementing `Hands` (`src/game/hands.ts`), re-exporting `Hand`, delegating cleanly to domain modules with zero runtime circular imports.
  - `src/game/father/math.ts`: pure math, orientation, grip frames, `SEAT`, and flame shader helpers.
  - `src/game/father/hand.ts`: `Hand` kinematics, wall-yielding (`yield`), `Give` avoidance (`apart`), and finger bending.
  - `src/game/father/lights.ts`: flashlight, chest lamp, lighter, candle, kerosene lantern, flame swing physics.
  - `src/game/father/combat.ts`: `.38` revolver, lug wrench, fists/shoves, belt/holster swaps, throwing stones, wrestling, kicking, heaving.
  - `src/game/father/tools.ts`: healing items, lockpicking, wrench/bolt-cutter work, backpack, keys, papers, coat, sill bracing.
  - `src/game/father/interact.ts`: generic `act`, dragging (`drag`/`dragLow`), shifting heavy furniture, water jar, `muffle`, `unwrap`, knocking, listening (`hark`, `listen`), feeling heat.
  - `src/game/arms.ts`: shotgun rig, wall-tucking (`tuck`), ADS, reload/fumble timing.
  - `src/game/body.ts`: Eric's torso, legs, boots, and chest lamp mount.
- **Acting (`src/game/acting.ts`, `lips.ts`, `score.ts`, `face.ts`)**: lip-sync and loudness envelopes drive jaw, lips, eyes, brows, breathing, sobs, tremors, hand gestures, and kneeling. `Enemy.thread(points)` navigates tight furniture gaps cleanly.
- **Sound (`src/engine/ears.ts`, `audio.ts`, `echo.ts`, `air.ts`, `src/game/knocks.ts`, `foley.ts`)**:
  - Measured HRTF heads (SADIE II, Apache 2.0) as fixed filters with Lanczos-3 resampling if `ctx.sampleRate !== rate`, deduplicated loading, no noise reduction, and no per-frame filter mutations.
  - Ray-traced room echoes (`echo.ts`), continuous ambient air beds (`air.ts`) cleaned up when faded to `0`, narrowband `{ phone: true }` line, world-space muzzle/breech positions for shotgun sounds.
  - Free CC0 recordings cut by `tools/cuts.py` (`tools/freesound.json`). No music, heartbeats, or unexplained background ambience.
- **Physics & collision (`src/engine/physics.ts`, `shapes.ts`, `src/game/things.ts`, `ragdoll.ts`)**: Rapier convex decompositions (`<place>.shapes`), doors via `go()`/`glides()`, loose things parked when still, `Level.keep` wall avoidance for hands/muzzles.
- **Rendering & speed (`src/engine/view.ts`, `assets.ts`, `baked.ts`, `lean.ts`, `spares.ts`, `src/game/seen.ts`)**: `.seen` visibility culling (layer `HID`), spare light pool to prevent shader hitching, LOD meshes for distant people (`lean.ts`), Auto quality stepping capped at ~60 fps (`skips`).
- **UI & touch (`src/ui/`)**: minimalist white text with `--edge` stroke (no boxes/gradients/glows), iPhone safe-area insets (`--sat/--sar/--sab/--sal`, `100dvh`), `Touch` layout editor (`.pads.away:not(.edit)`), keyboard/mouse/gamepad rebinding, zero idle DOM churn.

## Improvements (30 Dec 2026)
- **PR #1 (`fac876e`)**: Fixed softlocks, collisions, and wall clipping (`walls.js` shotgun 4/52 → 1/52 at `0.04 m`, 0 barrel hits; `stops.js` 42/42 `ok`).
- **PR #2 (`82a8480`)**: Cut load times by 27–54%, draws by 15–32%, tris by 18–35%, and texture memory to ≤ 332 MB on every active place while preserving `faceMax: 2048`.
- **PR #3 (`02a9dea`)**: Fixed sleep eye guards (Kayla), Lindsey neck roll (`headXDotUp: 0.987`), Arlie tremor continuity, and scene pacing.
- **PR #4 (`cf3dd80`)**: Fixed irregular rim terminator on clothes, improved `softHair`/`softSkin`/`softCloth`/eye shaders, and reduced close flashlight wall blowout (`lampI: 25.38 → 3.52`, `spillI: 10 → 0.49`).
- **PR #5 (`0c529f8`)**: Upgraded tangential wall sliding, forward-only sprint, jump buffer/hop, quick-turn cancel, ADS auto-aim, revolver cylinder check (`R`), shove hitstop/jolt, and door hold duration (`Q` preserved as draw/holster).
- **PR #6 (`e4dd389`)**: Deduplicated HRTF loading, added Lanczos-3 resampling, cleaned expired `Spot` sends / `stunner` / faded `air` beds / finished `knocks` rubs, smoothed `Echo.put()`, added world-space shotgun positions, `dry: true` on `carInside`, and preloaded `shovel`/`rush`/`drag`/`fist`.
- **PR #7 (`3936ccc`)**: Safe-area vars + `100dvh`, cached touch geometry, `44 px` touch pick targets, removed `.reading.held` gradients, fixed `.pads.away:not(.edit)` editor visibility, `Reader`/`Check`/`healSnap` cleanup, 0 idle DOM mutations, and generated `public/assets/items/padkey.webp`.
- **PR #8**: Split `src/game/father.ts` (768 lines, 207 KB → 298-line orchestrator + 6 modules under `src/game/father/`), removed duplicate `Hands` declarations (`pry?`/`smash?`/`pane?`), synced `docs/STATE.md`, `README.md`, and `docs/OPEN-PROBLEMS.md`.

## Files that are not here
`raw/` is excluded from this public repository. Poly Haven assets can be refetched via `tools/fetch_polyhaven.py`; characters build from free MakeHuman + Quaternius CC0 data (see README).

## Still to do / open items
See `docs/OPEN-PROBLEMS.md` (`## Updated 30 Dec 2026`). Key owner items:
- 11 Gemini TTS lines pending in `tools/voice/drama/patch-1.txt` (`J15 A96 A97 A32 A37 A85 D102 D143 D19 R18 R48` on `gemini-3.8-flash-tts`).
- Lindsey's right elbow/sleeve skinning kink in `sundays` (Blender `.glb`).
- Optional `node tools/bake.mjs road 32`.
- Real hardware verification: iPhone/Safari, MacBook GPU/fans, voices and HRTF spatial audio by ear, physical gamepad.

## Checks
With `pnpm dev` running on `:5180`:
```bash
node tools/test/play.mjs <out> tools/test/checks/<name>.js --place=<place>
```
Pass `--phone` for `phone` and `menu`. Use targeted checks (`walls`, `body`, `arms`, `ground`, `yard`, `stops`, `ears`, `muffle`, `phone`, etc.); do not run `tools/test/whole.mjs` unless explicitly requested.
