// The picture behind the title: the house from the road side, the last of the light, and the one window with a lamp in it, taken from the real yard. With pnpm dev running:
// node tools/test/play.mjs /tmp/title tools/title.js --place=yard > /tmp/title.txt, then node tools/title.mjs /tmp/title.txt
const g = game, h = g.hunter, v = g.view, c = v.cam; window.blind = true; await begin(); await step(2); for (let i = 0; i < 4; i++) { dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyX' })); await step(1.5, 1 / 30); } await step(6, 1 / 30); // past the call
v.hands.visible = false; h.lamp.intensity = h.flash.intensity = h.bounce.intensity = 0; v.feel.fade = 0; v.feel.exposure = .55; Object.defineProperty(window, 'devicePixelRatio', { value: 2 }); v.size();
c.position.set(17.3, 1.35, 15.5); c.lookAt(10.6, 2.5, 7); c.fov = 44; c.updateProjectionMatrix(); c.updateMatrixWorld(); v.render(); v.render(); log(v.gl.domElement.toDataURL('image/png'));
