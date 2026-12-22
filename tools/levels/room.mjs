/** The first room: brick cellar, chained door, hall behind it. node tools/levels/room.mjs */
import fs from 'node:fs'; import { Shell, rnd } from '../lib/kit.mjs'; import { Plan } from '../lib/place.mjs';
const X = 6.5, Y = 5, H = 2.45, D0 = 2, D1 = 3.06, DH = 2.05, C0 = 1.83, C1 = 3.23, CX = 12.6, CH = 2.35, B = 'rough_plaster_brick_02', L = 'damaged_plaster', F = 'concrete_floor_damaged_01', W = 'dark_wooden_planks';
const e = [1, 0, 0], s = [0, 1, 0], up = [0, 0, 1], w = [-1, 0, 0], n = [0, -1, 0], down = [0, 0, -1], k = new Shell();
await k.slab('WallWest', B, [0, -.05, -.05], s, up, e, Y + .1, H + .1, .075, { off: [.1, 0] });
await k.slab('WallNorth', B, [-.05, 0, -.05], e, up, s, X + .1, H + .1, .075, { off: [.37, 0] });
await k.slab('WallSouth', B, [-.05, Y, -.05], e, up, n, X + .1, H + .1, .075, { off: [.72, 0] });
await k.slab('WallEast', B, [X, -.05, -.05], s, up, w, Y + .1, H + .1, .075, { holes: [[D0 + .05, D1 + .05, 0, DH + .05]], off: [.55, 0] });
await k.slab('Floor', F, [-.1, -.1, 0], e, s, up, X + .3, Y + .2, .05, { res: .05, wave: .006 });
await k.slab('HallFloor', F, [X + .1, C0 - .1, 0], e, s, up, CX - X, C1 - C0 + .2, .05, { res: .05, off: [.3, .6], wave: .006 });
await k.slab('HallNorth', L, [X + .28, C0, -.05], e, up, s, CX - X - .2, CH + .1, .04);
await k.slab('HallSouth', L, [X + .28, C1, -.05], e, up, n, CX - X - .2, CH + .1, .04, { off: [.45, 0] });
await k.slab('HallEnd', L, [CX, C0 - .05, -.05], s, up, w, C1 - C0 + .1, CH + .1, .04, { off: [.2, 0] });
await k.slab('HallBack', L, [X + .3, C0 - .05, -.05], s, up, e, C1 - C0 + .1, CH + .1, .02, { holes: [[D0 - C0 + .05, D1 - C0 + .05, 0, DH + .05]], off: [.8, 0] });
await k.slab('Ceiling', W, [-.1, -.1, H], e, s, down, X + .3, Y + .2, .03, { res: .06 });
await k.slab('HallCeiling', W, [X + .1, C0 - .1, CH], e, s, down, CX - X, C1 - C0 + .2, .03, { res: .06, off: [.4, .2] });
let p = k.pile('Timbers', 'weathered_brown_planks');
for (let i = 0; i < 12; i++) { const x = .3 + i * .53; p.board([x, -.05, H - .1], [x, Y + .05, H - .1], .055, .2); }
for (let i = 0; i < 11; i++) { const x = X + .5 + i * .55; p.board([x, C0 - .05, CH - .07], [x, C1 + .05, CH - .07], .055, .15); }
p.board([0, 3.35, H - .3], [X, 3.35, H - .3], .16, .2);
for (const x of [2.1, 4.6]) { p.board([x, 3.35, -.02], [x, 3.35, H - .4], .15, .15, { up: e }); p.board([x - .3, 3.35, H - .43], [x + .3, 3.35, H - .43], .15, .06); } // off the line from the start to the door
p = k.pile('DoorFrame', 'old_planks_02'); const v = { grain: 'v' };
for (const y of [D0 - .02, D1 + .02]) p.board([X + .15, y, -.02], [X + .15, y, DH + .06], .36, .05, { up: s, ...v });
p.board([X + .15, D0 - .06, DH + .03], [X + .15, D1 + .06, DH + .03], .36, .05, v);
for (const x of [X - .035, X + .335]) { for (const y of [D0 - .07, D1 + .07]) p.board([x, y, 0], [x, y, DH + .1], .11, .025, { up: e, ...v }); p.board([x, D0 - .16, DH + .11], [x, D1 + .16, DH + .11], .11, .025, { up: e, ...v }); }
const hx = X + .06, hy = D0 + .01, bw = (D1 - D0 - .02) / 6; p = k.pile('DoorLeaf', 'old_planks_02', [hx, hy, 0]);
for (let i = 0; i < 6; i++) { const y = hy + bw * (i + .5); p.board([hx, y, .02 + rnd() * .012], [hx, y, DH - .012], bw - .004, .032, { up: e, ...v, rough: .0015 }); }
for (const z of [.32, 1.05, 1.76]) p.board([hx + .03, hy + .04, z], [hx + .03, D1 - .05, z], .12, .028, { up: e, ...v, rough: .0015 });
const cx = X - .055, mid = (D0 + D1) / 2; p = k.pile('Chain', 'rusty_metal_02', [cx, mid, 1.02]);
p.chain([cx, D0 - .13, 1.33], [cx, mid + .02, 1.02], .03).chain([cx, D1 + .13, 1.3], [cx, mid - .01, 1.02], .03).chain([cx + .005, D0 - .13, .93], [cx + .005, mid, 1.03], .05).chain([cx + .005, D1 + .13, .9], [cx + .005, mid, 1.03], .05);
p.board([cx - .012, mid, .926], [cx - .012, mid, .984], .052, .024, { up: e, rough: 0 }).bar([cx - .012, mid - .016, .98], [cx - .012, mid - .016, 1.02], .0045).bar([cx - .012, mid + .016, .98], [cx - .012, mid + .016, 1.02], .0045).bar([cx - .012, mid - .018, 1.02], [cx - .012, mid + .018, 1.02], .0045);
p = k.pile('Hatch', 'old_planks_02'); for (let i = 0; i < 5; i++) p.board([10.9, 2.16 + i * .17, .045 + rnd() * .006], [11.7, 2.16 + i * .17, .045 + rnd() * .006], .162, .035, { up, rough: .002 }); for (const x of [11.02, 11.58]) p.board([x, 2.08, .078], [x, 2.92, .078], .1, .028, { up, rough: .002 }); // the way down
p = k.pile('HatchChain', 'rusty_metal_02'); p.bar([11.26, 2.24, .07], [11.26, 2.24, .115], .009).bar([11.36, 2.24, .07], [11.36, 2.24, .115], .009).bar([11.255, 2.24, .115], [11.365, 2.24, .115], .009);
await k.write('public/assets/room.glb');

const a = new Plan(), put = a.put.bind(a), loose = a.loose.bind(a), M = 'metal', S = 'soft';
put('worn_metal_rack', 150, 42); loose('cardboard_box_01', 128, 40, 190, 12, { s: .62, kilos: 1.2, sound: S }); loose('metal_toolbox', 176, 42, 190, -14, { kilos: 6, sound: M });
put('wooden_bookshelf_worn', 335, 36); put('barrel_stove', 596, 446, 0, 205); put('Barrel_01', 590, 52, 0, 40); put('Barrel_01', 530, 58, 0, 160); put('barrel_03', 588, 122, 0, 80);
const h = put('wooden_table_02', 330, 452, 0, 3);
loose('vintage_oil_lamp', 294, 460, h, 20, { kilos: 1.4, sound: M }); loose('metal_toolbox', 352, 462, h, 187, { kilos: 6, sound: M }); loose('rusted_hacksaw', 330, 432, h, 24, { kilos: .6, sound: M }); loose('can_rusted', 372, 436, h, 60, { kilos: .25, sound: M }); loose('ammo_box', 312, 440, h, 70, { kilos: 4, sound: M });
loose('painted_wooden_chair_01', 398, 398, 0, 214, { kilos: 5 }); put('Rockingchair_01', 72, 82, 0, 38); put('wheelchair_01', 552, 385, 0, 128); put('old_bed_frame', 60, 418);
const cr = put('wooden_crate_02', 440, 46, 0, 90); loose('wooden_crate_01', 436, 46, cr, 6, { kilos: 9 }); loose('trashbag', 236, 40, 0, 50, { kilos: 3, sound: S }); loose('trashbag', 462, 462, 0, 170, { s: .9, kilos: 3, sound: S }); loose('old_tyre', 520, 474, 0, 0, { kilos: 8, sound: S }); loose('old_tyre', 236, 460, 0, 20, { roll: 90, kilos: 8, sound: S });
loose('wooden_bucket_01', 424, 316, 0, 30, { kilos: 2.5 }); loose('plastic_jerrycan', 540, 440, 0, 60, { kilos: 2, sound: S }); loose('rubber_boots_dirty_l', 624, 330, 0, 100, { kilos: .9, sound: S }); loose('rubber_boots_dirt_r', 612, 352, 0, 140, { roll: 88, kilos: .9, sound: S });
put('sledgehammer_01', 626, 168, 0, 90, { roll: -9 }); put('rusted_spade_01', 212, 484, 0, 0, { roll: 8 }); loose('mousetrap', 474, 118, 0, 33, { kilos: .1 }); loose('street_rat', 486, 128, 0, 200, { kilos: .3, sound: S }); loose('can_rusted', 270, 300, 0, 10, { roll: 90, kilos: .25, sound: M });
put('television_02', 100, 214, 0, 74); put('vintage_crutches_01_crutch01', 12, 300, 0, 90, { roll: 6 }); put('power_box_01', 640, 150, 150, 90, { center: true });
const across = { pitch: 90, center: true }; for (let i = 0; i < 3; i++) { put('pipe_200cm_metal', 110 + i * 200, 22, 206, 0, across); put('pipe_200cm_metal', 110 + i * 200, 36, 192, 0, across); put('pipe_thin_200cm_metal', 110 + i * 200, 484, 196, 0, across); put('pipe_200cm_metal', 800 + i * 200, 312, 205, 0, across); }
put('pipe_200cm_metal', 14, 178, 100, 0, { center: true }); put('pipe_valve_large_metal', 22, 178, 120, 90, { center: true }); put('caged_hanging_light', 330, 112, 172); put('caged_hanging_light', 548, 408, 172, 90);
for (const x of [760, 960, 1160]) put('mounted_fluorescent_lights_a', x, 253, 218, 0, { center: true });
put('utility_box_02', 1218, 204, 0, 0, { s: .8 }); loose('trashbag', 800, 302, 0, 15, { s: .8, kilos: 3, sound: S }); loose('cardboard_box_01', 890, 210, 0, 30, { kilos: 1.2, sound: S }); put('vintage_crutches_01_crutch02', 1244, 250, 0, 0, { roll: 5 }); loose('wooden_crate_01', 1200, 300, 0, 8, { kilos: 9 });
const bits = ['can_rusted', 'pipe_10cm_metal', 'pipe_20cm_metal', 'cable_straight_medium']; for (let i = 0; i < 16; i++) { const b = bits[rnd() * 4 | 0], x = 40 + rnd() * 580, y = rnd() < .5 ? 24 + rnd() * 46 : 430 + rnd() * 48; b === 'can_rusted' ? loose(b, x, y, 0, rnd() * 360, { roll: 90, kilos: .25, sound: M }) : put(b, x, y, 0, rnd() * 360, { roll: 90 }); }

/** walk: rectangles you can stand in [x0, y0, x1, y1]. doors: hinge, the shut leaf's far end, and which way it opens. */
fs.writeFileSync('public/assets/room.json', JSON.stringify({ shell: 'room.glb', walk: [[0, 0, X, Y], [X - .1, D0, X + .35, D1], [X + .28, C0, CX, C1]], height: H, posts: [2.1, 4.6].map((x) => [x - .075, 3.275, x + .075, 3.425]), wet: ['Floor', 'HallFloor'], start: { p: [1.9, 2.7], yaw: -8 },
  doors: [{ leaf: 'DoorLeaf', chain: 'Chain', hinge: [hx, hy], width: D1 - D0 - .02, height: DH, open: 98 }], enemies: [{ p: [10.9, 2.53], yaw: 180 }], bulbs: [[3.3, 1.12, 1.68], [9.6, 2.53, 2.05]], props: a.props }).replace(/},{"n"/g, '},\n{"n"'));
console.log(a.props.length, 'props');
