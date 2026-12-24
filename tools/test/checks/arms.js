// What he has in his hands: 1, 2 and 3, the wheel, the strip in the corner; on a phone the hit and push buttons, which are there without a gun once he has the wrench. --place=room, also with --phone
await begin(); for (const w of ['walk', 'bag', 'draw']) ui.tip.learn(w); window.blind = true; const g = game, h = g.hunter, I = g.input, q = (s) => document.querySelector(s), ok = (c, w) => { if (!c) throw new Error(w); log('ok', w); }, run = async (n) => { for (let i = 0; i < n * 30; i++) { await step(1 / 30); ui.tick(1 / 30); } }, till = async (f, most, w) => { for (let i = 0; i < most * 30; i++) { if (f()) return ok(true, w); await run(1 / 30); } ok(false, w + ', but: ' + h.weapon); };
const press = (code) => { for (const t of ['keydown', 'keyup']) document.body.dispatchEvent(new KeyboardEvent(t, { code, bubbles: true, cancelable: true })); }, strip = () => [...document.querySelectorAll('.arms span')].map((e) => e.textContent + (e.className ? '*' : '')).join(' '), seen = (id) => getComputedStyle(q('.pad.' + id)).display !== 'none', look = async (n) => { if (window.SHOTS) { await run(.3); window.blind = false; await step(1 / 30); await shot(n); window.blind = true; } };
g.enemies.slice().forEach((e) => g.remove(e)); await run(.5); g.playing = I.enabled = true; const gun = h.weapon; h.iron = true; await run(.2); log('starts with', gun, strip());
if (window.PHONE ?? !!q('.touch')) {
  await g.hands.arm('none'); h.weapon = 'none'; await run(1); ok(seen('fire') && seen('aim') && !seen('reload'), 'hit and push are there, reload is not'); await look('hit'); h.iron = false; await run(.3); ok(!seen('fire') && !seen('aim'), 'and gone when he has nothing to hit with and nobody is there');
} else {
  press('Digit3'); await till(() => h.weapon === 'wrench', 6, '3 is the wrench'); ok(/3Wrench\*/.test(strip()), 'the strip: ' + strip()); await look('wrench'); press('Digit1'); await till(() => h.weapon === 'none', 6, '1 is bare hands'); await run(1);
  if (gun !== 'none') { press('Digit2'); await till(() => h.weapon === gun, 6, '2 is the gun'); await look('gun'); I.onNext(1); await till(() => h.weapon === 'wrench', 8, 'one on the wheel: the wrench'); I.onNext(1); await till(() => h.weapon === 'none', 6, 'one more: bare hands'); }
  else { I.onNext(-1); await till(() => h.weapon === 'wrench', 6, 'the wheel back: the wrench'); }
}
log('arms ok');
