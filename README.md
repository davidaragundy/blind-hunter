# Blind Hunter

A first person horror story for any browser, on a computer or a phone. Eric Hostetler's daughter never came home. He follows her last call to a farmhouse in the hills, and the family in it has reasons of its own. Realistic, slow and dark; every place is a real one, and there is more than one way through. Wear headphones.

## Run it

```bash
pnpm install
pnpm dev
```

It prints two addresses: one for this computer, one for a phone on the same Wi-Fi. `pnpm build` writes the finished game to `dist/`.

## Controls

Keyboard and mouse: WASD, Shift to run, X to turn round quickly, mouse to turn, right button to aim, click to shoot, R to reload, E to use what is in front of you, Space to jump, C to crouch and crawl, G to see the goal again, H to treat a wound, 1 for bare hands, 2 for the gun, 3 for the wrench, the wheel for the next of them, F for the light, Tab for the backpack. A gamepad works too, laid out like most survival horror games. Every key, mouse button and gamepad button can be changed, and run, crouch and aim can be held or toggled, in Settings. On a phone: a joystick, buttons you can move and resize in Settings, and drag anywhere else to turn.

## Where things are

| | |
| --- | --- |
| `src/engine/` | `view` picture and quality levels, `audio` positioned sound, `physics` Rapier, `nav` ways to walk, `anim` blended clips, `input`, `assets` |
| `src/game/` | `game` one try at a place, `level` builds a place from JSON, `hunter` you, `arms` the gun and the hands on it (pose, springs, kick, the empty shell), `father` (+ `src/game/father/`: `math`, `hand`, `lights`, `combat`, `tools`, `interact`) his free hands: they reach, grip, turn, take and let go, `limbs` one arm and how fingers bend for each grip, `skin` skin, shirt and watch, `puffs` smoke, fire and sparks, `enemy`, `ragdoll`, `door`, `fx` |
| `src/levels/` | one file per place: its sounds, what comes next, and its story as a list of steps (`src/game/stage.ts` has the words for it) |
| `src/ui/` | menus, the crosshair (`sight`), shells (`ammo`), health, what heals, where a blow came from, finds (`body`), action prompt (`prompt`), hints for his hands (`tip`), inventory (`bag`), touch controls, styles |
| `src/settings.ts` | what the player chose |
| `tools/levels/` | one script per place. `node tools/levels/room.mjs` writes `public/assets/room.glb` and `room.json` |
| `tools/lib/` | `kit` walls with real relief and boards, `place` furniture layout, `ktx` picture compression |
| `tools/test/play.mjs` | drives the real game in Chrome, step by step, and takes pictures |
| `src/levels/stops.ts` | every point of the story you can start from. Open the game with `?test` (`?test=off` hides it) and pick one; `src/game/jump.ts` gets there by running the real story fast. Change a step or a goal of the story, and change its stop too, then run `node tools/test/play.mjs <out> tools/test/checks/stops.js --place=yard` |
| `tools/enemy/` | builds the people: `build.py` shapes and paints them, `living.py` skin, wrinkles, beard and glasses of the living, `hair.py`, `motion.py` how they move, `moves.py` and `moves.mjs` moves added to finished people without building them again (no MakeHuman needed), `pack.mjs` writes `public/assets/people/` |
| `tools/revolver.py`, `tools/revolver.mjs` | the .38, from the Detective Special in CREDITS.md (`pip install bpy`): takes it apart into the parts `src/game/revolver.ts` moves, then packs it |
| `tools/backpack.mjs`, `tools/backpack.py` | Kayla's backpack, from the scan in CREDITS.md: `backpack.mjs light`, `backpack.py`, `backpack.mjs`. `src/game/backpack.ts` opens it |
| `tools/wrapping.mjs` | The torn paper of Kayla's present, from the model in CREDITS.md |
| `tools/jar.mjs` | The water jar, from the model in CREDITS.md |
| `tools/double.mjs` | Randy's double-barrelled shotgun, from the model in CREDITS.md |
| `tools/irons.py`, `tools/irons.mjs` | the lug wrench, the bolt cutters and the razor, from the models in CREDITS.md; `src/game/irons.ts` opens and shuts the cutters, `src/game/stroke.ts` holds the swings and punches, `src/game/barber.ts` the shave, `src/game/hush.ts` the hand over Cody's mouth, `src/game/manner.ts` what they share |
| `tools/gunbelt.py`, `tools/gunbelt.mjs` | the gun belt and holster, from the model in CREDITS.md: bends it round his hips, then packs it for `src/game/gunbelt.ts` |
| `tools/enemy/eric.py` | the father's own body, for looking down (`src/game/body.ts`) |
| `tools/gun.mjs`, `tools/arms.py` | gun and arms. `gun.mjs rig` writes the bones, `arms.py raw/arms` fits a MakeHuman body to them and paints skin and shirt (`-m` for shapes only, `MAKEHUMAN` is its data folder), `gun.mjs` packs both. `tools/fx.py` draws smoke and fire |
| `tools/relief/` | the bumps of each wall and floor scan, enough to build a place without `raw/` |

## Adding a place

1. Copy `tools/levels/room.mjs`, draw the new place, run it with node. It writes a `.glb` and a `.json` to `public/assets/`.
2. `node tools/settle.mjs <name>` lets everything loose find the place it really rests in, and makes small things that stand on something loose too. Then `node tools/bake.mjs <name> 128` for the light. Both need `pnpm dev`.
   `node tools/shapes.mjs <name>` writes down what people bump into, so the place loads faster. Run it after settle.
   Last, `node tools/see.mjs <name>` works out what can be seen from every spot, so nothing else is drawn (python3 with numpy and embreex, about a minute). Without it, or with an old one, the place still works but draws everything.
3. `node tools/test/play.mjs <out> tools/test/checks/clash.js --place=<name>` swings every door, lid and drawer and names what it would cut into.
4. Add `src/levels/<name>.ts` and list it in `src/levels/index.ts`.
5. Play it with `?place=<name>` in the address. `?fps` shows how fast it runs.

```ts
export const porch: Place = { file: 'porch.json', next: 'room', async story(s) {
  await s.wait(2); s.say('The chimes are by the door.');
  await s.use(new Vector3(4, 1, 2), 'Open'); s.door('FrontDoor').unlock();
  await s.enter([5, 1, 7, 3]); s.leave('room');
} };
```

`ground` in the JSON says what steps sound like in a rectangle, and `solid` lists fences and rails, which stop bodies but not sound. `tools/levels/porch.mjs` uses both.

A story can also `speak` from a place, `loop` a sound, set a `goal`, and mark a `checkpoint`; `s.from` says which checkpoint this try starts at. Boxes in the JSON with an `id` that starts with `shells` are picked up by walking past them. `sees` and pieces named `r<number>_` let a big place draw only what can be seen. `src/levels/ground.ts` uses all of it.

A story must also work when `s.spawn` returns null: the tests play places empty.

## Changing the people

`tools/enemy/build.py` needs Python with numpy, scipy, numba and pillow, and two free downloads: MakeHuman's data folder (the `makehuman-data` package of Ubuntu or Debian, unpacked) and Quaternius's Universal Animation Library 1 and 2.

```bash
export MAKEHUMAN=<...>/usr/share/makehuman/data MOTION=<folder with both libraries>
python3 tools/enemy/build.py /tmp/people        # or add names: randy ricky cody lindsey arlie dustin kayla jeremy bragg drema arm
node tools/enemy/pack.mjs /tmp/people
MOTION=raw/motion python3 tools/enemy/moves.py /tmp/moves   # always after pack.mjs: the moves added later, laid on the finished files
node tools/enemy/moves.mjs /tmp/moves
```

`people.json` tells the game when each foot lands, how fast each walk covers ground and when each blow hits, so sounds and damage follow the clips by themselves.

## Rules worth keeping

- Metres. In code, x and z are the floor and y is up. In level scripts, x and y are the floor and z is up, in centimetres for furniture. Turns are degrees: 0 looks along +x, 90 along +z.
- Every sound belongs to something you could point at. No music, no unexplained ambience. Use `sound.play(name, where, volume)`; the way round corners is worked out for you.
- Anything loud calls `level.noise(where, metres)`, so enemies can hear it.
- The mouse is taken once and kept, even after dying: browsers show their own Escape notice every time it is taken again after Escape. Go through `input.lock()` and `input.fill()`, nothing else.
- The crosshair ring is drawn from `hunter.spread`, the same number the pellets use. Change the spread there and nowhere else.
- Everything he does with his hands goes through `hands.act` (`src/game/hands.ts`): say which grip and where, and move the thing yourself while he holds it. For a place's own story, `s.use(at, label, reach, grip)` does it
- The gun is drawn through its own longer lens (`view.near`), so its place in the picture is not its place in the world. Things that leave the gun start in `view.hands` and are moved across in `arms.ts`. The front bead stays clear of the mark in the middle of the screen, below and right at rest and straight below when aiming (`HOLD` in `arms.ts`), on wide and upright screens.
- Anything he can carry is one line in `src/game/bag.ts`, plus a model in `src/game/items.ts` or a page in `src/game/papers.ts`. A place puts one down with `s.find(id, count, at)`, or in its JSON as a thing of kind `take` with no parts. After changing a model run `tools/items.js` for its inventory picture. A wound closes by itself only to 55 of 100. The inventory never shows or hides anything that gives a scare away.
- On phones the browser's own gestures (selection, magnifier, zoom, back-swipe) are refused in `src/ui/guard.ts`. CSS alone does not stop them on iPhone. Check with `node tools/test/touch.mjs`.
- Doors open from any shot fired towards them. Nobody should ever be stuck.
- Never commit `raw/`. Everything in this repository is open, so only add files whose licence allows that.
