/** Every point of the story that can be tried by itself, in order. Open the game with ?test and pick one (src/ui/stops.ts shows them, src/game/jump.ts gets there).
    A stop with `start` begins from the state given there. One without goes on from the stop above it: `go` does what the player would do in between, and the real story runs, only fast and in the dark. `here` says when it has arrived.
    When a step of the story changes, change its stop, then run: node tools/test/play.mjs /tmp/stops tools/test/checks/stops.js --place=yard */
import type { Saved } from '../game/game'; import type { Jump } from '../game/jump'; import { POCKETS } from '../game/bag';
export type Stop = { id: string; /** What it is, as a player would say it. */ name: string; start?: Partial<Saved> & { place: string }; go?: (j: Jump) => Promise<unknown> | unknown; /** The goal on screen with its second line, or a test. */ here: RegExp | ((j: Jump) => boolean); /** Shown when the story itself says nothing at this point. */ goal?: string };
type Part = { name: string; stops: Stop[] };

/** From her car on: the backpack, and what she kept in it. */ const HIS: [string, number][] = [...POCKETS, ['present', 1], ['backpack', 1], ['bandaid', 2]];
const road = { place: 'road', bag: POCKETS }, yard = { place: 'yard', bag: HIS }, ground = { place: 'ground', way: 'door', bag: HIS }, up = { place: 'upstairs', way: 'ground', light: 'lighter' as const, bag: [...HIS, ['lighter', 1]] as [string, number][] };
const inside = { place: 'ground', way: 'door', taken: ['lighter'], light: 'lighter' as const, bag: [...HIS, ['lighter', 1]] as [string, number][] };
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
    { id: 'dark', name: 'In by the back door', start: ground, here: /^Find her/ },
    { id: 'glass', name: 'In through the window', start: { ...ground, way: 'window', past: { yard: ['dinpane'] } }, here: /^Find her/ },
    { id: 'coat', name: 'The recording in her raincoat', start: { ...ground, past: { yard: ['knocked'] } }, go: async (j) => { await j.until(/^Find her/); j.to(6.1, 1.35, 180); }, here: /^Find her/ },
    { id: 'supper', name: 'Hide at supper', start: { ...ground, from: 'heard' }, here: /^Don’t let them find you/ },
    { id: 'steel', name: 'What he does behind the steel door', start: { ...inside, from: 'fed' }, here: /Where is he going/ },
    { id: 'round', name: 'The key round his neck', start: { ...inside, from: 'hair' }, here: /^Get that key/ },
  ] },
  { name: 'Upstairs', stops: [
    { id: 'voice', name: 'The voice behind the bolt', start: up, here: /^Get that key/ },
    { id: 'drawer', name: 'The revolver in the drawer', start: { ...up, from: 'met' }, go: (j) => { j.to(9.8, 5.9, 270); }, here: /^Get that key/ },
  ] },
  { name: 'The ground floor again', stops: [
    { id: 'shave', name: 'The shave', start: { ...inside, way: 'upstairs' }, here: /^Get that key/ },
    { id: 'chair', name: 'In his chair', go: async (j) => { await j.until(() => j.game.stage.marked('shaved')); await j.until(() => j.you.bodiless); }, here: (j) => j.you.bodiless },
    { id: 'torn', name: 'Hide from Randy', start: { ...inside, way: 'upstairs', from: 'torn', bag: [...inside.bag, ['padkey', 1]] }, here: /^Don’t let them find you/ },
    { id: 'down', name: 'Unlock the steel door', start: { ...inside, way: 'upstairs', from: 'key', bag: [...inside.bag, ['padkey', 1]] }, here: /^Get her out/ },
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
