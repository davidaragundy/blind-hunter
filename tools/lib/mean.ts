/** The average colour of a material, as light sees it. Only the light baker uses this. */
import * as T from 'three'; import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
export function mean(gl: T.WebGLRenderer, m: T.MeshStandardMaterial): number[] {
  const c = m.color.toArray(); if (!m.map) return c; const t = new T.WebGLRenderTarget(16, 16, { type: T.FloatType }), q = new FullScreenQuad(new T.ShaderMaterial({ uniforms: { map: { value: m.map } }, vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 v; uniform sampler2D map; void main() { gl_FragColor = vec4(texture2D(map, v, 6.).rgb, 1.); }' })), a = new Float32Array(16 * 16 * 4), was = gl.getRenderTarget(); gl.setRenderTarget(t); q.render(gl); gl.readRenderTargetPixels(t, 0, 0, 16, 16, a); gl.setRenderTarget(was); t.dispose();
  const s = [0, 0, 0]; for (let i = 0; i < a.length; i += 4) for (let k = 0; k < 3; k++) s[k] += a[i + k] / 256; return s.map((v, k) => v * c[k] * .85);
}
