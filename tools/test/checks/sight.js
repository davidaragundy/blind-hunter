// The mark must tell the truth: every pellet lands inside the ring, standing and aiming, wherever you look. Also in the way: nothing may show in menus or when the gun is away.
const g = game, h = g.hunter, v = g.view, V = h.eye.constructor; window.blind = true; const el = document.querySelector('.sight'), on = () => el.classList.contains('on'), ui = () => window.ui.tick(1 / 60);
if (on()) throw new Error('shown over the title'); await begin(); await step(3); ui(); if (!on()) throw new Error('not shown while playing');
for (const e of [...g.enemies]) g.remove(e); g.spawn = () => null; // somebody close would pull the shots towards them, and kill you halfway
const marks = [], hit = g.fx.hit.bind(g.fx); g.fx.hit = (p, n, m) => { marks.push(p.clone()); hit(p, n, m); };
const radius = () => Number(/A(\S+)/.exec(el.querySelector('.edge').getAttribute('d'))[1]);
for (const [aim, yaw, pitch] of [[false, 0, 0], [false, 60, -20], [false, 180, 14], [true, 0, 0], [true, 200, -12]]) {
  h.yaw = yaw; h.pitch = pitch; await step(.3); g.input.pad.aim = aim; await step(2); for (let i = 0; i < 90; i++) ui(); const r = radius(), cam = v.cam.clone(); cam.updateMatrixWorld(); const spread = h.spread; marks.length = 0; h.tube = 5; h.fire(g); let far = 0; for (const p of marks) { const q = p.project(cam); far = Math.max(far, Math.hypot(q.x * innerWidth / 2, q.y * innerHeight / 2)); }
  log(aim ? 'aiming' : 'standing', 'yaw', yaw, 'pellets', marks.length, 'furthest', far.toFixed(1), 'px, ring', r.toFixed(1), 'px'); if (!marks.length || far > r) throw new Error('a pellet landed outside the ring'); if (r - far > r * .75) throw new Error('the ring is far too wide'); await step(1.5); }
const lit = () => (el.querySelector('.full').getAttribute('d').match(/M/g) ?? []).length; g.input.pad.aim = false; h.tube = 3; for (let i = 0; i < 30; i++) ui(); if (lit() !== 3) throw new Error('three shells, ' + lit() + ' pieces');
v.hands.visible = false; ui(); if (on()) throw new Error('shown without the gun'); v.hands.visible = true; ui(); g.input.onPause(); if (on()) throw new Error('shown while paused'); log('sight ok');
