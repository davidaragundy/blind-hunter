# Open problems

From full playthroughs, 25 to 29 December 2026. About 84 problems were found and most are fixed. This lists what was still open when work stopped on 29 December, most important first. Places are `x z heading` as printed by the test tools; "live" means main a5763b6 unless it says otherwise.

What was covered: all four routes were played to the last scene on main bf3b29f or older. On a288fa2 the quiet and loud routes were played and looked at to the end. On a5763b6 the third and fourth were stopped halfway (third at the deputy, fourth at the barn), so **both routes that shoot in the last part have not been seen on that version.** All of it ran in software rendering without a graphics card; the real frame rate on a Mac or an iPhone was never measured.

## 1. Breaks or stalls the game

- **Eric keeps letting go of Kayla in the cellar** (`src/levels/air.ts`, way out through the hole in the wall, after her card). He takes her under the arms, lets go and has to start over, about nine times in 90 seconds, at 4.90 7.69 with her at 5.34 8.13. The first `haul` ends when he is within .8 m of 4.4 7.1; he is at .77 bent down and at .83 standing up, so it asks again. The end has to stay reached once reached (`there ||=`), as the second haul does. The Level designer reported it fixed on their branch; it was not on `origin/claude/project-thread-ivv6ou` when this was written. Check `air.ts` first.
- **Supper: Randy did not sit down** (ground floor, broken-window route, seen once in the fourth route, cause unknown). He stayed at 10.1 4.2, the supper did not go on, and Eric died under the table at 138 s. The second try went well.

## 2. Finished on a branch, not on main when this was written

See with `git log origin/main..origin/<branch>`. Nothing here was checked in a full run.

| Branch `claude/project-thread-…` | What it holds |
|---|---|
| `ugx44f` (95dabd0) | Cheaper drawing: glass was drawn twice, lamps that are out still worked out shadows |
| `ro6h2t` (fe8de49) | Subtitles readable on lit surfaces, shells shown only while a gun is out |
| `suapc2` (b1490b6) | Kayla's face and hair, Lindsey's hair, the truck's gauges, softer light on faces |
| `utt6z7` (eae7077) | People act what they say: lips, eyes, gestures |
| `2li9o6` (a62e08f), `7bwbo5` (a2b59f2) | New recordings and the sounds that go with them |

## 3. Scenes that don't work as they should

- **Randy's confession is almost black** (quiet route, siege, shot in the front hall, he sits at 6.7 6.6). For 22 seconds his face can't be seen during the biggest line of the story. In the back hall it is fine. Give him a light with a reason: his lamp, or headlights through the open door.
- **After Arlie is shot** (barber room, and pantry at 6.7 4.6): new on a5763b6, Eric puts the gun away and kneels, Kayla goes to him. Never seen in a full run. Before, the view stayed on a wall for 32 seconds.
- **"Step in front of him"** (siege, Eric between Randy and Arlie) was never seen on film.
- The opening call was not filmed again after its captions and the "Any key" tip changed. It runs on the sound card's clock, so film it in real time.
- No full run was made with the phone layout.

## 4. Looks

- Jagged edge of light on Arlie's clothes, like a torn stain, clearest on his trousers when Kayla is taken out of the chair.
- The flashlight burns Kayla's face flat and white at half a metre (back door, last part). `suapc2` may fix it.
- Kayla's hair from above, while she is pulled: blocky steps along the parting, a hard cut at the forehead, a glossy forehead. `suapc2` may fix it.
- Lindsey's hair takes no light beside the police car; from behind she looks headless. `suapc2` may fix it.
- The grass at the mouth of the drive ends in one hard straight line where it meets the road.
- Reported as not done: all green boots are identical and spotless, Jeremy's overalls shimmer, Arlie's barber jacket, tiny white dots at Lindsey's neckline.
- Not checked again after a fix: Kayla's fingertips through the steel door, the black shadow patches on Cody, bright dots round the deputy, the revolver in the bag list after Randy takes it.

## 5. Speed

Limits per place: 350 draws, 600,000 triangles. Counted on a288fa2, before `ugx44f`. Its author measured new numbers at some of these spots, in brackets, not always with the same people there.

| Spot | Draws | Triangles |
|---|---|---|
| Kitchen by the cellar door, 9.9 4.7 heading 213 | 1141 (330) | 1.36 M |
| Yard at the end, first picture, 6.7 12.1 heading 62 | 917 (198, not the first picture) | 1.38 M |
| Front hall in the siege, 6.7 7.2 heading -114 | 816 (352) | 0.89 M |
| Coming down for the shave, 7.7 7.9 heading 90 | 812 (237) | 1.11 M |
| Yard, first picture after the drive, 6.6 21.1 heading 267 | 666 | 1.53 M |
| Under the house, 5.9 4.6 heading -95 | 599 (200) | 0.79 M |
| Under the supper table, 10.6 7.7, 150 seconds | 583 (361) | 0.86 M |
| Stairs by the steel door, 7.8 8.2 heading -90 | 581 | 0.72 M |
| In the barber's chair, 1.9 6.8 | about 450 | not noted |
| Way out by the back door, 6.6 1.7 heading -25 | 424 (208) | 0.77 M |
| Last scene in the car, 10.1 18.4, one minute | 357 to 380 | 0.73 M |
| Barn with Randy, -5.8 4.5 heading -248 | 305 (250, without Randy) | 0.65 M |

## How to check

Start `npx vite --port 5180 --host 127.0.0.1`, then:

- `node tools/test/whole.mjs <out> --route=quiet|loud|third|fourth --qa --film --every=2 --busy=2 > run.log` plays a whole route with pictures and prints draws and triangles for each. `--film-from=<part>` plays the earlier parts without pictures, so he carries the right things; `--from=<part>` starts there without them. Parts: road, yard, ground, upstairs, shave, cellar, barn, deputy, siege, under, air, out, end.
- `node tools/test/sheet.mjs <out> run.log <part>` lays the pictures of one part out on sheets.
- About 25 to 30 minutes a route on 4 cores, 3 to 5 GB of memory each, so two at once at most on 16 GB.
- The routes differ in choices, listed as `R` in `whole.mjs`. `third` and `fourth` shoot in the last part (`SHOOT`, `FELL`).
