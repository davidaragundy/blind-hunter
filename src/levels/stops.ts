/** Every point of the story that can be tried by itself, in order. Open the game with ?test and pick one (src/ui/stops.ts shows them, src/game/jump.ts gets there).
    A stop with `start` begins from the state given there. One without goes on from the stop above it: `go` does what the player would do in between, and the real story runs, only fast and in the dark. `here` says when it has arrived.
    When a step of the story changes, change its stop, then run: node tools/test/play.mjs /tmp/stops tools/test/checks/stops.js --place=yard */
import type { Saved } from '../game/game'; import type { Jump } from '../game/jump'; import { POCKETS } from '../game/bag';
export type Stop = { id: string; /** What it is, as a player would say it. */ name: string; start?: Partial<Saved> & { place: string }; go?: (j: Jump) => Promise<unknown> | unknown; /** The goal on screen with its second line, or a test. */ here: RegExp | ((j: Jump) => boolean); /** Shown when the story itself says nothing at this point. */ goal?: string };
type Part = { name: string; stops: Stop[] };

/** What he has by then. */
const LIGHTS: [string, number][] = [['lighter', 1], ['candle', 1]], NOTE: [string, number][] = [['poster', 1], ['dellanote', 1]], IN: string[] = ['lighter', 'spareCandle'];
/** From her car on: the backpack, and what she kept in it. */ const HIS: [string, number][] = [...POCKETS, ['present', 1], ['backpack', 1], ['bandaid', 2]];
const road = { place: 'road', bag: POCKETS }, yard = { place: 'yard', bag: HIS }, ground = { place: 'ground', way: 'door', bag: HIS }, up = { place: 'upstairs', way: 'ground', light: 'candle' as const, bag: [...HIS, ...LIGHTS] };
const again = { place: 'ground', taken: IN, light: 'candle' as const, bag: [...HIS, ...LIGHTS, ...NOTE, ['housekeys', 1]] as [string, number][] }, revolver = { weapon: 'revolver' as const, rounds: 3 };
const below = { place: 'basement', way: '', weapon: 'shotgun' as const, tube: 5, reserve: 4, light: 'flashlight' as const, bag: [...HIS, ['lighter', 1], ['poster', 1], ['flashlight', 1]] as [string, number][] }, mine = { ...below, place: 'mine', way: 'named' }, mill = { ...mine, bag: [...mine.bag, ['cagekey', 1]] as [string, number][] };
const dawn = { place: 'dawn', way: 'named', bag: [] };

export const PARTS: Part[] = [
  { name: 'The road', stops: [
    { id: 'call', name: 'The phone call', start: road, here: () => true },
    { id: 'car', name: 'Kayla’s car', start: { ...road, used: ['call'] }, here: /^Find Kayla/ },
    { id: 'nails', name: 'With her backpack', go: async (j) => { j.to(1.2, 1.7); await j.press('Take her things'); await j.until(() => j.has('backpack') && !j.game.hands.busy && !j.you.held); }, here: /Something tore/ },
    { id: 'help', name: 'His last call', go: (j) => { j.to(4.3, 6.1, 0); return j.press('Look closer'); }, here: (j) => j.game.hands.busy && !j.game.goal },
    { id: 'hill', name: 'The way up the hill', start: { ...road, from: 'called', bag: HIS }, here: /^Get into the house/ },
  ] },
  { name: 'Outside the house', stops: [
    { id: 'yard', name: 'Through the gate', start: yard, here: /^Get into the house/ },
    { id: 'knock', name: 'Somebody opens the front door', go: (j) => { j.to(6.6, 11.6, 270); return j.press('Knock'); }, here: (j) => !j.game.hands.busy && j.game.stage.marked('knocked') },
    { id: 'pick', name: 'Pick the back door lock', start: yard, go: async (j) => { await j.until(/^Get into/); j.to(-6.85, 4.6); await j.use('wiper'); await j.until(() => j.has('lockpick')); j.to(6.6, -1.3, 90); }, here: (j) => j.has('lockpick') },
    { id: 'pry', name: 'Pry the back door open', start: { ...yard, past: { road: ['wrench'] } }, go: async (j) => { await j.until(/^Get into/); j.to(6.6, -1.3, 90); }, here: (j) => j.game.stage.time > 5 },
    { id: 'throw', name: 'Throw the stone', start: yard, go: async (j) => { await j.until(/^Get into/); j.to(15, 7.45); await j.use('whitestone'); await j.until(() => j.has('stone')); j.to(16, 7.6, 180); }, here: (j) => j.has('stone') },
    { id: 'climb', name: 'Climb in through the window', go: async (j) => { await j.press('Get ready to throw'); await j.until(() => !!j.game.hands.holding && !j.game.hands.busy); await j.shoot([13.45, 1.6, 7.6]); await j.until(() => j.thing('dinpane').broken); j.to(14.6, 7.6, 180); }, here: (j) => j.thing('dinpane').broken },
  ] },
  { name: 'The ground floor', stops: [
    { id: 'dark', name: 'In by the back door', start: ground, here: /Get to the lamp/ },
    { id: 'glass', name: 'In through the window', start: { ...ground, way: 'window', past: { yard: ['dinpane'] } }, here: /Get to the lamp/ },
    { id: 'lit', name: 'With the lighter', start: ground, go: async (j) => { await j.until(/Get to the lamp/); j.to(2.35, 8, 180); await j.use('lighter'); }, here: /in the dining room/ },
    { id: 'supper', name: 'Hide at supper', go: (j) => { j.to(9.4, 8.9, 0); }, here: /^Hide under/ },
    { id: 'coat', name: 'Kayla’s raincoat', start: { ...ground, from: 'supper', taken: IN, light: 'candle', bag: [...HIS, ...LIGHTS] }, here: /by the back door/ },
    { id: 'shelf', name: 'The pantry shelf', start: { ...ground, from: 'coat', taken: IN, light: 'candle', bag: [...HIS, ...LIGHTS] }, here: /door on the recording/ },
    { id: 'steel', name: 'The steel door, locked', go: async (j) => { j.to(7.35, 4.2, 180); await j.use('shelf'); await j.until(() => j.thing('shelf').k > .95); j.to(7.6, 4.4, 270); }, here: /^Open the steel door/ },
    { id: 'stairs', name: 'Her voice from upstairs', go: (j) => j.use('Cellar'), here: /^Go up the stairs/ },
  ] },
  { name: 'Upstairs', stops: [
    { id: 'voice', name: 'Follow her voice', start: up, here: /Kayla’s voice/ },
    { id: 'bath', name: 'The bathroom', go: async (j) => { j.to(7.2, 3.5, 0); await j.use('SewDoor'); j.to(10.6, 2, 0); await j.until(/bathroom/); j.to(8.9, 3.4, 180); }, here: /bathroom/ },
    { id: 'across', name: 'The room across the stairs', go: (j) => { j.to(6.4, 1.7, 0); return j.until(/across the stairs/); }, here: /across the stairs/ },
    { id: 'wardrobe', name: 'The wardrobe', go: (j) => { j.to(3.2, 7.4, 180); }, here: /wardrobe/ },
    { id: 'paper', name: 'What she dropped', go: (j) => j.use('WardL'), here: /^Pick up what she dropped/ },
    { id: 'bed', name: 'His bedroom', start: { ...up, from: 'lindsey', bag: [...up.bag, ['poster', 1]] }, go: async (j) => { await j.until(/Find his keys/); j.to(6, 7.4, 60); await j.until(() => !j.thing('BedDoor').locked && j.thing('BedDoor').k > .4); }, here: () => true },
    { id: 'fingers', name: 'The keys in her hand', go: async (j) => { j.to(9.75, 5.5, 0); await j.use('quilt'); }, here: /keys from her hand/ },
    { id: 'drawer', name: 'Her drawer', go: async (j) => { await j.use('fingers'); await j.until(() => j.thing('housekeys').offer() !== null); await j.use('housekeys'); }, here: /^Open her drawer/ },
    { id: 'run', name: 'He wakes up', go: async (j) => { await j.use('her_door01'); await j.use('dellanote'); await j.use('revolver'); }, here: /^Run/ },
  ] },
  { name: 'The ground floor again', stops: [
    { id: 'hide', name: 'He comes down after you', start: { ...again, ...revolver, way: 'upstairs' }, here: /^Hide in/ },
    { id: 'room', name: 'Unlock the gun room', start: { ...again, ...revolver, from: 'back' }, here: /^Unlock the gun room/ },
    { id: 'clock', name: 'The key in the clock', go: async (j) => { j.to(1.6, 4.9, 270); await j.use('ParlourDen'); j.to(2.6, 2.6, 270); }, here: /from the clock/ },
    { id: 'caught', name: 'He catches you at the clock', go: async (j) => { j.to(6.1, 6.98, 180); await j.use('clock_Door'); await j.use('pendulum'); await j.use('gunkey'); }, here: (j) => j.has('gunkey') },
    { id: 'den', name: 'Get into the gun room', start: { ...again, from: 'thrown', taken: [...IN, 'gunkey'], bag: [...again.bag, ['gunkey', 1]] }, here: /^Get into the gun room/ },
    { id: 'cabinet', name: 'Unlock the cabinet', go: async (j) => { j.to(1.6, 3.2, 90); await j.press('Slam the door and bolt it'); }, here: /^Unlock the gun cabinet/ },
    { id: 'shoot', name: 'Shoot through the door', go: async (j) => { j.to(2.8, 1.35, 270); await j.use('gunbars'); await j.use('gundrawer'); await j.use('gunShells'); await j.use('casegun'); j.to(1.9, 1.9, 100); }, here: /Shoot through/ },
    { id: 'boy', name: 'The boy in the wall', go: async (j) => { await j.until(() => j.you.state === 'ready'); await j.shoot([1.6, 1.2, 4.08]); j.to(2.4, 2.2, 0); }, here: (j) => j.game.enemies.some((e) => e.kind === 'crawler') },
    { id: 'cellar', name: 'The cellar key', start: { ...again, from: 'gun', light: 'chestlamp', bag: [...again.bag, ['chestlamp', 1]], weapon: 'shotgun', tube: 5, reserve: 0, taken: [...IN, 'gunkey', 'gunShells'] }, here: /^Take the cellar key/ },
    { id: 'down', name: 'Unlock the steel door', go: async (j) => { j.to(2.31, .95, 270); await j.use('padkey'); await j.until(() => j.has('padkey')); j.to(7.6, 4.4, 270); }, here: /^Open the steel door/ },
  ] },
  { name: 'The cellar', stops: [
    { id: 'belt', name: 'The dead man’s flashlight', start: { ...below, reserve: 0, light: 'chestlamp', bag: [...HIS, ['lighter', 1], ['poster', 1], ['chestlamp', 1]] }, here: /dead man’s flashlight/ },
    { id: 'knocks', name: 'Find Kayla by her knocks', go: (j) => { j.to(4.95, 14.8, 45); return j.use('flashlight'); }, here: /^Find Kayla/ },
    { id: 'power', name: 'Turn the power on', start: { ...below, from: 'breaker' }, here: /^Turn the power on/ },
    { id: 'back', name: 'Back to Kayla’s cage', start: { ...below, from: 'back' }, here: /^Go back to Kayla/ },
    { id: 'lift', name: 'Call the lift', start: { ...below, from: 'lift' }, here: /^Bring the lift/ },
    { id: 'wave', name: 'Stay alive until it comes', go: (j) => j.press('Call the lift'), here: /Stay alive/ },
    { id: 'ride', name: 'The lift is here', go: (j) => j.until(/^Get in the lift/, 80), here: /^Get in the lift/ },
    { id: 'name', name: 'The voice in the lift', go: (j) => { j.to(25, 4.4, 180); }, here: /^Say her name/ },
  ] },
  { name: 'The mine', stops: [
    { id: 'wake', name: 'Wake up in the mine', start: { ...mine, light: 'none' }, here: /^Pick up your flashlight/ },
    { id: 'tags', name: 'The brass tags', go: async (j) => { j.to(5.2, 21.1, 60); await j.use('torch'); await j.until(/^Find where he took/); j.to(3.6, 14, 180); }, here: /^Find the key to/ },
    { id: 'rails', name: 'Jeremy in the tunnel', start: { ...mill, from: 'key' }, here: /^Follow the rails/ },
    { id: 'pipe', name: 'The voices in the pipe', start: { ...mill, from: 'store' }, here: /^Listen at the pipe/ },
    { id: 'table', name: 'The table is laid', go: (j) => j.until(/^Go in to Kayla/, 90).then(() => j.to(28.4, 6.4, 270)), here: /^Go in to Kayla/ },
    { id: 'mill', name: 'The fight in the mill', start: { ...mill, from: 'mill' }, here: (j) => !j.you.held && j.game.stage.time > .7 },
    { id: 'eyes', name: 'The fight in the dark', go: (j) => j.until(/^Shine your light/, 120), here: /^Shine your light/ },
    { id: 'flour', name: 'Get to the cage', start: { ...mill, from: 'flour', weapon: 'none' }, here: /^Run to the cage/ },
    { id: 'drop', name: 'Drop the lighter', go: (j) => { j.to(31.35, -4.6, 0); return j.until(/^Drop the lighter/); }, here: /^Drop the lighter/ },
  ] },
  { name: 'Morning', stops: [
    { id: 'kitchen', name: 'Wake up in the kitchen', start: dawn, here: /^Get Kayla out/ },
    { id: 'chair', name: 'He is at the table', start: { ...dawn, from: 'chair' }, here: (j) => j.game.stage.time > .5 },
    { id: 'quilt', name: 'The quilt on the window', go: (j) => { j.to(10.7, 6.1, 90); return j.until(/quilt/, 40); }, here: /quilt/ },
    { id: 'shell', name: 'The last shell', go: async (j) => { j.to(12.5, 6.4, 45); await j.use('quilt'); }, here: /One shell/ },
    { id: 'home', name: 'Unchain the front door', go: async (j) => { const p = j.game.enemies.find((e) => e.kind === 'pa')!.chest(); await j.shoot([p.x, p.y, p.z]); }, here: /^Unchain the front door/ },
    { id: 'gate', name: 'Walk her to the gate, Lindsey alive', start: { place: 'morning', way: 'named', bag: [] }, here: /^Walk Kayla/ },
    { id: 'alone', name: 'Walk her to the gate, Lindsey shot', start: { place: 'morning', way: 'shot', bag: [] }, here: /^Walk Kayla/ },
  ] },
];
