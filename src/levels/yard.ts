/** Outside the Toler house, the last of the light. Walk round it, read what lies about, and get in: with a steel from a wiper through the back door, or with a stone through the one lit window. Nothing here can kill you. */
import * as T from 'three'; import type { Place, Stage } from '../game/stage'; import { touch } from '../settings'; import { DEG, clamp, ease, flat, turnTo, yawOf } from '../engine/maths'; import { call } from './call'; import { lit } from '../engine/baked';
const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z), FRONT = V(6.6, 1.35, 10.42), WINDOW = V(13.45, 1.55, 7.6), GRATE = V(5.4, .2, -.31), BACK = V(6.6, 1, -.2), CHAIR = V(4.1, .3, 11.45), OPEN = { x: -2.3, z: -2.3 };
type Play = (n: string, at: T.Vector3 | null, v?: number, o?: object) => ReturnType<Stage['sound']['play']>;

async function story(s: Stage) {
  const you = s.you, view = s.game.view, sound = s.sound, play: Play = (n, at, v = 1, o = {}) => sound.play(n, at, v, o); let inside = false;
  const line = async (id: string, text: string, at: T.Vector3 | null, { volume = 1, still = () => true }: { volume?: number; still?: () => boolean } = {}) => { await s.until(() => s.time >= s.talk || !still()); if (!still()) return; const long = sound.length(id) || 1.2 + text.length * .055; s.talk = s.time + long + .3; if (sound.length(id)) sound.play(id, at, volume, { pitch: 0 }); s.say(text, long + .5); await s.wait(long + .3); };
  const think = (id: string, text: string) => line(id, text, null, { still: () => !inside }), sees = (p: T.Vector3, wide = 32) => Math.abs(turnTo(you.yaw, yawOf({ x: p.x - you.pos.x, z: p.z - you.pos.z }))) < wide && s.level.phys.clear(you.eye, p.clone().lerp(you.eye, .15));
  let black = 1; s.game.input.enabled = false; you.held = true; void s.each((dt) => { if (black < 1) black = Math.max(0, black - dt / 3); view.feel.fade = Math.max(view.feel.fade, black); return black <= 0; }); s.game.flames!.set(1, true);
  const back = s.thing('Back'); back.locked = true; back.d.lock = {};
  await s.wait(.8); await call(s, line);
  for (const [n, p, v] of [['wind', V(-6.4, 5.5, 17.2), .5], ['wind', V(16.2, 6, 15.8), .5], ['chime', V(8, 2.1, 12.2), .55]] as const) if (sound.length(n)) s.loop(n, p, v);
  play('gate', V(6.6, 1.2, 21.5), .8); await s.wait(1.3); black = .99; await s.wait(1); play('gateShut', V(6.6, 1.2, 21.5), 1); await s.wait(1.5); s.game.input.enabled = true; you.held = false; s.goal('She’s in there. Find a way in.');
  void think('D7', 'Okay. Okay. I’m coming, Bug.'); void lantern(s); void chair(s, play, sees); void crow(s, play); void rat(s, play); void looks(s, think, sees);
  const got = (id: string) => you.bag.has(id), began = s.time, stuck = (seconds: number, still: () => boolean, f: () => void) => void s.wait(seconds).then(() => { if (still() && !inside) f(); });
  stuck(75, () => !got('lockpick'), () => { s.goal('Search the barn, or find something heavy.'); void think('D13', 'That wiper’s got steel in it. I’ve opened every locker in that school with less.'); }); stuck(135, () => !got('stone') && !got('lockpick'), () => { s.goal('A stone for the window with the curtain, or steel for the back door lock.'); void think('D14', 'Or I put a rock through that window and to hell with it.'); }); void began;

  // The front door is chained. He hears you, and the one warm window goes dark.
  void s.use(FRONT, 'Knock', 1.7).then(async () => {
    const at = new T.Object3D(); at.position.set(FRONT.x, 1.42, FRONT.z - .1); at.lookAt(FRONT.x, 1.42, FRONT.z + 1); s.level.root.add(at); at.updateMatrixWorld(true); if (s.game.hands.knock) await s.game.hands.knock(at, 3); else play('knock', at.position, 1); await line('D8', 'Hello? My daughter’s car broke down. Please. I just want my daughter!', null, { still: () => !inside }); if (inside) return;
    await s.wait(.8); play('boards', V(8.4, .1, 8), .9); await s.wait(.7); play('boards', V(7.6, .1, 8.6), 1); await s.wait(1.1); if (!s.thing('dinpane').broken) s.game.flames!.set(0); play('chains', V(6.7, 1.1, 10.1), .55); await s.wait(1.5); if (!s.thing('dinpane').broken) s.goal('He won’t open. Look for another way in.');
  });

  // Quietly. One steel out of a wiper, three pins.
  const wiper = s.thing('wiper'); wiper.by = async (hands, held) => {
    const at = new T.Object3D(), a = V(-7.15, .955, 3.868), b = V(-6.6, .955, 3.808); at.position.copy(a).lerp(b, .5); at.rotation.y = Math.atan2(-(b.z - a.z), b.x - a.x); at.updateMatrixWorld(true); let had = false; const take = () => { had = true; const steel = s.level.named.get('WiperSteel'); if (steel) steel.visible = false; wiper.off = true; }; await hands.wrest?.(at, take); if (!had) { if (hands.wrest) return; take(); } held();
  };
  void s.when('wiper', 'press').then(() => { wiper.off = true; you.bag.add('lockpick', 1); s.say('Wiper steel. That will do for a lock.', 2.6); s.goal('The back door has an old lock. Pick it.'); });
  void s.when('Back', 'locked').then(() => { if (!got('lockpick')) s.goal('The back door is locked. Something thin and strong would open it.'); });
  void (async () => {
    await s.until(() => got('lockpick')); back.off = true; const plate = new T.Box3().setFromObject(s.level.named.get('BackPlate')!), at = new T.Object3D(); at.position.set((plate.min.x + plate.max.x) / 2, plate.min.y + .035, plate.min.z); at.lookAt(at.position.x, at.position.y, at.position.z - 1); s.level.root.add(at); at.updateMatrixWorld(true);
    for (;;) { await s.use(BACK, 'Pick the lock', 1.6); if (inside) return; if (!s.game.hands.pick) break; s.goal(touch ? 'Hold the button to lift a pin. Let go when it gives.' : 'Hold the mouse button to lift a pin. Let go when it gives.'); if (await s.game.hands.pick(at, () => s.game.input.down, { pins: 3 })) break; if (inside) return; s.goal('Pick the back door lock.'); await s.wait(.6); }
    if (inside) return; inside = true; s.goal(''); await hand(s, play, line); await s.wait(.4); play('doorOpen', BACK, .8); await Promise.all([back.swing(.95, 1.8, s.each), s.wait(.5).then(() => s.glide({ x: 6.55, z: -.45, yaw: 90, pitch: 0, rise: 0 }, 1.4))]); let dark = 0; void s.each((dt) => { dark = Math.min(1, dark + dt / 1.5); view.feel.fade = Math.max(view.feel.fade, dark); }); await s.glide({ z: .8 }, 1.7); s.leave('ground', 'door');
  })();

  // Under the house, from outside: his padlock, on doors nobody opens from in there.
  const lock = s.level.named.get('CellarLock'); if (lock) void (async () => {
    const box = new T.Box3().setFromObject(lock), mid = box.getCenter(V(0, 0, 0)), swing = new T.Group(), at = new T.Object3D(); swing.position.set(mid.x + .02, box.max.y, mid.z); s.level.root.add(swing); swing.updateMatrixWorld(true); lock.matrixAutoUpdate = true; swing.attach(lock); { /* its shackle, through the hasp */ const u = V(.04, .06, -.06).normalize(), n = V(-.39, .92, 0).normalize(), m = new T.Mesh(new T.TorusGeometry(.017, .0038, 8, 18, Math.PI), lit(new T.MeshStandardMaterial({ color: 0x77797b, metalness: 1, roughness: .45 }))); m.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(u.clone().cross(n).normalize(), u, n)); m.position.copy(mid).addScaledVector(u, .044); s.level.root.add(m); m.updateMatrixWorld(true); swing.attach(m); } at.position.copy(mid).add(V(-.012, .022, 0)); at.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(V(0, 0, 1), V(.3, .954, 0), V(-.954, .3, 0))); swing.attach(at);
    for (let n = 0; !inside; n++) { await s.use(mid, 'Try the padlock', 1.75); if (inside) return; let last = 0; you.deep = .13; await s.game.hands.act({ grip: 'grab', at, seconds: .95, held: () => play('padlock', mid, .9), move: (k) => { const j = Math.floor(k * 3); if (j !== last && j < 3) { last = j; play(sound.length('padlock') ? 'padlock' : 'chains', mid, .7); s.level.noise(mid, 6); } swing.rotation.x = .30 * Math.sin(k * Math.PI * 6) * (1 - k); swing.position.y = box.max.y + .012 * Math.abs(Math.sin(k * Math.PI * 3)); swing.updateMatrixWorld(true); } }); you.deep = 0; if (!n) s.say('Padlocked. From the outside.', 2.4); await s.wait(.6); }
  })();

  // Or loudly.
  const stone = s.thing('whitestone'), pane = s.thing('dinpane'); void (async () => { while (!pane.broken && !inside) {
    await s.until(() => got('stone')); if (inside) return; s.goal('Throw it through the window with the curtain.');
    while (got('stone') && !pane.broken) { await s.use(WINDOW, 'Get ready to throw', 4.5); if (inside) return; if (!got('stone')) break; s.goal(touch ? 'Aim at the glass and press the shoot button.' : 'Aim at the glass and click.'); await s.game.hands.ready?.('stone'); await s.wait(.5); }
    /* missed: there is a whole row of them */ await s.wait(1.6); if (!pane.broken && !inside) { stone.taken = false; stone.pivot.visible = true; s.goal('Take another stone. Aim at the glass.'); }
  } })();
  void s.when('dinpane', 'break').then(async () => {
    s.goal('Climb in, quick.'); await s.wait(.5); play('boards', V(8.2, 3.2, 7), 1); await s.use(V(13.5, 1.1, 7.6), 'Climb in', 1.7); if (inside) return; inside = true; s.goal(''); s.game.input.enabled = false; const hands = s.game.hands, sill = new T.Object3D(); sill.position.set(13.46, 1.07, 7.6); sill.rotation.y = 90 * DEG; s.level.root.add(sill); sill.updateMatrixWorld(true); await s.until(() => !hands.busy);
    // his coat first, over the glass that still stands in the frame; then both hands on it, and up
    await s.glide({ x: 14.12, z: 7.6, yaw: 180, pitch: -30, rise: 0 }, .6); await hands.cover?.(sill); let slip = false, over = false; void hands.brace?.(sill, () => over, () => slip); await s.wait(.35); await s.glide({ x: 13.92, rise: .34, pitch: -34 }, .8);
    slip = true; play('glass', V(13.4, 1, 7.6), .35); you.held = false; you.struck(15, V(13.4, 1, 7.6), 'glass'); you.held = true; await s.glide({ x: 13.96, rise: .22, pitch: -16 }, .3); await s.wait(1.05); over = true; await s.wait(.15); void s.glide({ x: 13.6, rise: .62, pitch: -40 }, .7); await s.wait(.7); let dark = 0; void s.each((dt) => { dark = Math.min(1, dark + dt / 1.1); view.feel.fade = Math.max(view.feel.fade, dark); }); await s.glide({ x: 13.2, rise: .3, pitch: -10 }, 1.1); play('bodyFall', V(12.8, 0, 7.6), .6); await s.wait(.7); s.game.input.enabled = true; s.leave('ground', 'window');
  });
}
type Think = (id: string, text: string) => Promise<void>; type Line = (id: string, text: string, at: T.Vector3 | null, o?: object) => Promise<void>;

/** What lies about says who lives here. */
async function looks(s: Stage, think: Think, sees: (p: T.Vector3, w?: number) => boolean) {
  const you = s.you; void s.until(() => you.pos.z < -.3 && flat(you.pos, { x: 7.5, z: -.4 }) < 2 && sees(V(7.5, .15, -.5), 40)).then(() => think('D12', 'Wet boots. So he’s in there. In his socks.'));
  await s.until(() => you.pos.z < .6 && you.pos.x < -2.2 && flat(you.pos, { x: Math.max(-9.6, Math.min(-3.7, you.pos.x)), z: -3.3 }) < 2.6); await think('D10', 'Connie. Connie. Boy. Boy. How many are there?'); await s.until(() => flat(you.pos, OPEN) < 2.4 && sees(V(OPEN.x, -.4, OPEN.z), 45)); await think('D11', 'No. No. It’s empty. It’s empty.');
}

/** Somebody carries a lantern from window to window upstairs, and then doesn't want to be seen. */
async function lantern(s: Stage) {
  const M = [2.1, 6.6, 11.2].map((x) => { const m = new T.Mesh(new T.PlaneGeometry(1, 1.4), new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { at: { value: 0 }, k: { value: 0 } }, vertexShader: 'varying vec2 p; void main() { p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec2 p; uniform float at, k; void main() { vec2 d = p - vec2(at, -.28); float r = dot(d, d), room = .20 * exp(-r * .8), core = 1.5 * exp(-r * 60.), curtain = .82 + .18 * sin(p.x * 34. + sin(p.y * 5.)); gl_FragColor = vec4(vec3(1., .50, .16) * (room * curtain + core) * k, min(1., (room * 3.5 + core) * k)); }` })); m.position.set(x, 4.2, 10.383); s.level.root.add(m); m.updateMatrixWorld(true); m.visible = false; return m; });
  await s.wait(3); let x = .9, t = 0, stop = 0; await s.each((dt) => { t += dt; const wait = Math.abs(x - 6.4) < .06 && stop < 2.6; if (wait) stop += dt; else x += dt * .95; const k = .9 + .1 * Math.sin(t * 9) * Math.sin(t * 5.3); for (const m of M) { const u = (m.material as T.ShaderMaterial).uniforms, d = x + .06 * Math.sin(t * 3.4) - m.position.x; u.at.value = d; u.k.value = k * clamp((11.6 - x) / .25); m.visible = Math.abs(d) < 2.6 && x < 11.6; } return x > 12.4; }); for (const m of M) m.removeFromParent();
}

/** The rocking chair is still until you have your back to it. */
async function chair(s: Stage, play: Play, sees: (p: T.Vector3, w?: number) => boolean) {
  const c = s.level.items.get('rocker'); if (!c) return; await s.until(() => flat(s.you.pos, CHAIR) < 6.5 && sees(CHAIR, 30)); await s.until(() => !sees(CHAIR, 62) && flat(s.you.pos, CHAIR) < 9); await s.wait(.8);
  const rest = c.quaternion.clone(), y = c.position.y, q = new T.Quaternion(), axis = V(1, 0, 0); let t = 0, a = 0, up = true, seen = 0, side = 1; await s.each((dt) => { t += dt; if (sees(CHAIR, 40)) seen += dt; if (seen > .1) up = false; a = up ? Math.min(1, a + dt / 1.5) : a * Math.exp(-dt / 5); const k = Math.sin(t * 2.6) * a * 8 * DEG; c.quaternion.copy(rest).multiply(q.setFromAxisAngle(axis, k)); c.position.y = y + (1 - Math.cos(k)) * .4; c.updateMatrixWorld(true); const n = Math.sign(Math.cos(t * 2.6)); if (n !== side) { side = n; if (a > .07) play('rocker', CHAIR, .5 * a); } return a < .02 && !up; });
}

/** Sitting in the rye until you nearly step on it. */
async function crow(s: Stage, play: Play) {
  const you = s.you; await s.until(() => you.pos.z < -2.6 && you.pos.x < -2 && you.vel.length() > .3); const ahead = you.ahead, x = clamp(you.pos.x + ahead.x * 1.6, -11, -1.6), z = Math.max(-6.5, Math.min(you.pos.z - 1.2, -4.8)), o = new T.Group(), black = new T.MeshStandardMaterial({ color: 0x08080a, roughness: .55, side: T.DoubleSide }), body = new T.Mesh(new T.SphereGeometry(.075, 12, 8).scale(1, .8, 2.3), black), head = new T.Mesh(new T.SphereGeometry(.042, 10, 8).translate(0, .03, -.19), black), beak = new T.Mesh(new T.ConeGeometry(.016, .07, 8).rotateX(-Math.PI / 2).translate(0, .025, -.255), black), tail = new T.Mesh(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([0, 0, .1, -.07, 0, .32, .07, 0, .32], 3)), black); tail.geometry.computeVertexNormals();
  const wing = (k: number) => { const g = new T.Group(), a = new T.Mesh(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([0, 0, -.09, 0, 0, .1, .22 * k, 0, -.12, .22 * k, 0, -.12, 0, 0, .1, .22 * k, 0, .13], 3)), black), tip = new T.Group(), b = new T.Mesh(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([0, 0, -.12, 0, 0, .13, .26 * k, 0, .02, .26 * k, 0, .02, 0, 0, .13, .2 * k, 0, .16], 3)), black); a.geometry.computeVertexNormals(); b.geometry.computeVertexNormals(); tip.position.x = .22 * k; tip.add(b); g.position.x = .04 * k; g.add(a, tip); o.add(g); return [g, tip] as const; }, L = wing(-1), R = wing(1); o.add(body, head, beak, tail); s.level.root.add(o); o.position.set(x, .7, z); play('crowFly', o.position, 1.4, { follow: true }); play('crowCaw', o.position, 1.2); s.level.noise(o.position, 5); void s.wait(1.1).then(() => play('crowCaw', o.position.clone(), 1));
  const from = o.position.clone(), way = V(you.pos.x > x ? -.8 : .8, 0, -1).normalize(); let t = 0; o.rotation.y = Math.atan2(-way.x, -way.z); await s.each((dt) => { t += dt; const w = Math.sin(t * 24), v = 1.5 + 5 * clamp(t / 1.2); o.position.addScaledVector(way, v * dt); o.position.y = from.y + 1.9 * ease(clamp(t / .9)) + Math.max(0, t - .5) * 1.7; L[0].rotation.z = -(.25 + .85 * w); R[0].rotation.z = .25 + .85 * w; L[1].rotation.z = -.5 * Math.sin(t * 24 - 1); R[1].rotation.z = .5 * Math.sin(t * 24 - 1); o.rotation.x = .35 * (1 - clamp(t)); o.updateMatrixWorld(true); return t > 5; }); o.removeFromParent();
}

/** Something small has been watching you at his bench. */
async function rat(s: Stage, play: Play) {
  const t = s.thing('rat'); t.off = true; t.pivot.visible = false; await s.when('wiper', 'press'); await s.wait(1.4); const g = t.pivot, from = V(-5.0, .035, 5.3), to = V(-10.7, .035, 10.4); void to; g.visible = true; g.position.copy(from); play('rat', from, 1); const path = [from, V(-5.0, .035, 8.1), V(-6.2, .035, 8.2), V(-8.5, .035, 8.1), V(-8.6, .035, 10.5)]; for (let i = 1; i < path.length; i++) { const a = path[i - 1], b = path[i], long = a.distanceTo(b) / 2.4; let k = 0; g.rotation.y = Math.atan2(b.x - a.x, b.z - a.z); await s.each((dt) => { k = Math.min(1, k + dt / long); g.position.lerpVectors(a, b, k); g.position.y = .035 + .012 * Math.abs(Math.sin(k * long * 26)); g.updateMatrixWorld(true); return k >= 1; }); }
}

/** The lock turns, and a hand comes out from under the house. */
async function hand(s: Stage, play: Play, line: Line) {
  const you = s.you; s.game.input.enabled = false; you.held = true; await s.wait(.35); const e = await s.game.meet('crawler').then(() => s.spawn(5.78, .5, 270, 'crawler')); if (!e) { s.game.input.enabled = true; return; } e.stand(you.pos); e.act('Belly_Crawling_B', true, .05); e.health = 1e9; e.floor = -.025; let gone = false; /* only the one arm fits between the bars */ const rest = ['upperarm_r', 'head'].map((n) => e.root.getObjectByName(n)!); play('grate', GRATE, 1.3); play('palm', GRATE, 1); navigator.vibrate?.([30, 40, 60]);
  const t0 = s.time; void s.each(() => { const t = s.time - t0; if (gone) return true; for (const b of rest) b.scale.setScalar(.001); e.place(5.78, .6 - .62 * ease(clamp(t / .14)) + .7 * ease(clamp((t - 1.9) / .4))); return false; }); await s.glide({ x: 6.0, z: -1.02, yaw: 138, pitch: -47, rise: -.78 }, .24); void line('D15', 'Jesus! ... That was a hand.', null); await s.wait(.75); play('grate', GRATE, 1); await s.glide({ x: 6.3, z: -1.7, yaw: 126, pitch: -34, rise: 0 }, .8); await s.wait(1.1); gone = true; s.game.remove(e); await s.wait(1.1); s.game.input.enabled = true;
}
export const yard: Place = { file: 'yard.json', space: .1, unarmed: true, carries: true, people: ['crawler'], next: 'ground', story };
