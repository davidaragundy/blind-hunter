/** The front yard, the porch, and the hall down to the cellar. node tools/levels/porch.mjs */
import fs from 'node:fs'; import { Shell, rnd } from '../lib/kit.mjs'; import { Plan } from '../lib/place.mjs';
// The house is to the north, the gate to the south. Walking straight ahead from the gate leads to the front door.
const CX = 4.5, HOUSE = 2.2, EDGE = 5.2, GATE = 16.4, WEST = 1.4, EAST = 7.6, P0 = .9, P1 = 8.1, D0 = 3.98, D1 = 5.02, DH = 2.05, H0 = 3.6, H1 = 5.4, HEND = -2.3, C0 = 4.02, C1 = 4.98, CH = 2.4;
const PAINT = 'wood_peeling_paint_weathered', GREY = 'weathered_brown_planks', OLD = 'old_planks_02', DARK = 'dark_wooden_planks', PLASTER = 'damaged_plaster', IRON = 'rusty_metal_02', MUD = 'concrete_floor_damaged_01';
const e = [1, 0, 0], s = [0, 1, 0], up = [0, 0, 1], w = [-1, 0, 0], n = [0, -1, 0], down = [0, 0, -1], v = { grain: 'v' }, k = new Shell(), spread = (a) => (rnd() - .5) * 2 * a;

// Ground: churned mud, and one long low heap somebody dug by the east fence.
const heap = { x: 6.75, y: 9.3, rx: .5, ry: 1.15, h: .3 };
await k.slab('Ground', MUD, [-1.5, 4.9, -.055], e, s, up, 12, 16.5, .09, { res: .09, wave: .022 });
for (const p of k.parts.at(-1).P) { const d = ((p[0] - heap.x) / heap.rx) ** 2 + ((p[1] - heap.y) / heap.ry) ** 2; if (d < 2.2) p[2] += heap.h * Math.exp(-d * 1.7) * (1 + .25 * Math.sin(p[0] * 19) * Math.sin(p[1] * 23)); }
await k.slab('Path', GREY, [CX - .62, EDGE - .05, .005], e, s, up, 1.24, GATE - EDGE + .1, .022, { res: .045, wave: .005 });
let p = k.pile('PathEdge', GREY); for (const x of [CX - .64, CX + .64]) for (let y = EDGE; y < GATE; y += 2.05) p.board([x + spread(.01), y, -.03], [x + spread(.01), Math.min(GATE, y + 2.03), -.03], .06, .1);

// Porch: floor, posts, rails, roof.
await k.slab('PorchFloor', OLD, [P0 - .1, HOUSE, .006], s, e, up, EDGE - HOUSE + .06, P1 - P0 + .2, .02, { res: .05 });
p = k.pile('PorchEdge', OLD); p.board([P0 - .1, EDGE + .05, -.04], [P1 + .1, EDGE + .05, -.04], .05, .13);
p = k.pile('PostsAndRails', PAINT);
for (const x of [P0, CX - .95, CX + .95, P1]) { p.board([x, EDGE - .08, 0], [x, EDGE - .08, 2.62], .125, .125, { up: e }); p.board([x, EDGE - .08, .02], [x, EDGE - .08, .2], .17, .17, { up: e }); p.board([x, EDGE - .08, 2.4], [x, EDGE - .08, 2.52], .18, .18, { up: e }); }
const rail = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), at = (t, z) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z]; p.board(at(0, .92), at(1, .92), .09, .045); p.board(at(0, .16), at(1, .16), .06, .05); for (let d = .14; d < L - .05; d += .135) if (rnd() > .07) p.board(at(d / L, .17), at((d + spread(.012)) / L, .9), .034, .034, { up: e }); };
rail([P0 + .06, EDGE - .08], [CX - 1.01, EDGE - .08]); rail([CX + 1.01, EDGE - .08], [P1 - .06, EDGE - .08]); rail([P0, HOUSE + .02], [P0, EDGE - .14]); rail([P1, HOUSE + .02], [P1, EDGE - .14]);
const roof = (y) => 2.92 - (y - HOUSE) * .09; await k.slab('PorchCeiling', DARK, [P0 - .35, HOUSE - .05, roof(HOUSE) + .1], e, [0, .996, -.09], [0, -.09, -.996], P1 - P0 + .7, EDGE - HOUSE + .55, .03, { res: .07 });
p = k.pile('Timbers', GREY); for (let x = P0 - .25; x < P1 + .3; x += .62) p.board([x, HOUSE - .02, roof(HOUSE) + .02], [x, EDGE + .42, roof(EDGE + .42) + .02], .055, .14); p.board([P0 - .3, EDGE - .08, 2.6], [P1 + .3, EDGE - .08, 2.6], .13, .1);
p = k.pile('RoofEdge', IRON); p.board([P0 - .38, EDGE + .5, roof(EDGE + .5) + .1], [P1 + .38, EDGE + .5, roof(EDGE + .5) + .1], .022, .17); p.bar([P0 - .38, EDGE + .56, 2.6], [P1 + .38, EDGE + .56, 2.53], .045, 12); p.bar([P1 + .3, EDGE + .5, 2.55], [P1 + .08, EDGE + .02, 2.3], .035, 10).bar([P1 + .08, EDGE + .02, 2.3], [P1 + .08, EDGE + .02, .72], .035, 10); // the gutter, and the pipe that drips into the bucket

// The house: lapped boards with the paint coming off, windows nailed shut.
p = k.pile('Siding', PAINT); const lap = .155, windows = [[1.72, 2.92], [6.08, 7.28]], WZ = [.95, 2.15];
for (let i = 0; i * lap < 2.95; i++) { const z = i * lap + .07, y = HOUSE + .012, cuts = [[D0 - .1, D1 + .1, 0, DH + .1], ...windows.map(([a, b]) => [a, b, ...WZ])].filter((c) => z > c[2] - .05 && z < c[3] + .03).sort((a, b) => a[0] - b[0]); let x = -1; for (const c of [...cuts, [10, 10]]) { if (c[0] > x) p.board([x, y, z], [c[0], y, z], lap + .03, .018, { up: [0, 1, .13], rough: .0025 }); x = c[1]; } }
await k.slab('UpperWall', PAINT, [-1, HOUSE - .02, 2.95], e, up, s, 11, 3.6, .03, { res: .14 });
await k.slab('WallCore', DARK, [-1, HOUSE - .035, -.1], e, up, s, 11, 3.1, .01, { res: .12, holes: [[D0 + 1 - .02, D1 + 1 + .02, 0, DH + .12]] });
p = k.pile('WindowBoards', OLD); for (const [a, b] of windows) { for (const x of [a + .03, b - .03]) p.board([x, HOUSE + .03, WZ[0] - .06], [x, HOUSE + .03, WZ[1] + .06], .1, .03, { up: s, ...v }); for (const z of [WZ[0] - .05, WZ[1] + .05]) p.board([a - .06, HOUSE + .035, z], [b + .06, HOUSE + .035, z], .1, .04, { up: s }); for (let i = 0; i < 5; i++) { const z = WZ[0] + .13 + i * .235; p.board([a - .05, HOUSE + .058, z + spread(.045)], [b + .05, HOUSE + .058, z + spread(.045)], .17, .022, { up: s }); } }
// The cellar vent, low in the wall. Her knocking comes out of here.
p = k.pile('Vent', IRON); const G = [2.95, 3.45, .1, .42], gy = HOUSE + .045; for (const z of [G[2], G[3]]) p.board([G[0] - .03, gy, z], [G[1] + .03, gy, z], .045, .03, { up: s, rough: .001 }); for (const x of [G[0], G[1]]) p.board([x, gy, G[2]], [x, gy, G[3]], .045, .03, { up: s, rough: .001 }); for (let x = G[0] + .07; x < G[1] - .02; x += .07) p.bar([x, gy, G[2]], [x, gy, G[3]], .008, 8); p.bar([G[0] + .1, HOUSE + .11, .47], [G[0] + .1, HOUSE + .11, 2.75], .03, 12).bar([G[0] + .1, HOUSE + .11, .47], [G[0] + .1, HOUSE - .02, .38], .03, 12);

// Front door, chained. It swings out onto the porch.
p = k.pile('DoorFrame', OLD);
for (const x of [D0 - .02, D1 + .02]) p.board([x, HOUSE - .13, -.02], [x, HOUSE - .13, DH + .06], .36, .05, { up: e, ...v });
p.board([D0 - .06, HOUSE - .13, DH + .03], [D1 + .06, HOUSE - .13, DH + .03], .36, .05, v); p.board([D0, HOUSE - .1, .012], [D1, HOUSE - .1, .012], .42, .035);
for (const y of [HOUSE + .05, HOUSE - .315]) { for (const x of [D0 - .08, D1 + .08]) p.board([x, y, 0], [x, y, DH + .1], .12, .028, { up: s, ...v }); p.board([D0 - .17, y, DH + .11], [D1 + .17, y, DH + .11], .12, .028, { up: s, ...v }); }
const hx = D0 + .01, hy = HOUSE - .02, bw = (D1 - D0 - .02) / 6; p = k.pile('DoorLeaf', PAINT, [hx, hy, 0]);
for (let i = 0; i < 6; i++) { const x = hx + bw * (i + .5); p.board([x, hy, .035 + rnd() * .01], [x, hy, DH - .012], bw - .004, .034, { up: s, rough: .0015 }); }
for (const z of [.3, 1.05, 1.78]) for (const y of [hy - .03, hy + .03]) p.board([hx + .03, y, z], [D1 - .04, y, z], .13, .026, { up: s, rough: .0015 });
const cy = HOUSE + .1; p = k.pile('Chain', IRON, [CX, cy, 1.02]);
p.chain([D0 - .13, cy, 1.33], [CX + .02, cy, 1.02], .03).chain([D1 + .13, cy, 1.3], [CX - .01, cy, 1.02], .03).chain([D0 - .13, cy - .005, .93], [CX, cy - .005, 1.03], .05).chain([D1 + .13, cy - .005, .9], [CX, cy - .005, 1.03], .05);
p.board([CX, cy + .012, .926], [CX, cy + .012, .984], .052, .024, { up: s, rough: 0 }).bar([CX - .016, cy + .012, .98], [CX - .016, cy + .012, 1.02], .0045).bar([CX + .016, cy + .012, .98], [CX + .016, cy + .012, 1.02], .0045).bar([CX - .018, cy + .012, 1.02], [CX + .018, cy + .012, 1.02], .0045);

// The hall, and at its end the way down.
const HY = HOUSE - .3, HL = HY - HEND;
await k.slab('HallFloor', OLD, [H0 - .1, HEND - .1, 0], s, e, up, HL + .25, H1 - H0 + .2, .02, { res: .05, off: [.3, .1] });
await k.slab('HallWest', PLASTER, [H0, HEND - .05, -.05], s, up, e, HL + .1, CH + .1, .04); await k.slab('HallEast', PLASTER, [H1, HEND - .05, -.05], s, up, w, HL + .1, CH + .1, .04, { off: [.45, 0] });
await k.slab('HallFront', PLASTER, [H0 - .05, HY, -.05], e, up, n, H1 - H0 + .1, CH + .1, .02, { holes: [[D0 - H0 + .05, D1 - H0 + .05, 0, DH + .05]], off: [.8, 0] });
await k.slab('HallEnd', PLASTER, [H0 - .05, HEND, -.05], e, up, s, H1 - H0 + .1, CH + .1, .03, { holes: [[C0 - H0 + .05, C1 - H0 + .05, 0, DH + .05]], off: [.2, 0] });
await k.slab('HallCeiling', DARK, [H0 - .1, HEND - .1, CH], e, s, down, H1 - H0 + .2, HL + .2, .03, { res: .06 });
p = k.pile('CellarFrame', OLD); for (const x of [C0 - .01, C1 + .01]) { p.board([x, HEND - .1, -.02], [x, HEND - .1, DH + .05], .26, .04, { up: e, ...v }); p.board([x + (x < CX ? -.06 : .06), HEND + .045, 0], [x + (x < CX ? -.06 : .06), HEND + .045, DH + .08], .11, .026, { up: s, ...v }); } p.board([C0 - .12, HEND + .045, DH + .09], [C1 + .12, HEND + .045, DH + .09], .11, .026, { up: s, ...v });
p = k.pile('StairsTimbers', GREY); for (let i = 0; i < 9; i++) p.board([C0 - .1, HEND - .3 - i * .25, -.03 - i * .2], [C1 + .1, HEND - .3 - i * .25, -.03 - i * .2], .27, .04, { up }); for (const x of [C0 - .06, C1 + .06]) p.board([x, HEND - .1, -.1], [x, HEND - 2.4, -1.94], .05, .26);
for (const [name, x, N] of [['StairWest', C0 - .1, e], ['StairEast', C1 + .1, w]]) await k.slab(name, PLASTER, [x, HEND - 2.6, -2.2], s, up, N, 2.55, 4.5, .04, { res: .08 });
await k.slab('StairEnd', PLASTER, [C0 - .15, HEND - 2.6, -2.2], e, up, s, C1 - C0 + .3, 4.5, .03, { res: .08 }); await k.slab('StairCeiling', DARK, [C0 - .15, HEND - 2.6, DH + .1], e, s, down, C1 - C0 + .3, 2.6, .03, { res: .08 });

// Fences: tall enough to hide what is behind them.
const fence = (name, a, b) => { const q = k.pile(name, GREY), L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dy = (b[1] - a[1]) / L, N = [-dy, dx, 0], at = (d, z, o = 0) => [a[0] + dx * d + N[0] * o, a[1] + dy * d + N[1] * o, z]; for (let d = .08; d < L; d += .163) { const h = 1.72 + spread(.05), low = rnd() < .06 ? .35 : -.05; q.board(at(d, low), at(d + spread(.018), h), .145, .02, { up: N }); } for (const z of [.4, 1.38]) q.board(at(0, z, .035), at(L, z, .035), .09, .04, { up: N }); for (let d = 0; d <= L + .1; d += L / Math.max(1, Math.round(L / 2.2))) q.board(at(d, -.1, .06), at(d, 1.85, .06), .1, .1, { up: N }); };
fence('PostFenceWest', [WEST, GATE], [WEST, EDGE + .05]); fence('PostFenceEast', [EAST, EDGE + .05], [EAST, GATE]); fence('PostFenceSouthWest', [CX - 1.5, GATE], [WEST, GATE]); fence('PostFenceSouthEast', [EAST, GATE], [CX + 1.5, GATE]);

// The chimes: a wooden ring and six tubes on strings, by the door.
const M = [5.75, 3.0, 2.12]; p = k.pile('Chimes', IRON, [M[0], M[1], 2.7]);
for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832, b = (i + 1) / 12 * 6.2832; p.bar([M[0] + Math.cos(a) * .065, M[1] + Math.sin(a) * .065, M[2]], [M[0] + Math.cos(b) * .065, M[1] + Math.sin(b) * .065, M[2]], .009, 8); }
for (let i = 0; i < 6; i++) { const a = i / 6 * 6.2832, x = M[0] + Math.cos(a) * .065, y = M[1] + Math.sin(a) * .065; p.bar([x, y, M[2]], [M[0], M[1], M[2] + .26], .0015, 4).bar([x, y, M[2]], [x, y, M[2] - .06], .0015, 4).bar([x, y, M[2] - .06], [x, y, M[2] - .3 - i * .035], .0085, 12); } p.bar([M[0], M[1], M[2] + .26], [M[0], M[1], roof(M[1]) + .02], .002, 4);
await k.write('public/assets/porch.glb');

const a = new Plan(), put = a.put.bind(a), loose = a.loose.bind(a), ME = 'metal', S = 'soft', cm = (m) => m * 100;
put('Rockingchair_01', 205, 318, 0, 62); const crate = put('wooden_crate_01', 135, 262, 0, 86); loose('ammo_box', 135, 258, crate, 64, { kilos: 4, sound: ME }); loose('vintage_oil_lamp', 135, 284, crate, 10, { kilos: 1.4, sound: ME });
put('wooden_bucket_01', 806, 500, 0, 30); put('rubber_boots_l', 548, 238, 0, 176); put('rubber_boots_r', 562, 243, 0, 158); put('vintage_wooden_drawer_01', 690, 262, 0, 0); loose('can_rusted', 660, 262, 109, 0, { kilos: .25, sound: ME }); loose('plastic_jerrycan', 790, 262, 0, 70, { kilos: 2, sound: S }); loose('trashbag', 768, 330, 0, 20, { kilos: 3, sound: S });
put('large_iron_gate_left_door', cm(CX) - 72, cm(GATE), 0, 0); put('large_iron_gate_right_door', cm(CX) + 72, cm(GATE), 0, 0);
put('rusted_spade_01', 742, 868, 0, 90, { roll: 9 }); put('wheelchair_01', 215, 1240, -2, 150); put('old_tyre', 200, 720, -4, 0); put('wooden_crate_02', 700, 585, -3, 78); put('old_bed_frame', 690, 1500, -3, 8);
put('painted_wooden_chair_01', 505, -160, 0, 200); put('vintage_crutches_01_crutch01', 372, 40, 0, 90, { roll: 6 }); loose('cardboard_box_01', 512, 95, 0, 30, { s: .7, kilos: 1.2, sound: S });

const J = (x) => +x.toFixed(3), props = a.props;
/** solid: what stops you but not sound, x0, z0, x1, z1 and its height. ground: what steps sound like there. */
fs.writeFileSync('public/assets/porch.json', JSON.stringify({ shell: 'porch.glb', walk: [[-3.4, HOUSE, 12.4, 20], [D0, HY - .1, D1, HOUSE + .1], [H0, HEND, H1, HY], [C0, HEND - .9, C1, HEND + .1]], height: CH, wet: ['Ground', 'Path'], start: { p: [CX, GATE - 1.1], yaw: -90 },
  ground: [[-3.4, EDGE, 12.4, 20, 'splash'], [CX - .66, EDGE, CX + .66, GATE, 'pwood'], [0, -9, 9, EDGE, 'pwood']],
  solid: [[WEST - .1, EDGE - .1, WEST + .08, GATE, 1.8], [EAST - .08, EDGE - .1, EAST + .1, GATE, 1.8], [WEST - .1, GATE - .06, EAST + .1, GATE + .2, 1.8], [P0 - .1, HOUSE, P0 + .05, EDGE, .95], [P1 - .05, HOUSE, P1 + .1, EDGE, .95], [P0 - .1, EDGE - .14, CX - .88, EDGE - .02, .95], [CX + .88, EDGE - .14, P1 + .1, EDGE - .02, .95], [heap.x - .42, heap.y - 1, heap.x + .42, heap.y + 1, .3], ...[CX - .95, CX + .95].map((x) => [x - .08, EDGE - .16, x + .08, EDGE, 2.6])].map((b) => b.map(J)),
  doors: [{ leaf: 'DoorLeaf', chain: 'Chain', hinge: [J(hx), J(hy)], width: J(D1 - D0 - .02), height: DH, toward: 0, open: 98 }], enemies: [], props }).replace(/},{"n"/g, '},\n{"n"'));
console.log(props.length, 'props');
